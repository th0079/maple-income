import { app } from 'electron'
import { join, dirname } from 'node:path'
import { existsSync } from 'node:fs'
import Database from 'better-sqlite3'
import type {
  AppSettings,
  BossPreset,
  Character,
  CharacterProgressSnapshot,
  DropItem,
  DropRecord,
  DropStorageItem,
  LedgerEntry,
  NotesData,
  PotionSessionEntry,
  ResetTimestamps,
  WeeklyIncomeRecord
} from '@shared/types'
import { createEmptyNotesData, normalizeNotesData } from '@shared/types'
import type {
  SqliteDebugRecord,
  SqliteDebugSearchParams,
  SqliteDebugSearchResult,
  SqliteDebugTable,
  SqliteDebugTableFilter
} from '@shared/dbDebug'
import type {
  AppRepository,
  AppStateSnapshot,
  BootstrapPersistenceInput,
  DropStatePersistenceInput,
  PotionSessionPersistenceInput,
  WeeklySnapshotPersistenceInput
} from './appRepository'
import { createLogger } from '../lib/logger'

const logger = createLogger('sqlite')

type AppStateRecordMap = AppStateSnapshot

type AppStateKey = keyof AppStateRecordMap
type MigrationStatus = 'electron-store' | 'sqlite-existing' | 'empty'
type SqliteDebugRow = {
  key: string
  value: string
  updated_at: string
}

const SQLITE_FILENAME = 'app-data.db'
const DEFAULT_DEBUG_SEARCH_LIMIT = 20
const MAX_DEBUG_SEARCH_LIMIT = 100

const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  goalAsset: 0,
  currentAsset: 0,
  cashPerHundredMillionWon: 0,
  goalStartAsset: 0,
  goalStartDate: ''
}

const DEFAULT_RESET_TIMESTAMPS: ResetTimestamps = {
  lastDailyReset: '2000-01-01T00:00:00.000Z',
  lastWeeklyReset: '2000-01-01T00:00:00.000Z',
  lastMonthlyReset: '2000-01-01T00:00:00.000Z'
}

const DEFAULT_APP_STATE: AppStateRecordMap = {
  characters: [],
  settings: DEFAULT_SETTINGS,
  resetTimestamps: DEFAULT_RESET_TIMESTAMPS,
  dropItems: [],
  dropRecords: [],
  incomeHistory: [],
  pendingWeeklyResetRecord: null,
  bossPresets: [],
  ledgerEntries: [],
  characterProgressHistory: [],
  potionSessionEntries: [],
  dropStorage: [],
  notesData: createEmptyNotesData()
}

function cloneDefaultValue<TKey extends AppStateKey>(key: TKey): AppStateRecordMap[TKey] {
  return structuredClone(DEFAULT_APP_STATE[key])
}

function getDatabaseFilePath(): string {
  const filename = !app.isPackaged ? 'app-data.dev.db' : SQLITE_FILENAME
  return join(app.getPath('userData'), filename)
}

/** 이 기기에 SQLite 저장 파일이 이미 있는지 (한 번이라도 SQLite로 저장한 적이 있는지) */
export function sqliteDatabaseFileExists(): boolean {
  return existsSync(getDatabaseFilePath())
}

function resolveDatabasePath(): string {
  const targetPath = getDatabaseFilePath()

  if (!app.isPackaged && !existsSync(targetPath)) {
    const parentProdPath = join(dirname(app.getPath('userData')), SQLITE_FILENAME)
    const currentProdPath = join(app.getPath('userData'), SQLITE_FILENAME)
    const sourcePath = existsSync(parentProdPath)
      ? parentProdPath
      : existsSync(currentProdPath)
        ? currentProdPath
        : null

    if (sourcePath) {
      try {
        // 파일 복사는 WAL에만 있는 최근 변경을 빠뜨린다. 읽기 전용으로 열어 VACUUM INTO로 복제한다
        const source = new Database(sourcePath, { readonly: true, fileMustExist: true })
        try {
          source.exec(`VACUUM INTO '${targetPath.replace(/'/g, "''")}'`)
        } finally {
          source.close()
        }
        logger.info(`[sqliteRepository] Initialized dev database from ${sourcePath}`)
      } catch (e) {
        logger.error('[sqliteRepository] Failed to copy prod DB to dev DB:', e)
      }
    }
  }

  return targetPath
}

function normalizeDebugLimit(limit?: number): number {
  if (!limit || Number.isNaN(limit)) {
    return DEFAULT_DEBUG_SEARCH_LIMIT
  }

  return Math.max(1, Math.min(MAX_DEBUG_SEARCH_LIMIT, Math.trunc(limit)))
}

function resolveDebugTables(table: SqliteDebugTableFilter = 'all'): SqliteDebugTable[] {
  return table === 'all' ? ['app_state', 'app_meta'] : [table]
}

function buildDebugSearchQuery(table: SqliteDebugTable, hasQuery: boolean): string {
  return `
    SELECT key, value, updated_at
    FROM ${table}
    ${hasQuery ? 'WHERE key LIKE ? OR value LIKE ?' : ''}
    ORDER BY updated_at DESC, key ASC
  `
}

function formatValuePreview(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 180)
}

function describeValue(value: string): Pick<SqliteDebugRecord, 'itemCount' | 'valueType'> {
  try {
    const parsed = JSON.parse(value) as unknown

    if (Array.isArray(parsed)) {
      return { valueType: 'array', itemCount: parsed.length }
    }

    if (parsed === null) {
      return { valueType: 'null', itemCount: null }
    }

    switch (typeof parsed) {
      case 'object':
        return { valueType: 'object', itemCount: Object.keys(parsed).length }
      case 'string':
        return { valueType: 'string', itemCount: null }
      case 'number':
        return { valueType: 'number', itemCount: null }
      case 'boolean':
        return { valueType: 'boolean', itemCount: null }
      default:
        return { valueType: 'unknown', itemCount: null }
    }
  } catch {
    return { valueType: 'unknown', itemCount: null }
  }
}

function mapDebugRows(table: SqliteDebugTable, rows: SqliteDebugRow[]): SqliteDebugRecord[] {
  return rows.map((row) => {
    const valueSummary = describeValue(row.value)

    return {
      table,
      key: row.key,
      updatedAt: row.updated_at,
      value: row.value,
      valuePreview: formatValuePreview(row.value),
      valueType: valueSummary.valueType,
      itemCount: valueSummary.itemCount
    }
  })
}

export function searchSqliteDebugRecords(
  params: SqliteDebugSearchParams,
  databasePath: string = resolveDatabasePath()
): SqliteDebugSearchResult {
  const query = params.query.trim()
  const table = params.table ?? 'all'
  const limit = normalizeDebugLimit(params.limit)
  const tables = resolveDebugTables(table)
  const database = new Database(databasePath, { readonly: true, fileMustExist: true })

  try {
    const likeQuery = `%${query}%`
    const records = tables
      .flatMap((currentTable) => {
        const statement = database.prepare(buildDebugSearchQuery(currentTable, query.length > 0))
        const rows = (
          query.length > 0 ? statement.all(likeQuery, likeQuery) : statement.all()
        ) as SqliteDebugRow[]

        return mapDebugRows(currentTable, rows)
      })
      .sort((left, right) => {
        if (left.updatedAt === right.updatedAt) {
          return left.key.localeCompare(right.key)
        }

        return right.updatedAt.localeCompare(left.updatedAt)
      })

    return {
      databasePath,
      query,
      table,
      total: records.length,
      truncated: records.length > limit,
      records: records.slice(0, limit)
    }
  } finally {
    database.close()
  }
}

export class SqliteRepository implements AppRepository {
  private readonly database: Database.Database

  constructor(databasePath: string = resolveDatabasePath()) {
    this.database = new Database(databasePath)
    this.initialize()
  }

  getDatabasePath(): string {
    return this.database.name
  }

  isMigrationComplete(): boolean {
    const row = this.database
      .prepare("SELECT value FROM app_meta WHERE key = 'migration_source'")
      .get() as { value: string } | undefined
    return Boolean(row?.value)
  }

  markMigrationComplete(source: MigrationStatus): void {
    this.database
      .prepare(
        `
        INSERT INTO app_meta (key, value, updated_at)
        VALUES ('migration_source', ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at
      `
      )
      .run(source)
  }

  getCharacters(): Character[] {
    return this.read('characters')
  }

  setCharacters(characters: Character[]): void {
    this.write('characters', characters)
  }

  getSettings(): AppSettings {
    return this.read('settings')
  }

  setSettings(settings: AppSettings): void {
    this.write('settings', settings)
  }

  getResetTimestamps(): ResetTimestamps {
    return this.read('resetTimestamps')
  }

  setResetTimestamps(timestamps: ResetTimestamps): void {
    this.write('resetTimestamps', timestamps)
  }

  getDropItems(): DropItem[] {
    return this.read('dropItems')
  }

  setDropItems(items: DropItem[]): void {
    this.write('dropItems', items)
  }

  getDropRecords(): DropRecord[] {
    return this.read('dropRecords')
  }

  setDropRecords(records: DropRecord[]): void {
    this.write('dropRecords', records)
  }

  getIncomeHistory(): WeeklyIncomeRecord[] {
    return this.read('incomeHistory')
  }

  setIncomeHistory(history: WeeklyIncomeRecord[]): void {
    this.write('incomeHistory', history)
  }

  setDropState(input: DropStatePersistenceInput): void {
    const persist = this.database.transaction((payload: DropStatePersistenceInput) => {
      if (payload.dropItems) this.write('dropItems', payload.dropItems)
      if (payload.dropStorage) this.write('dropStorage', payload.dropStorage)
      this.write('dropRecords', payload.dropRecords)
      this.write('incomeHistory', payload.incomeHistory)
    })

    persist(input)
  }

  getDropStorage(): DropStorageItem[] {
    return this.read('dropStorage')
  }

  getNotesData(): NotesData {
    return normalizeNotesData(this.read('notesData'))
  }

  setNotesData(data: NotesData): void {
    this.write('notesData', data)
  }

  getPendingWeeklyResetRecord(): WeeklyIncomeRecord | null {
    return this.read('pendingWeeklyResetRecord')
  }

  setPendingWeeklyResetRecord(record: WeeklyIncomeRecord | null): void {
    this.write('pendingWeeklyResetRecord', record)
  }

  getBossPresets(): BossPreset[] {
    return this.read('bossPresets')
  }

  setBossPresets(presets: BossPreset[]): void {
    this.write('bossPresets', presets)
  }

  getLedgerEntries(): LedgerEntry[] {
    return this.read('ledgerEntries')
  }

  setLedgerEntries(entries: LedgerEntry[]): void {
    this.write('ledgerEntries', entries)
  }

  getCharacterProgressHistory(): CharacterProgressSnapshot[] {
    return this.read('characterProgressHistory')
  }

  setCharacterProgressHistory(history: CharacterProgressSnapshot[]): void {
    this.write('characterProgressHistory', history)
  }

  getPotionSessionEntries(): PotionSessionEntry[] {
    return this.read('potionSessionEntries')
  }

  setPotionSessionEntries(entries: PotionSessionEntry[]): void {
    this.write('potionSessionEntries', entries)
  }

  persistWeeklySnapshot(input: WeeklySnapshotPersistenceInput): void {
    const persist = this.database.transaction((payload: WeeklySnapshotPersistenceInput) => {
      const snapshotRecord = payload.snapshotRecord
      if (snapshotRecord) {
        // 결산은 개수 제한 없이 모두 보존한다
        const currentHistory = payload.existingHistory.filter(
          (r) => r.weekKey !== snapshotRecord.weekKey
        )
        this.write('incomeHistory', [snapshotRecord, ...currentHistory])
        this.write('pendingWeeklyResetRecord', snapshotRecord)
      }
      this.write('dropRecords', payload.remainingDropRecords)
      this.write('characters', payload.resetCharacters)
      this.write('resetTimestamps', payload.nextResetTimestamps)
    })

    persist(input)
  }

  persistBootstrapData(input: BootstrapPersistenceInput): void {
    const persist = this.database.transaction((payload: BootstrapPersistenceInput) => {
      this.write('settings', payload.settings)
      this.write('characters', payload.characters)
      this.write('resetTimestamps', payload.resetTimestamps)
      this.write('dropItems', payload.dropItems)
      this.write('dropRecords', payload.dropRecords)
      this.write('incomeHistory', payload.incomeHistory)
      this.write('pendingWeeklyResetRecord', payload.pendingWeeklyResetRecord)
      this.write('bossPresets', payload.bossPresets)
      this.write('ledgerEntries', payload.ledgerEntries)
      if (payload.characterProgressHistory) {
        this.write('characterProgressHistory', payload.characterProgressHistory)
      }
      if (payload.potionSessionEntries) {
        this.write('potionSessionEntries', payload.potionSessionEntries)
      }
    })

    persist(input)
  }

  setPotionSessionState(input: PotionSessionPersistenceInput): void {
    const persist = this.database.transaction((payload: PotionSessionPersistenceInput) => {
      this.write('potionSessionEntries', payload.potionSessionEntries)
      this.write('ledgerEntries', payload.ledgerEntries)
    })

    persist(input)
  }

  replaceAppState(nextState: AppStateSnapshot): void {
    const replaceState = this.database.transaction((payload: AppStateRecordMap) => {
      for (const key of Object.keys(payload) as AppStateKey[]) {
        this.write(key, payload[key])
      }
    })

    replaceState(nextState)
  }

  close(): void {
    this.database.close()
  }

  private initialize(): void {
    this.database.pragma('journal_mode = WAL')
    this.database.pragma('foreign_keys = ON')
    this.database.exec(`
      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `)

    const seed = this.database.transaction(() => {
      for (const key of Object.keys(DEFAULT_APP_STATE) as AppStateKey[]) {
        const exists = this.database
          .prepare('SELECT 1 FROM app_state WHERE key = ? LIMIT 1')
          .get(key) as { 1: number } | undefined
        if (!exists) {
          this.write(key, cloneDefaultValue(key))
        }
      }
    })

    seed()
  }

  private read<TKey extends AppStateKey>(key: TKey): AppStateRecordMap[TKey] {
    const row = this.database.prepare('SELECT value FROM app_state WHERE key = ?').get(key) as
      | { value: string }
      | undefined

    if (!row) {
      const fallback = cloneDefaultValue(key)
      this.write(key, fallback)
      return fallback
    }

    return JSON.parse(row.value) as AppStateRecordMap[TKey]
  }

  private write<TKey extends AppStateKey>(key: TKey, value: AppStateRecordMap[TKey]): void {
    this.database
      .prepare(
        `
        INSERT INTO app_state (key, value, updated_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at
      `
      )
      .run(key, JSON.stringify(value))
  }
}

export function createSqliteRepository(databasePath?: string): SqliteRepository {
  return new SqliteRepository(databasePath)
}

export function getDefaultSqliteDatabasePath(): string {
  return resolveDatabasePath()
}
