import { describe, expect, it } from 'vitest'
import type { CubeHistoryItem, PotentialHistoryItem } from '@shared/types'
import type { SoulPotentialListItem } from '../types'
import { getCubeHistoryCost, getPotentialCategory, SOUL_POTENTIAL_TYPE_LABEL } from './potential'
import { buildFilterDescription } from './format'

function potential(potentialType: string): PotentialHistoryItem {
  return { potential_type: potentialType } as PotentialHistoryItem
}

describe('잠재능력 종류 필터', () => {
  it('재설정 종류로 잠재능력·에디셔널 잠재능력을, 소울 기록은 소울 잠재능력으로 나눈다', () => {
    expect(getPotentialCategory(potential('잠재능력 재설정'))).toBe('main')
    expect(getPotentialCategory(potential('에디셔널 잠재능력 재설정'))).toBe('additional')
    const soul = {
      ...potential(SOUL_POTENTIAL_TYPE_LABEL),
      soulAmplifiedGrade: null
    } as SoulPotentialListItem
    expect(getPotentialCategory(soul)).toBe('soul')
    expect(getPotentialCategory({ cube_type: '화이트 에디셔널 큐브' } as CubeHistoryItem)).toBe(
      'additional'
    )
  })
})

describe('빈 목록 안내의 필터 설명', () => {
  it('캐릭터·아이템·종류 중 고른 것만 이어 붙이고, 없으면 기간 기준', () => {
    expect(buildFilterDescription('all', 'all')).toBe('선택한 기간에')
    expect(buildFilterDescription('가', '아이템')).toBe('가 캐릭터의 아이템')
    expect(buildFilterDescription('가', 'all')).toBe('가 캐릭터의')
    expect(buildFilterDescription('all', 'all', '블랙 큐브')).toBe('블랙 큐브')
    expect(buildFilterDescription('가', 'all', '소울 잠재능력')).toBe('가 캐릭터의 소울 잠재능력')
  })
})

describe('큐브 감정 비용 + 등록 큐브 가격', () => {
  it('장비 감정 비용에 등록한 큐브 가격을 더하고, 펄스 인핸서는 항상 0', () => {
    const prices = { '블랙 큐브': 50_000_000, '메멘토 골드 큐브': 10_000_000, '펄스 인핸서': 999 }
    const black = { cube_type: '블랙 큐브', item_level: 200 } as CubeHistoryItem
    const memento = { cube_type: '메멘토 골드 큐브 (200제)', item_level: 200 } as CubeHistoryItem
    const lowLevel = { cube_type: '블랙 큐브', item_level: 20 } as CubeHistoryItem
    const pulse = { cube_type: '펄스 인핸서', item_level: 200 } as CubeHistoryItem

    expect(getCubeHistoryCost(black)).toBe(800_000)
    expect(getCubeHistoryCost(black, prices)).toBe(50_800_000)
    expect(getCubeHistoryCost(memento, prices)).toBe(10_800_000)
    expect(getCubeHistoryCost(lowLevel, prices)).toBe(50_000_000)
    expect(getCubeHistoryCost(pulse, prices)).toBe(0)
  })
})
