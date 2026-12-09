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

export interface WeeklySnapshotPersistenceInput {
  existingHistory: WeeklyIncomeRecord[]
  /** 빈 주차(보스·드롭·가계부 기록이 모두 없음)면 null: 결산은 남기지 않고 초기화만 반영한다 */
  snapshotRecord: WeeklyIncomeRecord | null
  remainingDropRecords: DropRecord[]
  resetCharacters: Character[]
  nextResetTimestamps: ResetTimestamps
}

export interface DropStatePersistenceInput {
  dropRecords: DropRecord[]
  incomeHistory: WeeklyIncomeRecord[]
  /** 아이템 목록도 함께 바뀌었으면 같은 트랜잭션으로 쓴다 */
  dropItems?: DropItem[]
  /** 드롭 보관함도 함께 바뀌었으면 같은 트랜잭션으로 쓴다 (보관함 등록·판매·사용) */
  dropStorage?: DropStorageItem[]
}

export interface BootstrapPersistenceInput {
  settings: AppSettings
  characters: Character[]
  resetTimestamps: ResetTimestamps
  dropItems: DropItem[]
  dropRecords: DropRecord[]
  incomeHistory: WeeklyIncomeRecord[]
  pendingWeeklyResetRecord: WeeklyIncomeRecord | null
  bossPresets: BossPreset[]
  ledgerEntries: LedgerEntry[]
  characterProgressHistory?: CharacterProgressSnapshot[]
  potionSessionEntries?: PotionSessionEntry[]
}

/** 사냥 기록과 연동된 가계부 항목을 함께 쓴다 (한쪽만 저장되는 일이 없도록) */
export interface PotionSessionPersistenceInput {
  potionSessionEntries: PotionSessionEntry[]
  ledgerEntries: LedgerEntry[]
}

/** 저장소 전체 상태 (클라우드 불러오기·백업 가져오기로 한 번에 교체할 때 쓴다) */
export interface AppStateSnapshot {
  settings: AppSettings
  characters: Character[]
  resetTimestamps: ResetTimestamps
  dropItems: DropItem[]
  dropRecords: DropRecord[]
  incomeHistory: WeeklyIncomeRecord[]
  pendingWeeklyResetRecord: WeeklyIncomeRecord | null
  bossPresets: BossPreset[]
  ledgerEntries: LedgerEntry[]
  characterProgressHistory: CharacterProgressSnapshot[]
  potionSessionEntries: PotionSessionEntry[]
  dropStorage: DropStorageItem[]
  notesData: NotesData
}

export interface AppRepository {
  getCharacters(): Character[]
  setCharacters(characters: Character[]): void
  getSettings(): AppSettings
  setSettings(settings: AppSettings): void
  getResetTimestamps(): ResetTimestamps
  setResetTimestamps(timestamps: ResetTimestamps): void
  getDropItems(): DropItem[]
  setDropItems(items: DropItem[]): void
  getDropRecords(): DropRecord[]
  setDropRecords(records: DropRecord[]): void
  getIncomeHistory(): WeeklyIncomeRecord[]
  setIncomeHistory(history: WeeklyIncomeRecord[]): void
  setDropState(input: DropStatePersistenceInput): void
  getDropStorage(): DropStorageItem[]
  getNotesData(): NotesData
  setNotesData(data: NotesData): void
  getPendingWeeklyResetRecord(): WeeklyIncomeRecord | null
  setPendingWeeklyResetRecord(record: WeeklyIncomeRecord | null): void
  getBossPresets(): BossPreset[]
  setBossPresets(presets: BossPreset[]): void
  getLedgerEntries(): LedgerEntry[]
  setLedgerEntries(entries: LedgerEntry[]): void
  getCharacterProgressHistory(): CharacterProgressSnapshot[]
  setCharacterProgressHistory(history: CharacterProgressSnapshot[]): void
  getPotionSessionEntries(): PotionSessionEntry[]
  setPotionSessionEntries(entries: PotionSessionEntry[]): void
  setPotionSessionState(input: PotionSessionPersistenceInput): void
  persistWeeklySnapshot(input: WeeklySnapshotPersistenceInput): void
  persistBootstrapData(input: BootstrapPersistenceInput): void
  /** 모든 키를 한 번에 교체한다 (SQLite는 트랜잭션 하나) */
  replaceAppState(state: AppStateSnapshot): void
}
