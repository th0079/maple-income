import { describe, expect, it } from 'vitest'
import { calculateSpectrumExpectation, type SpectrumStatInput } from './spectrumCalculator'

const all = (level: number, target: number | null, count = 6): SpectrumStatInput[] =>
  Array.from({ length: count }, () => ({ level, target }))

describe('calculateSpectrumExpectation', () => {
  it('0레벨에서 6개 스탯을 모두 올리는 평균·50%·90% 횟수', () => {
    // 독립 스크립트로 계산한 값 (50레벨 4,480회·448억은 공개 시뮬레이터 평균과 같다)
    const expected: [number, number, number, number][] = [
      [10, 398.3, 361, 652],
      [20, 785.6, 737, 1169],
      [30, 1442.9, 1362, 2081],
      [40, 2658.9, 2510, 3808],
      [50, 4479.6, 4249, 6319]
    ]
    for (const [target, tries, median, p90] of expected) {
      const result = calculateSpectrumExpectation(all(0, target))
      expect(result?.tries).toBeCloseTo(tries, 0)
      expect(result?.medianTries).toBe(median)
      expect(result?.p90Tries).toBe(p90)
    }
  })

  it('강화 1회에 1,000만 메소와 어센틱코어 10개를 쓴다', () => {
    const result = calculateSpectrumExpectation(all(0, 50))
    expect(result?.meso).toBeCloseTo((result?.tries ?? 0) * 10_000_000, 0)
    expect(result?.cores).toBeCloseTo((result?.tries ?? 0) * 10, 5)
  })

  it('목표를 뺀 스탯과 이미 닿은 스탯은 횟수에 넣지 않는다', () => {
    const one = calculateSpectrumExpectation(all(0, 50, 1))
    expect(one?.tries).toBeCloseTo(2560.3, 0)
    const mixed = calculateSpectrumExpectation([
      { level: 0, target: 50 },
      { level: 12, target: null },
      { level: 50, target: 50 },
      { level: 34, target: 30 }
    ])
    expect(mixed?.tries).toBeCloseTo(one?.tries ?? 0, 6)
  })

  it('현재 레벨이 높을수록 적게 들고, 스탯마다 레벨·목표가 달라도 계산한다', () => {
    const from20 = calculateSpectrumExpectation(all(20, 50))?.tries ?? 0
    const from25 = calculateSpectrumExpectation(all(25, 50))?.tries ?? 0
    expect(from25).toBeLessThan(from20)
    const mixed = calculateSpectrumExpectation([
      { level: 20, target: 50 },
      { level: 3, target: 20 }
    ])
    // 함께 강화하므로 더 오래 걸리는 쪽보다 많고 둘을 따로 하는 합보다 적다
    const slow = calculateSpectrumExpectation([{ level: 20, target: 50 }])?.tries ?? 0
    const fast = calculateSpectrumExpectation([{ level: 3, target: 20 }])?.tries ?? 0
    expect(mixed?.tries).toBeGreaterThan(slow)
    expect(mixed?.tries).toBeLessThan(slow + fast)
  })

  it('남은 목표가 없거나 입력이 잘못되면 null', () => {
    expect(calculateSpectrumExpectation([])).toBeNull()
    expect(calculateSpectrumExpectation(all(50, 50))).toBeNull()
    expect(calculateSpectrumExpectation(all(0, null))).toBeNull()
    expect(calculateSpectrumExpectation(all(Number.NaN, 50))).toBeNull()
    expect(calculateSpectrumExpectation(all(51, 50))).toBeNull()
    expect(calculateSpectrumExpectation(all(0, 15))).toBeNull()
  })
})
