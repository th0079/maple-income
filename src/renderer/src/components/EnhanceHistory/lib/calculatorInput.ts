import type { EquipItem } from '../../CharacterEquipment/types'
import { toNumber } from '../../CharacterEquipment/lib/equipment'

/** 기댓값 계산기 입력 도우미 */

/** 숫자만 남긴 정수 (빈 칸은 NaN) */
export function toInt(raw: string): number {
  return raw.trim() === '' ? Number.NaN : Number(raw)
}

export function digitsOnly(raw: string, maxLength: number): string {
  return raw.replace(/[^0-9]/g, '').slice(0, maxLength)
}

/** 숫자와 소수점 하나만 남긴다 (소울 잠재능력 옵션 목표 `1.5%` 등) */
export function decimalOnly(raw: string, maxLength: number): string {
  const [whole, ...rest] = raw.replace(/[^0-9.]/g, '').split('.')
  return (rest.length > 0 ? `${whole}.${rest.join('')}` : whole).slice(0, maxLength)
}

export function toggle(list: readonly number[], value: number): number[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

export function formatCount(value: number): string {
  return value < 0.005 ? '0' : value.toFixed(2)
}

/** 장비의 기본 착용 레벨 (없으면 0) */
export function getBaseEquipmentLevel(item: EquipItem): number {
  return toNumber(item.item_base_option?.base_equipment_level)
}

/**
 * 특수 스킬 반지(리스트레인트·웨폰퍼프·컨티뉴어스 링 등)인지 — 스타포스·잠재능력 기댓값 계산에서 고르지 않는다.
 * 착용 장비 응답의 special_ring_level이 1 이상이면 특수 스킬 반지다
 */
export function isSpecialSkillRing(item: EquipItem): boolean {
  return toNumber(item.special_ring_level) > 0
}

/** 스타포스 강화를 할 수 없는 칸 */
const NON_STARFORCE_SLOTS = new Set(['엠블렘', '뱃지', '훈장', '포켓 아이템'])

/**
 * 스타포스 기댓값을 계산할 수 있는 장비의 레벨·지금 별 (강화할 수 없으면 null) —
 * 강화 불가 칸·특수 스킬 반지·놀라운 장비 강화 주문서를 쓴 장비·제네시스 무기·레벨을 모르는 장비는 뺀다
 */
export function getStarforcePick(item: EquipItem): { level: number; star: number } | null {
  if (NON_STARFORCE_SLOTS.has(item.item_equipment_slot) || isSpecialSkillRing(item)) return null
  if (item.starforce_scroll_flag === '1') return null
  // 제네시스 무기는 22성으로 고정돼 강화할 수 없다
  if (item.item_equipment_slot === '무기' && item.item_name.startsWith('제네시스 ')) return null
  const level = getBaseEquipmentLevel(item)
  if (level <= 0) return null
  return { level, star: toNumber(item.starforce) }
}
