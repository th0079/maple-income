import type { EquipItem, EquipOption, EquipTitle, EquipmentResponse } from './equipmentTypes'

export type { EquipItem, EquipOption, EquipTitle, EquipmentResponse }

export type ResetType = 'daily' | 'weekly' | 'monthly' | 'seasonal'
export type Difficulty = '이지' | '노멀' | '하드' | '카오스' | '익스트림'
export type BossClearState = 'pending' | 'cleared' | 'locked'

export interface BossTemplate {
  name: string
  difficulty: Difficulty
  price: number
  multiplier: number
  resetType: ResetType
}

export interface CharacterBossEntry {
  bossKey: string // `${name}__${difficulty}`
  partySize: number // 1~6
  isCleared: boolean
  clearedAt: string | null
  pendingWeeklySnapshotClearedAt?: string | null
  clearState: BossClearState
  weeklyDailyClearedDates?: string[]
  /**
   * 월간 보스 수동 잠금(수익 제외)을 건 달 (KST 'YYYY-MM'). 그 달 동안만 locked로 판정한다.
   * 예전 버전은 clearedAt에 '<월초>#locked'를 넣어 표현했다 (@shared/bossLock의 migrateLegacyLock이 변환).
   * isCleared·clearState는 판정 결과를 저장해 두는 값이고, 판정은 clearedAt과 이 값으로 한다.
   */
  manualLockMonth?: string | null
}

export type BossTrackingMode = 'manual' | 'auto'

export interface CharacterManualBossBackup {
  weekKey: string
  savedAt: string
  bosses: CharacterBossEntry[]
}

export interface Character {
  id: string
  name: string
  /**
   * 넥슨 캐릭터 식별자. 저장소(Main)에는 원문, Renderer에는 Main이 바꿔 준 대리 값('h:'로 시작)이 온다
   * (main/lib/nexonIdentifiers). Renderer는 같은지 비교하고 Main에 그대로 돌려줄 때만 쓴다
   */
  ocid: string | null
  worldName: string | null
  className: string | null
  level: number | null
  avatarUrl: string | null
  guildName: string | null
  bosses: CharacterBossEntry[]
  bossMode?: BossTrackingMode
  manualBossBackup?: CharacterManualBossBackup | null
  lastSchedulerSyncedAt?: string | null
  /**
   * 챌린저스 월드 리프로 바뀌기 전 ocid (최근 것부터).
   * 리프하면 ocid가 새로 발급되고, 이전 ocid는 랭킹 API로만 리프 전 기록(레벨·경험치)을 조회할 수 있다
   */
  previousOcids?: string[]
  /** 월드 리프로 떠난 월드와 그 월드에 있던 마지막 시각 — 리프한 주의 처치를 잡은 월드로 나눌 때 쓴다 */
  previousWorlds?: CharacterPreviousWorld[]
  /** 지금까지 본 가장 높은 전투력 (스펙 조회·히스토리 조회 때 더 높으면 올린다) */
  peakCombatPower?: CharacterPeakCombatPower | null
  /**
   * 같은 메이플 ID 캐릭터를 묶는 키 (Main이 `/character/list`의 account_id를 해시한 값, 원문 아님).
   * 결정 판매 한도(메이플 ID당 90개, 2026-11-19 주차부터)를 나눈다. 모르면(다른 넥슨 계정·직접 입력) null
   */
  mapleIdGroup?: string | null
  /** 제로만: 알파·베타를 함께 보여 줄 이미지 (avatarUrl은 지금 조작 중인 한 명뿐이다) */
  zeroLook?: ZeroLook | null
}

export interface CharacterPreviousWorld {
  worldName: string
  /** 앱이 리프를 확인한 시각 (ISO). 넥슨이 리프 시각을 주지 않아 실제 리프보다 늦을 수 있다 */
  until: string
}

/** 제로의 두 모습 */
export type ZeroForm = 'alpha' | 'beta'

export interface ZeroLookImage {
  url: string
  /** 그 모습이던 KST 날짜 (YYYY-MM-DD) */
  date: string
  /** 넥슨에서 이 이미지 주소를 받은 KST 날짜 (30일 갱신 기준) */
  refreshedAt: string
}

/**
 * 제로의 알파·베타 이미지. 넥슨은 조회 시점에 조작 중이던 한 명의 이미지만 주므로,
 * 다른 한 명은 날짜별 데이터에서 그 모습이던 가장 최근 날을 찾아 채운다 (main/lib/zeroLook)
 */
export interface ZeroLook {
  alpha: ZeroLookImage | null
  beta: ZeroLookImage | null
  /** 날짜별 데이터를 어디까지 확인했는지 (KST 날짜) — 다음에는 그 뒤 날짜만 본다 */
  checkedThrough: string | null
}

export interface ZeroLookQuery {
  ocid: string
  checkedThrough?: string | null
  /** 받은 지 오래되어 다시 받아야 하는 이미지의 날짜 (30일 갱신) — 지금 조작하지 않는 쪽만 쓴다 */
  renewDates?: Partial<Record<ZeroForm, string>>
}

export interface ZeroLookUpdate {
  /** 지금 조작 중인 모습 */
  form: ZeroForm
  /** 조회한 KST 날짜 */
  today: string
  /** 다른 모습의 이미지 (새로 찾은 것이 없으면 null) */
  other: ZeroLookImage | null
  checkedThrough: string | null
}

export interface CharacterPeakCombatPower {
  value: number
  /** 그 전투력을 기록한 KST 날짜 (YYYY-MM-DD) */
  dateKey: string
}

export interface ResetTimestamps {
  lastDailyReset: string
  lastWeeklyReset: string
  lastMonthlyReset: string
}

export interface PriceHistoryPoint {
  price: number
  date: string
}

/** 시즌 보스 1종의 난이도별 결정 가격 (1인 기준) */
export interface SeasonBossDifficultyPrices {
  normal?: number
  hard?: number
  extreme?: number
}

/**
 * 사용자가 직접 넣은 시즌 보스 가격 (0이면 앱 기본 가격을 쓴다).
 * - `byBoss`: 보스 이름별 가격 (`{ 메이린: { normal, hard }, 힐데: { normal, hard, extreme } }`)
 * - `normal` / `hard`: 예전 단일 '시즌 보스' 형식 호환용 (`byBoss['메이린']`이 없을 때 메이린 가격으로 읽음)
 */
export interface SeasonBossPrices {
  normal?: number
  hard?: number
  byBoss?: Record<string, SeasonBossDifficultyPrices>
}

export interface AppSettings {
  apiKey: string
  userNickname?: string
  /** 대시보드 프로필 이미지 (128px 정사각형으로 축소한 data URL) */
  userAvatar?: string
  goalAsset?: number
  currentAsset?: number
  cashPerHundredMillionWon?: number
  goalStartAsset?: number
  goalStartDate?: string
  seasonBossPrices?: SeasonBossPrices
  /** 솔 에르다 조각 1개당 메소 환산 시세 */
  solErdaFragmentPrice?: number
  /** 솔 에르다 조각 개당 시세 변동 이력 (시간 오름차순) */
  solErdaFragmentPriceHistory?: PriceHistoryPoint[]
  /**
   * 사용자가 직접 넣은 보스 결정 가격 (bossKey → 가격). 패치로 결정 가격이 바뀌었는데 앱이 아직 반영하지 못했을 때 쓴다.
   * 넣을 때의 앱 기본 가격(basePrice)을 함께 남겨, 앱이 업데이트되어 기본 가격이 바뀌면 더는 쓰지 않는다 (@shared/bossRegistry)
   */
  bossPriceOverrides?: BossPriceOverrides
  /**
   * 사용자가 붙인 메이플 ID 이름 (Character.mapleIdGroup → 이름). 없으면 대표 캐릭터 이름으로 부른다.
   * 키는 account_id 원문이 아니라 Main이 해시한 묶음 키다
   */
  mapleIdNames?: Record<string, string>
  /**
   * 사용자가 붙인 대시보드 주간 결정 제한 줄 이름 (crystalLimitKey → 이름).
   * 챌린저스·스페셜 월드는 메이플 ID가 같아도 줄이 나뉘므로 줄마다 따로 저장한다
   */
  crystalLimitNames?: Record<string, string>
  /** 사용자가 만든 가계부 카테고리 (수입·지출별, 만든 순서). 지우면 그 카테고리 기록은 '기타'로 옮긴다 */
  ledgerCategories?: { income?: string[]; expense?: string[] }
  /** 가계부 자주 쓰는 내역 프리셋 */
  ledgerPresets?: LedgerPreset[]
  /** 이벤트 페이지 NEW 기준 */
  eventNotices?: EventNoticeState
  /** 사용자가 등록한 큐브 개당 가격 (큐브 이름 → 메소). 강화 기록 큐브 감정 비용에 더해 반영한다 */
  cubePrices?: Record<string, number>
}

/**
 * 화면(Renderer)으로 보내는 설정 — NEXON API 키 원문은 Main에만 둔다(AGENTS.md §5).
 * 대신 저장 여부와 화면 표시용 뒤 4자리만 보낸다
 */
export type RendererAppSettings = Omit<AppSettings, 'apiKey'> & {
  hasApiKey: boolean
  /** 저장된 키의 뒤 4자리 (없으면 빈 문자열) */
  apiKeyHint: string
}

/** 직접 넣은 보스 결정 가격 하나 */
export interface BossPriceOverride {
  price: number
  /** 넣을 때의 앱 기본 가격 */
  basePrice: number
}

export type BossPriceOverrides = Record<string, BossPriceOverride>

export interface BossPreset {
  id: string
  name: string
  createdAt: string
  bosses: CharacterBossEntry[]
}

export interface DropItem {
  id: string
  name: string
  price: number
  description?: string
  iconUrl?: string
  updatedAt?: string
  priceHistory?: PriceHistoryPoint[]
}

export interface DropPartyDistribution {
  memberName: string
  settled: boolean
  settledAt?: string
  /** 이 파티원에게 1:1 교환으로 보낼 금액 (배율 분배 등 멤버별 송금액이 다를 때 저장) */
  sendAmount?: number
  /** 기록 당시 적용된 분배 배율 (기본 1배가 아닐 때 표시용) */
  shareWeight?: number
  /** 기록 당시 적용된 분배 비율 (0~1, 예: 0.25). direction이 receive면 내 비율 */
  shareRatio?: number
  /**
   * receive면 이 사람(분배자)이 팔아 나에게 보내는 몫 — sendAmount는 분배자가 교환으로 보내는 금액, settled는 받았는지.
   * 없으면 내가 이 파티원에게 보내는 몫
   */
  direction?: 'receive'
}

export interface DropRecord {
  id: string
  characterId: string
  /** 기록할 때 캐릭터의 월드 (리프해도 기록 당시 월드로 남는다). 예전 기록에는 없다 */
  worldName?: string
  dropItemId: string
  dropItemName?: string
  quantity: number
  snapshotPrice?: number
  /** 경매장 판매 금액 (수수료 차감 전 원금) */
  salePrice?: number
  /** 경매장 판매 수수료율 (0.05 | 0.03 등) */
  feeRate?: number
  partySize?: number
  /** 연결된 보스 파티 id·이름 및 파티원별 분배 정산 목록 */
  partyId?: string
  partyTitle?: string
  /** 파티 드롭이지만 주사위·독식 등으로 분배하지 않고 본인 100% 수령/사용한 기록 */
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  memo?: string
  /** 사용 내역에서 남긴 별도의 사용 기록 메모 */
  usedMemo?: string
  recordedAt: string
  weekKey: string
  /** 보관함 기록 구분 (없으면 바로 수익에 넣는 일반 드롭) */
  storage?: DropStorageKind
  /** 보관함 판매 기록이면 판매 전 보관함 아이템. 결산 전에 판매를 취소하면 이 아이템을 보관함으로 되돌린다 */
  storageItem?: DropStorageItem
  /** 보관함 기록에 잇는 날짜: soldLater면 판매한 시각, pastSale이면 획득한 시각, used면 사용한 시각 */
  storageLinkedAt?: string
}

/**
 * 보관함과 이어진 드롭 기록 (규칙은 @shared/dropStorage).
 * - acquired: 보관함에 넣은 획득 기록. 드롭 기록에는 남지만 수익은 0 (snapshotPrice 0)
 * - sold: 획득한 주에 판매한 보관함 아이템. 보관함 등록 기록이 그대로 판매 기록이 된다
 * - soldLater: 다음 주 이후에 판매한 보관함 획득 기록. 획득한 주 목록에 `판매됨`으로 남고 수익은 0
 * - pastSale: 지난 주에 얻은 보관함 아이템의 판매 기록. 판매한 주의 수익이며 새 획득이 아니다
 * - used: 보관함에서 사용한 아이템의 획득 기록. 수익 0, 획득 개수에 센다 (예전 버전에서 사용한 것은 acquired로 남아 있다)
 */
export type DropStorageKind = 'acquired' | 'sold' | 'soldLater' | 'pastSale' | 'used'

/** 드롭 보관함 아이템. 판매·사용하기 전까지 수익에 넣지 않고, 판매·사용하면 보관함에서 지운다 */
export interface DropStorageItem {
  id: string
  dropItemId: string
  dropItemName?: string
  characterId: string
  /** 획득할 때 캐릭터의 월드 (아이템은 월드를 옮길 수 없어 판매 기록도 이 월드로 남긴다). 예전 아이템에는 없다 */
  worldName?: string
  /** 획득 시각 (ISO) */
  acquiredAt: string
  /** 획득 기록을 남긴 주차 */
  weekKey: string
  partySize?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  memo?: string
  /** 획득 기록(DropRecord) id. 결산 전 기록을 지우면 보관함에서도 함께 지운다 */
  acquisitionRecordId?: string
  /** 파티 분배 기준 금액 (수수료 차감 전). 정산 목록이 있을 때만 남기고 수익에는 넣지 않는다 */
  salePrice?: number
  feeRate?: number
  /** 보관 중인 파티 드롭의 파티원별 분배 정산. 획득 기록에는 두지 않고 아이템마다 따로 둔다 */
  distributions?: DropPartyDistribution[]
}

export interface WeeklyIncomeDropItem {
  dropItemId: string
  dropItemName: string
  characterId: string
  /** DropRecord.worldName (묶음의 첫 기록 기준). 예전 결산 기록에는 없다 */
  worldName?: string
  quantity: number
  totalPrice: number
  /** 경매장 판매 금액 (수수료 차감 전 원금) */
  salePrice?: number
  /** 경매장 판매 수수료율 (0.05 | 0.03 등) */
  feeRate?: number
  partySize?: number
  partyId?: string
  partyTitle?: string
  splitExcluded?: boolean
  distributions?: DropPartyDistribution[]
  memo?: string
  /** 사용 내역에서 남긴 별도의 사용 기록 메모 */
  usedMemo?: string
  /** 이 주차 안에서 가장 늦게 기록된 드롭 시각. 없으면(옛 결산 등) 캘린더는 주차 마지막 날로 표시한다 */
  recordedAt?: string
  /** 보관함 기록 구분 (DropRecord.storage). 같은 아이템이라도 구분이 다르면 따로 묶는다 */
  storage?: DropStorageKind
  /** DropRecord.storageLinkedAt (묶음 안에서 가장 늦은 날짜) */
  storageLinkedAt?: string
}

export interface WeeklyIncomeRecord {
  id: string
  weekKey: string
  weekEnd: string
  crystalIncome: number
  weeklyBossIncome?: number
  monthlyBossIncome?: number
  bossIncomes?: WeeklyIncomeBossIncome[]
  dropIncome: number
  ledgerNet?: number
  characterIncomes: WeeklyIncomeCharacterIncome[]
  dropItems?: WeeklyIncomeDropItem[]
}

export interface WeeklyIncomeBossIncome {
  characterId: string
  characterName: string
  /** 처치한 캐릭터의 월드 — 결정 판매 한도(월드당 90개)를 나누는 기준. 예전 결산 기록에는 없다 */
  worldName?: string
  /** 처치한 캐릭터의 메이플 ID 묶음 키 (Character.mapleIdGroup) — 2026-11-19 주차부터 판매 한도를 나누는 기준 */
  mapleIdGroup?: string
  bossKey: string
  resetType: ResetType
  clearedAt: string
  income: number
  partySize?: number
}

/** 조건부 저장 결과. applied가 false면 저장하지 않았다 */
export interface StoreWriteResult {
  applied: boolean
  /** stale-weekly-reset: 주간 초기화 전에 읽은 캐릭터로 저장하려 해서 거부했다 */
  reason?: 'stale-weekly-reset'
}

export interface SetCharactersOptions {
  /** 저장할 캐릭터를 읽을 때의 resetTimestamps.lastWeeklyReset. 지금 값과 다르면 저장을 거부한다 */
  baseWeeklyReset?: string
}

export interface WeeklyIncomeCharacterIncome {
  characterId: string
  characterName: string
  crystalIncome: number
  weeklyBossIncome?: number
  monthlyBossIncome?: number
}

// 수입 카테고리
export type IncomeCategory =
  | '사냥'
  | '아이템 판매'
  | '주화 판매'
  | '솔 에르다 조각 판매'
  | '메이플포인트 환전'
  | '자산 보정'
  | '기타'

// 지출 카테고리
export type ExpenseCategory =
  | '스타포스 강화'
  | '잠재능력 재설정'
  | '어빌리티 재설정'
  | '주문서 강화'
  | '아이템 구매'
  | '심볼 업그레이드'
  | '솔 에르다 조각 구매'
  | '메이플포인트 환전'
  | '자산 보정'
  | '기타'

/** 사용자가 만든 카테고리 이름 (설정 ledgerCategories) — 기본 카테고리 이름 자동 완성은 그대로 둔다 */
export type CustomLedgerCategory = string & Record<never, never>

// 하위 호환을 위해 LedgerCategory는 두 카테고리 타입의 합집합으로 유지
export type LedgerCategory =
  | IncomeCategory
  | ExpenseCategory
  | CustomLedgerCategory
  // 레거시 (기존 저장 데이터 호환 — '기타 수입'·'기타 지출'은 '기타', '스킬코어 강화'는 '솔 에르다 조각 구매'로 변환)
  | '스킬코어 강화'
  | '기타 수입'
  | '기타 지출'
  | '보스 결정'
  | '사냥 메소'
  | '경매장 수익'
  | '이벤트 보상'
  | '잠재능력 세공'
  | '작'
  | '코디'
  | '코디 구매'
  | '소모품'
  | '소모품 구매'
  | '큐브 구매'
  | '사냥'
  | '아이템 판매'
  | '아이템 구매'
  | '강화'
  | '코디'
  | '소모품'
  | '기타'
  | '보스 재획'

export interface LedgerEntry {
  id: string
  type: 'income' | 'expense'
  category: LedgerCategory
  /** 기록 금액. 경매장 수수료를 적용한 아이템 판매는 수수료를 뗀 실수령액 */
  amount: number
  description?: string
  characterId?: string
  /** 기록할 때 캐릭터의 월드 (리프해도 기록 당시 월드로 남는다). 예전 기록·캐릭터 없는 기록에는 없다 */
  worldName?: string
  date: string
  /** 아이템 판매 수입의 경매장 판매 금액 (수수료 차감 전 원금) */
  salePrice?: number
  /** 아이템 판매 수입의 경매장 판매 수수료율 (0.05 | 0.03) */
  feeRate?: number
  /** 개수 단위로 기록한 항목(솔 에르다 조각 판매·구매 등)의 개수 — amount = quantity × unitPrice */
  quantity?: number
  /** 개수 단위로 기록한 항목의 개당 가격 */
  unitPrice?: number
  /**
   * 강화 기록 빠른 등록으로 만든 지출: 묶음 키(분류·캐릭터·아이템·재설정 종류)와 넣은 마지막 강화 기록 시각.
   * 같은 날 다시 열면 이 시각 뒤의 기록만 새 초안으로 만든다
   */
  enhanceDraft?: { key: string; coveredUntil: string }
}

/** 가계부 자주 쓰는 내역 프리셋 */
export interface LedgerPreset {
  id: string
  name: string
  type: 'income' | 'expense'
  category: LedgerCategory
  /** 기본 금액 (메소, 0 이상 정수 — 0이면 등록 시 직접 입력) */
  amount: number
  description?: string
  characterId?: string
}

export interface PotionSessionEntry {
  id: string
  characterId?: string
  /** 기록할 때 캐릭터의 월드 (리프해도 기록 당시 월드로 남는다). 예전 기록·캐릭터 없는 기록에는 없다 */
  worldName?: string
  /** 사냥 시간 (분) */
  durationMinutes: number
  mesoEarned: number
  solErdaFragmentCount: number
  date: string
  memo?: string
  /** 가계부(Ledger)에 연동 등록된 수입 항목 id */
  ledgerEntryId?: string
}

/**
 * 사냥 기록·연동 가계부의 바뀐 항목만 담은 저장 요청. Main이 저장된 최신 목록에 합쳐 한 트랜잭션으로 저장한다
 * (창마다 들고 있는 목록 전체를 보내면 다른 창이 그 사이 추가한 항목을 지운다)
 */
export interface PotionSessionStatePatch {
  /** id가 같으면 바꾸고, 없으면 맨 앞에 넣는다 */
  upsertSession?: PotionSessionEntry
  removeSessionId?: string
  /** id가 같으면 바꾸고, 없으면 맨 앞에 넣는다 */
  upsertLedgerEntry?: LedgerEntry
  removeLedgerEntryId?: string
}

/** 합친 뒤 저장된 사냥 기록과 가계부 */
export interface PotionSessionState {
  potionSessionEntries: PotionSessionEntry[]
  ledgerEntries: LedgerEntry[]
}

export interface UserNote {
  id: string
  title: string
  content: string
  pinned: boolean
  createdAt: string
  updatedAt: string
}

export interface BossClearTimeRecord {
  id: string
  characterId: string
  characterName: string
  worldName?: string
  bossKey: string
  bossName: string
  difficulty: Difficulty
  clearTimeSeconds: number
  /** 넣은 데미지 (경 이상 정밀도 보장을 위해 양의 정수 문자열로 저장) */
  damageDealt?: string
  partySize?: number
  /** 연결한 보스 파티 (노트 > 보스 파티의 id, 2026-11-29 추가). 파티를 지워도 기록은 남는다 */
  partyId?: string
  /** 연결할 때의 파티 이름 — 파티를 지우면 이 이름으로 보인다 */
  partyTitle?: string
  clearedDate: string
  memo?: string
  createdAt: string
  updatedAt: string
}

export interface EquipmentNoteSnapshot {
  id: string
  characterId: string
  characterName: string
  worldName?: string
  avatarUrl?: string | null
  name: string
  presetNo?: 1 | 2 | 3
  snapshotDate: string
  items: EquipItem[]
  title?: EquipTitle | null
  itemMemos: Record<string, string>
  summaryMemo?: string
  createdAt: string
  updatedAt: string
  /** 넥슨 Open API에서 장비 데이터를 마지막으로 받은 시각 (30일 갱신 기준) */
  refreshedAt: string
}

export type SpecGoalPriority = 'high' | 'normal' | 'low'

export interface SpecGoalItem {
  id: string
  /** 캐릭터 ID (계정 공통 목표일 때 '__account__') */
  characterId: string
  characterName: string
  worldName?: string
  title: string
  category?: string
  /** 예상 비용 (메소) */
  estimatedCost?: number
  priority: SpecGoalPriority
  completed: boolean
  completedAt?: string
  memo?: string
  /** 대시보드 목표로 등록한 시각 (ISO). 등록한 목표들은 가장 먼저 등록한 시각부터의 수익을 순서대로 나눠 채운다 */
  dashboardGoalAt?: string
  /** 대시보드 목표 채우는 순서 (작을수록 먼저, 없으면 등록한 순서) */
  dashboardGoalOrder?: number
  createdAt: string
  updatedAt: string
}

export type BossPartyDay = '목' | '금' | '토' | '일' | '월' | '화' | '수'

export interface BossPartyMember {
  name: string
  className?: string
  level?: number
  worldName?: string
  /** 제로만: 알파·베타 이미지 (정보를 다시 받으면 채워진다) */
  zeroLook?: ZeroLook
  /** 길드 이름 (2026-11-29 추가 — 이전에 추가한 파티원에는 없고, 정보를 다시 받으면 채워진다) */
  guildName?: string
  avatarUrl?: string | null
  role?: string
  /** 분배 배율 (기본 1, 미지정 또는 1이면 균등). 0 이상 99 이하 */
  shareWeight?: number
  /** 넥슨 Open API에서 캐릭터 정보를 마지막으로 받은 시각 (30일 갱신 기준) */
  refreshedAt?: string
}

export interface BossPartyBoss {
  bossKey: string
  bossName: string
  difficulty: Difficulty
}

export interface BossPartyMemo {
  id: string
  title: string
  characterId?: string
  characterName?: string
  worldName?: string
  bossKey: string
  bossName: string
  difficulty: Difficulty
  /** 여러 보스를 함께 도는 파티일 때의 전체 보스 목록 */
  bosses?: BossPartyBoss[]
  /** 정기 요일 (하나일 때, 옛 버전 호환). 여러 요일이면 daysOfWeek의 첫 요일 */
  dayOfWeek?: BossPartyDay
  /** 정기 요일 여러 개 (주간 순서 목~수). 없으면 dayOfWeek 하나 */
  daysOfWeek?: BossPartyDay[]
  /** 정기 시각 (HH:mm) */
  time?: string
  lootRule?: string
  members: BossPartyMember[]
  memo?: string
  createdAt: string
  updatedAt: string
}

/** 노트 > 링크 모음 — 자주 여는 사이트 (주소는 https로 맞춰 저장) */
export interface NoteLink {
  id: string
  title: string
  url: string
  /** 묶음 이름 (없으면 미분류) */
  category?: string
  memo?: string
  createdAt: string
  updatedAt: string
}

export interface NotesData {
  notes: UserNote[]
  bossClearTimes: BossClearTimeRecord[]
  equipmentSnapshots: EquipmentNoteSnapshot[]
  specGoals: SpecGoalItem[]
  bossParties: BossPartyMemo[]
  savedPartyMembers: BossPartyMember[]
  links: NoteLink[]
}

export function createEmptyNotesData(): NotesData {
  return {
    notes: [],
    bossClearTimes: [],
    equipmentSnapshots: [],
    specGoals: [],
    bossParties: [],
    savedPartyMembers: [],
    links: []
  }
}

export function normalizeNotesData(raw: unknown): NotesData {
  if (!raw || typeof raw !== 'object') return createEmptyNotesData()
  const record = raw as Partial<NotesData>
  return {
    notes: Array.isArray(record.notes) ? record.notes : [],
    bossClearTimes: Array.isArray(record.bossClearTimes) ? record.bossClearTimes : [],
    equipmentSnapshots: Array.isArray(record.equipmentSnapshots) ? record.equipmentSnapshots : [],
    specGoals: Array.isArray(record.specGoals) ? record.specGoals : [],
    bossParties: Array.isArray(record.bossParties) ? record.bossParties : [],
    savedPartyMembers: Array.isArray(record.savedPartyMembers) ? record.savedPartyMembers : [],
    links: Array.isArray(record.links) ? record.links : []
  }
}

export interface AppStore {
  schemaVersion: number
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

/**
 * 넥슨 API 호출이 끝내 실패했을 때 Main이 화면에 보내는 알림 (`nexon:api-error`) — 화면은 종류별 팝업을 띄운다.
 * 캐릭터 없음·데이터 준비 중처럼 화면이 직접 다루는 실패는 보내지 않는다
 */
export type NexonApiErrorNoticeKind =
  | 'MAINTENANCE'
  | 'INVALID_KEY'
  | 'FORBIDDEN'
  | 'RATE_LIMIT'
  | 'SERVER_ERROR'
  | 'TIMEOUT'
  | 'NETWORK'

export interface NexonApiErrorNotice {
  kind: NexonApiErrorNoticeKind
  /** 넥슨 오류 이름 (OPENAPI000xx, 응답에 있을 때만) */
  errorName?: string
  /** HTTP 상태 (응답이 왔을 때만) */
  status?: number
}

export interface NexonOuidResponse {
  ouid: string
}

interface DatedResponse {
  date: string
}

interface CharacterClassScopedResponse extends DatedResponse {
  character_class: string
}

interface OuidScopedResponse extends DatedResponse {
  ouid: string
}

export interface NexonCharacterBasic {
  character_name: string
  world_name: string
  character_class: string
  character_level: number
  character_image: string
  character_date_create?: string
}

export interface CharacterLookupResponse extends NexonCharacterBasic {
  ocid: string
  character_guild_name?: string
}

export interface AccountCharacterItem {
  ocid: string
  character_name: string
  world_name: string
  character_class: string
  character_level: number
}

/** 캐릭터의 메이플 ID 묶음 키 (Main이 account_id를 해시해 만든다 — 원문은 Main 밖으로 내보내지 않는다) */
export interface MapleIdGroupItem {
  /** Renderer에는 대리 값으로 간다 (nexonIdentifiers) */
  ocid: string
  mapleIdGroup: string
}

export interface AccountCharacterListResponse {
  account_list?: {
    account_id?: string
    character_list?: AccountCharacterItem[]
  }[]
  character_list?: AccountCharacterItem[]
}

export interface CharacterIncome {
  characterId: string
  characterName: string
  weeklyIncome: number
  dailyIncome: number
  monthlyIncome: number
  /** 이번 주 실제 판매 수익 (판매 한도 90개로 빠진 금액 제외 — 캐릭터 합이 계정 합계와 같다) */
  totalIncome: number
  /** 같은 한도 묶음(메이플 ID 또는 월드)의 결정이 90개를 넘어 이 캐릭터 몫에서 빠진 금액 */
  excludedByWorldLimit: number
  /** 판매 한도 90개로 빠진 금액의 주기별 내역 (주간·월간·일간) */
  excludedByWorldLimitByCycle: {
    weekly: number
    monthly: number
    daily: number
  }
  /** 이번 주 처치 중 판매 한도로 결정이 빠진 보스 (캐릭터 카드 보스 아이콘 표시) */
  limitExcludedBossKeys: string[]
  weeklyBossCount: number
  dailyBossCount: number
}

/**
 * 판매 한도 묶음 하나의 이번 주 판매 후보 결정 수 (주간 보스는 캐릭터당 12개까지만) — 대시보드 "주간 결정 제한" x / 90.
 * 묶음은 2026-11-19 주차부터 메이플 ID(챌린저스·스페셜 월드는 따로), 그 전이나 메이플 ID를 모르면 월드.
 * 90을 넘으면 넘은 만큼 가격이 낮은 결정이 수익에서 빠진다
 */
export interface CrystalLimitGroupCount {
  /** 묶음 키 (crystalLimitKey) */
  key: string
  /** 묶음에 든 캐릭터의 월드 (캐릭터 순서, 모르는 월드는 빈 문자열) */
  worldNames: string[]
  crystalCount: number
  /**
   * 월드 보기에서 지금 보는 월드 캐릭터의 결정 수 (crystalCount 중 이 월드 몫) — 게이지를 이 월드·다른 월드로
   * 나눠 칠한다. 전체 보기에서는 없다
   */
  scopedCrystalCount?: number
  /** 묶음에 든 등록 캐릭터 (캐릭터 순서) — 줄 이름(대표 캐릭터)과 툴팁에 쓴다 */
  members: CrystalLimitGroupMember[]
}

export interface CrystalLimitGroupMember {
  characterId: string
  name: string
  level: number | null
  /** 이 캐릭터의 판매 후보 결정 수 (주간 보스는 12개까지) */
  crystalCount: number
}

export interface AccountIncome {
  totalOptimalIncome: number
  totalWeeklyBossIncome: number
  totalMonthlyBossIncome: number
  totalDailyIncome: number
  totalCrystalCount: number
  /** 등록된 캐릭터의 판매 한도 묶음마다 (캐릭터 순서대로, 처치가 없어도 0으로) */
  crystalLimitGroups: CrystalLimitGroupCount[]
  characters: CharacterIncome[]
}

// ─────────────────────────────────────────────────────────────
// 캐릭터 스펙 관련 타입
// ─────────────────────────────────────────────────────────────

/** 전투력 / 스탯 */
export interface CharacterStat {
  stat_name: string
  stat_value: string
}

export interface CharacterStatResponse extends CharacterClassScopedResponse {
  final_stat: CharacterStat[]
  remain_ap: number
}

export interface CharacterBasicResponse extends DatedResponse {
  character_name: string
  world_name: string
  character_gender?: string
  character_class: string
  character_class_level?: string
  character_level: number
  character_exp: number
  character_exp_rate: string
  character_guild_name?: string
  character_image: string
}

export interface CharacterPopularityResponse extends DatedResponse {
  popularity: number
}

export interface CharacterProgressSnapshot {
  id: string
  characterId: string
  characterName: string
  ocid: string
  recordedAt: string
  level: number
  expRate: number
  characterExp: number
  combatPower: number
  unionLevel: number | null
  /** 유니온 아티팩트 레벨 (2026-11-02 추가 — 이전 스냅샷에는 없음) */
  unionArtifactLevel?: number | null
  /** 넥슨 Open API에서 그날 데이터를 다시 받아 갱신한 시각 (30일 갱신 의무). 없으면 recordedAt에 받은 그대로 */
  refreshedAt?: string
  /** 마지막으로 갱신을 시도한 시각 (그날 데이터를 받지 못해도 남긴다 — 하루 뒤에 다시 시도) */
  refreshCheckedAt?: string
}

export interface OverallRankingEntry {
  date: string
  ranking: number
  character_name: string
  world_name: string
  class_name: string
  sub_class_name: string
  character_level: number
  character_exp: number
  character_popularity: number
  character_guildname: string
}

export interface OverallRankingResponse {
  ranking: OverallRankingEntry[]
}

export interface OverallRankingQuery {
  date?: string
  world_name?: string
  world_type?: number
  class?: string
  page?: number
  ocid?: string
  nickname?: string
}

/** 유니온 랭킹 (ocid로 조회하면 해당 캐릭터의 유니온 순위 1건) */
export interface UnionRankingEntry {
  date: string
  ranking: number
  character_name: string
  world_name: string
  class_name: string
  sub_class_name: string
  union_level: number
  /** 공격대 전투력 */
  union_power: number
}

export interface UnionRankingResponse {
  ranking: UnionRankingEntry[]
}

export interface UnionRankingQuery {
  date: string
  ocid?: string
  world_name?: string
  page?: number
}

export interface DatedCharacterQuery {
  ocid: string
  date: string
}

/** 헥사 강화 */
export interface HexaSkillCore {
  hexa_core_name: string
  hexa_core_level: number
  hexa_core_type: string // "스킬 코어" | "마스터리 코어" | "공용 코어"
  linked_skill: Array<{ hexa_skill_id: string }>
}

export interface HexaMatrixResponse extends DatedResponse {
  character_hexa_core_equipment: HexaSkillCore[]
}

/** 헥사 스탯 */
export interface HexaStatCore {
  slot_id: string
  main_stat_name: string
  sub_stat_name_1: string
  sub_stat_name_2: string
  main_stat_level: number
  sub_stat_level_1: number
  sub_stat_level_2: number
  stat_grade: number
}

export interface HexaStatResponse extends CharacterClassScopedResponse {
  // 장착 중인 프리셋 (스탯 코어 1~3)
  character_hexa_stat_core: HexaStatCore[]
  character_hexa_stat_core_2: HexaStatCore[]
  character_hexa_stat_core_3: HexaStatCore[]
  // 스탯 코어 Ⅳ는 활성화하지 않았으면 빈 배열 (2026-12-17 패치 전 응답에는 없다)
  character_hexa_stat_core_4?: HexaStatCore[]
  // 저장된 프리셋
  preset_hexa_stat_core: HexaStatCore[]
  preset_hexa_stat_core_2: HexaStatCore[]
  preset_hexa_stat_core_3: HexaStatCore[]
  preset_hexa_stat_core_4?: HexaStatCore[]
}

/** 어센틱 스펙트럼 능력치 한 줄 (예: 크리티컬 데미지 / 4 / '0.08') */
export interface SymbolSpectrumStat {
  stat_name: string
  stat_level: number
  stat_value: string
}

/** 심볼 강화 */
export interface SymbolEquipment {
  symbol_name: string
  symbol_icon: string
  symbol_description: string
  symbol_force: string
  symbol_level: number
  symbol_str: string
  symbol_dex: string
  symbol_int: string
  symbol_luk: string
  symbol_hp: string
  symbol_drop_rate: string
  symbol_meso_rate: string
  symbol_exp_rate: string
  symbol_growth_count: number
  symbol_require_growth_count: number
  /** 어센틱 스펙트럼 — 프라임 어센틱심볼만 6줄, 나머지는 빈 배열 (2026-12-17 패치부터) */
  symbol_authentic_spectrum?: SymbolSpectrumStat[] | null
}

export interface SymbolEquipmentResponse extends CharacterClassScopedResponse {
  symbol: SymbolEquipment[]
}

/** 유니온 */
export interface UnionResponse extends OuidScopedResponse {
  union_level: number
  union_grade: string
  union_artifact_level?: number
  union_artifact_exp?: number
  union_artifact_point?: number
}

/** 유니온 아티팩트 (유캠) */
export interface UnionArtifactEffect {
  name: string
  level: number
}

export interface UnionArtifactCrystal {
  name: string
  /** 능력치 유효 여부 ('0': 유효, '1': 유효하지 않음) — 2026-12-17 패치 뒤에는 null */
  validity_flag?: string | null
  /** 유효 기간 (KST ISO 문자열, 기간이 끝났으면 'expired') — 2026-12-17 패치 뒤에는 null */
  date_expire?: string | null
  level: number
  crystal_option_name_1: string
  crystal_option_name_2: string
  crystal_option_name_3: string
}

/** 유니온 아티팩트 프리셋 (2026-12-17 패치부터, 최대 3개 — 유효 여부·유효 기간 항목은 없다) */
export interface UnionArtifactPreset {
  union_artifact_effect: UnionArtifactEffect[]
  union_artifact_crystal: UnionArtifactCrystal[]
  union_artifact_remain_ap: number
}

export interface UnionArtifactResponse extends DatedResponse {
  union_artifact_effect: UnionArtifactEffect[]
  union_artifact_crystal: UnionArtifactCrystal[]
  union_artifact_remain_ap: number
  /** 적용 중인 프리셋 번호 — 위 세 항목은 이 프리셋의 값이다 */
  use_preset_no?: number | null
  union_artifact_preset_1?: UnionArtifactPreset | null
  union_artifact_preset_2?: UnionArtifactPreset | null
  union_artifact_preset_3?: UnionArtifactPreset | null
}

export interface UnionChampionBadgeInfo {
  stat: string
}

export interface UnionChampionInfo {
  champion_name: string
  champion_slot: number
  champion_grade: string
  champion_class: string
  champion_badge_info: UnionChampionBadgeInfo[]
}

export interface UnionChampionResponse extends DatedResponse {
  union_champion: UnionChampionInfo[]
  champion_badge_total_info: UnionChampionBadgeInfo[]
}

/** 어빌리티 */
export interface AbilityInfo {
  ability_no: string
  ability_grade: string
  ability_value: string
}

export interface AbilityPreset {
  ability_preset_grade: string
  ability_info: AbilityInfo[]
}

export interface AbilityResponse extends DatedResponse {
  ability_grade: string
  ability_info: AbilityInfo[]
  remain_fame: number
  preset_no: number
  ability_preset_1: AbilityPreset
  ability_preset_2: AbilityPreset
  ability_preset_3: AbilityPreset
}

/** 세트 효과 */
export interface SetEffectOption {
  set_count: number
  set_option: string
}

export interface SetEffect {
  set_name: string
  total_set_count: number
  set_effect_info: SetEffectOption[]
}

export interface SetEffectResponse extends DatedResponse {
  set_effect: SetEffect[]
}

/** 기타 능력치 영향 요소 (character/other-stat, 마스터라벨 플러스 등). 값은 문자열로 온다 */
export interface OtherStatInfo {
  stat_name: string
  stat_value: string
}

export interface OtherStat {
  /** 예: '[마스터라벨 플러스] 전투 플러스' */
  other_stat_type: string
  stat_info: OtherStatInfo[] | null
}

export interface OtherStatResponse {
  /** 최신 조회(date 생략)에서는 null로 온다 (2026-11-28 실제 응답) */
  date: string | null
  other_stat: OtherStat[] | null
}

/** 링크 스킬 */
export interface LinkSkill {
  skill_name: string
  skill_description: string
  skill_level: number
  skill_effect: string
  skill_icon: string
}

/**
 * 캐릭터 스펙 화면의 마지막 조회 결과 캐시 (Main 파일 캐시, API 점검 중에 대신 보여 준다).
 * data는 Renderer의 SpecData(stat·basic·union … 응답 묶음)를 그대로 담는다
 */
export interface CharacterSpecCacheEntry {
  /** 저장 시각 (ISO) */
  savedAt: string
  data: Record<string, unknown>
}

export interface LinkSkillResponse extends CharacterClassScopedResponse {
  character_link_skill: LinkSkill[]
  character_owned_link_skill: LinkSkill
  /** 링크 스킬 프리셋 (적용 중인 프리셋 번호는 오지 않는다 — 빈 프리셋은 빈 배열) */
  character_link_skill_preset_1?: LinkSkill[] | null
  character_link_skill_preset_2?: LinkSkill[] | null
  character_link_skill_preset_3?: LinkSkill[] | null
  character_owned_link_skill_preset_1?: LinkSkill | null
  character_owned_link_skill_preset_2?: LinkSkill | null
  character_owned_link_skill_preset_3?: LinkSkill | null
}

/** 유니온 공격대 */
export interface UnionRaiderBlock {
  block_type: string
  block_class: string
  block_level: string
  block_control_point: { x: number; y: number }
  block_position: Array<{ x: number; y: number }>
}

export interface UnionStateStatPreset {
  preset_no: number
  union_state_stat: string[]
}

export interface UnionRaiderResponse extends OuidScopedResponse {
  /** 공격대원 효과 (B등급 이상 캐릭터마다 1개) */
  union_raider_stat: string[]
  // 2026-06-18 유니온 개편으로 전투지도가 삭제되어 아래 3개 필드는 빈 배열로 내려온다.
  union_occupied_stat: string[]
  union_inner_stat: Array<{ stat_field_id: string; stat_field_effect: string }>
  union_block: UnionRaiderBlock[]
  /** 적용 중인 유니온 스탯 프리셋 번호 */
  use_preset_no?: number
  /** 적용 중인 유니온 스탯 효과 */
  union_state_stat?: string[]
  /** 프리셋(1~10)별 유니온 스탯 효과 */
  union_state_stat_preset?: UnionStateStatPreset[]
  /** 총 유니온 포인트 */
  union_max_point?: number | null
}

/** V매트릭스 코어 */
export interface VCore {
  slot_id: string
  v_core_name: string // 코어 이름 (ex. "파이널 어택: 소드")
  v_core_type: string // "강화 코어" | "스킬 코어" | "특수 코어"
  v_core_level: number // 0 ~ 25
}

export interface VMatrixResponse extends CharacterClassScopedResponse {
  character_v_core_equipment: VCore[]
  character_v_matrix_remain_slot_upgrade_point: number
}

/** 캐릭터 스킬 */
export interface CharacterSkill {
  skill_name: string
  skill_description: string
  skill_level: number
  skill_effect: string
  skill_icon: string // 아이콘 이미지 URL
  skill_effect_next?: string
}

export interface CharacterSkillResponse extends CharacterClassScopedResponse {
  character_skill_grade: string // "0" ~ "6"
  character_skill: CharacterSkill[]
}

// ─── 강화 이력 ────────────────────────────────────────────────

/**
 * 메이플스토리 공식 홈페이지 확률형 아이템 > 잠재능력 옵션 확률 검색 요청.
 * cubeItemId는 확률표 종류(잠재능력 재설정·블랙 큐브 5062010 등), grade 1 레어 ~ 4 레전드리,
 * partsType은 공식 장비 분류 번호(1 무기 ~ 20 기계심장), level은 장비 레벨(0~250)
 */
export interface PotentialOptionTableQuery {
  cubeItemId: string
  grade: number
  partsType: number
  level: number
}

/**
 * 공식 홈페이지 확률형 아이템 > 소울 잠재능력 옵션 확률 검색 요청.
 * grade 1 레어 ~ 4 레전드리, amplification은 소울 잠재능력 증폭 단계(1~4)
 */
export interface SoulPotentialOptionTableQuery {
  grade: number
  amplification: number
}

/** 잠재능력 옵션 한 줄의 후보 (rate는 %) */
export interface PotentialOptionCandidate {
  name: string
  rate: number
}

/** 첫 번째·두 번째·세 번째 옵션 줄의 후보와 확률 (빈 배열이면 그 분류·레벨에는 옵션 확률이 없다) */
export interface PotentialOptionTable {
  lines: PotentialOptionCandidate[][]
}

export interface StarforceEventInfo {
  success_rate: string
  destroy_decrease_rate: string
  cost_discount_rate: string
  plus_value: string
  starforce_event_range: string
  recovery_cost_discount_rate: string
}

export interface StarforceHistoryItem {
  id: string
  item_upgrade_result: string
  item_level?: number
  before_starforce_count: number
  after_starforce_count: number
  starcatch_result: string
  superior_item_flag: string
  destroy_defence: string
  chance_time: string
  event_field_flag: string
  upgrade_item: string
  protect_shield: string
  bonus_stat_upgrade: string
  character_name: string
  world_name: string
  target_item: string
  date_create: string
  starforce_cost?: number | string
  upgrade_cost?: number | string
  use_meso?: number | string
  used_meso?: number | string
  item_icon?: string
  starforce_event_list: StarforceEventInfo[]
}

export interface PotentialOption {
  value: string
  grade: string
}

export interface PotentialHistoryItem {
  id: string
  character_name: string
  date_create: string
  potential_type: string
  item_upgrade_result: string
  miracle_time_flag: string
  item_equipment_part: string
  item_level: number
  target_item: string
  potential_option_grade: string
  additional_potential_option_grade: string
  upgrade_guarantee: boolean
  upgrade_guarantee_count: number
  before_potential_option: PotentialOption[]
  before_additional_potential_option: PotentialOption[]
  after_potential_option: PotentialOption[]
  after_additional_potential_option: PotentialOption[]
}

export interface CubeHistoryItem {
  id: string
  character_name: string
  date_create: string
  cube_type: string
  item_upgrade_result: string
  miracle_time_flag: string
  item_equipment_part: string
  item_level: number
  target_item: string
  potential_option_grade: string
  additional_potential_option_grade: string
  upgrade_guarantee: boolean
  upgrade_guarantee_count: number
  before_potential_option: PotentialOption[]
  before_additional_potential_option: PotentialOption[]
  after_potential_option: PotentialOption[]
  after_additional_potential_option: PotentialOption[]
}

export interface SoulPotentialHistoryItem {
  id: string
  character_name: string
  date_create: string
  item_upgrade_result: string
  /** 소울 증폭 단계 */
  soul_potential_amplified_grade: number
  target_item: string
  soul_potential_grade: string
  upgrade_guarantee: boolean
  upgrade_guarantee_count: number
  before_soul_potential_option: PotentialOption[]
  after_soul_potential_option: PotentialOption[]
}

export interface EnhanceHistoryQueryParams {
  ouid: string
  count?: number
  date?: string
  cursor?: string
}

export type EnhanceHistoryType = 'starforce' | 'potential' | 'cube' | 'soul-potential'

export interface EnhanceHistoryItemMap {
  starforce: StarforceHistoryItem
  potential: PotentialHistoryItem
  cube: CubeHistoryItem
  'soul-potential': SoulPotentialHistoryItem
}

export interface EnhanceHistoryDayRequest {
  type: EnhanceHistoryType
  ouid: string
  /** KST 기준 YYYY-MM-DD */
  date: string
  /** true면 로컬 캐시를 무시하고 다시 조회 */
  forceRefresh?: boolean
}

export interface EnhanceHistoryDayResult<T = unknown> {
  date: string
  items: T[]
  fromCache: boolean
}

/**
 * Nexon Open API 강화 이력 조회 가능 범위
 * - 공통: 최근 2년 데이터만 제공
 * - 스타포스: 2023-12-27부터, 잠재능력 재설정: 2024-01-25부터 (큐브는 고정 시작일 없음)
 * - 소울 잠재능력 재설정: 2026-09-17 업데이트로 추가
 */
export const ENHANCE_HISTORY_RETENTION_YEARS = 2
export const ENHANCE_HISTORY_FIRST_DATE: Partial<Record<EnhanceHistoryType, string>> = {
  starforce: '2023-12-27',
  potential: '2024-01-25',
  'soul-potential': '2026-09-17'
}

// ─── 메이플 스케줄러 API 타입 ──────────────────────────────────

export interface SchedulerDailyContent {
  content_name: string
  type: string
  registration_flag: string
  now_count: number
  max_count: number
  quest_state: string | null
}

export interface SchedulerWeeklyContent {
  content_name: string
  type: string
  registration_flag: string
  now_count: number
  max_count: number
  quest_state: string | null
}

export interface SchedulerBossContent {
  content_name: string
  difficulty: string
  cycle: string
  list_order_no: number
  registration_flag: string
  complete_flag: string
}

export interface SchedulerCharacterStateResponse {
  date: string | null
  character_name: string
  world_name: string
  character_level: number
  character_class: string
  daily_contents?: SchedulerDailyContent[]
  weekly_contents?: SchedulerWeeklyContent[]
  boss_contents: SchedulerBossContent[]
  weekly_boss_clear_count: number
  weekly_boss_clear_limit_count: number
}

// ─── 백업 파일 (내보내기/가져오기) ───────────────────────────────

export const BACKUP_FILE_APP_ID = 'maplestory-income'
// 2: 월간 수동 잠금을 manualLockMonth로 저장 (예전 버전이 잘못 읽지 않도록 불러오기를 막는다)
export const BACKUP_FILE_FORMAT_VERSION = 2

export interface BackupData {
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
  /** 드롭 보관함. 예전 버전 백업에는 없다 (없으면 빈 보관함) */
  dropStorage?: DropStorageItem[]
  /** 노트 데이터 (자유 노트·보스 클리어 타임·착용 장비 메모). 예전 버전 백업에는 없다 */
  notesData?: NotesData
}

export interface BackupFile {
  app: typeof BACKUP_FILE_APP_ID
  formatVersion: number
  appVersion: string
  exportedAt: string
  data: BackupData
}

export interface BackupFileResult {
  success: boolean
  canceled?: boolean
  error?: string
  filePath?: string
  exportedAt?: string
}

/** 자동 백업을 남긴 때: 변경 후·종료 시 / 주간 결산 직전 / 복원·가져오기 직전 / 저장 데이터 보정 직전 */
export type AutoBackupKind = 'change' | 'weekly' | 'restore' | 'migration'

export interface AutoBackupFileInfo {
  /** 백업 폴더 안의 파일 이름 (복원 요청에 그대로 돌려준다) */
  fileName: string
  kind: AutoBackupKind
  createdAt: string
  size: number
}

/** 자동 백업 상태 — 켜기와 폴더는 이 PC 공통, 목록은 지금 계정 것 */
export interface AutoBackupStatus {
  enabled: boolean
  directory: string
  isCustomDirectory: boolean
  /** 최신 것부터 */
  files: AutoBackupFileInfo[]
  /** 마지막 자동 백업이 실패했으면 그 이유 */
  lastError: string | null
}

export interface AutoBackupActionResult {
  success: boolean
  canceled?: boolean
  error?: string
  status: AutoBackupStatus
}

// ─── 공지사항 및 게임 업데이트 API ────────────────────────────────

export interface NoticeListItem {
  notice_id: number
  title: string
  url: string
  date: string
}

export interface UpdateNoticeListResponse {
  update_notice: NoticeListItem[]
}

export interface NoticeListResponse {
  notice: NoticeListItem[]
}

/** 진행 중 이벤트 공지 (notice-event) — 시각은 KST (예: 2026-11-19T10:00+09:00) */
export interface EventNoticeListItem extends NoticeListItem {
  date_event_start: string
  date_event_end: string
}

export interface EventNoticeListResponse {
  event_notice: EventNoticeListItem[]
}

/** 진행 중 이벤트 공지 하나 (시각은 ISO) — 이벤트 페이지·썬데이 메이플 상단 공지 */
export interface EventNotice {
  noticeId: number
  title: string
  url: string
  /** 공지 등록 시각 */
  postedAt: string
  eventStart: string
  eventEnd: string
}

/** 이벤트 공지 조회 결과 — 실패하면 마지막으로 받은 목록(없으면 빈 목록)과 failed */
export interface EventNoticeResult {
  notices: EventNotice[]
  /** 목록을 받은 시각 (ISO, 받은 적 없으면 null) */
  fetchedAt: string | null
  failed: boolean
}

/** 이벤트 페이지의 공지 탭 — 일반 공지 · 업데이트 · 캐시샵 */
export type NoticeBoardKind = 'notice' | 'update' | 'cashshop'

/** 공지 탭의 글 하나 (시각은 ISO) */
export interface NoticeBoardItem {
  noticeId: number
  title: string
  url: string
  /** 공지 등록 시각 */
  postedAt: string
  /** 캐시샵 썸네일 (nexon.com https만, 없으면 null) */
  thumbnailUrl: string | null
  /** 캐시샵 판매 기간 (캐시샵이 아니면 null) */
  sale: { start: string | null; end: string | null; always: boolean } | null
}

export interface NoticeBoardResult {
  items: NoticeBoardItem[]
  /** 목록을 받은 시각 (ISO, 받은 적 없으면 null) */
  fetchedAt: string | null
  failed: boolean
}

/** 이벤트 페이지 계정별 기록 */
export interface EventNoticeState {
  /** 이벤트 탭에서 마지막으로 본 가장 큰 공지 id (이보다 큰 공지는 NEW) */
  lastSeenNoticeId: number | null
  /** 공지 탭마다 마지막으로 본 가장 큰 공지 id */
  boardLastSeen: Partial<Record<NoticeBoardKind, number>>
}

export interface NoticeDetailResponse {
  title: string
  url: string
  contents: string
  date: string
}

export interface NoticeWithDetail extends NoticeListItem {
  contents: string
}

export interface NoticeFetchOptions {
  /** 수집할 최대 공지 개수 (기본값: 전체/제한없음) */
  maxCount?: number
  /** 이 공지 ID보다 큰(더 최신) 공지만 수집 */
  sinceNoticeId?: number
  /** 이 날짜 이후의 공지만 수집 (ISO 또는 YYYY-MM-DD) */
  sinceDate?: string
  /** 수집할 공지 유형 ('update': 클라이언트 업데이트, 'general': 일반/점검 공지, 'all': 둘 다, 기본값: 'update') */
  noticeType?: 'update' | 'general' | 'all'
}

// ─── 공지 영향도 분석 및 변경 명세서 (ImpactAnalyzer) ─────────────

export type UpdateCategory =
  | 'boss_price'
  | 'boss_drop'
  | 'symbol_spec'
  | 'union_spec'
  | 'starforce'
  | 'openapi'

export interface GameUpdateChange {
  category: UpdateCategory
  action: 'update' | 'add' | 'remove'
  target: {
    name: string
    difficulty?: string
    [key: string]: unknown
  }
  currentValue?: string | number | null
  newValue: string | number
  /** 공지 상에 기재된 변경 전(기존) 가격 */
  oldPriceInNotice?: number | null
  /** 현재 앱 데이터와 이미 일치하는지 여부 */
  isUpToDate?: boolean
  reason?: string
}

export interface NoticeFilterResult {
  isRelevant: boolean
  matchedCategories: Array<{
    category: UpdateCategory
    matchedKeywords: string[]
  }>
  noticeId: number
  title: string
  date: string
  url: string
}

export interface GameUpdateDiffSpec {
  noticeId: number
  noticeTitle: string
  noticeDate: string
  noticeUrl: string
  generatedAt: string
  matchedCategories: UpdateCategory[]
  changes: GameUpdateChange[]
  summary: string
}

export interface SaveDiffSpecOptions {
  /** 저장할 전체 파일 경로 (미지정 시 directory와 noticeId 기반 자동 결정) */
  filePath?: string
  /** 저장할 디렉터리 경로 (기본값: 프로젝트 updates/diffs 또는 앱 데이터 디렉터리) */
  directory?: string
  /** 파일명 (미지정 시 game-update-diff-{noticeId}.json) */
  fileName?: string
}

export interface SaveBatchOptions {
  /** 저장할 디렉터리 경로 */
  directory?: string
  /** 단일 합본 파일로도 묶어서 저장할지 여부 */
  combine?: boolean
  /** 합본 파일명 */
  combinedFileName?: string
}

export interface SaveDiffSpecResult {
  filePath: string
  byteCount: number
}

export interface ExportDialogResult {
  canceled: boolean
  filePath?: string
}

export interface SaveBatchResult {
  filePaths: string[]
  combinedFilePath?: string
}

// ─── 패치 적용기 (PatchApplier) 모델 ──────────────────────────────

export interface PatchOptions {
  /** 실제 파일 수정 없이 시뮬레이션만 수행할지 여부 (기본값: false) */
  dryRun?: boolean
  /** 패치 적용 전 대상 파일 자동 백업 생성 여부 (기본값: true) */
  createBackup?: boolean
  /** 백업 디렉터리 경로 (기본값: updates/backups) */
  backupDir?: string
  /** 수정 대상 boss_data.json 파일 경로 (기본값: 프로젝트 내 src/shared/data/boss_data.json) */
  bossDataPath?: string
}

export interface AppliedChangeDetail {
  category: UpdateCategory
  target: {
    name: string
    difficulty?: string
  }
  action: 'update' | 'add' | 'remove'
  oldValue?: string | number | null
  newValue: string | number
  status: 'applied' | 'skipped' | 'failed'
  message?: string
}

export interface PatchResult {
  success: boolean
  noticeId: number
  totalChanges: number
  appliedCount: number
  skippedCount: number
  failedCount: number
  backupPath?: string
  details: AppliedChangeDetail[]
  message: string
}

export interface RollbackResult {
  success: boolean
  targetPath: string
  restoredFrom: string
  message: string
}

// ─── 계정 전환 (계정마다 데이터·API 키를 따로 둔다) ───────────────────

/** 만들 수 있는 계정 수 */
export const MAX_PROFILES = 5
/** 처음부터 있던 데이터(app-data.db)의 계정 id — 지울 수 없다 */
export const DEFAULT_PROFILE_ID = 'default'
/**
 * 계정 이름 최대 글자 수 — 사이드바 계정 단추 아래(폭 44px, 9px 글자)에 잘리지 않고 2줄 안에 들어가는 길이.
 * 메이플스토리체는 한글·넓은 영문이 한 줄에 5자라 2줄 10자, 다른 글꼴도 들어가게 여유를 두었다
 */
export const PROFILE_LABEL_MAX_LENGTH = 8

/** 모든 계정이 함께 쓰는 유저 프로필 (대시보드·설정·공유 이미지의 닉네임·이미지) */
export interface UserProfile {
  nickname: string
  /** 128px로 줄인 data URL, 없으면 빈 문자열 */
  avatar: string
}

/**
 * 계정 목록에서 펼쳐 보는 메이플 ID 캐릭터 — 메이플 ID를 아는 캐릭터만 (Character의 일부, 묶음 키는 해시라 원문이 아니다).
 * 화면이 Character처럼 써서 메이플 ID 목록(대표 캐릭터 `외 N`·월드·캐릭터 수)을 만든다
 */
export interface ProfileMapleIdCharacter {
  id: string
  name: string
  level: number
  worldName?: string
  mapleIdGroup: string
}

/** 화면에 보여 줄 계정 정보 (API 키 자체는 보내지 않는다) */
export interface ProfileSummary {
  id: string
  label: string
  createdAt: string
  isDefault: boolean
  /** 그 계정 데이터의 캐릭터 수 (읽지 못하면 0) */
  characterCount: number
  /** 그 계정 캐릭터들의 메이플 ID 가짓수 (메이플 ID를 모르는 캐릭터는 빼고 센다) */
  mapleIdCount: number
  /** 그 계정의 메이플 ID 캐릭터 (계정 줄을 펼쳐 메이플 ID 목록을 보인다) */
  mapleIdCharacters: ProfileMapleIdCharacter[]
  /** 그 계정 설정의 메이플 ID 이름 (settings.mapleIdNames) */
  mapleIdNames: Record<string, string>
  /** 그 계정에 API 키가 저장되어 있는지 */
  hasApiKey: boolean
}

export interface ProfileListResult {
  activeProfileId: string
  profiles: ProfileSummary[]
  maxProfiles: number
}

/** 지운 계정 (userData/backups/deleted-profiles의 데이터 파일) — 계정 설정에서 되살린다 */
export interface DeletedProfileSummary {
  /** 백업 파일 이름 (확장자 제외, `<계정 id>-<지운 시각>`) — 되살리기 요청에 쓴다 */
  backupId: string
  profileId: string
  /** 지울 때 이름 (이름을 남기기 전에 지운 계정은 null) */
  label: string | null
  deletedAt: string
  characterCount: number
  mapleIdCount: number
  mapleIdCharacters: ProfileMapleIdCharacter[]
  mapleIdNames: Record<string, string>
  hasApiKey: boolean
}

export interface ProfileActionResult {
  success: boolean
  error?: string
  /** 만들거나 이름을 바꾼 계정 */
  profile?: ProfileSummary
}
