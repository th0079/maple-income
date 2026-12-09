import type { AppSettings, NotesData, ResetTimestamps } from '@shared/types'
import type {
  AppRepository,
  AppStateSnapshot,
  BootstrapPersistenceInput,
  DropStatePersistenceInput,
  PotionSessionPersistenceInput,
  WeeklySnapshotPersistenceInput
} from './repository/appRepository'
import { resolveAppRepository } from './repository/repositoryResolver'
import { getActiveProfileId, profileDatabasePath } from './lib/profiles'

/** 지금 쓰는 계정의 저장소 (계정을 바꾸면 reopenRepository로 닫고 다음 요청 때 새 계정 것을 연다) */
let resolvedRepository: AppRepository | null = null
let resolvedDatabasePath: string | null = null

function getRepository(): AppRepository {
  if (!resolvedRepository) {
    const profileId = getActiveProfileId()
    const databasePath = profileDatabasePath(profileId)
    resolvedRepository = resolveAppRepository(profileId, databasePath)
    resolvedDatabasePath = databasePath
  }

  return resolvedRepository
}

/** 지금 계정의 저장소를 닫는다. 다음 저장소 요청 때 활성 계정의 저장소를 연다 (계정 전환) */
export function reopenRepository(): void {
  const current = resolvedRepository as (AppRepository & { close?: () => void }) | null
  resolvedRepository = null
  resolvedDatabasePath = null
  try {
    current?.close?.()
  } catch {
    // 이미 닫혔으면 그대로 둔다
  }
}

/** 지금 계정의 SQLite 파일 경로 (개발용 DB 검색) */
export function getActiveDatabasePath(): string {
  getRepository()
  return resolvedDatabasePath ?? profileDatabasePath(getActiveProfileId())
}

interface AppStore extends AppRepository {
  /** 설정 일부만 바꾼다. Main에서 읽고 합치고 쓰므로 다른 창의 저장과 섞이지 않는다 */
  patchSettings(partial: Partial<AppSettings>): AppSettings
  /** 초기화 시각 일부만 바꾼다 (Renderer는 일간·월간, Main은 주간을 쓴다) */
  patchResetTimestamps(partial: Partial<ResetTimestamps>): ResetTimestamps
}

const store: AppStore = {
  getCharacters: () => getRepository().getCharacters(),
  setCharacters: (characters) => getRepository().setCharacters(characters),
  getSettings: () => getRepository().getSettings(),
  setSettings: (settings) => getRepository().setSettings(settings),
  getResetTimestamps: () => getRepository().getResetTimestamps(),
  setResetTimestamps: (timestamps) => getRepository().setResetTimestamps(timestamps),
  getDropItems: () => getRepository().getDropItems(),
  setDropItems: (items) => getRepository().setDropItems(items),
  getDropRecords: () => getRepository().getDropRecords(),
  setDropRecords: (records) => getRepository().setDropRecords(records),
  getIncomeHistory: () => getRepository().getIncomeHistory(),
  setIncomeHistory: (history) => getRepository().setIncomeHistory(history),
  setDropState: (input: DropStatePersistenceInput) => getRepository().setDropState(input),
  getDropStorage: () => getRepository().getDropStorage(),
  getNotesData: () => getRepository().getNotesData(),
  setNotesData: (data: NotesData) => getRepository().setNotesData(data),
  getPendingWeeklyResetRecord: () => getRepository().getPendingWeeklyResetRecord(),
  setPendingWeeklyResetRecord: (record) => getRepository().setPendingWeeklyResetRecord(record),
  getBossPresets: () => getRepository().getBossPresets(),
  setBossPresets: (presets) => getRepository().setBossPresets(presets),
  getLedgerEntries: () => getRepository().getLedgerEntries(),
  setLedgerEntries: (entries) => getRepository().setLedgerEntries(entries),
  getCharacterProgressHistory: () => getRepository().getCharacterProgressHistory(),
  setCharacterProgressHistory: (history) => getRepository().setCharacterProgressHistory(history),
  getPotionSessionEntries: () => getRepository().getPotionSessionEntries(),
  setPotionSessionEntries: (entries) => getRepository().setPotionSessionEntries(entries),
  persistWeeklySnapshot: (input: WeeklySnapshotPersistenceInput) =>
    getRepository().persistWeeklySnapshot(input),
  setPotionSessionState: (input: PotionSessionPersistenceInput) =>
    getRepository().setPotionSessionState(input),
  persistBootstrapData: (input: BootstrapPersistenceInput) =>
    getRepository().persistBootstrapData(input),
  replaceAppState: (state: AppStateSnapshot) => getRepository().replaceAppState(state),
  patchSettings: (partial) => {
    const repository = getRepository()
    const next = { ...repository.getSettings(), ...partial }
    repository.setSettings(next)
    return next
  },
  patchResetTimestamps: (partial) => {
    const repository = getRepository()
    const next = { ...repository.getResetTimestamps(), ...partial }
    repository.setResetTimestamps(next)
    return next
  }
}

export default store
