import { useState } from 'react'
import type { ZeroLook } from '@shared/types'
import { FilterTabs } from '../../design-system'
import { isZeroClass } from '../../utils/zeroLook'
import CosmeticWindow, { type CosmeticSlotItem } from './CosmeticWindow'
import type {
  AndroidCashItem,
  AndroidEquipmentResponse,
  BeautyEquipmentResponse,
  CashItem,
  CashItemEquipmentResponse,
  PetEquipmentResponse,
  PetSlot
} from './cosmeticTypes'
import {
  activePetKind,
  availableCashPresets,
  cashPresetItems,
  expireBadge,
  petSlots,
  petTypeTone,
  readPrism,
  type CashLook,
  type CashPreset,
  type PetKind,
  type PetTypeTone
} from './lib/cosmetic'

/**
 * 펫 종류 뱃지 색 — 게임이 정한 색이라 잠재 등급 색처럼 테마를 따르지 않는 고정 색
 * (앱 테마는 파랑 계열을 강조색으로 바꾸므로 Tailwind 파랑을 쓰면 루나 드림이 다른 색이 된다)
 */
const PET_TYPE_CLASS: Record<PetTypeTone, string> = {
  petit: 'bg-[#ede9fe] text-[#6d28d9] dark:bg-[#7c3aed]/25 dark:text-[#c4b5fd]',
  dream: 'bg-[#dbeafe] text-[#1d4ed8] dark:bg-[#2563eb]/25 dark:text-[#93c5fd]',
  sweet: 'bg-[#fce7f3] text-[#be185d] dark:bg-[#db2777]/25 dark:text-[#f9a8d4]',
  wonderBlack: 'bg-[#fef9c3] text-[#a16207] dark:bg-[#ca8a04]/25 dark:text-[#fde047]',
  normal:
    'bg-white text-[#4b5563] ring-1 ring-[#e5e7eb] ring-inset dark:bg-white/10 dark:text-white dark:ring-white/20'
}

const PRESET_LABEL: Record<CashPreset, string> = {
  equipped: '착용 중',
  basic: '기본 코디',
  '1': '프리셋 1',
  '2': '프리셋 2',
  '3': '프리셋 3',
  world: '월드 공유'
}

const CARD = 'rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800'

function Empty({ text }: { text: string }): React.JSX.Element {
  return (
    <div className={`w-full max-w-3xl ${CARD}`}>
      <p className="py-6 text-center text-sm text-gray-400 dark:text-gray-500">{text}</p>
    </div>
  )
}

/** 캐시 장비 응답 → 칸에 넣을 값 */
function toSlotItem(item: CashItem | AndroidCashItem): CosmeticSlotItem {
  const cash = item as CashItem
  return {
    slot: item.cash_item_equipment_slot,
    name: item.cash_item_name,
    icon: item.cash_item_icon,
    label: cash.cash_item_label ?? null,
    options: (cash.cash_item_option ?? []).map((o) => `${o.option_type} : +${o.option_value}`),
    dateExpire: item.date_expire,
    optionExpire: item.date_option_expire ?? null,
    description: cash.cash_item_description ?? null,
    coloringPrism: readPrism(item.cash_item_coloring_prism),
    effectPrism: readPrism(cash.cash_item_effect_prism)
  }
}

/** 알파·베타를 함께 그리지 않고 image 한 명만 그리게 하는 값 (주지 않으면 등록 캐릭터에서 둘을 찾아 그린다) */
const SINGLE_FORM: ZeroLook = { alpha: null, beta: null, checkedThrough: null }

/** 제로의 고른 외형 그림. 그 모습의 그림이 없으면 지금 조작 중인 모습일 때만 캐릭터 그림을 쓴다 */
function zeroFormCenter(
  cash: CashItemEquipmentResponse | null,
  look: CashLook,
  avatarUrl: string | null,
  zeroLook: ZeroLook | null | undefined
): { image: string | null; look: ZeroLook } {
  const isBeta = look === 'additional'
  const image = isBeta ? zeroLook?.beta : zeroLook?.alpha
  const isCurrent = (cash?.character_look_mode === '1') === isBeta
  return { image: image?.url ?? (isCurrent ? avatarUrl : null), look: SINGLE_FORM }
}

/**
 * 캐시·뷰티 탭: 게임 코디 창처럼 캐시 장비를 칸에, 아래에 헤어·성형·피부.
 * 머리의 탭으로 착용 중 · 기본 코디 · 코디 프리셋 1~3(아이템이 있는 것만)을 바꿔 보고,
 * 제로(알파 / 베타)·엔젤릭버스터처럼 두 번째 외형이 있으면 외형도 바꾼다 (헤어·성형·피부는 외형만 따른다).
 * 제로는 가운데 그림도 고른 쪽 한 명만 보여 준다
 */
export function CashBeautyPanel({
  cash,
  beauty,
  avatarUrl,
  look: zeroLook,
  characterName
}: {
  cash: CashItemEquipmentResponse | null
  beauty: BeautyEquipmentResponse | null
  avatarUrl: string | null
  look?: ZeroLook | null
  characterName: string
}): React.JSX.Element {
  const [lookChoice, setLook] = useState<CashLook>('base')
  const [presetChoice, setPreset] = useState<CashPreset>('equipped')
  const isZero = isZeroClass(cash?.character_class)
  const hasAdditional =
    isZero ||
    availableCashPresets(cash, 'additional').some(
      (preset) => cashPresetItems(cash, 'additional', preset).length > 0
    ) ||
    Boolean(
      beauty?.additional_character_hair?.hair_name ||
      beauty?.additional_character_face?.face_name ||
      beauty?.additional_character_skin?.skin_name
    )
  const look: CashLook = hasAdditional ? lookChoice : 'base'
  const presets = availableCashPresets(cash, look)
  // 외형을 바꿔 고른 프리셋이 비었으면 착용 중으로
  const preset: CashPreset = presets.includes(presetChoice) ? presetChoice : 'equipped'
  const items = cashPresetItems(cash, look, preset).map(toSlotItem)
  const center = isZero
    ? zeroFormCenter(cash, look, avatarUrl, zeroLook)
    : { image: avatarUrl, look: zeroLook }
  return (
    <div data-cosmetic-panel="cash">
      <CosmeticWindow
        key={`${look}-${preset}`}
        status={`기준: ${cash?.date?.slice(0, 10) ?? '최신'} · 캐시 장비 ${items.length}`}
        headerAction={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {hasAdditional && (
              <FilterTabs
                size="sm"
                options={[
                  { value: 'base', label: isZero ? '알파' : '기본' },
                  { value: 'additional', label: isZero ? '베타' : '두 번째 외형' }
                ]}
                value={look}
                onChange={setLook}
                aria-label="외형"
              />
            )}
            {presets.length > 1 && (
              <FilterTabs
                size="sm"
                options={presets.map((value) => ({
                  value,
                  label: PRESET_LABEL[value]
                }))}
                value={preset}
                onChange={setPreset}
                aria-label="코디 프리셋"
              />
            )}
          </div>
        }
        items={items}
        beauty={
          look === 'additional'
            ? {
                hair: beauty?.additional_character_hair,
                face: beauty?.additional_character_face,
                skin: beauty?.additional_character_skin
              }
            : {
                hair: beauty?.character_hair,
                face: beauty?.character_face,
                skin: beauty?.character_skin
              }
        }
        center={{ ...center, name: characterName, scale: 2.5 }}
      />
    </div>
  )
}

/** 안드로이드 탭: 게임 안드로이드 창처럼 캐시 장비·헤어·성형·피부, 가운데는 안드로이드 */
export function AndroidPanel({
  android
}: {
  android: AndroidEquipmentResponse | null
}): React.JSX.Element {
  if (!android?.android_name) return <Empty text="안드로이드 없음" />
  const flags = [
    ['잡화상점', android.android_shop_usable_flag],
    ['이어센서 클립', android.android_ear_sensor_clip_flag]
  ]
    .filter((flag): flag is [string, string] => Boolean(flag[1]))
    .map(([label, value]) => `${label} ${value}`)
  return (
    <div data-cosmetic-panel="android">
      <CosmeticWindow
        status={flags.join(' · ')}
        items={(android.android_cash_item_equipment ?? []).map(toSlotItem)}
        beauty={{
          hair: android.android_hair,
          face: android.android_face,
          skin: android.android_skin
        }}
        center={{ image: android.android_icon, name: android.android_name, icon: true }}
      />
    </div>
  )
}

/** 남은 기간 뱃지 (영구면 없음) */
function ExpireBadge({ value }: { value: string | null | undefined }): React.JSX.Element | null {
  const badge = expireBadge(value)
  if (!badge) return null
  return (
    <span
      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums ${
        badge.expired
          ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
      }`}
    >
      {badge.text}
    </span>
  )
}

function SmallIcon({
  src,
  alt,
  size
}: {
  src: string | null
  alt: string
  size: number
}): React.JSX.Element {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-lg bg-gray-50 dark:bg-gray-700/50"
      style={{ width: size + 8, height: size + 8 }}
    >
      {src && (
        <img src={src} alt={alt} className="object-contain" style={{ width: size, height: size }} />
      )}
    </span>
  )
}

/**
 * 펫 목록: 펫 한 마리를 한 줄로 — 펫 · 종류 · 남은 기간 | 펫 장비(주문서 +N·옵션) | 자동 스킬 아이콘.
 * 펫 스킬 목록(아이템 줍기 등)은 펫 아이콘에 올리면 보인다
 */
function PetList({ pets }: { pets: readonly PetSlot[] }): React.JSX.Element {
  if (pets.length === 0) {
    return <p className="py-6 text-center text-sm text-gray-400 dark:text-gray-500">펫 없음</p>
  }
  return (
    <ul className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-gray-700 dark:border-gray-700">
      {pets.map((slot) => {
        const equipment = slot.equipment
        const options = (equipment?.item_option ?? [])
          .map((o) => `${o.option_type} +${o.option_value}`)
          .join(' · ')
        return (
          <li key={slot.no} data-pet-slot={slot.no} className="flex items-center gap-3 py-2.5">
            <span title={slot.skills.join('\n') || undefined}>
              <SmallIcon src={slot.icon} alt={slot.name} size={36} />
            </span>
            <div className="w-36 min-w-0 shrink-0">
              <p className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-gray-900 dark:text-white">
                  {slot.nickname ?? slot.name}
                </span>
                <ExpireBadge value={slot.dateExpire} />
              </p>
              {/* 펫 종류(원더 펫 종류) 뱃지 — 비어 있으면 일반 펫 */}
              <span
                data-pet-type={petTypeTone(slot.petType)}
                className={`mt-0.5 inline-block max-w-full truncate rounded px-1.5 py-0.5 text-[10px] leading-none font-semibold ${PET_TYPE_CLASS[petTypeTone(slot.petType)]}`}
              >
                {slot.petType ?? '일반 펫'}
              </span>
            </div>
            {equipment ? (
              <div
                className="flex min-w-0 flex-1 items-center gap-2"
                title={[equipment.item_name, options].filter(Boolean).join('\n')}
              >
                <SmallIcon src={equipment.item_icon} alt={equipment.item_name ?? ''} size={24} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100">
                    {equipment.item_name}
                    {(equipment.scroll_upgrade ?? 0) > 0 && (
                      <span className="ml-1 text-amber-600 dark:text-amber-300">
                        +{equipment.scroll_upgrade}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[11px] text-gray-500 dark:text-gray-400">{options}</p>
                </div>
              </div>
            ) : (
              <p className="flex-1 text-xs text-gray-400 dark:text-gray-500">펫 장비 없음</p>
            )}
            <div className="flex shrink-0 gap-1">
              {slot.autoSkills.map((skill) =>
                skill.icon ? (
                  <img
                    key={skill.name}
                    src={skill.icon}
                    alt={skill.name}
                    title={skill.name}
                    className="h-7 w-7 rounded object-contain"
                  />
                ) : null
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * 펫 탭: 캐릭터 펫 / 월드 공유 펫. 처음은 활성화된 쪽(pet_activate_flag)을 보여 주고,
 * 월드 공유 펫이 있거나 활성화돼 있으면 탭으로 바꿔 본다 (활성화된 쪽에 ON)
 */
export function PetPanel({ pet }: { pet: PetEquipmentResponse | null }): React.JSX.Element {
  const active = activePetKind(pet)
  const [kindChoice, setKind] = useState<PetKind>(active)
  const characterPets = petSlots(pet, 'character')
  const worldPets = petSlots(pet, 'world')
  const showTabs = worldPets.length > 0 || active === 'world'
  const kind: PetKind = showTabs ? kindChoice : 'character'
  const label = (value: PetKind, text: string): React.ReactNode => (
    <>
      {text}
      {value === active && <span className="ml-1 text-[10px] text-emerald-500">ON</span>}
    </>
  )
  const pets = kind === 'world' ? worldPets : characterPets
  return (
    // 카드 머리: 왼쪽에 펫 종류 탭, 그 옆에 상태 줄
    <div data-cosmetic-panel="pet" className={`w-full max-w-3xl ${CARD} pb-1`}>
      <div className="mb-3 flex min-h-8 flex-wrap items-center gap-3">
        {showTabs && (
          <FilterTabs
            size="sm"
            options={[
              { value: 'character', label: label('character', '캐릭터 펫') },
              { value: 'world', label: label('world', '월드 공유 펫') }
            ]}
            value={kind}
            onChange={setKind}
            aria-label="펫 종류"
          />
        )}
        <p className="text-xs text-gray-400 dark:text-gray-500">
          기준: {pet?.date?.slice(0, 10) ?? '최신'} · 펫 {pets.length}
        </p>
      </div>
      <PetList pets={pets} />
    </div>
  )
}
