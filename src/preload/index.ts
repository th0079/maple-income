// [SOLID 리팩터링] I, D 원칙 적용: preload 브리지를 도메인별 API로 분리하고 기존 window.api 호환성은 유지
import { contextBridge, ipcRenderer } from 'electron'
import type {
  Character,
  CharacterSpecCacheEntry,
  NexonApiErrorNotice,
  AppSettings,
  RendererAppSettings,
  ResetTimestamps,
  DropItem,
  DropRecord,
  DropStorageItem,
  WeeklyIncomeRecord,
  BossPreset,
  LedgerEntry,
  NotesData,
  CharacterProgressSnapshot,
  PotionSessionEntry,
  PotionSessionState,
  PotionSessionStatePatch,
  AccountCharacterItem,
  MapleIdGroupItem,
  CharacterLookupResponse,
  DatedCharacterQuery,
  PotentialOptionTable,
  PotentialOptionTableQuery,
  SoulPotentialOptionTableQuery,
  NexonOuidResponse,
  EnhanceHistoryDayRequest,
  EnhanceHistoryDayResult,
  OverallRankingQuery,
  SchedulerCharacterStateResponse,
  UnionRankingQuery,
  AuthResponse,
  AuthSession,
  AuthUser,
  SyncResult,
  CloudSavedAtResult,
  BackupFileResult,
  AutoBackupActionResult,
  AutoBackupStatus,
  SetCharactersOptions,
  StoreWriteResult,
  NoticeListItem,
  NoticeDetailResponse,
  EventNoticeResult,
  NoticeBoardKind,
  NoticeBoardResult,
  NoticeWithDetail,
  NoticeFetchOptions,
  NoticeFilterResult,
  GameUpdateDiffSpec,
  SaveDiffSpecOptions,
  SaveBatchOptions,
  SaveDiffSpecResult,
  ExportDialogResult,
  SaveBatchResult,
  PatchOptions,
  PatchResult,
  RollbackResult,
  DeletedProfileSummary,
  ProfileActionResult,
  ProfileListResult,
  UserProfile
} from '@shared/types'
import type {
  DesktopPreferences,
  DesktopPreferencesPatch,
  ReminderMessage
} from '@shared/desktopPreferences'
import type { SqliteDebugSearchParams, SqliteDebugSearchResult } from '@shared/dbDebug'
import type {
  AttendanceCheckInResult,
  PetPreferencePatch,
  ProgressRewardResult,
  UserProgress
} from '@shared/attendance'
import type { QuestAction } from '@shared/quests'
import type { OcrRecognizeResponse } from '@shared/ocr'

const storeApi = {
  getCharacters: (): Promise<Character[]> => ipcRenderer.invoke('store:get-characters'),
  setCharacters: (
    characters: Character[],
    options?: SetCharactersOptions
  ): Promise<StoreWriteResult> => ipcRenderer.invoke('store:set-characters', characters, options),
  getSettings: (): Promise<RendererAppSettings> => ipcRenderer.invoke('store:get-settings'),
  setSettings: (settings: AppSettings): Promise<void> =>
    ipcRenderer.invoke('store:set-settings', settings),
  patchSettings: (partial: Partial<AppSettings>): Promise<RendererAppSettings> =>
    ipcRenderer.invoke('store:patch-settings', partial),
  getResetTimestamps: (): Promise<ResetTimestamps> =>
    ipcRenderer.invoke('store:get-reset-timestamps'),
  setResetTimestamps: (timestamps: ResetTimestamps): Promise<void> =>
    ipcRenderer.invoke('store:set-reset-timestamps', timestamps),
  patchResetTimestamps: (partial: Partial<ResetTimestamps>): Promise<ResetTimestamps> =>
    ipcRenderer.invoke('store:patch-reset-timestamps', partial),
  getDropItems: (): Promise<DropItem[]> => ipcRenderer.invoke('store:get-drop-items'),
  setDropItems: (items: DropItem[]): Promise<void> =>
    ipcRenderer.invoke('store:set-drop-items', items),
  getDropRecords: (): Promise<DropRecord[]> => ipcRenderer.invoke('store:get-drop-records'),
  setDropRecords: (records: DropRecord[]): Promise<void> =>
    ipcRenderer.invoke('store:set-drop-records', records),
  getIncomeHistory: (): Promise<WeeklyIncomeRecord[]> =>
    ipcRenderer.invoke('store:get-income-history'),
  setIncomeHistory: (history: WeeklyIncomeRecord[]): Promise<void> =>
    ipcRenderer.invoke('store:set-income-history', history),
  setDropState: (
    records: DropRecord[],
    history: WeeklyIncomeRecord[],
    items?: DropItem[],
    storage?: DropStorageItem[]
  ): Promise<void> =>
    ipcRenderer.invoke('store:set-drop-state', {
      dropRecords: records,
      incomeHistory: history,
      ...(items && { dropItems: items }),
      ...(storage && { dropStorage: storage })
    }),
  getDropStorage: (): Promise<DropStorageItem[]> => ipcRenderer.invoke('store:get-drop-storage'),
  getNotesData: (): Promise<NotesData> => ipcRenderer.invoke('store:get-notes-data'),
  setNotesData: (data: NotesData): Promise<void> =>
    ipcRenderer.invoke('store:set-notes-data', data),
  getPendingWeeklyResetRecord: (): Promise<WeeklyIncomeRecord | null> =>
    ipcRenderer.invoke('store:get-pending-weekly-reset-record'),
  setPendingWeeklyResetRecord: (record: WeeklyIncomeRecord | null): Promise<void> =>
    ipcRenderer.invoke('store:set-pending-weekly-reset-record', record),
  getBossPresets: (): Promise<BossPreset[]> => ipcRenderer.invoke('store:get-boss-presets'),
  setBossPresets: (presets: BossPreset[]): Promise<void> =>
    ipcRenderer.invoke('store:set-boss-presets', presets),
  getLedgerEntries: (): Promise<LedgerEntry[]> => ipcRenderer.invoke('store:get-ledger-entries'),
  setLedgerEntries: (entries: LedgerEntry[]): Promise<void> =>
    ipcRenderer.invoke('store:set-ledger-entries', entries),
  getCharacterProgressHistory: (): Promise<CharacterProgressSnapshot[]> =>
    ipcRenderer.invoke('store:get-character-progress-history'),
  setCharacterProgressHistory: (history: CharacterProgressSnapshot[]): Promise<void> =>
    ipcRenderer.invoke('store:set-character-progress-history', history),
  getPotionSessionEntries: (): Promise<PotionSessionEntry[]> =>
    ipcRenderer.invoke('store:get-potion-session-entries'),
  setPotionSessionEntries: (entries: PotionSessionEntry[]): Promise<void> =>
    ipcRenderer.invoke('store:set-potion-session-entries', entries),
  setPotionSessionState: (
    potionSessionEntries: PotionSessionEntry[],
    ledgerEntries: LedgerEntry[]
  ): Promise<void> =>
    ipcRenderer.invoke('store:set-potion-session-state', { potionSessionEntries, ledgerEntries }),
  patchPotionSessionState: (patch: PotionSessionStatePatch): Promise<PotionSessionState> =>
    ipcRenderer.invoke('store:patch-potion-session-state', patch),
  setBootstrapData: (input: {
    settings: AppSettings
    characters: Character[]
    resetTimestamps: ResetTimestamps
    dropItems: DropItem[]
    dropRecords: DropRecord[]
    incomeHistory: WeeklyIncomeRecord[]
    pendingWeeklyResetRecord: WeeklyIncomeRecord | null
    bossPresets: BossPreset[]
    ledgerEntries: LedgerEntry[]
  }): Promise<void> => ipcRenderer.invoke('store:set-bootstrap-data', input),
  searchDbRecords: (params: SqliteDebugSearchParams): Promise<SqliteDebugSearchResult> =>
    ipcRenderer.invoke('store:search-db-records', params)
}

const nexonApi = {
  getAccountCharacters: (): Promise<AccountCharacterItem[]> =>
    ipcRenderer.invoke('api:get-account-characters'),
  getMapleIdGroups: (force?: boolean): Promise<MapleIdGroupItem[]> =>
    ipcRenderer.invoke('api:get-maple-id-groups', force === true),
  lookupCharacter: (name: string): Promise<CharacterLookupResponse> =>
    ipcRenderer.invoke('api:lookup-character', name),
  getCharacterEquipment: (ocid: string): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('api:get-character-equipment', ocid),
  getCharacterCashItemEquipment: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-cashitem-equipment', ocid),
  getCharacterBeautyEquipment: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-beauty-equipment', ocid),
  getCharacterAndroidEquipment: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-android-equipment', ocid),
  getCharacterPetEquipment: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-pet-equipment', ocid),
  /** 넥슨 호출이 끝내 실패했을 때(점검·키 오류 등) Main이 보내는 알림. 해제 함수를 돌려준다 */
  onApiError: (callback: (notice: NexonApiErrorNotice) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, notice: NexonApiErrorNotice): void =>
      callback(notice)
    ipcRenderer.on('nexon:api-error', listener)
    return () => ipcRenderer.removeListener('nexon:api-error', listener)
  },
  getCharacterSpecCache: (characterId: string): Promise<CharacterSpecCacheEntry | null> =>
    ipcRenderer.invoke('api:get-character-spec-cache', characterId),
  setCharacterSpecCache: (characterId: string, data: Record<string, unknown>): Promise<void> =>
    ipcRenderer.invoke('api:set-character-spec-cache', characterId, data),
  getItemImage: (itemName: string): Promise<string | null> =>
    ipcRenderer.invoke('api:get-item-image', itemName),
  getPotentialOptionTable: (query: PotentialOptionTableQuery): Promise<PotentialOptionTable> =>
    ipcRenderer.invoke('api:get-potential-option-table', query),
  getSoulPotentialOptionTable: (
    query: SoulPotentialOptionTableQuery
  ): Promise<PotentialOptionTable> =>
    ipcRenderer.invoke('api:get-soul-potential-option-table', query),
  getCharacterStat: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-stat', ocid),
  getCharacterStatByDate: (params: DatedCharacterQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-stat-by-date', params),
  getCharacterBasic: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-basic', ocid),
  getCharacterBasicByDate: (params: DatedCharacterQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-basic-by-date', params),
  getCharacterPopularity: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-popularity', ocid),
  getHexaMatrix: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-hexa-matrix', ocid),
  getHexaMatrixStat: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-hexa-matrix-stat', ocid),
  getSymbolEquipment: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-symbol-equipment', ocid),
  getSymbolEquipmentByDate: (params: DatedCharacterQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-symbol-equipment-by-date', params),
  getUnion: (ocid: string): Promise<unknown> => ipcRenderer.invoke('api:get-union', ocid),
  getUnionByDate: (params: DatedCharacterQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-union-by-date', params),
  getUnionArtifact: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-union-artifact', ocid),
  getUnionChampion: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-union-champion', ocid),
  getUnionRaider: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-union-raider', ocid),
  getUnionRanking: (params: UnionRankingQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-union-ranking', params),
  getAbility: (ocid: string): Promise<unknown> => ipcRenderer.invoke('api:get-ability', ocid),
  getSetEffect: (ocid: string): Promise<unknown> => ipcRenderer.invoke('api:get-set-effect', ocid),
  getOtherStat: (ocid: string): Promise<unknown> => ipcRenderer.invoke('api:get-other-stat', ocid),
  getLinkSkill: (ocid: string): Promise<unknown> => ipcRenderer.invoke('api:get-link-skill', ocid),
  getVMatrix: (ocid: string): Promise<unknown> => ipcRenderer.invoke('api:get-v-matrix', ocid),
  getCharacterSkill: (ocid: string): Promise<unknown> =>
    ipcRenderer.invoke('api:get-character-skill', ocid),
  getCachedSkillIcon: (
    icon: string | null | undefined,
    options?: { forceRefresh?: boolean }
  ): Promise<string | null> => ipcRenderer.invoke('api:get-cached-skill-icon', icon, options),
  prefetchSkillIcons: (
    icons: Array<string | null | undefined>,
    options?: { forceRefresh?: boolean }
  ): Promise<void> => ipcRenderer.invoke('api:prefetch-skill-icons', icons, options),
  getOverallRanking: (params: OverallRankingQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-overall-ranking', params),
  getClassRanking: (params: OverallRankingQuery): Promise<unknown> =>
    ipcRenderer.invoke('api:get-class-ranking', params),
  getOuid: (): Promise<NexonOuidResponse> => ipcRenderer.invoke('api:get-ouid'),
  getEnhanceHistoryDay: (request: EnhanceHistoryDayRequest): Promise<EnhanceHistoryDayResult> =>
    ipcRenderer.invoke('api:get-enhance-history-day', request),
  getSchedulerCharacterState: (
    ocid: string,
    date?: string
  ): Promise<SchedulerCharacterStateResponse | null> =>
    ipcRenderer.invoke('api:get-scheduler-character-state', ocid, date),
  getUpdateNotices: (): Promise<NoticeListItem[]> => ipcRenderer.invoke('api:get-update-notices'),
  getUpdateNoticeDetail: (noticeId: number): Promise<NoticeDetailResponse> =>
    ipcRenderer.invoke('api:get-update-notice-detail', noticeId),
  getNotices: (): Promise<NoticeListItem[]> => ipcRenderer.invoke('api:get-notices'),
  getNoticeDetail: (noticeId: number): Promise<NoticeDetailResponse> =>
    ipcRenderer.invoke('api:get-notice-detail', noticeId),
  getEventNotices: (force?: boolean): Promise<EventNoticeResult> =>
    ipcRenderer.invoke('api:get-event-notices', force === true),
  getEventNoticeImage: (noticeId: number): Promise<string | null> =>
    ipcRenderer.invoke('api:get-event-notice-image', noticeId),
  getNoticeBoard: (kind: NoticeBoardKind, force?: boolean): Promise<NoticeBoardResult> =>
    ipcRenderer.invoke('api:get-notice-board', kind, force === true),
  fetchRecentUpdateNotices: (options?: NoticeFetchOptions): Promise<NoticeWithDetail[]> =>
    ipcRenderer.invoke('api:fetch-recent-update-notices', options),
  filterNoticeRelevance: (notice: NoticeListItem, contents: string): Promise<NoticeFilterResult> =>
    ipcRenderer.invoke('api:filter-notice-relevance', notice, contents),
  analyzeNotice: (notice: NoticeWithDetail): Promise<GameUpdateDiffSpec | null> =>
    ipcRenderer.invoke('api:analyze-notice', notice),
  analyzeNotices: (notices: NoticeWithDetail[]): Promise<GameUpdateDiffSpec[]> =>
    ipcRenderer.invoke('api:analyze-notices', notices),
  fetchAndAnalyzeRecentNotices: (options?: NoticeFetchOptions): Promise<GameUpdateDiffSpec[]> =>
    ipcRenderer.invoke('api:fetch-and-analyze-recent-notices', options),
  saveDiffSpec: (
    spec: GameUpdateDiffSpec,
    options?: SaveDiffSpecOptions
  ): Promise<SaveDiffSpecResult> => ipcRenderer.invoke('api:save-diff-spec', spec, options),
  saveDiffSpecsBatch: (
    specs: GameUpdateDiffSpec[],
    options?: SaveBatchOptions
  ): Promise<SaveBatchResult> => ipcRenderer.invoke('api:save-diff-specs-batch', specs, options),
  exportDiffSpecWithDialog: (spec: GameUpdateDiffSpec): Promise<ExportDialogResult> =>
    ipcRenderer.invoke('api:export-diff-spec-dialog', spec),
  loadDiffSpec: (filePath: string): Promise<GameUpdateDiffSpec> =>
    ipcRenderer.invoke('api:load-diff-spec', filePath),
  applyDiffSpec: (spec: GameUpdateDiffSpec, options?: PatchOptions): Promise<PatchResult> =>
    ipcRenderer.invoke('api:apply-diff-spec', spec, options),
  applyDiffSpecFile: (filePath: string, options?: PatchOptions): Promise<PatchResult> =>
    ipcRenderer.invoke('api:apply-diff-spec-file', filePath, options),
  rollbackPatch: (backupPath: string, targetPath?: string): Promise<RollbackResult> =>
    ipcRenderer.invoke('api:rollback-patch', backupPath, targetPath)
}

const devApi = {
  getVirtualNow: (): Promise<string | null> => ipcRenderer.invoke('dev:get-virtual-now'),
  setVirtualNow: (iso: string | null): Promise<void> =>
    ipcRenderer.invoke('dev:set-virtual-now', iso)
}

const updaterApi = {
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke('updater:check'),
  showChangelog: (themeOptions?: {
    theme?: string
    customPalette?: { background?: string; panel?: string; border?: string; accent?: string }
  }): Promise<void> => ipcRenderer.invoke('updater:show-changelog', themeOptions),
  getChangelog: (
    version?: string
  ): Promise<{ version: string; releaseNotes: string; releaseDate?: string }> =>
    ipcRenderer.invoke('updater:get-changelog', version),
  getFullChangelog: (): Promise<string> => ipcRenderer.invoke('updater:get-full-changelog'),
  downloadUpdate: (): Promise<void> => ipcRenderer.invoke('updater:download'),
  installUpdate: (): Promise<void> => ipcRenderer.invoke('updater:install'),
  onUpdateDownloading: (cb: () => void) => {
    ipcRenderer.on('update:downloading', cb)
    return () => ipcRenderer.removeListener('update:downloading', cb)
  },
  onUpdateNotAvailable: (cb: () => void) => {
    ipcRenderer.on('update:not-available', cb)
    return () => ipcRenderer.removeListener('update:not-available', cb)
  },
  onUpdateAvailable: (
    cb: (info: { version: string; releaseNotes?: string; releaseDate?: string }) => void
  ) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      info: { version: string; releaseNotes?: string; releaseDate?: string }
    ): void => cb(info)
    ipcRenderer.on('update:available', listener)
    return () => ipcRenderer.removeListener('update:available', listener)
  },
  onUpdateProgress: (cb: (percent: number) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, percent: number): void => cb(percent)
    ipcRenderer.on('update:progress', listener)
    return () => ipcRenderer.removeListener('update:progress', listener)
  },
  onUpdateDownloaded: (
    cb: (info: { version: string; releaseNotes?: string; releaseDate?: string }) => void
  ) => {
    const listener = (
      _e: Electron.IpcRendererEvent,
      info: { version: string; releaseNotes?: string; releaseDate?: string }
    ): void => cb(info)
    ipcRenderer.on('update:downloaded', listener)
    return () => ipcRenderer.removeListener('update:downloaded', listener)
  },
  onUpdateError: (cb: (message: string) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, message: string): void => cb(message)
    ipcRenderer.on('update:error', listener)
    return () => ipcRenderer.removeListener('update:error', listener)
  }
}

const authApi = {
  isConfigured: (): Promise<boolean> => ipcRenderer.invoke('auth:is-configured'),
  getSession: (): Promise<AuthSession | null> => ipcRenderer.invoke('auth:get-session'),
  getUser: (): Promise<AuthUser | null> => ipcRenderer.invoke('auth:get-user'),
  signUp: (email: string, password: string): Promise<AuthResponse> =>
    ipcRenderer.invoke('auth:sign-up', email, password),
  signIn: (email: string, password: string): Promise<AuthResponse> =>
    ipcRenderer.invoke('auth:sign-in', email, password),
  signOut: (): Promise<{ success: boolean; error?: string }> => ipcRenderer.invoke('auth:sign-out')
}

const syncApi = {
  uploadLocal: (): Promise<SyncResult> => ipcRenderer.invoke('sync:upload-local'),
  pullCloud: (): Promise<SyncResult> => ipcRenderer.invoke('sync:pull-cloud'),
  checkCloudHasData: (): Promise<boolean> => ipcRenderer.invoke('sync:check-cloud-has-data'),
  getCloudSavedAt: (): Promise<CloudSavedAtResult> => ipcRenderer.invoke('sync:get-cloud-saved-at')
}

const backupApi = {
  exportBackup: (): Promise<BackupFileResult> => ipcRenderer.invoke('backup:export'),
  saveImage: (dataUrl: string, defaultFileName: string): Promise<BackupFileResult> =>
    ipcRenderer.invoke('backup:save-image', dataUrl, defaultFileName),
  importBackup: (): Promise<BackupFileResult> => ipcRenderer.invoke('backup:import'),
  getAutoBackupStatus: (): Promise<AutoBackupStatus> => ipcRenderer.invoke('backup:auto-status'),
  setAutoBackupEnabled: (enabled: boolean): Promise<AutoBackupStatus> =>
    ipcRenderer.invoke('backup:auto-set-enabled', enabled),
  chooseAutoBackupDirectory: (): Promise<AutoBackupActionResult> =>
    ipcRenderer.invoke('backup:auto-choose-directory'),
  resetAutoBackupDirectory: (): Promise<AutoBackupStatus> =>
    ipcRenderer.invoke('backup:auto-reset-directory'),
  openAutoBackupDirectory: (): Promise<void> => ipcRenderer.invoke('backup:auto-open-directory'),
  restoreAutoBackup: (fileName: string): Promise<BackupFileResult> =>
    ipcRenderer.invoke('backup:auto-restore', fileName)
}

const appApi = {
  onRequestExit: (callback: () => void): (() => void) => {
    const handler = (): void => callback()
    ipcRenderer.on('app:request-exit', handler)
    return (): void => {
      ipcRenderer.removeListener('app:request-exit', handler)
    }
  },
  confirmExit: (shouldQuit: boolean): Promise<void> =>
    ipcRenderer.invoke('app:confirm-exit', shouldQuit),
  /** 로그 파일이 있는 폴더를 연다 (문의 대응용) */
  openLogsFolder: (): Promise<void> => ipcRenderer.invoke('app:open-logs-folder'),
  /** 이 창의 바탕색(#rrggbb) — 창을 다시 불러올 때 새 화면이 그려지기 전까지 보이는 색 */
  setWindowBackground: (color: string): Promise<void> =>
    ipcRenderer.invoke('app:set-window-background', color),
  /** 메인 창 오른쪽 위 창 버튼 영역 색(#rrggbb) — 제목 표시줄·사이드바(L자 틀) 색과 맞춘다 */
  setTitleBarColors: (colors: { color: string; symbolColor: string }): Promise<void> =>
    ipcRenderer.invoke('app:set-title-bar-colors', colors),
  /** 주간 초기화가 적용됐을 때 (record가 null이면 보여 줄 결산이 없는 초기화) */
  onWeeklyResetApplied: (callback: (record: WeeklyIncomeRecord | null) => void): (() => void) => {
    const handler = (_event: unknown, record: WeeklyIncomeRecord | null): void => callback(record)
    ipcRenderer.on('weekly-reset-applied', handler)
    return (): void => {
      ipcRenderer.removeListener('weekly-reset-applied', handler)
    }
  },
  /** 절전·화면 잠금에서 돌아왔을 때 */
  onResumed: (callback: () => void): (() => void) => {
    const handler = (): void => callback()
    ipcRenderer.on('app:resumed', handler)
    return (): void => {
      ipcRenderer.removeListener('app:resumed', handler)
    }
  },
  getDesktopPreferences: (): Promise<DesktopPreferences> =>
    ipcRenderer.invoke('desktop:get-preferences'),
  /** 링크 모음 사이트 아이콘 (data URL, 없으면 null) */
  getLinkFavicon: (url: string): Promise<string | null> =>
    ipcRenderer.invoke('desktop:get-link-favicon', url),
  setDesktopPreferences: (patch: DesktopPreferencesPatch): Promise<DesktopPreferences> =>
    ipcRenderer.invoke('desktop:set-preferences', patch),
  completeReminder: (
    reminderId: string,
    occurrence: string,
    message: ReminderMessage | null
  ): Promise<boolean> =>
    ipcRenderer.invoke('desktop:complete-reminder', reminderId, occurrence, message)
}

const pipApi = {
  openHuntingPip: (): Promise<void> => ipcRenderer.invoke('pip:open-hunting'),
  setPipAlwaysOnTop: (alwaysOnTop: boolean): Promise<boolean> =>
    ipcRenderer.invoke('pip:set-always-on-top', alwaysOnTop),
  /** 타이머만 보이도록 창을 축소한다 (height: 축소 시 필요한 높이) */
  setPipCompact: (compact: boolean, height: number): Promise<boolean> =>
    ipcRenderer.invoke('pip:set-compact', compact, height),
  /** 다른 창에서 저장한 store 채널(예: store:set-ledger-entries)을 알려준다 */
  onStoreChanged: (callback: (channel: string) => void): (() => void) => {
    const handler = (_event: unknown, channel: string): void => callback(channel)
    ipcRenderer.on('store:changed', handler)
    return (): void => {
      ipcRenderer.removeListener('store:changed', handler)
    }
  }
}

/** 계정 전환 — 계정마다 데이터·API 키가 따로 있다. 바꾸면 Main이 모든 창을 다시 불러온다 */
const profileApi = {
  listProfiles: (): Promise<ProfileListResult> => ipcRenderer.invoke('profiles:list'),
  createProfile: (label: string): Promise<ProfileActionResult> =>
    ipcRenderer.invoke('profiles:create', label),
  renameProfile: (id: string, label: string): Promise<ProfileActionResult> =>
    ipcRenderer.invoke('profiles:rename', id, label),
  deleteProfile: (id: string): Promise<ProfileActionResult> =>
    ipcRenderer.invoke('profiles:delete', id),
  listDeletedProfiles: (): Promise<DeletedProfileSummary[]> =>
    ipcRenderer.invoke('profiles:list-deleted'),
  restoreDeletedProfile: (backupId: string): Promise<ProfileActionResult> =>
    ipcRenderer.invoke('profiles:restore-deleted', backupId),
  purgeDeletedProfile: (backupId: string): Promise<ProfileActionResult> =>
    ipcRenderer.invoke('profiles:purge-deleted', backupId),
  switchProfile: (id: string): Promise<ProfileActionResult> =>
    ipcRenderer.invoke('profiles:switch', id),
  /** 모든 계정이 함께 쓰는 유저 프로필 (닉네임·이미지) */
  getUserProfile: (): Promise<UserProfile> => ipcRenderer.invoke('profiles:get-user'),
  setUserProfile: (patch: Partial<UserProfile>): Promise<UserProfile> =>
    ipcRenderer.invoke('profiles:set-user', patch),
  getUserProgress: (): Promise<UserProgress> => ipcRenderer.invoke('profiles:get-progress'),
  checkInAttendance: (): Promise<AttendanceCheckInResult> =>
    ipcRenderer.invoke('profiles:check-in'),
  setPetPreference: (patch: PetPreferencePatch): Promise<UserProgress> =>
    ipcRenderer.invoke('profiles:set-pet', patch),
  completeQuest: (action: QuestAction): Promise<ProgressRewardResult> =>
    ipcRenderer.invoke('profiles:complete-quest', action),
  unlockAchievements: (ids: string[]): Promise<ProgressRewardResult> =>
    ipcRenderer.invoke('profiles:unlock-achievements', ids),
  setTitle: (titleId: string): Promise<UserProgress> =>
    ipcRenderer.invoke('profiles:set-title', titleId),
  setPillSkin: (skinId: string): Promise<UserProgress> =>
    ipcRenderer.invoke('profiles:set-pill-skin', skinId),
  testSetAchievements: (mode: 'all' | 'none'): Promise<UserProgress> =>
    ipcRenderer.invoke('profiles:test-set-achievements', mode),
  testSetProgressLevel: (level: number): Promise<UserProgress> =>
    ipcRenderer.invoke('profiles:test-set-level', level),
  testRestoreProgress: (): Promise<{ progress: UserProgress; restored: boolean }> =>
    ipcRenderer.invoke('profiles:test-restore-progress'),
  testHasProgressBackup: (): Promise<boolean> =>
    ipcRenderer.invoke('profiles:test-has-progress-backup')
}

const ocrApi = {
  recognizeImage: (imageBytes: Uint8Array): Promise<OcrRecognizeResponse> =>
    ipcRenderer.invoke('ocr:recognize-image', imageBytes)
}

const api = {
  ...storeApi,
  ...nexonApi,
  ...devApi,
  ...updaterApi,
  ...authApi,
  ...syncApi,
  ...backupApi,
  ...appApi,
  ...pipApi,
  ...profileApi,
  ...ocrApi
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('storeApi', storeApi)
    contextBridge.exposeInMainWorld('nexonApi', nexonApi)
    contextBridge.exposeInMainWorld('devApi', devApi)
    contextBridge.exposeInMainWorld('updaterApi', updaterApi)
    contextBridge.exposeInMainWorld('authApi', authApi)
    contextBridge.exposeInMainWorld('syncApi', syncApi)
    contextBridge.exposeInMainWorld('backupApi', backupApi)
    contextBridge.exposeInMainWorld('appApi', appApi)
    contextBridge.exposeInMainWorld('pipApi', pipApi)
    contextBridge.exposeInMainWorld('profileApi', profileApi)
    contextBridge.exposeInMainWorld('ocrApi', ocrApi)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.storeApi = storeApi
  // @ts-ignore (define in dts)
  window.nexonApi = nexonApi
  // @ts-ignore (define in dts)
  window.devApi = devApi
  // @ts-ignore (define in dts)
  window.updaterApi = updaterApi
  // @ts-ignore (define in dts)
  window.authApi = authApi
  // @ts-ignore (define in dts)
  window.syncApi = syncApi
  // @ts-ignore (define in dts)
  window.backupApi = backupApi
  // @ts-ignore (define in dts)
  window.appApi = appApi
  // @ts-ignore (define in dts)
  window.pipApi = pipApi
  // @ts-ignore (define in dts)
  window.profileApi = profileApi
  // @ts-ignore (define in dts)
  window.ocrApi = ocrApi
  // @ts-ignore (define in dts)
  window.api = api
}
