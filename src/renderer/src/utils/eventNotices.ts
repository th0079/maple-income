import type { EventNotice, EventNoticeState, NoticeBoardKind } from '@shared/types'
import { DAY_MS, KST_OFFSET_MS, getKstDailyStart } from '@shared/kstTime'
import { isSundayMapleTitle } from '@shared/eventNotice'

/** 끝나기까지 이 날 수 이하면 "곧 끝남"으로 강조한다 */
export const EVENT_ENDING_SOON_DAYS = 3

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export const EMPTY_EVENT_NOTICE_STATE: EventNoticeState = {
  lastSeenNoticeId: null,
  boardLastSeen: {}
}

const NOTICE_BOARD_KINDS: readonly NoticeBoardKind[] = ['notice', 'update', 'cashshop']

function isNoticeId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

/** 저장된 이벤트 기록 — 모르는 값은 버린다 */
export function normalizeEventNoticeState(value: unknown): EventNoticeState {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const boards =
    record.boardLastSeen && typeof record.boardLastSeen === 'object'
      ? (record.boardLastSeen as Record<string, unknown>)
      : {}
  const boardLastSeen: EventNoticeState['boardLastSeen'] = {}
  for (const kind of NOTICE_BOARD_KINDS) {
    const id = boards[kind]
    if (isNoticeId(id)) boardLastSeen[kind] = id
  }
  return {
    lastSeenNoticeId: isNoticeId(record.lastSeenNoticeId) ? record.lastSeenNoticeId : null,
    boardLastSeen
  }
}

/** KST 날짜 차이 (to의 날 - from의 날) */
function kstDayDiff(fromMs: number, toMs: number): number {
  const from = getKstDailyStart(new Date(fromMs)).getTime()
  const to = getKstDailyStart(new Date(toMs)).getTime()
  return Math.round((to - from) / DAY_MS)
}

/** '12/16(수)' (KST) */
export function formatKstMonthDay(iso: string): string {
  const kst = new Date(Date.parse(iso) + KST_OFFSET_MS)
  return `${kst.getUTCMonth() + 1}/${kst.getUTCDate()}(${WEEKDAYS[kst.getUTCDay()]})`
}

/** '11/19(목) ~ 12/16(수)' — 하루짜리는 '11/29(일)' */
export function formatEventPeriod(notice: EventNotice): string {
  const start = formatKstMonthDay(notice.eventStart)
  const end = formatKstMonthDay(notice.eventEnd)
  return start === end ? start : `${start} ~ ${end}`
}

export type EventPhase = 'upcoming' | 'ongoing'

export interface EventRow {
  notice: EventNotice
  phase: EventPhase
  /** 진행 중: 끝나는 날까지 남은 날 (0 = 오늘 끝남) · 예정: 시작까지 남은 날 */
  daysLeft: number
  endingSoon: boolean
  isNew: boolean
  sundayMaple: boolean
}

/** 남은 날 표시 — 'D-15' · '오늘 종료' · '내일 시작' · '12/26(금) 시작' */
export function eventDdayLabel(row: EventRow): string {
  if (row.phase === 'upcoming') {
    return row.daysLeft <= 0
      ? '오늘 시작'
      : row.daysLeft === 1
        ? '내일 시작'
        : `${formatKstMonthDay(row.notice.eventStart)} 시작`
  }
  return row.daysLeft <= 0 ? '오늘 종료' : `D-${row.daysLeft}`
}

/**
 * 이벤트 페이지 목록 — 끝난 이벤트는 뺀다. 순서: 썬데이 메이플 → 진행 중(끝나는 날 이른 순) → 예정(시작 이른 순).
 * NEW는 마지막으로 본 공지 id보다 큰 공지 (처음 보면 NEW 없음)
 */
export function buildEventRows(
  notices: readonly EventNotice[],
  nowMs: number,
  lastSeenNoticeId: number | null
): EventRow[] {
  const rows: EventRow[] = []
  for (const notice of notices) {
    const startMs = Date.parse(notice.eventStart)
    const endMs = Date.parse(notice.eventEnd)
    if (!Number.isFinite(endMs) || endMs <= nowMs) continue
    const phase: EventPhase = startMs > nowMs ? 'upcoming' : 'ongoing'
    const daysLeft = kstDayDiff(nowMs, phase === 'upcoming' ? startMs : endMs)
    rows.push({
      notice,
      phase,
      daysLeft,
      endingSoon: phase === 'ongoing' && daysLeft <= EVENT_ENDING_SOON_DAYS,
      isNew: lastSeenNoticeId !== null && notice.noticeId > lastSeenNoticeId,
      sundayMaple: isSundayMapleTitle(notice.title)
    })
  }
  const rank = (row: EventRow): number => (row.sundayMaple ? 0 : row.phase === 'ongoing' ? 1 : 2)
  const when = (row: EventRow): number =>
    Date.parse(row.phase === 'ongoing' ? row.notice.eventEnd : row.notice.eventStart)
  return rows.sort(
    (a, b) => rank(a) - rank(b) || when(a) - when(b) || a.notice.noticeId - b.notice.noticeId
  )
}
