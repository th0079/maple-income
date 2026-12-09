import { DEFAULT_PROFILE_ID, type AppSettings, type ResetTimestamps } from '@shared/types'
import type { AppRepository, AppStateSnapshot } from './appRepository'
import { appRepository as electronStoreRepository } from './electronStoreRepository'
import { createSqliteRepository, sqliteDatabaseFileExists } from './sqliteRepository'
import { createLogger } from '../lib/logger'

const logger = createLogger('store')

const DEFAULT_RESET_TIMESTAMPS: ResetTimestamps = {
  lastDailyReset: '2000-01-01T00:00:00.000Z',
  lastWeeklyReset: '2000-01-01T00:00:00.000Z',
  lastMonthlyReset: '2000-01-01T00:00:00.000Z'
}

function readSnapshot(repository: AppRepository): AppStateSnapshot {
  return {
    characters: repository.getCharacters(),
    settings: repository.getSettings(),
    resetTimestamps: repository.getResetTimestamps(),
    dropItems: repository.getDropItems(),
    dropRecords: repository.getDropRecords(),
    incomeHistory: repository.getIncomeHistory(),
    pendingWeeklyResetRecord: repository.getPendingWeeklyResetRecord(),
    bossPresets: repository.getBossPresets(),
    ledgerEntries: repository.getLedgerEntries(),
    characterProgressHistory: repository.getCharacterProgressHistory(),
    potionSessionEntries: repository.getPotionSessionEntries(),
    dropStorage: repository.getDropStorage(),
    notesData: repository.getNotesData()
  }
}

function hasMeaningfulSettings(settings: AppSettings): boolean {
  return Boolean(
    settings.apiKey ||
    settings.goalAsset ||
    settings.currentAsset ||
    settings.cashPerHundredMillionWon ||
    settings.goalStartAsset ||
    settings.goalStartDate
  )
}

function hasMeaningfulResetTimestamps(timestamps: ResetTimestamps): boolean {
  return (
    timestamps.lastDailyReset !== DEFAULT_RESET_TIMESTAMPS.lastDailyReset ||
    timestamps.lastWeeklyReset !== DEFAULT_RESET_TIMESTAMPS.lastWeeklyReset ||
    timestamps.lastMonthlyReset !== DEFAULT_RESET_TIMESTAMPS.lastMonthlyReset
  )
}

function hasMeaningfulAppState(snapshot: AppStateSnapshot): boolean {
  return Boolean(
    snapshot.characters.length ||
    snapshot.dropItems.length ||
    snapshot.dropRecords.length ||
    snapshot.incomeHistory.length ||
    snapshot.pendingWeeklyResetRecord ||
    snapshot.bossPresets.length ||
    snapshot.ledgerEntries.length ||
    snapshot.characterProgressHistory.length ||
    snapshot.potionSessionEntries.length ||
    snapshot.dropStorage.length ||
    snapshot.notesData.notes.length ||
    snapshot.notesData.bossClearTimes.length ||
    snapshot.notesData.equipmentSnapshots.length ||
    snapshot.notesData.specGoals.length ||
    snapshot.notesData.bossParties.length ||
    snapshot.notesData.savedPartyMembers.length ||
    snapshot.notesData.links.length ||
    hasMeaningfulSettings(snapshot.settings) ||
    hasMeaningfulResetTimestamps(snapshot.resetTimestamps)
  )
}

function migrateSnapshot(
  target: ReturnType<typeof createSqliteRepository>,
  snapshot: AppStateSnapshot
): void {
  target.replaceAppState(snapshot)
}

/**
 * 계정의 저장소를 연다. 기본 계정은 처음부터 쓰던 app-data.db(예전 electron-store 데이터 이전 포함),
 * 나머지 계정은 계정별 SQLite 파일(databasePath)을 연다. 계정별 파일을 열지 못하면 오류를 던진다
 * (계정 전환이 실패하고 이전 계정을 그대로 쓴다)
 */
export function resolveAppRepository(
  profileId: string = DEFAULT_PROFILE_ID,
  databasePath?: string
): AppRepository {
  if (profileId !== DEFAULT_PROFILE_ID) {
    const repository = createSqliteRepository(databasePath)
    if (!repository.isMigrationComplete()) repository.markMigrationComplete('empty')
    return repository
  }
  try {
    const sqliteRepository = createSqliteRepository()
    if (sqliteRepository.isMigrationComplete()) {
      return sqliteRepository
    }

    const sqliteSnapshot = readSnapshot(sqliteRepository)
    if (hasMeaningfulAppState(sqliteSnapshot)) {
      sqliteRepository.markMigrationComplete('sqlite-existing')
      return sqliteRepository
    }

    const electronSnapshot = readSnapshot(electronStoreRepository)
    if (hasMeaningfulAppState(electronSnapshot)) {
      migrateSnapshot(sqliteRepository, electronSnapshot)
      sqliteRepository.markMigrationComplete('electron-store')
      logger.info('[store] Migrated app data from electron-store to SQLite')
      return sqliteRepository
    }

    sqliteRepository.markMigrationComplete('empty')
    return sqliteRepository
  } catch (error) {
    if (sqliteDatabaseFileExists()) {
      // 실제 데이터는 SQLite 파일에 있다. 예전 electron-store 데이터에 쓰면 다음 실행에서 사라지므로 읽기 전용으로 연다
      logger.error('[store] SQLite를 열지 못해 읽기 전용으로 실행합니다', error)
      repositoryWarning =
        '저장 파일(SQLite)을 열지 못해 읽기 전용으로 실행 중입니다. 지금 보이는 데이터는 예전 것일 수 있고, 저장은 되지 않습니다. 앱을 다시 시작해 보고, 계속되면 로그 파일과 함께 문의해 주세요.'
      return createReadOnlyRepository(electronStoreRepository)
    }
    logger.error(
      '[store] Failed to initialize SQLite repository, falling back to electron-store',
      error
    )
    return electronStoreRepository
  }
}

let repositoryWarning: string | null = null

/** 저장소를 정상적으로 열지 못했을 때 사용자에게 보여 줄 안내 (정상이면 null) */
export function getRepositoryWarning(): string | null {
  return repositoryWarning
}

export class ReadOnlyRepositoryError extends Error {
  constructor() {
    super('저장 파일을 열지 못해 읽기 전용으로 실행 중입니다. 앱을 다시 시작해 주세요.')
    this.name = 'ReadOnlyRepositoryError'
  }
}

/** 읽기는 그대로 하고 쓰기(set·persist·replace·patch)는 모두 거부하는 저장소 */
function createReadOnlyRepository(base: AppRepository): AppRepository {
  return new Proxy(base, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver)
      if (typeof property === 'string' && /^(set|persist|replace|patch)/.test(property)) {
        return () => {
          throw new ReadOnlyRepositoryError()
        }
      }
      return typeof value === 'function' ? value.bind(target) : value
    }
  })
}
