import { app } from 'electron'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import type { AutoBackupFileInfo, AutoBackupKind, AutoBackupStatus } from '@shared/types'
import { buildSnapshotFile } from '../repository/snapshotData'
import { getActiveProfileId } from './profiles'
import { isVirtualTimeActive } from './virtualTime'
import { createLogger } from './logger'
import {
  buildAutoBackupFileName,
  parseAutoBackupFileName,
  selectExpiredAutoBackups
} from './autoBackupPolicy'

/**
 * 자동 백업. 지금 계정의 전체 스냅샷을 백업 폴더/<계정 id>에 남긴다.
 * 파일 형식은 설정 → 백업 가져오기와 같으므로 그대로 복원할 수 있다. 이름·보관 규칙은 ./autoBackupPolicy.
 * - 변경 후(처음 바뀐 뒤 10분)·종료 시·주간 결산 직전: 자동 백업을 켰을 때만, 직전 백업과 내용이 같으면 건너뛴다
 * - 복원·가져오기 직전, 저장 데이터 보정 직전: 꺼져 있어도 항상 남긴다
 * 켜기와 폴더는 이 PC 설정이라 계정 데이터(백업·클라우드에 함께 실리는 설정)가 아닌 userData/auto-backup.json에 둔다.
 */

const logger = createLogger('autoBackup')

/** 처음 바뀐 뒤 이 시간이 지나면 백업한다 (계속 바뀌어도 미루지 않는다) */
export const CHANGE_BACKUP_DELAY_MS = 10 * 60 * 1000
/** 사용자가 고른 폴더 안에 만드는 하위 폴더 */
const CUSTOM_DIRECTORY_NAME = 'Maple Income 자동 백업'

interface AutoBackupPreferences {
  enabled: boolean
  /** 사용자가 고른 폴더. null이면 기본 폴더(userData/backups/auto) */
  directory: string | null
}

let pendingChangeTimer: ReturnType<typeof setTimeout> | null = null
let lastError: string | null = null
/** 폴더(계정별)마다 마지막으로 남긴 백업 내용의 해시 — 같은 내용을 다시 남기지 않는다 */
const lastHashByDirectory = new Map<string, string>()

function preferencesPath(): string {
  return join(app.getPath('userData'), 'auto-backup.json')
}

function readPreferences(): AutoBackupPreferences {
  try {
    const parsed = JSON.parse(readFileSync(preferencesPath(), 'utf8')) as Record<string, unknown>
    const directory = typeof parsed.directory === 'string' ? parsed.directory.trim() : ''
    return { enabled: parsed.enabled !== false, directory: directory || null }
  } catch {
    return { enabled: true, directory: null }
  }
}

/** 다 쓴 뒤 이름을 바꿔, 쓰는 도중 꺼져도 깨진 파일이 남지 않게 한다 */
function writeFileAtomic(filePath: string, content: string): void {
  const tempPath = `${filePath}.tmp`
  writeFileSync(tempPath, content, 'utf8')
  renameSync(tempPath, filePath)
}

function writePreferences(preferences: AutoBackupPreferences): void {
  writeFileAtomic(preferencesPath(), JSON.stringify(preferences, null, 2))
}

function defaultBaseDirectory(): string {
  return join(app.getPath('userData'), 'backups', 'auto')
}

function baseDirectory(preferences: AutoBackupPreferences): string {
  return preferences.directory
    ? join(preferences.directory, CUSTOM_DIRECTORY_NAME)
    : defaultBaseDirectory()
}

function profileDirectory(base: string): string {
  return join(base, getActiveProfileId())
}

function hashSnapshotData(data: unknown): string {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex')
}

function listBackupFiles(directory: string): AutoBackupFileInfo[] {
  if (!existsSync(directory)) return []
  const files: AutoBackupFileInfo[] = []
  for (const fileName of readdirSync(directory)) {
    const parsed = parseAutoBackupFileName(fileName)
    if (!parsed) continue
    try {
      const { size } = statSync(join(directory, fileName))
      files.push({ fileName, kind: parsed.kind, createdAt: parsed.createdAt.toISOString(), size })
    } catch {
      // 목록을 읽는 사이 지워진 파일은 건너뛴다
    }
  }
  return files.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** 이 폴더의 가장 최근 백업 내용 해시 (앱을 다시 켠 뒤 첫 비교 때만 파일을 읽는다) */
function latestBackupHash(directory: string): string | null {
  const cached = lastHashByDirectory.get(directory)
  if (cached) return cached
  const latest = listBackupFiles(directory)[0]
  if (!latest) return null
  try {
    const parsed = JSON.parse(readFileSync(join(directory, latest.fileName), 'utf8')) as {
      data?: unknown
    }
    const hash = hashSnapshotData(parsed.data)
    lastHashByDirectory.set(directory, hash)
    return hash
  } catch {
    return null
  }
}

function pruneDirectory(directory: string): void {
  for (const fileName of selectExpiredAutoBackups(readdirSync(directory))) {
    try {
      unlinkSync(join(directory, fileName))
    } catch (error) {
      logger.warn(`[autoBackup] 오래된 백업을 지우지 못했습니다: ${fileName}`, error)
    }
  }
}

/**
 * 백업 파일을 남기고 경로를 돌려준다. 고른 폴더에 쓰지 못하면 기본 폴더에 남긴다.
 * skipIfUnchanged면 직전 백업과 내용이 같을 때 남기지 않고 null. 어디에도 쓰지 못하면 던진다
 */
function writeBackupFile(kind: AutoBackupKind, skipIfUnchanged: boolean): string | null {
  const now = new Date()
  const file = buildSnapshotFile(now.toISOString())
  const hash = hashSnapshotData(file.data)
  const preferences = readPreferences()
  const directories = [profileDirectory(baseDirectory(preferences))]
  if (preferences.directory) directories.push(profileDirectory(defaultBaseDirectory()))
  if (skipIfUnchanged && latestBackupHash(directories[0]) === hash) return null

  let failure: unknown = null
  for (const [index, directory] of directories.entries()) {
    try {
      mkdirSync(directory, { recursive: true })
      const filePath = join(directory, buildAutoBackupFileName(kind, now))
      writeFileAtomic(filePath, JSON.stringify(file))
      lastHashByDirectory.set(directory, hash)
      pruneDirectory(directory)
      lastError = index === 0 ? null : '백업 폴더에 저장하지 못해 기본 폴더에 저장했습니다.'
      return filePath
    } catch (error) {
      failure = error
      logger.error(`[autoBackup] ${kind} 백업을 ${directory}에 저장하지 못했습니다:`, error)
    }
  }
  lastError = '자동 백업을 저장하지 못했습니다.'
  throw failure instanceof Error ? failure : new Error(lastError)
}

/** 꺼져 있어도 항상 남기는 백업 (복원·가져오기 직전, 저장 데이터 보정 직전). 저장한 경로를 돌려주고 실패하면 던진다 */
export function writeAutoBackup(kind: 'restore' | 'migration'): string {
  return writeBackupFile(kind, false) as string
}

/** 켜져 있을 때만 남기는 백업 (변경 후·종료 시·주간 결산 직전). 실패해도 던지지 않는다 */
export function runAutoBackup(kind: 'change' | 'weekly'): void {
  // 가상 시간 테스트 중의 데이터는 실제 데이터가 아니다
  if (!readPreferences().enabled || isVirtualTimeActive()) return
  try {
    // 주간 결산 직전 백업은 결산 전 상태를 꼭 남긴다 — 내용이 같은 변경 백업이 있어도 그것은 7일 뒤 정리된다
    const filePath = writeBackupFile(kind, kind === 'change')
    if (filePath) logger.info(`[autoBackup] ${kind} 백업: ${filePath}`)
  } catch {
    // writeBackupFile이 로그와 lastError를 남겼다
  }
}

/** 저장이 끝날 때마다 부른다. 처음 바뀐 뒤 CHANGE_BACKUP_DELAY_MS가 지나면 한 번 백업한다 */
export function scheduleChangeBackup(): void {
  if (pendingChangeTimer) return
  pendingChangeTimer = setTimeout(() => {
    pendingChangeTimer = null
    runAutoBackup('change')
  }, CHANGE_BACKUP_DELAY_MS)
}

/** 기다리는 변경 백업이 있으면 지금 남긴다 (계정을 바꾸기 전 — 이전 계정 폴더에 남도록) */
export function flushPendingChangeBackup(): void {
  if (!pendingChangeTimer) return
  clearTimeout(pendingChangeTimer)
  pendingChangeTimer = null
  runAutoBackup('change')
}

/** 앱을 끌 때. 마지막 백업 뒤 바뀐 것이 있으면 남긴다 */
export function backupBeforeQuit(): void {
  if (pendingChangeTimer) {
    clearTimeout(pendingChangeTimer)
    pendingChangeTimer = null
  }
  runAutoBackup('change')
}

export function getAutoBackupStatus(): AutoBackupStatus {
  const preferences = readPreferences()
  const base = baseDirectory(preferences)
  let files: AutoBackupFileInfo[] = []
  let error = lastError
  try {
    files = listBackupFiles(profileDirectory(base))
  } catch {
    error = error ?? '백업 폴더를 읽지 못했습니다.'
  }
  if (preferences.directory && !existsSync(preferences.directory)) {
    error = error ?? '백업 폴더를 찾을 수 없습니다.'
  }
  return {
    enabled: preferences.enabled,
    directory: base,
    isCustomDirectory: preferences.directory !== null,
    files,
    lastError: error
  }
}

export function setAutoBackupEnabled(enabled: boolean): void {
  writePreferences({ ...readPreferences(), enabled })
  if (!enabled && pendingChangeTimer) {
    clearTimeout(pendingChangeTimer)
    pendingChangeTimer = null
  }
}

/** 백업 폴더를 바꾼다 (null이면 기본 폴더). 쓸 수 없는 폴더면 던진다 */
export function setAutoBackupDirectory(directory: string | null): void {
  if (directory) {
    const base = join(directory, CUSTOM_DIRECTORY_NAME)
    try {
      mkdirSync(base, { recursive: true })
      const probe = join(base, '.write-test')
      writeFileSync(probe, '', 'utf8')
      unlinkSync(probe)
    } catch (error) {
      logger.error('[autoBackup] 고른 폴더에 쓸 수 없습니다:', error)
      throw new Error('이 폴더에는 저장할 수 없습니다.')
    }
  }
  writePreferences({ ...readPreferences(), directory })
  lastError = null
}

/** 지금 계정 백업 폴더 (없으면 백업 폴더) — 폴더 열기 */
export function getAutoBackupOpenPath(): string {
  const base = baseDirectory(readPreferences())
  const directory = profileDirectory(base)
  return existsSync(directory) ? directory : base
}

/** 지금 계정 백업 폴더의 자동 백업 파일을 읽는다. 이름이 자동 백업 형식이 아니거나 없으면 던진다 */
export function readAutoBackupFile(fileName: unknown): unknown {
  const parsed = parseAutoBackupFileName(fileName)
  if (!parsed) throw new Error('자동 백업 파일이 아닙니다.')
  const filePath = join(profileDirectory(baseDirectory(readPreferences())), parsed.fileName)
  if (!existsSync(filePath)) throw new Error('백업 파일을 찾을 수 없습니다.')
  try {
    return JSON.parse(readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('백업 파일을 읽을 수 없습니다.')
  }
}
