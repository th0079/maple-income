import type { ResetTimestamps } from '@shared/types'
import { getKstDailyStart, getKstMonthlyStart, toKstDateStr, toKstMonthKey } from '@shared/kstTime'

/** 한 번도 초기화한 적 없는 저장소의 초기화 시각 (새로 설치·새 계정) */
const NEVER_RESET_ISO = '2000-01-01T00:00:00.000Z'

export type ResetNoticeKind = 'daily' | 'monthly'

/** 위에서부터 쌓는 순서 */
export const RESET_NOTICE_KINDS: readonly ResetNoticeKind[] = ['daily', 'monthly']

export interface ResetCrossing {
  daily: boolean
  monthly: boolean
}

/**
 * 상단에 띄우는 초기화 알림 (일간·월간 따로). key는 초기화된 날(일간 YYYY-MM-DD)·달(월간 YYYY-MM)이라
 * 같은 초기화를 여러 곳에서 알려도 하나만 뜬다
 */
export interface ResetNotice {
  kind: ResetNoticeKind
  key: string
  /** 초기화 시각 (그날·그달 1일 00:00 KST, epoch ms) */
  resetAt: number
  /** 설정 > 테스트에서 띄운 알림 (닫아도 기록하지 않는다) */
  preview?: boolean
}

/** 두 시점 사이에 KST 자정·매월 1일 0시가 지났는지 */
export function detectResetCrossing(fromMs: number, toMs: number): ResetCrossing {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) {
    return { daily: false, monthly: false }
  }
  const from = new Date(fromMs)
  const to = new Date(toMs)
  return {
    daily: toKstDateStr(from) !== toKstDateStr(to),
    monthly: toKstMonthKey(from) !== toKstMonthKey(to)
  }
}

/** 초기화 시각이 기본값이면(한 번도 초기화하지 않음) 알리지 않는다 */
export function isNeverReset(timestamps: Pick<ResetTimestamps, 'lastDailyReset'>): boolean {
  return timestamps.lastDailyReset === NEVER_RESET_ISO
}

export function buildResetNotice(kind: ResetNoticeKind, nowMs: number): ResetNotice {
  const now = new Date(nowMs)
  return kind === 'daily'
    ? { kind, key: toKstDateStr(now), resetAt: getKstDailyStart(now).getTime() }
    : { kind, key: toKstMonthKey(now), resetAt: getKstMonthlyStart(now).getTime() }
}

/** 지난 초기화마다 알림 하나씩 (일간 → 월간 순) */
export function buildResetNotices(crossing: ResetCrossing, nowMs: number): ResetNotice[] {
  return RESET_NOTICE_KINDS.filter((kind) => crossing[kind]).map((kind) =>
    buildResetNotice(kind, nowMs)
  )
}

export function resetNoticeTitle(kind: ResetNoticeKind): string {
  return kind === 'daily' ? '일간 초기화' : '월간 초기화'
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const

/** 예: "11월 26일 (목) 00:00" */
export function resetNoticeTimeLabel(notice: Pick<ResetNotice, 'resetAt'>): string {
  const dateStr = toKstDateStr(new Date(notice.resetAt))
  const [, month, day] = dateStr.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(`${dateStr}T12:00:00+09:00`).getUTCDay()]
  return `${month}월 ${day}일 (${weekday}) 00:00`
}
