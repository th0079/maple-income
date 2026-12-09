import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { LedgerEntry, LedgerCategory } from '@shared/types'
import { storeApi } from '../services/bridge'
import { useAuthStore } from './authStore'
import { getCharacterWorldName, worldField } from './characterWorlds'
import { assertLoaded } from './storeGuards'
import { reportQuestAction } from './progressStore'
import { createLoadGuard, readWithoutLocalChanges } from './loadGuard'
import { currentCategoryName } from '../utils/ledgerCategories'

/**
 * 예전 카테고리 이름('기타 수입'·'기타 지출' → '기타', '스킬코어 강화' → '솔 에르다 조각 구매')을 지금 이름으로 바꾼다.
 * 저장은 하지 않는다 — 다음에 가계부를 저장할 때 바뀐 이름으로 남는다 (바뀐 게 없으면 같은 배열)
 */
export function withCurrentCategoryNames(entries: LedgerEntry[]): LedgerEntry[] {
  let changed = false
  const next = entries.map((entry) => {
    const category = currentCategoryName(entry.category, entry.type)
    if (category === entry.category) return entry
    changed = true
    return { ...entry, category }
  })
  return changed ? next : entries
}

// 사냥 기록(PotionSession)에서 연동 등록한 항목인지 확인한다 (동적 import로 순환 참조를 피한다)
async function isLinkedToPotionSession(ledgerEntryId: string): Promise<boolean> {
  const { usePotionSessionStore } = await import('./potionSessionStore')
  return usePotionSessionStore.getState().entries.some((e) => e.ledgerEntryId === ledgerEntryId)
}

/** 경매장 수수료를 적용한 아이템 판매의 판매 금액과 수수료율 */
/** 판매 수입에 덧붙이는 값: 아이템 판매의 경매장 판매 금액·수수료율, 개수 단위 판매의 개수·개당 가격 */
export type LedgerSaleFee = Pick<LedgerEntry, 'salePrice' | 'feeRate' | 'quantity' | 'unitPrice'>

/** 새 가계부 항목 (저장은 하지 않는다) */
export function createLedgerEntry(
  type: 'income' | 'expense',
  category: LedgerCategory,
  amount: number,
  description?: string,
  characterId?: string,
  date?: string,
  saleFee?: LedgerSaleFee
): LedgerEntry {
  return {
    id: uuidv4(),
    type,
    category,
    amount,
    description,
    characterId,
    ...worldField(getCharacterWorldName(characterId)),
    date: date ?? new Date().toISOString(),
    ...saleFee
  }
}

/** 여러 항목을 한 번에 넣을 때 한 건 (강화 기록 빠른 등록) */
export type NewLedgerEntry = Pick<LedgerEntry, 'type' | 'category' | 'amount' | 'date'> &
  Partial<Pick<LedgerEntry, 'description' | 'characterId' | 'enhanceDraft'>> & {
    /** 경매장 판매 금액·수수료, 개수·개당 가격 (addEntry의 saleFee와 같다) */
    saleFee?: LedgerSaleFee
  }

/** 항목을 고친다. 캐릭터를 바꾸면 월드도 그 캐릭터의 지금 월드로 맞춘다 (같은 캐릭터면 기록 당시 월드를 둔다) */
function applyEntryUpdates(
  entry: LedgerEntry,
  updates: Partial<Omit<LedgerEntry, 'id'>>
): LedgerEntry {
  const next = { ...entry, ...updates }
  if ('characterId' in updates && updates.characterId !== entry.characterId) {
    delete next.worldName
    Object.assign(next, worldField(getCharacterWorldName(updates.characterId)))
  }
  return next
}

interface LedgerState {
  entries: LedgerEntry[]
  loaded: boolean
  load: () => Promise<void>
  addEntry: (
    type: 'income' | 'expense',
    category: LedgerCategory,
    amount: number,
    description?: string,
    characterId?: string,
    date?: string,
    saleFee?: LedgerSaleFee
  ) => Promise<LedgerEntry>
  /** 여러 항목을 한 번에 저장한다 (저장은 한 번) */
  addEntries: (items: NewLedgerEntry[]) => Promise<LedgerEntry[]>
  updateEntry: (id: string, updates: Partial<Omit<LedgerEntry, 'id'>>) => Promise<void>
  /** 그 종류(수입·지출)에서 카테고리가 from인 항목을 모두 to로 바꾼다 (저장은 한 번). 바꾼 항목 수 */
  replaceCategory: (
    type: 'income' | 'expense',
    from: LedgerCategory,
    to: LedgerCategory
  ) => Promise<number>
  removeEntry: (id: string) => Promise<void>
  /** 지우기 되돌리기: 지금 목록이 after 그대로일 때만(그 사이 다른 변경이 없을 때) before로 되돌린다 */
  restoreEntries: (before: LedgerEntry[], after: LedgerEntry[]) => Promise<boolean>
}

export const useLedgerStore = create<LedgerState>((set, get) => ({
  entries: [],
  loaded: false,

  load: async () => {
    // 읽는 동안 이 창에서 추가·수정한 항목을 늦게 도착한 읽기 결과로 덮지 않는다
    const entries = await readWithoutLocalChanges(
      ledgerLoadGuard,
      () => get().loaded,
      () => storeApi.getLedgerEntries()
    )
    if (!entries) return
    ledgerLoadGuard.apply(() => set({ entries: withCurrentCategoryNames(entries), loaded: true }))
  },

  replaceCategory: async (type, from, to) => {
    assertLoaded(get().loaded)
    let count = 0
    const entries = get().entries.map((entry) => {
      if (entry.type !== type || entry.category !== from) return entry
      count += 1
      return { ...entry, category: to }
    })
    if (count === 0) return 0
    set({ entries })
    await storeApi.setLedgerEntries(entries)
    useAuthStore.getState().markDataChanged()
    return count
  },

  addEntry: async (type, category, amount, description, characterId, date, saleFee) => {
    assertLoaded(get().loaded)
    const entry = createLedgerEntry(type, category, amount, description, characterId, date, saleFee)
    const entries = [entry, ...get().entries]
    set({ entries })
    await storeApi.setLedgerEntries(entries)
    useAuthStore.getState().markDataChanged()
    reportQuestAction('record')
    return entry
  },

  addEntries: async (items) => {
    assertLoaded(get().loaded)
    if (items.length === 0) return []
    const added = items.map((item) => ({
      ...createLedgerEntry(
        item.type,
        item.category,
        item.amount,
        item.description,
        item.characterId,
        item.date,
        item.saleFee
      ),
      ...(item.enhanceDraft && { enhanceDraft: item.enhanceDraft })
    }))
    const entries = [...added, ...get().entries]
    set({ entries })
    await storeApi.setLedgerEntries(entries)
    useAuthStore.getState().markDataChanged()
    reportQuestAction('record')
    return added
  },

  updateEntry: async (id, updates) => {
    assertLoaded(get().loaded)
    if (await isLinkedToPotionSession(id)) {
      console.warn(
        '[ledgerStore] Skipped updating entry linked to a hunting log (potion session):',
        id
      )
      return
    }

    const entries = get().entries.map((e) => (e.id === id ? applyEntryUpdates(e, updates) : e))
    set({ entries })
    await storeApi.setLedgerEntries(entries)
    useAuthStore.getState().markDataChanged()
  },

  removeEntry: async (id) => {
    assertLoaded(get().loaded)
    if (await isLinkedToPotionSession(id)) {
      console.warn(
        '[ledgerStore] Skipped removing entry linked to a hunting log (potion session):',
        id
      )
      return
    }

    const entries = get().entries.filter((e) => e.id !== id)
    set({ entries })
    await storeApi.setLedgerEntries(entries)
    useAuthStore.getState().markDataChanged()
  },

  restoreEntries: async (before, after) => {
    assertLoaded(get().loaded)
    if (get().entries !== after) return false
    set({ entries: before })
    await storeApi.setLedgerEntries(before)
    useAuthStore.getState().markDataChanged()
    return true
  }
}))

// 이 창에서 가계부를 바꿨는지 (불러오기가 늦게 도착한 옛 목록으로 덮지 않게)
const ledgerLoadGuard = createLoadGuard(useLedgerStore)
