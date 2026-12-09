import type { PotionSessionState, PotionSessionStatePatch } from './types'

function applyById<T extends { id: string }>(
  list: readonly T[],
  upsert: T | undefined,
  removeId: string | undefined
): T[] {
  let next = removeId ? list.filter((item) => item.id !== removeId) : [...list]
  if (upsert) {
    const index = next.findIndex((item) => item.id === upsert.id)
    next = index === -1 ? [upsert, ...next] : next.map((item, i) => (i === index ? upsert : item))
  }
  return next
}

/** 저장된 최신 사냥 기록·가계부에 바뀐 항목만 반영한다 (다른 항목은 건드리지 않는다) */
export function applyPotionSessionPatch(
  current: PotionSessionState,
  patch: PotionSessionStatePatch
): PotionSessionState {
  return {
    potionSessionEntries: applyById(
      current.potionSessionEntries,
      patch.upsertSession,
      patch.removeSessionId
    ),
    ledgerEntries: applyById(
      current.ledgerEntries,
      patch.upsertLedgerEntry,
      patch.removeLedgerEntryId
    )
  }
}
