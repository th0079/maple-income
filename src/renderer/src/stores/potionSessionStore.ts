import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { LedgerEntry, PotionSessionEntry, PotionSessionStatePatch } from '@shared/types'
import { storeApi } from '../services/bridge'
import { getCharacterWorldName, worldField } from './characterWorlds'
import { assertLoaded } from './storeGuards'
import { createLedgerEntry, useLedgerStore } from './ledgerStore'
import { reportQuestAction } from './progressStore'
import { formatDuration } from '../utils/dateInput'
import { revertListChange } from '../utils/undoMerge'

/** 구버전(비약 종류 기반) 기록 호환: durationMinutes가 없으면 potionType으로부터 유추한다 */
const LEGACY_POTION_TYPE_MINUTES: Record<string, number> = { '2hour': 120, '30min': 30 }

function normalizeEntry(raw: PotionSessionEntry & { potionType?: string }): PotionSessionEntry {
  if (typeof raw.durationMinutes === 'number') return raw
  const legacyMinutes = raw.potionType ? LEGACY_POTION_TYPE_MINUTES[raw.potionType] : undefined
  return { ...raw, durationMinutes: legacyMinutes ?? 30 }
}

/** 사냥 기록 편집 값 (캐릭터·메모를 비우면 없앤다) */
export type PotionSessionPatch = Pick<
  PotionSessionEntry,
  'durationMinutes' | 'mesoEarned' | 'solErdaFragmentCount' | 'date'
> & { characterId?: string; memo?: string }

/** 사냥 기록과 이어진 가계부 항목의 메모 (메모가 없으면 사냥 시간으로 적는다) */
function huntingLedgerDescription(memo: string | undefined, durationMinutes: number): string {
  return memo?.trim() || `사냥 기록 (${formatDuration(durationMinutes)})`
}

/** 기록 당시 월드를 바꾼다 (월드를 모르면 필드를 없앤다) */
function withWorld<T extends { worldName?: string }>(entry: T, worldName: string | undefined): T {
  const next = { ...entry }
  delete next.worldName
  return { ...next, ...worldField(worldName) }
}

export interface PotionSessionUndoSnapshot {
  entries: PotionSessionEntry[]
  ledgerEntries: LedgerEntry[]
}

interface PotionSessionState {
  entries: PotionSessionEntry[]
  loaded: boolean
  load: () => Promise<void>
  addEntry: (
    durationMinutes: number,
    mesoEarned: number,
    solErdaFragmentCount: number,
    characterId?: string,
    memo?: string,
    date?: string
  ) => Promise<void>
  /** 사냥 기록을 고치고, 이어진 가계부 항목(금액·메모·캐릭터·날짜)도 같이 고친다 */
  updateEntry: (id: string, patch: PotionSessionPatch) => Promise<void>
  removeEntry: (id: string) => Promise<void>
  /** 사냥 기록 지우기 되돌리기 — 지우기 직전·직후의 사냥 기록·가계부 */
  captureUndoSnapshot: () => PotionSessionUndoSnapshot
  /** before → after로 바뀐 사냥 기록·가계부만 되돌린다 (그 뒤 다른 변경은 남긴다). 같은 항목이 또 바뀌었으면 false */
  restoreUndoSnapshot: (
    before: PotionSessionUndoSnapshot,
    after: PotionSessionUndoSnapshot
  ) => Promise<boolean>
}

/**
 * 사냥 기록·연동 가계부의 바뀐 항목만 Main에 보내 저장하고(Main이 최신 목록에 합쳐 한 트랜잭션으로 저장),
 * 합친 최신 목록으로 두 스토어를 맞춘다
 */
async function savePotionSessionPatch(patch: PotionSessionStatePatch): Promise<void> {
  const saved = await storeApi.patchPotionSessionState(patch)
  usePotionSessionStore.setState({ entries: saved.potionSessionEntries.map(normalizeEntry) })
  useLedgerStore.setState({ entries: saved.ledgerEntries })
}

/** 사냥 기록 하나와 이어진 가계부 항목만 뺀 상태 ([되돌리기]에 저장하는 사이 바뀐 다른 항목이 섞이지 않게) */
export function withoutPotionSession(
  snapshot: PotionSessionUndoSnapshot,
  sessionId: string
): PotionSessionUndoSnapshot {
  const ledgerEntryId = snapshot.entries.find((entry) => entry.id === sessionId)?.ledgerEntryId
  return {
    entries: snapshot.entries.filter((entry) => entry.id !== sessionId),
    ledgerEntries: snapshot.ledgerEntries.filter(
      (entry) => ledgerEntryId === undefined || entry.id !== ledgerEntryId
    )
  }
}

export const usePotionSessionStore = create<PotionSessionState>((set, get) => ({
  entries: [],
  loaded: false,

  load: async () => {
    const raw = await storeApi.getPotionSessionEntries()
    const entries = raw.map(normalizeEntry)
    set({ entries, loaded: true })
    // 구버전 필드(potionType)를 사용하던 기록이 있었다면 정규화된 값을 즉시 영속화한다
    if (raw.some((r, i) => r !== entries[i])) {
      await storeApi.setPotionSessionEntries(entries)
    }
  },

  addEntry: async (durationMinutes, mesoEarned, solErdaFragmentCount, characterId, memo, date) => {
    // 사냥 기록과 가계부를 함께 저장하므로 둘 다 불러온 뒤에만 저장한다
    assertLoaded(get().loaded, useLedgerStore.getState().loaded)
    const entryDate = date ?? new Date().toISOString()

    const ledgerEntry = createLedgerEntry(
      'income',
      '사냥',
      mesoEarned,
      huntingLedgerDescription(memo, durationMinutes),
      characterId,
      entryDate
    )

    const entry: PotionSessionEntry = {
      id: uuidv4(),
      characterId,
      ...worldField(getCharacterWorldName(characterId)),
      durationMinutes,
      mesoEarned,
      solErdaFragmentCount,
      memo,
      date: entryDate,
      ledgerEntryId: ledgerEntry.id
    }
    // 사냥 기록과 연동 가계부 항목을 한 트랜잭션으로 저장한 뒤 화면 상태를 바꾼다 (한쪽만 남는 일이 없다).
    // 바뀐 항목만 보내 Main이 최신 목록에 합친다 — 다른 창(메인 창 ↔ 사냥 위젯)이 방금 추가한 가계부를 지우지 않는다
    await savePotionSessionPatch({ upsertSession: entry, upsertLedgerEntry: ledgerEntry })
    reportQuestAction('hunt')
  },

  updateEntry: async (id, patch) => {
    // 사냥 기록과 가계부를 함께 저장하므로 둘 다 불러온 뒤에만 저장한다
    assertLoaded(get().loaded, useLedgerStore.getState().loaded)
    const target = get().entries.find((e) => e.id === id)
    if (!target) return
    // 같은 캐릭터면 기록 당시 월드를 두고, 캐릭터를 바꾸면 그 캐릭터의 지금 월드로 맞춘다
    const worldName =
      patch.characterId === target.characterId
        ? target.worldName
        : getCharacterWorldName(patch.characterId)
    const memo = patch.memo?.trim() || undefined
    const next = withWorld<PotionSessionEntry>(
      {
        id: target.id,
        characterId: patch.characterId,
        durationMinutes: patch.durationMinutes,
        mesoEarned: patch.mesoEarned,
        solErdaFragmentCount: patch.solErdaFragmentCount,
        memo,
        date: patch.date,
        ...(target.ledgerEntryId && { ledgerEntryId: target.ledgerEntryId })
      },
      worldName
    )
    const linkedLedgerEntry = useLedgerStore
      .getState()
      .entries.find((e) => e.id === target.ledgerEntryId)
    const ledgerEntry = linkedLedgerEntry
      ? withWorld(
          {
            ...linkedLedgerEntry,
            amount: patch.mesoEarned,
            description: huntingLedgerDescription(memo, patch.durationMinutes),
            characterId: patch.characterId,
            date: patch.date
          },
          worldName
        )
      : undefined
    // 추가·삭제와 같이 두 기록을 한 트랜잭션으로 저장한 뒤 화면 상태를 바꾼다
    await savePotionSessionPatch({
      upsertSession: next,
      ...(ledgerEntry && { upsertLedgerEntry: ledgerEntry })
    })
  },

  removeEntry: async (id) => {
    // 사냥 기록과 가계부를 함께 저장하므로 둘 다 불러온 뒤에만 저장한다
    assertLoaded(get().loaded, useLedgerStore.getState().loaded)
    const target = get().entries.find((e) => e.id === id)
    await savePotionSessionPatch({
      removeSessionId: id,
      ...(target?.ledgerEntryId && { removeLedgerEntryId: target.ledgerEntryId })
    })
  },

  captureUndoSnapshot: () => ({
    entries: get().entries,
    ledgerEntries: useLedgerStore.getState().entries
  }),

  restoreUndoSnapshot: async (before, after) => {
    assertLoaded(get().loaded, useLedgerStore.getState().loaded)
    const entries = revertListChange(
      before.entries,
      after.entries,
      get().entries,
      (entry) => entry.id
    )
    const ledgerEntries = revertListChange(
      before.ledgerEntries,
      after.ledgerEntries,
      useLedgerStore.getState().entries,
      (entry) => entry.id
    )
    if (!entries || !ledgerEntries) return false
    await storeApi.setPotionSessionState(entries, ledgerEntries)
    set({ entries })
    useLedgerStore.setState({ entries: ledgerEntries })
    return true
  }
}))
