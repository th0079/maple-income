import type { EventNotice } from '@shared/types'
import { DAY_MS, KST_OFFSET_MS, getKstDailyStart } from '@shared/kstTime'
import { isSundayMapleTitle } from '@shared/eventNotice'

/** 설정 > 테스트에서 썬데이 메이플 공지 띄우기 (detail: EventNotice) */
export const SUNDAY_MAPLE_PREVIEW_EVENT = 'msi:preview-sunday-maple'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** 띄울 썬데이 메이플 공지 — 이벤트가 끝나지 않았고 닫지 않은 것 중 이벤트 시작이 가장 이른 것. 없으면 null */
export function activeSundayMapleNotice(
  notices: readonly EventNotice[],
  nowMs: number,
  dismissedNoticeId: number | null
): EventNotice | null {
  let picked: EventNotice | null = null
  for (const notice of notices) {
    if (!isSundayMapleTitle(notice.title) || notice.noticeId === dismissedNoticeId) continue
    if (Date.parse(notice.eventEnd) <= nowMs) continue
    if (!picked || Date.parse(notice.eventStart) < Date.parse(picked.eventStart)) picked = notice
  }
  return picked
}

/** 이벤트 날 표시 — 진행 중·오늘이면 '오늘', 다음 날이면 '내일', 그 뒤는 '11/29(일)' (KST) */
export function sundayMapleDayLabel(notice: EventNotice, nowMs: number): string {
  const startAt = Date.parse(notice.eventStart)
  const todayStart = getKstDailyStart(new Date(nowMs)).getTime()
  const dayDiff = Math.floor((startAt - todayStart) / DAY_MS)
  if (dayDiff <= 0) return '오늘'
  if (dayDiff === 1) return '내일'
  const kst = new Date(startAt + KST_OFFSET_MS)
  return `${kst.getUTCMonth() + 1}/${kst.getUTCDate()}(${WEEKDAYS[kst.getUTCDay()]})`
}

/** 테스트용 공지 — 이번 주(오늘이 일요일이면 오늘) 일요일 00:00~23:59 KST, 닫아도 저장하지 않게 id는 0 */
export function buildSampleSundayMapleNotice(nowMs: number): EventNotice {
  const todayStart = getKstDailyStart(new Date(nowMs)).getTime()
  const weekday = new Date(todayStart + KST_OFFSET_MS).getUTCDay()
  const sundayStart = todayStart + ((7 - weekday) % 7) * DAY_MS
  return {
    noticeId: 0,
    title: '썬데이 메이플',
    url: 'https://maplestory.nexon.com/News/Event',
    postedAt: new Date(nowMs).toISOString(),
    eventStart: new Date(sundayStart).toISOString(),
    eventEnd: new Date(sundayStart + DAY_MS - 60_000).toISOString()
  }
}
