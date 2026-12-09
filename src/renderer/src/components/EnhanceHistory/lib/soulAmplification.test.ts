import { describe, expect, it } from 'vitest'
import {
  SOUL_AMPLIFICATION_STAGES,
  calculateSoulAmplification,
  formatAmplificationRatePercent,
  getAmplificationRate,
  getExpectedAmplificationAttempts,
  getFailuresFromAmplificationRate
} from './soulAmplification'

const stage = (level: number): (typeof SOUL_AMPLIFICATION_STAGES)[number] =>
  SOUL_AMPLIFICATION_STAGES.find((candidate) => candidate.level === level)!

describe('소울 증폭 확률', () => {
  it('실패할 때마다 확률이 오르고, 보장 횟수만큼 실패하면 다음은 100%', () => {
    expect(getAmplificationRate(stage(1), 0)).toBe(0.05)
    expect(getAmplificationRate(stage(1), 3)).toBe(0.08)
    expect(getAmplificationRate(stage(4), 10)).toBe(0.045)
    expect(getAmplificationRate(stage(1), 24)).toBe(0.29)
    expect(getAmplificationRate(stage(1), 25)).toBe(1)
  })

  it('기대 시도·최대 시도 (공식 표: 최대 시도 = 보장 횟수 + 1)', () => {
    // 기대값은 파이썬으로 따로 계산한 값 (Σ 그 시도까지 실패가 이어질 확률)
    const expected = [
      [1, 9.178244, 26],
      [2, 12.62429, 34],
      [3, 16.135231, 44],
      [4, 19.11057, 51]
    ] as const
    for (const [level, attempts, maxAttempts] of expected) {
      const result = getExpectedAmplificationAttempts(stage(level))
      expect(result.attempts).toBeCloseTo(attempts, 5)
      expect(result.maxAttempts).toBe(maxAttempts)
    }
  })

  it('이미 실패한 횟수(게이지)에서 이어서 계산한다', () => {
    const result = getExpectedAmplificationAttempts(stage(1), 10)
    expect(result.attempts).toBeCloseTo(5.307677, 5)
    expect(result.maxAttempts).toBe(16)
    // 게이지가 가득 찬 상태면 한 번에 성공
    expect(getExpectedAmplificationAttempts(stage(1), 25)).toEqual({ attempts: 1, maxAttempts: 1 })
    expect(getExpectedAmplificationAttempts(stage(1), 99)).toEqual({ attempts: 1, maxAttempts: 1 })
  })

  it('현재 성공률(%)로 실패 횟수를 역산한다 (전 단계·전 횟수 왕복 일치 및 경계값 처리)', () => {
    for (const s of SOUL_AMPLIFICATION_STAGES) {
      for (let failures = 0; failures <= s.guaranteeFailures; failures += 1) {
        const rateText = formatAmplificationRatePercent(getAmplificationRate(s, failures))
        expect(getFailuresFromAmplificationRate(s, Number(rateText))).toBe(failures)
      }
    }

    // 소수점 구간·가까운 단계 반올림·경계값
    expect(getFailuresFromAmplificationRate(stage(2), 3.6)).toBe(1)
    expect(getFailuresFromAmplificationRate(stage(2), 4.2)).toBe(2)
    expect(getFailuresFromAmplificationRate(stage(2), 3.7)).toBe(1)
    expect(getFailuresFromAmplificationRate(stage(4), 4.5)).toBe(10)
    // 기본 확률보다 낮으면 0회, 일반 최대치 초과 ~ 100% 미만은 보장 직전(guaranteeFailures - 1)
    expect(getFailuresFromAmplificationRate(stage(1), 1)).toBe(0)
    expect(getFailuresFromAmplificationRate(stage(1), 50)).toBe(24)
    expect(getFailuresFromAmplificationRate(stage(4), 30)).toBe(49)
    // 100% 이상이면 보장 실패 횟수
    expect(getFailuresFromAmplificationRate(stage(1), 100)).toBe(25)
    expect(getFailuresFromAmplificationRate(stage(4), 100)).toBe(50)
    // 0 이하·유효하지 않은 숫자는 null
    expect(getFailuresFromAmplificationRate(stage(1), 0)).toBeNull()
    expect(getFailuresFromAmplificationRate(stage(1), -5)).toBeNull()
    expect(getFailuresFromAmplificationRate(stage(1), Number.NaN)).toBeNull()
    expect(getFailuresFromAmplificationRate(stage(1), Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('성공 확률(0~1)을 부동소수 오차 없는 백분율 문자열로 표기한다', () => {
    expect(formatAmplificationRatePercent(0.05)).toBe('5')
    expect(formatAmplificationRatePercent(0.036)).toBe('3.6')
    expect(formatAmplificationRatePercent(0.222)).toBe('22.2')
    expect(formatAmplificationRatePercent(0.015)).toBe('1.5')
    expect(formatAmplificationRatePercent(1)).toBe('100')
  })
})

describe('calculateSoulAmplification', () => {
  it('지금 단계 다음부터 목표 단계까지 메소·에테르 환산을 더한다', () => {
    const result = calculateSoulAmplification({
      currentLevel: 2,
      targetLevel: 4,
      currentFailures: 0,
      etherPrices: { 3: 1_000_000_000, 4: 2_000_000_000 }
    })
    expect(result?.stages.map((item) => item.level)).toEqual([3, 4])
    const [three, four] = result!.stages
    // 금액 ÷ 1회 비용 = 기대 시도 (소수 6자리 기대값이라 시도 단위로 비교)
    expect(three.meso / 1_750_000_000).toBeCloseTo(16.135231, 5)
    expect(three.etherMeso / 1_000_000_000).toBeCloseTo(16.135231, 5)
    expect(four.total / (2_750_000_000 + 2_000_000_000)).toBeCloseTo(19.11057, 5)
    expect(four.worstTotal).toBe(51 * (2_750_000_000 + 2_000_000_000))
    expect(result!.total).toBeCloseTo(three.total + four.total, 0)
  })

  it('이미 실패한 횟수는 첫 단계에만 쓰고, 시세를 모르면 에테르는 0으로 본다', () => {
    const result = calculateSoulAmplification({
      currentLevel: 0,
      targetLevel: 2,
      currentFailures: 10,
      etherPrices: {}
    })
    expect(result?.stages.map((item) => [item.level, item.startFailures])).toEqual([
      [1, 10],
      [2, 0]
    ])
    expect(result?.stages[0].firstRate).toBe(0.15)
    expect(result?.etherMeso).toBe(0)
  })

  it('목표가 지금 단계보다 높지 않으면 계산하지 않는다', () => {
    expect(
      calculateSoulAmplification({ currentLevel: 3, targetLevel: 3, etherPrices: {} } as never)
    ).toBeNull()
  })
})
