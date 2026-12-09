import { describe, expect, it } from 'vitest'
import {
  appendSolErdaPriceHistory,
  calcVisiblePriceCardCount,
  filterSolErdaPriceHistory,
  normalizeSolErdaPriceHistory,
  removeSolErdaPriceHistoryAt,
  summarizeSolErdaPriceHistory
} from './solErdaPriceHistory'

describe('normalizeSolErdaPriceHistory', () => {
  it('배열이 아니면 빈 배열을 반환하고 잘못된 가격·날짜를 거른 뒤 시간순으로 정렬한다', () => {
    expect(normalizeSolErdaPriceHistory(null)).toEqual([])
    expect(normalizeSolErdaPriceHistory('bad')).toEqual([])

    const result = normalizeSolErdaPriceHistory([
      { price: 5_200_000.8, date: '2026-11-20T09:00:00.000Z' },
      { price: 0, date: '2026-11-18T09:00:00.000Z' },
      { price: -100, date: '2026-11-18T09:00:00.000Z' },
      { price: 4_800_000, date: 'not-a-date' },
      null,
      { price: 4_500_000, date: '2026-11-10T09:00:00.000Z' }
    ])

    expect(result).toEqual([
      { price: 4_500_000, date: '2026-11-10T09:00:00.000Z' },
      { price: 5_200_000, date: '2026-11-20T09:00:00.000Z' }
    ])
  })
})

describe('appendSolErdaPriceHistory', () => {
  it('기존 시세가 있었고 이력이 비어 있으면 직전 시세를 1분 앞선 점으로 먼저 시드한다', () => {
    const next = appendSolErdaPriceHistory([], 4_500_000, 5_000_000, '2026-11-23T01:00:00.000Z')
    expect(next).toEqual([
      { price: 4_500_000, date: '2026-11-23T00:59:00.000Z' },
      { price: 5_000_000, date: '2026-11-23T01:00:00.000Z' }
    ])
  })

  it('같은 가격으로 다시 저장할 때는 중복 점을 쌓지 않고, 0 이하 입력도 0원을 남기지 않는다', () => {
    const first = appendSolErdaPriceHistory([], 0, 5_000_000, '2026-11-23T01:00:00.000Z')
    expect(first).toEqual([{ price: 5_000_000, date: '2026-11-23T01:00:00.000Z' }])

    const same = appendSolErdaPriceHistory(first, 5_000_000, 5_000_000, '2026-11-23T02:00:00.000Z')
    expect(same).toEqual(first)

    const cleared = appendSolErdaPriceHistory(first, 5_000_000, 0, '2026-11-23T03:00:00.000Z')
    expect(cleared).toEqual(first)
  })
})

describe('removeSolErdaPriceHistoryAt', () => {
  const sample = [
    { price: 4_000_000, date: '2026-11-01T00:00:00.000Z' },
    { price: 4_500_000, date: '2026-11-10T00:00:00.000Z' },
    { price: 5_000_000, date: '2026-11-20T00:00:00.000Z' }
  ]

  it('과거 항목을 지우면 현재 시세를 유지하고, 최신 항목을 지우면 직전 시세로 되돌린다', () => {
    expect(removeSolErdaPriceHistoryAt(sample, 0, 5_000_000)).toEqual({
      price: 5_000_000,
      history: sample.slice(1)
    })

    expect(removeSolErdaPriceHistoryAt(sample, 2, 5_000_000)).toEqual({
      price: 4_500_000,
      history: sample.slice(0, 2)
    })

    expect(removeSolErdaPriceHistoryAt(sample.slice(0, 1), 0, 4_000_000)).toEqual({
      price: 0,
      history: []
    })
  })

  it('범위 밖 인덱스면 변경하지 않는다', () => {
    expect(removeSolErdaPriceHistoryAt(sample, -1, 5_000_000)).toEqual({
      price: 5_000_000,
      history: sample
    })
    expect(removeSolErdaPriceHistoryAt(sample, 9, 5_000_000)).toEqual({
      price: 5_000_000,
      history: sample
    })
  })
})

describe('filterSolErdaPriceHistory & summarizeSolErdaPriceHistory', () => {
  const nowMs = Date.parse('2026-11-23T00:00:00.000Z')
  const history = [
    { price: 4_000_000, date: '2026-10-15T00:00:00.000Z' },
    { price: 4_500_000, date: '2026-11-10T00:00:00.000Z' },
    { price: 5_000_000, date: '2026-11-20T00:00:00.000Z' }
  ]

  it('기간별(7d/30d/all) 필터와 평균·직전 대비 변동 요약을 정확히 계산한다', () => {
    expect(filterSolErdaPriceHistory(history, '7d', nowMs)).toEqual([history[2]])
    expect(filterSolErdaPriceHistory(history, '30d', nowMs)).toEqual([history[1], history[2]])
    expect(filterSolErdaPriceHistory(history, 'all', nowMs)).toEqual(history)

    const summary = summarizeSolErdaPriceHistory(history)
    expect(summary).toMatchObject({
      latest: history[2],
      previous: history[1],
      diff: 500_000,
      average: 4_500_000,
      avgDiff: 500_000,
      min: 4_000_000,
      max: 5_000_000
    })
    expect(summary.diffPct).toBeCloseTo(11.111, 2)
    expect(summary.avgDiffPct).toBeCloseTo(11.111, 2)
  })
})

describe('calcVisiblePriceCardCount', () => {
  it('폭이 0 이하이거나 유효하지 않으면 기본 표시 수(6)를 반환한다', () => {
    expect(calcVisiblePriceCardCount(0)).toBe(6)
    expect(calcVisiblePriceCardCount(-200)).toBe(6)
    expect(calcVisiblePriceCardCount(Number.NaN)).toBe(6)
  })

  it('컨테이너 폭에 따라 한 줄 카드 수를 동적으로 계산하고 최소(2)·최대(12) 범위를 지킨다', () => {
    expect(calcVisiblePriceCardCount(180)).toBe(2)
    expect(calcVisiblePriceCardCount(560)).toBe(5)
    expect(calcVisiblePriceCardCount(800)).toBe(7)
    expect(calcVisiblePriceCardCount(1150)).toBe(10)
    expect(calcVisiblePriceCardCount(2000)).toBe(12)
  })
})
