import store from '../store'
import { notifyStoreChanged } from '../ipc/storeNotifications'
import { createLogger } from './logger'
import { getDatedCharacterResource } from './nexonClient'
import { getActiveProfileId } from './profiles'
import { isVirtualTimeActive } from './virtualTime'
import type {
  CharacterBasicResponse,
  CharacterProgressSnapshot,
  CharacterStatResponse,
  UnionResponse
} from '@shared/types'

/**
 * 성장 기록 스냅샷(characterProgressHistory)을 넥슨 Open API에서 다시 받아 갱신한다.
 * 넥슨 Open API 이용 의무: API로 받아 쌓은 데이터는 30일 안에 갱신한다. 스냅샷은 그날 날짜(date)로 다시 조회하고,
 * 받은 지(또는 마지막으로 갱신한 지) PROGRESS_REFRESH_MS가 지난 것만 고른다.
 * 그날 데이터를 받지 못한 스냅샷(리프 전 ocid 등)은 지우지 않고 하루 뒤에 다시 시도한다.
 */

const logger = createLogger('progressRefresh')

const DAY_MS = 24 * 60 * 60 * 1000
/** 받은 지 이만큼 지난 스냅샷은 다시 받는다 (30일 의무에 여유를 두어 29일) */
export const PROGRESS_REFRESH_MS = 29 * DAY_MS
/** 갱신하지 못한 스냅샷을 다시 시도하기까지 기다리는 시간 */
const RETRY_AFTER_MS = DAY_MS
/** 한 번에 갱신할 최대 스냅샷 수 (나머지는 다음 차례에) */
const MAX_PER_RUN = 120
/** 날짜별 캐릭터 정보 조회가 데이터를 주는 첫 날짜 */
const DATED_CHARACTER_FIRST_DATE = '2023-12-21'
/** 동시에 갱신할 스냅샷 수 (스냅샷 하나에 3회 호출, 전체 호출 수는 nexonFetch가 다시 묶는다) */
const CONCURRENCY = 2
/** 이만큼 갱신할 때마다 저장한다 (중간에 앱을 꺼도 갱신한 것은 남는다) */
const SAVE_EVERY = 20
const FIRST_RUN_DELAY_MS = 90 * 1000
const RUN_INTERVAL_MS = 6 * 60 * 60 * 1000

export type ProgressSnapshotPatch = Partial<
  Pick<
    CharacterProgressSnapshot,
    | 'level'
    | 'expRate'
    | 'characterExp'
    | 'combatPower'
    | 'unionLevel'
    | 'unionArtifactLevel'
    | 'refreshedAt'
    | 'refreshCheckedAt'
  >
>

/** 스냅샷의 KST 날짜 (YYYY-MM-DD). 시각을 읽지 못하면 null */
export function snapshotKstDate(recordedAt: string): string | null {
  const time = Date.parse(recordedAt)
  if (!Number.isFinite(time)) return null
  return new Date(time + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

/** 다시 받을 차례인 스냅샷인지 */
export function needsProgressRefresh(snapshot: CharacterProgressSnapshot, now: number): boolean {
  if (!snapshot.ocid) return false
  const date = snapshotKstDate(snapshot.recordedAt)
  if (!date || date < DATED_CHARACTER_FIRST_DATE) return false
  const checkedAt = snapshot.refreshCheckedAt ? Date.parse(snapshot.refreshCheckedAt) : NaN
  if (Number.isFinite(checkedAt) && now - checkedAt < RETRY_AFTER_MS) return false
  const dataAt = Date.parse(snapshot.refreshedAt ?? snapshot.recordedAt)
  // 받은 시각을 읽지 못하면 오래된 것으로 본다
  return !Number.isFinite(dataAt) || now - dataAt >= PROGRESS_REFRESH_MS
}

/** 갱신할 스냅샷 (오래된 것부터, 최대 limit개) */
export function selectSnapshotsToRefresh(
  history: CharacterProgressSnapshot[],
  now: number,
  limit = MAX_PER_RUN
): CharacterProgressSnapshot[] {
  const dataTime = (snapshot: CharacterProgressSnapshot): number => {
    const time = Date.parse(snapshot.refreshedAt ?? snapshot.recordedAt)
    return Number.isFinite(time) ? time : 0
  }
  return history
    .filter((snapshot) => needsProgressRefresh(snapshot, now))
    .sort((a, b) => dataTime(a) - dataTime(b))
    .slice(0, limit)
}

function readCombatPower(stat: CharacterStatResponse | null): number | null {
  const finalStat: unknown = stat?.final_stat
  if (!Array.isArray(finalStat)) return null
  const raw: unknown = (finalStat as CharacterStatResponse['final_stat']).find(
    (item) => item?.stat_name === '전투력'
  )?.stat_value
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const value = Number(String(raw).replace(/,/g, ''))
  return Number.isFinite(value) && value > 0 ? value : null
}

/**
 * 다시 받은 응답으로 바꿀 값. 기본 정보의 레벨이 비어 있으면(그날 데이터 없음) null.
 * 능력치·유니온처럼 이번에 받지 못한 값은 원래 값을 둔다
 */
export function buildRefreshPatch(
  responses: {
    basic: CharacterBasicResponse | null
    stat: CharacterStatResponse | null
    union: UnionResponse | null
  },
  refreshedAt: string
): ProgressSnapshotPatch | null {
  const { basic, stat, union } = responses
  if (!basic || typeof basic.character_level !== 'number') return null
  const patch: ProgressSnapshotPatch = {
    level: basic.character_level,
    refreshedAt,
    refreshCheckedAt: refreshedAt
  }
  const expRate = Number(basic.character_exp_rate)
  if (basic.character_exp_rate != null && Number.isFinite(expRate)) patch.expRate = expRate
  if (typeof basic.character_exp === 'number') patch.characterExp = basic.character_exp
  const combatPower = readCombatPower(stat)
  if (combatPower !== null) patch.combatPower = combatPower
  if (typeof union?.union_level === 'number') patch.unionLevel = union.union_level
  if (typeof union?.union_artifact_level === 'number') {
    patch.unionArtifactLevel = union.union_artifact_level
  }
  return patch
}

/** 지금 저장된 기록에 갱신 값을 덮는다 (그 사이 지워진 스냅샷은 건너뛴다). 바뀐 게 없으면 null */
export function applyRefreshPatches(
  history: CharacterProgressSnapshot[],
  patches: Map<string, ProgressSnapshotPatch>
): CharacterProgressSnapshot[] | null {
  let changed = false
  const next = history.map((snapshot) => {
    const patch = patches.get(snapshot.id)
    if (!patch) return snapshot
    changed = true
    return { ...snapshot, ...patch }
  })
  return changed ? next : null
}

async function fetchSnapshotPatch(
  snapshot: CharacterProgressSnapshot,
  checkedAt: string
): Promise<ProgressSnapshotPatch> {
  const date = snapshotKstDate(snapshot.recordedAt) as string
  const query = { ocid: snapshot.ocid, date }
  // 30일 갱신 의무라 응답 캐시를 건너뛰고 넥슨을 부른다 (받은 응답은 캐시도 새로 쓴다)
  const fresh = { fresh: true }
  // 기본 정보가 실패하면(API 키 오류·점검 등) 그대로 던져 이번 차례를 멈춘다
  const basic = (await getDatedCharacterResource(
    'character/basic',
    query,
    fresh
  )) as CharacterBasicResponse | null
  if (!basic) return { refreshCheckedAt: checkedAt }
  const [stat, union] = await Promise.all([
    getDatedCharacterResource('character/stat', query, fresh).catch(() => null),
    getDatedCharacterResource('user/union', query, fresh).catch(() => null)
  ])
  return (
    buildRefreshPatch(
      {
        basic,
        stat: stat as CharacterStatResponse | null,
        union: union as UnionResponse | null
      },
      checkedAt
    ) ?? { refreshCheckedAt: checkedAt }
  )
}

let running: Promise<void> | null = null

/** 갱신할 스냅샷을 다시 받는다. 이미 돌고 있으면 그 작업을 기다린다 */
export function refreshStaleProgressSnapshots(): Promise<void> {
  running ??= runRefresh().finally(() => {
    running = null
  })
  return running
}

async function runRefresh(): Promise<void> {
  if (isVirtualTimeActive()) return
  if (!(store.getSettings().apiKey ?? '').trim()) return
  const profileId = getActiveProfileId()
  const targets = selectSnapshotsToRefresh(store.getCharacterProgressHistory(), Date.now())
  if (targets.length === 0) return

  const pending = new Map<string, ProgressSnapshotPatch>()
  let refreshed = 0
  let stopped = false

  const flush = (): void => {
    if (pending.size === 0) return
    // 계정(프로필)을 바꿨으면 다른 계정의 기록에 쓰지 않는다
    if (getActiveProfileId() === profileId) {
      const next = applyRefreshPatches(store.getCharacterProgressHistory(), pending)
      if (next) {
        store.setCharacterProgressHistory(next)
        notifyStoreChanged('store:set-character-progress-history')
      }
    }
    pending.clear()
  }

  let nextIndex = 0
  const worker = async (): Promise<void> => {
    while (!stopped && nextIndex < targets.length && getActiveProfileId() === profileId) {
      const snapshot = targets[nextIndex]
      nextIndex += 1
      try {
        const patch = await fetchSnapshotPatch(snapshot, new Date().toISOString())
        if (patch.refreshedAt) refreshed += 1
        pending.set(snapshot.id, patch)
        if (pending.size >= SAVE_EVERY) flush()
      } catch (error) {
        // API 키 오류·호출량 초과·점검 등은 남은 것도 같은 결과라 다음 차례로 미룬다
        stopped = true
        // 오류 문구에 식별자가 섞이지 않게 원인 이름만 남긴다
        const reason =
          (error as { code?: unknown })?.code ?? (error instanceof Error ? error.name : 'unknown')
        logger.warn(`progress snapshot refresh stopped: ${String(reason)}`)
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
  } finally {
    flush()
  }
  logger.info(`progress snapshots refreshed: ${refreshed}/${targets.length}`)
}

let scheduled = false

/** 앱을 켠 뒤 잠시 기다렸다가 한 번, 이후 RUN_INTERVAL_MS마다 갱신한다 */
export function scheduleProgressSnapshotRefresh(): void {
  if (scheduled) return
  scheduled = true
  const run = (): void => {
    refreshStaleProgressSnapshots().catch((error) =>
      logger.error('progress snapshot refresh failed:', error)
    )
  }
  setTimeout(run, FIRST_RUN_DELAY_MS).unref?.()
  setInterval(run, RUN_INTERVAL_MS).unref?.()
}
