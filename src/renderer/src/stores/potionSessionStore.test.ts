import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { LedgerEntry, PotionSessionState, PotionSessionStatePatch } from '@shared/types'
import { stubMainPotionState } from '../test/fakeMainPotionState'
import { useLedgerStore } from './ledgerStore'
import { usePotionSessionStore } from './potionSessionStore'
import { useSettingsStore } from './settingsStore'

const existingLedger: LedgerEntry = {
  id: 'ledger-old',
  type: 'expense',
  category: '기타 지출',
  amount: 1_000,
  date: '2026-10-01T00:00:00.000Z'
}

let main: PotionSessionState

beforeEach(() => {
  resetFakeWindow()
  main = stubMainPotionState([existingLedger])
  useSettingsStore.setState({ solErdaFragmentPrice: 0 })
  useLedgerStore.setState({ entries: [existingLedger], loaded: true })
  usePotionSessionStore.setState({ entries: [], loaded: true })
})

describe('사냥 기록과 연동 가계부', () => {
  it('추가하면 사냥 기록과 가계부 항목을 한 번에 저장하고 순수 메소만 가계부에 반영한다', async () => {
    useSettingsStore.setState({ solErdaFragmentPrice: 2_000_000 })
    await usePotionSessionStore
      .getState()
      .addEntry(60, 5_000_000, 10, 'char', undefined, '2026-10-03T12:00:00.000Z')

    const saves = apiCalls.filter((call) => call.method === 'patchPotionSessionState')
    expect(saves).toHaveLength(1)
    expect(apiCalls.some((call) => call.method === 'setLedgerEntries')).toBe(false)
    // 바뀐 항목(사냥 기록 1개·가계부 1개)만 보낸다
    const patch = saves[0].args[0] as PotionSessionStatePatch
    expect(patch.upsertSession?.ledgerEntryId).toBe(patch.upsertLedgerEntry?.id)

    const { potionSessionEntries: potionEntries, ledgerEntries } = main
    expect(potionEntries).toHaveLength(1)
    expect(potionEntries[0].solErdaFragmentCount).toBe(10)
    expect(potionEntries[0].mesoEarned).toBe(5_000_000)
    expect(ledgerEntries).toHaveLength(2)
    expect(potionEntries[0].ledgerEntryId).toBe(ledgerEntries[0].id)
    // 조각 환산액(2,000만 메소)이 합산되지 않고 순수 메소(500만 메소)만 등록되어야 한다
    expect(ledgerEntries[0]).toMatchObject({ type: 'income', category: '사냥', amount: 5_000_000 })
    expect(useLedgerStore.getState().entries).toEqual(ledgerEntries)
  })

  it('저장에 실패하면 두 스토어 모두 바뀌지 않는다', async () => {
    stubApi('patchPotionSessionState', () => {
      throw new Error('disk full')
    })

    await expect(usePotionSessionStore.getState().addEntry(60, 5_000_000, 0)).rejects.toThrow(
      'disk full'
    )

    expect(usePotionSessionStore.getState().entries).toEqual([])
    expect(useLedgerStore.getState().entries).toEqual([existingLedger])
  })

  it('삭제하면 연결된 가계부 항목도 같은 저장으로 지운다', async () => {
    await usePotionSessionStore.getState().addEntry(30, 1_000_000, 0)
    const added = usePotionSessionStore.getState().entries[0]
    apiCalls.length = 0

    await usePotionSessionStore.getState().removeEntry(added.id)

    const saves = apiCalls.filter((call) => call.method === 'patchPotionSessionState')
    expect(saves).toHaveLength(1)
    expect(saves[0].args[0]).toEqual({
      removeSessionId: added.id,
      removeLedgerEntryId: added.ledgerEntryId
    })
    expect(usePotionSessionStore.getState().entries).toEqual([])
    expect(useLedgerStore.getState().entries).toEqual([existingLedger])
  })
})

describe('사냥 기록 지우기 되돌리기', () => {
  it('지운 사냥 기록과 연동 가계부 항목을 한 번에 되돌린다', async () => {
    const store = usePotionSessionStore.getState()
    await store.addEntry(60, 5_000_000, 0, 'char', undefined, '2026-10-03T12:00:00.000Z')
    const before = store.captureUndoSnapshot()
    await store.removeEntry(before.entries[0].id)
    const after = store.captureUndoSnapshot()
    expect(useLedgerStore.getState().entries).toEqual([existingLedger])

    expect(await store.restoreUndoSnapshot(before, after)).toBe(true)
    expect(usePotionSessionStore.getState().entries).toEqual(before.entries)
    expect(useLedgerStore.getState().entries).toEqual(before.ledgerEntries)
    const last = apiCalls.filter((call) => call.method === 'setPotionSessionState').at(-1)
    expect(last?.args).toEqual([before.entries, before.ledgerEntries])
  })

  it('그 사이 가계부가 바뀌었으면 그 변경은 두고 지운 사냥 기록만 되돌린다', async () => {
    const store = usePotionSessionStore.getState()
    await store.addEntry(60, 5_000_000, 0, 'char', undefined, '2026-10-03T12:00:00.000Z')
    const before = store.captureUndoSnapshot()
    await store.removeEntry(before.entries[0].id)
    const after = store.captureUndoSnapshot()
    await useLedgerStore.getState().addEntry('income', '기타', 1_000)

    expect(await store.restoreUndoSnapshot(before, after)).toBe(true)
    expect(usePotionSessionStore.getState().entries).toEqual(before.entries)
    const ledger = useLedgerStore.getState().entries
    expect(ledger).toHaveLength(before.ledgerEntries.length + 1)
    expect(ledger).toEqual(expect.arrayContaining(before.ledgerEntries))
    expect(ledger.some((entry) => entry.amount === 1_000)).toBe(true)
  })
})
