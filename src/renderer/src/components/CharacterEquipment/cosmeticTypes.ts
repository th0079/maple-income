/**
 * 착용 장비 확인의 캐시·뷰티·안드로이드·펫 탭 응답 (넥슨 Open API character/cashitem-equipment·beauty-equipment·
 * android-equipment·pet-equipment). 화면에 쓰는 칸만 적는다 — 2026-11-19 실제 응답으로 확인
 */

export interface CashItemOption {
  option_type: string
  option_value: string
}

/** 컬러링·이펙트 프리즘 (명세: 색상 범위·색조·채도·명도, 캐릭터 캐시 장비만 순수한 검은색 포함 여부) */
export interface CashItemPrism {
  color_range?: string | null
  hue?: number | null
  saturation?: number | null
  value?: number | null
  /** 순수한 검은색도 명도 조절에 포함 ('0' 미포함 · '1' 포함) */
  black_inclusive_flag?: string | null
}

export interface CashItem {
  cash_item_equipment_part: string
  cash_item_equipment_slot: string
  cash_item_name: string
  cash_item_icon: string | null
  cash_item_description?: string | null
  cash_item_option?: CashItemOption[] | null
  /** 유효 기간 (KST, 'expired'면 만료, null이면 영구) */
  date_expire: string | null
  date_option_expire?: string | null
  /** 라벨 (스페셜·레드·블랙 라벨 등, 없으면 null) */
  cash_item_label?: string | null
  cash_item_coloring_prism?: CashItemPrism | null
  /** 컬러링 프리즘 적용 여부 ('0' 미적용 · '1' 적용) — 프리셋 아이템은 프리즘 값이 있어도 '0'으로 와서 표시에 쓰지 않는다 */
  coloring_prism_flag?: string | null
  /** 무기 이펙트 프리즘 (2025-11-20 데이터부터) */
  cash_item_effect_prism?: CashItemPrism | null
  /** 이펙트 프리즘 적용 여부 ('0' 미적용 · '1' 적용) */
  effect_prism_flag?: string | null
}

export interface CashItemEquipmentResponse {
  date: string | null
  character_gender: string | null
  character_class: string | null
  /** 외형 모드 ('0' 일반·제로 알파 · '1' 제로 베타·엔젤릭버스터 드레스 업) */
  character_look_mode?: string | null
  /** 적용 중인 코디 프리셋 번호 (두 번째 외형도 같은 번호를 쓴다) */
  preset_no?: number | null
  /** 기본으로 장착한 캐시 장비 — 게임에서는 그 위에 적용 중인 코디 프리셋이 칸마다 덮여 보인다 */
  cash_item_equipment_base: CashItem[] | null
  /** 제로 베타·엔젤릭버스터 드레스업 등 두 번째 외형의 캐시 장비 (없으면 빈 목록) */
  additional_cash_item_equipment_base?: CashItem[] | null
  /** 1~3번 코디 프리셋 (명세: N번 코디 프리셋) */
  cash_item_equipment_preset_1?: CashItem[] | null
  cash_item_equipment_preset_2?: CashItem[] | null
  cash_item_equipment_preset_3?: CashItem[] | null
  additional_cash_item_equipment_preset_1?: CashItem[] | null
  additional_cash_item_equipment_preset_2?: CashItem[] | null
  additional_cash_item_equipment_preset_3?: CashItem[] | null
  /** 월드 공유 마스터라벨 슬롯 활성화 여부 ('0'·'1') */
  world_share_master_label_activate_flag?: string | null
  /** 월드 공유 마스터라벨 장착 장비 */
  world_share_master_label_base?: CashItem[] | null
}

export interface BeautyHairOrFace {
  hair_name?: string | null
  face_name?: string | null
  base_color: string | null
  mix_color: string | null
  mix_rate: string | null
}

export interface BeautySkin {
  skin_name: string | null
}

export interface BeautyEquipmentResponse {
  date: string | null
  character_hair: BeautyHairOrFace | null
  character_face: BeautyHairOrFace | null
  character_skin: BeautySkin | null
  additional_character_hair?: BeautyHairOrFace | null
  additional_character_face?: BeautyHairOrFace | null
  additional_character_skin?: BeautySkin | null
}

export interface AndroidCashItem {
  cash_item_equipment_slot: string
  cash_item_name: string
  cash_item_icon: string | null
  date_expire: string | null
  /** 안드로이드 캐시 장비 옵션 유효 기간 (expired: 만료, null: 무제한) */
  date_option_expire?: string | null
  /** 컬러링 프리즘 (값이 있으면 적용) */
  cash_item_coloring_prism?: CashItemPrism | null
}

export interface AndroidEquipmentResponse {
  date: string | null
  /** 안드로이드를 장착하지 않았으면 null */
  android_name: string | null
  android_nickname: string | null
  android_icon: string | null
  android_description: string | null
  android_hair: BeautyHairOrFace | null
  android_face: BeautyHairOrFace | null
  android_skin: BeautySkin | null
  android_cash_item_equipment: AndroidCashItem[] | null
  android_gender: string | null
  android_grade: string | null
  /** '가능'·'불가' 같은 글로 온다 */
  android_shop_usable_flag: string | null
  android_ear_sensor_clip_flag: string | null
  android_non_humanoid_flag: string | null
}

export interface PetItemOption {
  option_type: string
  option_value: string
}

export interface PetEquipItem {
  item_name: string | null
  item_icon: string | null
  item_option: PetItemOption[] | null
  scroll_upgrade: number | null
  scroll_upgradable: number | null
}

export interface PetAutoSkill {
  skill_1: string | null
  skill_1_icon: string | null
  skill_2: string | null
  skill_2_icon: string | null
}

/**
 * 응답은 pet_1_name, pet_2_name …처럼 펫 번호가 칸 이름에 붙어 온다.
 * 월드 공유 펫은 world_share_pet_1_name …, 활성화된 쪽은 pet_activate_flag(0: 캐릭터 펫, 1: 월드 공유 펫)
 */
export type PetEquipmentResponse = {
  date: string | null
  pet_activate_flag?: string | null
} & Record<string, unknown>

/** 펫 한 마리 (화면용으로 모은 값) */
export interface PetSlot {
  no: 1 | 2 | 3
  name: string
  nickname: string | null
  icon: string | null
  petType: string | null
  /** 유효 기간 (KST, 'expired'면 만료, null이면 영구) */
  dateExpire: string | null
  equipment: PetEquipItem | null
  autoSkills: Array<{ name: string; icon: string | null }>
  skills: string[]
}
