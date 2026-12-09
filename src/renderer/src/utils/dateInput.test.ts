import { describe, expect, it } from 'vitest'
import { fromDateTimeInput, fromDateWithRegisterTime, toDateInputValue } from './dateInput'

describe('fromDateWithRegisterTime', () => {
  it('오늘이면 지금 시각, 지난 날짜면 그날 23:59 (PC 시각 기준)', () => {
    // 11월 29일 0시 10분에 등록
    const now = new Date(2026, 10, 29, 0, 10)
    const today = toDateInputValue(now.toISOString())
    expect(fromDateWithRegisterTime(today, now)).toBe(fromDateTimeInput(today, '00:10'))
    // 어제(28일) 산 것은 28일 0시 10분이 아니라 28일 23:59
    expect(fromDateWithRegisterTime('2026-11-28', now)).toBe(
      fromDateTimeInput('2026-11-28', '23:59')
    )
  })

  it('미래 날짜는 지금 시각을 붙인다 (예전 동작 그대로)', () => {
    const now = new Date(2026, 10, 29, 15, 30)
    expect(fromDateWithRegisterTime('2026-11-30', now)).toBe(
      fromDateTimeInput('2026-11-30', '15:30')
    )
  })
})
