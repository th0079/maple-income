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

interface StoreBridgeAPI {
  getCharacters: () => Promise<Character[]>
  /** 주간 초기화 전에 읽은 캐릭터면 저장하지 않고 applied: false를 돌려준다 (options.baseWeeklyReset) */
  setCharacters: (
    characters: Character[],
    options?: SetCharactersOptions
  ) => Promise<StoreWriteResult>
  /** API 키 원문은 오지 않는다 (hasApiKey·apiKeyHint) */
  getSettings: () => Promise<RendererAppSettings>
  setSettings: (settings: AppSettings) => Promise<void>
  /** 설정 일부만 바꾼다 (Main에서 읽고 합치고 쓴다) */
  patchSettings: (partial: Partial<AppSettings>) => Promise<RendererAppSettings>
  getResetTimestamps: () => Promise<ResetTimestamps>
  setResetTimestamps: (timestamps: ResetTimestamps) => Promise<void>
  patchResetTimestamps: (partial: Partial<ResetTimestamps>) => Promise<ResetTimestamps>
  getDropItems: () => Promise<DropItem[]>
  setDropItems: (items: DropItem[]) => Promise<void>
  getDropRecords: () => Promise<DropRecord[]>
  setDropRecords: (records: DropRecord[]) => Promise<void>
  getIncomeHistory: () => Promise<WeeklyIncomeRecord[]>
  setIncomeHistory: (history: WeeklyIncomeRecord[]) => Promise<void>
  setDropState: (
    records: DropRecord[],
    history: WeeklyIncomeRecord[],
    items?: DropItem[],
    storage?: DropStorageItem[]
  ) => Promise<void>
  getDropStorage: () => Promise<DropStorageItem[]>
  getNotesData: () => Promise<NotesData>
  setNotesData: (data: NotesData) => Promise<void>
  getPendingWeeklyResetRecord: () => Promise<WeeklyIncomeRecord | null>
  setPendingWeeklyResetRecord: (record: WeeklyIncomeRecord | null) => Promise<void>
  getBossPresets: () => Promise<BossPreset[]>
  setBossPresets: (presets: BossPreset[]) => Promise<void>
  getLedgerEntries: () => Promise<LedgerEntry[]>
  setLedgerEntries: (entries: LedgerEntry[]) => Promise<void>
  getCharacterProgressHistory: () => Promise<CharacterProgressSnapshot[]>
  setCharacterProgressHistory: (history: CharacterProgressSnapshot[]) => Promise<void>
  getPotionSessionEntries: () => Promise<PotionSessionEntry[]>
  setPotionSessionEntries: (entries: PotionSessionEntry[]) => Promise<void>
  /** 사냥 기록과 연동된 가계부 항목을 한 트랜잭션으로 저장한다 */
  setPotionSessionState: (
    potionSessionEntries: PotionSessionEntry[],
    ledgerEntries: LedgerEntry[]
  ) => Promise<void>
  /** 사냥 기록·연동 가계부의 바뀐 항목만 보내 Main이 최신 목록에 합쳐 저장한다. 합친 결과를 돌려준다 */
  patchPotionSessionState: (patch: PotionSessionStatePatch) => Promise<PotionSessionState>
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
  }) => Promise<void>
  searchDbRecords: (params: SqliteDebugSearchParams) => Promise<SqliteDebugSearchResult>
}

interface NexonBridgeAPI {
  getAccountCharacters: () => Promise<AccountCharacterItem[]>
  /** 캐릭터(ocid 대리 값)마다 메이플 ID 묶음 키 — 결정 판매 한도·등록 가능 여부. force면 Main 캐시를 건너뛴다 */
  getMapleIdGroups: (force?: boolean) => Promise<MapleIdGroupItem[]>
  lookupCharacter: (name: string) => Promise<CharacterLookupResponse>
  getCharacterEquipment: (ocid: string) => Promise<Record<string, unknown>>
  /** 착용 장비 확인의 캐시 장비·뷰티(헤어·성형·피부)·안드로이드·펫 (응답 모양은 renderer CharacterEquipment/cosmeticTypes.ts) */
  getCharacterCashItemEquipment: (ocid: string) => Promise<unknown>
  getCharacterBeautyEquipment: (ocid: string) => Promise<unknown>
  getCharacterAndroidEquipment: (ocid: string) => Promise<unknown>
  getCharacterPetEquipment: (ocid: string) => Promise<unknown>
  /** 넥슨 호출이 끝내 실패했을 때(점검·키 오류 등) Main이 보내는 알림 (같은 종류는 1분에 한 번). 해제 함수를 돌려준다 */
  onApiError: (callback: (notice: NexonApiErrorNotice) => void) => () => void
  /** 캐릭터 스펙 마지막 조회 결과 (계정·캐릭터별 Main 파일 캐시, 30일 지나면 null) */
  getCharacterSpecCache: (characterId: string) => Promise<CharacterSpecCacheEntry | null>
  setCharacterSpecCache: (characterId: string, data: Record<string, unknown>) => Promise<void>
  getItemImage: (itemName: string) => Promise<string | null>
  /** 공식 홈페이지 잠재능력 옵션 확률표 (Open API 아님, 키 불필요) */
  getPotentialOptionTable: (query: PotentialOptionTableQuery) => Promise<PotentialOptionTable>
  /** 공식 홈페이지 소울 잠재능력 옵션 확률표 (등급·증폭 단계, 키 불필요) */
  getSoulPotentialOptionTable: (
    query: SoulPotentialOptionTableQuery
  ) => Promise<PotentialOptionTable>
  getCharacterStat: (ocid: string) => Promise<unknown>
  getCharacterStatByDate: (params: DatedCharacterQuery) => Promise<unknown>
  getCharacterBasic: (ocid: string) => Promise<unknown>
  getCharacterBasicByDate: (params: DatedCharacterQuery) => Promise<unknown>
  getCharacterPopularity: (ocid: string) => Promise<unknown>
  getHexaMatrix: (ocid: string) => Promise<unknown>
  getHexaMatrixStat: (ocid: string) => Promise<unknown>
  getSymbolEquipment: (ocid: string) => Promise<unknown>
  getSymbolEquipmentByDate: (params: DatedCharacterQuery) => Promise<unknown>
  getUnion: (ocid: string) => Promise<unknown>
  getUnionByDate: (params: DatedCharacterQuery) => Promise<unknown>
  getUnionArtifact: (ocid: string) => Promise<unknown>
  getUnionChampion: (ocid: string) => Promise<unknown>
  getUnionRaider: (ocid: string) => Promise<unknown>
  getUnionRanking: (params: UnionRankingQuery) => Promise<unknown>
  getAbility: (ocid: string) => Promise<unknown>
  getSetEffect: (ocid: string) => Promise<unknown>
  getOtherStat: (ocid: string) => Promise<unknown>
  getLinkSkill: (ocid: string) => Promise<unknown>
  getVMatrix: (ocid: string) => Promise<unknown>
  getCharacterSkill: (ocid: string) => Promise<unknown>
  getCachedSkillIcon: (
    icon: string | null | undefined,
    options?: { forceRefresh?: boolean }
  ) => Promise<string | null>
  prefetchSkillIcons: (
    icons: Array<string | null | undefined>,
    options?: { forceRefresh?: boolean }
  ) => Promise<void>
  getOverallRanking: (params: OverallRankingQuery) => Promise<unknown>
  getClassRanking: (params: OverallRankingQuery) => Promise<unknown>
  getOuid: () => Promise<NexonOuidResponse>
  getEnhanceHistoryDay: (request: EnhanceHistoryDayRequest) => Promise<EnhanceHistoryDayResult>
  getSchedulerCharacterState: (
    ocid: string,
    date?: string
  ) => Promise<SchedulerCharacterStateResponse | null>
  getUpdateNotices: () => Promise<NoticeListItem[]>
  getUpdateNoticeDetail: (noticeId: number) => Promise<NoticeDetailResponse>
  getNotices: () => Promise<NoticeListItem[]>
  getNoticeDetail: (noticeId: number) => Promise<NoticeDetailResponse>
  getEventNotices: (force?: boolean) => Promise<EventNoticeResult>
  getEventNoticeImage: (noticeId: number) => Promise<string | null>
  getNoticeBoard: (kind: NoticeBoardKind, force?: boolean) => Promise<NoticeBoardResult>
  fetchRecentUpdateNotices: (options?: NoticeFetchOptions) => Promise<NoticeWithDetail[]>
  filterNoticeRelevance: (notice: NoticeListItem, contents: string) => Promise<NoticeFilterResult>
  analyzeNotice: (notice: NoticeWithDetail) => Promise<GameUpdateDiffSpec | null>
  analyzeNotices: (notices: NoticeWithDetail[]) => Promise<GameUpdateDiffSpec[]>
  fetchAndAnalyzeRecentNotices: (options?: NoticeFetchOptions) => Promise<GameUpdateDiffSpec[]>
  saveDiffSpec: (
    spec: GameUpdateDiffSpec,
    options?: SaveDiffSpecOptions
  ) => Promise<SaveDiffSpecResult>
  saveDiffSpecsBatch: (
    specs: GameUpdateDiffSpec[],
    options?: SaveBatchOptions
  ) => Promise<SaveBatchResult>
  exportDiffSpecWithDialog: (spec: GameUpdateDiffSpec) => Promise<ExportDialogResult>
  loadDiffSpec: (filePath: string) => Promise<GameUpdateDiffSpec>
  applyDiffSpec: (spec: GameUpdateDiffSpec, options?: PatchOptions) => Promise<PatchResult>
  applyDiffSpecFile: (filePath: string, options?: PatchOptions) => Promise<PatchResult>
  rollbackPatch: (backupPath: string, targetPath?: string) => Promise<RollbackResult>
}

interface DevBridgeAPI {
  /** Main이 가진 가상 시각 (가상 시간 테스트 모드가 꺼져 있으면 null) */
  getVirtualNow: () => Promise<string | null>
  setVirtualNow: (iso: string | null) => Promise<void>
}

interface UpdateChangelogInfo {
  version: string
  releaseNotes: string
  releaseDate?: string
}

interface UpdateAvailableInfo {
  version: string
  releaseNotes?: string
  releaseDate?: string
}

interface ChangelogThemeOptions {
  theme?: string
  customPalette?: {
    background?: string
    panel?: string
    border?: string
    accent?: string
  }
}

interface UpdaterBridgeAPI {
  checkForUpdates: () => Promise<void>
  showChangelog: (themeOptions?: ChangelogThemeOptions) => Promise<void>
  getChangelog: (version?: string) => Promise<UpdateChangelogInfo>
  getFullChangelog: () => Promise<string>
  downloadUpdate: () => Promise<void>
  installUpdate: () => Promise<void>
  onUpdateDownloading: (cb: () => void) => () => void
  onUpdateNotAvailable: (cb: () => void) => () => void
  onUpdateAvailable: (cb: (info: UpdateAvailableInfo) => void) => () => void
  onUpdateProgress: (cb: (percent: number) => void) => () => void
  onUpdateDownloaded: (cb: (info: UpdateAvailableInfo) => void) => () => void
  onUpdateError: (cb: (message: string) => void) => () => void
}

interface AuthBridgeAPI {
  isConfigured: () => Promise<boolean>
  getSession: () => Promise<AuthSession | null>
  getUser: () => Promise<AuthUser | null>
  signUp: (email: string, password: string) => Promise<AuthResponse>
  signIn: (email: string, password: string) => Promise<AuthResponse>
  signOut: () => Promise<{ success: boolean; error?: string }>
}

interface SyncBridgeAPI {
  uploadLocal: () => Promise<SyncResult>
  pullCloud: () => Promise<SyncResult>
  checkCloudHasData: () => Promise<boolean>
  getCloudSavedAt: () => Promise<CloudSavedAtResult>
}

interface BackupBridgeAPI {
  exportBackup: () => Promise<BackupFileResult>
  saveImage: (dataUrl: string, defaultFileName: string) => Promise<BackupFileResult>
  importBackup: () => Promise<BackupFileResult>
  getAutoBackupStatus: () => Promise<AutoBackupStatus>
  setAutoBackupEnabled: (enabled: boolean) => Promise<AutoBackupStatus>
  chooseAutoBackupDirectory: () => Promise<AutoBackupActionResult>
  resetAutoBackupDirectory: () => Promise<AutoBackupStatus>
  openAutoBackupDirectory: () => Promise<void>
  restoreAutoBackup: (fileName: string) => Promise<BackupFileResult>
}

interface AppBridgeAPI {
  onRequestExit: (callback: () => void) => () => void
  confirmExit: (shouldQuit: boolean) => Promise<void>
  onWeeklyResetApplied: (callback: (record: WeeklyIncomeRecord | null) => void) => () => void
  onResumed: (callback: () => void) => () => void
  openLogsFolder: () => Promise<void>
  /** 이 창의 바탕색(#rrggbb) — 창을 다시 불러올 때 새 화면이 그려지기 전까지 보이는 색 */
  setWindowBackground: (color: string) => Promise<void>
  /** 메인 창 오른쪽 위 창 버튼 영역 색(#rrggbb) — 제목 표시줄·사이드바(L자 틀) 색과 맞춘다 */
  setTitleBarColors: (colors: { color: string; symbolColor: string }) => Promise<void>
  /** 이 PC 설정 (트레이 상주·Windows 시작 시 실행·주간 초기화 알림) */
  getDesktopPreferences: () => Promise<DesktopPreferences>
  getLinkFavicon: (url: string) => Promise<string | null>
  setDesktopPreferences: (patch: DesktopPreferencesPatch) => Promise<DesktopPreferences>
  /** 알림(reminderId)의 이 회차(알림 시각 ISO)를 끝냈다고 남기고 message가 있으면 Windows 알림을 띄운다. 이미 끝낸 회차면 false */
  completeReminder: (
    reminderId: string,
    occurrence: string,
    message: ReminderMessage | null
  ) => Promise<boolean>
}

interface PipBridgeAPI {
  openHuntingPip: () => Promise<void>
  setPipAlwaysOnTop: (alwaysOnTop: boolean) => Promise<boolean>
  setPipCompact: (compact: boolean, height: number) => Promise<boolean>
  onStoreChanged: (callback: (channel: string) => void) => () => void
}

interface ProfileBridgeAPI {
  listProfiles: () => Promise<ProfileListResult>
  createProfile: (label: string) => Promise<ProfileActionResult>
  renameProfile: (id: string, label: string) => Promise<ProfileActionResult>
  deleteProfile: (id: string) => Promise<ProfileActionResult>
  /** 지운 계정 (최근에 지운 순) */
  listDeletedProfiles: () => Promise<DeletedProfileSummary[]>
  /** 지운 계정을 되살린다 (계정 수가 다 찼으면 실패) */
  restoreDeletedProfile: (backupId: string) => Promise<ProfileActionResult>
  /** 지운 계정을 완전히 지운다 (되돌릴 수 없다) */
  purgeDeletedProfile: (backupId: string) => Promise<ProfileActionResult>
  /** 성공하면 Main이 모든 창을 다시 불러온다 */
  switchProfile: (id: string) => Promise<ProfileActionResult>
  /** 모든 계정이 함께 쓰는 유저 프로필 (닉네임·이미지) */
  getUserProfile: () => Promise<UserProfile>
  setUserProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>
  /** 모든 계정이 함께 쓰는 출석·레벨·펫 */
  getUserProgress: () => Promise<UserProgress>
  /** 오늘(KST) 출석. 하루 한 번만 경험치를 준다 */
  checkInAttendance: () => Promise<AttendanceCheckInResult>
  /** 펫·마을 표시 여부, 고른 펫·마을 (잠긴 펫·마을이면 오류) */
  setPetPreference: (patch: PetPreferencePatch) => Promise<UserProgress>
  /** 오늘 한 행동으로 퀘스트를 채운다. 퀘스트마다 하루(주간은 한 주)에 한 번만 경험치를 준다 */
  completeQuest: (action: QuestAction) => Promise<ProgressRewardResult>
  /** 기록으로 판정한 업적을 달성으로 남긴다 (이미 달성한 업적은 건너뛴다) */
  unlockAchievements: (ids: string[]) => Promise<ProgressRewardResult>
  /** 칭호를 고른다 ('' 이면 뗀다, 달성하지 않은 업적이면 오류) */
  setTitle: (titleId: string) => Promise<UserProgress>
  /** 프로필 배경을 고른다 ('' 이면 열린 배경 중 가장 높은 단계, 잠긴 배경이면 오류) */
  setPillSkin: (skinId: string) => Promise<UserProgress>
  /** 개발 모드 테스트: 출석 레벨을 바꾼다 (처음 바꿀 때 실제 기록을 백업, 배포판은 거부) */
  /** 개발 모드 테스트: 업적을 모두 달성(all)하거나 모두 지운다(none) (실제 기록 백업, 배포판은 거부) */
  testSetAchievements: (mode: 'all' | 'none') => Promise<UserProgress>
  testSetProgressLevel: (level: number) => Promise<UserProgress>
  /** 개발 모드 테스트: 테스트 전 실제 기록으로 되돌린다 */
  testRestoreProgress: () => Promise<{ progress: UserProgress; restored: boolean }>
  /** 개발 모드 테스트: 되돌릴 실제 기록 백업이 있는지 */
  testHasProgressBackup: () => Promise<boolean>
}

interface OcrBridgeAPI {
  recognizeImage: (imageBytes: Uint8Array) => Promise<OcrRecognizeResponse>
}

type ElectronBridgeAPI = StoreBridgeAPI &
  NexonBridgeAPI &
  DevBridgeAPI &
  UpdaterBridgeAPI &
  AuthBridgeAPI &
  SyncBridgeAPI &
  BackupBridgeAPI &
  AppBridgeAPI &
  PipBridgeAPI &
  ProfileBridgeAPI &
  OcrBridgeAPI

declare global {
  interface Window {
    api: ElectronBridgeAPI
    storeApi: StoreBridgeAPI
    nexonApi: NexonBridgeAPI
    devApi: DevBridgeAPI
    updaterApi: UpdaterBridgeAPI
    authApi: AuthBridgeAPI
    syncApi: SyncBridgeAPI
    backupApi: BackupBridgeAPI
    appApi: AppBridgeAPI
    pipApi: PipBridgeAPI
    profileApi: ProfileBridgeAPI
    ocrApi: OcrBridgeAPI
  }
}
