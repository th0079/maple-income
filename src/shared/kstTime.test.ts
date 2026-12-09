import { describe, expect, it } from 'vitest'
import {
  addDaysToDateStr,
  getKstDailyStart,
  getKstMonthlyStart,
  getKstWeeklyStart,
  getWeekKeyFromIso,
  hasWeeklyResetPassed,
  toKstDateStr,
  toWeekKey
} from './kstTime'

// 테스트는 TZ=UTC에서 돈다. 결과가 KST 기준이면 OS 시간대와 무관하다는 뜻이다.
const WED_2359 = new Date('2026-10-07T14:59:59.999Z') // 10/7(수) 23:59:59.999 KST
const THU_0000 = new Date('2026-10-07T15:00:00.000Z') // 10/8(목) 00:00 KST

describe('KST 경계', () => {
  it('일·주·월의 시작을 KST 00:00으로 계산한다', () => {
    expect(getKstDailyStart(WED_2359).toISOString()).toBe('2026-10-06T15:00:00.000Z')
    expect(getKstWeeklyStart(WED_2359).toISOString()).toBe('2026-09-30T15:00:00.000Z')
    expect(getKstWeeklyStart(THU_0000).toISOString()).toBe('2026-10-07T15:00:00.000Z')
    expect(getKstMonthlyStart(THU_0000).toISOString()).toBe('2026-09-30T15:00:00.000Z')
  })

  it('KST 날짜와 주차 키를 만든다', () => {
    expect(toKstDateStr(WED_2359)).toBe('2026-10-07')
    expect(toKstDateStr(THU_0000)).toBe('2026-10-08')
    expect(toWeekKey(WED_2359)).toBe('2026-10-01')
    expect(toWeekKey(THU_0000)).toBe('2026-10-08')
  })

  it('목요일 00:00 KST를 지났는지 판정한다', () => {
    expect(hasWeeklyResetPassed(new Date('2026-10-07T14:00:00.000Z'), THU_0000)).toBe(true)
    // 같은 주 안 (UTC로는 날짜가 바뀌어도 KST 주는 그대로)
    expect(
      hasWeeklyResetPassed(
        new Date('2026-10-07T16:00:00.000Z'),
        new Date('2026-10-08T01:00:00.000Z')
      )
    ).toBe(false)
  })
})

describe('getWeekKeyFromIso', () => {
  it('ISO 시각, 잠금 접미사가 붙은 값, YYYY-MM-DD를 모두 주차 키로 바꾼다', () => {
    expect(getWeekKeyFromIso('2026-10-03T12:00:00.000Z')).toBe('2026-10-01')
    expect(getWeekKeyFromIso('2026-09-30T15:00:00.000Z#locked')).toBe('2026-10-01')
    expect(getWeekKeyFromIso('2026-10-07')).toBe('2026-10-01')
    expect(getWeekKeyFromIso('2026-09-30')).toBe('2026-09-24')
  })

  it('해석할 수 없으면 빈 문자열을 돌려준다', () => {
    expect(getWeekKeyFromIso('not-a-date')).toBe('')
  })
})

describe('addDaysToDateStr', () => {
  it('월·연 경계를 넘어 날짜를 더한다', () => {
    expect(addDaysToDateStr('2026-10-29', 6)).toBe('2026-11-04')
    expect(addDaysToDateStr('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysToDateStr('2026-03-01', -1)).toBe('2026-02-28')
  })
})
