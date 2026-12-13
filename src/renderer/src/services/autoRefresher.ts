import { DAY_MS, getKstDailyStart, toKstDateStr } from '@shared/kstTime'
import { appApi } from './bridge'
import {
  useCharacterStore,
  type RefreshCharactersResult,
  type SchedulerSyncResult
} from '../stores/characterStore'
import { useSettingsStore } from '../stores/settingsStore'
import {
  hasBossSyncBudget,
  isBossSyncFailed,
  isRefreshFailed,
  needsBossSync,
  shouldAutoRefresh,
  shouldSyncBosses
} from '../utils/autoRefresh'

/** tick 1분 확인 · focus 창으로 돌아옴·절전에서 깨어남 · beforeReset 일간 초기화 직전 */
export type AutoRefreshReason = 'tick' | 'focus' | 'beforeReset'

const CALL_COUNT_KEY = 'msi.autoRefreshCalls'

/** 자동 갱신이 오늘(KST) 쓴 호출 수. 앱을 다시 켜도 이어 센다 */
function readCallsToday(): number {
  try {
    const saved = JSON.parse(localStorage.getItem(CALL_COUNT_KEY) ?? 'null')
    return saved?.date === toKstDateStr(new Date()) && Number.isFinite(saved.count)
      ? saved.count
      : 0
  } catch {
    return 0
  }
}

function addCallsToday(count: number): void {
  try {
    localStorage.setItem(
      CALL_COUNT_KEY,
      JSON.stringify({ date: toKstDateStr(new Date()), count: readCallsToday() + count })
    )
  } catch {
    // 저장하지 못하면 세지 않고 계속한다
  }
}

/** 다른 곳에서 시작한 스케줄러 동기화가 끝날 때까지 기다린다 */
function waitForSchedulerSync(): Promise<void> {
  if (!useCharacterStore.getState().isSyncingSchedulers) return Promise.resolve()
  return new Promise((resolve) => {
    const unsubscribe = useCharacterStore.subscribe((state) => {
      if (state.isSyncingSchedulers) return
      unsubscribe()
      resolve()
    })
  })
}

/** 자동 갱신 한 번의 확인 (언제 부르는지는 hooks/useAutoRefresh). 돌려준 함수는 실패 횟수를 이어 센다 */
export function createAutoRefresher(): (reason: AutoRefreshReason) => Promise<void> {
  let refreshFailures = 0
  let bossSyncFailures = 0
  let running = false
  /** 앞의 확인이 끝난 뒤 할 초기화 직전 동기화 — 그 초기화 시각(ms)까지만 한다 */
  let queuedResetAt: number | null = null

  const recordBossSync = (result: SchedulerSyncResult): void => {
    if (result.totalCount === 0) return
    bossSyncFailures = isBossSyncFailed(result) ? bossSyncFailures + 1 : 0
  }

  const syncBeforeReset = async (resetAt: number): Promise<void> => {
    await waitForSchedulerSync()
    if (Date.now() >= resetAt) return
    const result = await useCharacterStore.getState().syncAllAutoSchedulers()
    addCallsToday(result.totalCount)
    recordBossSync(result)
  }

  const refreshAll = async (): Promise<void> => {
    let result: RefreshCharactersResult
    try {
      result = await useCharacterStore.getState().refreshCharacters()
    } catch (error) {
      refreshFailures += 1
      throw error
    }
    addCallsToday(result.updatedCount + result.failedCount + result.scheduler.totalCount)
    refreshFailures = isRefreshFailed(result) ? refreshFailures + 1 : 0
    recordBossSync(result.scheduler)
  }

  const syncRemainingBosses = async (
    refreshMinutes: number,
    bossCheckMinutes: number
  ): Promise<void> => {
    // 전체 갱신이 스케줄러도 확인하므로, 간격이 그 주기 이상이면 사이 확인은 겹치기만 한다
    if (bossCheckMinutes <= 0 || bossCheckMinutes >= refreshMinutes) return
    const { characters, lastSchedulersSyncedAt } = useCharacterStore.getState()
    const pendingCount = characters.filter((character) => needsBossSync(character)).length
    if (pendingCount === 0) return
    const idleMs = (await appApi.getSystemIdleSeconds()) * 1000
    const now = Date.now()
    const due = shouldSyncBosses({
      now,
      lastSyncedAt: lastSchedulersSyncedAt,
      idleMs,
      minutes: bossCheckMinutes,
      pendingCount,
      consecutiveFailures: bossSyncFailures
    })
    if (!due) return
    const hasBudget = hasBossSyncBudget({
      now,
      usedToday: readCallsToday(),
      minutes: refreshMinutes,
      characterCount: characters.length,
      autoCount: characters.filter((c) => c.bossMode === 'auto' && c.ocid).length,
      pendingCount
    })
    if (!hasBudget) return
    const result = await useCharacterStore.getState().syncPendingSchedulers()
    addCallsToday(result.totalCount)
    recordBossSync(result)
  }

  const run = async (reason: AutoRefreshReason, resetAt: number): Promise<void> => {
    if (running) {
      // 하루 한 번뿐인 초기화 직전 동기화는 앞의 확인이 끝난 뒤에 한다
      if (reason === 'beforeReset') queuedResetAt = resetAt
      return
    }
    const store = useCharacterStore.getState()
    if (!store.loaded || store.isRefreshingCharacters || store.characters.length === 0) return
    if (!useSettingsStore.getState().hasApiKey) return
    running = true
    try {
      const { autoRefreshMinutes: minutes, bossCheckMinutes } = await appApi.getDesktopPreferences()
      if (minutes <= 0) return
      if (reason === 'beforeReset') {
        await syncBeforeReset(resetAt)
        return
      }
      const due = shouldAutoRefresh({
        now: Date.now(),
        lastRefreshedAt: useCharacterStore.getState().lastRefreshedAt,
        minutes,
        consecutiveFailures: refreshFailures,
        reason
      })
      if (due) await refreshAll()
      // 전체 갱신이 실패하는 동안(점검·호출량 초과 등)에는 사이 확인을 하지 않는다
      else if (reason === 'tick' && refreshFailures === 0) {
        await syncRemainingBosses(minutes, bossCheckMinutes)
      }
    } catch (error) {
      console.warn('[autoRefresh] 자동 갱신하지 못했습니다:', error)
    } finally {
      running = false
    }
    if (queuedResetAt !== null) {
      const queued = queuedResetAt
      queuedResetAt = null
      await run('beforeReset', queued)
    }
  }

  return (reason) => run(reason, getKstDailyStart(new Date()).getTime() + DAY_MS)
}
