import {
  BOSS_MAP,
  CURRENT_SEASON_BOSS_NAME,
  LEGACY_SEASON_BOSS_NAME,
  normalizeSeasonBossPrices
} from './bossRegistry'
import type {
  BossPreset,
  Character,
  CharacterBossEntry,
  NotesData,
  SeasonBossPrices,
  WeeklyIncomeRecord
} from './types'

const LEGACY_SEASON_PREFIX = `${LEGACY_SEASON_BOSS_NAME}__`
const CURRENT_SEASON_PREFIX = `${CURRENT_SEASON_BOSS_NAME}__`

/** 예전 단일 시즌 보스 이름('시즌 보스')을 현재 시즌 보스 이름('메이린')으로 변환한다 */
export function migrateSeasonBossName(name: string): string {
  return name === LEGACY_SEASON_BOSS_NAME ? CURRENT_SEASON_BOSS_NAME : name
}

/** 예전 단일 시즌 보스 키('시즌 보스__노멀' 등)를 현재 시즌 보스 키('메이린__노멀' 등)로 변환한다 */
export function migrateSeasonBossKey(key: string): string {
  if (!key.startsWith(LEGACY_SEASON_PREFIX)) return key
  return `${CURRENT_SEASON_PREFIX}${key.slice(LEGACY_SEASON_PREFIX.length)}`
}

/** 같은 bossKey 두 엔트리 중 유지할 쪽을 고른다 (처치 기록이 있거나 더 최근 처치 시각을 우선) */
function pickPreferredEntry(
  existing: CharacterBossEntry,
  incoming: CharacterBossEntry
): CharacterBossEntry {
  const existingCleared = existing.isCleared || existing.clearState !== 'pending'
  const incomingCleared = incoming.isCleared || incoming.clearState !== 'pending'
  if (existingCleared !== incomingCleared) {
    return existingCleared ? existing : incoming
  }
  const existingAt = existing.clearedAt ?? ''
  const incomingAt = incoming.clearedAt ?? ''
  return incomingAt > existingAt ? incoming : existing
}

/**
 * 보스 목록의 예전 '시즌 보스' 키를 '메이린'으로 옮기고, 시즌 보스는 1인 고정·캐릭터당 1종만 남긴다.
 * 변환 결과가 기존 키와 겹치거나 시즌 보스가 2종 이상이면 처치 기록이 있는 쪽(같으면 더 최근 처치·앞선 항목)을 남긴다.
 * 바뀐 것이 없으면 원본 배열을 그대로 돌려준다.
 */
export function migrateCharacterBossEntries(entries: CharacterBossEntry[]): CharacterBossEntry[] {
  let changed = false
  const result: CharacterBossEntry[] = []
  const indexByKey = new Map<string, number>()
  let seasonalIdx: number | undefined

  for (const entry of entries) {
    const nextKey = migrateSeasonBossKey(entry.bossKey)
    const isSeasonal = BOSS_MAP.get(nextKey)?.resetType === 'seasonal'
    const nextPartySize = isSeasonal ? 1 : entry.partySize

    const migrated =
      nextKey !== entry.bossKey || nextPartySize !== entry.partySize
        ? { ...entry, bossKey: nextKey, partySize: nextPartySize }
        : entry

    if (migrated !== entry) changed = true

    if (isSeasonal) {
      if (seasonalIdx !== undefined) {
        changed = true
        result[seasonalIdx] = pickPreferredEntry(result[seasonalIdx], migrated)
      } else {
        seasonalIdx = result.length
        result.push(migrated)
      }
      continue
    }

    const existingIdx = indexByKey.get(migrated.bossKey)
    if (existingIdx !== undefined) {
      changed = true
      result[existingIdx] = pickPreferredEntry(result[existingIdx], migrated)
    } else {
      indexByKey.set(migrated.bossKey, result.length)
      result.push(migrated)
    }
  }

  return changed ? result : entries
}

/** 캐릭터의 보스 목록과 수동 모드 백업까지 변환한다. 바뀐 것이 없으면 원본 배열을 그대로 돌려준다. */
export function migrateCharactersSeasonBoss(characters: Character[]): Character[] {
  let changed = false
  const next = characters.map((character) => {
    const bosses = migrateCharacterBossEntries(character.bosses)
    const backup = character.manualBossBackup
    const backupBosses = backup ? migrateCharacterBossEntries(backup.bosses) : undefined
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

/** 저장된 보스 프리셋 목록의 예전 시즌 보스를 변환한다. 바뀐 것이 없으면 원본 배열을 그대로 돌려준다. */
export function migratePresetsSeasonBoss(presets: BossPreset[]): BossPreset[] {
  let changed = false
  const next = presets.map((preset) => {
    const bosses = migrateCharacterBossEntries(preset.bosses)
    if (bosses === preset.bosses) return preset
    changed = true
    return { ...preset, bosses }
  })
  return changed ? next : presets
}

/** 주간 결산 기록의 예전 시즌 보스 키를 '메이린'으로 변환한다 (과거 수익·인원 값은 그대로 둔다). */
export function migrateWeeklyRecordSeasonBoss(record: WeeklyIncomeRecord): WeeklyIncomeRecord {
  const bossIncomes = record.bossIncomes
  if (!bossIncomes || bossIncomes.length === 0) return record

  let changed = false
  const nextBossIncomes = bossIncomes.map((bi) => {
    const nextKey = migrateSeasonBossKey(bi.bossKey)
    if (nextKey === bi.bossKey) return bi
    changed = true
    return { ...bi, bossKey: nextKey }
  })

  return changed ? { ...record, bossIncomes: nextBossIncomes } : record
}

/** 결산 이력 전체의 예전 시즌 보스 키를 변환한다. 바뀐 주차 키를 함께 돌려준다. */
export function migrateIncomeHistorySeasonBoss(history: WeeklyIncomeRecord[]): {
  history: WeeklyIncomeRecord[]
  changedWeekKeys: string[]
} {
  const changedWeekKeys: string[] = []
  const nextHistory = history.map((record) => {
    const migrated = migrateWeeklyRecordSeasonBoss(record)
    if (migrated !== record) changedWeekKeys.push(record.weekKey)
    return migrated
  })
  return {
    history: changedWeekKeys.length > 0 ? nextHistory : history,
    changedWeekKeys
  }
}

/** 노트 데이터(클리어 타임·보스 파티)의 예전 '시즌 보스' 기록을 '메이린'으로 변환한다. */
export function migrateNotesDataSeasonBoss(notesData: NotesData): NotesData {
  let clearTimesChanged = false
  const nextClearTimes = notesData.bossClearTimes.map((record) => {
    const nextKey = migrateSeasonBossKey(record.bossKey)
    const nextName = migrateSeasonBossName(record.bossName)
    if (nextKey === record.bossKey && nextName === record.bossName) return record
    clearTimesChanged = true
    return { ...record, bossKey: nextKey, bossName: nextName }
  })

  let partiesChanged = false
  const nextParties = notesData.bossParties.map((party) => {
    const nextKey = migrateSeasonBossKey(party.bossKey)
    const nextName = migrateSeasonBossName(party.bossName)
    let partyBossesChanged = false
    const nextBosses = party.bosses?.map((boss) => {
      const bKey = migrateSeasonBossKey(boss.bossKey)
      const bName = migrateSeasonBossName(boss.bossName)
      if (bKey === boss.bossKey && bName === boss.bossName) return boss
      partyBossesChanged = true
      return { ...boss, bossKey: bKey, bossName: bName }
    })

    if (nextKey === party.bossKey && nextName === party.bossName && !partyBossesChanged) {
      return party
    }
    partiesChanged = true
    return {
      ...party,
      bossKey: nextKey,
      bossName: nextName,
      ...(nextBosses !== undefined && { bosses: nextBosses })
    }
  })

  if (!clearTimesChanged && !partiesChanged) return notesData
  return {
    ...notesData,
    bossClearTimes: clearTimesChanged ? nextClearTimes : notesData.bossClearTimes,
    bossParties: partiesChanged ? nextParties : notesData.bossParties
  }
}

/**
 * 예전 단일 시즌 보스 가격(`{ normal, hard }` 또는 `byBoss['시즌 보스']`)을 보스별 형식으로 변환한다.
 * 이미 변환됐거나 값이 없으면 원본을 그대로 돌려준다.
 */
export function migrateSeasonBossPricesSetting(
  prices: SeasonBossPrices | undefined
): SeasonBossPrices | undefined {
  if (!prices) return prices
  const hasLegacyTopLevel = prices.normal !== undefined || prices.hard !== undefined
  const hasLegacyByBossKey = Boolean(prices.byBoss && LEGACY_SEASON_BOSS_NAME in prices.byBoss)
  if (!hasLegacyTopLevel && !hasLegacyByBossKey) return prices
  return normalizeSeasonBossPrices(prices)
}
