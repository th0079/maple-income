import type { EquipItem, EquipOption, EquipTitle, EquipmentNoteSnapshot } from '@shared/types'
import {
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_TITLE_SLOT,
  ORDERED_EQUIPMENT_SLOTS,
  RESERVE_RING_SLOT,
  buildEquipmentSlotMap,
  summarizeEquipmentPreset,
  type EquipmentPresetSummary
} from './equipmentNotes'

/** 같은 칸에서 달라진 부분 (아이템이 바뀌면 'item' 하나만) */
export type EquipmentSlotChange =
  | 'item'
  | 'starforce'
  | 'potential'
  | 'additional'
  | 'soulPotential'
  | 'soulAmplify'
  | 'addOption'
  | 'exceptional'
  | 'scroll'
  | 'soul'
  | 'ringLevel'

export const EQUIPMENT_SLOT_CHANGE_LABELS: Record<EquipmentSlotChange, string> = {
  item: '장비',
  starforce: '스타포스',
  potential: '잠재',
  additional: '에디',
  addOption: '추옵',
  exceptional: '익셉셔널',
  scroll: '주문서',
  soul: '소울',
  soulPotential: '소울 잠재',
  soulAmplify: '소울 증폭',
  ringLevel: '반지 레벨'
}

export interface EquipmentSlotComparison {
  slot: string
  label: string
  base: EquipItem | null
  target: EquipItem | null
  changes: EquipmentSlotChange[]
}

export interface EquipmentTitleComparison {
  base: EquipTitle | null
  target: EquipTitle | null
  changed: boolean
}

export interface EquipmentSnapshotComparison {
  slots: EquipmentSlotComparison[]
  title: EquipmentTitleComparison
  baseSummary: EquipmentPresetSummary
  targetSummary: EquipmentPresetSummary
  /** 달라진 칸 수 (칭호 포함) */
  changedCount: number
}

const ADD_OPTION_KEYS: ReadonlyArray<keyof EquipOption> = [
  'str',
  'dex',
  'int',
  'luk',
  'max_hp',
  'max_mp',
  'attack_power',
  'magic_power',
  'armor',
  'speed',
  'jump',
  'boss_damage',
  'damage',
  'all_stat',
  'equipment_level_decrease'
]

function toInt(value: string | number | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  const parsed = Number.parseInt(String(value ?? '').replace(/[^\d-]/g, ''), 10)
  return Number.isFinite(parsed) ? parsed : 0
}

function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? '').trim() === (b ?? '').trim()
}

function sameOptions(a: EquipOption | undefined, b: EquipOption | undefined): boolean {
  return ADD_OPTION_KEYS.every((key) => toInt(a?.[key]) === toInt(b?.[key]))
}

function samePotential(a: EquipItem, b: EquipItem, kind: 'potential' | 'additional'): boolean {
  if (kind === 'potential') {
    return (
      sameText(a.potential_option_grade, b.potential_option_grade) &&
      sameText(a.potential_option_1, b.potential_option_1) &&
      sameText(a.potential_option_2, b.potential_option_2) &&
      sameText(a.potential_option_3, b.potential_option_3)
    )
  }
  return (
    sameText(a.additional_potential_option_grade, b.additional_potential_option_grade) &&
    sameText(a.additional_potential_option_1, b.additional_potential_option_1) &&
    sameText(a.additional_potential_option_2, b.additional_potential_option_2) &&
    sameText(a.additional_potential_option_3, b.additional_potential_option_3)
  )
}

/**
 * 한 칸의 두 아이템에서 달라진 부분.
 * 모양(신비의 모루)·성장 경험치·가위·황금 망치·놀긍 여부 같은 강화 흔적은 세팅 차이로 보지 않는다
 */
export function diffEquipItems(
  base: EquipItem | null | undefined,
  target: EquipItem | null | undefined
): EquipmentSlotChange[] {
  if (!base && !target) return []
  if (!base || !target || !sameText(base.item_name, target.item_name)) return ['item']

  const changes: EquipmentSlotChange[] = []
  if (toInt(base.starforce) !== toInt(target.starforce)) changes.push('starforce')
  if (!samePotential(base, target, 'potential')) changes.push('potential')
  if (!samePotential(base, target, 'additional')) changes.push('additional')
  if (
    !sameText(base.soul_potential_grade, target.soul_potential_grade) ||
    !sameText(base.soul_potential_option_1, target.soul_potential_option_1) ||
    !sameText(base.soul_potential_option_2, target.soul_potential_option_2) ||
    !sameText(base.soul_potential_option_3, target.soul_potential_option_3)
  ) {
    changes.push('soulPotential')
  }
  if (toInt(base.soul_potential_amplified_grade) !== toInt(target.soul_potential_amplified_grade)) {
    changes.push('soulAmplify')
  }
  if (!sameOptions(base.item_add_option, target.item_add_option)) changes.push('addOption')
  if (!sameOptions(base.item_exceptional_option, target.item_exceptional_option)) {
    changes.push('exceptional')
  }
  if (
    toInt(base.scroll_upgrade) !== toInt(target.scroll_upgrade) ||
    !sameOptions(base.item_etc_option, target.item_etc_option)
  ) {
    changes.push('scroll')
  }
  if (
    !sameText(base.soul_name, target.soul_name) ||
    !sameText(base.soul_option, target.soul_option)
  ) {
    changes.push('soul')
  }
  if (toInt(base.special_ring_level) !== toInt(target.special_ring_level)) {
    changes.push('ringLevel')
  }
  return changes
}

/**
 * 두 장비 세팅을 장비창 칸 순서로 비교한다.
 * 예비 특수 반지와 장비창에 없는 칸은 끝에 붙이고, 칭호는 따로 비교한다
 */
export function compareEquipmentSnapshots(
  base: EquipmentNoteSnapshot,
  target: EquipmentNoteSnapshot
): EquipmentSnapshotComparison {
  const baseMap = buildEquipmentSlotMap(base.items)
  const targetMap = buildEquipmentSlotMap(target.items)

  const slotOrder = ORDERED_EQUIPMENT_SLOTS.filter((slot) => slot !== EQUIPMENT_TITLE_SLOT)
  const known = new Set(slotOrder)
  const extra: string[] = []
  for (const slot of [...baseMap.keys(), ...targetMap.keys()]) {
    if (known.has(slot) || slot === EQUIPMENT_TITLE_SLOT) continue
    known.add(slot)
    extra.push(slot)
  }
  // 예비 특수 반지는 장비창에 없는 칸 중 맨 앞
  extra.sort((a, b) => Number(b === RESERVE_RING_SLOT) - Number(a === RESERVE_RING_SLOT))

  const slots = [...slotOrder, ...extra].map((slot): EquipmentSlotComparison => {
    const baseItem = baseMap.get(slot) ?? null
    const targetItem = targetMap.get(slot) ?? null
    return {
      slot,
      label: slot === RESERVE_RING_SLOT ? '예비 반지' : (EQUIPMENT_SLOT_LABELS[slot] ?? slot),
      base: baseItem,
      target: targetItem,
      changes: diffEquipItems(baseItem, targetItem)
    }
  })

  const baseTitle = base.title?.title_name ? base.title : null
  const targetTitle = target.title?.title_name ? target.title : null
  const title: EquipmentTitleComparison = {
    base: baseTitle,
    target: targetTitle,
    changed: !sameText(baseTitle?.title_name, targetTitle?.title_name)
  }

  return {
    slots,
    title,
    baseSummary: summarizeEquipmentPreset(base.items),
    targetSummary: summarizeEquipmentPreset(target.items),
    changedCount: slots.filter((s) => s.changes.length > 0).length + (title.changed ? 1 : 0)
  }
}

/**
 * 비교할 두 세팅의 처음 값 (전 = 먼저 저장한 세팅, 후 = 나중 세팅, 목록은 최신순).
 * 열어 둔 세팅이 있으면 그 세팅과 나머지 중 최신 세팅, 없으면 최신 둘
 */
export function defaultComparePair(
  snapshots: readonly EquipmentNoteSnapshot[],
  activeId: string | null
): { baseId: string; targetId: string } | null {
  if (snapshots.length < 2) return null
  const active = activeId ? snapshots.find((s) => s.id === activeId) : undefined
  if (active) {
    const other = snapshots.find((s) => s.id !== active.id)
    if (!other) return null
    const otherIsNewer = snapshots.indexOf(other) < snapshots.indexOf(active)
    return otherIsNewer
      ? { baseId: active.id, targetId: other.id }
      : { baseId: other.id, targetId: active.id }
  }
  return { baseId: snapshots[1].id, targetId: snapshots[0].id }
}

/** 선택 칸 이름 — 기본 이름(`2026-11-23 세팅`)처럼 이름에 기준 날짜가 있으면 날짜를 또 붙이지 않는다 */
export function snapshotOptionLabel(snap: EquipmentNoteSnapshot): string {
  const preset = snap.presetNo ? ` (P${snap.presetNo})` : ''
  const date = snap.name.includes(snap.snapshotDate) ? '' : ` · ${snap.snapshotDate}`
  return `${snap.name}${preset}${date}`
}

const GRADE_LETTER: Record<string, string> = {
  레전드리: 'L',
  유니크: 'U',
  에픽: 'E',
  레어: 'R'
}

function gradeLetter(grade: string | null | undefined): string {
  return grade ? (GRADE_LETTER[grade] ?? grade) : '없음'
}

export interface EquipmentChangeBadge {
  kind: EquipmentSlotChange
  text: string
}

/**
 * 바뀐 점 뱃지 글자. 같은 아이템이면 바뀐 값을 함께 적는다
 * (스타포스 17→22, 잠재 U→L, 주문서 8→9작, 반지 Lv.3→4 — 값이 같고 옵션만 바뀌면 이름만)
 */
export function describeSlotChanges(
  changes: readonly EquipmentSlotChange[],
  base: EquipItem | null,
  target: EquipItem | null
): EquipmentChangeBadge[] {
  return changes.map((kind): EquipmentChangeBadge => {
    const label = EQUIPMENT_SLOT_CHANGE_LABELS[kind]
    const pair = (a: string | number, b: string | number): string =>
      a === b ? label : `${label} ${a}→${b}`
    switch (kind) {
      case 'item':
        return { kind, text: base && target ? '장비 교체' : base ? '장비 해제' : '장비 착용' }
      case 'starforce':
        return { kind, text: pair(toInt(base?.starforce), toInt(target?.starforce)) }
      case 'potential':
        return {
          kind,
          text: pair(
            gradeLetter(base?.potential_option_grade),
            gradeLetter(target?.potential_option_grade)
          )
        }
      case 'additional':
        return {
          kind,
          text: pair(
            gradeLetter(base?.additional_potential_option_grade),
            gradeLetter(target?.additional_potential_option_grade)
          )
        }
      case 'soulPotential':
        return {
          kind,
          text: pair(
            gradeLetter(base?.soul_potential_grade),
            gradeLetter(target?.soul_potential_grade)
          )
        }
      case 'soulAmplify':
        return {
          kind,
          text: pair(
            toInt(base?.soul_potential_amplified_grade),
            toInt(target?.soul_potential_amplified_grade)
          )
        }
      case 'scroll': {
        const a = toInt(base?.scroll_upgrade)
        const b = toInt(target?.scroll_upgrade)
        return { kind, text: a === b ? label : `${label} ${a}→${b}작` }
      }
      case 'ringLevel':
        return {
          kind,
          text: `반지 Lv.${toInt(base?.special_ring_level)}→${toInt(target?.special_ring_level)}`
        }
      default:
        return { kind, text: label }
    }
  })
}
