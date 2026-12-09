import {
  EQUIPMENT_PRESET_NOS,
  type EquipmentPresetNo
} from '../../CharacterEquipment/lib/equipment'

/** 스타포스 기댓값 계산 > 내 장비에서 캐릭터마다 마지막으로 고른 장비 프리셋 (이 PC에만 저장) */
const STORAGE_KEY = 'starforceCalculator.presetByCharacter'

export type PresetMemory = Record<string, EquipmentPresetNo>

/** 저장된 값을 읽는다. 형식이 틀린 항목은 버린다 */
export function parsePresetMemory(raw: string | null): PresetMemory {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const memory: PresetMemory = {}
    for (const [characterId, value] of Object.entries(parsed)) {
      const presetNo = EQUIPMENT_PRESET_NOS.find((no) => no === value)
      if (presetNo) memory[characterId] = presetNo
    }
    return memory
  } catch {
    return {}
  }
}

export function loadPresetMemory(): PresetMemory {
  try {
    return parsePresetMemory(localStorage.getItem(STORAGE_KEY))
  } catch {
    return {}
  }
}

export function savePresetMemory(memory: PresetMemory): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memory))
  } catch {
    // 저장하지 못해도 이번 화면에서는 고른 프리셋을 그대로 쓴다
  }
}
