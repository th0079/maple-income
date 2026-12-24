import { v4 as uuidv4 } from 'uuid'
import { create } from 'zustand'
import type {
  BossClearState,
  BossTrackingMode,
  Character,
  CharacterBasicResponse,
  CharacterBossEntry,
  CharacterLookupResponse,
  CharacterManualBossBackup,
  SchedulerCharacterStateResponse
} from '@shared/types'
import {
  computeResetStatus,
  getEntryClearState,
  getCurrentWeekKey,
  getKstDailyStart,
  getKstWeeklyStart,
  isInCurrentMonthKst,
  isInCurrentWeekKst,
  isDateInCurrentWeekKst,
  toKstDateStr,
  nowIso,
  getNow
} from '../utils/resetTracker'
import { BOSS_MAP, getMaxPartySize } from '../utils/bossData'
import { DAY_MS, toKstMonthKey } from '@shared/kstTime'
import {
  isManualLockActive,
  isManualMonthlyLock,
  migrateLegacyLock,
  stripLockSuffix
} from '@shared/bossLock'
import { migrateCharacterBossEntries } from '@shared/seasonBossMigration'
import { mapSchedulerBossesToEntries } from '../utils/schedulerBossMapper'
import { nexonApi, storeApi } from '../services/bridge'
import { fetchZeroLook } from '../services/zeroLookService'
import { useDropStore } from './dropStore'
import { useNoticeStore } from './noticeStore'
import { useResetNoticeStore } from './resetNoticeStore'
import { isNeverReset } from '../utils/resetNotice'
import { setCharacterWorlds } from './characterWorlds'
import { reportQuestAction } from './progressStore'
import {
  hasNewBossClear,
  hasNewWeeklyFullClear,
  hasNoBossLeftToClear
} from '../utils/questTriggers'
import { DataNotLoadedError, assertLoaded } from './storeGuards'
import { reportError, reportPersistError } from '../utils/errorReporting'
import {
  appendPreviousWorld,
  isWorldLeapOf,
  mergePreviousOcids,
  type LineageFields
} from '../utils/characterLineage'
import { findRankingIdentity } from '../services/characterHistoryService'
import { todayKST } from '../utils/kstDate'
import { findNewPeakCombatPower } from '../utils/peakCombatPower'
import { userErrorMessage } from '../utils/ipcErrorMessage'
import { needsBossSync } from '../utils/autoRefresh'

function normalizeBossEntry(entry: CharacterBossEntry): CharacterBossEntry {
  // 예전 형식의 잠금 접미사(#locked)는 manualLockMonth로 옮긴다
  const migrated = migrateLegacyLock(entry)
  const template = BOSS_MAP.get(migrated.bossKey)
  const maxParty = template ? getMaxPartySize(template.name, template.difficulty) : 6
  const partySize = Math.max(1, Math.min(migrated.partySize ?? 1, maxParty))
  // 판정은 처치 시각과 수동 잠금 월로 하고, isCleared·clearState는 그 결과를 저장해 두는 값이다
  const clearState: BossClearState = template
    ? getEntryClearState(migrated, template.resetType)
    : (migrated.clearState ?? (migrated.isCleared ? 'cleared' : 'pending'))
  return {
    ...migrated,
    partySize,
    pendingWeeklySnapshotClearedAt: migrated.pendingWeeklySnapshotClearedAt ?? null,
    weeklyDailyClearedDates: Array.isArray(migrated.weeklyDailyClearedDates)
      ? migrated.weeklyDailyClearedDates
      : [],
    manualLockMonth: migrated.manualLockMonth ?? null,
    isCleared: clearState !== 'pending',
    clearState
  }
}

function cleanBossEntries(entries: CharacterBossEntry[]): CharacterBossEntry[] {
  return migrateCharacterBossEntries(entries)
    .filter((entry) => BOSS_MAP.has(entry.bossKey))
    .map((entry) => normalizeBossEntry(entry))
}

function updateDailyClearedDates(
  currentDates: string[] | undefined,
  cleared: boolean,
  nowIsoStr: string
): string[] {
  const nowDate = new Date(nowIsoStr)
  const todayStr = toKstDateStr(nowDate)
  const validDates = (currentDates ?? []).filter((d) => isDateInCurrentWeekKst(d, nowDate))
  const set = new Set(validDates)

  if (cleared) {
    set.add(todayStr)
  } else {
    set.delete(todayStr)
  }

  return Array.from(set).sort()
}

function toPending(entry: CharacterBossEntry): CharacterBossEntry {
  return {
    ...entry,
    isCleared: false,
    clearedAt: null,
    pendingWeeklySnapshotClearedAt: null,
    weeklyDailyClearedDates: entry.weeklyDailyClearedDates ?? [],
    clearState: 'pending'
  }
}

/**
 * 월간 보스를 처치 가능(pending)으로 되돌리거나 새로 처치할 때 주간 결산용으로 남길 지난 처치 시각.
 * 달이 주 중간에 바뀌면 지난 달 처치가 이번 주 결산에 아직 필요하다. 지난 달 clearedAt은 옮겨 두고, 이미 옮겨 둔
 * 값은 월간 초기화가 두 번 적용되거나 그 뒤 일간 초기화·새 처치가 와도 지우지 않는다.
 * 주간 초기화 때 Main이 비우며, 결산은 주차로 걸러 세므로 지난 주 값이 남아도 잘못 세지 않는다.
 */
function previousMonthClearToKeep(entry: CharacterBossEntry): string | null {
  const { clearedAt } = entry
  if (clearedAt && !isManualMonthlyLock(clearedAt) && !isInCurrentMonthKst(clearedAt)) {
    return clearedAt
  }
  return entry.pendingWeeklySnapshotClearedAt ?? null
}

function updateCharacterById(
  characters: Character[],
  characterId: string,
  updater: (character: Character) => Character
): Character[] {
  return characters.map((character) =>
    character.id === characterId ? updater(character) : character
  )
}

function updateCharacterBosses(
  character: Character,
  updater: (entry: CharacterBossEntry) => CharacterBossEntry
): Character {
  return {
    ...character,
    bosses: character.bosses.map(updater)
  }
}

const MAX_TIMEOUT_MS = 24 * 60 * 60 * 1000
const RENDERER_APPLIES_WEEKLY_RESET = false

let resetTimerId: ReturnType<typeof setTimeout> | null = null

function getNextResetCheckMs(): number {
  const now = getNow()
  // 다음 KST 자정 (OS 시간대와 무관)
  const nextDailyReset = new Date(getKstDailyStart(now).getTime() + DAY_MS)
  const nextWeeklyReset = new Date(getKstWeeklyStart(now).getTime() + 7 * 24 * 60 * 60 * 1000)
  const nextReset = new Date(Math.min(nextDailyReset.getTime(), nextWeeklyReset.getTime()))
  return Math.max(0, nextReset.getTime() - now.getTime())
}

function scheduleResetCheck(): void {
  if (resetTimerId !== null) {
    clearTimeout(resetTimerId)
    resetTimerId = null
  }

  const msUntilReset = getNextResetCheckMs()

  if (msUntilReset <= MAX_TIMEOUT_MS) {
    resetTimerId = setTimeout(async () => {
      resetTimerId = null
      // 저장이 실패해도 다음 초기화 확인은 다시 잡는다 (실패한 초기화는 다음 확인·다시 불러오기 때 다시 적용된다)
      try {
        await useCharacterStore.getState().applyResets()
      } catch (error) {
        console.error('[characterStore] 초기화 적용 실패:', error)
      }
      scheduleResetCheck()
    }, msUntilReset)
    return
  }

  resetTimerId = setTimeout(() => {
    resetTimerId = null
    scheduleResetCheck()
  }, MAX_TIMEOUT_MS)
}

/**
 * @param weeklySettlementPending 주간 경계를 넘었는데 Main이 아직 결산하지 않았으면 true —
 *   지난주 일간 보스 날짜는 결산에 필요하므로 지우지 않는다 (결산 뒤 Main이 비운다)
 */
function resetBossEntry(
  entry: CharacterBossEntry,
  weeklySettlementPending = false
): CharacterBossEntry {
  entry = migrateLegacyLock(entry)
  const template = BOSS_MAP.get(entry.bossKey)
  if (!template) return normalizeBossEntry(entry)

  if (
    (template.resetType === 'weekly' || template.resetType === 'seasonal') &&
    !RENDERER_APPLIES_WEEKLY_RESET
  ) {
    return normalizeBossEntry(entry)
  }

  if (template.resetType === 'monthly') {
    // 수동 잠금은 잠근 달 동안만 유지하고, 달이 바뀌면 풀린다
    if (entry.manualLockMonth) {
      if (isManualLockActive(entry, getNow())) return normalizeBossEntry(entry)
      return toPending({ ...entry, manualLockMonth: null })
    }
    // 이번 달에 이미 잡은 기록은 월간 초기화로 지우지 않는다. 이번 주면 cleared, 지난 주면 locked이며
    // 판정은 처치 시각으로 하므로 clearedAt에 잠금 접미사를 붙이지 않는다
    const rawClearedAt = entry.clearedAt || entry.pendingWeeklySnapshotClearedAt
    if (rawClearedAt && isInCurrentMonthKst(rawClearedAt)) {
      const clearedAt = stripLockSuffix(rawClearedAt)
      const pending = entry.pendingWeeklySnapshotClearedAt
      return {
        ...entry,
        isCleared: true,
        clearState: isInCurrentWeekKst(clearedAt) ? 'cleared' : 'locked',
        clearedAt,
        // 달이 주 중간에 바뀌었다면 지난 달 마지막 처치(pending)는 이번 주 결산에 아직 필요하다
        pendingWeeklySnapshotClearedAt:
          pending && pending !== rawClearedAt && isInCurrentWeekKst(pending) ? pending : null
      }
    }
  }

  // 일간 보스: 현재 주차의 클리어 날짜 목록 보존 및 자정 리셋 처리
  if (template.resetType === 'daily') {
    const nowDate = getNow()
    const currentWeekDates = weeklySettlementPending
      ? (entry.weeklyDailyClearedDates ?? [])
      : (entry.weeklyDailyClearedDates ?? []).filter((d) => isDateInCurrentWeekKst(d, nowDate))
    const clearState = getEntryClearState(entry, template.resetType)
    if (clearState === 'pending') {
      return {
        ...toPending(entry),
        weeklyDailyClearedDates: currentWeekDates
      }
    }
    return {
      ...entry,
      isCleared: true,
      clearState: 'cleared',
      weeklyDailyClearedDates: currentWeekDates
    }
  }

  const clearState = getEntryClearState(entry, template.resetType)
  if (clearState === 'pending') {
    if (template.resetType === 'monthly') {
      return {
        ...toPending(entry),
        pendingWeeklySnapshotClearedAt: previousMonthClearToKeep(entry)
      }
    }
    return toPending(entry)
  }

  if (clearState === 'locked') {
    return { ...entry, isCleared: true, pendingWeeklySnapshotClearedAt: null, clearState: 'locked' }
  }

  return { ...entry, isCleared: true, pendingWeeklySnapshotClearedAt: null, clearState: 'cleared' }
}

function toggleBossClearState(entry: CharacterBossEntry, now: string): CharacterBossEntry {
  const template = BOSS_MAP.get(entry.bossKey)
  if (!template) return entry

  const clearState = getEntryClearState(entry, template.resetType)
  if (clearState === 'locked') return { ...entry, isCleared: true, clearState: 'locked' }

  const isCleared = clearState === 'pending'
  const nextWeeklyDailyClearedDates =
    template.resetType === 'daily'
      ? updateDailyClearedDates(entry.weeklyDailyClearedDates, isCleared, now)
      : entry.weeklyDailyClearedDates

  return {
    ...entry,
    isCleared,
    clearedAt: isCleared ? now : null,
    // 월간 초기화가 적용되기 전에 새 달 처치를 눌러도 지난 달 처치는 이번 주 결산용으로 남긴다
    pendingWeeklySnapshotClearedAt:
      isCleared && template.resetType === 'monthly'
        ? previousMonthClearToKeep(entry)
        : (entry.pendingWeeklySnapshotClearedAt ?? null),
    weeklyDailyClearedDates: nextWeeklyDailyClearedDates,
    clearState: isCleared ? 'cleared' : 'pending'
  }
}

function toggleBossLockState(entry: CharacterBossEntry): CharacterBossEntry {
  const template = BOSS_MAP.get(entry.bossKey)
  if (!template || template.resetType !== 'monthly') return entry

  const clearState = getEntryClearState(entry, template.resetType)
  if (clearState === 'locked') {
    return {
      ...entry,
      isCleared: false,
      clearedAt: null,
      pendingWeeklySnapshotClearedAt: null,
      manualLockMonth: null,
      clearState: 'pending'
    }
  }

  // 수동 잠금: 이번 달은 처치한 것으로 보되 수익에서는 뺀다 (clearedAt을 비워 결산에 잡히지 않는다)
  return {
    ...entry,
    isCleared: true,
    clearedAt: null,
    pendingWeeklySnapshotClearedAt: null,
    manualLockMonth: toKstMonthKey(getNow()),
    clearState: 'locked'
  }
}

function setBossClearState(
  entry: CharacterBossEntry,
  cleared: boolean,
  now: string
): CharacterBossEntry {
  const template = BOSS_MAP.get(entry.bossKey)
  if (!template) return entry

  const clearState = getEntryClearState(entry, template.resetType)
  if (clearState === 'locked') {
    return {
      ...entry,
      isCleared: true,
      clearState: 'locked'
    }
  }

  const nextWeeklyDailyClearedDates =
    template.resetType === 'daily'
      ? updateDailyClearedDates(entry.weeklyDailyClearedDates, cleared, now)
      : entry.weeklyDailyClearedDates

  return {
    ...entry,
    isCleared: cleared,
    clearedAt: cleared ? now : null,
    pendingWeeklySnapshotClearedAt:
      cleared && template.resetType === 'monthly'
        ? previousMonthClearToKeep(entry)
        : (entry.pendingWeeklySnapshotClearedAt ?? null),
    weeklyDailyClearedDates: nextWeeklyDailyClearedDates,
    clearState: cleared ? 'cleared' : 'pending'
  }
}

function resetManualBackupOnWeeklyReset(
  backup: CharacterManualBossBackup | null | undefined,
  currentWeekKey: string
): CharacterManualBossBackup | null {
  if (!backup) return null
  return {
    weekKey: currentWeekKey,
    savedAt: nowIso(),
    bosses: backup.bosses.map((entry) => {
      const template = BOSS_MAP.get(entry.bossKey)
      if (!template || template.resetType === 'weekly' || template.resetType === 'seasonal') {
        return {
          ...entry,
          isCleared: false,
          clearedAt: null,
          pendingWeeklySnapshotClearedAt: null,
          clearState: 'pending'
        }
      }
      return entry
    })
  }
}

/**
 * 수동 백업을 복원할 때 같은 보스는 지금 남아 있는 이번 주기 처치 기록을 이어받는다
 * (주간·시즌은 이번 주 처치, 월간은 이번 달 처치·잠금, 일간은 이번 주 처치 날짜).
 * 백업은 자동으로 바꾸던 때의 상태라 그 뒤 자동 모드에서 기록된 처치가 빠져 있어, 그대로 복원하면 이번 주 수익에서 빠진다.
 * 월간 보스는 처치 시각이 사라지면 다시 자동으로 바꿀 때 스케줄러의 처치 표시(처치 시각 없음)가 이번 주 처치로 잡혀
 * 잠금이 처치로 바뀌고 수익이 중복된다.
 */
function keepCurrentClears(
  backupBosses: CharacterBossEntry[],
  currentBosses: CharacterBossEntry[]
): CharacterBossEntry[] {
  const now = getNow()
  const currentByKey = new Map(currentBosses.map((entry) => [entry.bossKey, entry]))
  return backupBosses.map((entry) => {
    const template = BOSS_MAP.get(entry.bossKey)
    const current = currentByKey.get(entry.bossKey)
    if (!template || !current) return entry

    // 달이 주 중간에 바뀌었을 때 이번 주 결산에 필요한 지난 달 처치도 함께 잇는다
    const pendingWeeklySnapshotClearedAt =
      current.pendingWeeklySnapshotClearedAt ?? entry.pendingWeeklySnapshotClearedAt ?? null
    const next: CharacterBossEntry =
      getEntryClearState(current, template.resetType, now) === 'pending'
        ? { ...entry, pendingWeeklySnapshotClearedAt }
        : {
            ...entry,
            isCleared: current.isCleared,
            clearedAt: current.clearedAt,
            pendingWeeklySnapshotClearedAt,
            clearState: current.clearState,
            manualLockMonth: current.manualLockMonth ?? null
          }
    if (template.resetType !== 'daily') return next

    // 일간 보스는 날짜마다 따로 세므로 양쪽의 이번 주 처치 날짜를 합친다
    const dates = new Set(
      [...(entry.weeklyDailyClearedDates ?? []), ...(current.weeklyDailyClearedDates ?? [])].filter(
        (date) => isDateInCurrentWeekKst(date, now)
      )
    )
    return { ...next, weeklyDailyClearedDates: Array.from(dates).sort() }
  })
}

function restoreManualBosses(
  backup: CharacterManualBossBackup | null | undefined,
  currentWeekKey: string,
  currentBosses: CharacterBossEntry[]
): CharacterBossEntry[] {
  if (!backup || !backup.bosses || backup.bosses.length === 0) {
    return cleanBossEntries(currentBosses)
  }

  // 예전 '시즌 보스' 백업 키를 먼저 현재 보스 키('메이린')로 맞춘 뒤 주간 리셋·처치 이월을 수행한다
  const migratedBackupBosses = migrateCharacterBossEntries(backup.bosses)
  const migratedCurrentBosses = migrateCharacterBossEntries(currentBosses)

  // 주간 초기화 전: 백업된 상태 그대로, 주간 초기화 후: 보스 목록과 파티원 수는 유지하되 주간 보스는 pending으로 리셋
  const backupBosses =
    backup.weekKey === currentWeekKey
      ? migratedBackupBosses
      : migratedBackupBosses.map((entry): CharacterBossEntry => {
          const template = BOSS_MAP.get(entry.bossKey)
          if (!template || template.resetType === 'weekly' || template.resetType === 'seasonal') {
            return {
              ...entry,
              isCleared: false,
              clearedAt: null,
              pendingWeeklySnapshotClearedAt: null,
              clearState: 'pending'
            }
          }
          return entry
        })

  // 리셋한 뒤에 지금의 이번 주기 처치 기록을 얹는다 (먼저 얹으면 이번 주 처치가 리셋으로 지워진다)
  return cleanBossEntries(keepCurrentClears(backupBosses, migratedCurrentBosses))
}

/** 캐릭터 추가 결과 (merged = 이미 등록된 캐릭터를 최신 정보로 갱신) */
export interface AddCharacterResult {
  status: 'added' | 'merged'
  /** merged일 때 갱신 전 이름 (닉네임이 바뀐 경우 안내용) */
  previousName: string | null
}

export interface SchedulerSyncResult {
  syncedCount: number
  failedCount: number
  totalCount: number
}

export interface RefreshCharactersResult {
  updatedCount: number
  failedCount: number
  /** 함께 실행한 자동 모드 스케줄러 동기화 결과 */
  scheduler: SchedulerSyncResult
}

const EMPTY_REFRESH_RESULT: RefreshCharactersResult = {
  updatedCount: 0,
  failedCount: 0,
  scheduler: { syncedCount: 0, failedCount: 0, totalCount: 0 }
}

interface CharacterState {
  characters: Character[]
  loaded: boolean
  isRefreshingCharacters: boolean
  isSyncingSchedulers: boolean
  /** 마지막으로 refreshCharacters를 마친 시각(ms, 실제 시각) — 자동 갱신 주기를 잰다 */
  lastRefreshedAt: number | null
  /** 마지막으로 자동 모드 스케줄러 동기화를 시작한 시각(ms, 실제 시각) — 남은 보스 확인 주기를 잰다 */
  lastSchedulersSyncedAt: number | null
  load: () => Promise<void>
  persist: () => Promise<void>
  addCharacter: (char: Omit<Character, 'id' | 'bosses'>) => AddCharacterResult
  /** 캐릭터 기본 정보 갱신 + 자동 모드 캐릭터 스케줄러 동기화 (대시보드 [새로고침·동기화], 앱 시작 시) */
  refreshCharacters: () => Promise<RefreshCharactersResult>
  /** 고른 캐릭터의 기본 정보(레벨·길드 등)만 갱신 (스케줄러 컨텐츠 [새로고침]) */
  refreshCharacterBasics: (
    characterIds: readonly string[]
  ) => Promise<Omit<RefreshCharactersResult, 'scheduler'>>
  /** 리프 전 ocid를 캐릭터에 이어 둔다 (캐릭터 히스토리가 리프 전 기록을 찾을 때 쓴다) */
  linkPreviousOcids: (characterId: string, ocids: string[]) => void
  /** 본 전투력 중 지금 최고보다 높은 것이 있으면 최고 전투력을 올린다 */
  recordPeakCombatPower: (
    characterId: string,
    candidates: readonly { value: number | null | undefined; dateKey: string }[]
  ) => void
  removeCharacter: (id: string) => void
  setBosses: (characterId: string, bosses: CharacterBossEntry[]) => void
  setPartySize: (characterId: string, bossKey: string, partySize: number) => void
  toggleClear: (characterId: string, bossKey: string) => void
  toggleBossLock: (characterId: string, bossKey: string) => void
  setAllCleared: (characterId: string, cleared: boolean) => void
  setResetTypeCleared: (
    characterId: string,
    resetType: 'daily' | 'weekly' | 'monthly',
    cleared: boolean
  ) => void
  reorderCharacters: (fromIndex: number, toIndex: number) => void
  applyResets: () => Promise<void>
  setBossTrackingMode: (
    characterId: string,
    mode: BossTrackingMode
  ) => Promise<{ success: boolean; error?: string }>
  /** saveOnlyChanges: 보스 기록이 그대로면 동기화 시각만 화면에 반영하고 저장하지 않는다 */
  syncCharacterScheduler: (
    characterId: string,
    options?: { saveOnlyChanges?: boolean }
  ) => Promise<{ success: boolean; error?: string }>
  syncAllAutoSchedulers: () => Promise<SchedulerSyncResult>
  /** 자동 모드 중 보스가 남은 캐릭터만 동기화한다 (자동 갱신이 전체 갱신 사이에 자주 부른다) */
  syncPendingSchedulers: () => Promise<SchedulerSyncResult>
}

/**
 * 같은 캐릭터인지 판정한다
 * - 닉네임 변경으로 이름이 바뀌어도 ocid는 유지되므로 ocid를 먼저 본다
 *   (월드 리프는 ocid가 새로 발급되므로 isWorldLeapOf로 따로 잇는다)
 * - ocid를 모르던 예전 기록은 이름으로만 맞춰 보고, 이때 ocid를 채운다
 */
function isSameCharacter(existing: Character, incoming: Omit<Character, 'id' | 'bosses'>): boolean {
  if (existing.ocid && incoming.ocid) return existing.ocid === incoming.ocid
  return !existing.ocid && existing.name === incoming.name
}

/**
 * ocid가 바뀌면(월드 리프) 이전 ocid를 previousOcids에, 떠난 월드를 previousWorlds에 남긴다.
 * ocid를 모르던 예전 기록에 ocid를 채우는 것은 리프가 아니다
 */
function withOcid(
  character: Character,
  nextOcid: string | null,
  nextWorldName: string | null,
  /** 떠난 월드 (월드를 잃은 기록은 랭킹에서 되찾은 월드) */
  leftWorldName: string | null = character.worldName
): Character {
  if (!nextOcid || nextOcid === character.ocid) return character
  const previousWorlds = character.ocid
    ? appendPreviousWorld(
        { ...character, worldName: leftWorldName },
        nextWorldName,
        getNow().toISOString()
      )
    : character.previousWorlds
  return {
    ...character,
    ocid: nextOcid,
    previousOcids: mergePreviousOcids(nextOcid, character.previousOcids, [character.ocid]),
    ...(previousWorlds && { previousWorlds })
  }
}

function setCharactersAndPersist(
  set: (
    partial:
      | CharacterState
      | Partial<CharacterState>
      | ((state: CharacterState) => CharacterState | Partial<CharacterState>),
    replace?: false
  ) => void,
  get: () => CharacterState,
  updater: (characters: Character[]) => Character[]
): void {
  // 불러오기 전에는 바꾸지 않는다 (빈 목록으로 저장하면 기존 캐릭터를 덮어 지운다)
  if (!get().loaded) {
    reportError('characterStore', new DataNotLoadedError())
    return
  }
  set((state) => ({
    characters: updater(state.characters)
  }))
  get().persist().catch(reportPersistError)
}

/** 제로 이미지를 받는 중인 캐릭터 (새로고침이 겹쳐도 한 번만 찾는다) */
const loadingZeroLooks = new Set<string>()

/** 제로의 알파·베타 이미지를 뒤편에서 받아 저장한다 (제로가 아니면 아무것도 하지 않는다) */
async function refreshZeroLooks(
  set: Parameters<typeof setCharactersAndPersist>[0],
  get: () => CharacterState,
  characterIds: readonly string[]
): Promise<void> {
  const find = (id: string): Character | undefined =>
    get().characters.find((character) => character.id === id)
  const ids = characterIds.filter((id) => !loadingZeroLooks.has(id))
  ids.forEach((id) => loadingZeroLooks.add(id))
  for (const id of ids) {
    let avatarUrl: string | null | undefined
    try {
      // 받는 동안 새로고침이 겹쳐 이미지가 또 바뀌었으면 그 이미지로 한 번 더 맞춘다
      while (find(id) && find(id)?.avatarUrl !== avatarUrl) {
        const target = find(id) as Character
        avatarUrl = target.avatarUrl
        const zeroLook = await fetchZeroLook(target)
        if (!zeroLook || !find(id)) break
        setCharactersAndPersist(set, get, (characters) =>
          updateCharacterById(characters, id, (character) => ({ ...character, zeroLook }))
        )
      }
    } finally {
      loadingZeroLooks.delete(id)
    }
  }
}

/** 고른 캐릭터들의 스케줄러를 함께 동기화한다 (이미 동기화 중이거나 대상이 없으면 하지 않는다) */
async function syncSchedulers(
  set: (partial: Partial<CharacterState>) => void,
  get: () => CharacterState,
  targets: readonly Character[],
  options?: { saveOnlyChanges?: boolean }
): Promise<SchedulerSyncResult> {
  if (get().isSyncingSchedulers || targets.length === 0) {
    return { syncedCount: 0, failedCount: 0, totalCount: 0 }
  }

  set({ isSyncingSchedulers: true, lastSchedulersSyncedAt: Date.now() })
  try {
    const results = await Promise.allSettled(
      targets.map((c) => get().syncCharacterScheduler(c.id, options))
    )

    let syncedCount = 0
    let failedCount = 0
    for (const res of results) {
      if (res.status === 'fulfilled' && res.value.success) {
        syncedCount += 1
      } else {
        failedCount += 1
      }
    }

    return { syncedCount, failedCount, totalCount: targets.length }
  } finally {
    set({ isSyncingSchedulers: false })
  }
}

async function migrateGuildNames(
  characters: Character[],
  set: (
    partial:
      | CharacterState
      | Partial<CharacterState>
      | ((state: CharacterState) => CharacterState | Partial<CharacterState>),
    replace?: false
  ) => void,
  get: () => CharacterState
): Promise<void> {
  const needsMigration = characters.filter(
    (character) => character.ocid && !('guildName' in character)
  )
  if (needsMigration.length === 0) return

  try {
    const updated = await Promise.allSettled(
      needsMigration.map(async (character) => {
        const basic = (await nexonApi.lookupCharacter(character.name)) as {
          character_guild_name?: string
        }
        return { id: character.id, guildName: basic.character_guild_name ?? null }
      })
    )

    set((state) => ({
      characters: state.characters.map((character) => {
        const found = updated
          .filter(
            (result): result is PromiseFulfilledResult<{ id: string; guildName: string | null }> =>
              result.status === 'fulfilled'
          )
          .find((result) => result.value.id === character.id)
        if (!found) return character
        return { ...character, guildName: found.value.guildName }
      })
    }))
    await get().persist()
  } catch {
    // Keep migration best-effort and retry on the next load.
  }
}

/** 리프한 캐릭터의 조회 결과 — 판정에 쓴 이전 월드를 함께 넘긴다 */
type LeapedLookupResponse = CharacterLookupResponse & { leftWorldName: string | null }

function applyCharacterBasic(
  character: Character,
  basic: CharacterBasicResponse | CharacterLookupResponse | LeapedLookupResponse
): Character {
  return {
    ...withOcid(
      character,
      'ocid' in basic ? basic.ocid : character.ocid,
      basic.world_name,
      'leftWorldName' in basic ? basic.leftWorldName : undefined
    ),
    name: basic.character_name,
    worldName: basic.world_name,
    className: basic.character_class,
    level: basic.character_level,
    avatarUrl: basic.character_image,
    guildName: basic.character_guild_name ?? null
  }
}

/**
 * ocid(대리 값) → 메이플 ID 묶음 키. API 키의 넥슨 계정에 없는 캐릭터는 들어 있지 않다.
 * 받지 못하면 null — 캐릭터의 기존 묶음을 그대로 둔다
 */
async function fetchMapleIdGroups(): Promise<Map<string, string> | null> {
  try {
    const items = await nexonApi.getMapleIdGroups()
    if (!Array.isArray(items)) return null
    return new Map(items.map((item) => [item.ocid, item.mapleIdGroup]))
  } catch (error) {
    console.warn('[characterStore] 메이플 ID 묶음 조회 실패:', error)
    return null
  }
}

async function fetchLatestCharacterBasic(
  character: Character
): Promise<CharacterBasicResponse | CharacterLookupResponse> {
  const basic = character.ocid
    ? ((await nexonApi.getCharacterBasic(character.ocid)) as CharacterBasicResponse | null)
    : ((await nexonApi.lookupCharacter(character.name)) as CharacterLookupResponse | null)

  // 넥슨 API는 조회할 데이터가 없으면 모든 필드가 null인 응답을 준다.
  // 그대로 덮어쓰면 캐릭터 이름·정보가 null이 되므로 실패로 처리해 기존 정보를 유지한다.
  if (!basic?.character_name) {
    const leaped = character.ocid ? await findLeapedCharacter(character) : null
    if (leaped) return leaped
    throw new Error('캐릭터 기본 정보가 비어 있습니다.')
  }
  return basic
}

/**
 * 캐릭터가 다른 월드로 리프하면 기존 ocid는 빈 응답만 준다 (챌린저스 → 일반, 일반 → 일반 모두).
 * 이름으로 새 ocid를 찾아, 다른 월드의 같은 이름·직업 캐릭터면 리프한 캐릭터로 본다.
 */
async function findLeapedCharacter(character: Character): Promise<LeapedLookupResponse | null> {
  try {
    const identity = await resolveLeapIdentity(character)
    if (!identity) return null
    const lookup = (await nexonApi.lookupCharacter(identity.name)) as CharacterLookupResponse | null
    if (!lookup?.character_name) return null
    const incoming = {
      name: lookup.character_name,
      ocid: lookup.ocid,
      worldName: lookup.world_name,
      className: lookup.character_class,
      level: lookup.character_level
    }
    return isWorldLeapOf(identity, incoming)
      ? { ...lookup, leftWorldName: identity.worldName }
      : null
  } catch {
    return null
  }
}

/**
 * 리프 판정에 쓸 이름·월드·직업·레벨.
 * 예전 버전에서 빈 응답에 덮여 이 정보를 잃은 기록은 이전 ocid의 랭킹 기록(리프 전 날짜)에서 되찾는다.
 */
async function resolveLeapIdentity(character: Character): Promise<LineageFields | null> {
  if (character.name && character.worldName && character.className) return character
  if (!character.ocid) return null
  const snapshots = (await storeApi.getCharacterProgressHistory().catch(() => null)) ?? []
  const entry = await findRankingIdentity(character.ocid, snapshots, todayKST())
  if (!entry) return null
  return {
    name: entry.character_name,
    ocid: character.ocid,
    worldName: entry.world_name,
    className: entry.sub_class_name || entry.class_name,
    level: entry.character_level
  }
}

let persistQueuePromise: Promise<void> = Promise.resolve()
let hasPendingPersist = false
// persist()가 불릴 때마다 늘린다. load()는 읽는 동안 이 값이 바뀌면 읽은 결과를 버린다
let persistGeneration = 0
// 마지막으로 캐릭터를 불러올 때의 lastWeeklyReset. 저장할 때 함께 보내 주간 초기화 이후의 오래된 저장을 막는다
let knownWeeklyReset: string | undefined
let reloadAfterStaleWrite = false
// 주간 초기화 이후라 거부된 저장 수. applyResets는 자기 저장이 거부됐는지 이 값으로 안다
let staleWriteCount = 0

export const useCharacterStore = create<CharacterState>((set, get) => ({
  characters: [],
  loaded: false,
  isRefreshingCharacters: false,
  isSyncingSchedulers: false,
  lastRefreshedAt: null,
  lastSchedulersSyncedAt: null,

  load: async () => {
    const generation = persistGeneration
    // 초기화 시각을 캐릭터보다 먼저 읽는다: 그 사이 주간 초기화가 끝나도 저장이 거부될 뿐 초기화 결과를 덮지 않는다
    const timestamps = await storeApi.getResetTimestamps()
    const loadedCharacters = await storeApi.getCharacters()
    // 읽는 동안 사용자가 바꾼 내용을 저장했거나 저장 중이면 읽은 값은 그 이전 상태이므로 버린다
    if (get().loaded && (generation !== persistGeneration || hasPendingPersist)) return
    knownWeeklyReset = timestamps?.lastWeeklyReset
    const characters = loadedCharacters.map((char) => {
      const backup = char.manualBossBackup
      const migratedBackupBosses = backup ? migrateCharacterBossEntries(backup.bosses) : undefined
      return {
        ...char,
        bosses: cleanBossEntries(char.bosses),
        ...(backup &&
          migratedBackupBosses &&
          migratedBackupBosses !== backup.bosses && {
            manualBossBackup: { ...backup, bosses: migratedBackupBosses }
          })
      }
    })
    const removedStaleBossEntry = characters.some(
      (char, index) => char.bosses.length !== loadedCharacters[index]?.bosses.length
    )
    set({ characters, loaded: true })
    if (removedStaleBossEntry) {
      await get().persist()
    }
    await get().applyResets()
    scheduleResetCheck()
    await migrateGuildNames(characters, set, get)
  },

  persist: async () => {
    assertLoaded(get().loaded)
    hasPendingPersist = true
    persistGeneration++
    persistQueuePromise = persistQueuePromise
      .catch(() => {})
      .then(async () => {
        if (!hasPendingPersist) return
        hasPendingPersist = false
        const characters = get().characters.map((character) => ({
          ...character,
          bosses: cleanBossEntries(character.bosses)
        }))
        const result = await storeApi.setCharacters(characters, {
          baseWeeklyReset: knownWeeklyReset
        })
        if (result?.applied === false) {
          // Main이 주간 초기화를 먼저 적용했다. 초기화 전 상태로 덮지 않도록 저장하지 않고 다시 불러온다
          console.warn('[characterStore] 주간 초기화 이후라 저장하지 않고 다시 불러옵니다')
          useNoticeStore
            .getState()
            .pushNotice('주간 초기화가 적용되어 캐릭터 정보를 다시 불러왔습니다.', 'info')
          reloadAfterStaleWrite = true
          staleWriteCount++
          return
        }
      })
    await persistQueuePromise
    if (reloadAfterStaleWrite) {
      reloadAfterStaleWrite = false
      await get().load()
    }
  },

  addCharacter: (charData) => {
    // 이미 있는 캐릭터면 새로 만들지 않고 최신 정보만 덮어써서 기존 기록(보스·드롭·가계부)을 그대로 잇는다.
    // 다른 월드로 리프한 캐릭터는 ocid가 새로 발급되므로 이름·직업으로 이어 붙이고 이전 ocid를 남긴다
    const characters = get().characters
    const existing =
      characters.find((character) => isSameCharacter(character, charData)) ??
      characters.find((character) => isWorldLeapOf(character, charData))
    if (existing) {
      setCharactersAndPersist(set, get, (list) =>
        list.map((character) => {
          if (character.id !== existing.id) return character
          const { previousOcids, previousWorlds } = withOcid(
            character,
            charData.ocid,
            charData.worldName
          )
          return {
            ...character,
            ...charData,
            id: character.id,
            previousOcids,
            ...(previousWorlds && { previousWorlds })
          }
        })
      )
      void refreshZeroLooks(set, get, [existing.id])
      return { status: 'merged', previousName: existing.name }
    }

    const newChar: Character = {
      ...charData,
      id: uuidv4(),
      bosses: []
    }
    setCharactersAndPersist(set, get, (characters) => [...characters, newChar])
    void refreshZeroLooks(set, get, [newChar.id])
    return { status: 'added', previousName: null }
  },

  refreshCharacters: async () => {
    if (get().isRefreshingCharacters) return EMPTY_REFRESH_RESULT
    set({ isRefreshingCharacters: true })
    try {
      const characters = get().characters
      if (characters.length === 0) return EMPTY_REFRESH_RESULT

      const basics = await get().refreshCharacterBasics(characters.map((character) => character.id))

      // 자동 모드 캐릭터들의 스케줄러 정보도 함께 동기화
      const scheduler = await get().syncAllAutoSchedulers()

      return { ...basics, scheduler }
    } finally {
      set({ isRefreshingCharacters: false, lastRefreshedAt: Date.now() })
    }
  },

  refreshCharacterBasics: async (characterIds) => {
    const targets = get().characters.filter((character) => characterIds.includes(character.id))
    if (targets.length === 0) return { updatedCount: 0, failedCount: 0 }

    const [results, mapleIdGroups] = await Promise.all([
      Promise.allSettled(
        targets.map(async (character) => ({
          id: character.id,
          basic: await fetchLatestCharacterBasic(character)
        }))
      ),
      fetchMapleIdGroups()
    ])

    const characters = get().characters
    const updatedById = new Map<string, CharacterBasicResponse | CharacterLookupResponse>()
    for (const result of results) {
      if (result.status !== 'fulfilled') continue
      const { id, basic } = result.value
      // 리프한 새 ocid가 이미 다른 캐릭터로 등록돼 있으면 같은 캐릭터가 둘이 되므로 옮기지 않는다
      // (그 캐릭터의 히스토리는 저장된 스냅샷으로 리프 전 ocid를 찾아 잇는다)
      const takenByOther =
        'ocid' in basic && characters.some((other) => other.id !== id && other.ocid === basic.ocid)
      if (!takenByOther) updatedById.set(id, basic)
    }

    const targetIds = new Set(targets.map((character) => character.id))
    let groupsChanged = false
    if (updatedById.size > 0 || mapleIdGroups) {
      set((state) => ({
        characters: state.characters.map((character) => {
          const basic = updatedById.get(character.id)
          const next = basic ? applyCharacterBasic(character, basic) : character
          // 메이플 ID는 새로 받은 ocid(리프 포함)로 찾는다. 이번에 고른 캐릭터만 바꾼다
          if (!mapleIdGroups || !targetIds.has(character.id) || !next.ocid) return next
          const mapleIdGroup = mapleIdGroups.get(next.ocid) ?? null
          if ((next.mapleIdGroup ?? null) === mapleIdGroup) return next
          groupsChanged = true
          return { ...next, mapleIdGroup }
        })
      }))
    }
    if (updatedById.size > 0 || groupsChanged) await get().persist()
    void refreshZeroLooks(set, get, [...updatedById.keys()])

    return { updatedCount: updatedById.size, failedCount: results.length - updatedById.size }
  },

  linkPreviousOcids: (characterId, ocids) => {
    const target = get().characters.find((character) => character.id === characterId)
    if (!target) return
    const merged = mergePreviousOcids(target.ocid, target.previousOcids, ocids)
    if (merged.length === (target.previousOcids ?? []).length) return
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) => ({
        ...character,
        previousOcids: mergePreviousOcids(character.ocid, character.previousOcids, ocids)
      }))
    )
  },

  recordPeakCombatPower: (characterId, candidates) => {
    const target = get().characters.find((character) => character.id === characterId)
    if (!target || !findNewPeakCombatPower(target.peakCombatPower, candidates)) return
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) => ({
        ...character,
        peakCombatPower:
          findNewPeakCombatPower(character.peakCombatPower, candidates) ?? character.peakCombatPower
      }))
    )
  },

  removeCharacter: (id) => {
    void useDropStore.getState().removeCharacterEntries(id)
    setCharactersAndPersist(set, get, (characters) =>
      characters.filter((character) => character.id !== id)
    )
  },

  setBosses: (characterId, bosses) => {
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) => ({
        ...character,
        bosses: cleanBossEntries(bosses)
      }))
    )
  },

  setPartySize: (characterId, bossKey, partySize) => {
    const template = BOSS_MAP.get(bossKey)
    const maxParty = template ? getMaxPartySize(template.name, template.difficulty) : 6
    const safeSize = Number.isFinite(partySize) ? Math.floor(partySize) : 1
    const clamped = Math.max(1, Math.min(safeSize, maxParty))
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) =>
        updateCharacterBosses(character, (entry) =>
          entry.bossKey !== bossKey ? entry : { ...entry, partySize: clamped }
        )
      )
    )
  },

  toggleClear: (characterId, bossKey) => {
    const now = nowIso()
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) =>
        updateCharacterBosses(character, (entry) =>
          entry.bossKey !== bossKey ? entry : toggleBossClearState(entry, now)
        )
      )
    )
  },

  toggleBossLock: (characterId, bossKey) => {
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) =>
        updateCharacterBosses(character, (entry) =>
          entry.bossKey !== bossKey ? entry : toggleBossLockState(entry)
        )
      )
    )
  },

  setAllCleared: (characterId, cleared) => {
    const now = nowIso()
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) =>
        updateCharacterBosses(character, (entry) => setBossClearState(entry, cleared, now))
      )
    )
  },

  setResetTypeCleared: (characterId, resetType, cleared) => {
    const now = nowIso()
    setCharactersAndPersist(set, get, (characters) =>
      updateCharacterById(characters, characterId, (character) =>
        updateCharacterBosses(character, (entry) => {
          const template = BOSS_MAP.get(entry.bossKey)
          if (!template) return entry
          const matches =
            template.resetType === resetType ||
            (resetType === 'weekly' && template.resetType === 'seasonal')
          if (!matches) return entry
          return setBossClearState(entry, cleared, now)
        })
      )
    )
  },

  reorderCharacters: (fromIndex, toIndex) => {
    setCharactersAndPersist(set, get, (characters) => {
      const nextCharacters = [...characters]
      const [moved] = nextCharacters.splice(fromIndex, 1)
      nextCharacters.splice(toIndex, 0, moved)
      return nextCharacters
    })
  },

  applyResets: async () => {
    const timestamps = await storeApi.getResetTimestamps()
    const { dailyReset, weeklyReset, monthlyReset } = computeResetStatus(timestamps)

    if (!dailyReset && !monthlyReset && !(RENDERER_APPLIES_WEEKLY_RESET && weeklyReset)) return

    const now = nowIso()
    const currentWeek = getCurrentWeekKey()
    set((state) => ({
      characters: state.characters.map((char) => {
        const nextChar = {
          ...char,
          bosses: char.bosses.map((entry) =>
            resetBossEntry(entry, weeklyReset && !RENDERER_APPLIES_WEEKLY_RESET)
          )
        }
        if (weeklyReset && char.manualBossBackup) {
          nextChar.manualBossBackup = resetManualBackupOnWeeklyReset(
            char.manualBossBackup,
            currentWeek
          )
        }
        return nextChar
      })
    }))

    // 캐릭터를 먼저 저장한다. 주간 결산 전이면 Main이 저장된 상태로 결산한 뒤 이 저장을 거부하고, 다시 불러오기가
    // 결산된 상태에 초기화를 다시 적용한다. 그때를 위해 초기화 시각은 저장이 받아들여졌을 때만 바꾼다
    if (get().characters.length > 0) {
      const rejectedBefore = staleWriteCount
      await get().persist()
      if (staleWriteCount !== rejectedBefore) return
    }
    // 바뀐 시각만 보낸다 (주간 초기화 시각은 Main이 쓰므로 Renderer가 덮지 않는다)
    await storeApi.patchResetTimestamps({
      ...(dailyReset && { lastDailyReset: now }),
      ...(monthlyReset && { lastMonthlyReset: now }),
      ...(RENDERER_APPLIES_WEEKLY_RESET && weeklyReset ? { lastWeeklyReset: now } : {})
    })
    // 새로 만든 저장소의 첫 초기화는 알리지 않는다
    if ((dailyReset || monthlyReset) && !isNeverReset(timestamps)) {
      useResetNoticeStore
        .getState()
        .announce({ daily: dailyReset, monthly: monthlyReset }, new Date(now).getTime())
    }
  },

  setBossTrackingMode: async (characterId: string, mode: BossTrackingMode) => {
    const char = get().characters.find((c) => c.id === characterId)
    if (!char) return { success: false, error: '캐릭터를 찾을 수 없습니다.' }
    const currentMode = char.bossMode ?? 'manual'
    if (currentMode === mode) return { success: true }

    const currentWeekKey = getCurrentWeekKey()

    if (mode === 'auto') {
      // 자동 모드는 스케줄러가 확인한 처치만 센다. 스케줄러를 불러오지 못하면 수동 처치를 확인할 수 없으므로
      // 전환하지 않는다 (확인 없이 수동 처치를 지우면 실제 월간 처치가 다음 동기화 때 이번 주 처치로 다시 잡힌다)
      if (!char.ocid) {
        return {
          success: false,
          error: '캐릭터 식별자(OCID)가 없습니다. 캐릭터 정보를 새로고침해 주세요.'
        }
      }
      let res: SchedulerCharacterStateResponse | null
      try {
        res = (await nexonApi.getSchedulerCharacterState(
          char.ocid
        )) as SchedulerCharacterStateResponse | null
      } catch (error) {
        console.error('[characterStore] 스케줄러 조회 오류 (전환 시):', error)
        return {
          success: false,
          error: userErrorMessage(error, '스케줄러를 불러오지 못했습니다.')
        }
      }
      if (!res || !Array.isArray(res.boss_contents)) {
        return {
          success: false,
          error: '스케줄러 데이터를 불러올 수 없어 자동 모드로 바꾸지 못했습니다.'
        }
      }

      // 조회를 기다리는 동안 캐릭터가 지워졌거나 방식이 이미 바뀌었으면 그대로 둔다
      const latest = get().characters.find((c) => c.id === characterId)
      if (!latest) return { success: false, error: '캐릭터를 찾을 수 없습니다.' }
      if ((latest.bossMode ?? 'manual') === 'auto') return { success: true }

      const syncedAt = nowIso()
      // 수동 -> 자동: 기다리는 동안 바꾼 것까지 담은 최신 수동 보스 목록·클리어 상태를 백업하고 그 목록에 스케줄러를 합친다
      setCharactersAndPersist(set, get, (characters) =>
        updateCharacterById(characters, characterId, (c) => ({
          ...c,
          bossMode: 'auto',
          manualBossBackup: {
            weekKey: currentWeekKey,
            savedAt: syncedAt,
            bosses: c.bosses.map((entry) => ({ ...entry }))
          } satisfies CharacterManualBossBackup,
          bosses: cleanBossEntries(
            mapSchedulerBossesToEntries(res.boss_contents, c.bosses, syncedAt, {
              existingIsManual: true
            })
          ),
          lastSchedulerSyncedAt: syncedAt
        }))
      )

      return { success: true }
    } else {
      // 자동 -> 수동: 백업해둔 수동 보스 데이터로 복구
      const restoredBosses = restoreManualBosses(char.manualBossBackup, currentWeekKey, char.bosses)

      setCharactersAndPersist(set, get, (characters) =>
        updateCharacterById(characters, characterId, (c) => ({
          ...c,
          bossMode: 'manual',
          bosses: restoredBosses
        }))
      )

      return { success: true }
    }
  },

  syncCharacterScheduler: async (characterId, options = {}) => {
    const char = get().characters.find((c) => c.id === characterId)
    if (!char) return { success: false, error: '캐릭터를 찾을 수 없습니다.' }
    if (!char.ocid) {
      return {
        success: false,
        error: '캐릭터 식별자(OCID)가 없습니다. 캐릭터 정보를 새로고침해 주세요.'
      }
    }
    const requestedMode = char.bossMode ?? 'manual'
    const requestedAt = nowIso()

    try {
      const res = (await nexonApi.getSchedulerCharacterState(
        char.ocid
      )) as SchedulerCharacterStateResponse | null

      if (!res || !Array.isArray(res.boss_contents)) {
        return { success: false, error: '스케줄러 데이터를 불러올 수 없습니다.' }
      }

      // 응답을 기다리는 동안 수동 모드로 바꿨으면 결과를 버린다 (수동 목록에 스케줄러 목록이 들어가지 않게)
      const latest = get().characters.find((c) => c.id === characterId)
      if (!latest) return { success: false, error: '캐릭터를 찾을 수 없습니다.' }
      if ((latest.bossMode ?? 'manual') !== requestedMode) {
        return { success: false, error: '보스 기록 방식이 바뀌어 동기화하지 않았습니다.' }
      }

      // 처치 시각은 동기화한 시각으로 남는다. 응답이 자정을 넘겨 왔으면 보낸 시각으로 남겨 그날 처치로 두고,
      // 주간 초기화까지 넘겼으면 지난주 처치가 새 주에 들어가지 않게 버린다
      const receivedAt = nowIso()
      if (!isInCurrentWeekKst(requestedAt, new Date(receivedAt))) {
        return { success: false, error: '주간 초기화가 지나 동기화하지 않았습니다.' }
      }
      const crossedDay = toKstDateStr(new Date(requestedAt)) !== toKstDateStr(new Date(receivedAt))
      const syncedAt = crossedDay ? requestedAt : receivedAt
      // 기다리는 동안 바꾼 파티 인원 등이 남도록, 저장 직전의 최신 보스 목록에 스케줄러 결과를 합친다
      const bosses = cleanBossEntries(
        mapSchedulerBossesToEntries(res.boss_contents, latest.bosses, syncedAt)
      )
      // 바뀐 것이 없는 잦은 확인까지 저장하면 최근 몇 개만 남기는 자동 백업이 같은 기록으로 채워진다
      if (options.saveOnlyChanges && JSON.stringify(bosses) === JSON.stringify(latest.bosses)) {
        set((state) => ({
          characters: updateCharacterById(state.characters, characterId, (c) => ({
            ...c,
            lastSchedulerSyncedAt: syncedAt
          }))
        }))
        return { success: true }
      }
      setCharactersAndPersist(set, get, (characters) =>
        updateCharacterById(characters, characterId, (c) => ({
          ...c,
          bosses,
          lastSchedulerSyncedAt: syncedAt
        }))
      )

      return { success: true }
    } catch (error) {
      const message = userErrorMessage(error, '스케줄러를 동기화하지 못했습니다.')
      return { success: false, error: message }
    }
  },

  syncAllAutoSchedulers: () =>
    syncSchedulers(
      set,
      get,
      get().characters.filter((c) => c.bossMode === 'auto' && c.ocid)
    ),

  syncPendingSchedulers: () =>
    syncSchedulers(
      set,
      get,
      get().characters.filter((c) => needsBossSync(c)),
      { saveOnlyChanges: true }
    )
}))

// 드롭·가계부·사냥 기록을 저장할 때 캐릭터의 당시 월드를 찾을 수 있게 월드 표를 맞춘다.
// 직접 클리어 표시하거나 자동 추적 동기화로 새 클리어가 잡히면(또는 더 깰 보스가 남지 않았으면) 일일 퀘스트
// '보스 클리어 체크'를,
// 한 캐릭터가 주간 보스를 모두 클리어하게 되면 주간 퀘스트 '주간 보스 전부 클리어'를 채운다
useCharacterStore.subscribe((state, previous) => {
  if (state.characters === previous.characters) return
  setCharacterWorlds(state.characters)
  if (
    hasNewBossClear(previous.characters, state.characters) ||
    hasNoBossLeftToClear(state.characters)
  ) {
    reportQuestAction('boss')
  }
  if (hasNewWeeklyFullClear(previous.characters, state.characters)) reportQuestAction('bossAll')
})
