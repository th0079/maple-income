import type {
  CubeHistoryItem,
  ExpenseCategory,
  LedgerEntry,
  PotentialHistoryItem,
  SoulPotentialHistoryItem,
  StarforceHistoryItem
} from '@shared/types'
import type { ItemMetadata, PotentialLikeHistoryItem } from '../types'
import { formatKstDate } from './dates'
import {
  getCubeHistoryCost,
  getPotentialHistoryResetCost,
  getPotentialVariantFromLabel,
  getRepresentativeOptionGrade,
  SOUL_POTENTIAL_TYPE_LABEL,
  toSoulPotentialListItem
} from './potential'
import { buildStarforceSummary } from './starforce'

/** 하루 강화 기록을 아이템마다 묶은 가계부 지출 한 건 (아직 저장하지 않음) */
export interface QuickLedgerDraft {
  /** 같은 날 안에서 고유 (분류·캐릭터·아이템·재설정 종류) */
  key: string
  category: Extract<ExpenseCategory, '스타포스 강화' | '잠재능력 재설정'>
  characterName: string
  itemName: string
  amount: number
  description: string
  /** 묶음의 마지막 기록 시각 (ISO) — 가계부 항목 날짜 */
  date: string
  /** 스타포스 파괴 횟수 — 파괴 복구 비용(복구 아이템·복구 메소)은 금액에 들어 있지 않다 */
  destroyCount?: number
}

export interface QuickLedgerDayRecords {
  starforce: StarforceHistoryItem[]
  potential: PotentialHistoryItem[]
  cube: CubeHistoryItem[]
  soulPotential: SoulPotentialHistoryItem[]
}

function toIso(dateCreate: string): string {
  const time = new Date(dateCreate).getTime()
  return Number.isNaN(time) ? dateCreate : new Date(time).toISOString()
}

function latestOf(dates: string[]): string {
  return dates.reduce((latest, date) =>
    new Date(date).getTime() > new Date(latest).getTime() ? date : latest
  )
}

/** 묶음 키 → 이미 가계부에 넣은 마지막 강화 기록 시각 (ms) */
export type CoveredUntil = Map<string, number>

function starforceDraftKey(
  item: Pick<StarforceHistoryItem, 'character_name' | 'target_item'>
): string {
  return `starforce::${item.character_name}::${item.target_item}`
}

function isAfterCovered(coveredUntil: CoveredUntil, key: string, dateCreate: string): boolean {
  const covered = coveredUntil.get(key)
  if (covered === undefined) return true
  const time = new Date(dateCreate).getTime()
  return Number.isNaN(time) || time > covered
}

/**
 * 고른 날(KST)에 빠른 등록으로 넣은 가계부 지출에서, 묶음마다 넣은 마지막 강화 기록 시각.
 * 같은 날 다시 열면 그 뒤의 기록만 새 초안이 된다 (하루 두 번 등록해도 앞선 금액이 다시 들어가지 않는다).
 * 날은 가계부 항목 날짜가 아니라 강화 기록 시각으로 본다 — 항목 날짜를 다른 날로 고쳐도 등록한 기록은 그대로다
 */
export function buildCoveredUntil(entries: LedgerEntry[], dateKst: string): CoveredUntil {
  const covered: CoveredUntil = new Map()
  for (const entry of entries) {
    if (!entry.enhanceDraft) continue
    const time = new Date(entry.enhanceDraft.coveredUntil).getTime()
    if (Number.isNaN(time) || formatKstDate(new Date(time)) !== dateKst) continue
    const key = entry.enhanceDraft.key
    covered.set(key, Math.max(covered.get(key) ?? 0, time))
  }
  return covered
}

/**
 * 묶음 정보 없이 예전에 등록한 같은 날·캐릭터·분류·아이템 지출이 있는지 — 어느 기록까지 넣었는지 모르므로
 * 그런 초안은 기본으로 체크하지 않는다 (사용자가 확인하고 고른다)
 */
export function hasLegacyEntryForDraft(
  draft: QuickLedgerDraft,
  characterId: string | undefined,
  entries: LedgerEntry[]
): boolean {
  const day = formatKstDate(new Date(draft.date))
  return entries.some(
    (entry) =>
      !entry.enhanceDraft &&
      entry.type === 'expense' &&
      (entry.characterId || undefined) === characterId &&
      entry.category === draft.category &&
      (entry.description ?? '').startsWith(`${draft.itemName} `) &&
      formatKstDate(new Date(entry.date)) === day
  )
}

/** 스타포스: 캐릭터·아이템마다 한 건 — 메모 `아이템 17→22성 · 38회 · 파괴 1회` */
export function buildStarforceDrafts(
  items: StarforceHistoryItem[],
  itemMetadataMap: Record<string, ItemMetadata>,
  coveredUntil: CoveredUntil = new Map()
): QuickLedgerDraft[] {
  const uncovered = items.filter((item) =>
    isAfterCovered(coveredUntil, starforceDraftKey(item), item.date_create)
  )
  return buildStarforceSummary(uncovered, itemMetadataMap)
    .filter((summary) => summary.totalCost > 0)
    .map((summary) => {
      const range = `${summary.startStar}→${summary.finalDestroyed ? '파괴' : `${summary.finalStar}성`}`
      const parts = [`${summary.itemName} ${range}`, `${summary.attemptCount.toLocaleString()}회`]
      if (summary.destroyCount > 0) parts.push(`파괴 ${summary.destroyCount.toLocaleString()}회`)
      return {
        key: starforceDraftKey({
          character_name: summary.characterName,
          target_item: summary.itemName
        }),
        category: '스타포스 강화' as const,
        characterName: summary.characterName,
        itemName: summary.itemName,
        amount: summary.totalCost,
        description: parts.join(' · '),
        date: toIso(summary.endDate),
        destroyCount: summary.destroyCount
      }
    })
}

interface PotentialGroupInput {
  item: PotentialLikeHistoryItem
  /** 재설정 종류 (잠재능력 재설정 종류·큐브 이름·소울 잠재능력 재설정) */
  label: string
  cost: number | null
}

/**
 * 잠재능력·큐브·소울 잠재능력: 캐릭터·아이템·재설정 종류마다 한 건 —
 * 메모 `아이템 블랙 큐브 12회 · 유니크→레전드리` (등급이 그대로면 등급 생략). 비용을 알 수 없는 묶음은 뺀다
 */
export function buildPotentialDrafts(
  records: Omit<QuickLedgerDayRecords, 'starforce'>,
  coveredUntil: CoveredUntil = new Map(),
  cubePrices?: Record<string, number>
): QuickLedgerDraft[] {
  const inputs: PotentialGroupInput[] = [
    ...records.potential.map((item) => ({
      item,
      label: item.potential_type,
      cost: getPotentialHistoryResetCost(item, item.potential_type)
    })),
    ...records.cube.map((item) => ({
      item,
      label: item.cube_type,
      cost: getCubeHistoryCost(item, cubePrices)
    })),
    ...records.soulPotential.map((soul) => {
      const item = toSoulPotentialListItem(soul)
      return {
        item,
        label: SOUL_POTENTIAL_TYPE_LABEL,
        cost: getPotentialHistoryResetCost(item, SOUL_POTENTIAL_TYPE_LABEL)
      }
    })
  ]

  const groups = new Map<string, PotentialGroupInput[]>()
  for (const input of inputs) {
    const key = `potential::${input.item.character_name}::${input.item.target_item}::${input.label}`
    // 이미 등록한 기록은 빼고 그 뒤의 기록만 새 초안으로 만든다
    if (!isAfterCovered(coveredUntil, key, input.item.date_create)) continue
    const group = groups.get(key)
    if (group) group.push(input)
    else groups.set(key, [input])
  }

  const drafts: QuickLedgerDraft[] = []
  for (const [key, group] of groups) {
    const amount = group.reduce((sum, input) => sum + (input.cost ?? 0), 0)
    if (amount <= 0) continue
    const sorted = [...group].sort(
      (a, b) => new Date(a.item.date_create).getTime() - new Date(b.item.date_create).getTime()
    )
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const additional = getPotentialVariantFromLabel(first.label) === 'additional'
    const before = getRepresentativeOptionGrade(
      additional
        ? first.item.before_additional_potential_option
        : first.item.before_potential_option
    )
    const after = getRepresentativeOptionGrade(
      additional ? last.item.after_additional_potential_option : last.item.after_potential_option
    )
    const parts = [`${first.item.target_item} ${first.label} ${group.length.toLocaleString()}회`]
    if (before && after && before !== after) parts.push(`${before}→${after}`)
    drafts.push({
      key,
      category: '잠재능력 재설정',
      characterName: first.item.character_name,
      itemName: first.item.target_item,
      amount,
      description: parts.join(' · '),
      date: toIso(latestOf(group.map((input) => input.item.date_create)))
    })
  }
  return drafts.sort((a, b) => b.amount - a.amount)
}

/**
 * 같은 날·캐릭터·분류·메모·금액의 지출이 이미 가계부에 있으면 등록한 것으로 본다 (두 번 누르지 않게).
 * characterId는 기록의 캐릭터 이름으로 찾은 등록 캐릭터 (없으면 캐릭터 없는 항목).
 * 같은 묶음 키로 넣은 지출은 보지 않는다 — 그 기록은 이미 초안에서 빠졌으므로, 횟수·금액이 같아도 새 기록이다
 */
export function isDraftRegistered(
  draft: QuickLedgerDraft,
  characterId: string | undefined,
  entries: LedgerEntry[]
): boolean {
  const day = formatKstDate(new Date(draft.date))
  return entries.some(
    (entry) =>
      entry.enhanceDraft?.key !== draft.key &&
      entry.type === 'expense' &&
      (entry.characterId || undefined) === characterId &&
      entry.category === draft.category &&
      entry.amount === draft.amount &&
      entry.description === draft.description &&
      formatKstDate(new Date(entry.date)) === day
  )
}
