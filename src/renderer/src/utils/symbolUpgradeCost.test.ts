import { describe, expect, it } from 'vitest'
import type { LedgerEntry, SymbolEquipment } from '@shared/types'
import {
  SYMBOL_CATALOG,
  SYMBOL_UPGRADE_CATEGORY,
  buildSymbolUpgradeDrafts,
  calcSymbolNextLevelMeso,
  calcSymbolRangeMeso,
  formatSymbolUpgradeMemo,
  getSymbolReachableLevel,
  getSymbolRequiredGrowth,
  isSymbolDraftRegistered,
  parseSymbolEquipmentResponse
} from './symbolUpgradeCost'

function symbolItem(name: string, level: number): SymbolEquipment {
  return {
    symbol_name: name,
    symbol_icon: `https://example.com/${encodeURIComponent(name)}.png`,
    symbol_description: '',
    symbol_force: '0',
    symbol_level: level,
    symbol_str: '0',
    symbol_dex: '0',
    symbol_int: '0',
    symbol_luk: '0',
    symbol_hp: '0',
    symbol_drop_rate: '0%',
    symbol_meso_rate: '0%',
    symbol_exp_rate: '0%',
    symbol_growth_count: 0,
    symbol_require_growth_count: 0
  }
}

describe('calcSymbolNextLevelMeso & calcSymbolRangeMeso', () => {
  it('카탈로그는 아케인 6종·어센틱 6종·그랜드 어센틱 2종 총 14종을 포함한다', () => {
    expect(SYMBOL_CATALOG).toHaveLength(14)
  })

  it('아케인·어센틱·그랜드 어센틱 단건 및 다단계 구간 합계 비용을 정확히 계산한다', () => {
    expect(calcSymbolNextLevelMeso(1, '아케인심볼 : 소멸의 여로')).toBe(1_690_000)
    expect(calcSymbolNextLevelMeso(1, '아케인심볼 : 츄츄 아일랜드')).toBe(1_930_000)
    expect(calcSymbolNextLevelMeso(6, '어센틱심볼 : 아르크스')).toBe(506_100_000)
    expect(calcSymbolNextLevelMeso(1, '그랜드 어센틱심볼 : 탈라하트')).toBe(113_600_000)
    expect(calcSymbolNextLevelMeso(10, '그랜드 어센틱심볼 : 기어드락')).toBe(4_708_000_000)

    expect(calcSymbolRangeMeso('어센틱심볼 : 아르크스', 5, 8)).toBe(
      390_000_000 + 506_100_000 + 627_400_000
    )
  })

  it('만렙 이상·잘못된 구간·신규 0→1 획득 비용은 0원을 반환하고 0→3은 1→3 비용만 계산한다', () => {
    expect(calcSymbolRangeMeso('아케인심볼 : 소멸의 여로', 0, 1)).toBe(0)
    expect(calcSymbolRangeMeso('아케인심볼 : 소멸의 여로', 20, 20)).toBe(0)
    expect(calcSymbolRangeMeso('어센틱심볼 : 세르니움', 11, 12)).toBe(0)
    expect(calcSymbolRangeMeso('아케인심볼 : 소멸의 여로', 0, 3)).toBe(1_690_000 + 2_130_000)
  })
})

describe('getSymbolReachableLevel', () => {
  const SERNIUM = '어센틱심볼 : 세르니움'
  const JOURNEY = '아케인심볼 : 소멸의 여로'

  it('모은 개수로 올릴 수 있는 가장 높은 레벨을 구한다', () => {
    // 9→10 909개 + 10→11 1,100개
    expect(getSymbolReachableLevel(SERNIUM, 9, 908)).toBe(9)
    expect(getSymbolReachableLevel(SERNIUM, 9, 909)).toBe(10)
    expect(getSymbolReachableLevel(SERNIUM, 9, 2008)).toBe(10)
    expect(getSymbolReachableLevel(SERNIUM, 9, 2009)).toBe(11)
    expect(getSymbolReachableLevel('그랜드 어센틱심볼 : 탈라하트', 5, 4095)).toBe(11)
    expect(getSymbolReachableLevel(JOURNEY, 1, 12 + 15)).toBe(3)
  })

  it('만렙을 넘지 않는다', () => {
    expect(getSymbolReachableLevel(SERNIUM, 11, 99_999)).toBe(11)
    expect(getSymbolReachableLevel(JOURNEY, 1, 99_999)).toBe(20)
    expect(getSymbolRequiredGrowth(11, SERNIUM)).toBe(0)
    expect(getSymbolRequiredGrowth(20, JOURNEY)).toBe(0)
  })
})

describe('buildSymbolUpgradeDrafts', () => {
  it('전날 대비 레벨이 오른 심볼만 금액 내림차순으로 만들고 0→1·유지·하락은 제외한다', () => {
    const before = [
      symbolItem('아케인심볼 : 소멸의 여로', 19),
      symbolItem('어센틱심볼 : 세르니움', 4),
      symbolItem('어센틱심볼 : 아르크스', 5)
    ]
    const after = [
      symbolItem('아케인심볼 : 소멸의 여로', 20), // +59,140,000
      symbolItem('어센틱심볼 : 세르니움', 4), // 유지 (제외)
      symbolItem('어센틱심볼 : 아르크스', 7), // 390,000,000 + 506,100,000 = 896,100,000
      symbolItem('어센틱심볼 : 오디움', 1), // 신규 0→1 (비용 0, 제외)
      symbolItem('어센틱심볼 : 도원경', 3) // 신규 0→3 (52,200,000 + 132,200,000 = 184,400,000)
    ]

    const drafts = buildSymbolUpgradeDrafts(before, after, '아델', '2026-11-23T03:00:00.000Z')

    expect(
      drafts.map((d) => [d.symbolName, d.fromLevel, d.toLevel, d.baseCost, d.isNewEquip])
    ).toEqual([
      ['어센틱심볼 : 아르크스', 5, 7, 896_100_000, false],
      ['어센틱심볼 : 도원경', 1, 3, 184_400_000, true],
      ['아케인심볼 : 소멸의 여로', 19, 20, 59_140_000, false]
    ])
    expect(drafts[0].description).toBe(formatSymbolUpgradeMemo('어센틱심볼 : 아르크스', 5, 7))
  })

  it('전날 비교 기준 심볼이 비어 있으면 보유 심볼 전체를 신규 장착으로 오탐하지 않고 빈 배열을 반환한다', () => {
    const after = [
      symbolItem('아케인심볼 : 소멸의 여로', 20),
      symbolItem('어센틱심볼 : 아르크스', 7)
    ]
    expect(buildSymbolUpgradeDrafts([], after, '아델', '2026-11-23T03:00:00.000Z')).toEqual([])
  })
})

describe('parseSymbolEquipmentResponse', () => {
  it('데이터 없음 200 응답({ character_class: null, symbol: [] })과 잘못된 응답은 null로 거른다', () => {
    expect(parseSymbolEquipmentResponse(null)).toBeNull()
    expect(parseSymbolEquipmentResponse({})).toBeNull()
    expect(
      parseSymbolEquipmentResponse({
        date: '2026-10-01T00:00+09:00',
        character_class: null,
        symbol: []
      })
    ).toBeNull()
    expect(
      parseSymbolEquipmentResponse({
        date: '2026-10-01T00:00+09:00',
        character_class: '아델',
        symbol: []
      })
    ).toEqual([])
    const list = [symbolItem('아케인심볼 : 소멸의 여로', 10)]
    expect(
      parseSymbolEquipmentResponse({
        date: null,
        character_class: '아델',
        symbol: list
      })
    ).toEqual(list)
  })
})

describe('isSymbolDraftRegistered', () => {
  it('할인으로 수정한 금액이 달라도 같은 날·캐릭터·심볼 메모가 있으면 등록됨으로 판정한다', () => {
    const [draft] = buildSymbolUpgradeDrafts(
      [symbolItem('어센틱심볼 : 아르크스', 5)],
      [symbolItem('어센틱심볼 : 아르크스', 6)],
      '아델',
      '2026-11-23T03:00:00.000Z'
    )
    const entry: LedgerEntry = {
      id: 'e1',
      type: 'expense',
      category: SYMBOL_UPGRADE_CATEGORY,
      amount: 273_000_000, // 30% 할인 수정 등록
      description: draft.description,
      characterId: 'char-1',
      date: '2026-11-23T03:00:00.000Z'
    }

    expect(isSymbolDraftRegistered(draft, 'char-1', [entry], '2026-11-23')).toBe(true)
    expect(isSymbolDraftRegistered(draft, 'char-2', [entry], '2026-11-23')).toBe(false)
    expect(isSymbolDraftRegistered(draft, 'char-1', [entry], '2026-11-22')).toBe(false)
  })
})
