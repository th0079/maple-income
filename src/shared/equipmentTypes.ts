// Nexon Open API /character/item-equipment 응답 타입 (2026-09-17 업데이트 기준)

export interface EquipOption {
  str?: string
  dex?: string
  int?: string
  luk?: string
  max_hp?: string
  max_mp?: string
  attack_power?: string
  magic_power?: string
  armor?: string
  speed?: string
  jump?: string
  boss_damage?: string
  ignore_monster_armor?: string
  all_stat?: string
  damage?: string
  max_hp_rate?: string
  max_mp_rate?: string
  equipment_level_decrease?: number | string
  base_equipment_level?: number | string
  exceptional_upgrade?: number | string
}

export interface EquipItem {
  item_equipment_part: string
  item_equipment_slot: string
  item_name: string
  item_icon: string
  item_description: string | null
  item_shape_name?: string | null
  item_shape_icon?: string | null
  item_gender?: string | null
  item_total_option: EquipOption
  item_base_option: EquipOption
  potential_option_flag?: string | null
  additional_potential_option_flag?: string | null
  potential_option_grade: string | null
  additional_potential_option_grade: string | null
  potential_option_1: string | null
  potential_option_2: string | null
  potential_option_3: string | null
  additional_potential_option_1: string | null
  additional_potential_option_2: string | null
  additional_potential_option_3: string | null
  /** 소울 잠재능력 (2026-09-17 추가) */
  soul_potential_grade?: string | null
  soul_potential_amplified_grade?: number | string | null
  soul_potential_option_1?: string | null
  soul_potential_option_2?: string | null
  soul_potential_option_3?: string | null
  equipment_level_increase?: number | string | null
  item_exceptional_option?: EquipOption
  item_add_option?: EquipOption
  growth_exp?: number | null
  growth_level?: number | null
  scroll_upgrade: string
  cuttable_count: string
  golden_hammer_flag?: string | null
  scroll_resilience_count: string
  scroll_upgradable_count?: string
  soul_name: string | null
  soul_option: string | null
  /** 소울 공격력/마력 증가 옵션 (2026-09-17 추가) */
  soul_pad?: string | null
  soul_mad?: string | null
  /** 소울 활성 여부 (0:비활성, 1:활성) */
  soul_active?: string | null
  item_etc_option?: EquipOption
  starforce: string
  /** 놀라운 장비 강화 주문서 사용 여부 (0:미사용, 1:사용) */
  starforce_scroll_flag?: string | null
  item_starforce_option?: EquipOption
  special_ring_level?: number | null
  /** 장비 유효 기간 (expired:만료, null:무제한) */
  date_expire?: string | null
}

export interface EquipmentResponse {
  date: string | null
  character_gender: string
  character_class: string
  /** 적용 중인 장비 프리셋 번호 (item_equipment는 이 프리셋과 같다) */
  preset_no?: number | null
  item_equipment: EquipItem[]
  item_equipment_preset_1?: EquipItem[] | null
  item_equipment_preset_2?: EquipItem[] | null
  item_equipment_preset_3?: EquipItem[] | null
  /** 착용 중인 칭호 (없으면 null 또는 title_name이 null) */
  title?: EquipTitle | null
}

/**
 * 칭호 (장비 응답의 title). 프리셋별 칭호(title_preset1~3)도 오지만 실제 응답에서 장비 프리셋 번호와
 * 맞지 않아(적용 프리셋 3인데 칭호는 title_preset1에만 있음, 2026-11-19) 착용 중인 title만 쓴다
 */
export interface EquipTitle {
  title_name: string | null
  title_icon: string | null
  /** 설명과 옵션이 줄바꿈으로 이어진 글 */
  title_description: string | null
  /** 칭호 유효 기간 (KST, 'expired'면 만료, null이면 무제한) */
  date_expire: string | null
  /** 칭호 옵션 유효 기간 (같은 규칙) */
  date_option_expire: string | null
  title_shape_name?: string | null
  title_shape_icon?: string | null
}
