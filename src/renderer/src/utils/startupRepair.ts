import type { ResetTimestamps, WeeklyIncomeRecord } from '@shared/types'

/**
 * 앱 시작 시 저장값 보정. 기록(가계부·드롭·결산·보스 클리어)은 날짜가 미래여도 지우지 않는다 —
 * 가계부는 내일 날짜로도 입력할 수 있고, 가상 시간 테스트 데이터의 백업·복원은 Main(virtualTime)이 맡는다.
 */

/**
 * 지금보다 미래인 초기화 시각만 지금으로 되돌린 값 (바뀐 칸만 담는다).
 * PC 시계가 앞서 있다가 맞춰진 경우 미래 시각이 남으면 그때까지 초기화가 일어나지 않는다
 */
export function getFutureResetTimestampPatch(
  timestamps: ResetTimestamps,
  nowIso: string
): Partial<ResetTimestamps> {
  const nowMs = new Date(nowIso).getTime()
  const patch: Partial<ResetTimestamps> = {}
  for (const key of ['lastDailyReset', 'lastWeeklyReset', 'lastMonthlyReset'] as const) {
    if (new Date(timestamps[key]).getTime() > nowMs) patch[key] = nowIso
  }
  return patch
}

/** 같은 주차 결산이 두 번 남았으면 먼저 나온 것만 남긴다 */
export function dedupeIncomeHistory(history: WeeklyIncomeRecord[]): WeeklyIncomeRecord[] {
  const seenWeekKeys = new Set<string>()
  return history.filter((record) => {
    if (seenWeekKeys.has(record.weekKey)) return false
    seenWeekKeys.add(record.weekKey)
    return true
  })
}
