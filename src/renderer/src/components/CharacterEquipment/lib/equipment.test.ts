import { describe, expect, it } from 'vitest'
import type { EquipItem, EquipmentResponse } from '../types'
import {
  activeEquipmentPreset,
  equipmentPresetItems,
  findReserveRing,
  hasEquipmentPresets,
  opensReserveRingSlot
} from './equipment'

function item(slot: string, name: string): EquipItem {
  return { item_equipment_slot: slot, item_name: name } as EquipItem
}

function response(overrides: Partial<EquipmentResponse> = {}): EquipmentResponse {
  return {
    date: null,
    character_gender: '남',
    character_class: '히어로',
    item_equipment: [item('반지1', '착용 반지')],
    ...overrides
  }
}

describe('장비 프리셋', () => {
  it('적용 중인 프리셋 번호는 1~3만 인정한다', () => {
    expect(activeEquipmentPreset(response({ preset_no: 3 }))).toBe(3)
    expect(activeEquipmentPreset(response({ preset_no: null }))).toBeNull()
    expect(activeEquipmentPreset(response({ preset_no: 4 }))).toBeNull()
    expect(activeEquipmentPreset(response())).toBeNull()
  })

  it('고른 프리셋의 장비를 돌려준다', () => {
    const data = response({
      preset_no: 1,
      item_equipment_preset_1: [item('반지1', '프리셋1 반지')],
      item_equipment_preset_2: [item('반지1', '프리셋2 반지')],
      item_equipment_preset_3: null
    })
    expect(hasEquipmentPresets(data)).toBe(true)
    expect(equipmentPresetItems(data, 2).map((x) => x.item_name)).toEqual(['프리셋2 반지'])
    // 일부 프리셋만 비어 오면 그 프리셋은 빈 칸
    expect(equipmentPresetItems(data, 3)).toEqual([])
  })

  it('프리셋 목록이 오지 않으면 착용 장비를 보여 준다', () => {
    const data = response()
    expect(hasEquipmentPresets(data)).toBe(false)
    expect(equipmentPresetItems(data, 2).map((x) => x.item_name)).toEqual(['착용 반지'])
  })
})

describe('예비 특수 반지', () => {
  function ring(slot: string, name: string, level: number): EquipItem {
    return { ...item(slot, name), special_ring_level: level } as EquipItem
  }

  it('리스트레인트 링·컨티뉴어스 링 4레벨 이상만 예비 칸을 연다', () => {
    expect(opensReserveRingSlot(ring('반지1', '리스트레인트 링', 4))).toBe(true)
    expect(opensReserveRingSlot(ring('반지2', '컨티뉴어스 링', 6))).toBe(true)
    expect(opensReserveRingSlot(ring('반지1', '리스트레인트 링', 3))).toBe(false)
    expect(opensReserveRingSlot(ring('반지1', '웨폰퍼프 - I링', 4))).toBe(false)
    // 예비 칸에 끼운 반지는 칸을 여는 반지가 아니다
    expect(opensReserveRingSlot(ring('예비 특수 반지', '컨티뉴어스 링', 6))).toBe(false)
  })

  it('예비 반지와 칸을 연 반지가 끼워진 칸을 찾는다 (2026-11-28 실제 응답 모양)', () => {
    const reserve = ring('예비 특수 반지', '컨티뉴어스 링', 6)
    expect(
      findReserveRing([item('모자', '모자'), ring('반지1', '리스트레인트 링', 6), reserve])
    ).toEqual({ hostSlot: '반지1', ring: reserve })
  })

  it('예비 반지가 없거나 칸을 연 반지가 없으면 null', () => {
    expect(findReserveRing([ring('반지1', '리스트레인트 링', 4)])).toBeNull()
    expect(
      findReserveRing([
        ring('반지1', '리스트레인트 링', 3),
        ring('예비 특수 반지', '컨티뉴어스 링', 4)
      ])
    ).toBeNull()
    expect(findReserveRing([])).toBeNull()
  })
})
