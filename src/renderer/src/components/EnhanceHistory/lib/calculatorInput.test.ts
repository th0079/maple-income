import { describe, expect, it } from 'vitest'
import type { EquipItem } from '../../CharacterEquipment/types'
import { getStarforcePick, isSpecialSkillRing } from './calculatorInput'

describe('isSpecialSkillRing', () => {
  it('special_ring_level이 1 이상이면 특수 스킬 반지', () => {
    const ring = (level: number | null | undefined): EquipItem =>
      ({ item_name: '리스트레인트 링', special_ring_level: level }) as EquipItem
    expect(isSpecialSkillRing(ring(4))).toBe(true)
    expect(isSpecialSkillRing(ring(0))).toBe(false)
    expect(isSpecialSkillRing(ring(null))).toBe(false)
    expect(isSpecialSkillRing(ring(undefined))).toBe(false)
  })
})

describe('getStarforcePick (스타포스 기댓값 장비창)', () => {
  const item = (extra: Record<string, unknown> = {}): EquipItem =>
    ({
      item_name: '에테르넬 나이트헬름',
      item_equipment_slot: '모자',
      item_base_option: { base_equipment_level: '250' },
      starforce: '21',
      starforce_scroll_flag: '0',
      special_ring_level: 0,
      ...extra
    }) as unknown as EquipItem

  it('장비 레벨·지금 별, 강화할 수 없는 장비(엠블렘·놀장·특수 반지·제네시스 무기)는 null', () => {
    expect(getStarforcePick(item())).toEqual({ level: 250, star: 21 })
    expect(getStarforcePick(item({ item_equipment_slot: '엠블렘' }))).toBeNull()
    expect(getStarforcePick(item({ starforce_scroll_flag: '1' }))).toBeNull()
    expect(getStarforcePick(item({ special_ring_level: 4 }))).toBeNull()
    expect(
      getStarforcePick(item({ item_equipment_slot: '무기', item_name: '제네시스 폴암' }))
    ).toBeNull()
  })
})
