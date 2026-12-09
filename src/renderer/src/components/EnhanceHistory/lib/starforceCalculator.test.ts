import { describe, expect, it } from 'vitest'
import {
  calculateStarforceExpectation,
  getRecoverySpareCount,
  getStarforceMaxStar,
  type StarforceCalcInput
} from './starforceCalculator'
import { getStarforceBaseCostByLevel } from './starforce'

const base: StarforceCalcInput = {
  level: 200,
  currentStar: 0,
  targetStar: 1,
  spareCost: 0,
  mvp: 'bronze',
  pcRoom: false,
  event: 'none',
  safeguardStars: [],
  recoveryStars: [],
  optimize: false
}

function cost(star: number, level = 200): number {
  return getStarforceBaseCostByLevel(level, star)!
}

describe('calculateStarforceExpectation', () => {
  it('14성 이하는 1회 비용 ÷ 성공 확률 (스타캐치 적용)', () => {
    const result = calculateStarforceExpectation(base)!
    expect(result.stages).toHaveLength(1)
    expect(result.meso).toBeCloseTo(cost(0) / 0.9975, 3)
    expect(result.attempts).toBeCloseTo(1 / 0.9975, 6)
    expect(result.spares).toBe(0)
    expect(result.destroys).toBe(0)
  })

  it('15성에서 파괴되면 노작 1개로 12성 복구 후 다시 올라온다', () => {
    const result = calculateStarforceExpectation({ ...base, currentStar: 15, targetStar: 16 })!
    const climb = cost(12) / 0.42 + cost(13) / 0.3675 + cost(14) / 0.315
    const destroy = ((2.1 / 100) * (1 - 0.315)) / (1 - 0.3)
    expect(result.stages).toHaveLength(1)
    expect(result.meso).toBeCloseTo((cost(15) + destroy * climb) / 0.315, 0)
    expect(result.spares).toBeCloseTo(destroy / 0.315, 9)
    expect(result.destroys).toBeCloseTo(destroy / 0.315, 9)
  })

  it('흔적 복구는 같은 별로 되돌리므로 다시 올라오는 비용이 없다', () => {
    const result = calculateStarforceExpectation({
      ...base,
      currentStar: 15,
      targetStar: 16,
      recoveryStars: [15]
    })!
    const destroy = ((2.1 / 100) * (1 - 0.315)) / (1 - 0.3)
    const recovery = 54.15 * 200 ** 3
    expect(result.meso).toBeCloseTo((cost(15) + destroy * recovery) / 0.315, 0)
    expect(result.recoveryMeso).toBeCloseTo((destroy * recovery) / 0.315, 0)
    expect(result.stages[0].plan).toEqual({ safeguard: false, trace: true })
  })

  it('흔적 복구 메소는 다시 오르는 아래 단계의 복구 메소까지 더한다', () => {
    const result = calculateStarforceExpectation({
      ...base,
      currentStar: 22,
      targetStar: 24,
      recoveryStars: [22]
    })!
    const [stage22, stage23] = result.stages
    const recovery = 3026 * 200 ** 3
    expect(stage23.recoveryMeso).toBeCloseTo(
      (stage23.destroyRate * (recovery + stage22.recoveryMeso)) / stage23.successRate,
      0
    )
    expect(result.recoveryMeso).toBeLessThan(result.meso)
    // 12성 복구만 쓰면 복구 메소가 없다
    expect(
      calculateStarforceExpectation({ ...base, currentStar: 15, targetStar: 22 })!.recoveryMeso
    ).toBe(0)
  })

  it('23성 이상 흔적은 22성으로 복구하고 장비 4개가 든다', () => {
    const result = calculateStarforceExpectation({
      ...base,
      currentStar: 22,
      targetStar: 24,
      recoveryStars: [22]
    })!
    const stage23 = result.stages.find((stage) => stage.fromStar === 23)!
    const stage22 = result.stages.find((stage) => stage.fromStar === 22)!
    // 23성 파괴 → 22성 복구 → 22→23을 다시 오른다
    expect(stage23.spares).toBeCloseTo(
      (stage23.destroyRate * (4 + stage22.spares)) / stage23.successRate,
      9
    )
  })

  it('파괴 방지는 파괴가 없고 기본 비용의 200%가 할인 없이 붙는다', () => {
    const result = calculateStarforceExpectation({
      ...base,
      currentStar: 15,
      targetStar: 16,
      event: 'costDiscount',
      safeguardStars: [15]
    })!
    expect(result.destroys).toBe(0)
    expect(result.stages[0].attemptCost).toBeCloseTo(cost(15) * 0.7 + cost(15) * 2, 6)
  })

  it('MVP·PC방 할인은 17성까지 오르는 강화에만 합산해 붙는다', () => {
    const at16 = calculateStarforceExpectation({
      ...base,
      currentStar: 16,
      targetStar: 18,
      mvp: 'diamond',
      pcRoom: true,
      safeguardStars: [16, 17]
    })!
    expect(at16.stages[0].attemptCost).toBeCloseTo(cost(16) * 0.85 + cost(16) * 2, 6)
    expect(at16.stages[1].attemptCost).toBeCloseTo(cost(17) * 3, 6)
  })

  it('파괴 확률 감소 이벤트는 21성 이하에만 적용된다', () => {
    const plain = calculateStarforceExpectation({ ...base, currentStar: 21, targetStar: 23 })!
    const event = calculateStarforceExpectation({
      ...base,
      currentStar: 21,
      targetStar: 23,
      event: 'destroyDecrease'
    })!
    expect(event.stages[0].destroyRate).toBeLessThan(plain.stages[0].destroyRate)
    expect(event.stages[1].destroyRate).toBeCloseTo(plain.stages[1].destroyRate, 12)
  })

  it('최적화: 노작이 공짜면 메소가 덜 드는 15·20·21성만 흔적 복구, 비싸면 파괴 방지·흔적 복구를 더 쓴다', () => {
    const input = { ...base, currentStar: 15, targetStar: 22, optimize: true }
    const free = calculateStarforceExpectation({ ...input, spareCost: 0 })!
    expect(free.stages.map((stage) => stage.plan.trace)).toEqual([
      true,
      false,
      false,
      false,
      false,
      true,
      true
    ])
    expect(free.stages.some((stage) => stage.plan.safeguard)).toBe(false)
    const pricey = calculateStarforceExpectation({ ...input, spareCost: 100_000_000_000 })!
    expect(pricey.stages.some((stage) => stage.plan.safeguard || stage.plan.trace)).toBe(true)
    // 최적화 결과는 직접 고른 어떤 조합보다 비싸지 않다
    const manual = calculateStarforceExpectation({
      ...input,
      optimize: false,
      spareCost: 100_000_000_000,
      safeguardStars: [15, 16],
      recoveryStars: [15, 16, 17, 18, 19, 20, 21]
    })!
    expect(pricey.total).toBeLessThanOrEqual(manual.total)
  })

  it('12성 복구로 내려가 다시 오르는 단계도 거칠 수 있는 단계에 넣는다', () => {
    const traceOnly = calculateStarforceExpectation({
      ...base,
      currentStar: 21,
      targetStar: 22,
      recoveryStars: [21]
    })!
    expect(traceOnly.reachableStages.map((stage) => stage.fromStar)).toEqual([21])
    const toBase = calculateStarforceExpectation({
      ...base,
      currentStar: 21,
      targetStar: 22,
      safeguardStars: [15]
    })!
    expect(toBase.stages.map((stage) => stage.fromStar)).toEqual([21])
    expect(toBase.reachableStages[0].fromStar).toBe(12)
    expect(toBase.reachableStages.find((stage) => stage.fromStar === 15)?.plan.safeguard).toBe(true)
  })

  it('레벨에 맞지 않는 별·잘못된 범위는 계산하지 않는다', () => {
    expect(calculateStarforceExpectation({ ...base, level: 130, targetStar: 21 })).toBeNull()
    expect(calculateStarforceExpectation({ ...base, currentStar: 5, targetStar: 5 })).toBeNull()
    expect(calculateStarforceExpectation({ ...base, level: 0 })).toBeNull()
  })
})

describe('흔적 복구·최대 별', () => {
  it('필요한 장비 개수', () => {
    expect([15, 18, 19, 20, 21, 22].map(getRecoverySpareCount)).toEqual([1, 1, 2, 2, 3, 4])
  })

  it('레벨별 최대 별', () => {
    expect([94, 100, 110, 120, 130, 140, 200].map(getStarforceMaxStar)).toEqual([
      5, 8, 10, 15, 20, 30, 30
    ])
  })
})
