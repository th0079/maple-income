import type { BossPreset, Character, CharacterBossEntry } from './types'
import { getKstMonthlyStart, toKstMonthKey } from './kstTime'

/**
 * 예전 버전의 월간 보스 잠금 접미사. 지금은 수동 잠금을 manualLockMonth로 저장하고 접미사를 쓰지 않지만,
 * 예전 데이터(결산 기록, 백업·클라우드 파일)에는 남아 있을 수 있어 읽을 때 구분한다.
 * - 수동 잠금: `"<그 달 1일 00:00 KST ISO>#locked"` (잠금 버튼). 수익이 아니다.
 * - 자동 잠금: `"<실제 클리어 시각>#locked"` (이번 달 지난 주 클리어에 붙었음). 실제로 잡은 기록이므로 그 주의 수익이다.
 */
export const LOCK_SUFFIX = '#locked'

export function hasLockSuffix(value: string): boolean {
  return value.includes(LOCK_SUFFIX)
}

export function stripLockSuffix(value: string): string {
  return value.split('#')[0]
}

/**
 * 수동 잠금 값인지 판정한다. 뗀 시각이 그 달의 KST 월초와 정확히 같으면 수동 잠금이다.
 * 실제 클리어는 밀리초 단위 현재 시각으로 기록되므로 1일 00:00:00.000과 겹치지 않는다.
 */
export function isManualMonthlyLock(value: string): boolean {
  if (!hasLockSuffix(value)) return false
  const clearedAt = new Date(stripLockSuffix(value))
  if (Number.isNaN(clearedAt.getTime())) return false
  return getKstMonthlyStart(clearedAt).getTime() === clearedAt.getTime()
}

/** 수동 잠금이 기준 시각의 달에 걸려 있는지 */
export function isManualLockActive(
  entry: Pick<CharacterBossEntry, 'manualLockMonth'>,
  now: Date
): boolean {
  return !!entry.manualLockMonth && entry.manualLockMonth === toKstMonthKey(now)
}

/**
 * 예전 형식의 잠금 접미사를 없앤다.
 * - 수동 잠금 `"<월초>#locked"` → manualLockMonth(그 달)로 옮기고 clearedAt은 비운다.
 * - 자동 잠금 `"<실제 처치 시각>#locked"` → 접미사만 뗀다 (잠금 여부는 시각으로 판정된다).
 * - pending에 남은 지난 달 수동 잠금은 처치가 아니므로 지운다.
 * 바꿀 것이 없으면 같은 객체를 돌려준다.
 */
export function migrateLegacyLock<T extends CharacterBossEntry>(entry: T): T {
  const { clearedAt, pendingWeeklySnapshotClearedAt: pending } = entry
  const clearedHasSuffix = typeof clearedAt === 'string' && hasLockSuffix(clearedAt)
  const pendingHasSuffix = typeof pending === 'string' && hasLockSuffix(pending)
  if (!clearedHasSuffix && !pendingHasSuffix) return entry

  const next: T = { ...entry }
  if (clearedHasSuffix) {
    if (isManualMonthlyLock(clearedAt)) {
      next.manualLockMonth = toKstMonthKey(new Date(stripLockSuffix(clearedAt)))
      next.clearedAt = null
      next.isCleared = true
      next.clearState = 'locked'
    } else {
      next.clearedAt = stripLockSuffix(clearedAt)
    }
  }
  if (pendingHasSuffix) {
    next.pendingWeeklySnapshotClearedAt = isManualMonthlyLock(pending)
      ? null
      : stripLockSuffix(pending)
  }
  return next
}

/** 보스 목록 전체에 적용한다. 바뀐 것이 없으면 같은 배열을 돌려준다. */
export function migrateLegacyLocks<T extends CharacterBossEntry>(entries: T[]): T[] {
  let changed = false
  const next = entries.map((entry) => {
    const migrated = migrateLegacyLock(entry)
    if (migrated !== entry) changed = true
    return migrated
  })
  return changed ? next : entries
}

/** 캐릭터의 보스 목록과 수동 모드 백업까지 적용한다. 바뀐 것이 없으면 같은 배열을 돌려준다. */
export function migrateCharactersLegacyLocks(characters: Character[]): Character[] {
  let changed = false
  const next = characters.map((character) => {
    const bosses = migrateLegacyLocks(character.bosses)
    const backup = character.manualBossBackup
    const backupBosses = backup ? migrateLegacyLocks(backup.bosses) : undefined
    if (bosses === character.bosses && backupBosses === backup?.bosses) return character
    changed = true
    return {
      ...character,
      bosses,
      ...(backup && backupBosses && { manualBossBackup: { ...backup, bosses: backupBosses } })
    }
  })
  return changed ? next : characters
}

/** 보스 프리셋에 적용한다. 바뀐 것이 없으면 같은 배열을 돌려준다. */
export function migratePresetsLegacyLocks(presets: BossPreset[]): BossPreset[] {
  let changed = false
  const next = presets.map((preset) => {
    const bosses = migrateLegacyLocks(preset.bosses)
    if (bosses === preset.bosses) return preset
    changed = true
    return { ...preset, bosses }
  })
  return changed ? next : presets
}
