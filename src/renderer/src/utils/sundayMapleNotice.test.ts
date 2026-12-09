import { describe, expect, it } from 'vitest'
import type { EventNotice } from '@shared/types'
import {
  activeSundayMapleNotice,
  buildSampleSundayMapleNotice,
  sundayMapleDayLabel
} from './sundayMapleNotice'

/** KST 시각 → epoch ms (2026-11-29는 일요일) */
const kst = (iso: string): number => new Date(`${iso}+09:00`).getTime()

function notice(id: number, sundayDate: string): EventNotice {
  return {
    noticeId: id,
    title: '썬데이 메이플',
    url: `https://maplestory.nexon.com/News/Event/${id}`,
    postedAt: new Date(kst(`${sundayDate}T00:00`) - 2 * 86_400_000).toISOString(),
    eventStart: new Date(kst(`${sundayDate}T00:00`)).toISOString(),
    eventEnd: new Date(kst(`${sundayDate}T23:59`)).toISOString()
  }
}

describe('activeSundayMapleNotice', () => {
  const thisWeek = notice(1420, '2026-11-29')
  const nextWeek = notice(1430, '2026-12-06')

  it('끝나지 않은 공지 중 이벤트가 가장 이른 것을 고른다', () => {
    expect(activeSundayMapleNotice([nextWeek, thisWeek], kst('2026-11-27T12:00'), null)).toBe(
      thisWeek
    )
    expect(activeSundayMapleNotice([thisWeek], kst('2026-11-29T23:58'), null)).toBe(thisWeek)
  })

  it('이벤트가 끝났거나 닫은 공지는 띄우지 않는다', () => {
    expect(activeSundayMapleNotice([thisWeek], kst('2026-11-29T23:59'), null)).toBeNull()
    expect(activeSundayMapleNotice([thisWeek], kst('2026-11-28T12:00'), 1420)).toBeNull()
    expect(activeSundayMapleNotice([thisWeek, nextWeek], kst('2026-11-28T12:00'), 1420)).toBe(
      nextWeek
    )
    expect(activeSundayMapleNotice([], kst('2026-11-28T12:00'), null)).toBeNull()
    const other = { ...notice(1416, '2026-11-29'), title: '메이플스토리X 블루 아카이브' }
    expect(activeSundayMapleNotice([other], kst('2026-11-28T12:00'), null)).toBeNull()
  })
})

describe('sundayMapleDayLabel', () => {
  const sunday = notice(1420, '2026-11-29')

  it('진행 중·오늘은 오늘, 전날은 내일, 그 전은 날짜(요일)', () => {
    expect(sundayMapleDayLabel(sunday, kst('2026-11-29T10:00'))).toBe('오늘')
    expect(sundayMapleDayLabel(sunday, kst('2026-11-28T23:30'))).toBe('내일')
    expect(sundayMapleDayLabel(sunday, kst('2026-11-27T10:00'))).toBe('11/29(일)')
  })
})

describe('buildSampleSundayMapleNotice', () => {
  it('이번 주 일요일 하루 (일요일이면 오늘), 닫아도 남지 않게 id 0', () => {
    const fromFriday = buildSampleSundayMapleNotice(kst('2026-11-27T15:00'))
    expect(fromFriday).toMatchObject({
      noticeId: 0,
      eventStart: new Date(kst('2026-11-29T00:00')).toISOString(),
      eventEnd: new Date(kst('2026-11-29T23:59')).toISOString()
    })
    expect(buildSampleSundayMapleNotice(kst('2026-11-29T20:00')).eventStart).toBe(
      new Date(kst('2026-11-29T00:00')).toISOString()
    )
  })
})
