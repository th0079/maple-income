import type { DropItem } from '@shared/types'
import {
  describeAuctionEnhancement,
  pickAuctionUnitPrice,
  type ParsedAuctionRow
} from '../../utils/ocr/parseAuction'
import { resolveAllowedDropItem } from '../../utils/ocr/dictionary'

/**
 * 시세 스샷 여러 줄 한 번에 반영 — 줄 고르기 규칙.
 * 한 아이템의 시세는 하나라서 같은 아이템 줄은 한 줄만 고를 수 있다 (다른 줄을 고르면 앞서 고른 줄이 풀린다)
 */

/** 시세로 반영할 수 있는 줄의 아이템 (등록할 수 없거나 개당 가격이 없으면 null) */
export function priceRowItemName(
  row: ParsedAuctionRow,
  items: readonly DropItem[],
  preferredCandidate?: string
): string | null {
  const resolved = resolveAllowedDropItem(
    row.baseItemName ?? row.itemName,
    items,
    preferredCandidate
  )
  if (!resolved.allowed || pickAuctionUnitPrice(row) === undefined) return null
  return resolved.name
}

/**
 * 처음 체크 상태: 아이템마다 첫 줄만. 강화한 장비 줄은 노작 시세가 아니라 체크하지 않는다
 * (같은 아이템의 노작 줄이 뒤에 있으면 그 줄을 고른다)
 */
export function initialPriceChecks(
  rows: readonly ParsedAuctionRow[],
  items: readonly DropItem[],
  selectedCandidates?: Readonly<Record<number, string>>
): boolean[] {
  const taken = new Set<string>()
  return rows.map((row, index) => {
    const name = priceRowItemName(row, items, selectedCandidates?.[index])
    if (!name || taken.has(name) || describeAuctionEnhancement(row)) return false
    taken.add(name)
    return true
  })
}

/** 한 줄의 체크를 바꾼다. 체크하면 같은 아이템의 다른 줄은 풀린다 */
export function togglePriceCheck(
  rows: readonly ParsedAuctionRow[],
  checked: readonly boolean[],
  index: number,
  items: readonly DropItem[],
  selectedCandidates?: Readonly<Record<number, string>>
): boolean[] {
  const name = priceRowItemName(rows[index], items, selectedCandidates?.[index])
  if (!name) return rows.map((_, i) => Boolean(checked[i]))
  const turningOn = !checked[index]
  return rows.map((row, i) => {
    if (i === index) return turningOn
    if (turningOn && priceRowItemName(row, items, selectedCandidates?.[i]) === name) return false
    return Boolean(checked[i])
  })
}

/** 한 줄의 레벨 후보를 바꿨을 때 같은 아이템이 두 줄 체크되지 않도록 다른 줄의 체크를 푼다 */
export function reconcilePriceChecksOnCandidateChange(
  rows: readonly ParsedAuctionRow[],
  checked: readonly boolean[],
  changedIndex: number,
  items: readonly DropItem[],
  selectedCandidates: Readonly<Record<number, string>>
): boolean[] {
  if (!checked[changedIndex]) return rows.map((_, i) => Boolean(checked[i]))
  const name = priceRowItemName(rows[changedIndex], items, selectedCandidates[changedIndex])
  if (!name) return rows.map((_, i) => Boolean(checked[i]))
  return rows.map((row, i) => {
    if (i === changedIndex) return true
    if (checked[i] && priceRowItemName(row, items, selectedCandidates[i]) === name) return false
    return Boolean(checked[i])
  })
}

export interface CheckedPriceTarget {
  row: ParsedAuctionRow
  unitPrice: number
  /** 일괄 반영 시작 시점에 확정된 아이템 이름 (도중 신규 등록으로 기본 후보가 바뀌지 않게 고정) */
  targetName: string
}

/** 체크된 줄의 반영 대상과 시작 시점의 확정 아이템 이름을 모은다 */
export function resolveCheckedPriceTargets(
  rows: readonly ParsedAuctionRow[],
  checked: readonly boolean[] | undefined,
  items: readonly DropItem[],
  selectedCandidates?: Readonly<Record<number, string>>
): CheckedPriceTarget[] {
  return rows.flatMap((row, index) => {
    if (!checked?.[index]) return []
    const unitPrice = pickAuctionUnitPrice(row)
    if (unitPrice === undefined) return []
    const resolved = resolveAllowedDropItem(
      row.baseItemName ?? row.itemName,
      items,
      selectedCandidates?.[index]
    )
    if (!resolved.allowed) return []
    return [{ row, unitPrice, targetName: resolved.name }]
  })
}
