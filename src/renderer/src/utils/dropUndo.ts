import type {
  DropItem,
  DropRecord,
  DropStorageItem,
  WeeklyIncomeDropItem,
  WeeklyIncomeRecord
} from '@shared/types'
import { receivedFromKey } from '@shared/dropDistributions'
import { isSameValue, revertListChange } from './undoMerge'

/** 드롭 [되돌리기]에 쓰는 한 시점의 상태 */
export interface DropUndoSnapshot {
  items: DropItem[]
  records: DropRecord[]
  history: WeeklyIncomeRecord[]
  storage: DropStorageItem[]
}

/** 결산 묶음 키 (아이템·캐릭터·파티 인원·보관함 구분·파티 ID·분배 제외 여부·분배자) */
export function weeklyDropGroupKey(dropItem: WeeklyIncomeDropItem): string {
  const partySuffix = dropItem.partyId ? `__${dropItem.partyId}` : ''
  const splitSuffix = dropItem.splitExcluded ? '__noSplit' : ''
  const receivedFrom = receivedFromKey(dropItem.distributions)
  const receivedSuffix = receivedFrom ? `__from:${receivedFrom}` : ''
  return `${dropItem.dropItemId}__${dropItem.characterId}__${Math.max(1, dropItem.partySize ?? 1)}__${dropItem.storage ?? ''}${partySuffix}${splitSuffix}${receivedSuffix}`
}

/** 결산한 한 주에서 바뀐 드롭 묶음만 되돌린다 */
function revertWeek(
  before: WeeklyIncomeRecord,
  after: WeeklyIncomeRecord,
  current: WeeklyIncomeRecord
): WeeklyIncomeRecord | null {
  if (isSameValue(current, after)) return before
  const withoutDrops = (week: WeeklyIncomeRecord): WeeklyIncomeRecord => ({
    ...week,
    dropItems: undefined,
    dropIncome: 0
  })
  // 드롭 말고 다른 값까지 바꾼 동작은 묶음만 되돌릴 수 없다
  if (!isSameValue(withoutDrops(before), withoutDrops(after))) return null
  const dropItems = revertListChange(
    before.dropItems ?? [],
    after.dropItems ?? [],
    current.dropItems ?? [],
    weeklyDropGroupKey
  )
  if (!dropItems) return null
  return {
    ...current,
    dropItems,
    dropIncome: current.dropIncome + before.dropIncome - after.dropIncome
  }
}

function revertHistory(
  before: WeeklyIncomeRecord[],
  after: WeeklyIncomeRecord[],
  current: WeeklyIncomeRecord[]
): WeeklyIncomeRecord[] | null {
  if (isSameValue(before, after)) return current
  const weekOf = (list: WeeklyIncomeRecord[], weekKey: string): WeeklyIncomeRecord | undefined =>
    list.find((week) => week.weekKey === weekKey)
  // 이 동작이 드롭 묶음만 바꾼 주는 묶음 단위로 먼저 되돌린다
  let next = current
  for (const previous of before) {
    const changed = weekOf(after, previous.weekKey)
    if (!changed || isSameValue(previous, changed)) continue
    const now = weekOf(current, previous.weekKey)
    const reverted = now ? revertWeek(previous, changed, now) : null
    if (!reverted) return null
    next = next.map((week) => (week.weekKey === previous.weekKey ? reverted : week))
  }
  const keys = (list: WeeklyIncomeRecord[]): string[] => list.map((week) => week.weekKey).sort()
  // 주 자체가 생기거나 없어진 동작은 그 뒤 결산이 그대로일 때만 되돌린다
  if (!isSameValue(keys(before), keys(after))) return isSameValue(current, after) ? before : null
  return next
}

/** before → after로 바뀌거나 없어진 항목의 바뀌기 전 값 (되돌리면 다시 들어오는 것) */
function changedEntries<T>(before: T[], after: T[], keyOf: (entry: T) => string): T[] {
  const afterByKey = new Map(after.map((entry) => [keyOf(entry), entry]))
  return before.filter((entry) => !isSameValue(entry, afterByKey.get(keyOf(entry))))
}

/** 바뀐 아이템에 그 뒤 아이콘만 자동으로 채워졌으면 또 바뀐 것으로 보지 않는다 */
function ignoreFilledIcons(before: DropItem[], after: DropItem[], current: DropItem[]): DropItem[] {
  const beforeById = new Map(before.map((item) => [item.id, item]))
  const afterById = new Map(after.map((item) => [item.id, item]))
  return current.map((item) => {
    const previous = afterById.get(item.id)
    if (!previous || previous.iconUrl || isSameValue(beforeById.get(item.id), previous)) return item
    return isSameValue({ ...item, iconUrl: undefined }, previous) ? previous : item
  })
}

/**
 * before → after 동작이 바꾼 기록·결산 묶음·보관함 아이템·시세만 지금 상태에서 되돌린다.
 * 같은 항목이 그 뒤에 또 바뀌었거나, 되돌리면 자료가 어긋나면 null
 */
export function revertDropChange(
  before: DropUndoSnapshot,
  after: DropUndoSnapshot,
  current: DropUndoSnapshot,
  removedCharacterIds: ReadonlySet<string> = new Set()
): DropUndoSnapshot | null {
  const byId = (entry: { id: string }): string => entry.id
  const items = isSameValue(before.items, after.items)
    ? current.items
    : revertListChange(
        before.items,
        after.items,
        ignoreFilledIcons(before.items, after.items, current.items),
        byId
      )
  const records = revertListChange(before.records, after.records, current.records, byId)
  const storage = revertListChange(before.storage, after.storage, current.storage, byId)
  const history = revertHistory(before.history, after.history, current.history)
  if (!items || !records || !storage || !history) return null

  // 그 사이 주간 결산이 끝났으면 기록을 되살리지 않는다 (결산한 주에 결산 전 기록이 다시 생긴다)
  if (!isSameValue(before.records, after.records)) {
    const settledWeeks = new Set(after.history.map((week) => week.weekKey))
    if (current.history.some((week) => !settledWeeks.has(week.weekKey))) return null
  }

  const itemById = new Map(items.map((item) => [item.id, item]))
  const revived = [
    ...changedEntries(before.records, after.records, byId),
    ...changedEntries(before.storage, after.storage, byId),
    ...before.history.flatMap((week) =>
      changedEntries(
        week.dropItems ?? [],
        after.history.find((other) => other.weekKey === week.weekKey)?.dropItems ?? [],
        weeklyDropGroupKey
      )
    )
  ]
  // 그 사이 지운 캐릭터의 기록은 되살리지 않는다
  if (revived.some((entry) => removedCharacterIds.has(entry.characterId))) return null
  // 그 사이 이름을 바꾼 아이템의 기록은 옛 이름으로 되살리지 않는다
  const renamedItemIds = new Set(
    before.items
      .filter((item) => {
        const now = itemById.get(item.id)
        return now !== undefined && now.name !== item.name
      })
      .map(byId)
  )
  if (revived.some((entry) => renamedItemIds.has(entry.dropItemId))) return null
  // 그 사이 같은 이름으로 다시 등록한 아이템이 있으면 둘이 되지 않게 한다
  const addedLater = items.filter(
    (item) => ![...before.items, ...after.items].some((other) => other.id === item.id)
  )
  const revivedNames = new Set(
    changedEntries(before.items, after.items, byId).map((item) => item.name.trim())
  )
  if (addedLater.some((item) => revivedNames.has(item.name.trim()))) return null

  // 아이템이 없어지면서 그 아이템의 기록만 남는 되돌리기는 하지 않는다
  const missingItemIds = new Set(
    [...before.items, ...current.items].map(byId).filter((id) => !itemById.has(id))
  )
  if (missingItemIds.size > 0) {
    const usedItemIds = [
      ...records.map((record) => record.dropItemId),
      ...storage.map((entry) => entry.dropItemId),
      ...history.flatMap((week) => (week.dropItems ?? []).map((dropItem) => dropItem.dropItemId))
    ]
    if (usedItemIds.some((id) => missingItemIds.has(id))) return null
  }
  return { items, records, history, storage }
}
