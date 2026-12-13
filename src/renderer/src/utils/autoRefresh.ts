import type { Character } from '@shared/types'
import { DAY_MS, getKstDailyStart } from '@shared/kstTime'
import type { RefreshCharactersResult, SchedulerSyncResult } from '../stores/characterStore'
import { BOSS_MAP } from './bossData'
import { getEntryClearState, getNow } from './resetTracker'

const MINUTE_MS = 60 * 1000
/** 앱 창으로 돌아왔을 때는 마지막 갱신에서 이만큼 지났을 때만 바로 갱신한다 */
export const FOCUS_REFRESH_MIN_GAP_MS = 5 * MINUTE_MS
/** 전체 갱신 사이에 남은 보스만 확인하는 가장 짧은 간격(분) */
const BOSS_SYNC_MIN_MINUTES = 5
/** 자동 갱신이 하루(KST)에 쓰는 호출 한도 — 개발 단계 키 1,000건에서 직접 여는 화면 몫을 남긴다 */
const DAILY_CALL_BUDGET = 900
/** 연달아 실패하면 간격을 두 배씩 늘리되 이보다 길게는 두지 않는다 */
const MAX_BACKOFF_MS = 4 * 60 * MINUTE_MS

/** 다음 자동 갱신까지의 간격 — 연달아 실패한 횟수만큼 두 배씩 (호출량 초과·네트워크 장애 때 계속 두드리지 않게) */
export function getAutoRefreshIntervalMs(minutes: number, consecutiveFailures: number): number {
  const base = minutes * MINUTE_MS
  return Math.min(Math.max(base, MAX_BACKOFF_MS), base * 2 ** Math.max(0, consecutiveFailures))
}

/**
 * 지금 자동 갱신할지. 꺼져 있으면(0분) 하지 않는다. 한 번도 갱신하지 않았으면(앱 시작 때 API 키가 없다가 나중에 넣음)
 * 1분 확인(tick) 때 바로 한다. 창으로 돌아온 때(focus)는 마지막 갱신에서 5분이 지났으면, 그 밖에는 주기(실패 반영)가 지났으면
 */
export function shouldAutoRefresh({
  now,
  lastRefreshedAt,
  minutes,
  consecutiveFailures,
  reason
}: {
  now: number
  lastRefreshedAt: number | null
  minutes: number
  consecutiveFailures: number
  reason: 'tick' | 'focus'
}): boolean {
  if (minutes <= 0) return false
  if (lastRefreshedAt === null) return reason === 'tick'
  const elapsed = now - lastRefreshedAt
  if (reason === 'focus' && consecutiveFailures === 0) return elapsed >= FOCUS_REFRESH_MIN_GAP_MS
  return elapsed >= getAutoRefreshIntervalMs(minutes, consecutiveFailures)
}

/** 스케줄러로 새 처치를 확인할 캐릭터 — 자동 모드이고 지금 주기에 잡지 않은 보스가 남아 있다 */
export function needsBossSync(
  character: Pick<Character, 'bossMode' | 'ocid' | 'bosses'>,
  now: Date = getNow()
): boolean {
  if (character.bossMode !== 'auto' || !character.ocid) return false
  return character.bosses.some((entry) => {
    const template = BOSS_MAP.get(entry.bossKey)
    return !!template && getEntryClearState(entry, template.resetType, now) === 'pending'
  })
}

/**
 * 전체 갱신 사이에 남은 보스를 확인할지 (pendingCount: 확인할 캐릭터 수 = 호출 수). 5분마다 하되 캐릭터가 많으면
 * 한 시간에 60건을 넘지 않게 늘린다. 마지막 동기화 뒤 PC 입력이 없었으면 새로 잡은 보스도 없으므로 하지 않는다
 * (마지막 동기화가 실패했으면 확인하지 못한 것이므로 입력이 없어도 한다)
 */
export function shouldSyncBosses({
  now,
  lastSyncedAt,
  idleMs,
  minutes,
  pendingCount,
  consecutiveFailures
}: {
  now: number
  lastSyncedAt: number | null
  idleMs: number
  minutes: number
  pendingCount: number
  consecutiveFailures: number
}): boolean {
  if (minutes <= 0 || pendingCount === 0 || lastSyncedAt === null) return false
  const elapsed = now - lastSyncedAt
  if (consecutiveFailures === 0 && idleMs >= elapsed) return false
  const interval = Math.max(BOSS_SYNC_MIN_MINUTES, pendingCount)
  return elapsed >= getAutoRefreshIntervalMs(interval, consecutiveFailures)
}

/**
 * 남은 보스 확인에 호출을 더 써도 되는지. 오늘 남은 전체 갱신과 초기화 직전 동기화 몫을 먼저 빼 둔다
 */
export function hasBossSyncBudget({
  now,
  usedToday,
  minutes,
  characterCount,
  autoCount,
  pendingCount
}: {
  now: number
  usedToday: number
  minutes: number
  characterCount: number
  autoCount: number
  pendingCount: number
}): boolean {
  const msLeft = getKstDailyStart(new Date(now)).getTime() + DAY_MS - now
  const refreshesLeft = Math.ceil(msLeft / (minutes * MINUTE_MS))
  const reserved = refreshesLeft * (characterCount + autoCount) + autoCount
  return usedToday + reserved + pendingCount <= DAILY_CALL_BUDGET
}

/** 스케줄러 동기화가 하나도 성공하지 못했는지 */
export function isBossSyncFailed(result: SchedulerSyncResult): boolean {
  return result.totalCount > 0 && result.syncedCount === 0
}

/** 받아 오려 한 것이 하나도 성공하지 못했는지 (캐릭터 정보·스케줄러 모두) */
export function isRefreshFailed(result: RefreshCharactersResult): boolean {
  const attempted = result.updatedCount + result.failedCount + result.scheduler.totalCount
  const succeeded = result.updatedCount + result.scheduler.syncedCount
  return attempted > 0 && succeeded === 0
}
