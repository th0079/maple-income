import { describe, expect, it } from 'vitest'
import type { BarData } from './incomePage'
import { BREAK_BAND_H, BREAK_GAP_H, buildIncomeChartAxis } from './incomeChartAxis'

const EOK = 100_000_000
const CHART_H = 300

const bar = (crystalIncome: number, extra: Partial<BarData> = {}): BarData => ({
  label: '',
  crystalIncome,
  dropIncome: 0,
  ledgerNet: 0,
  ...extra
})

/** 보통 주 여러 개 + 큰 주 하나 */
const withOutlier = [
  bar(50 * EOK),
  bar(40 * EOK),
  bar(30 * EOK),
  bar(70 * EOK),
  bar(7000 * EOK),
  bar(60 * EOK)
]

describe('buildIncomeChartAxis', () => {
  it('격차가 크지 않으면 축을 끊지 않고 위아래 높이 합이 차트 높이다', () => {
    const axis = buildIncomeChartAxis([bar(100 * EOK), bar(40 * EOK), bar(80 * EOK)], CHART_H)
    expect(axis.breaks).toEqual([])
    expect(axis.topH + axis.bottomH).toBeCloseTo(CHART_H)
    expect(axis.bottomH).toBe(0)
    expect(axis.toLength(axis.ticks[0])).toBeCloseTo(CHART_H)
    expect(axis.ticks[axis.ticks.length - 1]).toBe(0)
  })

  it('유난히 큰 주가 있으면 위쪽에 축 단절을 두고 보통 막대가 대부분의 높이를 쓴다', () => {
    const axis = buildIncomeChartAxis(withOutlier, CHART_H)
    expect(axis.breaks).toHaveLength(1)
    expect(axis.breaks[0].center).toBeGreaterThan(0)
    // 보통 막대(70억)가 차트 높이의 절반 이상을 쓴다 (단절이 없으면 1%도 안 됨)
    expect(axis.toLength(70 * EOK)).toBeGreaterThan(CHART_H / 2)
    // 큰 주는 절단선 위 띠 안에 그려진다
    const outlier = axis.toLength(7000 * EOK)
    expect(outlier).toBeGreaterThan(axis.breaks[0].center + BREAK_GAP_H / 2)
    expect(outlier).toBeLessThanOrEqual(axis.topH)
    expect(axis.topH).toBeCloseTo(CHART_H)
  })

  it('길이는 값에 대해 단조 증가하고 0은 0이다', () => {
    const axis = buildIncomeChartAxis(withOutlier, CHART_H)
    const values = [0, 10, 50, 70, 100, 6500, 7000, 7300].map((v) => v * EOK)
    const lengths = values.map(axis.toLength)
    expect(lengths[0]).toBe(0)
    for (let i = 1; i < lengths.length; i++) {
      expect(lengths[i]).toBeGreaterThanOrEqual(lengths[i - 1])
    }
  })

  it('눈금은 위에서 아래로 정렬되고, 띠 눈금은 띠 안에 있다', () => {
    const axis = buildIncomeChartAxis(withOutlier, CHART_H)
    for (let i = 1; i < axis.ticks.length; i++) {
      expect(axis.ticks[i]).toBeLessThan(axis.ticks[i - 1])
    }
    expect(axis.ticks[0]).toBeGreaterThanOrEqual(7000 * EOK)
    expect(axis.toLength(axis.ticks[0])).toBeCloseTo(axis.topH)
    const bandBottom = axis.topH - BREAK_BAND_H
    const bandTicks = axis.ticks.filter((v) => axis.toLength(v) > bandBottom - 0.5)
    expect(bandTicks.length).toBeGreaterThanOrEqual(1)
  })

  it('큰 손실도 아래쪽에 축 단절을 두어 손실 막대가 차트를 차지하지 않는다', () => {
    const data = [
      bar(50 * EOK),
      bar(40 * EOK, { ledgerNet: -10 * EOK }),
      bar(60 * EOK),
      bar(30 * EOK, { ledgerNet: -4000 * EOK }),
      bar(70 * EOK)
    ]
    const axis = buildIncomeChartAxis(data, CHART_H)
    expect(axis.breaks.some((b) => b.center < 0)).toBe(true)
    expect(axis.topH).toBeGreaterThan(axis.bottomH)
    expect(-axis.toLength(-4000 * EOK)).toBeLessThanOrEqual(axis.bottomH + 0.5)
    expect(axis.ticks.some((v) => v <= -4000 * EOK)).toBe(true)
    expect(axis.topH + axis.bottomH).toBeCloseTo(CHART_H)
  })

  it('예상 수익도 막대 크기로 본다', () => {
    const axis = buildIncomeChartAxis(
      [bar(10 * EOK, { expectedIncome: 90 * EOK }), bar(80 * EOK)],
      CHART_H
    )
    expect(axis.toLength(90 * EOK)).toBeLessThanOrEqual(axis.topH)
    expect(axis.ticks[0]).toBeGreaterThanOrEqual(90 * EOK)
  })

  it('작은 손실만 있으면 끊지 않고 0 아래로 확장한다', () => {
    const axis = buildIncomeChartAxis(
      [bar(100 * EOK, { ledgerNet: -30 * EOK }), bar(80 * EOK)],
      CHART_H
    )
    expect(axis.breaks).toEqual([])
    expect(axis.bottomH).toBeGreaterThan(0)
    expect(axis.ticks.some((v) => v < 0)).toBe(true)
    expect(-axis.toLength(-30 * EOK)).toBeLessThanOrEqual(axis.bottomH)
  })

  it('데이터가 없어도 유한한 축을 만든다', () => {
    const axis = buildIncomeChartAxis([], CHART_H)
    expect(axis.topH).toBeCloseTo(CHART_H)
    expect(axis.ticks).toContain(0)
    expect(Number.isFinite(axis.toLength(1))).toBe(true)
  })

  it('눈금 사이가 글자가 붙지 않을 만큼 벌어진다', () => {
    for (const data of [
      withOutlier,
      [bar(147 * EOK), bar(20 * EOK, { ledgerNet: -420 * EOK }), bar(25 * EOK), bar(30 * EOK)]
    ]) {
      const axis = buildIncomeChartAxis(data, CHART_H)
      const lengths = axis.ticks.map(axis.toLength)
      for (let i = 1; i < lengths.length; i++) {
        expect(lengths[i - 1] - lengths[i]).toBeGreaterThanOrEqual(17.5)
      }
    }
  })
})
