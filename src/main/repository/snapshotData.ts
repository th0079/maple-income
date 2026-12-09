import { app } from 'electron'
import store from '../store'
import { notifyStoreChanged } from '../ipc/storeNotifications'
import { removeManualLockIncome } from '../lib/historyMigrations'
import { migrateCharactersLegacyLocks, migratePresetsLegacyLocks } from '@shared/bossLock'
import {
  migrateCharactersSeasonBoss,
  migrateNotesDataSeasonBoss,
  migratePresetsSeasonBoss,
  migrateSeasonBossPricesSetting,
  migrateWeeklyRecordSeasonBoss
} from '@shared/seasonBossMigration'
import { getUserProfile, setUserProfileRecord } from '../lib/profiles'
import { redactApiKeyFragment, restoreApiKeyFragment } from '../lib/nexonResponse'
import {
  BACKUP_FILE_APP_ID,
  BACKUP_FILE_FORMAT_VERSION,
  normalizeNotesData,
  type BackupData,
  type BackupFile
} from '@shared/types'

/**
 * 전체 로컬 데이터 스냅샷 (백업 파일 · 클라우드 저장 공용)
 * API 키는 기기 로컬 전용이므로 스냅샷에 포함하지 않는다.
 * 프로필 이미지는 용량이 커 클라우드에는 올리지 않고 백업 파일에만 담는다.
 */

export interface SnapshotOptions {
  /** 클라우드 업로드용 스냅샷이면 true (프로필 이미지 제외) */
  forCloud?: boolean
}

const ARRAY_KEYS = [
  'characters',
  'dropItems',
  'dropRecords',
  'incomeHistory',
  'bossPresets',
  'ledgerEntries',
  'characterProgressHistory',
  'potionSessionEntries'
] as const satisfies ReadonlyArray<keyof BackupData>

export function collectSnapshotData({ forCloud = false }: SnapshotOptions = {}): BackupData {
  // 유저 프로필은 계정 공통(profiles.json)이라 계정 설정이 아닌 그 값을 담는다 (예전 버전도 읽을 수 있는 자리)
  const user = getUserProfile()
  const settings = {
    ...store.getSettings(),
    apiKey: '',
    userNickname: user.nickname,
    userAvatar: user.avatar
  }
  if (forCloud) settings.userAvatar = ''

  return {
    settings,
    characters: store.getCharacters(),
    resetTimestamps: store.getResetTimestamps(),
    dropItems: store.getDropItems(),
    dropRecords: store.getDropRecords(),
    incomeHistory: store.getIncomeHistory(),
    pendingWeeklyResetRecord: store.getPendingWeeklyResetRecord(),
    bossPresets: store.getBossPresets(),
    ledgerEntries: store.getLedgerEntries(),
    characterProgressHistory: store.getCharacterProgressHistory(),
    potionSessionEntries: store.getPotionSessionEntries(),
    dropStorage: store.getDropStorage(),
    notesData: store.getNotesData()
  }
}

export function buildSnapshotFile(exportedAt: string, options: SnapshotOptions = {}): BackupFile {
  return {
    app: BACKUP_FILE_APP_ID,
    formatVersion: BACKUP_FILE_FORMAT_VERSION,
    appVersion: app.getVersion(),
    exportedAt,
    // 식별자에 섞인 API 키 조각은 백업 파일·클라우드에 남기지 않는다 (불러올 때 applySnapshotData가 되돌린다)
    data: redactApiKeyFragment(collectSnapshotData(options), store.getSettings().apiKey)
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 스냅샷 구조를 검증하고, 문제가 있으면 사용자에게 보여줄 오류 메시지를 반환한다. */
export function parseSnapshotFile(parsed: unknown): { file: BackupFile } | { error: string } {
  if (!isPlainObject(parsed) || parsed.app !== BACKUP_FILE_APP_ID) {
    return { error: '메이플 수익 백업 데이터가 아닙니다.' }
  }
  if (
    typeof parsed.formatVersion !== 'number' ||
    parsed.formatVersion > BACKUP_FILE_FORMAT_VERSION
  ) {
    return {
      error: '더 최신 버전의 앱에서 만든 데이터입니다. 앱을 업데이트한 뒤 다시 시도하세요.'
    }
  }

  const data = parsed.data
  if (
    !isPlainObject(data) ||
    !isPlainObject(data.settings) ||
    !isPlainObject(data.resetTimestamps)
  ) {
    return { error: '데이터가 손상되었습니다.' }
  }
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(data[key])) {
      return { error: `데이터가 손상되었습니다. (${key})` }
    }
  }
  // 드롭 보관함은 예전 버전 데이터에 없으므로 있을 때만 검사한다
  if (data.dropStorage !== undefined && !Array.isArray(data.dropStorage)) {
    return { error: '데이터가 손상되었습니다. (dropStorage)' }
  }
  // 노트 데이터도 예전 버전 데이터에 없으므로 있을 때만 검사한다
  if (data.notesData !== undefined) {
    if (
      !isPlainObject(data.notesData) ||
      !Array.isArray(data.notesData.notes) ||
      !Array.isArray(data.notesData.bossClearTimes) ||
      !Array.isArray(data.notesData.equipmentSnapshots) ||
      (data.notesData.specGoals !== undefined && !Array.isArray(data.notesData.specGoals)) ||
      (data.notesData.bossParties !== undefined && !Array.isArray(data.notesData.bossParties)) ||
      (data.notesData.savedPartyMembers !== undefined &&
        !Array.isArray(data.notesData.savedPartyMembers)) ||
      (data.notesData.links !== undefined && !Array.isArray(data.notesData.links))
    ) {
      return { error: '데이터가 손상되었습니다. (notesData)' }
    }
  }
  if (data.pendingWeeklyResetRecord !== null && !isPlainObject(data.pendingWeeklyResetRecord)) {
    return { error: '데이터가 손상되었습니다. (pendingWeeklyResetRecord)' }
  }

  return { file: parsed as unknown as BackupFile }
}

/**
 * 계정 공통 유저 프로필의 빈 항목만 백업의 닉네임·이미지로 채운다.
 * 한 계정의 백업을 가져온다고 이미 정한 프로필이 바뀌지는 않는다
 */
function fillUserProfileFrom(settings: BackupData['settings']): void {
  try {
    const current = getUserProfile()
    const patch: { nickname?: string; avatar?: string } = {}
    if (!current.nickname && settings.userNickname) patch.nickname = settings.userNickname
    if (!current.avatar && settings.userAvatar) patch.avatar = settings.userAvatar
    if (Object.keys(patch).length > 0) setUserProfileRecord(patch)
  } catch {
    // 프로필을 채우지 못해도 데이터 교체는 끝났다
  }
}

/**
 * 스냅샷으로 로컬 데이터를 교체한다. 새로 추가된 설정 필드와 API 키는 현재 기기 값을 유지한다.
 * 프로필 이미지는 클라우드 스냅샷에 비어 있으므로, 비어 있으면 현재 기기 값을 지키지 않고 덮지 않는다.
 */
export function applySnapshotData(snapshot: BackupData): void {
  const currentSettings = store.getSettings()
  const data = restoreApiKeyFragment(snapshot, currentSettings.apiKey)
  const mergedSettings = {
    ...currentSettings,
    ...data.settings,
    apiKey: currentSettings.apiKey,
    userAvatar: data.settings.userAvatar || currentSettings.userAvatar
  }
  const migratedSeasonPrices = migrateSeasonBossPricesSetting(mergedSettings.seasonBossPrices)
  // 모든 키를 한 번에 교체한다 (SQLite 트랜잭션 하나, 중간에 실패해도 섞인 상태가 남지 않는다)
  store.replaceAppState({
    settings:
      migratedSeasonPrices !== mergedSettings.seasonBossPrices
        ? { ...mergedSettings, seasonBossPrices: migratedSeasonPrices }
        : mergedSettings,
    // 예전 버전 데이터의 월간 잠금 접미사·단일 시즌 보스('시즌 보스')를 현재 형식으로 바꾼다
    characters: migrateCharactersSeasonBoss(migrateCharactersLegacyLocks(data.characters)),
    resetTimestamps: data.resetTimestamps,
    dropItems: data.dropItems,
    dropRecords: data.dropRecords,
    // 이전 버전에서 만든 데이터에는 수동 잠금 월간 보스·예전 시즌 보스 키가 들어 있을 수 있다
    incomeHistory: data.incomeHistory.map((record) =>
      migrateWeeklyRecordSeasonBoss(removeManualLockIncome(record))
    ),
    pendingWeeklyResetRecord: data.pendingWeeklyResetRecord
      ? migrateWeeklyRecordSeasonBoss(removeManualLockIncome(data.pendingWeeklyResetRecord))
      : null,
    bossPresets: migratePresetsSeasonBoss(migratePresetsLegacyLocks(data.bossPresets)),
    ledgerEntries: data.ledgerEntries,
    characterProgressHistory: data.characterProgressHistory,
    potionSessionEntries: data.potionSessionEntries,
    dropStorage: data.dropStorage ?? [],
    notesData: migrateNotesDataSeasonBoss(normalizeNotesData(data.notesData))
  })
  fillUserProfileFrom(data.settings)
  // 모든 창이 교체된 데이터를 다시 불러오게 한다
  notifyStoreChanged('store:replace-app-state')
}
