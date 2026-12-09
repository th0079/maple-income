/**
 * 저장 채널별로 바뀌는 데이터 키 (Main/Renderer 공용).
 * Main은 저장이 끝나면 다른 창에 `store:changed`(채널 이름)를 알리고, 각 창은 이 표로 다시 불러올 스토어를 고른다.
 * 새 저장 채널을 추가하면 여기에도 등록한다.
 */

export type StoreDataKey =
  | 'settings'
  | 'characters'
  | 'resetTimestamps'
  | 'dropItems'
  | 'dropRecords'
  | 'incomeHistory'
  | 'pendingWeeklyResetRecord'
  | 'bossPresets'
  | 'ledgerEntries'
  | 'characterProgressHistory'
  | 'potionSessionEntries'
  | 'dropStorage'
  | 'notesData'
  /** 모든 계정이 함께 쓰는 출석·퀘스트·업적 (profiles.json, app_state 밖이라 ALL_KEYS에는 넣지 않는다) */
  | 'userProgress'

/** 출석·퀘스트·업적을 저장했을 때 다른 창에 알리는 채널 */
export const PROGRESS_CHANGED_CHANNEL = 'profiles:progress'

const ALL_KEYS: StoreDataKey[] = [
  'settings',
  'characters',
  'resetTimestamps',
  'dropItems',
  'dropRecords',
  'incomeHistory',
  'pendingWeeklyResetRecord',
  'bossPresets',
  'ledgerEntries',
  'characterProgressHistory',
  'potionSessionEntries',
  'dropStorage',
  'notesData'
]

const CHANNEL_KEYS: Record<string, StoreDataKey[]> = {
  'store:set-characters': ['characters'],
  'store:set-settings': ['settings'],
  'store:set-reset-timestamps': ['resetTimestamps'],
  'store:set-drop-items': ['dropItems'],
  'store:set-drop-records': ['dropRecords'],
  'store:set-income-history': ['incomeHistory'],
  'store:set-drop-state': ['dropItems', 'dropRecords', 'incomeHistory', 'dropStorage'],
  'store:set-pending-weekly-reset-record': ['pendingWeeklyResetRecord'],
  'store:set-boss-presets': ['bossPresets'],
  'store:set-ledger-entries': ['ledgerEntries'],
  'store:set-character-progress-history': ['characterProgressHistory'],
  'store:set-potion-session-entries': ['potionSessionEntries'],
  'store:set-potion-session-state': ['potionSessionEntries', 'ledgerEntries'],
  'store:patch-potion-session-state': ['potionSessionEntries', 'ledgerEntries'],
  'store:patch-settings': ['settings'],
  'store:patch-reset-timestamps': ['resetTimestamps'],
  'store:set-notes-data': ['notesData'],
  'store:set-bootstrap-data': ALL_KEYS,
  // Main이 직접 전체 상태를 바꾼 경우 (클라우드 불러오기·백업 가져오기)
  'store:replace-app-state': ALL_KEYS,
  // 퀘스트를 끝내거나 업적·칭호가 바뀐 경우
  [PROGRESS_CHANGED_CHANNEL]: ['userProgress']
}

export function getChangedStoreKeys(channel: string): StoreDataKey[] {
  return CHANNEL_KEYS[channel] ?? []
}

/** 이 채널이 알림 대상 저장 채널인지 */
export function isStoreChangeChannel(channel: string): boolean {
  return channel in CHANNEL_KEYS
}
