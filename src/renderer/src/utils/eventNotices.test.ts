import { describe, expect, it } from 'vitest'
import type { EventNotice } from '@shared/types'
import {
  EMPTY_EVENT_NOTICE_STATE,
  buildEventRows,
  eventDdayLabel,
  formatEventPeriod,
  normalizeEventNoticeState
} from './eventNotices'

/** KST 시각 → ISO (2026-11-24는 화요일) */
const kst = (iso: string): string => new Date(`${iso}+09:00`).toISOString()
const kstMs = (iso: string): number => Date.parse(kst(iso))

function notice(id: number, title: string, start: string, end: string): EventNotice {
  return {
    noticeId: id,
    title,
    url: `https://maplestory.nexon.com/News/Event/${id}`,
    postedAt: kst('2026-11-19T09:59'),
    eventStart: kst(start),
    eventEnd: kst(end)
  }
}

const collab = notice(1416, '블루 아카이브', '2026-11-19T10:00', '2026-12-16T23:59')
const awards = notice(1408, '직업 추천 AWARDS', '2026-11-12T20:00', '2026-11-26T23:59')
const winter = notice(1411, '윈터 카운트다운', '2026-11-19T10:00', '2026-12-30T23:59')
const sunday = notice(1420, '썬데이 메이플', '2026-11-29T00:00', '2026-11-29T23:59')
const ended = notice(1300, '지난 이벤트', '2026-10-01T10:00', '2026-11-20T23:59')
const now = kstMs('2026-11-24T12:00')

describe('buildEventRows', () => {
  it('끝난 이벤트는 빼고, 썬데이 메이플 → 진행 중(끝나는 날 순) → 예정 순', () => {
    const upcoming = notice(1430, '윈터 업데이트', '2026-12-18T10:00', '2027-01-14T23:59')
    const rows = buildEventRows([collab, ended, upcoming, winter, awards, sunday], now, null)
    expect(rows.map((row) => row.notice.noticeId)).toEqual([1420, 1408, 1416, 1411, 1430])
  })

  it('남은 날은 KST 날짜로 세고, 3일 이하면 곧 끝남', () => {
    const [awardsRow] = buildEventRows([awards], now, null)
    expect(awardsRow).toMatchObject({ phase: 'ongoing', daysLeft: 2, endingSoon: true })
    expect(eventDdayLabel(awardsRow)).toBe('D-2')
    const [collabRow] = buildEventRows([collab], now, null)
    expect(collabRow).toMatchObject({ daysLeft: 22, endingSoon: false })
    const [lastDay] = buildEventRows([awards], kstMs('2026-11-26T09:00'), null)
    expect(eventDdayLabel(lastDay)).toBe('오늘 종료')
  })

  it('예정 이벤트는 시작 날로 적는다', () => {
    const [row] = buildEventRows([sunday], now, null)
    expect(row).toMatchObject({ phase: 'upcoming', daysLeft: 5, sundayMaple: true })
    expect(eventDdayLabel(row)).toBe('11/29(일) 시작')
    const [tomorrow] = buildEventRows([sunday], kstMs('2026-11-28T20:00'), null)
    expect(eventDdayLabel(tomorrow)).toBe('내일 시작')
  })

  it('NEW는 마지막으로 본 공지 id보다 큰 공지, 처음 보면 없음', () => {
    const ids = (lastSeen: number | null): number[] =>
      buildEventRows([collab, sunday, awards], now, lastSeen)
        .filter((row) => row.isNew)
        .map((row) => row.notice.noticeId)
    expect(ids(1416)).toEqual([1420])
    expect(ids(null)).toEqual([])
  })
})

describe('이벤트 기록', () => {
  it('저장값은 양의 정수 id만', () => {
    expect(normalizeEventNoticeState({ lastSeenNoticeId: 1416 })).toEqual({
      lastSeenNoticeId: 1416,
      boardLastSeen: {}
    })
    expect(
      normalizeEventNoticeState({ boardLastSeen: { notice: 150507, cashshop: 0, other: 3 } })
    ).toEqual({ lastSeenNoticeId: null, boardLastSeen: { notice: 150507 } })
    expect(normalizeEventNoticeState({ lastSeenNoticeId: 0 })).toEqual(EMPTY_EVENT_NOTICE_STATE)
    expect(normalizeEventNoticeState({ lastSeenNoticeId: '1416' })).toEqual(
      EMPTY_EVENT_NOTICE_STATE
    )
    expect(normalizeEventNoticeState(undefined)).toEqual(EMPTY_EVENT_NOTICE_STATE)
  })

  it('기간 표시', () => {
    expect(formatEventPeriod(collab)).toBe('11/19(목) ~ 12/16(수)')
    expect(formatEventPeriod(sunday)).toBe('11/29(일)')
  })
})
