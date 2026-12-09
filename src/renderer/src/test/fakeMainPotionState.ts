import type { LedgerEntry, PotionSessionState, PotionSessionStatePatch } from '@shared/types'
import { applyPotionSessionPatch } from '@shared/potionSessionPatch'
import { stubApi } from './fakeWindow'

/**
 * Main 저장소의 사냥 기록·가계부를 흉내 낸다 — `patchPotionSessionState`(바뀐 항목만 합쳐 저장)와
 * `setPotionSessionState`(되돌리기의 전체 저장)를 이 상태에 반영한다. 돌려준 객체로 저장된 값을 확인한다
 */
export function stubMainPotionState(initialLedger: LedgerEntry[] = []): PotionSessionState {
  const main: PotionSessionState = { potionSessionEntries: [], ledgerEntries: [...initialLedger] }
  stubApi('patchPotionSessionState', (patch) => {
    const next = applyPotionSessionPatch(main, patch as PotionSessionStatePatch)
    Object.assign(main, next)
    return next
  })
  stubApi('setPotionSessionState', (potionSessionEntries, ledgerEntries) => {
    Object.assign(main, { potionSessionEntries, ledgerEntries })
  })
  return main
}
