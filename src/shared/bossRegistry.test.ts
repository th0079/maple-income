import { describe, expect, it } from 'vitest'
import {
  BOSS_MAP,
  bossKey,
  buildBossMap,
  normalizeSeasonBossPrices,
  staleBossPriceOverrideKeys
} from './bossRegistry'

const MEILIN_NORMAL = bossKey('메이린', '노멀')
const MEILIN_HARD = bossKey('메이린', '하드')
const KAI_NORMAL = bossKey('카이', '노멀')
const KAI_HARD = bossKey('카이', '하드')
const JIN_HILLA_HARD = bossKey('진 힐라', '하드')

describe('buildBossMap', () => {
  it('보스별 시즌 보스 가격을 덮은 새 맵을 만들고 공용 BOSS_MAP은 바꾸지 않는다', () => {
    const originalHardPrice = BOSS_MAP.get(MEILIN_HARD)!.price

    const map = buildBossMap({
      byBoss: {
        메이린: { normal: 100_000_000, hard: 300_000_000 },
        카이: { normal: 80_000_000, hard: 250_000_000 }
      }
    })

    expect(map.get(MEILIN_NORMAL)!.price).toBe(100_000_000)
    expect(map.get(MEILIN_HARD)!.price).toBe(300_000_000)
    expect(map.get(KAI_NORMAL)!.price).toBe(80_000_000)
    expect(map.get(KAI_HARD)!.price).toBe(250_000_000)
    expect(BOSS_MAP.get(MEILIN_HARD)!.price).toBe(originalHardPrice)
    // 시즌 보스가 아닌 템플릿은 같은 객체를 그대로 쓴다
    expect(map.get(JIN_HILLA_HARD)).toBe(BOSS_MAP.get(JIN_HILLA_HARD))
  })

  it('예전 단일 형식({ normal, hard })은 메이린 가격으로 호환하고 카이는 기본값(0)으로 둔다', () => {
    const map = buildBossMap({ normal: 100_000_000, hard: 300_000_000 })
    expect(map.get(MEILIN_NORMAL)!.price).toBe(100_000_000)
    expect(map.get(MEILIN_HARD)!.price).toBe(300_000_000)
    expect(map.get(KAI_NORMAL)).toBe(BOSS_MAP.get(KAI_NORMAL))
    expect(map.get(KAI_HARD)).toBe(BOSS_MAP.get(KAI_HARD))

    expect(normalizeSeasonBossPrices({ normal: 100_000_000, hard: 300_000_000 })).toEqual({
      byBoss: {
        카이: { normal: 0, hard: 0, extreme: 0 },
        메이린: { normal: 100_000_000, hard: 300_000_000, extreme: 0 },
        힐데: { normal: 0, hard: 0, extreme: 0 }
      }
    })
  })

  it('힐데는 노멀·하드·익스트림 3단계이며 익스트림 가격을 따로 반영한다', () => {
    for (const difficulty of ['노멀', '하드', '익스트림']) {
      expect(BOSS_MAP.get(bossKey('힐데', difficulty))).toMatchObject({
        price: 0,
        resetType: 'seasonal'
      })
    }
    const prices = { byBoss: { 힐데: { normal: 1, hard: 2, extreme: 3 } } }
    const map = buildBossMap(prices)
    expect(map.get(bossKey('힐데', '익스트림'))?.price).toBe(3)
    expect(map.get(bossKey('힐데', '하드'))?.price).toBe(2)
    // 예전 {normal, hard} 저장 데이터는 메이린에만 적용되고 힐데 익스트림은 0
    const legacy = normalizeSeasonBossPrices({ normal: 5, hard: 6 })
    expect(legacy.byBoss['메이린']).toEqual({ normal: 5, hard: 6, extreme: 0 })
    expect(legacy.byBoss['힐데']).toEqual({ normal: 0, hard: 0, extreme: 0 })
  })

  it('가격이 없으면 기본 템플릿을 그대로 쓴다', () => {
    expect(buildBossMap({ hard: 5 }).get(MEILIN_NORMAL)).toBe(BOSS_MAP.get(MEILIN_NORMAL))
    expect(buildBossMap().get(MEILIN_HARD)).toBe(BOSS_MAP.get(MEILIN_HARD))
    expect(buildBossMap().get(KAI_HARD)).toBe(BOSS_MAP.get(KAI_HARD))
  })

  it('공용 템플릿은 얼려 있어 직접 바꿀 수 없다', () => {
    const template = BOSS_MAP.get(MEILIN_HARD)!
    expect(() => {
      ;(template as { price: number }).price = 1
    }).toThrow(TypeError)
  })
})

describe('직접 넣은 보스 결정 가격', () => {
  const key = bossKey('유피테르', '노멀')
  const base = BOSS_MAP.get(key)!.price

  it('앱 기본 가격이 넣을 때와 같으면 직접 넣은 가격을 쓴다', () => {
    const map = buildBossMap(undefined, { [key]: { price: base + 1_0000_0000, basePrice: base } })
    expect(map.get(key)?.price).toBe(base + 1_0000_0000)
    // 기본 맵과 다른 보스는 그대로
    expect(BOSS_MAP.get(key)?.price).toBe(base)
    expect(map.get(bossKey('발드릭스', '노멀'))).toBe(BOSS_MAP.get(bossKey('발드릭스', '노멀')))
  })

  it('앱이 업데이트되어 기본 가격이 바뀌었으면(넣을 때와 다르면) 쓰지 않고, 정리 대상이다', () => {
    const overrides = { [key]: { price: 99, basePrice: base - 1 } }
    expect(buildBossMap(undefined, overrides).get(key)?.price).toBe(base)
    expect(staleBossPriceOverrideKeys(overrides)).toEqual([key])
  })

  it('시즌 보스·없는 보스·0 이하·숫자가 아닌 가격은 쓰지 않는다', () => {
    const overrides = {
      [MEILIN_NORMAL]: { price: 5, basePrice: BOSS_MAP.get(MEILIN_NORMAL)!.price },
      [KAI_NORMAL]: { price: 5, basePrice: BOSS_MAP.get(KAI_NORMAL)!.price },
      없는보스__노멀: { price: 5, basePrice: 0 },
      [bossKey('발드릭스', '노멀')]: {
        price: 0,
        basePrice: BOSS_MAP.get(bossKey('발드릭스', '노멀'))!.price
      },
      [bossKey('림보', '노멀')]: {
        price: Number.NaN,
        basePrice: BOSS_MAP.get(bossKey('림보', '노멀'))!.price
      }
    }
    expect(staleBossPriceOverrideKeys(overrides).sort()).toEqual(Object.keys(overrides).sort())
    expect(
      buildBossMap({ byBoss: { 메이린: { normal: 7 }, 카이: { normal: 9 } } }, overrides).get(
        MEILIN_NORMAL
      )?.price
    ).toBe(7)
    expect(
      buildBossMap({ byBoss: { 메이린: { normal: 7 }, 카이: { normal: 9 } } }, overrides).get(
        KAI_NORMAL
      )?.price
    ).toBe(9)
  })
})
