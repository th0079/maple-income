import type { EquipItem, EquipOption, EquipTitle, EquipmentResponse } from '../types'

export type OptionKey = Exclude<
  keyof EquipOption,
  'equipment_level_decrease' | 'base_equipment_level' | 'exceptional_upgrade'
>

/** 인게임 툴팁 순서 */
export const STAT_ROWS: Array<{ key: OptionKey; label: string; percent?: boolean }> = [
  { key: 'str', label: 'STR' },
  { key: 'dex', label: 'DEX' },
  { key: 'int', label: 'INT' },
  { key: 'luk', label: 'LUK' },
  { key: 'all_stat', label: '올스탯', percent: true },
  { key: 'max_hp', label: '최대 HP' },
  { key: 'max_mp', label: '최대 MP' },
  { key: 'max_hp_rate', label: '최대 HP', percent: true },
  { key: 'max_mp_rate', label: '최대 MP', percent: true },
  { key: 'attack_power', label: '공격력' },
  { key: 'magic_power', label: '마력' },
  { key: 'armor', label: '방어력' },
  { key: 'speed', label: '이동속도' },
  { key: 'jump', label: '점프력' },
  { key: 'damage', label: '데미지', percent: true },
  { key: 'boss_damage', label: '보스 몬스터 공격 시 데미지', percent: true },
  { key: 'ignore_monster_armor', label: '몬스터 방어율 무시', percent: true }
]

export const POTENTIAL_GRADE_COLOR: Record<string, string> = {
  레전드리: '#86d760',
  유니크: '#ffcc00',
  에픽: '#b96bf0',
  레어: '#5ba8f5'
}

export const POTENTIAL_GRADE_LETTER: Record<string, string> = {
  레전드리: 'L',
  유니크: 'U',
  에픽: 'E',
  레어: 'R'
}

/** "+20", "20", "3%" 같은 값을 정수로 바꾼다 (없거나 해석 불가면 0) */
export function toNumber(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (!value) return 0
  const parsed = parseInt(value.replace(/[^\d-]/g, ''), 10)
  return Number.isFinite(parsed) ? parsed : 0
}

export function getOptionValue(option: EquipOption | undefined, key: OptionKey): number {
  return toNumber(option?.[key])
}

export interface StatBreakdown {
  total: number
  base: number
  starforce: number
  scroll: number
  add: number
  /** 위 항목으로 설명되지 않는 나머지 (익셉셔널 등) */
  etc: number
}

export function getStatBreakdown(item: EquipItem, key: OptionKey): StatBreakdown {
  const total = getOptionValue(item.item_total_option, key)
  const base = getOptionValue(item.item_base_option, key)
  const starforce = getOptionValue(item.item_starforce_option, key)
  const scroll = getOptionValue(item.item_etc_option, key)
  const add = getOptionValue(item.item_add_option, key)
  return { total, base, starforce, scroll, add, etc: total - base - starforce - scroll - add }
}

/** 옵션 목록에서 빈 값을 걸러낸다 */
export function compactOptions(options: Array<string | null | undefined>): string[] {
  return options.filter((option): option is string => Boolean(option && option.trim()))
}

/** API 소울 명에서 끝의 "적용"을 뗀다. 예: "위대한 메이린의 소울 적용" → "위대한 메이린의 소울" */
export function getSoulName(soulName: string | null | undefined): string | null {
  const name = (soulName ?? '').replace(/\s*적용$/, '').trim()
  return name || null
}

/** "위대한 메이린의 소울 적용" → "위대한 메이린의" (소울 무기 이름 위 접두 표기) */
export function getSoulPrefix(soulName: string | null | undefined): string | null {
  const prefix = (getSoulName(soulName) ?? '').replace(/\s*소울$/, '').trim()
  if (!prefix) return null
  return prefix.endsWith('의') ? prefix : `${prefix}의`
}

export function isSoulActive(item: EquipItem): boolean {
  return item.soul_active !== '0'
}

/** 소울 옵션 + 소울 공격력/마력 증가 옵션을 한 줄로 합친다 */
export function getSoulOptionText(item: EquipItem): string | null {
  const pad = toNumber(item.soul_pad)
  const mad = toNumber(item.soul_mad)
  const parts = compactOptions([
    item.soul_option,
    pad > 0 ? `공격력 +${pad}` : null,
    mad > 0 ? `마력 +${mad}` : null
  ])
  return parts.length > 0 ? parts.join(', ') : null
}

/** 익셉셔널 옵션을 인게임처럼 짝이 같은 값은 합쳐서 표시한다 */
export function getExceptionalLines(item: EquipItem): string[] {
  const option = item.item_exceptional_option
  if (!option || toNumber(option.exceptional_upgrade) <= 0) return []
  const value = (key: OptionKey): number => getOptionValue(option, key)
  const lines: string[] = []

  const stats = (['str', 'dex', 'int', 'luk'] as const).map(value)
  if (stats.every((stat) => stat > 0 && stat === stats[0])) {
    lines.push(`올스탯 : +${stats[0]}`)
  } else {
    ;(['str', 'dex', 'int', 'luk'] as const).forEach((key, index) => {
      if (stats[index] > 0) lines.push(`${key.toUpperCase()} : +${stats[index]}`)
    })
  }

  const pairs: Array<[OptionKey, OptionKey, string, string]> = [
    ['max_hp', 'max_mp', '최대 HP', '최대 MP'],
    ['attack_power', 'magic_power', '공격력', '마력']
  ]
  for (const [a, b, labelA, labelB] of pairs) {
    const va = value(a)
    const vb = value(b)
    if (va > 0 && va === vb) lines.push(`${labelA} / ${labelB} : +${va}`)
    else {
      if (va > 0) lines.push(`${labelA} : +${va}`)
      if (vb > 0) lines.push(`${labelB} : +${vb}`)
    }
  }
  return lines
}

/** 가위 횟수 255는 교환 불가·가위 횟수 없는 장비 */
export function getCuttableCount(item: EquipItem): number | null {
  const count = parseInt(item.cuttable_count ?? '', 10)
  return Number.isFinite(count) && count !== 255 ? count : null
}

export type EquipmentPresetNo = 1 | 2 | 3
export const EQUIPMENT_PRESET_NOS: readonly EquipmentPresetNo[] = [1, 2, 3]

const PRESET_FIELD = {
  1: 'item_equipment_preset_1',
  2: 'item_equipment_preset_2',
  3: 'item_equipment_preset_3'
} as const satisfies Record<EquipmentPresetNo, keyof EquipmentResponse>

/** 적용 중인 장비 프리셋 번호 (응답에 없거나 1~3이 아니면 null) */
export function activeEquipmentPreset(data: EquipmentResponse): EquipmentPresetNo | null {
  const presetNo = Number(data.preset_no)
  return EQUIPMENT_PRESET_NOS.find((no) => no === presetNo) ?? null
}

/** 프리셋 장비 목록이 하나라도 왔는지 (오지 않으면 프리셋 탭을 숨기고 착용 장비만 보여 준다) */
export function hasEquipmentPresets(data: EquipmentResponse): boolean {
  return EQUIPMENT_PRESET_NOS.some((no) => Array.isArray(data[PRESET_FIELD[no]]))
}

/** 고른 프리셋의 장비. 프리셋 목록이 오지 않았으면 착용 장비(item_equipment) */
export function equipmentPresetItems(
  data: EquipmentResponse,
  presetNo: EquipmentPresetNo
): EquipItem[] {
  if (!hasEquipmentPresets(data)) return data.item_equipment ?? []
  return data[PRESET_FIELD[presetNo]] ?? []
}

// 예비 특수 반지 판별은 노트 프리셋 요약(utils)도 쓰므로 utils에 두고 여기서 다시 내보낸다
export {
  RESERVE_RING_SLOT,
  findReserveRing,
  opensReserveRingSlot
} from '../../../utils/equipmentNotes'

/** 착용 중인 칭호 (응답에 없거나 이름이 비어 있으면 null) */
export function equippedTitle(data: EquipmentResponse | null): EquipTitle | null {
  const title = data?.title
  return title?.title_name ? title : null
}

/** 유효 기간 글: 'expired' → 만료, 날짜 → `YYYY-MM-DD HH:mm`, 없으면 null(무제한) */
export function formatExpire(value: string | null | undefined): string | null {
  if (!value) return null
  if (value === 'expired') return '만료'
  return value.slice(0, 16).replace('T', ' ')
}
