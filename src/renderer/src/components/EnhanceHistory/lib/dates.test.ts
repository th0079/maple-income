import { describe, expect, it } from 'vitest'
import { getHistoryAllStartDate, getPresetRange, STARFORCE_REVAMP_DATE } from './dates'

describe("강화 기록 '전체' 기간", () => {
  it('스타포스 개편일(2025.03.20)부터 시작한다', () => {
    expect(getHistoryAllStartDate('2026-09-29')).toBe(STARFORCE_REVAMP_DATE)
  })

  it('최근 2년 제한이 개편일보다 늦으면 제한 시작일을 따른다', () => {
    expect(getHistoryAllStartDate('2027-09-29')).toBe('2025-09-30')
  })

  it("'전체' 프리셋 범위에 쓰인다", () => {
    expect(getPresetRange('all').startDate >= STARFORCE_REVAMP_DATE).toBe(true)
  })
})
