import type {
  Character,
  DropItem,
  DropPartyDistribution,
  DropStorageItem,
  DropStorageKind
} from '@shared/types'
import { getWeekKeyFromIso } from '@shared/kstTime'
import { getReceivedShare } from '@shared/dropDistributions'
import { isStorageIncomeExcluded } from '@shared/dropStorage'
import { findLaterSaleAmount, resolveDropItemName, type DropDetailItem } from './dropAnalytics'
import { getMonthKey } from './incomePage'
import { getPendingDistributionCount, supportsDropDistributions } from './partyDrops'

/** 획득 내역을 지금 상태로 거르기 */
export type AcquisitionFilter = 'all' | 'stored' | 'used' | 'sold'

export function matchesAcquisitionFilter(
  storage: DropStorageKind | undefined,
  filter: AcquisitionFilter
): boolean {
  if (filter === 'all') return true
  if (filter === 'stored') return storage === 'acquired'
  if (filter === 'used') return storage === 'used'
  return storage !== 'acquired' && storage !== 'used'
}

/** 획득 내역 줄마다의 수익. 나중에 판 보관함 아이템은 판매한 주의 수익이고, 수익이 없으면 null */
export function buildAcquisitionIncomes(
  details: readonly DropDetailItem[],
  allDetails: readonly DropDetailItem[]
): Map<DropDetailItem, number | null> {
  const sales = allDetails.filter((detail) => detail.storage === 'pastSale')
  return new Map(
    details.map((detail) => {
      if (!isStorageIncomeExcluded(detail.storage)) return [detail, detail.total]
      const laterSale = findLaterSaleAmount(detail, sales)
      return [detail, laterSale !== null && laterSale > 0 ? laterSale : null]
    })
  )
}

/** 정산 내역 한 줄: 판매·사용 기록이나 보관 중인 아이템의 파티 분배 정산 */
export interface DropSettlementEntry {
  id: string
  status: 'sold' | 'used' | 'stored'
  itemId: string
  name: string
  characterId: string
  characterName: string
  worldName?: string
  /** 정산 목록 하나를 함께 쓰는 개수 (결산 묶음) */
  qty: number
  weekKey: string
  recordedAt?: string
  partySize: number
  partyTitle?: string
  salePrice?: number
  feeRate?: number
  /** 내 몫 (수익이 들어간 판매 기록만) */
  myShare?: number
  distributions: DropPartyDistribution[]
  pendingCount: number
  /** 정산을 모두 마친 주 (마지막 정산 시각, 시각이 없는 옛 기록은 드롭 주차). 미정산이면 없음 */
  settledWeekKey?: string
  /** 판매·사용 기록이면 정산을 바꿀 드롭 상세 */
  detail?: DropDetailItem
  /** 보관 중이면 정산을 담은 보관함 아이템 id */
  storageId?: string
}

function settlementState(
  distributions: readonly DropPartyDistribution[],
  weekKey: string
): Pick<DropSettlementEntry, 'pendingCount' | 'settledWeekKey'> {
  const pendingCount = getPendingDistributionCount(distributions)
  if (pendingCount > 0) return { pendingCount }
  const lastSettledAt = distributions
    .map((item) => item.settledAt)
    .filter((value): value is string => value !== undefined && !Number.isNaN(Date.parse(value)))
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0]
  return {
    pendingCount,
    settledWeekKey: lastSettledAt ? getWeekKeyFromIso(lastSettledAt) : weekKey
  }
}

/** 정산을 모두 마친 주가 보는 기간(주·월·전체)에 드는지 */
export function isSettledInPeriod(
  { settledWeekKey }: Pick<DropSettlementEntry, 'settledWeekKey'>,
  view: 'week' | 'month' | 'all',
  weekKey: string,
  monthKey: string
): boolean {
  if (settledWeekKey === undefined) return false
  if (view === 'all') return true
  return view === 'week' ? settledWeekKey === weekKey : getMonthKey(settledWeekKey) === monthKey
}

function entryTime(entry: DropSettlementEntry): number {
  const time = Date.parse(entry.recordedAt ?? `${entry.weekKey}T00:00:00+09:00`)
  return Number.isNaN(time) ? 0 : time
}

/**
 * 판매·사용 기록(전체 기간의 드롭 상세)과 보관함에 흩어진 파티 정산을 최신순으로 모은다.
 * 결산 묶음은 여러 개가 정산 목록 하나를 함께 쓰므로 한 줄로 보인다.
 */
export function buildSettlementEntries(
  details: readonly DropDetailItem[],
  storage: readonly DropStorageItem[],
  items: readonly DropItem[],
  characters: readonly Character[]
): DropSettlementEntry[] {
  const byDistributions = new Map<DropPartyDistribution[], DropSettlementEntry>()
  for (const detail of details) {
    const { distributions } = detail
    // 보관 중인 아이템의 정산은 보관함 아이템에, 판매됨의 정산은 판매 기록에 있다
    if (!distributions?.length || detail.splitExcluded) continue
    if (detail.storage === 'acquired' || !supportsDropDistributions(detail.storage)) continue
    const existing = byDistributions.get(distributions)
    if (existing) {
      existing.qty += detail.qty
      continue
    }
    byDistributions.set(distributions, {
      id: `${detail.id}__${detail.partyId ?? ''}`,
      status: detail.storage === 'used' ? 'used' : 'sold',
      itemId: detail.itemId,
      name: detail.name,
      characterId: detail.characterId,
      characterName: detail.characterName,
      worldName: detail.worldName,
      qty: detail.qty,
      weekKey: detail.weekKey,
      recordedAt: detail.recordedAt,
      partySize: detail.partySize ?? 1,
      partyTitle: detail.partyTitle,
      salePrice: detail.salePrice,
      feeRate: detail.feeRate,
      ...(detail.storage !== 'used' && { myShare: detail.total }),
      distributions,
      ...settlementState(distributions, detail.weekKey),
      detail
    })
  }

  const entries = [...byDistributions.values()]
  for (const stored of storage) {
    const { distributions } = stored
    if (!distributions?.length || stored.splitExcluded) continue
    const item = items.find((candidate) => candidate.id === stored.dropItemId)
    entries.push({
      id: `stored__${stored.id}`,
      status: 'stored',
      itemId: stored.dropItemId,
      name: resolveDropItemName(stored.dropItemName, item?.name),
      characterId: stored.characterId,
      characterName:
        characters.find((character) => character.id === stored.characterId)?.name ?? '알 수 없음',
      worldName: stored.worldName,
      qty: 1,
      weekKey: stored.weekKey,
      recordedAt: stored.acquiredAt,
      partySize: stored.partySize ?? 1,
      partyTitle: stored.partyTitle,
      salePrice: stored.salePrice,
      feeRate: stored.feeRate,
      distributions,
      ...settlementState(distributions, stored.weekKey),
      storageId: stored.id
    })
  }
  return entries.sort((left, right) => entryTime(right) - entryTime(left))
}

/** 정산 내역의 캐릭터 묶음 */
export interface DropSettlementGroup {
  characterId: string
  characterName: string
  entries: DropSettlementEntry[]
  /** 내가 나눠 줄 정산이 남은 줄 수 */
  pendingSendCount: number
  /** 분배자에게 아직 받지 못한 줄 수 */
  pendingReceiveCount: number
}

/** 최신순 정산 목록을 캐릭터로 묶는다 (줄 순서를 유지하고, 캐릭터는 가장 최근 줄 순) */
export function buildSettlementGroups(
  entries: readonly DropSettlementEntry[]
): DropSettlementGroup[] {
  const groups = new Map<string, DropSettlementGroup>()
  for (const entry of entries) {
    const group = groups.get(entry.characterId) ?? {
      characterId: entry.characterId,
      characterName: entry.characterName,
      entries: [],
      pendingSendCount: 0,
      pendingReceiveCount: 0
    }
    group.entries.push(entry)
    if (entry.pendingCount > 0) {
      if (getReceivedShare(entry.distributions)) group.pendingReceiveCount += 1
      else group.pendingSendCount += 1
    }
    groups.set(entry.characterId, group)
  }
  return [...groups.values()]
}
