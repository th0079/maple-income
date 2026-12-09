import { describe, expect, it } from 'vitest'
import {
  buildTrendAreaPath,
  buildTrendPath,
  formatAchievementPercent,
  getClearBarState,
  getWeeklyClearProgress,
  getWeeklyProgress,
  sampleTrendCurve
} from './dashboard'

describe('주간 진행률 (프로필 사진 링)', () => {
  it('클리어 수 / 등록 수 비율을 쓴다', () => {
    expect(getWeeklyProgress(2, 4)).toEqual({ ratio: 0.5, percent: 50, isComplete: false })
  })

  it('다 끝나기 전에는 100%로 올려 보이지 않는다', () => {
    const progress = getWeeklyProgress(199, 200)
    expect(progress.percent).toBe(99)
    expect(progress.isComplete).toBe(false)
  })

  it('모두 클리어하면 완료로 본다', () => {
    expect(getWeeklyProgress(4, 4)).toEqual({ ratio: 1, percent: 100, isComplete: true })
  })

  it('등록한 주간 보스가 없으면 0%이며 완료로 보지 않는다', () => {
    expect(getWeeklyProgress(0, 0)).toEqual({ ratio: 0, percent: 0, isComplete: false })
  })

  it('클리어 수가 등록 수를 넘어도 비율은 1을 넘지 않는다', () => {
    expect(getWeeklyProgress(5, 4)).toEqual({ ratio: 1, percent: 100, isComplete: true })
  })
})

describe('수익 추세 곡선', () => {
  it('그리는 경로는 예전과 같다', () => {
    expect(buildTrendPath([10, 30, 20, 50])).toBe(
      'M 0.0 50.0 C 12.2 46.5, 48.9 30.8, 73.3 29.0 C 97.8 27.3, 122.2 43.0, 146.7 39.5 C 171.1 36.0, 207.8 13.3, 220.0 8.0'
    )
    expect(buildTrendAreaPath([0, 5])).toBe(
      'M 0.0 50.0 C 36.7 43.0, 183.3 15.0, 220.0 8.0 L 220 56 L 0 56 Z'
    )
    expect(buildTrendPath([5])).toBe('')
  })

  it('곡선을 점으로 바꾸면 값마다 지나는 점을 지나고 왼쪽에서 오른쪽으로 이어진다', () => {
    const points = sampleTrendCurve([10, 30, 20, 50], 8)
    expect(points).toHaveLength(1 + 3 * 8)
    expect(points[0]).toEqual({ x: 0, y: 50 })
    expect(points[8].x).toBeCloseTo(220 / 3)
    expect(points[8].y).toBeCloseTo(29)
    expect(points[points.length - 1]).toEqual({ x: 220, y: 8 })
    for (let i = 1; i < points.length; i++) expect(points[i].x).toBeGreaterThan(points[i - 1].x)
    expect(sampleTrendCurve([1])).toEqual([])
  })
})

describe('이번 주 보스 클리어 현황 (예상·실현 수익 카드)', () => {
  const base = {
    weeklySelectedBosses: 12,
    weeklyClearedBosses: 8,
    monthlySelectedBosses: 5,
    monthlyClearedBosses: 1,
    monthlyLockedBosses: 2,
    dailySelectedBosses: 3,
    weeklyDailyClearedTotalCount: 4
  }

  it('월간은 이번 달에 잠긴 보스를 빼고, 일간은 이번 주 처치 횟수 / 보스 수 × 7일로 센다', () => {
    expect(getWeeklyClearProgress(base)).toEqual({
      weekly: { done: 8, total: 12 },
      monthly: { done: 1, total: 3, locked: 2 },
      daily: { done: 4, total: 21, bosses: 3 },
      done: 13,
      total: 36
    })
  })

  it('월간 보스가 모두 잠겼으면 이번 주에 잡을 월간 보스는 0개다', () => {
    const clear = getWeeklyClearProgress({
      ...base,
      monthlyClearedBosses: 0,
      monthlyLockedBosses: 5
    })
    expect(clear.monthly).toEqual({ done: 0, total: 0, locked: 5 })
  })

  it('일간 처치 횟수는 최대 횟수를 넘지 않는다', () => {
    const clear = getWeeklyClearProgress({ ...base, weeklyDailyClearedTotalCount: 30 })
    expect(clear.daily).toEqual({ done: 21, total: 21, bosses: 3 })
  })
})

describe('이번 주 보스 클리어 바', () => {
  const clear = { done: 30, total: 36 }

  it('보통은 클리어 수 / 전체 수로 채운다', () => {
    expect(getClearBarState(clear, 50, 100)).toEqual({ ratio: 30 / 36, incomeComplete: false })
  })

  it('실현 수익이 예상 수익과 같아지면 남은 클리어가 있어도 가득 채운다', () => {
    expect(getClearBarState(clear, 100, 100)).toEqual({ ratio: 1, incomeComplete: true })
  })

  it('예상 수익이 0이면 수익 기준으로 채우지 않는다', () => {
    expect(getClearBarState({ done: 0, total: 0 }, 0, 0)).toEqual({
      ratio: 0,
      incomeComplete: false
    })
  })
})

describe('수익 달성률 표기 (소수점 한 자리)', () => {
  it('소수점 한 자리까지 보여 준다', () => {
    expect(formatAchievementPercent(87.46)).toBe('87.4%')
    expect(formatAchievementPercent(50)).toBe('50.0%')
    expect(formatAchievementPercent(100)).toBe('100.0%')
  })

  it('내림으로 잘라 다 채우기 전에는 100.0%로 보이지 않는다', () => {
    expect(formatAchievementPercent(99.96)).toBe('99.9%')
  })

  it('부동소수점 오차로 한 단계 낮게 잘리지 않는다', () => {
    expect(formatAchievementPercent(0.29 * 100)).toBe('29.0%')
  })

  it('숫자가 아니면 0.0%', () => {
    expect(formatAchievementPercent(Number.NaN)).toBe('0.0%')
  })
})
