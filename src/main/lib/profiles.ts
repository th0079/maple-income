import { app } from 'electron'
import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import {
  DEFAULT_PROFILE_ID,
  type DeletedProfileSummary,
  type ProfileMapleIdCharacter,
  type ProfileSummary,
  type UserProfile
} from '@shared/types'
import {
  EMPTY_PROGRESS,
  applyAchievementsToProgress,
  applyAttendance,
  applyPetPreference,
  applyPillSkinSelection,
  applyQuestActionToProgress,
  applyTitleSelection,
  parseUserProgress,
  totalXpForLevel,
  type AttendanceCheckInResult,
  type PetPreferencePatch,
  type ProgressRewardResult,
  type UserProgress
} from '@shared/attendance'
import type { QuestAction } from '@shared/quests'
import { ACHIEVEMENTS } from '@shared/achievements'
import { toKstDateStr } from '@shared/kstTime'
import { getDefaultSqliteDatabasePath } from '../repository/sqliteRepository'
import {
  addProfile,
  parseDeletedProfileBackupId,
  parseProfileRegistry,
  pickRestoredProfileLabel,
  removeProfile,
  renameProfile,
  setActiveProfile,
  updateUserProfile,
  type ProfileRecord,
  type ProfileRegistry
} from './profileRegistry'
import { getNow, isVirtualTimeActive } from './virtualTime'
import { createLogger } from './logger'

const logger = createLogger('profiles')

/**
 * 계정 목록 파일(userData/profiles.json)과 계정별 SQLite 파일 위치.
 * 목록은 처음 읽을 때 메모리에 두고, 바꿀 때 임시 파일에 쓴 뒤 이름을 바꿔(중간에 꺼져도 깨지지 않게) 저장한다.
 */

let cachedRegistry: ProfileRegistry | null = null

function registryFilePath(): string {
  return join(app.getPath('userData'), 'profiles.json')
}

export function getProfileRegistry(): ProfileRegistry {
  if (cachedRegistry) return cachedRegistry
  const nowIso = new Date().toISOString()
  let parsed: unknown = null
  try {
    if (existsSync(registryFilePath()))
      parsed = JSON.parse(readFileSync(registryFilePath(), 'utf8'))
  } catch (error) {
    // 목록 파일이 깨져도 기본 계정 데이터(app-data.db)는 그대로 열린다
    logger.error('[profiles] 계정 목록을 읽지 못해 기본 계정으로 시작합니다:', error)
  }
  cachedRegistry = parseProfileRegistry(parsed, nowIso)
  return cachedRegistry
}

function saveRegistry(next: ProfileRegistry): void {
  const target = registryFilePath()
  const temp = `${target}.tmp`
  writeFileSync(temp, JSON.stringify(next, null, 2), 'utf8')
  renameSync(temp, target)
  cachedRegistry = next
}

export function getActiveProfileId(): string {
  return getProfileRegistry().activeProfileId
}

export function getActiveProfile(): ProfileRecord {
  const registry = getProfileRegistry()
  return (
    registry.profiles.find((profile) => profile.id === registry.activeProfileId) ??
    registry.profiles[0]
  )
}

/** 계정의 SQLite 파일. 기본 계정은 처음부터 쓰던 app-data.db, 나머지는 app-data.profile-<id>.db */
export function profileDatabasePath(profileId: string): string {
  if (profileId === DEFAULT_PROFILE_ID) return getDefaultSqliteDatabasePath()
  const filename = app.isPackaged
    ? `app-data.profile-${profileId}.db`
    : `app-data.profile-${profileId}.dev.db`
  return join(app.getPath('userData'), filename)
}

export function createProfileRecord(label: unknown): ProfileRecord {
  const id = randomUUID().replace(/-/g, '').slice(0, 12)
  const { registry, profile } = addProfile(getProfileRegistry(), {
    id,
    label,
    nowIso: new Date().toISOString()
  })
  saveRegistry(registry)
  return profile
}

export function renameProfileRecord(id: unknown, label: unknown): ProfileRecord {
  const { registry, profile } = renameProfile(getProfileRegistry(), id, label)
  saveRegistry(registry)
  return profile
}

export function setActiveProfileRecord(id: unknown): void {
  saveRegistry(setActiveProfile(getProfileRegistry(), id))
}

/** SQLite 파일과 함께 옮기는 파일 (WAL 모드) */
const DATABASE_FILE_SUFFIXES = ['', '-wal', '-shm'] as const

/** 지운 계정의 데이터 파일을 두는 곳 (`<계정 id>-<지운 시각>.db`, 이름은 같은 이름의 .json) */
function deletedProfilesDirectory(): string {
  return join(app.getPath('userData'), 'backups', 'deleted-profiles')
}

/** 지울 때 남긴 계정 이름·만든 시각 (이 기능 전에 지운 계정은 없다) */
function readDeletedProfileMeta(backupId: string): {
  label: string | null
  createdAt: string | null
} {
  const path = join(deletedProfilesDirectory(), `${backupId}.json`)
  try {
    if (!existsSync(path)) return { label: null, createdAt: null }
    const meta = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
    return {
      label: typeof meta.label === 'string' ? meta.label : null,
      createdAt: typeof meta.createdAt === 'string' ? meta.createdAt : null
    }
  } catch (error) {
    logger.warn(`[profiles] 지운 계정 정보를 읽지 못했습니다 (${backupId}):`, error)
    return { label: null, createdAt: null }
  }
}

/**
 * 계정을 지운다. 데이터 파일은 바로 지우지 않고 userData/backups/deleted-profiles/로 옮긴다
 * (실수로 지웠을 때 계정 설정에서 되살릴 수 있게, 이름은 옆 .json에 남긴다). 지우는 계정은 쓰는 중이 아니므로 열려 있지 않다
 */
export function deleteProfileRecord(id: unknown): ProfileRecord {
  const { registry, profile } = removeProfile(getProfileRegistry(), id)
  const databasePath = profileDatabasePath(profile.id)
  const backupId = `${profile.id}-${new Date().toISOString().replace(/[:.]/g, '-')}`
  const directory = deletedProfilesDirectory()
  mkdirSync(directory, { recursive: true })
  for (const suffix of DATABASE_FILE_SUFFIXES) {
    const source = `${databasePath}${suffix}`
    if (!existsSync(source)) continue
    renameSync(source, join(directory, `${backupId}.db${suffix}`))
  }
  try {
    writeFileSync(
      join(directory, `${backupId}.json`),
      JSON.stringify({ label: profile.label, createdAt: profile.createdAt }),
      'utf8'
    )
  } catch (error) {
    // 이름을 남기지 못해도 데이터는 옮겼으므로 되살릴 수 있다 (이름은 "복구 N")
    logger.warn('[profiles] 지운 계정 이름을 남기지 못했습니다:', error)
  }
  saveRegistry(registry)
  logger.info(
    `[profiles] 계정 삭제: ${profile.label} (${profile.id}), 데이터는 ${directory}로 옮김`
  )
  return profile
}

/** 지운 계정 목록 (최근에 지운 순). 형식이 다른 파일은 건너뛴다 */
export function listDeletedProfileRecords(): DeletedProfileSummary[] {
  const directory = deletedProfilesDirectory()
  if (!existsSync(directory)) return []
  const items: DeletedProfileSummary[] = []
  for (const name of readdirSync(directory)) {
    if (!name.endsWith('.db')) continue
    const backupId = name.slice(0, -'.db'.length)
    const parsed = parseDeletedProfileBackupId(backupId)
    if (!parsed) continue
    items.push({
      backupId,
      profileId: parsed.profileId,
      label: readDeletedProfileMeta(backupId).label,
      deletedAt: parsed.deletedAt,
      ...summarizeProfileState(readStateFile(join(directory, name), ['characters', 'settings']))
    })
  }
  return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt))
}

/**
 * 지운 계정을 되살린다 — 백업 파일을 원래 계정 파일 자리로 옮기고 목록에 다시 넣는다.
 * 계정 수가 다 찼거나 같은 계정(id·파일)이 이미 있으면 거부한다. 목록 저장에 실패하면 파일을 되돌린다
 */
export function restoreDeletedProfileRecord(backupId: unknown): ProfileRecord {
  const parsed = parseDeletedProfileBackupId(backupId)
  const id = backupId as string
  const directory = deletedProfilesDirectory()
  const source = join(directory, `${id}.db`)
  if (!parsed || !existsSync(source)) throw new Error('지운 계정을 찾을 수 없습니다.')
  const target = profileDatabasePath(parsed.profileId)
  if (DATABASE_FILE_SUFFIXES.some((suffix) => existsSync(`${target}${suffix}`))) {
    throw new Error('같은 계정의 데이터가 이미 있어 되살릴 수 없습니다.')
  }

  const meta = readDeletedProfileMeta(id)
  const current = getProfileRegistry()
  const { registry, profile } = addProfile(current, {
    id: parsed.profileId,
    label: pickRestoredProfileLabel(current, meta.label),
    nowIso: meta.createdAt ?? new Date().toISOString()
  })

  const moved: string[] = []
  try {
    for (const suffix of DATABASE_FILE_SUFFIXES) {
      if (!existsSync(`${source}${suffix}`)) continue
      renameSync(`${source}${suffix}`, `${target}${suffix}`)
      moved.push(suffix)
    }
    saveRegistry(registry)
  } catch (error) {
    for (const suffix of moved) {
      try {
        renameSync(`${target}${suffix}`, `${source}${suffix}`)
      } catch (rollbackError) {
        logger.error('[profiles] 되살리기를 되돌리지 못했습니다:', rollbackError)
      }
    }
    throw error
  }
  rmSync(join(directory, `${id}.json`), { force: true })
  logger.info(`[profiles] 계정 되살림: ${profile.label} (${profile.id})`)
  return profile
}

/** 캐릭터 스펙 캐시 폴더 (userData 아래, 계정마다 하위 폴더 — lib/characterSpecCache.ts) */
export const CHARACTER_SPEC_CACHE_DIR = 'character-spec-cache'
/** 넥슨 응답 캐시 폴더 (장비·히스토리, 계정마다 하위 폴더 — lib/responseCache.ts) */
export const NEXON_RESPONSE_CACHE_DIR = 'nexon-response-cache'

/** 지운 계정을 완전히 지운다 — 백업 폴더의 데이터 파일(-wal·-shm 포함)과 이름 .json, 캐릭터 스펙·넥슨 응답 캐시. 되돌릴 수 없다 */
export function purgeDeletedProfileRecord(backupId: unknown): void {
  const parsed = parseDeletedProfileBackupId(backupId)
  const id = backupId as string
  const directory = deletedProfilesDirectory()
  const source = join(directory, `${id}.db`)
  if (!parsed || !existsSync(source)) throw new Error('지운 계정을 찾을 수 없습니다.')
  for (const suffix of DATABASE_FILE_SUFFIXES) {
    rmSync(`${source}${suffix}`, { force: true })
  }
  rmSync(join(directory, `${id}.json`), { force: true })
  for (const cacheDir of [CHARACTER_SPEC_CACHE_DIR, NEXON_RESPONSE_CACHE_DIR]) {
    rmSync(join(app.getPath('userData'), cacheDir, parsed.profileId), {
      recursive: true,
      force: true
    })
  }
  logger.info(`[profiles] 지운 계정 완전 삭제: ${parsed.profileId}`)
}

/** 계정 파일의 app_state 값을 읽기 전용으로 읽는다. 파일이 없거나 읽지 못하면 키마다 null */
function readProfileState(profileId: string, keys: string[]): Record<string, unknown> {
  return readStateFile(profileDatabasePath(profileId), keys)
}

/** SQLite 파일의 app_state 값을 읽기 전용으로 읽는다. 파일이 없거나 읽지 못하면 키마다 null */
function readStateFile(databasePath: string, keys: string[]): Record<string, unknown> {
  const values: Record<string, unknown> = Object.fromEntries(keys.map((key) => [key, null]))
  if (!existsSync(databasePath)) return values
  let database: Database.Database | null = null
  try {
    database = new Database(databasePath, { readonly: true, fileMustExist: true })
    const statement = database.prepare('SELECT value FROM app_state WHERE key = ?')
    for (const key of keys) {
      const row = statement.get(key) as { value: string } | undefined
      values[key] = row ? JSON.parse(row.value) : null
    }
  } catch (error) {
    logger.warn(`[profiles] ${databasePath} 데이터를 읽지 못했습니다:`, error)
  } finally {
    database?.close()
  }
  return values
}

/** 계정 목록에 보여 줄 정보 (캐릭터 수·메이플 ID·API 키 유무). 파일이 없거나 읽지 못하면 비어 있는 것으로 본다 */
export function readProfileDataSummary(profileId: string): ProfileDataSummary {
  return summarizeProfileState(readProfileState(profileId, ['characters', 'settings']))
}

type ProfileDataSummary = Pick<
  ProfileSummary,
  'characterCount' | 'mapleIdCount' | 'mapleIdCharacters' | 'mapleIdNames' | 'hasApiKey'
>

/** 계정 데이터(characters·settings)에서 계정 목록에 보여 줄 정보를 만든다 */
export function summarizeProfileState({
  characters,
  settings
}: Record<string, unknown>): ProfileDataSummary {
  const config = (settings ?? {}) as { apiKey?: unknown; mapleIdNames?: unknown }
  const apiKey = config.apiKey
  const list = Array.isArray(characters) ? characters : []
  // 메이플 ID를 아는 캐릭터만 (묶음 키 Character.mapleIdGroup은 원문이 아닌 해시) — 다른 넥슨 계정·직접 입력은 뺀다
  const mapleIdCharacters: ProfileMapleIdCharacter[] = []
  for (const item of list) {
    const character = (item ?? {}) as Record<string, unknown>
    const group = character.mapleIdGroup
    if (typeof group !== 'string' || !group) continue
    mapleIdCharacters.push({
      id: typeof character.id === 'string' ? character.id : '',
      name: typeof character.name === 'string' ? character.name : '',
      level: typeof character.level === 'number' ? character.level : 0,
      ...(typeof character.worldName === 'string' && { worldName: character.worldName }),
      mapleIdGroup: group
    })
  }
  const names = config.mapleIdNames
  const mapleIdNames =
    names && typeof names === 'object' && !Array.isArray(names)
      ? Object.fromEntries(
          Object.entries(names as Record<string, unknown>).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        )
      : {}
  return {
    characterCount: list.length,
    mapleIdCount: new Set(mapleIdCharacters.map((character) => character.mapleIdGroup)).size,
    mapleIdCharacters,
    mapleIdNames,
    hasApiKey: typeof apiKey === 'string' && apiKey.trim().length > 0
  }
}

/**
 * 모든 계정이 함께 쓰는 유저 프로필. 목록 파일에 아직 없으면(계정 통합 프로필 이전 버전) 첫 번째 계정
 * 설정의 닉네임·이미지를 한 번 옮겨 와 저장한다. 계정 설정에 남은 값은 예전 버전 호환을 위해 지우지 않는다
 */
export function getUserProfile(): UserProfile {
  const registry = getProfileRegistry()
  if (registry.user) return registry.user
  const { settings } = readProfileState(DEFAULT_PROFILE_ID, ['settings'])
  const legacy = (settings ?? {}) as { userNickname?: unknown; userAvatar?: unknown }
  const { registry: next, user } = updateUserProfile(registry, {
    nickname: typeof legacy.userNickname === 'string' ? legacy.userNickname : '',
    avatar: typeof legacy.userAvatar === 'string' ? legacy.userAvatar : ''
  })
  try {
    saveRegistry(next)
  } catch (error) {
    // 저장하지 못해도 이번 실행에는 옮겨 온 값을 쓴다 (다음 실행에 다시 옮긴다)
    logger.error('[profiles] 유저 프로필을 저장하지 못했습니다:', error)
    cachedRegistry = next
  }
  return user
}

/** 유저 프로필 일부를 바꾼다 (모든 계정에 함께 적용) */
export function setUserProfileRecord(patch: Partial<UserProfile>): UserProfile {
  getUserProfile()
  const { registry, user } = updateUserProfile(getProfileRegistry(), patch)
  saveRegistry(registry)
  return user
}

/** 모든 계정이 함께 쓰는 출석·레벨·펫 */
export function getUserProgress(): UserProgress {
  return getProfileRegistry().progress ?? { ...EMPTY_PROGRESS }
}

/**
 * 오늘(KST) 출석을 기록한다. 하루에 한 번만 경험치를 주며, 여러 창이 동시에 불러도 Main이 한 번만 센다.
 * 가상 시간(개발 테스트) 중에는 실제 출석 기록을 건드리지 않도록 기록하지 않는다
 */
export function checkInAttendance(): AttendanceCheckInResult {
  const current = getUserProgress()
  if (isVirtualTimeActive()) {
    return { progress: current, checkedIn: false, gainedXp: 0, weeklyBonusXp: 0 }
  }
  const result = applyAttendance(current, toKstDateStr(getNow()))
  if (result.checkedIn) saveRegistry({ ...getProfileRegistry(), progress: result.progress })
  return result
}

/**
 * 오늘(KST) 한 행동으로 퀘스트를 채운다. 퀘스트마다 하루(주간 퀘스트는 한 주)에 한 번만 경험치를 준다.
 * 가상 시간(개발 테스트) 중에는 출석과 같이 실제 기록을 건드리지 않는다
 */
export function completeQuestAction(action: QuestAction): ProgressRewardResult {
  const current = getUserProgress()
  if (isVirtualTimeActive()) return { progress: current, ids: [], gainedXp: 0 }
  const result = applyQuestActionToProgress(current, action, toKstDateStr(getNow()))
  if (result.progress !== current)
    saveRegistry({ ...getProfileRegistry(), progress: result.progress })
  return result
}

/** Renderer가 기록으로 판정한 업적을 달성으로 남긴다 (이미 달성한 업적은 다시 주지 않는다) */
export function unlockAchievementRecords(ids: string[]): ProgressRewardResult {
  const current = getUserProgress()
  if (isVirtualTimeActive()) return { progress: current, ids: [], gainedXp: 0 }
  const result = applyAchievementsToProgress(current, ids, new Date().toISOString())
  if (result.ids.length > 0) saveRegistry({ ...getProfileRegistry(), progress: result.progress })
  return result
}

/** 칭호를 고른다 ('' 이면 뗀다, 달성하지 않은 업적은 고를 수 없다) */
export function setTitleRecord(titleId: string): UserProgress {
  const progress = applyTitleSelection(getUserProgress(), titleId)
  saveRegistry({ ...getProfileRegistry(), progress })
  return progress
}

/** 프로필 배경을 고른다 ('' 이면 자동, 잠긴 배경은 고를 수 없다) */
export function setPillSkinRecord(skinId: string): UserProgress {
  const progress = applyPillSkinSelection(getUserProgress(), skinId)
  saveRegistry({ ...getProfileRegistry(), progress })
  return progress
}

/** 펫 표시 여부·고른 펫을 바꾼다 (잠긴 펫은 고를 수 없다) */
export function setPetPreferenceRecord(patch: PetPreferencePatch): UserProgress {
  const progress = applyPetPreference(getUserProgress(), patch)
  saveRegistry({ ...getProfileRegistry(), progress })
  return progress
}

// ─── 개발 모드 테스트: 출석 레벨·업적 바꾸기 ────────────────────
// 처음 바꿀 때 실제 기록을 따로 저장해 두고(userData/progress-test-backup.json), 되돌리면 그대로 복원한다.
// 계정 목록 파일은 알려진 항목만 다시 쓰므로 백업은 별도 파일에 둔다

function progressTestBackupPath(): string {
  return join(app.getPath('userData'), 'progress-test-backup.json')
}

export function hasProgressTestBackup(): boolean {
  return existsSync(progressTestBackupPath())
}

/** 출석 레벨을 level이 막 된 경험치로 바꾼다 (연속 출석·펫 설정 등 나머지는 그대로) */
/** 테스트로 처음 바꿀 때만 실제 기록을 백업한다 (레벨·업적 테스트가 같은 백업을 쓴다) */
function backupProgressForTest(current: UserProgress): void {
  if (hasProgressTestBackup()) return
  const backupPath = progressTestBackupPath()
  writeFileSync(`${backupPath}.tmp`, JSON.stringify(current, null, 2), 'utf8')
  renameSync(`${backupPath}.tmp`, backupPath)
}

export function setProgressLevelForTest(level: number): UserProgress {
  const current = getUserProgress()
  backupProgressForTest(current)
  const progress = { ...current, totalXp: totalXpForLevel(level) }
  saveRegistry({ ...getProfileRegistry(), progress })
  return progress
}

/**
 * 업적을 모두 달성하거나(all) 모두 지운다(none). 경험치는 그대로 두고(레벨 테스트와 따로 본다),
 * 지워서 더는 고를 수 없는 칭호·프로필 배경은 저장 값 검사로 자동으로 되돌린다
 */
export function setAchievementsForTest(mode: 'all' | 'none'): UserProgress {
  const current = getUserProgress()
  backupProgressForTest(current)
  const nowIso = new Date().toISOString()
  const achievements =
    mode === 'all'
      ? Object.fromEntries(ACHIEVEMENTS.map((achievement) => [achievement.id, nowIso]))
      : {}
  const progress = parseUserProgress({ ...current, achievements })
  saveRegistry({ ...getProfileRegistry(), progress })
  return progress
}

/** 테스트 전 실제 기록으로 되돌린다. 백업이 없으면 그대로 둔다 */
export function restoreProgressFromTestBackup(): { progress: UserProgress; restored: boolean } {
  if (!hasProgressTestBackup()) return { progress: getUserProgress(), restored: false }
  const progress = parseUserProgress(JSON.parse(readFileSync(progressTestBackupPath(), 'utf8')))
  saveRegistry({ ...getProfileRegistry(), progress })
  rmSync(progressTestBackupPath(), { force: true })
  return { progress, restored: true }
}
