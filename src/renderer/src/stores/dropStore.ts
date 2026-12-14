import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type {
  DropItem,
  DropPartyDistribution,
  DropRecord,
  DropStorageItem,
  DropStorageKind,
  WeeklyIncomeDropItem,
  WeeklyIncomeRecord
} from '@shared/types'
import { getCurrentWeekKey, getNow } from '../utils/resetTracker'
import { mergeDistributions, receivedFromKey } from '@shared/dropDistributions'
import { isStorageIncomeExcluded, isStorageSale } from '@shared/dropStorage'
import { nexonApi, storeApi } from '../services/bridge'
import { getCharacterWorldName, worldField } from './characterWorlds'
import { assertLoaded } from './storeGuards'
import { createLoadGuard, readWithoutLocalChanges } from './loadGuard'
import { reportPersistError } from '../utils/errorReporting'
import { reportQuestAction } from './progressStore'
import { getDropImage } from '../utils/dropItemImage'
import {
  applySettledState,
  markAllDistributionsSettled,
  syncDistributionsWithSplit,
  toggleDistributionSettled
} from '../utils/partyDrops'
import { revertDropChange, weeklyDropGroupKey, type DropUndoSnapshot } from '../utils/dropUndo'
import { isSameValue } from '../utils/undoMerge'

function normalizeOptionalText(value?: string | null): string | undefined {
  const normalized = value?.trim()
  return normalized ? normalized : undefined
}

export interface DropPartyLinkInput {
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
}

function partyLinkFields(party?: DropPartyLinkInput): DropPartyLinkInput {
  if (!party) return {}
  const partyId = normalizeOptionalText(party.partyId)
  const partyTitle = normalizeOptionalText(party.partyTitle)
  const splitExcluded = Boolean(party.splitExcluded)
  const distributions =
    !splitExcluded && party.distributions?.length ? party.distributions : undefined
  return {
    ...(partyId && { partyId }),
    ...(partyTitle && { partyTitle }),
    ...(splitExcluded && { splitExcluded: true }),
    ...(distributions && { distributions })
  }
}

function findSettledDropGroup(
  dropItems: WeeklyIncomeDropItem[],
  source: SettledDropUnitSource
): WeeklyIncomeDropItem | undefined {
  const base = dropItems.filter(
    (dropItem) =>
      dropItem.dropItemId === source.dropItemId &&
      dropItem.characterId === source.characterId &&
      (dropItem.storage ?? undefined) === source.storage
  )
  const partyMatched = base.filter(
    (dropItem) => (dropItem.partyId ?? undefined) === (source.partyId ?? undefined)
  )
  const candidates = partyMatched.length > 0 || source.partyId !== undefined ? partyMatched : base
  const splitMatched = candidates.filter(
    (dropItem) => Boolean(dropItem.splitExcluded) === Boolean(source.splitExcluded)
  )
  const splitPool =
    splitMatched.length > 0 || source.splitExcluded !== undefined ? splitMatched : candidates
  const receivedMatched = splitPool.filter(
    (dropItem) => receivedFromKey(dropItem.distributions) === (source.receivedFrom ?? '')
  )
  const pool =
    receivedMatched.length > 0 || source.receivedFrom !== undefined ? receivedMatched : splitPool
  return (
    pool.find(
      (dropItem) => Math.max(1, dropItem.partySize ?? 1) === Math.max(1, source.partySize ?? 1)
    ) ?? (pool.length === 1 ? pool[0] : undefined)
  )
}

function isDevOnlyIconUrl(iconUrl?: string): boolean {
  if (!iconUrl) return false
  return (
    iconUrl.startsWith('/src/') ||
    /^https?:\/\/localhost:\d+\//.test(iconUrl) ||
    (iconUrl.startsWith('file:///') && iconUrl.includes('/src/assets/'))
  )
}

type LegacyWeeklyIncomeRecord = WeeklyIncomeRecord & {
  dropItemDetails?: Array<{
    dropItemId: string
    itemName?: string
    quantity: number
    totalPrice: number
    characterId?: string
    characterName?: string
  }>
}

const LEGACY_UNKNOWN_CHARACTER_ID = '__legacy_unknown_character__'
/** 앱을 켠 뒤 지운 캐릭터 ([되돌리기]가 그 캐릭터의 기록을 되살리지 않게) */
const removedCharacterIds = new Set<string>()

/** 아이템 아이콘 조회가 동시에 여러 번 돌지 않도록 하는 플래그 */
let itemIconFetchInFlight = false

function resolveDropItemName(
  dropItemId: string,
  dropItemName: string | undefined,
  itemMap: Map<string, DropItem>
): string {
  return (
    normalizeOptionalText(dropItemName) ??
    normalizeOptionalText(itemMap.get(dropItemId)?.name) ??
    '알 수 없음'
  )
}

function applyDropItemUpdates(item: DropItem, updates: Partial<DropItem>): DropItem {
  const isNewPrice = updates.price !== undefined && updates.price !== item.price
  const autoHistory =
    isNewPrice && item.price > 0
      ? [
          ...(item.priceHistory ?? []),
          { price: item.price, date: item.updatedAt ?? new Date().toISOString() }
        ]
      : item.priceHistory
  const finalHistory = updates.priceHistory !== undefined ? updates.priceHistory : autoHistory

  const newUpdatedAt =
    updates.updatedAt !== undefined
      ? updates.updatedAt
      : isNewPrice
        ? new Date().toISOString()
        : item.updatedAt

  return { ...item, ...updates, updatedAt: newUpdatedAt, priceHistory: finalHistory }
}

/**
 * 결산 기록에 남길 만한 드롭인지. 수익 0인 항목은 지우되, 보관함 획득 기록은 수익이 0이어도 획득으로 남긴다
 */
function hasDropContent(dropItem: WeeklyIncomeDropItem): boolean {
  if (dropItem.quantity <= 0) return false
  return dropItem.totalPrice > 0 || isStorageIncomeExcluded(dropItem.storage)
}

/** 같은 결산 묶음인지 (아이템·캐릭터·파티 인원·보관함 구분·파티 ID·분배 제외 여부·분배자가 모두 같다) */
function isSameWeeklyDropGroup(left: WeeklyIncomeDropItem, right: WeeklyIncomeDropItem): boolean {
  return (
    left.dropItemId === right.dropItemId &&
    left.characterId === right.characterId &&
    (left.partySize ?? 1) === (right.partySize ?? 1) &&
    (left.storage ?? undefined) === (right.storage ?? undefined) &&
    (left.partyId ?? undefined) === (right.partyId ?? undefined) &&
    Boolean(left.splitExcluded) === Boolean(right.splitExcluded) &&
    receivedFromKey(left.distributions) === receivedFromKey(right.distributions)
  )
}

/** 보관함에 넣은 획득 기록은 판매·사용 전이라 수익이 0이다 */
function recordUnitPrice(record: DropRecord, itemMap: Map<string, DropItem>): number {
  if (isStorageIncomeExcluded(record.storage)) return 0
  return Math.floor(
    (record.snapshotPrice ?? itemMap.get(record.dropItemId)?.price ?? 0) /
      Math.max(1, record.partySize ?? 1)
  )
}

function normalizeWeeklyDropItems(
  dropItems: WeeklyIncomeDropItem[],
  itemMap: Map<string, DropItem>
): WeeklyIncomeDropItem[] {
  const normalizedMap = new Map<string, WeeklyIncomeDropItem>()

  for (const dropItem of dropItems) {
    if (!hasDropContent(dropItem)) continue

    const key = weeklyDropGroupKey(dropItem)
    const previous = normalizedMap.get(key)

    if (!previous) {
      normalizedMap.set(key, {
        ...dropItem,
        dropItemName: resolveDropItemName(dropItem.dropItemId, dropItem.dropItemName, itemMap)
      })
      continue
    }

    normalizedMap.set(key, {
      ...previous,
      dropItemName:
        previous.dropItemName ||
        resolveDropItemName(dropItem.dropItemId, dropItem.dropItemName, itemMap),
      quantity: previous.quantity + dropItem.quantity,
      totalPrice: previous.totalPrice + dropItem.totalPrice
    })
  }

  return Array.from(normalizedMap.values())
}

function stripLegacyDropItemDetails(record: WeeklyIncomeRecord): WeeklyIncomeRecord {
  const legacyRecord = record as LegacyWeeklyIncomeRecord
  if (!('dropItemDetails' in legacyRecord)) {
    return record
  }

  const canonicalRecord = { ...legacyRecord }
  delete canonicalRecord.dropItemDetails
  return canonicalRecord
}

function sumWeeklyDropIncome(dropItems: WeeklyIncomeDropItem[]): number {
  return dropItems.reduce((sum, dropItem) => sum + dropItem.totalPrice, 0)
}

function rebuildWeeklyRecordDropItems(
  weeklyRecord: WeeklyIncomeRecord,
  itemMap: Map<string, DropItem>,
  predicate: (dropItem: WeeklyIncomeDropItem) => boolean
): WeeklyIncomeRecord {
  const nextDropItems = normalizeWeeklyDropItems(
    getWeeklyDropItems(weeklyRecord, itemMap).filter(predicate),
    itemMap
  )
  return {
    ...stripLegacyDropItemDetails(weeklyRecord),
    dropItems: nextDropItems,
    dropIncome: sumWeeklyDropIncome(nextDropItems)
  }
}

function getWeeklyDropItems(
  weeklyRecord: WeeklyIncomeRecord,
  itemMap: Map<string, DropItem>
): WeeklyIncomeDropItem[] {
  const legacyWeeklyRecord = weeklyRecord as LegacyWeeklyIncomeRecord
  const normalizedDropItems = (weeklyRecord.dropItems ?? []).map((dropItem) => ({
    ...dropItem,
    dropItemName: resolveDropItemName(dropItem.dropItemId, dropItem.dropItemName, itemMap)
  }))

  // 신규 스키마(dropItems)가 있으면 레거시(dropItemDetails)는 무시한다.
  // 두 필드가 동시에 존재할 때 값이 어긋나는 문제를 방지한다.
  if (weeklyRecord.dropItems !== undefined) {
    return normalizeWeeklyDropItems(normalizedDropItems, itemMap)
  }

  const normalizedLegacyDropItems =
    legacyWeeklyRecord.dropItemDetails?.map((dropItem) => ({
      dropItemId: dropItem.dropItemId,
      dropItemName: resolveDropItemName(dropItem.dropItemId, dropItem.itemName, itemMap),
      characterId: dropItem.characterId ?? LEGACY_UNKNOWN_CHARACTER_ID,
      quantity: dropItem.quantity,
      totalPrice: dropItem.totalPrice
    })) ?? []

  if (!normalizedLegacyDropItems.length) {
    return normalizeWeeklyDropItems(normalizedDropItems, itemMap)
  }

  const mergedDropItems = [...normalizedLegacyDropItems]
  for (const dropItem of normalizedDropItems) {
    const existsInLegacy = normalizedLegacyDropItems.some(
      (legacyDropItem) =>
        legacyDropItem.dropItemId === dropItem.dropItemId &&
        legacyDropItem.characterId === dropItem.characterId
    )

    if (!existsInLegacy) {
      mergedDropItems.push(dropItem)
    }
  }

  return normalizeWeeklyDropItems(mergedDropItems, itemMap)
}

function mergeWeeklyDropItem(
  dropItems: WeeklyIncomeDropItem[],
  nextItem: WeeklyIncomeDropItem
): WeeklyIncomeDropItem[] {
  const existingIndex = dropItems.findIndex((dropItem) => isSameWeeklyDropGroup(dropItem, nextItem))

  if (existingIndex === -1) {
    return [...dropItems, nextItem]
  }

  const updated = [...dropItems]
  const previous = updated[existingIndex]
  // 결산 기록의 recordedAt은 주차 안에서 가장 늦게 기록된 드롭 시각이다 (weeklyReset과 같은 기준)
  const recordedAt =
    previous.recordedAt &&
    (!nextItem.recordedAt || Date.parse(previous.recordedAt) >= Date.parse(nextItem.recordedAt))
      ? previous.recordedAt
      : nextItem.recordedAt
  updated[existingIndex] = {
    ...previous,
    dropItemName: previous.dropItemName || nextItem.dropItemName,
    quantity: previous.quantity + nextItem.quantity,
    totalPrice: previous.totalPrice + nextItem.totalPrice,
    salePrice: nextItem.salePrice ?? previous.salePrice,
    feeRate: nextItem.feeRate ?? previous.feeRate,
    partySize: nextItem.partySize ?? previous.partySize,
    ...partyLinkFields({
      partyId: nextItem.partyId ?? previous.partyId,
      partyTitle: nextItem.partyTitle ?? previous.partyTitle,
      splitExcluded: nextItem.splitExcluded || previous.splitExcluded,
      distributions: mergeDistributions(previous.distributions, nextItem.distributions)
    }),
    memo: nextItem.memo ?? previous.memo,
    ...((nextItem.usedMemo ?? previous.usedMemo) && {
      usedMemo: nextItem.usedMemo ?? previous.usedMemo
    }),
    // 기록 당시 월드는 묶음의 첫 값을 쓴다 (weeklyReset과 같은 기준)
    ...worldField(previous.worldName ?? nextItem.worldName),
    ...(recordedAt && { recordedAt }),
    ...((nextItem.storageLinkedAt ?? previous.storageLinkedAt) && {
      storageLinkedAt: nextItem.storageLinkedAt ?? previous.storageLinkedAt
    })
  }
  return updated
}

function replaceWeeklyDropItem(
  dropItems: WeeklyIncomeDropItem[],
  nextItem: WeeklyIncomeDropItem
): WeeklyIncomeDropItem[] {
  const filtered = dropItems.filter((dropItem) => !isSameWeeklyDropGroup(dropItem, nextItem))

  if (!hasDropContent(nextItem)) {
    return filtered
  }

  return [...filtered, nextItem]
}

/** 드롭 기록·결산(·아이템 목록·보관함)을 한 트랜잭션으로 저장한다 */
async function persistDropState(
  records: DropRecord[],
  history: WeeklyIncomeRecord[],
  items?: DropItem[],
  storage?: DropStorageItem[]
): Promise<void> {
  await storeApi.setDropState(records, history, items, storage)
}

/**
 * 이번 작업에서 지운 결산 전 드롭 기록에 맞춰 보관함을 고친다: 보관함 획득 기록을 지우면(잘못 등록)
 * 이어진 보관함 아이템도 지운다. 판매 기록은 그 자체가 드롭 기록이라 지우면 드롭이 없어진 것이다
 * (판매만 취소하려면 cancelStorageSale). 결산으로 기록이 빠진 경우는 지운 것이 아니므로,
 * 이전·이후 기록 목록을 비교해 이번에 지운 것만 본다
 */
function syncStorageWithRemovedRecords(
  storage: DropStorageItem[],
  previousRecords: DropRecord[],
  nextRecords: DropRecord[]
): DropStorageItem[] {
  const nextIds = new Set(nextRecords.map((record) => record.id))
  const removed = previousRecords.filter((record) => !nextIds.has(record.id))
  if (removed.length === 0) return storage

  const removedAcquisitionIds = new Set(
    removed.filter((record) => record.storage === 'acquired').map((record) => record.id)
  )
  const next = storage.filter(
    (entry) => !entry.acquisitionRecordId || !removedAcquisitionIds.has(entry.acquisitionRecordId)
  )
  return next.length === storage.length ? storage : next
}

/** 보관함 아이템의 분배 정산 (기준 금액·수수료율·파티원 목록) */
type StorageSettlementFields = Pick<DropStorageItem, 'salePrice' | 'feeRate' | 'distributions'>

/** 정산 목록이 있을 때만 기준 금액·수수료율과 함께 남긴다 (금액은 수익에 넣지 않는다) */
function storageSettlementFields(source?: StorageSettlementFields): StorageSettlementFields {
  if (!source?.distributions?.length) return {}
  return {
    ...(source.salePrice !== undefined &&
      source.salePrice > 0 && {
        salePrice: Math.floor(source.salePrice),
        feeRate: source.feeRate ?? 0.05
      }),
    distributions: source.distributions
  }
}

function withoutSettlement(entry: DropStorageItem): DropStorageItem {
  const next = { ...entry }
  delete next.salePrice
  delete next.feeRate
  delete next.distributions
  return next
}

/** 판매를 취소해 되돌릴 보관함 아이템: 정산은 보관할 때 목록에 판매 뒤 바꾼 체크를 반영한다 */
function restoreStorageItem(entry: DropStorageItem, sale: DropRecord): DropStorageItem {
  if (!entry.distributions) return entry
  if (entry.splitExcluded || (entry.partySize ?? 1) <= 1) return withoutSettlement(entry)
  return entry.partyId === sale.partyId
    ? { ...entry, distributions: applySettledState(entry.distributions, sale.distributions) }
    : entry
}

interface SettledStorageMoveOverride {
  partySize?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  salePrice?: number
  feeRate?: number
  distributions?: DropPartyDistribution[]
  usedMemo?: string
}

/**
 * 이미 결산한 주의 보관함 획득 하나의 구분을 바꾼다 (acquired ↔ soldLater, acquired → used).
 * 결산 기록은 아이템·캐릭터·파티 인원·구분·파티별로 묶여 있어, from 묶음에서 하나를 빼 to 묶음에 더한다.
 * to가 null이면 빼기만 한다 (잘못 넣은 보관함 등록 취소). 수익은 모두 0이라 결산 수익은 변하지 않는다.
 * from 묶음이 없으면 그대로 둔다
 */
function moveSettledStorageGroup(
  history: WeeklyIncomeRecord[],
  entry: DropStorageItem,
  items: DropItem[],
  from: DropStorageKind,
  to: DropStorageKind | null,
  linkedAt?: string,
  override?: SettledStorageMoveOverride,
  /** 판매 취소: 판매 기록의 판매 시각 (`판매됨` 묶음의 storageLinkedAt) */
  soldAt?: string
): WeeklyIncomeRecord[] {
  const historyIndex = history.findIndex((weeklyRecord) => weeklyRecord.weekKey === entry.weekKey)
  if (historyIndex === -1) return history
  const itemMap = new Map(items.map((item) => [item.id, item]))
  const weeklyRecord = history[historyIndex]
  const dropItems = getWeeklyDropItems(weeklyRecord, itemMap)
  const partySize = Math.max(1, entry.partySize ?? 1)
  const isGroup = (dropItem: WeeklyIncomeDropItem, kind: DropStorageKind): boolean =>
    dropItem.storage === kind &&
    dropItem.dropItemId === entry.dropItemId &&
    dropItem.characterId === entry.characterId &&
    Math.max(1, dropItem.partySize ?? 1) === partySize &&
    (dropItem.partyId ?? undefined) === (entry.partyId ?? undefined) &&
    Boolean(dropItem.splitExcluded) === Boolean(entry.splitExcluded)
  const source =
    dropItems.find((dropItem) => isGroup(dropItem, from)) ??
    // 판매 기록에서 파티·분배 제외를 바꿨으면 묶음은 보관할 때 값으로 남아 있다 (판매한 시각으로 찾는다)
    (soldAt
      ? dropItems.find(
          (dropItem) =>
            dropItem.storage === from &&
            dropItem.dropItemId === entry.dropItemId &&
            dropItem.characterId === entry.characterId &&
            dropItem.storageLinkedAt === soldAt
        )
      : undefined)
  if (!source) return history

  const decremented = dropItems.map((dropItem) =>
    dropItem === source ? { ...dropItem, quantity: dropItem.quantity - 1 } : dropItem
  )

  let moved: WeeklyIncomeDropItem[]
  if (to === null) {
    moved = decremented
  } else {
    const movedUnit: WeeklyIncomeDropItem = {
      ...source,
      quantity: 1,
      totalPrice: 0,
      storage: to
    }
    if (to === 'acquired') {
      delete movedUnit.usedMemo
      delete movedUnit.salePrice
      delete movedUnit.feeRate
      delete movedUnit.distributions
      delete movedUnit.storageLinkedAt
    } else if (linkedAt) {
      movedUnit.storageLinkedAt = linkedAt
    } else {
      delete movedUnit.storageLinkedAt
    }

    if (override) {
      if (override.partySize !== undefined) {
        movedUnit.partySize = Math.max(1, Math.floor(override.partySize))
      }
      if ('partyId' in override) {
        const nextPartyId = normalizeOptionalText(override.partyId)
        const nextPartyTitle = normalizeOptionalText(override.partyTitle)
        if (nextPartyId) {
          movedUnit.partyId = nextPartyId
          if (nextPartyTitle) movedUnit.partyTitle = nextPartyTitle
          else delete movedUnit.partyTitle
        } else {
          delete movedUnit.partyId
          delete movedUnit.partyTitle
        }
      }
      if ('splitExcluded' in override) {
        if (override.splitExcluded) movedUnit.splitExcluded = true
        else delete movedUnit.splitExcluded
      }
      if ('salePrice' in override) {
        if (override.salePrice !== undefined && override.salePrice > 0) {
          movedUnit.salePrice = override.salePrice
          movedUnit.feeRate = override.feeRate ?? 0.05
        } else {
          delete movedUnit.salePrice
          delete movedUnit.feeRate
        }
      }
      if ('distributions' in override) {
        if (override.distributions?.length) movedUnit.distributions = override.distributions
        else delete movedUnit.distributions
      }
      if ('usedMemo' in override) {
        const nextUsedMemo = normalizeOptionalText(override.usedMemo)
        if (nextUsedMemo) movedUnit.usedMemo = nextUsedMemo
        else delete movedUnit.usedMemo
      }
    }

    moved = mergeWeeklyDropItem(decremented, movedUnit)
  }

  const nextDropItems = normalizeWeeklyDropItems(moved, itemMap)
  const next = [...history]
  next[historyIndex] = {
    ...weeklyRecord,
    dropItems: nextDropItems,
    dropIncome: sumWeeklyDropIncome(nextDropItems)
  }
  return next
}

/** 판매·판매됨 기록을 수익 없는 보관함 획득 기록으로 되돌린다 (파티원·메모는 보관할 때 값으로) */
function revertToAcquisition(record: DropRecord, entry: DropStorageItem): DropRecord {
  const revertedPartySize = Math.max(1, entry.partySize ?? 1)
  const party = partyLinkFields({
    partyId: entry.partyId,
    partyTitle: entry.partyTitle,
    splitExcluded: revertedPartySize > 1 ? entry.splitExcluded : undefined
  })
  const reverted: DropRecord = {
    ...record,
    snapshotPrice: 0,
    partySize: revertedPartySize,
    memo: entry.memo,
    storage: 'acquired',
    ...party
  }
  if (!party.partyId) delete reverted.partyId
  if (!party.partyTitle) delete reverted.partyTitle
  if (!party.splitExcluded) delete reverted.splitExcluded
  delete reverted.salePrice
  delete reverted.feeRate
  delete reverted.storageItem
  delete reverted.storageLinkedAt
  delete reverted.distributions
  return reverted
}

/**
 * 보관함 획득의 메모를 바꾸면 보관함 아이템(보관함 창·판매 창 기본 메모)과, 판매한 기록이 판매 취소 때
 * 되돌릴 아이템(storageItem)의 메모도 같게 맞춘다. 바뀐 것이 없으면 null
 */
function syncStorageMemo(
  storage: DropStorageItem[],
  records: DropRecord[],
  isTarget: (entry: DropStorageItem) => boolean,
  memo: string | undefined
): { storage: DropStorageItem[]; records: DropRecord[] } | null {
  let changed = false
  const nextStorage = storage.map((entry) => {
    if (!isTarget(entry)) return entry
    changed = true
    return { ...entry, memo }
  })
  const nextRecords = records.map((record) => {
    if (!record.storageItem || !isTarget(record.storageItem)) return record
    changed = true
    return { ...record, storageItem: { ...record.storageItem, memo } }
  })
  return changed ? { storage: nextStorage, records: nextRecords } : null
}

type DropStoreSet = (partial: Partial<DropState>) => void
type DropStoreGet = () => DropState

type DropPersistedKey = 'items' | 'records' | 'history' | 'storage'
type DropPersistedPatch = Partial<Pick<DropState, DropPersistedKey>>

/**
 * 스토어에 먼저 반영하고 저장한다. 저장하지 못하면 스토어도 저장 전 값으로 되돌려 화면과 저장본이 어긋나지 않게 한다.
 * 그 사이 다른 작업이 같은 칸을 바꿨으면(그 작업의 저장에 이 변경이 함께 실렸을 수 있다) 되돌리지 않는다
 */
async function commitDropState(
  set: DropStoreSet,
  get: DropStoreGet,
  patch: DropPersistedPatch,
  persist: () => Promise<void>
): Promise<void> {
  const keys = Object.keys(patch) as DropPersistedKey[]
  const before = get()
  const previous = Object.fromEntries(keys.map((key) => [key, before[key]])) as DropPersistedPatch
  set(patch)
  try {
    await persist()
  } catch (error) {
    const now = get()
    if (keys.every((key) => now[key] === patch[key])) set(previous)
    throw error
  }
}

/** 결산 전 드롭 기록을 바꾸고, 지운 기록과 이어진 보관함 아이템도 함께 지워 저장한다 */
async function setRecordsAndStorage(
  set: DropStoreSet,
  get: DropStoreGet,
  records: DropRecord[]
): Promise<void> {
  const previousStorage = get().storage
  const storage = syncStorageWithRemovedRecords(previousStorage, get().records, records)
  await commitDropState(set, get, { records, storage }, async () => {
    if (storage === previousStorage) {
      await storeApi.setDropRecords(records)
    } else {
      await persistDropState(records, get().history, undefined, storage)
    }
  })
}

/**
 * 같은 묶음의 기록을 하나로 다시 만들면(수정) 기록 id가 바뀐다. 그 묶음에 이어져 있던 보관함 아이템은 새 기록으로 옮기고,
 * 묶음을 지웠으면 함께 지운다
 */
function relinkStorage(
  storage: DropStorageItem[],
  previousRecords: DropRecord[],
  nextRecords: DropRecord[],
  isTargetRecord: (record: DropRecord) => boolean
): DropStorageItem[] {
  const replacedIds = new Set(previousRecords.filter(isTargetRecord).map((record) => record.id))
  if (replacedIds.size === 0) return storage
  const replacement = nextRecords.find(
    (record) => isTargetRecord(record) && !replacedIds.has(record.id)
  )
  let changed = false
  const next = storage.flatMap((entry) => {
    if (!entry.acquisitionRecordId || !replacedIds.has(entry.acquisitionRecordId)) return [entry]
    changed = true
    return replacement ? [{ ...entry, acquisitionRecordId: replacement.id }] : []
  })
  return changed ? next : storage
}

export interface DropStorageSaleInput {
  /** 경매장 판매 금액 (수수료 차감 전). 없으면 직접 거래 등 수수료 없이 받은 금액 */
  salePrice?: number
  feeRate?: number
  /**
   * 파티 분배 기준 금액 — 파티 인원으로 나누면 한 사람 몫이 된다. 혼자면 수수료를 뗀 실수령액,
   * 파티면 교환 수수료까지 나눠 부담한 몫 × 인원 (utils/partySplit의 equalPartyShare().recordBase)
   */
  netProceeds: number
  partySize: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  memo?: string
}

export interface DropStorageUseInput {
  /** 파티 내 구매 정산 기준 금액 (수수료 차감 전). 없으면 0/생략 */
  salePrice?: number
  /** 경매장 수수료 기준 (0 | 0.03 | 0.05) */
  feeRate?: number
  partySize?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  usedMemo?: string
}

/** 사용 내역 한 줄 (드롭 상세에서 넘긴다). 되돌리면 같은 아이템·캐릭터·파티 인원으로 보관함에 다시 들어간다 */
export interface DropUsedRestoreTarget {
  /** 사용 기록 id (아직 결산하지 않은 주) */
  id: string
  weekKey: string
  itemId: string
  characterId: string
  /** 사용 기록의 당시 월드 (되돌린 보관함 아이템에 그대로 남긴다) */
  worldName?: string
  partySize?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  memo?: string
  /** 사용 기록 등록 시각 */
  recordedAt?: string
}

/** 결산 묶음을 찾는 값 (저장된 묶음의 캐릭터·아이템·파티 인원·보관함 구분) */
export interface SettledDropUnitSource {
  characterId: string
  dropItemId: string
  partySize: number | undefined
  storage: DropStorageKind | undefined
  partyId?: string
  splitExcluded?: boolean
  /** 분배받은 묶음의 분배자 (`receivedFromKey`, 내가 나눠 준 묶음이면 빈 문자열) */
  receivedFrom?: string
}

/** 옮겨 갈 1개 */
export interface SettledDropUnitTarget {
  characterId: string
  dropItemId: string
  partySize: number
  /** 이 1개의 수익 (파티 인원으로 나눈 몫). 없으면 뺀 1개의 몫을 그대로 쓴다 */
  totalPrice?: number
  salePrice?: number
  feeRate?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  memo?: string
}

interface DropState {
  items: DropItem[]
  records: DropRecord[]
  history: WeeklyIncomeRecord[]
  /** 드롭 보관함 (판매·사용 전 아이템) */
  storage: DropStorageItem[]
  loaded: boolean
  resetScoreboard: WeeklyIncomeRecord | null
  load: () => Promise<void>
  addItem: (name: string, price: number, description?: string, iconUrl?: string) => Promise<void>
  // ✅ 1. updateItem 타입에 updatedAt 허용 추가
  updateItem: (
    id: string,
    updates: Partial<
      Pick<DropItem, 'name' | 'price' | 'description' | 'priceHistory' | 'updatedAt' | 'iconUrl'>
    >
  ) => Promise<void>
  removeItem: (id: string) => Promise<void>
  fetchItemIcons: () => Promise<void>
  addRecord: (
    characterId: string,
    dropItemId: string,
    quantity: number,
    snapshotPrice?: number,
    weekKey?: string,
    partySize?: number,
    memo?: string,
    /** 드롭한 시각 (ISO). 없으면 지금 시각으로 기록한다 */
    recordedAt?: string,
    salePrice?: number,
    feeRate?: number,
    party?: DropPartyLinkInput
  ) => Promise<void>
  updateWeekEntry: (
    weekKey: string,
    characterId: string,
    dropItemId: string,
    quantity: number,
    snapshotPrice?: number,
    partySize?: number,
    memo?: string,
    salePrice?: number,
    feeRate?: number,
    storage?: DropStorageKind
  ) => Promise<void>
  removeWeekEntry: (
    weekKey: string,
    characterId: string,
    dropItemId: string,
    partySize?: number,
    storage?: DropStorageKind
  ) => Promise<void>
  /** 보관함에 넣는다: 드롭 기록에는 획득으로 남기고 수익에는 넣지 않는다 */
  addToStorage: (
    characterId: string,
    dropItemId: string,
    weekKey?: string,
    partySize?: number,
    memo?: string,
    /** 드롭한 시각 (ISO). 없으면 지금 시각 */
    recordedAt?: string,
    /** 파티·분배 정산 (salePrice·feeRate는 분배 기준 금액 — 수익에는 넣지 않는다) */
    party?: DropPartyLinkInput & StorageSettlementFields
  ) => Promise<void>
  /**
   * 보관함 아이템을 판매한다: 보관함 등록 기록이 판매 기록이 되어 판매한 주(이번 주)의 드롭 수익에 들어가고
   * 보관함에서 빠진다
   */
  sellFromStorage: (storageId: string, sale: DropStorageSaleInput) => Promise<void>
  /** 결산 전 판매 기록을 그 자리에서 고친다 (기록을 다시 만들지 않아 보관함 연결이 남는다) */
  updateStorageSale: (
    recordId: string,
    sale: DropStorageSaleInput & { characterId: string }
  ) => Promise<void>
  /** 결산 전 판매를 취소한다: 판매 기록을 보관함 등록 기록으로 되돌리고 아이템을 보관함에 넣는다 */
  cancelStorageSale: (recordId: string) => Promise<void>
  /** 보관함 아이템을 사용한다: 보관함에서 지우고 획득 기록을 `사용`으로 바꾼다 (수익 0, 다인 파티 정산 정보 포함) */
  consumeFromStorage: (storageId: string, input?: DropStorageUseInput) => Promise<void>
  /** 사용 내역에서 되돌린다: 사용 기록을 다시 보관함 획득으로 바꾸고 보관함 아이템을 되살린다 */
  restoreFromUsed: (target: DropUsedRestoreTarget) => Promise<void>
  /** 잘못 넣은 보관함 등록을 취소한다: 보관함과 그 획득 기록(결산한 주면 결산 묶음의 하나)을 함께 지운다 */
  removeFromStorage: (storageId: string) => Promise<void>
  /** 보관함 아이템의 메모를 바꾼다 (이어진 결산 전 획득 기록의 메모도 같이) */
  updateStorageMemo: (storageId: string, memo: string) => Promise<void>
  /** 결산 전 기록의 메모만 바꾼다 (기록을 다시 만들지 않아 보관함 구분·연결이 그대로 남는다) */
  updateRecordMemo: (id: string, memo: string) => Promise<void>
  /** 사용 내역(결산 전)의 별도 사용 기록 메모만 바꾼다 */
  updateUsedRecordMemo: (id: string, usedMemo: string) => Promise<void>
  /** 사용 내역(결산한 주)의 별도 사용 기록 메모만 바꾼다 */
  updateSettledUsedMemo: (
    weekKey: string,
    characterId: string,
    dropItemId: string,
    partySize: number | undefined,
    usedMemo: string
  ) => Promise<void>
  /**
   * 결산한 주의 드롭 묶음 메모만 바꾼다 (개수·금액은 그대로).
   * 목록의 한 줄은 묶음의 1개라, updateWeekEntry로 고치면 묶음 개수가 1개로 줄어든다
   */
  updateSettledEntryMemo: (
    weekKey: string,
    characterId: string,
    dropItemId: string,
    partySize: number | undefined,
    storage: DropStorageKind | undefined,
    memo: string,
    /** 같은 아이템이 파티·분배 방식별로 나뉜 묶음 중 어느 것인지 */
    group?: Pick<SettledDropUnitSource, 'partyId' | 'splitExcluded' | 'receivedFrom'>
  ) => Promise<void>
  /**
   * 결산한 주의 묶음에서 1개를 뺀다. to가 있으면 그 1개를 to(캐릭터·아이템·파티 인원·금액이 바뀐 묶음)에 합친다.
   * 목록의 한 줄은 묶음의 1개라 수정·삭제·캐릭터 배정은 이 연산으로 1개만 바꾼다.
   * source.partySize는 저장된 묶음의 값이다 (목록이 금액으로 추정한 인원이 아니다). 묶음을 못 찾으면 false
   */
  moveSettledDropUnit: (
    weekKey: string,
    source: SettledDropUnitSource,
    to: SettledDropUnitTarget | null
  ) => Promise<boolean>
  removeCharacterEntries: (characterId: string) => Promise<void>
  removeRecord: (id: string) => Promise<void>
  captureUndoSnapshot: () => DropUndoSnapshot
  /** before → after로 바뀐 것만 되돌린다 (그 뒤 다른 변경은 남긴다). 같은 것이 또 바뀌었으면 false */
  restoreUndoSnapshot: (before: DropUndoSnapshot, after: DropUndoSnapshot) => Promise<boolean>
  clearWeekRecords: (weekKey: string) => Promise<void>
  toggleRecordDistribution: (recordId: string, memberName: string) => Promise<void>
  /** 보관 중인 아이템의 분배 정산 체크 */
  toggleStorageDistribution: (storageId: string, memberName: string) => Promise<void>
  setAllStorageDistributions: (storageId: string, settled: boolean) => Promise<void>
  setAllRecordDistributions: (recordId: string, settled: boolean) => Promise<void>
  toggleSettledDropDistribution: (
    weekKey: string,
    source: SettledDropUnitSource,
    memberName: string
  ) => Promise<void>
  setAllSettledDropDistributions: (
    weekKey: string,
    source: SettledDropUnitSource,
    settled: boolean
  ) => Promise<void>
  setResetScoreboard: (record: WeeklyIncomeRecord | null) => void
  dismissScoreboard: () => void
}

export const useDropStore = create<DropState>((set, get) => ({
  items: [],
  records: [],
  history: [],
  storage: [],
  loaded: false,
  resetScoreboard: null,

  load: async () => {
    // 읽는 동안 이 창에서 기록을 추가·수정했으면 다시 읽는다 (늦게 도착한 옛 목록으로 덮으면 새 기록이
    // 화면에서 사라지고, 다음 저장 때 디스크에서도 지워진다)
    const loadedData = await readWithoutLocalChanges(
      dropLoadGuard,
      () => get().loaded,
      () =>
        Promise.all([
          storeApi.getDropItems(),
          storeApi.getDropRecords(),
          storeApi.getIncomeHistory(),
          storeApi.getCharacters(),
          storeApi.getPendingWeeklyResetRecord(),
          storeApi.getDropStorage()
        ])
    )
    if (!loadedData) return
    const [items, records, history, characters, pendingWeeklyResetRecord, storedItems] = loadedData
    const storage = Array.isArray(storedItems) ? storedItems : []

    let itemsChanged = false
    const migratedItems = items.map((item) => {
      if (!isDevOnlyIconUrl(item.iconUrl)) return item
      itemsChanged = true
      return { ...item, iconUrl: undefined }
    })

    const validItemIds = new Set(migratedItems.map((item) => item.id))
    const validCharacterIds = new Set(characters.map((character) => character.id))
    // 백업 등으로 돌아온 캐릭터는 다시 되돌릴 수 있다
    validCharacterIds.forEach((id) => removedCharacterIds.delete(id))
    const normalizedCharacterIdByName = new Map(
      characters
        .map((character) => [normalizeOptionalText(character.name), character.id] as const)
        .filter((entry): entry is [string, string] => Boolean(entry[0]))
    )

    const resolveHistoryCharacterId = (
      rawCharacterId?: string,
      rawCharacterName?: string
    ): string => {
      if (rawCharacterId && validCharacterIds.has(rawCharacterId)) {
        return rawCharacterId
      }

      const normalizedCharacterName = normalizeOptionalText(rawCharacterName)
      if (normalizedCharacterName) {
        const mappedCharacterId = normalizedCharacterIdByName.get(normalizedCharacterName)
        if (mappedCharacterId) {
          return mappedCharacterId
        }
      }

      return LEGACY_UNKNOWN_CHARACTER_ID
    }

    // snapshotPrice 마이그레이션:
    // 기존에 저장된 record 중 snapshotPrice가 없는 항목에
    // 현재 item.price를 고정값으로 채워 저장
    // (이후 시세 변경 시 과거 수익이 바뀌지 않도록)
    const itemMap = new Map(migratedItems.map((item) => [item.id, item]))
    let recordsChanged = false
    const migratedRecords = records.map((record) => {
      const item = itemMap.get(record.dropItemId)
      const snapshotPrice =
        record.snapshotPrice !== undefined ? record.snapshotPrice : (item?.price ?? 0)
      const dropItemName = normalizeOptionalText(record.dropItemName) ?? item?.name

      if (snapshotPrice === record.snapshotPrice && dropItemName === record.dropItemName) {
        return record
      }

      recordsChanged = true
      return { ...record, snapshotPrice, dropItemName }
    })

    let historyChanged = false
    let migratedHistory = history.map((weeklyRecord) => {
      const legacyWeeklyRecord = weeklyRecord as LegacyWeeklyIncomeRecord
      const normalizedHistoryDropItems = (weeklyRecord.dropItems ?? []).map((dropItem) => ({
        ...dropItem,
        characterId: resolveHistoryCharacterId(dropItem.characterId)
      }))
      const normalizedLegacyDropItems =
        legacyWeeklyRecord.dropItemDetails?.map((dropItem) => ({
          dropItemId: dropItem.dropItemId,
          dropItemName: dropItem.itemName ?? itemMap.get(dropItem.dropItemId)?.name ?? '알 수 없음',
          characterId: resolveHistoryCharacterId(dropItem.characterId, dropItem.characterName),
          quantity: dropItem.quantity,
          totalPrice: dropItem.totalPrice
        })) ?? []
      const hasInvalidCurrentDropItems = (weeklyRecord.dropItems ?? []).some(
        (dropItem) => !validCharacterIds.has(dropItem.characterId)
      )
      const sourceDropItems =
        weeklyRecord.dropItems === undefined || hasInvalidCurrentDropItems
          ? normalizedLegacyDropItems.length > 0
            ? normalizedLegacyDropItems
            : normalizedHistoryDropItems
          : normalizedHistoryDropItems

      if (!sourceDropItems?.length) return weeklyRecord

      let weeklyRecordChanged = false
      const dropItems = sourceDropItems.map((dropItem) => {
        const dropItemName =
          normalizeOptionalText(dropItem.dropItemName) ??
          itemMap.get(dropItem.dropItemId)?.name ??
          '알 수 없음'

        if (dropItemName === dropItem.dropItemName) {
          return dropItem
        }

        weeklyRecordChanged = true
        return { ...dropItem, dropItemName }
      })

      if (!weeklyRecordChanged && weeklyRecord.dropItems?.length) return weeklyRecord

      historyChanged = true
      return { ...weeklyRecord, dropItems }
    })

    migratedHistory = migratedHistory.map((weeklyRecord) => {
      const dropItems = getWeeklyDropItems(weeklyRecord, itemMap)
      if (!dropItems.length) return weeklyRecord

      const dropIncome = sumWeeklyDropIncome(dropItems)
      const isSameDropItems =
        weeklyRecord.dropItems?.length === dropItems.length &&
        weeklyRecord.dropItems.every((dropItem, index) => {
          const normalized = dropItems[index]
          return (
            dropItem.dropItemId === normalized.dropItemId &&
            dropItem.characterId === normalized.characterId &&
            dropItem.quantity === normalized.quantity &&
            dropItem.totalPrice === normalized.totalPrice &&
            dropItem.dropItemName === normalized.dropItemName
          )
        })

      if (isSameDropItems && weeklyRecord.dropIncome === dropIncome) {
        return weeklyRecord
      }

      historyChanged = true
      return { ...stripLegacyDropItemDetails(weeklyRecord), dropItems, dropIncome }
    })

    migratedHistory = migratedHistory.map((weeklyRecord) => {
      const canonicalRecord = stripLegacyDropItemDetails(weeklyRecord)
      if (canonicalRecord !== weeklyRecord) {
        historyChanged = true
      }
      return canonicalRecord
    })

    const currentWeekKey = getCurrentWeekKey()
    const dedupedRecords: DropRecord[] = []
    const legacyWeeksNeedingHydration = new Set(
      migratedHistory
        .filter((weeklyRecord) => getWeeklyDropItems(weeklyRecord, itemMap).length === 0)
        .map((weeklyRecord) => weeklyRecord.weekKey)
    )
    const filteredRecords = migratedRecords.filter((record) => {
      const isValidItem = validItemIds.has(record.dropItemId)
      const isValidCharacter = validCharacterIds.has(record.characterId)
      if (!isValidItem || !isValidCharacter) {
        recordsChanged = true
        return false
      }
      return true
    })

    migratedHistory = migratedHistory.map((weeklyRecord) => {
      const nextWeeklyRecord = rebuildWeeklyRecordDropItems(
        weeklyRecord,
        itemMap,
        (dropItem) =>
          validItemIds.has(dropItem.dropItemId) &&
          (validCharacterIds.has(dropItem.characterId) ||
            dropItem.characterId === LEGACY_UNKNOWN_CHARACTER_ID)
      )

      if (
        nextWeeklyRecord.dropIncome !== weeklyRecord.dropIncome ||
        (weeklyRecord.dropItems?.length ?? 0) !== (nextWeeklyRecord.dropItems?.length ?? 0)
      ) {
        historyChanged = true
      }

      return nextWeeklyRecord
    })

    for (const record of filteredRecords) {
      if (record.weekKey === currentWeekKey) {
        dedupedRecords.push(record)
        continue
      }

      const historyIndex = migratedHistory.findIndex(
        (weeklyRecord) => weeklyRecord.weekKey === record.weekKey
      )
      if (historyIndex === -1) {
        dedupedRecords.push(record)
        continue
      }

      recordsChanged = true
      const weeklyRecord = migratedHistory[historyIndex]
      const existingDropItems = getWeeklyDropItems(weeklyRecord, itemMap)

      // 과거 주차는 history를 원본으로 간주한다.
      // 단, history에 상세 dropItems가 없던 레거시 주차는 records를 한 번 흡수한다.
      if (!legacyWeeksNeedingHydration.has(record.weekKey)) {
        continue
      }

      const recordTotal = recordUnitPrice(record, itemMap) * record.quantity
      const nextDropItems = normalizeWeeklyDropItems(
        mergeWeeklyDropItem(existingDropItems, {
          dropItemId: record.dropItemId,
          dropItemName: resolveDropItemName(record.dropItemId, record.dropItemName, itemMap),
          characterId: record.characterId,
          quantity: record.quantity,
          totalPrice: recordTotal,
          partySize: record.partySize,
          ...(record.storage && { storage: record.storage })
        }),
        itemMap
      )

      migratedHistory[historyIndex] = {
        ...stripLegacyDropItemDetails(weeklyRecord),
        dropItems: nextDropItems,
        dropIncome: sumWeeklyDropIncome(nextDropItems)
      }
      historyChanged = true
    }

    // 아직 닫지 않은 결산 팝업은 사용자가 닫을 때까지 유지한다 (앱이 꺼진 동안의 초기화도 다음 실행 때 한 번 보여 준다).
    // 결산 기록에 더 최신 주차가 생겼을 때만 오래된 것으로 보고 지운다
    const isStalePending =
      pendingWeeklyResetRecord !== null &&
      migratedHistory.some((h) => h.weekKey > pendingWeeklyResetRecord.weekKey)
    const validPendingScoreboard = isStalePending ? null : pendingWeeklyResetRecord
    if (isStalePending) {
      void storeApi.setPendingWeeklyResetRecord(null).catch(reportPersistError)
    }

    if (recordsChanged || historyChanged) {
      dropLoadGuard.apply(() =>
        set({
          items: migratedItems,
          records: dedupedRecords,
          history: migratedHistory,
          storage,
          loaded: true,
          resetScoreboard: validPendingScoreboard
        })
      )
      if (recordsChanged && historyChanged) {
        await persistDropState(
          dedupedRecords,
          migratedHistory,
          itemsChanged ? migratedItems : undefined
        )
      } else {
        if (itemsChanged) await storeApi.setDropItems(migratedItems)
        if (recordsChanged) await storeApi.setDropRecords(dedupedRecords)
        if (historyChanged) await storeApi.setIncomeHistory(migratedHistory)
      }
      return
    }

    dropLoadGuard.apply(() =>
      set({
        items: migratedItems,
        records,
        history,
        storage,
        loaded: true,
        resetScoreboard: validPendingScoreboard
      })
    )
    if (itemsChanged) await storeApi.setDropItems(migratedItems)
  },

  addItem: async (name, price, description, iconUrl) => {
    assertLoaded(get().loaded)
    const item: DropItem = {
      id: uuidv4(),
      name,
      price,
      description,
      iconUrl,
      updatedAt: new Date().toISOString()
    }
    const items = [...get().items, item]
    await commitDropState(set, get, { items }, () => storeApi.setDropItems(items))
  },

  updateItem: async (id, updates) => {
    assertLoaded(get().loaded)
    const state = get()
    const nextName = normalizeOptionalText(updates.name)
    const duplicateTarget =
      nextName === undefined
        ? undefined
        : state.items.find(
            (item) => item.id !== id && normalizeOptionalText(item.name) === nextName
          )

    if (duplicateTarget) {
      const mergedName = nextName ?? duplicateTarget.name
      const mergedItems = state.items
        .map((item) => {
          if (item.id === duplicateTarget.id) {
            return applyDropItemUpdates(item, {
              ...updates,
              name: mergedName
            })
          }
          return item
        })
        .filter((item) => item.id !== id)

      // 판매 기록에 남긴 판매 전 보관함 아이템도 새 id를 가리켜야 판매 취소 때 사라지지 않는다
      const remappedRecords = state.records.map((record) => {
        const storageItem =
          record.storageItem?.dropItemId === id
            ? { ...record.storageItem, dropItemId: duplicateTarget.id, dropItemName: mergedName }
            : record.storageItem
        if (record.dropItemId !== id && storageItem === record.storageItem) return record
        return {
          ...record,
          ...(record.dropItemId === id && {
            dropItemId: duplicateTarget.id,
            dropItemName: mergedName
          }),
          ...(storageItem && { storageItem })
        }
      })
      // 보관함 아이템도 합친 아이템으로 옮긴다 (옛 id가 남으면 다음 불러오기에서 판매 기록과 함께 지워진다)
      const remappedStorage = state.storage.map((entry) =>
        entry.dropItemId === id
          ? { ...entry, dropItemId: duplicateTarget.id, dropItemName: mergedName }
          : entry
      )

      const itemMap = new Map(mergedItems.map((item) => [item.id, item]))
      const remappedHistory = state.history.map((weeklyRecord) => {
        const nextDropItems = normalizeWeeklyDropItems(
          getWeeklyDropItems(weeklyRecord, itemMap).map((dropItem) =>
            dropItem.dropItemId === id
              ? {
                  ...dropItem,
                  dropItemId: duplicateTarget.id,
                  dropItemName: mergedName
                }
              : dropItem
          ),
          itemMap
        )

        return {
          ...weeklyRecord,
          dropItems: nextDropItems,
          dropIncome: sumWeeklyDropIncome(nextDropItems)
        }
      })

      await commitDropState(
        set,
        get,
        {
          items: mergedItems,
          records: remappedRecords,
          history: remappedHistory,
          storage: remappedStorage
        },
        () => persistDropState(remappedRecords, remappedHistory, mergedItems, remappedStorage)
      )
      return
    }

    const items = state.items.map((item) => {
      if (item.id !== id) return item
      return applyDropItemUpdates(item, {
        ...updates,
        ...(nextName !== undefined ? { name: nextName } : {})
      })
    })
    const records =
      nextName === undefined
        ? state.records
        : state.records.map((record) =>
            record.dropItemId === id ? { ...record, dropItemName: nextName } : record
          )
    const itemMap = new Map(items.map((item) => [item.id, item]))
    const history =
      nextName === undefined
        ? state.history
        : state.history.map((weeklyRecord) => {
            const renamedDropItems = getWeeklyDropItems(weeklyRecord, itemMap).map((dropItem) =>
              dropItem.dropItemId === id ? { ...dropItem, dropItemName: nextName } : dropItem
            )
            const normalizedDropItems = normalizeWeeklyDropItems(renamedDropItems, itemMap)
            return {
              ...weeklyRecord,
              dropItems: normalizedDropItems,
              dropIncome: sumWeeklyDropIncome(normalizedDropItems)
            }
          })

    await commitDropState(set, get, { items, records, history }, async () => {
      if (nextName !== undefined) {
        await persistDropState(records, history, items)
      } else {
        await storeApi.setDropItems(items)
      }
    })
  },

  removeItem: async (id) => {
    assertLoaded(get().loaded)
    const items = get().items.filter((item) => item.id !== id)
    const records = get().records.filter((record) => record.dropItemId !== id)
    const itemMap = new Map(items.map((item) => [item.id, item]))
    const history = get().history.map((weeklyRecord) =>
      rebuildWeeklyRecordDropItems(weeklyRecord, itemMap, (dropItem) => dropItem.dropItemId !== id)
    )
    // 아이템의 기록을 모두 지우므로 보관함에 남은 그 아이템도 지운다 (팔면 지운 아이템의 판매 기록이 된다)
    const storage = get().storage.filter((entry) => entry.dropItemId !== id)

    await commitDropState(set, get, { items, records, history, storage }, () =>
      persistDropState(records, history, items, storage)
    )
  },

  fetchItemIcons: async () => {
    // 불러오기 전에는 아이콘 보정을 하지 않는다 (빈 목록으로 저장하지 않도록)
    if (!get().loaded) return
    // 동시에 여러 번 돌면 서로의 결과를 덮어써서 아이콘이 계속 사라진다
    if (itemIconFetchInFlight) return
    const current = get().items
    // 앱 그림·보스 드롭 아이템 번호로 아이콘이 나오는 아이템은 화면이 그쪽을 먼저 쓰므로 찾지 않는다
    const toUpdate = current.filter((item) => !item.iconUrl && !getDropImage(item.name))
    if (toUpdate.length === 0) return

    itemIconFetchInFlight = true
    try {
      // 받은 아이콘만 id별로 모은다 — 조회를 기다리는 동안 사용자가 아이템을 추가·수정·삭제할 수 있다
      const foundIcons = new Map<string, string>()
      // 아이템 목록(장비)에 있는 이름은 아이템 번호로 넥슨 아이콘 주소를 바로 만들고, 없으면 장비 조회로 찾는다.
      // 목록 모듈은 캐릭터 스토어를 거쳐 이 스토어를 다시 불러오므로 필요할 때만 불러온다
      const { loadItemCatalog, getCatalogItemIconUrl } =
        await import('../components/EnhanceHistory/lib/itemCatalog')
      await loadItemCatalog()
      for (const item of toUpdate) {
        const iconUrl = getCatalogItemIconUrl(item.name) ?? (await nexonApi.getItemImage(item.name))
        if (iconUrl) foundIcons.set(item.id, iconUrl)
      }

      // 기다린 뒤의 최신 목록에, 아직 아이콘이 없고 이름이 그대로인 아이템에만 받은 아이콘을 넣는다
      const requestedNames = new Map(toUpdate.map((item) => [item.id, item.name]))
      let changed = false
      const updated = get().items.map((item) => {
        const iconUrl = foundIcons.get(item.id)
        if (!iconUrl || item.iconUrl || item.name !== requestedNames.get(item.id)) return item
        changed = true
        return { ...item, iconUrl }
      })
      // 받아온 아이콘이 없으면 그대로 둔다
      // (새 배열을 넣으면 items 참조가 바뀌어 아이콘 조회가 무한 반복된다)
      if (!changed) return

      await commitDropState(set, get, { items: updated }, () => storeApi.setDropItems(updated))
    } finally {
      itemIconFetchInFlight = false
    }
  },

  addRecord: async (
    characterId,
    dropItemId,
    quantity,
    snapshotPrice,
    weekKey,
    partySize = 1,
    memo,
    recordedAt,
    salePrice,
    feeRate,
    party
  ) => {
    assertLoaded(get().loaded)
    // ✅ 3. snapshotPrice가 명시되지 않았다면, 현재 아이템의 최신 가격을 찾아 스냅샷으로 고정
    let priceToSave = snapshotPrice
    const item = get().items.find((i) => i.id === dropItemId)
    if (priceToSave === undefined) {
      priceToSave = item ? item.price : 0
    }

    const targetWeekKey = weekKey ?? getCurrentWeekKey()
    const world = worldField(getCharacterWorldName(characterId))
    const normalizedPartySize = Math.max(1, partySize)
    const partyFields = partyLinkFields(
      party
        ? { ...party, splitExcluded: normalizedPartySize > 1 ? party.splitExcluded : undefined }
        : undefined
    )
    const record: DropRecord = {
      id: uuidv4(),
      characterId,
      ...world,
      dropItemId,
      dropItemName: item?.name,
      quantity,
      snapshotPrice: priceToSave,
      salePrice,
      feeRate,
      partySize: normalizedPartySize,
      ...partyFields,
      memo: memo?.trim() || undefined,
      recordedAt: recordedAt ?? new Date().toISOString(),
      weekKey: targetWeekKey
    }

    if (targetWeekKey !== getCurrentWeekKey()) {
      const itemMap = new Map(get().items.map((candidate) => [candidate.id, candidate]))
      const historyIndex = get().history.findIndex(
        (weeklyRecord) => weeklyRecord.weekKey === targetWeekKey
      )

      if (historyIndex !== -1) {
        const history = [...get().history]
        const weeklyRecord = history[historyIndex]
        const recordTotal = Math.floor(priceToSave / Math.max(1, partySize)) * quantity
        const nextDropItems = normalizeWeeklyDropItems(
          mergeWeeklyDropItem(getWeeklyDropItems(weeklyRecord, itemMap), {
            dropItemId,
            dropItemName: resolveDropItemName(dropItemId, item?.name, itemMap),
            characterId,
            ...world,
            quantity,
            totalPrice: recordTotal,
            salePrice,
            feeRate,
            partySize,
            ...partyFields,
            memo: memo?.trim() || undefined,
            // 지금 시각은 지난 주차 밖이라 날짜를 지정했을 때만 남긴다
            ...(recordedAt && { recordedAt })
          }),
          itemMap
        )
        history[historyIndex] = {
          ...weeklyRecord,
          dropIncome: sumWeeklyDropIncome(nextDropItems),
          dropItems: nextDropItems
        }
        await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
        reportQuestAction('record')
        return
      }
    }

    const records = [...get().records, record]
    await commitDropState(set, get, { records }, () => storeApi.setDropRecords(records))
    reportQuestAction('record')
  },

  updateWeekEntry: async (
    weekKey,
    characterId,
    dropItemId,
    quantity,
    snapshotPrice,
    partySize = 1,
    memo,
    salePrice,
    feeRate,
    storage
  ) => {
    assertLoaded(get().loaded)
    const items = get().items
    const item = items.find((candidate) => candidate.id === dropItemId)
    // 보관함 획득 기록은 수정해도 수익이 생기지 않는다
    const priceToSave = isStorageIncomeExcluded(storage) ? 0 : (snapshotPrice ?? item?.price ?? 0)
    const currentWeekKey = getCurrentWeekKey()

    if (weekKey !== currentWeekKey) {
      const itemMap = new Map(items.map((candidate) => [candidate.id, candidate]))
      const history = [...get().history]
      const historyIndex = history.findIndex((weeklyRecord) => weeklyRecord.weekKey === weekKey)

      if (historyIndex !== -1) {
        const weeklyRecord = history[historyIndex]
        const weeklyDropItems = getWeeklyDropItems(weeklyRecord, itemMap)
        const totalPrice = Math.floor(priceToSave / Math.max(1, partySize)) * quantity
        // 수정해도 캘린더의 드롭 날짜와 기록 당시 월드가 바뀌지 않도록 기존 묶음 값을 유지한다
        const previousGroup = weeklyDropItems.find(
          (dropItem) =>
            dropItem.dropItemId === dropItemId &&
            dropItem.characterId === characterId &&
            (dropItem.partySize ?? 1) === partySize &&
            (dropItem.storage ?? undefined) === storage
        )
        const previousRecordedAt = previousGroup?.recordedAt
        const nextDropItems = normalizeWeeklyDropItems(
          replaceWeeklyDropItem(weeklyDropItems, {
            dropItemId,
            dropItemName: resolveDropItemName(dropItemId, item?.name, itemMap),
            characterId,
            ...worldField(previousGroup?.worldName ?? getCharacterWorldName(characterId)),
            quantity,
            totalPrice,
            salePrice,
            feeRate,
            partySize,
            memo: memo?.trim() || undefined,
            ...(previousRecordedAt && { recordedAt: previousRecordedAt }),
            ...(storage && { storage })
          }),
          itemMap
        )

        history[historyIndex] = {
          ...weeklyRecord,
          dropIncome: sumWeeklyDropIncome(nextDropItems),
          dropItems: nextDropItems
        }

        await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
        return
      }
    }

    const isTargetRecord = (record: DropRecord): boolean =>
      record.weekKey === weekKey &&
      record.dropItemId === dropItemId &&
      record.characterId === characterId &&
      (record.storage ?? undefined) === storage
    const remainingRecords = get().records.filter((record) => !isTargetRecord(record))
    // 수정해도 캘린더의 드롭 날짜가 바뀌지 않도록 기존 기록 중 가장 늦은 시각을 유지한다
    // (기록 당시 월드도 기존 기록 값을 쓴다)
    let previousRecordedAt: string | undefined
    let previousWorldName: string | undefined
    for (const record of get().records) {
      if (!isTargetRecord(record)) continue
      previousWorldName ??= record.worldName
      if (!previousRecordedAt || Date.parse(record.recordedAt) > Date.parse(previousRecordedAt)) {
        previousRecordedAt = record.recordedAt
      }
    }
    const nextRecords =
      quantity > 0
        ? [
            ...remainingRecords,
            {
              id: uuidv4(),
              characterId,
              ...worldField(previousWorldName ?? getCharacterWorldName(characterId)),
              dropItemId,
              dropItemName: item?.name,
              quantity,
              snapshotPrice: priceToSave,
              salePrice,
              feeRate,
              partySize: Math.max(1, partySize),
              memo: memo?.trim() || undefined,
              recordedAt: previousRecordedAt ?? new Date().toISOString(),
              weekKey,
              ...(storage && { storage })
            }
          ]
        : remainingRecords

    // 기록을 다시 만들면 id가 바뀌므로, 이어진 보관함 아이템은 새 기록 id로 옮긴다 (지웠으면 함께 지운다)
    const previousStorage = get().storage
    const relinked = relinkStorage(previousStorage, get().records, nextRecords, isTargetRecord)
    await commitDropState(set, get, { records: nextRecords, storage: relinked }, async () => {
      if (relinked === previousStorage) {
        await storeApi.setDropRecords(nextRecords)
      } else {
        await persistDropState(nextRecords, get().history, undefined, relinked)
      }
    })
  },

  removeWeekEntry: async (weekKey, characterId, dropItemId, partySize, storage) => {
    assertLoaded(get().loaded)
    if (partySize === undefined) {
      await get().updateWeekEntry(
        weekKey,
        characterId,
        dropItemId,
        0,
        0,
        undefined,
        undefined,
        undefined,
        undefined,
        storage
      )
      return
    }

    const items = get().items
    const currentWeekKey = getCurrentWeekKey()
    const normalizedPartySize = Math.max(1, partySize)

    if (weekKey !== currentWeekKey) {
      const itemMap = new Map(items.map((candidate) => [candidate.id, candidate]))
      const history = [...get().history]
      const historyIndex = history.findIndex((weeklyRecord) => weeklyRecord.weekKey === weekKey)
      if (historyIndex !== -1) {
        const weeklyRecord = history[historyIndex]
        const filteredDropItems = getWeeklyDropItems(weeklyRecord, itemMap).filter(
          (dropItem) =>
            !(
              dropItem.dropItemId === dropItemId &&
              dropItem.characterId === characterId &&
              (dropItem.partySize ?? 1) === normalizedPartySize &&
              (dropItem.storage ?? undefined) === storage
            )
        )
        const nextDropItems = normalizeWeeklyDropItems(filteredDropItems, itemMap)
        history[historyIndex] = {
          ...weeklyRecord,
          dropIncome: sumWeeklyDropIncome(nextDropItems),
          dropItems: nextDropItems
        }
        await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
        return
      }
    }

    const records = get().records.filter(
      (record) =>
        !(
          record.weekKey === weekKey &&
          record.dropItemId === dropItemId &&
          record.characterId === characterId &&
          Math.max(1, record.partySize ?? 1) === normalizedPartySize &&
          (record.storage ?? undefined) === storage
        )
    )
    await setRecordsAndStorage(set, get, records)
  },

  removeCharacterEntries: async (characterId) => {
    removedCharacterIds.add(characterId)
    assertLoaded(get().loaded)
    const records = get().records.filter((record) => record.characterId !== characterId)
    const storage = get().storage.filter((entry) => entry.characterId !== characterId)
    const itemMap = new Map(get().items.map((item) => [item.id, item]))
    const history = get().history.map((weeklyRecord) =>
      rebuildWeeklyRecordDropItems(
        weeklyRecord,
        itemMap,
        (dropItem) => dropItem.characterId !== characterId
      )
    )

    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
  },

  removeRecord: async (id) => {
    assertLoaded(get().loaded)
    await setRecordsAndStorage(
      set,
      get,
      get().records.filter((r) => r.id !== id)
    )
  },

  captureUndoSnapshot: () => {
    const { items, records, history, storage } = get()
    return { items, records, history, storage }
  },

  restoreUndoSnapshot: async (before, after) => {
    assertLoaded(get().loaded)
    const current = get().captureUndoSnapshot()
    const reverted = revertDropChange(before, after, current, removedCharacterIds)
    if (!reverted) return false
    const { items, records, history, storage } = reverted
    await commitDropState(
      set,
      get,
      { items, records, history, storage },
      // 아이템은 지우기로 바뀐 경우(아이템 삭제)에만 함께 저장한다
      () => persistDropState(records, history, items === current.items ? undefined : items, storage)
    )
    return true
  },

  clearWeekRecords: async (weekKey) => {
    assertLoaded(get().loaded)
    await setRecordsAndStorage(
      set,
      get,
      get().records.filter((r) => r.weekKey !== weekKey)
    )
  },

  addToStorage: async (
    characterId,
    dropItemId,
    weekKey,
    partySize = 1,
    memo,
    recordedAt,
    party
  ) => {
    assertLoaded(get().loaded)
    const item = get().items.find((candidate) => candidate.id === dropItemId)
    const targetWeekKey = weekKey ?? getCurrentWeekKey()
    const acquiredAt = recordedAt ?? getNow().toISOString()
    const normalizedPartySize = Math.max(1, partySize)
    const normalizedMemo = memo?.trim() || undefined
    const world = worldField(getCharacterWorldName(characterId))
    const partyFields = partyLinkFields({
      partyId: party?.partyId,
      partyTitle: party?.partyTitle,
      splitExcluded: normalizedPartySize > 1 ? party?.splitExcluded : undefined
    })
    const record: DropRecord = {
      id: uuidv4(),
      characterId,
      ...world,
      dropItemId,
      dropItemName: item?.name,
      quantity: 1,
      snapshotPrice: 0,
      partySize: normalizedPartySize,
      ...partyFields,
      memo: normalizedMemo,
      recordedAt: acquiredAt,
      weekKey: targetWeekKey,
      storage: 'acquired'
    }

    let records = get().records
    let history = get().history
    let acquisitionRecordId: string | undefined = record.id
    const historyIndex =
      targetWeekKey === getCurrentWeekKey()
        ? -1
        : history.findIndex((weeklyRecord) => weeklyRecord.weekKey === targetWeekKey)
    if (historyIndex !== -1) {
      // 이미 결산한 주차면 결산 기록에 획득으로 더한다 (기록이 묶이므로 보관함과 잇지 않는다)
      const itemMap = new Map(get().items.map((candidate) => [candidate.id, candidate]))
      const weeklyRecord = history[historyIndex]
      const nextDropItems = normalizeWeeklyDropItems(
        mergeWeeklyDropItem(getWeeklyDropItems(weeklyRecord, itemMap), {
          dropItemId,
          dropItemName: resolveDropItemName(dropItemId, item?.name, itemMap),
          characterId,
          ...world,
          quantity: 1,
          totalPrice: 0,
          partySize: normalizedPartySize,
          ...partyFields,
          memo: normalizedMemo,
          ...(recordedAt && { recordedAt }),
          storage: 'acquired'
        }),
        itemMap
      )
      history = [...history]
      history[historyIndex] = {
        ...weeklyRecord,
        dropIncome: sumWeeklyDropIncome(nextDropItems),
        dropItems: nextDropItems
      }
      acquisitionRecordId = undefined
    } else {
      records = [...records, record]
    }

    const storage: DropStorageItem[] = [
      ...get().storage,
      {
        id: uuidv4(),
        dropItemId,
        dropItemName: item?.name,
        characterId,
        ...world,
        acquiredAt,
        weekKey: targetWeekKey,
        partySize: normalizedPartySize,
        ...partyFields,
        ...(normalizedPartySize > 1 &&
          !partyFields.splitExcluded &&
          storageSettlementFields(party)),
        memo: normalizedMemo,
        ...(acquisitionRecordId && { acquisitionRecordId })
      }
    ]
    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
    reportQuestAction('record')
  },

  sellFromStorage: async (storageId, sale) => {
    assertLoaded(get().loaded)
    const target = get().storage.find((entry) => entry.id === storageId)
    if (!target) return
    const item = get().items.find((candidate) => candidate.id === target.dropItemId)
    const currentWeekKey = getCurrentWeekKey()
    const soldAt = getNow().toISOString()
    const normalizedPartySize = Math.max(1, sale.partySize)
    const salePartyId = 'partyId' in sale ? normalizeOptionalText(sale.partyId) : target.partyId
    const resolvedParty = partyLinkFields({
      partyId: salePartyId,
      partyTitle: 'partyId' in sale ? sale.partyTitle : target.partyTitle,
      splitExcluded:
        normalizedPartySize > 1 &&
        Boolean('splitExcluded' in sale ? sale.splitExcluded : target.splitExcluded),
      // 보관 중에 정산한 파티원은 판매 기록에서도 정산된 것으로 이어 간다
      distributions:
        sale.distributions && salePartyId === target.partyId
          ? syncDistributionsWithSplit(target.distributions, sale.distributions)
          : sale.distributions
    })
    const saleFields = {
      snapshotPrice: Math.max(0, Math.floor(sale.netProceeds)),
      salePrice: sale.salePrice,
      feeRate: sale.feeRate,
      partySize: normalizedPartySize,
      ...resolvedParty,
      memo: sale.memo?.trim() || undefined,
      // 판매를 취소하면 이 아이템을 보관함으로 되돌린다
      storageItem: target
    }

    const acquisition = get().records.find(
      (record) => record.id === target.acquisitionRecordId && record.storage === 'acquired'
    )
    let records: DropRecord[]
    let history = get().history
    if (acquisition && acquisition.weekKey === currentWeekKey) {
      // 획득한 주에 팔면 보관함 등록 기록이 그대로 판매 기록이 된다 (기록이 두 줄 생기지 않는다)
      records = get().records.map((record) => {
        if (record.id !== acquisition.id) return record
        const next: DropRecord = { ...record, ...saleFields, storage: 'sold' }
        if (!resolvedParty.partyId) {
          delete next.partyId
          delete next.partyTitle
        }
        if (!resolvedParty.splitExcluded) {
          delete next.splitExcluded
        }
        if (!resolvedParty.distributions) {
          delete next.distributions
        }
        return next
      })
    } else {
      // 지난 주에 얻은 아이템이면 판매 수익은 판매한 주(이번 주)에 넣고, 획득한 주의 기록은 목록·개수가 그대로
      // 남도록 지우지 않고 `판매됨`(soldLater, 판매일 연결)으로만 바꾼다
      if (acquisition) {
        records = get().records.map((record) =>
          record.id === acquisition.id
            ? { ...record, storage: 'soldLater', storageLinkedAt: soldAt }
            : record
        )
      } else {
        records = get().records
        history = moveSettledStorageGroup(
          history,
          target,
          get().items,
          'acquired',
          'soldLater',
          soldAt
        )
      }
      records = [
        ...records,
        {
          id: uuidv4(),
          characterId: target.characterId,
          // 아이템은 월드를 옮길 수 없으니 판매도 획득한 월드에서 한 것이다
          ...worldField(target.worldName ?? getCharacterWorldName(target.characterId)),
          dropItemId: target.dropItemId,
          dropItemName: item?.name ?? target.dropItemName,
          quantity: 1,
          recordedAt: soldAt,
          weekKey: currentWeekKey,
          ...saleFields,
          storage: 'pastSale',
          storageLinkedAt: target.acquiredAt
        }
      ]
    }
    const storage = get().storage.filter((entry) => entry.id !== storageId)
    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
    reportQuestAction('record')
  },

  updateStorageSale: async (recordId, sale) => {
    assertLoaded(get().loaded)
    const target = get().records.find(
      (record) => record.id === recordId && isStorageSale(record.storage)
    )
    if (!target) return
    // 지난 주 획득의 판매 기록은 획득한 주 기록과 이어져 있어 캐릭터를 바꾸지 않는다
    const characterId = target.storage === 'pastSale' ? target.characterId : sale.characterId
    const normalizedPartySize = Math.max(1, sale.partySize)
    const records = get().records.map((record) => {
      if (record.id !== recordId) return record
      const next: DropRecord = {
        ...record,
        characterId,
        snapshotPrice: Math.max(0, Math.floor(sale.netProceeds)),
        salePrice: sale.salePrice,
        feeRate: sale.feeRate,
        partySize: normalizedPartySize,
        memo: sale.memo?.trim() || undefined,
        // 판매를 취소하면 바꾼 캐릭터의 보관함으로 되돌아간다
        ...(record.storageItem && {
          storageItem: { ...record.storageItem, characterId }
        })
      }
      if ('partyId' in sale) {
        const nextPartyId = normalizeOptionalText(sale.partyId)
        const nextPartyTitle = normalizeOptionalText(sale.partyTitle)
        if (nextPartyId) {
          next.partyId = nextPartyId
          if (nextPartyTitle) next.partyTitle = nextPartyTitle
          else delete next.partyTitle
        } else {
          delete next.partyId
          delete next.partyTitle
        }
        if (next.storageItem) {
          if (next.storageItem.partyId !== nextPartyId) {
            // 파티를 바꾸면 보관할 때의 정산 목록이 맞지 않으므로 바꾼 파티의 인원·정산으로 둔다
            const settlement = storageSettlementFields(sale)
            next.storageItem = {
              ...withoutSettlement(next.storageItem),
              ...settlement,
              ...(nextPartyId && { partySize: normalizedPartySize })
            }
          }
          if (nextPartyId) {
            next.storageItem.partyId = nextPartyId
            if (nextPartyTitle) next.storageItem.partyTitle = nextPartyTitle
            else delete next.storageItem.partyTitle
          } else {
            delete next.storageItem.partyId
            delete next.storageItem.partyTitle
          }
        }
      }
      if ('splitExcluded' in sale) {
        const nextSplitExcluded = normalizedPartySize > 1 && Boolean(sale.splitExcluded)
        if (nextSplitExcluded) next.splitExcluded = true
        else delete next.splitExcluded
        if (next.storageItem) {
          if (nextSplitExcluded) next.storageItem.splitExcluded = true
          else {
            // 분배 제외를 풀면 보관함 정산도 있어야 한다 (없으면 판매 기록의 정산을 쓴다)
            if (
              record.splitExcluded &&
              !next.storageItem.distributions &&
              next.storageItem.partySize === normalizedPartySize
            ) {
              next.storageItem = { ...next.storageItem, ...storageSettlementFields(sale) }
            }
            delete next.storageItem.splitExcluded
          }
        }
      } else if (normalizedPartySize <= 1) {
        delete next.splitExcluded
        if (next.storageItem) delete next.storageItem.splitExcluded
      }
      if ('distributions' in sale) {
        if (sale.distributions?.length) {
          // 분배 제외를 풀면 판매 기록에서 지워졌던 정산 체크를 보관할 때 목록에서 되살린다
          next.distributions =
            record.splitExcluded && next.storageItem?.partyId === next.partyId
              ? syncDistributionsWithSplit(next.storageItem?.distributions, sale.distributions)
              : sale.distributions
        } else delete next.distributions
      }
      return next
    })
    await commitDropState(set, get, { records }, () => storeApi.setDropRecords(records))
  },

  cancelStorageSale: async (recordId) => {
    assertLoaded(get().loaded)
    const target = get().records.find(
      (record) => record.id === recordId && isStorageSale(record.storage)
    )
    if (!target) return
    const entry: DropStorageItem = (target.storageItem &&
      restoreStorageItem(target.storageItem, target)) ?? {
      id: uuidv4(),
      dropItemId: target.dropItemId,
      dropItemName: target.dropItemName,
      characterId: target.characterId,
      acquiredAt: target.recordedAt,
      weekKey: target.weekKey,
      ...partyLinkFields({
        partyId: target.partyId,
        partyTitle: target.partyTitle,
        splitExcluded: target.splitExcluded
      })
    }

    let records: DropRecord[]
    let history = get().history
    let restored: DropStorageItem
    if (target.storage === 'sold') {
      // 같은 주 판매: 판매 기록을 다시 수익 없는 보관함 등록 기록으로 되돌린다 (판매 금액·수수료는 지운다)
      restored = { ...entry, acquisitionRecordId: target.id }
      records = get().records.map((record) =>
        record.id === recordId ? revertToAcquisition(record, restored) : record
      )
    } else {
      // 지난 주 획득의 판매: 판매 기록을 지우고 획득한 주의 `판매됨` 기록을 다시 보관함 획득으로 되돌린다
      const linkedAcquisition = get().records.find(
        (record) => record.id === entry.acquisitionRecordId && record.storage === 'soldLater'
      )
      records = get().records.filter((record) => record.id !== recordId)
      if (linkedAcquisition) {
        restored = entry
        records = records.map((record) =>
          record.id === linkedAcquisition.id ? revertToAcquisition(record, restored) : record
        )
      } else {
        restored = { ...entry }
        delete restored.acquisitionRecordId
        history = moveSettledStorageGroup(
          history,
          entry,
          get().items,
          'soldLater',
          'acquired',
          undefined,
          {
            partySize: entry.partySize,
            partyId: entry.partyId,
            partyTitle: entry.partyTitle,
            splitExcluded: entry.splitExcluded
          },
          target.recordedAt
        )
      }
    }
    const storage = [...get().storage.filter((item) => item.id !== restored.id), restored]
    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
  },

  updateRecordMemo: async (id, memo) => {
    assertLoaded(get().loaded)
    const target = get().records.find((record) => record.id === id)
    if (!target) return
    const normalizedMemo = memo.trim() || undefined
    const records = get().records.map((record) =>
      record.id === id ? { ...record, memo: normalizedMemo } : record
    )
    // 보관함 획득 기록이면 보관함 아이템 메모도 같이 바꾼다 (판매 기록의 메모는 판매 메모라 그대로 둔다)
    const synced =
      target.storage === 'acquired' || target.storage === 'soldLater'
        ? syncStorageMemo(
            get().storage,
            records,
            (entry) => entry.acquisitionRecordId === id,
            normalizedMemo
          )
        : null
    if (!synced) {
      await commitDropState(set, get, { records }, () => storeApi.setDropRecords(records))
      return
    }
    await commitDropState(set, get, { records: synced.records, storage: synced.storage }, () =>
      persistDropState(synced.records, get().history, undefined, synced.storage)
    )
  },

  moveSettledDropUnit: async (weekKey, source, to) => {
    assertLoaded(get().loaded)
    const historyIndex = get().history.findIndex((record) => record.weekKey === weekKey)
    if (historyIndex === -1) return false
    const items = get().items
    const itemMap = new Map(items.map((item) => [item.id, item]))
    const weeklyRecord = get().history[historyIndex]
    const dropItems = getWeeklyDropItems(weeklyRecord, itemMap)
    const group = findSettledDropGroup(dropItems, source)
    if (!group || group.quantity <= 0) return false

    // 1개 몫: 나머지 개수에 금액을 고르게 남기고, 마지막 1개는 남은 금액 전부
    const unitShare =
      group.quantity === 1 ? group.totalPrice : Math.floor(group.totalPrice / group.quantity)
    const remaining = dropItems.map((dropItem) =>
      dropItem === group
        ? {
            ...dropItem,
            quantity: dropItem.quantity - 1,
            totalPrice: dropItem.totalPrice - unitShare
          }
        : dropItem
    )
    const toParty =
      to && ('partyId' in to || 'distributions' in to || 'splitExcluded' in to)
        ? partyLinkFields(to)
        : partyLinkFields(group)
    const moved = to
      ? mergeWeeklyDropItem(remaining, {
          dropItemId: to.dropItemId,
          dropItemName: resolveDropItemName(
            to.dropItemId,
            to.dropItemId === group.dropItemId ? group.dropItemName : undefined,
            itemMap
          ),
          characterId: to.characterId,
          // 기록 당시 월드는 같은 캐릭터면 그대로, 다른 캐릭터로 옮기면 그 캐릭터의 월드
          ...worldField(
            to.characterId === group.characterId
              ? group.worldName
              : getCharacterWorldName(to.characterId)
          ),
          quantity: 1,
          // 보관함 획득 묶음은 수익이 없다
          totalPrice: isStorageIncomeExcluded(group.storage) ? 0 : (to.totalPrice ?? unitShare),
          salePrice: to.salePrice,
          feeRate: to.feeRate,
          partySize: Math.max(1, to.partySize),
          ...toParty,
          memo: to.memo?.trim() || undefined,
          ...(group.recordedAt && { recordedAt: group.recordedAt }),
          ...(group.usedMemo && { usedMemo: group.usedMemo }),
          ...(group.storage && { storage: group.storage }),
          ...(group.storageLinkedAt && { storageLinkedAt: group.storageLinkedAt })
        })
      : remaining
    // 같은 묶음으로 되돌아오면(메모·금액만 고침) 메모·정산은 입력한 그대로다 — 합치기는 빈 메모·해제를 덮어쓰지 않는다
    const memoFixed =
      to &&
      to.characterId === group.characterId &&
      to.dropItemId === group.dropItemId &&
      Math.max(1, to.partySize) === Math.max(1, group.partySize ?? 1) &&
      (toParty.partyId ?? undefined) === (group.partyId ?? undefined) &&
      Boolean(toParty.splitExcluded) === Boolean(group.splitExcluded) &&
      receivedFromKey(toParty.distributions) === receivedFromKey(group.distributions)
        ? moved.map((dropItem) => {
            if (!isSameWeeklyDropGroup(dropItem, group)) return dropItem
            const updatedItem: WeeklyIncomeDropItem = {
              ...dropItem,
              memo: to.memo?.trim() || undefined
            }
            if ('distributions' in to) {
              if (to.distributions?.length) updatedItem.distributions = to.distributions
              else delete updatedItem.distributions
            }
            return updatedItem
          })
        : moved
    const nextDropItems = normalizeWeeklyDropItems(memoFixed, itemMap)
    const history = [...get().history]
    history[historyIndex] = {
      ...stripLegacyDropItemDetails(weeklyRecord),
      dropItems: nextDropItems,
      dropIncome: sumWeeklyDropIncome(nextDropItems)
    }
    await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
    return true
  },

  updateSettledEntryMemo: async (
    weekKey,
    characterId,
    dropItemId,
    partySize,
    storage,
    memo,
    group
  ) => {
    assertLoaded(get().loaded)
    const historyIndex = get().history.findIndex((record) => record.weekKey === weekKey)
    if (historyIndex === -1) return
    const itemMap = new Map(get().items.map((item) => [item.id, item]))
    const weeklyRecord = get().history[historyIndex]
    const dropItems = getWeeklyDropItems(weeklyRecord, itemMap)
    const target = findSettledDropGroup(dropItems, {
      characterId,
      dropItemId,
      partySize,
      storage,
      partyId: group?.partyId,
      splitExcluded: group?.splitExcluded,
      receivedFrom: group?.receivedFrom
    })
    if (!target) return

    const normalizedMemo = memo.trim() || undefined
    const history = [...get().history]
    history[historyIndex] = {
      ...weeklyRecord,
      dropItems: dropItems.map((dropItem) =>
        dropItem === target ? { ...dropItem, memo: normalizedMemo } : dropItem
      )
    }
    // 보관함 획득 묶음이면 그 묶음의 보관함 아이템 메모도 맞춘다 (결산 전 기록과 이어진 아이템은 제외)
    const liveRecordIds = new Set(get().records.map((record) => record.id))
    const targetPartySize = Math.max(1, target.partySize ?? 1)
    const synced =
      storage === 'acquired' || storage === 'soldLater'
        ? syncStorageMemo(
            get().storage,
            get().records,
            (entry) =>
              entry.weekKey === weekKey &&
              entry.dropItemId === dropItemId &&
              entry.characterId === characterId &&
              Math.max(1, entry.partySize ?? 1) === targetPartySize &&
              !(entry.acquisitionRecordId && liveRecordIds.has(entry.acquisitionRecordId)),
            normalizedMemo
          )
        : null
    if (!synced) {
      await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
      return
    }
    await commitDropState(
      set,
      get,
      { history, records: synced.records, storage: synced.storage },
      () => persistDropState(synced.records, history, undefined, synced.storage)
    )
  },

  updateUsedRecordMemo: async (id, usedMemo) => {
    assertLoaded(get().loaded)
    const target = get().records.find((record) => record.id === id)
    if (!target) return
    const normalizedMemo = usedMemo.trim() || undefined
    const records = get().records.map((record) => {
      if (record.id !== id) return record
      const next: DropRecord = { ...record }
      if (normalizedMemo) next.usedMemo = normalizedMemo
      else delete next.usedMemo
      return next
    })
    await commitDropState(set, get, { records }, () => storeApi.setDropRecords(records))
  },

  updateSettledUsedMemo: async (weekKey, characterId, dropItemId, partySize, usedMemo) => {
    assertLoaded(get().loaded)
    const historyIndex = get().history.findIndex((record) => record.weekKey === weekKey)
    if (historyIndex === -1) return
    const itemMap = new Map(get().items.map((item) => [item.id, item]))
    const weeklyRecord = get().history[historyIndex]
    const dropItems = getWeeklyDropItems(weeklyRecord, itemMap)
    const candidates = dropItems.filter(
      (dropItem) =>
        dropItem.dropItemId === dropItemId &&
        dropItem.characterId === characterId &&
        dropItem.storage === 'used'
    )
    const target =
      candidates.find(
        (dropItem) => Math.max(1, dropItem.partySize ?? 1) === Math.max(1, partySize ?? 1)
      ) ?? (candidates.length === 1 ? candidates[0] : undefined)
    if (!target) return

    const normalizedMemo = usedMemo.trim() || undefined
    const history = [...get().history]
    history[historyIndex] = {
      ...weeklyRecord,
      dropItems: dropItems.map((dropItem) => {
        if (dropItem !== target) return dropItem
        const next: WeeklyIncomeDropItem = { ...dropItem }
        if (normalizedMemo) next.usedMemo = normalizedMemo
        else delete next.usedMemo
        return next
      })
    }
    await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
  },

  consumeFromStorage: async (storageId, input) => {
    assertLoaded(get().loaded)
    const target = get().storage.find((entry) => entry.id === storageId)
    if (!target) return
    const usedAt = getNow().toISOString()
    const resolvedPartySize = Math.max(1, Math.floor(input?.partySize ?? target.partySize ?? 1))
    const resolvedPartyId =
      input && 'partyId' in input ? normalizeOptionalText(input.partyId) : target.partyId
    const resolvedPartyTitle = resolvedPartyId
      ? input && 'partyTitle' in input
        ? normalizeOptionalText(input.partyTitle)
        : resolvedPartyId === target.partyId
          ? target.partyTitle
          : undefined
      : undefined
    const normalizedUsedMemo =
      input && 'usedMemo' in input ? normalizeOptionalText(input.usedMemo) : undefined
    const resolvedSplitExcluded =
      resolvedPartySize > 1 &&
      Boolean(input && 'splitExcluded' in input ? input.splitExcluded : target.splitExcluded)
    const validSalePrice =
      !resolvedSplitExcluded && resolvedPartySize > 1 && input?.salePrice && input.salePrice > 0
        ? Math.floor(input.salePrice)
        : undefined
    const validFeeRate = validSalePrice !== undefined ? (input?.feeRate ?? 0.05) : undefined
    const distributions =
      !resolvedSplitExcluded && resolvedPartySize > 1 && input?.distributions?.length
        ? // 보관 중에 정산한 파티원은 사용 기록에서도 정산된 것으로 이어 간다
          resolvedPartyId === target.partyId
          ? syncDistributionsWithSplit(target.distributions, input.distributions)
          : input.distributions
        : undefined

    // 이어진 획득 기록(결산 전)은 그 기록을, 결산한 주면 결산 묶음에서 하나를 `사용`으로 바꾼다 (수익은 그대로 0)
    const acquisition = get().records.find(
      (record) => record.id === target.acquisitionRecordId && record.storage === 'acquired'
    )
    const records = acquisition
      ? get().records.map((record) => {
          if (record.id !== acquisition.id) return record
          const next: DropRecord = {
            ...record,
            storage: 'used',
            storageLinkedAt: usedAt,
            partySize: resolvedPartySize
          }
          if (resolvedPartyId) {
            next.partyId = resolvedPartyId
            if (resolvedPartyTitle) next.partyTitle = resolvedPartyTitle
            else delete next.partyTitle
          } else {
            delete next.partyId
            delete next.partyTitle
          }
          if (resolvedSplitExcluded) next.splitExcluded = true
          else delete next.splitExcluded
          if (validSalePrice !== undefined) {
            next.salePrice = validSalePrice
            next.feeRate = validFeeRate
          } else {
            delete next.salePrice
            delete next.feeRate
          }
          if (distributions) next.distributions = distributions
          else delete next.distributions
          if (normalizedUsedMemo) next.usedMemo = normalizedUsedMemo
          else delete next.usedMemo
          return next
        })
      : get().records
    const override: SettledStorageMoveOverride | undefined = input
      ? {
          partySize: resolvedPartySize,
          partyId: resolvedPartyId,
          partyTitle: resolvedPartyTitle,
          splitExcluded: resolvedSplitExcluded || undefined,
          salePrice: validSalePrice,
          feeRate: validFeeRate,
          distributions,
          usedMemo: normalizedUsedMemo
        }
      : undefined
    const history = acquisition
      ? get().history
      : moveSettledStorageGroup(
          get().history,
          target,
          get().items,
          'acquired',
          'used',
          usedAt,
          override
        )
    const storage = get().storage.filter((entry) => entry.id !== storageId)
    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
  },

  restoreFromUsed: async (target) => {
    assertLoaded(get().loaded)
    const restoredAt = target.recordedAt ?? `${target.weekKey}T00:00:00+09:00`
    const liveRecord = get().records.find(
      (record) => record.id === target.id && record.storage === 'used'
    )
    const restoredPartySize = Math.max(1, target.partySize ?? 1)
    const restoredParty = partyLinkFields({
      partyId: liveRecord?.partyId ?? target.partyId,
      partyTitle: liveRecord?.partyTitle ?? target.partyTitle,
      splitExcluded:
        restoredPartySize > 1 ? (liveRecord?.splitExcluded ?? target.splitExcluded) : undefined
    })
    // 사용 기록의 정산을 보관함 아이템으로 되돌린다 (파티를 고르지 않은 기록의 임시 목록은 제외)
    const usedSource = liveRecord ?? findUsedGroup(get().history, get().items, target)
    const restoredSettlement =
      restoredParty.partyId && !restoredParty.splitExcluded && restoredPartySize > 1
        ? storageSettlementFields(usedSource)
        : {}
    let records = get().records
    let history = get().history
    let acquisitionRecordId: string | undefined
    if (liveRecord) {
      // 아직 결산하지 않은 주: 사용 기록을 보관함 획득 기록으로 되돌린다 (수익 0 그대로)
      acquisitionRecordId = liveRecord.id
      records = get().records.map((record) => {
        if (record.id !== liveRecord.id) return record
        const restored: DropRecord = { ...record, storage: 'acquired' }
        delete restored.storageLinkedAt
        delete restored.usedMemo
        delete restored.salePrice
        delete restored.feeRate
        delete restored.distributions
        return restored
      })
    } else {
      // 결산한 주: 결산 묶음에서 사용 하나를 보관 획득으로 옮긴다
      const moved = moveSettledStorageGroup(
        get().history,
        {
          id: '',
          dropItemId: target.itemId,
          characterId: target.characterId,
          acquiredAt: restoredAt,
          weekKey: target.weekKey,
          partySize: target.partySize,
          ...restoredParty
        },
        get().items,
        'used',
        'acquired'
      )
      // 되돌릴 사용 묶음이 없으면 아무 것도 하지 않는다 (보관함이 중복으로 생기지 않게)
      if (moved === get().history) return
      history = moved
    }
    const item = get().items.find((candidate) => candidate.id === target.itemId)
    const entry: DropStorageItem = {
      id: uuidv4(),
      dropItemId: target.itemId,
      dropItemName: liveRecord?.dropItemName ?? item?.name,
      characterId: target.characterId,
      ...worldField(
        liveRecord?.worldName ?? target.worldName ?? getCharacterWorldName(target.characterId)
      ),
      acquiredAt: restoredAt,
      weekKey: target.weekKey,
      partySize: Math.max(1, target.partySize ?? 1),
      ...restoredParty,
      ...restoredSettlement,
      ...(target.memo && { memo: target.memo }),
      ...(acquisitionRecordId && { acquisitionRecordId })
    }
    const storage = [...get().storage, entry]
    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
  },

  removeFromStorage: async (storageId) => {
    assertLoaded(get().loaded)
    const target = get().storage.find((entry) => entry.id === storageId)
    if (!target) return
    const acquisition = get().records.find(
      (record) => record.id === target.acquisitionRecordId && record.storage === 'acquired'
    )
    const records = acquisition
      ? get().records.filter((record) => record.id !== acquisition.id)
      : get().records
    const history = acquisition
      ? get().history
      : moveSettledStorageGroup(get().history, target, get().items, 'acquired', null)
    const storage = get().storage.filter((entry) => entry.id !== storageId)
    await commitDropState(set, get, { records, history, storage }, () =>
      persistDropState(records, history, undefined, storage)
    )
  },

  updateStorageMemo: async (storageId, memo) => {
    assertLoaded(get().loaded)
    const target = get().storage.find((entry) => entry.id === storageId)
    if (!target) return
    const normalizedMemo = memo.trim() || undefined
    const storage = get().storage.map((entry) =>
      entry.id === storageId ? { ...entry, memo: normalizedMemo } : entry
    )
    const records = get().records.map((record) =>
      record.id === target.acquisitionRecordId && record.storage === 'acquired'
        ? { ...record, memo: normalizedMemo }
        : record
    )
    await commitDropState(set, get, { records, storage }, () =>
      persistDropState(records, get().history, undefined, storage)
    )
  },

  setResetScoreboard: (record) => {
    set({ resetScoreboard: record })
    void (async () => {
      await storeApi.setPendingWeeklyResetRecord(record)
    })().catch(reportPersistError)
  },
  dismissScoreboard: () => {
    set({ resetScoreboard: null })
    void (async () => {
      await storeApi.setPendingWeeklyResetRecord(null)
    })().catch(reportPersistError)
  },

  toggleRecordDistribution: async (recordId, memberName) => {
    const nowIso = new Date().toISOString()
    await mutateLiveRecordDistributions(set, get, recordId, (current) =>
      toggleDistributionSettled(current, memberName, nowIso)
    )
  },

  toggleStorageDistribution: async (storageId, memberName) => {
    const nowIso = new Date().toISOString()
    await mutateStorageDistributions(set, get, storageId, (current) =>
      toggleDistributionSettled(current, memberName, nowIso)
    )
  },

  setAllStorageDistributions: async (storageId, settled) => {
    const nowIso = new Date().toISOString()
    await mutateStorageDistributions(set, get, storageId, (current) =>
      markAllDistributionsSettled(current, settled, nowIso)
    )
  },

  setAllRecordDistributions: async (recordId, settled) => {
    const nowIso = new Date().toISOString()
    await mutateLiveRecordDistributions(set, get, recordId, (current) =>
      markAllDistributionsSettled(current, settled, nowIso)
    )
  },

  toggleSettledDropDistribution: async (weekKey, source, memberName) => {
    const nowIso = new Date().toISOString()
    await mutateSettledDropDistributions(set, get, weekKey, source, (current) =>
      toggleDistributionSettled(current, memberName, nowIso)
    )
  },

  setAllSettledDropDistributions: async (weekKey, source, settled) => {
    const nowIso = new Date().toISOString()
    await mutateSettledDropDistributions(set, get, weekKey, source, (current) =>
      markAllDistributionsSettled(current, settled, nowIso)
    )
  }
}))

/** 결산한 주의 사용 묶음 (보관함으로 되돌릴 정산을 찾는다) */
function findUsedGroup(
  history: WeeklyIncomeRecord[],
  items: DropItem[],
  target: DropUsedRestoreTarget
): WeeklyIncomeDropItem | undefined {
  const weeklyRecord = history.find((record) => record.weekKey === target.weekKey)
  if (!weeklyRecord) return undefined
  return findSettledDropGroup(
    getWeeklyDropItems(weeklyRecord, new Map(items.map((item) => [item.id, item]))),
    {
      characterId: target.characterId,
      dropItemId: target.itemId,
      partySize: target.partySize,
      storage: 'used',
      partyId: target.partyId,
      splitExcluded: Boolean(target.splitExcluded)
    }
  )
}

async function mutateStorageDistributions(
  set: DropStoreSet,
  get: DropStoreGet,
  storageId: string,
  transform: (current: DropPartyDistribution[]) => DropPartyDistribution[]
): Promise<void> {
  assertLoaded(get().loaded)
  const target = get().storage.find((entry) => entry.id === storageId)
  if (!target?.distributions?.length) return
  const distributions = transform(target.distributions)
  const storage = get().storage.map((entry) =>
    entry.id === storageId ? { ...entry, distributions } : entry
  )
  await commitDropState(set, get, { storage }, () =>
    persistDropState(get().records, get().history, undefined, storage)
  )
}

async function mutateLiveRecordDistributions(
  set: DropStoreSet,
  get: DropStoreGet,
  recordId: string,
  transform: (current: DropPartyDistribution[]) => DropPartyDistribution[]
): Promise<void> {
  assertLoaded(get().loaded)
  const target = get().records.find((record) => record.id === recordId)
  if (!target || !target.distributions?.length) return
  const nextDistributions = transform(target.distributions)
  const records = get().records.map((record) =>
    record.id === recordId ? { ...record, distributions: nextDistributions } : record
  )
  await commitDropState(set, get, { records }, () => storeApi.setDropRecords(records))
}

async function mutateSettledDropDistributions(
  set: DropStoreSet,
  get: DropStoreGet,
  weekKey: string,
  source: SettledDropUnitSource,
  transform: (current: DropPartyDistribution[]) => DropPartyDistribution[]
): Promise<void> {
  assertLoaded(get().loaded)
  const historyIndex = get().history.findIndex((record) => record.weekKey === weekKey)
  if (historyIndex === -1) return
  const itemMap = new Map(get().items.map((item) => [item.id, item]))
  const weeklyRecord = get().history[historyIndex]
  const dropItems = getWeeklyDropItems(weeklyRecord, itemMap)
  const target = findSettledDropGroup(dropItems, source)
  if (!target || !target.distributions?.length) return
  const nextDistributions = transform(target.distributions)
  const history = [...get().history]
  history[historyIndex] = {
    ...stripLegacyDropItemDetails(weeklyRecord),
    dropItems: dropItems.map((dropItem) =>
      dropItem === target ? { ...dropItem, distributions: nextDistributions } : dropItem
    )
  }
  await commitDropState(set, get, { history }, () => storeApi.setIncomeHistory(history))
}

// 이 창에서 드롭 기록·결산·보관함을 바꿨는지 (불러오기가 늦게 도착한 옛 목록으로 덮지 않게)
const dropLoadGuard = createLoadGuard(useDropStore)

/**
 * 드롭 자료를 한 번 바꾸고 그 변경만 되돌리는 함수를 함께 돌려준다 (바뀐 것이 없으면 undo는 null).
 * 스토어는 저장을 기다리기 전에 상태부터 바꾸므로 바로 잡는다 — 저장하는 사이 누른 다른 변경이 섞이지 않는다
 */
export async function runUndoableDropChange<T>(
  change: () => Promise<T>
): Promise<{ result: T; undo: (() => Promise<boolean>) | null }> {
  const { captureUndoSnapshot, restoreUndoSnapshot } = useDropStore.getState()
  const before = captureUndoSnapshot()
  const pending = change()
  let after = captureUndoSnapshot()
  const result = await pending
  if (isSameValue(before, after)) after = captureUndoSnapshot()
  return {
    result,
    undo: isSameValue(before, after) ? null : () => restoreUndoSnapshot(before, after)
  }
}
