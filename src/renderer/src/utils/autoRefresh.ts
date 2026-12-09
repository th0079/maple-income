import type { RefreshCharactersResult } from '../stores/characterStore'

const MINUTE_MS = 60 * 1000
/** 앱 창으로 돌아왔을 때는 마지막 갱신에서 이만큼 지났을 때만 바로 갱신한다 */
export const FOCUS_REFRESH_MIN_GAP_MS = 5 * MINUTE_MS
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

/** 받아 오려 한 것이 하나도 성공하지 못했는지 (캐릭터 정보·스케줄러 모두) */
export function isRefreshFailed(result: RefreshCharactersResult): boolean {
  const attempted = result.updatedCount + result.failedCount + result.scheduler.totalCount
  const succeeded = result.updatedCount + result.scheduler.syncedCount
  return attempted > 0 && succeeded === 0
}
