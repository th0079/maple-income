import type {
  Character,
  DropItem,
  DropPartyDistribution,
  DropRecord,
  DropStorageItem,
  DropStorageKind,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  countsAsAcquisition,
  isStorageIncomeExcluded,
  storageAmountLabel
} from '@shared/dropStorage'
import { receivedFromKey } from '@shared/dropDistributions'
import { toKstDateStr } from '@shared/kstTime'
import { getWeekRangeMs } from './incomePage'

export type DropSummaryItem = {
  id: string
  name: string
  qty: number
  total: number
}

export type DropDetailItem = {
  id: string
  itemId: string
  name: string
  characterId: string
  characterName: string
  /** 기록 당시 캐릭터의 월드 (예전 기록에는 없다) */
  worldName?: string
  qty: number
  total: number
  salePrice?: number
  feeRate?: number
  weekKey: string
  /** 화면에 보일 파티 인원 (옛 결산은 금액으로 추정한 값일 수 있다) */
  partySize?: number
  /** 저장된 기록·결산 묶음의 파티 인원. 기록을 찾아 고칠 때는 이 값을 쓴다 */
  storedPartySize?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  memo?: string
  /** 사용 내역에서 남긴 별도의 사용 기록 메모 */
  usedMemo?: string
  /** 보관함 기록 구분 (@shared/dropStorage) */
  storage?: DropStorageKind
  /** 주를 넘긴 보관함 판매를 잇는 날짜 (soldLater = 판매일, pastSale = 획득일) */
  storageLinkedAt?: string
  /** 등록 시각. 결산한 주는 묶음 안에서 가장 늦게 등록한 시각 (옛 결산은 없음) */
  recordedAt?: string
}

type LegacyHistoryDropItem = {
  dropItemId: string
  itemName?: string
  quantity: number
  totalPrice: number
  characterId?: string
  characterName?: string
  salePrice?: number
  feeRate?: number
  partySize?: number
  memo?: string
}

type WeeklyIncomeRecordWithLegacyDropDetails = WeeklyIncomeRecord & {
  dropItemDetails?: LegacyHistoryDropItem[]
}

export function resolveDropItemName(nameFromRecord?: string, nameFromItem?: string): string {
  const normalizedRecordName = nameFromRecord?.trim()
  if (normalizedRecordName) return normalizedRecordName

  const normalizedItemName = nameFromItem?.trim()
  return normalizedItemName || '알 수 없음'
}

export function getDropRecordTotal(record: DropRecord, item?: DropItem): number {
  // 보관함에 넣은 획득 기록은 판매·사용 전이라 수익이 아니다
  if (isStorageIncomeExcluded(record.storage)) return 0
  const unitPrice = record.snapshotPrice ?? item?.price ?? 0
  return Math.floor(unitPrice / Math.max(1, record.partySize ?? 1)) * record.quantity
}

export function getSnapshotPriceForWeek(item: DropItem | undefined, weekKey: string): number {
  if (!item) return 0

  const { startMs, endMs } = getWeekRangeMs(weekKey)
  const priceTimeline = [
    ...(item.priceHistory ?? []),
    ...(item.updatedAt ? [{ price: item.price, date: item.updatedAt }] : [])
  ]
    .map((entry) => ({
      price: entry.price,
      time: new Date(entry.date).getTime()
    }))
    .filter((entry) => Number.isFinite(entry.time))
    .sort((left, right) => left.time - right.time)

  if (priceTimeline.length === 0) return item.price

  // 주차 내에 가격 변동이 있었다면 해당 주차의 마지막 시세를 사용한다.
  const inWeekPrices = priceTimeline.filter((entry) => entry.time >= startMs && entry.time < endMs)
  if (inWeekPrices.length > 0) {
    return inWeekPrices[inWeekPrices.length - 1].price
  }

  let resolvedPrice = priceTimeline[0].price
  for (const entry of priceTimeline) {
    if (entry.time > startMs) break
    resolvedPrice = entry.price
  }
  return resolvedPrice
}

function buildLiveWeekDropDetails(
  weekKey: string,
  records: DropRecord[],
  items: DropItem[],
  characters: Character[]
): DropDetailItem[] {
  const details: DropDetailItem[] = []

  for (const record of records) {
    if (record.weekKey !== weekKey) continue

    const item = items.find((candidate) => candidate.id === record.dropItemId)
    const character = characters.find((candidate) => candidate.id === record.characterId)
    const partySize = Math.max(1, record.partySize ?? 1)
    const qty = Math.max(1, record.quantity)
    const singleUnitPrice = isStorageIncomeExcluded(record.storage)
      ? 0
      : (record.snapshotPrice ?? item?.price ?? 0)
    const singleTotal = Math.floor(singleUnitPrice / partySize)

    for (let i = 0; i < qty; i++) {
      details.push({
        id: qty === 1 ? record.id : `${record.id}__${i}`,
        itemId: record.dropItemId,
        name: resolveDropItemName(record.dropItemName, item?.name),
        characterId: record.characterId,
        characterName: character?.name ?? '알 수 없음',
        ...(record.worldName && { worldName: record.worldName }),
        qty: 1,
        total: singleTotal,
        salePrice: record.salePrice,
        feeRate: record.feeRate,
        weekKey,
        partySize,
        storedPartySize: partySize,
        ...(record.partyId && { partyId: record.partyId }),
        ...(record.partyTitle && { partyTitle: record.partyTitle }),
        ...(record.splitExcluded && { splitExcluded: true }),
        ...(record.distributions?.length && { distributions: record.distributions }),
        memo: record.memo,
        ...(record.usedMemo && { usedMemo: record.usedMemo }),
        recordedAt: record.recordedAt,
        ...(record.storage && { storage: record.storage }),
        ...(record.storageLinkedAt && { storageLinkedAt: record.storageLinkedAt })
      })
    }
  }

  return details
}

function buildHistoryWeekDropDetails(
  weekKey: string,
  historyRecord: WeeklyIncomeRecord | undefined,
  items: DropItem[],
  characters: Character[]
): DropDetailItem[] {
  if (!historyRecord) return []

  const recordWithLegacyDetails = historyRecord as WeeklyIncomeRecordWithLegacyDropDetails
  const historyDropItems =
    historyRecord.dropItems ??
    recordWithLegacyDetails.dropItemDetails?.map((item) => ({
      dropItemId: item.dropItemId,
      dropItemName: item.itemName,
      characterId: item.characterId ?? '',
      quantity: item.quantity,
      totalPrice: item.totalPrice,
      salePrice: item.salePrice,
      feeRate: item.feeRate,
      partySize: item.partySize,
      memo: item.memo
    }))

  if (!historyDropItems?.length) return []

  const details: DropDetailItem[] = []
  for (const item of historyDropItems) {
    const currentItem = items.find((candidate) => candidate.id === item.dropItemId)
    const character = characters.find((candidate) => candidate.id === item.characterId)
    const qty = Math.max(1, item.quantity)
    const singleTotal = Math.floor(item.totalPrice / qty)

    const storedPartySize = Math.max(1, item.partySize ?? 1)
    let partySize = item.partySize
    // 파티 인원을 남기지 않은 옛 결산만 금액으로 추정한다 (명시적으로 1인이면 그대로)
    if (partySize === undefined || partySize === null) {
      const unitPrice = currentItem?.price
      if (unitPrice && singleTotal > 0 && unitPrice > singleTotal) {
        const inferred = Math.round(unitPrice / singleTotal)
        if (inferred > 1 && Math.abs(Math.floor(unitPrice / inferred) - singleTotal) < 100) {
          partySize = inferred
        }
      }
    }
    partySize = Math.max(1, partySize ?? 1)

    for (let i = 0; i < qty; i++) {
      // 보관함 구분·분배 제외 여부·분배자가 다르면 같은 아이템이라도 다른 묶음이라 id를 나눈다 (일반 드롭 id 형식은 그대로)
      const storageSuffix = 'storage' in item && item.storage ? `__${item.storage}` : ''
      const splitSuffix = 'splitExcluded' in item && item.splitExcluded ? '__noSplit' : ''
      const receivedFrom = receivedFromKey('distributions' in item ? item.distributions : undefined)
      const receivedSuffix = receivedFrom ? `__from:${receivedFrom}` : ''
      details.push({
        id: `history__${weekKey}__${item.dropItemId}__${item.characterId}__${partySize}${storageSuffix}${splitSuffix}${receivedSuffix}__${i}`,
        itemId: item.dropItemId,
        name: resolveDropItemName(item.dropItemName, currentItem?.name),
        characterId: item.characterId,
        characterName: character?.name ?? '알 수 없음',
        ...('worldName' in item && item.worldName && { worldName: item.worldName }),
        qty: 1,
        total: singleTotal,
        salePrice: item.salePrice,
        feeRate: item.feeRate,
        weekKey,
        partySize,
        storedPartySize,
        ...('partyId' in item && item.partyId && { partyId: item.partyId }),
        ...('partyTitle' in item && item.partyTitle && { partyTitle: item.partyTitle }),
        ...('splitExcluded' in item && item.splitExcluded && { splitExcluded: true }),
        ...('distributions' in item &&
          item.distributions?.length && { distributions: item.distributions }),
        memo: item.memo,
        ...('usedMemo' in item && item.usedMemo && { usedMemo: item.usedMemo }),
        ...('recordedAt' in item && item.recordedAt && { recordedAt: item.recordedAt }),
        ...('storage' in item && item.storage && { storage: item.storage }),
        ...('storageLinkedAt' in item &&
          item.storageLinkedAt && { storageLinkedAt: item.storageLinkedAt })
      })
    }
  }

  return details
}

export function buildWeekDropDetails(
  weekKey: string,
  historyRecord: WeeklyIncomeRecord | undefined,
  records: DropRecord[],
  items: DropItem[],
  characters: Character[]
): DropDetailItem[] {
  const historyDetails = buildHistoryWeekDropDetails(weekKey, historyRecord, items, characters)
  const liveDetails = buildLiveWeekDropDetails(weekKey, records, items, characters)

  return [...(liveDetails.length > 0 ? [] : historyDetails), ...liveDetails].sort(
    (left, right) => right.total - left.total
  )
}

export type CharacterDropDetailGroup = {
  characterId: string
  characterName: string
  total: number
  details: DropDetailItem[]
}

/** 드롭 상세를 캐릭터별로 묶는다 (금액 내림차순) */
/** 드롭 목록 정렬: 최신순 · 높은 금액순 · 낮은 금액순 (금액은 목록에 보이는 1인 몫) */
export type DropDetailSort = 'recent' | 'priceDesc' | 'priceAsc'

/** 등록 시각 (ms). 옛 결산처럼 시각이 없으면 그 주차 시작으로 본다 */
function detailTime(detail: DropDetailItem): number {
  const time = Date.parse(detail.recordedAt ?? `${detail.weekKey}T00:00:00+09:00`)
  return Number.isNaN(time) ? 0 : time
}

/** 정렬·합계에 쓸 금액 (기본은 목록 금액) */
type DropAmountOf = (detail: DropDetailItem) => number
const totalOf: DropAmountOf = (detail) => detail.total

function compareDetails(
  left: DropDetailItem,
  right: DropDetailItem,
  sort: DropDetailSort,
  amountOf: DropAmountOf
): number {
  const byTime = detailTime(right) - detailTime(left)
  const byHigher = amountOf(right) - amountOf(left)
  if (sort === 'recent') return byTime || byHigher
  const byPrice = sort === 'priceAsc' ? -byHigher : byHigher
  // 금액이 같으면 최근 것을 위로
  return byPrice || byTime
}

/** 캐릭터로 묶지 않고 한 줄로 정렬한다 (건별 나열) */
export function sortDropDetails(
  details: DropDetailItem[],
  sort: DropDetailSort,
  amountOf: DropAmountOf = totalOf
): DropDetailItem[] {
  return [...details].sort((left, right) => compareDetails(left, right, sort, amountOf))
}

/**
 * 다음 주 이후에 판 보관함 아이템(soldLater)의 판매 수익: 판매한 주의 판매 기록(pastSale)에서 찾는다.
 * 판매할 때 획득 기록에는 판매 시각(storageLinkedAt)이, 판매 기록에는 같은 시각이 기록 시각(recordedAt)으로 남으므로
 * 같은 아이템·캐릭터·시각으로 짝을 맞춘다. 판매 기록은 다른 주에 있을 수 있어 전체 기간 목록(saleCandidates)에서 찾는다.
 * 짝이 없으면(판매 기록을 지웠거나 결산 묶음이 합쳐진 옛 기록) null
 */
export function findLaterSaleAmount(
  acquisition: DropDetailItem,
  saleCandidates: readonly DropDetailItem[]
): number | null {
  if (acquisition.storage !== 'soldLater' || !acquisition.storageLinkedAt) return null
  const soldAt = Date.parse(acquisition.storageLinkedAt)
  if (Number.isNaN(soldAt)) return null
  const sale = saleCandidates.find(
    (candidate) =>
      candidate.storage === 'pastSale' &&
      candidate.itemId === acquisition.itemId &&
      candidate.characterId === acquisition.characterId &&
      candidate.recordedAt !== undefined &&
      Date.parse(candidate.recordedAt) === soldAt
  )
  return sale ? sale.total : null
}

/** 드롭 아이템 화면 통계 카드: 기간의 실수령액과 수익 등록 건수 */
export interface DropPeriodSummary {
  /** 실수령액 합 (목록 금액 = 수수료를 뗀 1인 몫) */
  net: number
  /** 수익이 들어간 기록 수 (보관·판매됨·사용은 빼고) */
  incomeCount: number
  /** 그중 바로 수익 등록한 드롭 */
  newDropCount: number
  /** 그중 보관함에서 판매한 기록 */
  storageSaleCount: number
}

export function summarizeDropPeriod(details: DropDetailItem[]): DropPeriodSummary {
  const summary: DropPeriodSummary = {
    net: 0,
    incomeCount: 0,
    newDropCount: 0,
    storageSaleCount: 0
  }
  for (const detail of details) {
    if (isStorageIncomeExcluded(detail.storage)) continue
    summary.net += detail.total
    summary.incomeCount += detail.qty
    if (detail.storage) summary.storageSaleCount += detail.qty
    else summary.newDropCount += detail.qty
  }
  return summary
}

/**
 * 캐릭터별로 묶고 정렬한다. 최신순이면 캐릭터도 가장 최근 기록 순, 금액순이면 캐릭터는 합계가 큰 순
 */
export function buildCharacterDropDetailGroups(
  details: DropDetailItem[],
  sort: DropDetailSort = 'priceDesc',
  amountOf: DropAmountOf = totalOf
): CharacterDropDetailGroup[] {
  const grouped = new Map<string, DropDetailItem[]>()

  for (const detail of details) {
    const existing = grouped.get(detail.characterId) ?? []
    existing.push(detail)
    grouped.set(detail.characterId, existing)
  }

  return Array.from(grouped.entries())
    .map(([characterId, characterDetails]) => ({
      characterId,
      characterName: characterDetails[0]?.characterName ?? '알 수 없음',
      total: characterDetails.reduce((sum, detail) => sum + amountOf(detail), 0),
      details: sortDropDetails(characterDetails, sort, amountOf)
    }))
    .sort((left, right) =>
      sort === 'recent'
        ? detailTime(right.details[0]) - detailTime(left.details[0]) || right.total - left.total
        : right.total - left.total
    )
}

/** 기간 안의 아이템 종류별 요약 (드롭 아이템 화면의 아이템 요약표) */
export interface DropItemSummary {
  itemId: string
  name: string
  /** 획득 개수 (지난 주 획득의 판매 기록은 새로 얻은 것이 아니라 뺀다) */
  qty: number
  /** 목록 금액(1인 몫) 합계. 보관·판매됨 기록은 0 */
  total: number
  /** 보관함에 넣어 아직 수익이 아닌 개수 (보관 중이거나 사용함) */
  storedQty: number
  /** 가장 늦게 획득한 시각 (등록 시각이 남은 획득 기록 기준) */
  lastAcquiredAt?: string
}

/** 아이템 종류별로 묶는다. 합계가 큰 순, 같으면 개수가 많은 순, 최근 획득 순 */
export function buildItemSummaries(details: DropDetailItem[]): DropItemSummary[] {
  const summaries = new Map<string, DropItemSummary>()
  for (const detail of details) {
    const summary = summaries.get(detail.itemId) ?? {
      itemId: detail.itemId,
      name: detail.name,
      qty: 0,
      total: 0,
      storedQty: 0
    }
    summary.total += detail.total
    if (detail.storage === 'acquired') summary.storedQty += detail.qty
    if (countsAsAcquisition(detail.storage)) {
      summary.qty += detail.qty
      if (
        detail.recordedAt &&
        (!summary.lastAcquiredAt || detailTime(detail) > Date.parse(summary.lastAcquiredAt))
      ) {
        summary.lastAcquiredAt = detail.recordedAt
      }
    }
    if (summary.name === '알 수 없음') summary.name = detail.name
    summaries.set(detail.itemId, summary)
  }
  const lastTime = (summary: DropItemSummary): number =>
    summary.lastAcquiredAt ? Date.parse(summary.lastAcquiredAt) : 0
  return [...summaries.values()].sort(
    (left, right) =>
      right.total - left.total || right.qty - left.qty || lastTime(right) - lastTime(left)
  )
}

/** 드롭 아이템 화면 보관함 띠의 요약 */
export interface DropStorageOverview {
  count: number
  /** 보관 중인 아이템의 지금 시세 합 (판매 수수료·파티 분배 전) */
  marketValue: number
  /** 가장 오래 보관한 아이템이 며칠째인지 (KST 날짜 기준, 오늘 넣었으면 0). 비어 있으면 null */
  oldestDays: number | null
  /** 최근에 넣은 순 */
  entries: Array<{ id: string; itemId: string; name: string }>
}

export function buildStorageOverview(
  storage: DropStorageItem[],
  items: DropItem[],
  now: Date
): DropStorageOverview {
  const itemMap = new Map(items.map((item) => [item.id, item]))
  const todayMs = Date.parse(`${toKstDateStr(now)}T00:00:00+09:00`)
  let oldestDays: number | null = null
  for (const entry of storage) {
    const acquired = new Date(entry.acquiredAt)
    if (Number.isNaN(acquired.getTime())) continue
    const acquiredMs = Date.parse(`${toKstDateStr(acquired)}T00:00:00+09:00`)
    const days = Math.max(0, Math.round((todayMs - acquiredMs) / 86_400_000))
    oldestDays = oldestDays === null ? days : Math.max(oldestDays, days)
  }
  return {
    count: storage.length,
    marketValue: storage.reduce(
      (sum, entry) => sum + (itemMap.get(entry.dropItemId)?.price ?? 0),
      0
    ),
    oldestDays,
    entries: [...storage]
      .sort((left, right) => right.acquiredAt.localeCompare(left.acquiredAt))
      .map((entry) => ({
        id: entry.id,
        itemId: entry.dropItemId,
        name: itemMap.get(entry.dropItemId)?.name ?? entry.dropItemName ?? '알 수 없음'
      }))
  }
}

export type DropPartySummaryItem = DropSummaryItem & {
  /** 이 항목을 만든 드롭의 파티 인원 */
  partySize: number
  /** 수익 0인 보관함 기록(보관·판매됨)이면 그 구분. 금액 대신 storageAmountLabel로 보여 준다 */
  storage?: DropStorageKind
}

/**
 * 아이템 + 파티 인원별 합계
 * - 같은 아이템이라도 파티 인원이 다르면 1인당 수익이 달라지므로 따로 센다
 *   (합쳐 버리면 얼마짜리를 몇 인으로 먹었는지 알 수 없어 계산에 착오가 생긴다)
 */
export function buildDropPartySummaryFromDetails(
  details: DropDetailItem[]
): DropPartySummaryItem[] {
  const itemMap = new Map<string, DropPartySummaryItem>()

  for (const detail of details) {
    const partySize = Math.max(1, detail.partySize ?? 1)
    // 보관·판매됨처럼 수익이 없는 보관함 기록은 같은 아이템의 수익 드롭과 섞지 않고 따로 센다
    const storage = storageAmountLabel(detail.storage) ? detail.storage : undefined
    const key = `${detail.itemId}__${partySize}${storage ? `__${storage}` : ''}`
    const previous = itemMap.get(key) ?? {
      id: key,
      name: detail.name,
      qty: 0,
      total: 0,
      partySize,
      ...(storage && { storage })
    }

    itemMap.set(key, {
      id: key,
      name: previous.name === '알 수 없음' ? detail.name : previous.name,
      qty: previous.qty + detail.qty,
      total: previous.total + detail.total,
      partySize,
      ...(storage && { storage })
    })
  }

  return Array.from(itemMap.values()).sort((left, right) => right.total - left.total)
}
