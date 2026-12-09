import { describe, expect, it } from 'vitest'
import type { LedgerEntry, PotionSessionEntry } from './types'
import { applyPotionSessionPatch } from './potionSessionPatch'

const session = (id: string, mesoEarned = 1): PotionSessionEntry => ({
  id,
  durationMinutes: 60,
  mesoEarned,
  solErdaFragmentCount: 0,
  date: '2026-10-06T03:00:00.000Z'
})
const ledger = (id: string, amount = 1): LedgerEntry =>
  ({
    id,
    type: 'income',
    category: '사냥',
    amount,
    date: '2026-10-06T03:00:00.000Z'
  }) as LedgerEntry

describe('applyPotionSessionPatch', () => {
  const current = {
    potionSessionEntries: [session('s1')],
    ledgerEntries: [ledger('other'), ledger('l1')]
  }

  it('새 항목은 맨 앞에 넣고 다른 항목은 그대로 둔다', () => {
    const next = applyPotionSessionPatch(current, {
      upsertSession: session('s2'),
      upsertLedgerEntry: ledger('l2')
    })
    expect(next.potionSessionEntries.map((entry) => entry.id)).toEqual(['s2', 's1'])
    expect(next.ledgerEntries.map((entry) => entry.id)).toEqual(['l2', 'other', 'l1'])
  })

  it('같은 id는 그 자리에서 바꾸고, 지울 id는 뺀다', () => {
    const updated = applyPotionSessionPatch(current, {
      upsertSession: session('s1', 9),
      upsertLedgerEntry: ledger('l1', 9)
    })
    expect(updated.potionSessionEntries).toEqual([session('s1', 9)])
    expect(updated.ledgerEntries.map((entry) => [entry.id, entry.amount])).toEqual([
      ['other', 1],
      ['l1', 9]
    ])

    const removed = applyPotionSessionPatch(current, {
      removeSessionId: 's1',
      removeLedgerEntryId: 'l1'
    })
    expect(removed.potionSessionEntries).toEqual([])
    expect(removed.ledgerEntries.map((entry) => entry.id)).toEqual(['other'])
  })
})
