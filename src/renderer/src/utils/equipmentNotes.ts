import type { EquipItem, EquipmentNoteSnapshot } from '@shared/types'
import { toKoreanAmount } from './koreanNumber'

/** 칭호 칸 이름 (장비 목록이 아니라 응답의 title로 채운다) */
export const EQUIPMENT_TITLE_SLOT = '칭호'

/** 장비창 7열 그리드 배치 (중앙 3~5열, 1~4행은 캐릭터 영역) */
export const EQUIPMENT_SLOT_LAYOUT: (string | null)[][] = [
  ['반지4', '얼굴장식', null, null, null, '모자', '망토'],
  ['반지3', '눈장식', null, null, null, '상의', '신발'],
  ['반지2', '귀고리', null, null, null, '하의', '장갑'],
  ['반지1', '펜던트', null, null, null, '어깨장식', '훈장'],
  ['벨트', '펜던트2', '무기', '엠블렘', '보조무기', '뱃지', '기계 심장'],
  ['포켓 아이템', '칭호', null, null, null, null, null]
]

export const EQUIPMENT_SLOT_LABELS: Record<string, string> = {
  모자: '모자',
  얼굴장식: '얼굴장식',
  눈장식: '눈장식',
  귀고리: '귀고리',
  어깨장식: '어깨장식',
  상의: '상의',
  하의: '하의',
  장갑: '장갑',
  신발: '신발',
  망토: '망토',
  무기: '무기',
  보조무기: '보조무기',
  엠블렘: '엠블렘',
  반지1: '반지1',
  반지2: '반지2',
  반지3: '반지3',
  반지4: '반지4',
  펜던트: '펜던트',
  펜던트2: '펜던트2',
  벨트: '벨트',
  뱃지: '뱃지',
  훈장: '훈장',
  '포켓 아이템': '포켓',
  '기계 심장': '하트',
  [EQUIPMENT_TITLE_SLOT]: '칭호'
}

export const ORDERED_EQUIPMENT_SLOTS: string[] = EQUIPMENT_SLOT_LAYOUT.flat().filter(
  (slot): slot is string => slot !== null
)

export const SNAPSHOT_REFRESH_DUE_MS = 30 * 24 * 60 * 60 * 1000

export interface EquipmentMemoEntry {
  slot: string
  label: string
  itemName: string
  itemIcon: string | null
  memo: string
}

export function buildEquipmentSlotMap(items: EquipItem[]): Map<string, EquipItem> {
  const map = new Map<string, EquipItem>()
  for (const item of items) {
    if (item?.item_equipment_slot) {
      map.set(item.item_equipment_slot, item)
    }
  }
  return map
}

export function cleanItemMemos(memos: Record<string, string>): Record<string, string> {
  const cleaned: Record<string, string> = {}
  for (const [slot, text] of Object.entries(memos)) {
    const trimmed = text.trim()
    if (trimmed) cleaned[slot] = trimmed
  }
  return cleaned
}

/** 스냅샷에 기록된 아이템 메모 목록을 장비창 슬롯 순서대로 반환한다 */
export function getEquipmentMemoEntries(snapshot: EquipmentNoteSnapshot): EquipmentMemoEntry[] {
  const slotMap = buildEquipmentSlotMap(snapshot.items)
  const seen = new Set<string>()
  const entries: EquipmentMemoEntry[] = []

  const addSlotIfPresent = (slot: string): void => {
    if (seen.has(slot)) return
    seen.add(slot)
    const memo = snapshot.itemMemos[slot]?.trim()
    if (!memo) return

    if (slot === EQUIPMENT_TITLE_SLOT) {
      entries.push({
        slot,
        label: EQUIPMENT_SLOT_LABELS[slot] ?? slot,
        itemName: snapshot.title?.title_name || '칭호',
        itemIcon: snapshot.title?.title_icon ?? null,
        memo
      })
      return
    }

    const item = slotMap.get(slot)
    entries.push({
      slot,
      label: EQUIPMENT_SLOT_LABELS[slot] ?? slot,
      itemName: item?.item_name || EQUIPMENT_SLOT_LABELS[slot] || slot,
      itemIcon: item?.item_icon ?? null,
      memo
    })
  }

  for (const slot of ORDERED_EQUIPMENT_SLOTS) {
    addSlotIfPresent(slot)
  }
  for (const slot of Object.keys(snapshot.itemMemos)) {
    addSlotIfPresent(slot)
  }

  return entries
}

/** 넥슨 Open API 이용 의무(30일 이내 갱신) 기준 갱신 필요 여부 */
export function isSnapshotRefreshDue(
  snapshot: EquipmentNoteSnapshot,
  nowMs: number = Date.now()
): boolean {
  const parsed = Date.parse(snapshot.refreshedAt || snapshot.createdAt)
  if (!Number.isFinite(parsed)) return true
  return nowMs - parsed >= SNAPSHOT_REFRESH_DUE_MS
}

export interface EquipmentPresetSummary {
  itemCount: number
  totalStarforce: number
  mesoDropRate: number
  itemDropRate: number
  seedRingName: string | null
  /** 예비 특수 반지 (칸을 연 리스트레인트·컨티뉴어스 링 4레벨 이상이 있을 때만) */
  reserveRingName: string | null
}

const MESO_OPTION_PATTERN = /메소\s*획득량\s*:?\s*\+?(\d+)%/
const DROP_OPTION_PATTERN = /아이템\s*드롭률\s*:?\s*\+?(\d+)%/

/** 착용 장비 응답에서 예비 특수 반지가 오는 칸 이름 (장비 창 그리드에는 없는 칸) */
export const RESERVE_RING_SLOT = '예비 특수 반지'

/** 4레벨 이상이면 예비 특수 반지 칸을 여는 특수 반지 */
const RESERVE_RING_HOST_NAMES = ['리스트레인트 링', '컨티뉴어스 링'] as const
const RESERVE_RING_HOST_MIN_LEVEL = 4

/** 예비 특수 반지 칸을 여는 반지인지 (리스트레인트 링·컨티뉴어스 링 4레벨 이상) */
export function opensReserveRingSlot(item: EquipItem): boolean {
  if (item.item_equipment_slot === RESERVE_RING_SLOT) return false
  const name = item.item_name ?? ''
  return (
    RESERVE_RING_HOST_NAMES.some((host) => name.includes(host)) &&
    Number(item.special_ring_level ?? 0) >= RESERVE_RING_HOST_MIN_LEVEL
  )
}

/**
 * 장비 목록(고른 프리셋)에서 예비 특수 반지와 그 칸을 연 반지가 끼워진 칸.
 * 예비 반지가 없거나 칸을 연 반지가 없으면 null
 */
export function findReserveRing(
  items: readonly EquipItem[]
): { hostSlot: string; ring: EquipItem } | null {
  const ring = items.find(
    (item) => item.item_equipment_slot === RESERVE_RING_SLOT && item.item_name
  )
  const host = items.find(opensReserveRingSlot)
  return ring && host ? { hostSlot: host.item_equipment_slot, ring } : null
}

/** 프리셋 장비 목록의 총 스타포스·메획/아획 합계·시드링·예비 특수 반지를 요약한다 */
export function summarizeEquipmentPreset(items: readonly EquipItem[]): EquipmentPresetSummary {
  let totalStarforce = 0
  let mesoDropRate = 0
  let itemDropRate = 0
  let seedRingName: string | null = null

  for (const item of items) {
    const sf = Number.parseInt(item.starforce ?? '', 10)
    if (Number.isFinite(sf) && sf > 0) totalStarforce += sf

    const potentials = [
      item.potential_option_1,
      item.potential_option_2,
      item.potential_option_3,
      item.additional_potential_option_1,
      item.additional_potential_option_2,
      item.additional_potential_option_3
    ]
    for (const opt of potentials) {
      if (!opt) continue
      const mesoMatch = MESO_OPTION_PATTERN.exec(opt)
      if (mesoMatch) mesoDropRate += Number.parseInt(mesoMatch[1], 10)
      const dropMatch = DROP_OPTION_PATTERN.exec(opt)
      if (dropMatch) itemDropRate += Number.parseInt(dropMatch[1], 10)
    }

    const ringLevel = Number(item.special_ring_level)
    // 예비 칸의 반지는 착용 반지가 아니라 따로 보여 준다
    if (
      !seedRingName &&
      item.item_equipment_slot !== RESERVE_RING_SLOT &&
      Number.isFinite(ringLevel) &&
      ringLevel > 0
    ) {
      seedRingName = `${item.item_name} Lv.${ringLevel}`
    }
  }

  const reserve = findReserveRing(items)?.ring
  const reserveLevel = Number(reserve?.special_ring_level)
  const reserveRingName = reserve
    ? `${reserve.item_name}${Number.isFinite(reserveLevel) && reserveLevel > 0 ? ` Lv.${reserveLevel}` : ''}`
    : null

  return {
    itemCount: items.length,
    totalStarforce,
    mesoDropRate,
    itemDropRate,
    seedRingName,
    reserveRingName
  }
}

/** 전투력을 조/억/만 단위 짧은 문자열로 포맷한다 (1만 미만은 정수, 유효하지 않으면 '-') */
export function formatCombatPowerShort(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '-'
  const rounded = value >= 10_000 ? Math.floor(value / 10_000) * 10_000 : Math.floor(value)
  return toKoreanAmount(rounded)
}
