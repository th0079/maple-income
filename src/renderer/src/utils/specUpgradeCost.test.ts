import { describe, expect, it } from 'vitest'
import type { HexaMatrixResponse, SpecGoalItem } from '@shared/types'
import { getHexaRemainingCost, getHexaTotalCost } from './hexaCost'
import {
  calcHexaRemainingMeso,
  calcSymbolRemainingMeso,
  findPendingSpecGoal
} from './specUpgradeCost'
import { calcSymbolRangeMeso } from './symbolUpgradeCost'

const symbol = (
  symbol_name: string,
  symbol_level: number
): { symbol_name: string; symbol_level: number } => ({ symbol_name, symbol_level })

const core = (
  hexa_core_type: string,
  hexa_core_level: number
): HexaMatrixResponse['character_hexa_core_equipment'][number] => ({
  hexa_core_name: `${hexa_core_type} ${hexa_core_level}`,
  hexa_core_level,
  hexa_core_type,
  linked_skill: []
})

describe('calcSymbolRemainingMeso', () => {
  it('아케인은 20레벨, 어센틱은 11레벨까지 남은 메소를 더한다', () => {
    const arcane = '아케인심볼 : 에스페라'
    const authentic = '그랜드 어센틱심볼 : 탈라하트'
    const total = calcSymbolRemainingMeso([symbol(arcane, 18), symbol(authentic, 9)])
    expect(total).toBe(calcSymbolRangeMeso(arcane, 18, 20) + calcSymbolRangeMeso(authentic, 9, 11))
    expect(total).toBeGreaterThan(0)
  })

  it('만렙 심볼과 비용을 모르는 프라임 어센틱심볼은 0이다', () => {
    expect(
      calcSymbolRemainingMeso([
        symbol('아케인심볼 : 소멸의 여로', 20),
        symbol('어센틱심볼 : 세르니움', 11),
        symbol('프라임 어센틱심볼 : 울티마 폴리스', 1)
      ])
    ).toBe(0)
    expect(calcSymbolRemainingMeso(null)).toBe(0)
  })
})

describe('calcHexaRemainingMeso', () => {
  it('보유 코어의 남은 조각에 조각 시세를 곱한다', () => {
    // 스킬 코어 29→30은 조각 500개, 강화 코어 28→30은 188 + 375개
    const cores = [core('스킬 코어', 29), core('강화 코어', 28), core('마스터리 코어', 30)]
    expect(calcHexaRemainingMeso(cores, 8_000_000)).toEqual({
      frag: 500 + 188 + 375,
      meso: (500 + 188 + 375) * 8_000_000
    })
  })

  it('조각 시세가 없으면 메소로 바꾸지 않고, 코어가 없으면 0개다', () => {
    expect(calcHexaRemainingMeso([core('공용 코어', 29)], 0)).toEqual({ frag: 750, meso: null })
    expect(calcHexaRemainingMeso(null, 8_000_000)).toEqual({ frag: 0, meso: 0 })
  })

  it('0레벨 코어의 남은 비용은 만렙까지 드는 비용과 같다', () => {
    expect(getHexaRemainingCost([core('스킬 코어', 0)])).toEqual(getHexaTotalCost('스킬 코어'))
  })
})

describe('findPendingSpecGoal', () => {
  it('같은 캐릭터의 같은 이름 목표 중 진행 중인 것만 찾는다', () => {
    const goal = (id: string, patch: Partial<SpecGoalItem> = {}): SpecGoalItem => ({
      id,
      characterId: 'c1',
      characterName: '아델',
      title: '심볼 만렙',
      priority: 'normal',
      completed: false,
      createdAt: '',
      updatedAt: '',
      ...patch
    })
    const goals = [
      goal('done', { completed: true }),
      goal('other', { characterId: 'c2' }),
      goal('title', { title: '헥사 코어 만렙' }),
      goal('hit')
    ]
    expect(findPendingSpecGoal(goals, 'c1', '심볼 만렙')?.id).toBe('hit')
    expect(findPendingSpecGoal(goals.slice(0, 3), 'c1', '심볼 만렙')).toBeNull()
  })
})
