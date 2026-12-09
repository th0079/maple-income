import type { BossTemplate, CharacterBossEntry } from '@shared/types'
import { migrateCharacterBossEntries, migrateSeasonBossKey } from '@shared/seasonBossMigration'

type BossTemplateLookup = (key: string) => Pick<BossTemplate, 'name' | 'resetType'> | undefined

function pendingEntry(bossKey: string, partySize: number): CharacterBossEntry {
  return { bossKey, partySize, isCleared: false, clearedAt: null, clearState: 'pending' }
}

/**
 * 같은 보스의 다른 난이도인지 — 이름과 초기화 주기가 모두 같아야 한다.
 * 자쿰·매그너스처럼 일간 난이도와 주간 난이도가 따로 있는 보스는 서로 다른 보스로 본다
 */
export function isSameBossOtherDifficulty(
  left: string,
  right: string,
  templateOf: BossTemplateLookup
): boolean {
  if (left === right) return false
  const a = templateOf(left)
  const b = templateOf(right)
  return !!a && !!b && a.name === b.name && a.resetType === b.resetType
}

/**
 * 같은 선택 자리를 차지하는 다른 보스인지 — 같은 보스·주기의 다른 난이도이거나,
 * 시즌 보스끼리(캐릭터당 1종만 선택 가능)면 같은 자리로 본다.
 */
export function isSameBossSlot(
  left: string,
  right: string,
  templateOf: BossTemplateLookup
): boolean {
  if (left === right) return false
  const a = templateOf(left)
  const b = templateOf(right)
  if (!a || !b) return false
  if (a.resetType === 'seasonal' && b.resetType === 'seasonal') return true
  return a.name === b.name && a.resetType === b.resetType
}

/**
 * 한 보스의 난이도를 바꾼다 (보스 설정 창·보스 체크 목록 공용). 같은 자리에서 보스 키와 파티 인원만 바꾸고
 * 처치 상태는 새 난이도 기준으로 처음부터(pending) — 일간 보스의 이번 주 처치 날짜는 그대로 둔다
 */
export function changeBossDifficulty(
  entries: readonly CharacterBossEntry[],
  fromKey: string,
  nextKey: string,
  nextPartySize: number
): CharacterBossEntry[] {
  return entries.map((entry) =>
    entry.bossKey !== fromKey
      ? entry
      : {
          ...entry,
          bossKey: nextKey,
          partySize: nextPartySize,
          isCleared: false,
          clearedAt: null,
          pendingWeeklySnapshotClearedAt: null,
          clearState: 'pending'
        }
  )
}

/**
 * 보스 설정 창에서 보스·난이도 하나를 고르거나 해제한다. 이미 고른 키면 해제, 같은 자리 보스
 * (같은 이름·주기의 다른 난이도, 또는 다른 시즌 보스)가 있으면 그 자리에서 교체하고
 * (파티 인원은 새 보스 최대 인원 안으로), 없으면 새로 넣는다
 */
export function toggleBossSelection(
  entries: readonly CharacterBossEntry[],
  key: string,
  templateOf: BossTemplateLookup,
  maxPartySizeOf: (key: string) => number
): CharacterBossEntry[] {
  if (entries.some((entry) => entry.bossKey === key)) {
    return entries.filter((entry) => entry.bossKey !== key)
  }
  const sibling = entries.find((entry) => isSameBossSlot(entry.bossKey, key, templateOf))
  if (sibling) {
    const partySize = Math.max(1, Math.min(sibling.partySize, maxPartySizeOf(key)))
    const replaced = changeBossDifficulty(entries, sibling.bossKey, key, partySize)
    // 같은 자리 보스가 중복으로 남아 있던 데이터라도 1개만 남긴다
    return replaced.filter(
      (entry) => entry.bossKey === key || !isSameBossSlot(entry.bossKey, key, templateOf)
    )
  }
  return [...entries, pendingEntry(key, 1)]
}

/** 프리셋에 남기는 보스 설정 — 캐릭터마다 다른 진행 칸(처치·잠금·일간 날짜)은 넣지 않는다 */
export function toPresetBosses(entries: readonly CharacterBossEntry[]): CharacterBossEntry[] {
  return entries.map((entry) => pendingEntry(entry.bossKey, entry.partySize))
}

/**
 * 저장한 프리셋을 지금 보스 목록에 적용한다: 보스 구성·파티 인원은 프리셋대로, 이미 있던 보스는 그 캐릭터의
 * 처치 상태를 그대로 둔다 (옛 프리셋에 남은 다른 캐릭터의 처치·잠금은 무시).
 * 시즌 보스 1종 선택·1인 고정 및 보스별 최대 파티 인원 상한을 함께 보장한다.
 */
export function applySavedPreset(
  base: readonly CharacterBossEntry[],
  presetBosses: readonly CharacterBossEntry[],
  maxPartySizeOf?: (key: string) => number
): CharacterBossEntry[] {
  const existing = new Map(
    migrateCharacterBossEntries([...base]).map((entry) => [
      migrateSeasonBossKey(entry.bossKey),
      entry
    ])
  )
  const normalizedPreset = migrateCharacterBossEntries([...presetBosses])
  return normalizedPreset.map((boss) => {
    const partySize = maxPartySizeOf
      ? Math.max(1, Math.min(boss.partySize, maxPartySizeOf(boss.bossKey)))
      : boss.partySize
    const same = existing.get(boss.bossKey)
    return same ? { ...same, partySize } : pendingEntry(boss.bossKey, partySize)
  })
}

/**
 * 보스 설정 창을 저장할 때 창의 편집(보스 선택·파티 인원)을 저장 직전의 최신 보스 목록에 합친다.
 * 처치 상태는 최신 값을 쓴다 (창이 열린 동안 들어온 스케줄러 동기화·처치 체크를 덮지 않게).
 * 자동 모드면 보스 구성은 스케줄러가 정하므로 최신 목록을 두고 파티 인원만 반영한다
 */
export function mergeEditedBosses(
  latest: readonly CharacterBossEntry[],
  edited: readonly CharacterBossEntry[],
  autoMode: boolean
): CharacterBossEntry[] {
  const latestByKey = new Map(latest.map((entry) => [entry.bossKey, entry]))
  if (autoMode) {
    const editedByKey = new Map(edited.map((entry) => [entry.bossKey, entry]))
    return latest.map((entry) => {
      const partySize = editedByKey.get(entry.bossKey)?.partySize
      return partySize === undefined ? entry : { ...entry, partySize }
    })
  }
  return edited.map((entry) => {
    const current = latestByKey.get(entry.bossKey)
    return current ? { ...current, partySize: entry.partySize } : entry
  })
}
