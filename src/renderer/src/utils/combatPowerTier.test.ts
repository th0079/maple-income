import { describe, expect, it } from 'vitest'
import { COMBAT_POWER_TIERS, combatPowerTier } from './combatPowerTier'

describe('전투력 구간 색', () => {
  it('5천만·1억·1억 5천·2억·3억·5억·7억·10억·15억·20억을 경계로 나눈다', () => {
    const labelOf = (value: number): string => combatPowerTier(value).label
    expect(labelOf(49_999_999)).toBe('5천만 미만')
    expect(labelOf(50_000_000)).toBe('5천만 이상')
    expect(labelOf(99_999_999)).toBe('5천만 이상')
    expect(labelOf(100_000_000)).toBe('1억 이상')
    expect(labelOf(150_000_000)).toBe('1억 5천 이상')
    expect(labelOf(200_000_000)).toBe('2억 이상')
    expect(labelOf(308_695_624)).toBe('3억 이상')
    expect(labelOf(500_000_000)).toBe('5억 이상')
    expect(labelOf(700_000_000)).toBe('7억 이상')
    expect(labelOf(1_000_000_000)).toBe('10억 이상')
    expect(labelOf(1_500_000_000)).toBe('15억 이상')
    expect(labelOf(2_000_000_000)).toBe('20억 이상')
    expect(labelOf(9_000_000_000)).toBe('20억 이상')
  })

  it('0·음수·잘못된 값은 가장 낮은 구간, 구간은 높은 것부터 겹치지 않게 적혀 있다', () => {
    expect(combatPowerTier(0).label).toBe('5천만 미만')
    expect(combatPowerTier(-1).label).toBe('5천만 미만')
    expect(combatPowerTier(Number.NaN).label).toBe('5천만 미만')
    const mins = COMBAT_POWER_TIERS.map((tier) => tier.min)
    expect(mins).toEqual([...mins].sort((a, b) => b - a))
    expect(new Set(mins).size).toBe(mins.length)
  })
})
