import Store from 'electron-store'
import type {
  AppSettings,
  AppStore,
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
  AppRepository,
  AppStateSnapshot,
  BootstrapPersistenceInput,
  DropStatePersistenceInput,
  PotionSessionPersistenceInput,
  WeeklySnapshotPersistenceInput
} from './appRepository'
import { createLogger } from '../lib/logger'

const logger = createLogger('electronStore')

const StoreConstructor = ((Store as unknown as { default?: typeof Store }).default ??
  Store) as typeof Store

const electronStore = new StoreConstructor<AppStore>({
  name: 'app-data',
  defaults: {
    schemaVersion: 1,
    settings: {
      apiKey: '',
      goalAsset: 0,
      currentAsset: 0,
      cashPerHundredMillionWon: 0,
      goalStartAsset: 0,
      goalStartDate: ''
    },
    characters: [],
    resetTimestamps: {
      lastDailyReset: '2000-01-01T00:00:00.000Z',
      lastWeeklyReset: '2000-01-01T00:00:00.000Z',
      lastMonthlyReset: '2000-01-01T00:00:00.000Z'
    },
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
})

/**
 * 여러 키를 파일 쓰기 한 번으로 저장한다. electron-store는 부분 객체를 받지만 타입 선언은 전체 AppStore를 요구해 캐스팅한다.
 */
function setMany(values: Partial<AppStore>): void {
  electronStore.set(values as AppStore)
}

export class ElectronStoreRepository implements AppRepository {
  getCharacters(): Character[] {
    return electronStore.get('characters') ?? []
  }

  setCharacters(characters: Character[]): void {
    electronStore.set('characters', characters)
  }

  getSettings(): AppSettings {
    return electronStore.get('settings')
  }

  setSettings(settings: AppSettings): void {
    electronStore.set('settings', settings)
  }

  getResetTimestamps(): ResetTimestamps {
    return electronStore.get('resetTimestamps')
  }

  setResetTimestamps(timestamps: ResetTimestamps): void {
    electronStore.set('resetTimestamps', timestamps)
  }

  getDropItems(): DropItem[] {
    return electronStore.get('dropItems') ?? []
  }

  setDropItems(items: DropItem[]): void {
    electronStore.set('dropItems', items)
  }

  getDropRecords(): DropRecord[] {
    return electronStore.get('dropRecords') ?? []
  }

  setDropRecords(records: DropRecord[]): void {
    electronStore.set('dropRecords', records)
  }

  getIncomeHistory(): WeeklyIncomeRecord[] {
    return electronStore.get('incomeHistory') ?? []
  }

  setIncomeHistory(history: WeeklyIncomeRecord[]): void {
    electronStore.set('incomeHistory', history)
  }

  // electron-store는 객체로 set하면 여러 키를 파일 쓰기 한 번으로 저장한다
  setDropState(input: DropStatePersistenceInput): void {
    setMany({
      dropRecords: input.dropRecords,
      incomeHistory: input.incomeHistory,
      ...(input.dropItems && { dropItems: input.dropItems }),
      ...(input.dropStorage && { dropStorage: input.dropStorage })
    })
  }

  getDropStorage(): DropStorageItem[] {
    return electronStore.get('dropStorage') ?? []
  }

  getNotesData(): NotesData {
    return normalizeNotesData(electronStore.get('notesData'))
  }

  setNotesData(data: NotesData): void {
    electronStore.set('notesData', data)
  }

  setPotionSessionState(input: PotionSessionPersistenceInput): void {
    setMany({
      potionSessionEntries: input.potionSessionEntries,
      ledgerEntries: input.ledgerEntries
    })
  }

  getPendingWeeklyResetRecord(): WeeklyIncomeRecord | null {
    return electronStore.get('pendingWeeklyResetRecord') ?? null
  }

  setPendingWeeklyResetRecord(record: WeeklyIncomeRecord | null): void {
    electronStore.set('pendingWeeklyResetRecord', record ?? null)
  }

  getBossPresets(): BossPreset[] {
    return electronStore.get('bossPresets') ?? []
  }

  setBossPresets(presets: BossPreset[]): void {
    electronStore.set('bossPresets', presets)
  }

  getLedgerEntries(): LedgerEntry[] {
    return electronStore.get('ledgerEntries') ?? []
  }

  setLedgerEntries(entries: LedgerEntry[]): void {
    electronStore.set('ledgerEntries', entries)
  }

  getCharacterProgressHistory(): CharacterProgressSnapshot[] {
    return electronStore.get('characterProgressHistory') ?? []
  }

  setCharacterProgressHistory(history: CharacterProgressSnapshot[]): void {
    electronStore.set('characterProgressHistory', history)
  }

  getPotionSessionEntries(): PotionSessionEntry[] {
    return electronStore.get('potionSessionEntries') ?? []
  }

  setPotionSessionEntries(entries: PotionSessionEntry[]): void {
    electronStore.set('potionSessionEntries', entries)
  }

  persistWeeklySnapshot(input: WeeklySnapshotPersistenceInput): void {
    const snapshotRecord = input.snapshotRecord
    try {
      if (snapshotRecord) {
        const currentHistory: WeeklyIncomeRecord[] = electronStore.get('incomeHistory') ?? []
        // 결산은 개수 제한 없이 모두 보존한다
        const merged = [
          snapshotRecord,
          ...currentHistory.filter((r) => r.weekKey !== snapshotRecord.weekKey)
        ]
        logger.info('[electronStoreRepository] persistWeeklySnapshot ->', {
          weekKey: snapshotRecord.weekKey,
          incomingExistingLength: input.existingHistory.length,
          currentStoredLength: currentHistory.length,
          mergedLength: merged.length
        })

        electronStore.set('incomeHistory', merged)
        electronStore.set('pendingWeeklyResetRecord', snapshotRecord)
      }
      electronStore.set('dropRecords', input.remainingDropRecords)
      electronStore.set('characters', input.resetCharacters)
      electronStore.set('resetTimestamps', input.nextResetTimestamps)
    } catch (err) {
      logger.error('[electronStoreRepository] persistWeeklySnapshot error:', err)
      // Fallback to previous behavior to avoid losing snapshot entirely
      if (snapshotRecord) {
        electronStore.set('incomeHistory', [
          snapshotRecord,
          ...input.existingHistory.filter((r) => r.weekKey !== snapshotRecord.weekKey)
        ])
        electronStore.set('pendingWeeklyResetRecord', snapshotRecord)
      }
      electronStore.set('dropRecords', input.remainingDropRecords)
      electronStore.set('characters', input.resetCharacters)
      electronStore.set('resetTimestamps', input.nextResetTimestamps)
    }
  }

  persistBootstrapData(input: BootstrapPersistenceInput): void {
    setMany({
      settings: input.settings,
      characters: input.characters,
      resetTimestamps: input.resetTimestamps,
      dropItems: input.dropItems,
      dropRecords: input.dropRecords,
      incomeHistory: input.incomeHistory,
      pendingWeeklyResetRecord: input.pendingWeeklyResetRecord,
      bossPresets: input.bossPresets,
      ledgerEntries: input.ledgerEntries,
      ...(input.characterProgressHistory && {
        characterProgressHistory: input.characterProgressHistory
      }),
      ...(input.potionSessionEntries && { potionSessionEntries: input.potionSessionEntries })
    })
  }

  replaceAppState(state: AppStateSnapshot): void {
    setMany({ ...state })
  }
}

export const appRepository: AppRepository = new ElectronStoreRepository()
