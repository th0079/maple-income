import type {
  BeautyHairOrFace,
  CashItem,
  CashItemPrism,
  CashItemEquipmentResponse,
  PetAutoSkill,
  PetEquipItem,
  PetEquipmentResponse,
  PetSlot
} from '../cosmeticTypes'

const DAY_MS = 24 * 60 * 60 * 1000

/** 화면에 보여 줄 프리즘 값 (모르는 칸은 null) */
export interface PrismInfo {
  colorRange: string | null
  hue: number | null
  saturation: number | null
  value: number | null
  /** 순수한 검은색도 명도 조절에 포함 (값이 없으면 null) */
  blackInclusive: boolean | null
}

function toPrismNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

/**
 * 프리즘 값이 있으면 화면 값으로, 없으면 null.
 * 적용 여부 칸(`coloring_prism_flag`·`effect_prism_flag`)은 보지 않는다 — 코디 프리셋 아이템은 게임에서 프리즘이
 * 적용돼 있어도 값과 함께 '0'으로 오는 경우가 많다 (2026-11-27 실제 응답으로 확인)
 */
export function readPrism(prism: CashItemPrism | null | undefined): PrismInfo | null {
  if (!prism || typeof prism !== 'object') return null
  const info: PrismInfo = {
    colorRange: prism.color_range?.trim() || null,
    hue: toPrismNumber(prism.hue),
    saturation: toPrismNumber(prism.saturation),
    value: toPrismNumber(prism.value),
    blackInclusive:
      prism.black_inclusive_flag === undefined || prism.black_inclusive_flag === null
        ? null
        : String(prism.black_inclusive_flag) === '1'
  }
  const hasValue =
    info.colorRange !== null || info.hue !== null || info.saturation !== null || info.value !== null
  return hasValue ? info : null
}

/**
 * 프리즘 상세 줄: `색상 범위 : 전체 색상 계열`, `색조 : 198`, `채도 : -12`, `명도 : +74`, 검은색 포함이면 한 줄 더.
 * 색조는 0~359 각도라 부호 없이, 채도·명도는 조절 값이라 +/−를 붙인다 (0은 부호 없이) — 2026-11-27 실제 응답으로 확인
 */
export function prismLines(info: PrismInfo): string[] {
  const signed = (n: number): string => (n > 0 ? `+${n}` : String(n))
  const lines: string[] = []
  if (info.colorRange) lines.push(`색상 범위 : ${info.colorRange}`)
  if (info.hue !== null) lines.push(`색조 : ${info.hue}`)
  if (info.saturation !== null) lines.push(`채도 : ${signed(info.saturation)}`)
  if (info.value !== null) lines.push(`명도 : ${signed(info.value)}`)
  if (info.blackInclusive) lines.push('순수한 검은색 명도 조절 포함')
  return lines
}

/** 헤어·성형 색: `파란색`, 믹스 염색이면 `파란색 · 빨간색 50%` (모르면 null) */
export function beautyColorText(value: BeautyHairOrFace | null | undefined): string | null {
  if (!value?.base_color) return null
  const rate = Number(value.mix_rate)
  return value.mix_color && rate > 0
    ? `${value.base_color} · ${value.mix_color} ${rate}%`
    : value.base_color
}

/**
 * 남은 기간: 'expired'·지난 날짜 → 만료, 날짜 → 남은 날(D-N, 오늘 안이면 D-day), 없으면 null(영구).
 * 응답 날짜는 KST 오프셋(+09:00)이 붙어 와서 그대로 비교한다
 */
export function expireBadge(
  value: string | null | undefined,
  now: number = Date.now()
): { text: string; expired: boolean } | null {
  if (!value) return null
  if (value === 'expired') return { text: '만료', expired: true }
  const at = Date.parse(value)
  if (!Number.isFinite(at)) return null
  if (at <= now) return { text: '만료', expired: true }
  const days = Math.floor((at - now) / DAY_MS)
  return { text: days === 0 ? 'D-day' : `D-${days}`, expired: false }
}

const PET_NOS = [1, 2, 3] as const

/** 캐릭터 펫(pet_N_*) / 월드 공유 펫(world_share_pet_N_*) */
export type PetKind = 'character' | 'world'

const PET_PREFIX: Record<PetKind, string> = { character: 'pet_', world: 'world_share_pet_' }

/** 활성화된 펫 종류 (pet_activate_flag — 0: 캐릭터 펫, 1: 월드 공유 펫) */
export function activePetKind(response: PetEquipmentResponse | null): PetKind {
  return response?.pet_activate_flag === '1' ? 'world' : 'character'
}

/**
 * 응답의 pet_1_*·pet_2_*·pet_3_*(월드 공유 펫은 world_share_pet_1_* …) 칸을 펫 한 마리씩 모은다
 * (이름이 없는 칸은 비어 있는 펫 자리)
 */
export function petSlots(
  response: PetEquipmentResponse | null,
  kind: PetKind = 'character'
): PetSlot[] {
  if (!response) return []
  return PET_NOS.flatMap((no) => {
    const field = (name: string): unknown => response[`${PET_PREFIX[kind]}${no}_${name}`]
    const name = field('name')
    if (typeof name !== 'string' || !name) return []
    const text = (key: string): string | null => {
      const value = field(key)
      return typeof value === 'string' && value ? value : null
    }
    const autoSkill = field('auto_skill') as PetAutoSkill | null | undefined
    const autoSkills = autoSkill
      ? [
          { name: autoSkill.skill_1, icon: autoSkill.skill_1_icon },
          { name: autoSkill.skill_2, icon: autoSkill.skill_2_icon }
        ].flatMap((skill) => (skill.name ? [{ name: skill.name, icon: skill.icon ?? null }] : []))
      : []
    const skills = field('skill')
    const equipment = field('equipment') as PetEquipItem | null | undefined
    return [
      {
        no,
        name,
        nickname: text('nickname'),
        icon: text('icon'),
        petType: text('pet_type'),
        dateExpire: text('date_expire'),
        equipment: equipment?.item_name ? equipment : null,
        autoSkills,
        skills: Array.isArray(skills)
          ? skills.filter((s): s is string => typeof s === 'string')
          : []
      }
    ]
  })
}

/**
 * 캐시·뷰티 탭에서 고르는 외형(기본 / 두 번째 외형, 제로는 알파 / 베타)과
 * 코디(착용 중 / 기본 코디 / 프리셋 1~3 / 월드 공유). 착용 중은 기본 코디에 적용 중인 프리셋을 덮은 실제 모습이다.
 * 월드 공유는 월드 공유 마스터라벨 장착 장비(world_share_master_label_base) — 기본 외형에만 있다
 */
export type CashLook = 'base' | 'additional'
export type CashPreset = 'equipped' | 'basic' | '1' | '2' | '3' | 'world'

const CASH_PRESETS: readonly CashPreset[] = ['equipped', 'basic', '1', '2', '3', 'world']

/** 외형 × 코디 → 캐시 장비 목록 칸 */
const CASH_LIST_FIELD = {
  base: {
    basic: 'cash_item_equipment_base',
    '1': 'cash_item_equipment_preset_1',
    '2': 'cash_item_equipment_preset_2',
    '3': 'cash_item_equipment_preset_3'
  },
  additional: {
    basic: 'additional_cash_item_equipment_base',
    '1': 'additional_cash_item_equipment_preset_1',
    '2': 'additional_cash_item_equipment_preset_2',
    '3': 'additional_cash_item_equipment_preset_3'
  }
} as const satisfies Record<
  CashLook,
  Record<Exclude<CashPreset, 'equipped' | 'world'>, keyof CashItemEquipmentResponse>
>

/** 적용 중인 코디 프리셋의 캐시 장비 (없거나 비었으면 빈 목록) */
function appliedPresetItems(cash: CashItemEquipmentResponse, look: CashLook): CashItem[] {
  const applied = (['1', '2', '3'] as const).find((no) => no === String(cash.preset_no))
  return applied ? (cash[CASH_LIST_FIELD[look][applied]] ?? []) : []
}

/**
 * 실제로 보이는 캐시 장비: 기본 코디 위에 적용 중인 프리셋을 칸마다 덮는다. 프리셋이 비운 칸은 기본 코디가 보이고,
 * 프리셋이 한벌옷이면 기본 코디의 하의도 가려진다 (2026-12-24 등록 캐릭터 6명의 응답과 캐릭터 그림으로 확인)
 */
function wornCashItems(cash: CashItemEquipmentResponse, look: CashLook): CashItem[] {
  const preset = appliedPresetItems(cash, look)
  const covered = new Set(preset.map((item) => item.cash_item_equipment_slot))
  if (preset.some((item) => item.cash_item_equipment_part === '한벌옷')) covered.add('하의')
  const basic = cash[CASH_LIST_FIELD[look].basic] ?? []
  return [...preset, ...basic.filter((item) => !covered.has(item.cash_item_equipment_slot))]
}

/** 고른 외형·코디의 캐시 장비 */
export function cashPresetItems(
  cash: CashItemEquipmentResponse | null,
  look: CashLook,
  preset: CashPreset
): CashItem[] {
  if (!cash) return []
  if (preset === 'equipped') return wornCashItems(cash, look)
  if (preset === 'world') {
    return look === 'base' ? (cash.world_share_master_label_base ?? []) : []
  }
  return cash[CASH_LIST_FIELD[look][preset]] ?? []
}

/** 고를 수 있는 코디 — 착용 중은 늘, 기본 코디는 프리셋이 덮여 착용 중과 다를 때만, 나머지는 아이템이 있는 것만 */
export function availableCashPresets(
  cash: CashItemEquipmentResponse | null,
  look: CashLook
): CashPreset[] {
  return CASH_PRESETS.filter((preset) => {
    if (preset === 'equipped') return true
    if (preset === 'basic' && (!cash || appliedPresetItems(cash, look).length === 0)) return false
    return cashPresetItems(cash, look, preset).length > 0
  })
}

/** 원더 펫 종류 → 뱃지 색 (루나 쁘띠 보라 · 루나 드림 파랑 · 루나 스윗 분홍 · 원더 블랙 노랑 · 그 밖은 일반 펫 흰색) */
export type PetTypeTone = 'petit' | 'dream' | 'sweet' | 'wonderBlack' | 'normal'

const PET_TYPE_TONE: Record<string, PetTypeTone> = {
  루나쁘띠: 'petit',
  루나드림: 'dream',
  루나스윗: 'sweet',
  원더블랙: 'wonderBlack'
}

/** 펫 종류 글(띄어쓰기는 무시)의 뱃지 색. 종류가 없거나(원더 펫이 아님) 모르는 값이면 일반 펫 */
export function petTypeTone(petType: string | null | undefined): PetTypeTone {
  return PET_TYPE_TONE[(petType ?? '').replace(/\s/g, '')] ?? 'normal'
}
