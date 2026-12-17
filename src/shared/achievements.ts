import { ALL_BOSSES, bossKey } from './bossRegistry'
import { isManualMonthlyLock, stripLockSuffix } from './bossLock'
import { migrateSeasonBossKey } from './seasonBossMigration'
import { KST_OFFSET_MS, getWeekKeyFromIso, toKstDateStr } from './kstTime'
import type {
  CharacterBossEntry,
  CharacterPeakCombatPower,
  Difficulty,
  DropPartyDistribution,
  DropStorageKind,
  LedgerEntry,
  PotionSessionEntry,
  WeeklyIncomeRecord
} from './types'

/**
 * 업적·칭호 (모든 계정이 함께 쓰는 통합 프로필, userData/profiles.json의 progress.achievements).
 * - 출석·퀘스트 기록과 지금 계정의 보스·결산·드롭·가계부·사냥·캐릭터 기록으로 판정한다
 *   (이미 쌓인 기록으로 판정하므로 업데이트하면 지난 기록만큼 바로 달성된다)
 * - 한 번 달성한 업적은 기록을 지우거나 계정을 바꿔도 남는다. 달성하면 경험치를 한 번 준다
 * - 달성한 업적 이름은 칭호로 골라 대시보드 계정 레벨 옆에 붙일 수 있다
 * - 보스 도감 업적(보스·난이도마다 하나)은 보스 데이터(@shared/bossRegistry)에서 만들어,
 *   새 보스·난이도를 추가하면 업적도 함께 생긴다
 * Main(저장)과 Renderer(판정·표시)가 같은 정의를 쓰도록 순수 함수만 둔다.
 */

export interface AchievementStats {
  // 출석·퀘스트
  /** 누적 출석 일수 */
  attendanceDays: number
  /** 가장 길었던 연속 출석 일수 */
  bestStreak: number
  /** 일일 퀘스트를 모두 끝낸 날 (누적) */
  questFullDays: number
  /** 끝낸 퀘스트 수 (누적) */
  questCompleted: number
  /** 계정(출석) 레벨 */
  accountLevel: number
  // 보스
  /** 결산한 보스 처치 횟수 */
  settledBossClears: number
  /** 결산한 주 가운데 가장 많았던 한 주 보스 처치 횟수 */
  bestWeekBossClears: number
  /** 처치한 보스 종류 (난이도와 관계없이 이름 기준) */
  bossKinds: number
  /** 처치한 보스·난이도 종류 */
  bossKeyKinds: number
  easyBossKinds: number
  normalBossKinds: number
  hardBossKinds: number
  chaosBossKinds: number
  extremeBossKinds: number
  /** 시즌 보스를 뺀 익스트림 보스 종류 (익스트림 완전 정복) */
  regularExtremeBossKinds: number
  /** 혼자(1인 파티) 처치한 보스·난이도 종류 */
  soloBossKinds: number
  /** 혼자 처치한 하드 이상(하드·카오스·익스트림) 보스·난이도 종류 */
  soloHardBossKinds: number
  // 수익
  /** 주간 결산을 받은 주 수 */
  settledWeeks: number
  /** 결산한 주의 보스 결정 수익 합계 */
  totalCrystalIncome: number
  bestWeekCrystalIncome: number
  /** 결산한 주의 드롭 수익 합계 */
  totalDropIncome: number
  bestWeekDropIncome: number
  /** 결산한 주의 결정 + 드롭 수익 합계 */
  totalSettledIncome: number
  bestWeekSettledIncome: number
  /** 가계부 수입 합계 */
  ledgerIncomeTotal: number
  /** 가계부 지출 합계 */
  ledgerExpenseTotal: number
  /** 가계부 수입 한 건 최고 금액 */
  bestLedgerIncome: number
  // 아이템
  /** 기록한 드롭 아이템 개수 (보관함에서 판 기록은 획득이 아니라 빼고 센다) */
  dropCount: number
  /** 기록한 드롭 아이템 종류 */
  dropKinds: number
  /** 기록한 드롭 아이템 1개의 최고 가격 (판매가가 있으면 판매가, 없으면 기록 시세) */
  bestDropPrice: number
  /** 판매 금액을 남긴 드롭 기록 수 */
  soldDropCount: number
  /** 보관함에서 사용한 아이템 개수 */
  usedDropCount: number
  // 사냥
  /** 누적 사냥 시간 (분) */
  huntingMinutes: number
  huntingSessions: number
  /** 한 번 사냥한 최장 시간 (분) */
  longestHuntMinutes: number
  huntingMeso: number
  /** 한 번 사냥으로 번 최고 메소 */
  bestHuntMeso: number
  solErdaFragments: number
  // 캐릭터·기록
  characterCount: number
  maxCharacterLevel: number
  /** 260레벨 이상 캐릭터 수 */
  level260Characters: number
  /** 캐릭터가 있는 월드 수 */
  worldCount: number
  ledgerEntryCount: number
  // 이색·재미 기록
  /** 새벽 2시~6시(KST) 사이 보스 처치 횟수 */
  nightOwlBossClears: number
  /** 목요일 00시~02시(KST) 주간 초기화 직후 보스 처치 횟수 */
  thursdayOpenRunClears: number
  /** 수요일 22시~24시(KST) 초기화 직전 보스 처치 횟수 */
  wednesdayLastMinuteClears: number
  /** 새벽 2시~6시(KST) 사이 사냥 기록 횟수 */
  nightHuntSessions: number
  /** 2인 파티 보스 처치 횟수 */
  duoBossClears: number
  /** 6인 풀파티 보스 처치 횟수 */
  fullPartyBossClears: number
  /** 하루(KST) 최다 보스 처치 횟수 */
  bestDayBossClears: number
  /** 같은 보스·난이도 누적 최다 처치 횟수 */
  maxSameBossClears: number
  /** 파티 드롭 분배 제외(독식) 기록 횟수 */
  soloLootDropCount: number
  /** 파티 드롭 분배 정산 완료 기록 횟수 */
  settledPartyDropCount: number
  /** 한 주 최다 드롭 아이템 획득 개수 */
  bestWeekDropCount: number
  /** 한 주 최다 칠흑·광휘 아이템 획득 개수 */
  bestWeekRareDropCount: number
  /** 현재 드롭 보관함에 보관 중인 아이템 개수 */
  dropStorageCount: number
  /** 스타포스 강화 누적 지출 메소 */
  starforceExpenseTotal: number
  /** 잠재능력 재설정(큐브) 누적 지출 메소 */
  cubeExpenseTotal: number
  /** 가계부 지출 한 건 최고 금액 */
  bestLedgerExpense: number
  /** 가계부 지출이 10억 이상이며 수입의 2배를 넘겼는지 (0 | 1) */
  overspendFlag: number
  /** 30분 이하 짧은 사냥 기록 횟수 */
  shortHuntCount: number
  /** 30분 이상 사냥에서 솔 에르다 조각 0개 기록 횟수 */
  zeroFragmentHuntCount: number
  /** 한 번 사냥으로 얻은 최다 솔 에르다 조각 수 */
  bestHuntFragments: number
  /** 보유 캐릭터의 서로 다른 직업 수 */
  uniqueClassCount: number
  /** 보유 캐릭터 중 최고 전투력 */
  maxCombatPower: number
  /** 가계부에서 사용한 서로 다른 분류 수 */
  ledgerCategoryKinds: number
  /** 칭호를 장착 중인지 (0 | 1) */
  equippedTitleFlag: number
  /** 프로필 배경을 직접 골랐는지 (0 | 1) */
  customSkinFlag: number
  /** 한 번이라도 처치한 보스·난이도 (`이름__난이도`) */
  defeatedBossKeys: string[]
  /** 한 번이라도 기록한 드롭 아이템 이름 */
  acquiredItemNames: string[]
}

export type CountStat = {
  [K in keyof AchievementStats]: AchievementStats[K] extends number ? K : never
}[keyof AchievementStats]

/** 숫자 기록의 단위 (화면에서 진행도를 적을 때 쓴다) */
export type StatUnit =
  | 'day'
  | 'week'
  | 'times'
  | 'count'
  | 'kind'
  | 'meso'
  | 'power'
  | 'minute'
  | 'person'
  | 'level'
  | 'world'
  | 'flag'

export const STAT_UNITS: Record<CountStat, StatUnit> = {
  attendanceDays: 'day',
  bestStreak: 'day',
  questFullDays: 'day',
  questCompleted: 'count',
  accountLevel: 'level',
  settledBossClears: 'times',
  bestWeekBossClears: 'times',
  bossKinds: 'kind',
  bossKeyKinds: 'kind',
  easyBossKinds: 'kind',
  normalBossKinds: 'kind',
  hardBossKinds: 'kind',
  chaosBossKinds: 'kind',
  extremeBossKinds: 'kind',
  regularExtremeBossKinds: 'kind',
  soloBossKinds: 'kind',
  soloHardBossKinds: 'kind',
  settledWeeks: 'week',
  totalCrystalIncome: 'meso',
  bestWeekCrystalIncome: 'meso',
  totalDropIncome: 'meso',
  bestWeekDropIncome: 'meso',
  totalSettledIncome: 'meso',
  bestWeekSettledIncome: 'meso',
  ledgerIncomeTotal: 'meso',
  ledgerExpenseTotal: 'meso',
  bestLedgerIncome: 'meso',
  dropCount: 'count',
  dropKinds: 'kind',
  bestDropPrice: 'meso',
  soldDropCount: 'times',
  usedDropCount: 'count',
  huntingMinutes: 'minute',
  huntingSessions: 'times',
  longestHuntMinutes: 'minute',
  huntingMeso: 'meso',
  bestHuntMeso: 'meso',
  solErdaFragments: 'count',
  characterCount: 'person',
  maxCharacterLevel: 'level',
  level260Characters: 'person',
  worldCount: 'world',
  ledgerEntryCount: 'count',
  nightOwlBossClears: 'times',
  thursdayOpenRunClears: 'times',
  wednesdayLastMinuteClears: 'times',
  nightHuntSessions: 'times',
  duoBossClears: 'times',
  fullPartyBossClears: 'times',
  bestDayBossClears: 'times',
  maxSameBossClears: 'times',
  soloLootDropCount: 'times',
  settledPartyDropCount: 'times',
  bestWeekDropCount: 'count',
  bestWeekRareDropCount: 'count',
  dropStorageCount: 'count',
  starforceExpenseTotal: 'meso',
  cubeExpenseTotal: 'meso',
  bestLedgerExpense: 'meso',
  overspendFlag: 'flag',
  shortHuntCount: 'times',
  zeroFragmentHuntCount: 'times',
  bestHuntFragments: 'count',
  uniqueClassCount: 'kind',
  maxCombatPower: 'power',
  ledgerCategoryKinds: 'kind',
  equippedTitleFlag: 'flag',
  customSkinFlag: 'flag'
}

export type AchievementCategory =
  | 'attendance'
  | 'level'
  | 'quest'
  | 'boss'
  | 'item'
  | 'income'
  | 'hunting'
  | 'record'
  | 'fun'

export const ACHIEVEMENT_CATEGORIES: readonly {
  id: AchievementCategory
  name: string
  description: string
}[] = [
  { id: 'attendance', name: '출석', description: '연속·누적 출석' },
  { id: 'level', name: '계정 레벨', description: '출석·퀘스트·업적 경험치로 오르는 계정 레벨' },
  { id: 'quest', name: '퀘스트', description: '일일 퀘스트 완주와 퀘스트 완료 수' },
  { id: 'boss', name: '보스', description: '처치 횟수·난이도·솔로, 보스·난이도별 도감' },
  { id: 'item', name: '아이템', description: '획득 개수·종류·가치, 칠흑·광휘·여명 세트 수집' },
  { id: 'income', name: '수익', description: '결정·드롭·가계부 수익과 지출' },
  { id: 'hunting', name: '사냥', description: '사냥 시간·횟수·메소·솔 에르다 조각' },
  { id: 'record', name: '캐릭터·기록', description: '캐릭터 레벨·수, 결산·가계부 기록' },
  { id: 'fun', name: '이색·재미', description: '메이플 일상의 유쾌한 기록과 히든 업적' }
]

export type AchievementGoal =
  | { kind: 'count'; stat: CountStat; target: number }
  /** 이 보스·난이도(`이름__난이도`)를 처치하면 달성 */
  | { kind: 'boss'; bossKey: string }
  /** 이름에 keyword가 들어간 드롭 아이템을 기록하면 달성 */
  | { kind: 'item'; keyword: string }
  /** 수집 세트(ITEM_COLLECTIONS)에서 target종을 기록하면 달성 */
  | { kind: 'collection'; collectionId: string; target: number }

export interface AchievementDefinition {
  id: string
  category: AchievementCategory
  /** 분야 안의 묶음 (팝업 소제목). 보스 도감은 보스 이름 */
  group: string
  /** 업적 이름 (칭호로도 쓴다) */
  name: string
  /** 달성 조건 */
  description: string
  xp: number
  goal: AchievementGoal
  /** 달성 전까지 이름과 정확한 조건을 숨기는 히든 업적 */
  secret?: boolean
  /** 히든 업적 미달성 상태에서 보여 줄 힌트 */
  hint?: string
}

// ─── 수집 세트 ─────────────────────────────────────────

export interface ItemCollection {
  id: string
  name: string
  /** keyword가 이름에 들어간 드롭 아이템을 그 아이템으로 본다 (선택 상자 등 이름이 조금 달라도 센다) */
  items: readonly { name: string; keyword: string }[]
}

function itemsOf(names: readonly string[]): ItemCollection['items'] {
  return names.map((name) => ({ name, keyword: name }))
}

export const ITEM_COLLECTIONS: readonly ItemCollection[] = [
  {
    id: 'pitch',
    name: '칠흑의 보스 세트',
    items: itemsOf([
      '루즈 컨트롤 머신 마크',
      '마력이 깃든 안대',
      '컴플리트 언더컨트롤',
      '몽환의 벨트',
      '고통의 근원',
      '커맨더 포스 이어링',
      '거대한 공포',
      '창세의 뱃지',
      '저주받은 마도서',
      '미트라의 분노'
    ])
  },
  {
    id: 'radiance',
    name: '광휘의 보스 세트',
    items: itemsOf([
      '근원의 속삭임',
      '황홀한 악몽',
      '죽음의 맹세',
      '불멸의 유산',
      '오만의 원죄',
      '굶주리는 핏빛 원혼'
    ])
  },
  {
    id: 'dawn',
    name: '여명의 보스 세트',
    items: itemsOf([
      '가디언 엔젤 링',
      '트와일라이트 마크',
      '에스텔라 이어링',
      '데이브레이크 펜던트'
    ])
  },
  {
    id: 'hammer',
    name: '익셉셔널 해머',
    items: itemsOf([
      '익셉셔널 해머 (얼굴장식)',
      '익셉셔널 해머 (눈장식)',
      '익셉셔널 해머 (벨트)',
      '익셉셔널 해머 (훈장)',
      '익셉셔널 해머 (귀고리)',
      '익셉셔널 해머 (포켓)',
      '익셉셔널 해머 (펜던트)'
    ])
  }
]

function findCollection(id: string): ItemCollection | undefined {
  return ITEM_COLLECTIONS.find((collection) => collection.id === id)
}

function hasItem(names: readonly string[], keyword: string): boolean {
  return names.some((name) => name.includes(keyword))
}

/** 수집 세트에서 기록한 아이템 종류 수 */
export function collectionOwnedCount(collection: ItemCollection, names: readonly string[]): number {
  return collection.items.filter((item) => hasItem(names, item.keyword)).length
}

// ─── 정의를 만드는 도우미 ──────────────────────────────────

/** 메소 금액 문구. 상위 단위로 올려 적는다 (1억 미만 만, 1조 미만 억, 그 이상 조) */
export function mesoLabel(value: number): string {
  const JO = 1_0000_0000_0000
  const EOK = 1_0000_0000
  if (value >= JO) {
    const jo = Math.floor(value / JO)
    const eok = Math.floor((value % JO) / EOK)
    return eok > 0 ? `${jo}조 ${eok.toLocaleString()}억` : `${jo}조`
  }
  if (value >= EOK) return `${(value / EOK).toLocaleString()}억`
  return `${Math.floor(value / 1_0000).toLocaleString()}만`
}

/** [목표, 이름, 경험치, id 꼬리(없으면 목표)] */
type Step = readonly [target: number, name: string, xp: number, idSuffix?: string]

/**
 * 같은 기록을 목표만 올려 가며 여러 업적으로 나눈다. id는 `<idPrefix>-<목표>`.
 * 보스 데이터에 따라 목표가 바뀌는 업적(난이도 완전 정복)은 id 꼬리를 고정해 달성 기록이 이어지게 한다
 */
function ladder(
  category: AchievementCategory,
  group: string,
  stat: CountStat,
  idPrefix: string,
  describe: (target: number) => string,
  steps: readonly Step[]
): AchievementDefinition[] {
  return steps.map(([target, name, xp, idSuffix]) => ({
    id: `${idPrefix}-${idSuffix ?? target}`,
    category,
    group,
    name,
    description: describe(target),
    xp,
    goal: { kind: 'count', stat, target }
  }))
}

const EOK = 1_0000_0000
const JO = 1_0000_0000_0000

/** 보스 데이터의 난이도별 보스·난이도 종류 수 (난이도 완전 정복 업적의 목표) */
function bossKeyCount(difficulty: Difficulty): number {
  return ALL_BOSSES.filter((boss) => boss.difficulty === difficulty).length
}

/** 시즌 보스를 뺀 익스트림 보스 키 */
const REGULAR_EXTREME_BOSS_KEYS: ReadonlySet<string> = new Set(
  ALL_BOSSES.filter((boss) => boss.difficulty === '익스트림' && boss.resetType !== 'seasonal').map(
    (boss) => bossKey(boss.name, boss.difficulty)
  )
)

/**
 * 보스 도감 업적 경험치 — 결정 가격이 비쌀수록(잡기 어려울수록) 많이 준다.
 * 가격이 없는 시즌 보스는 20
 */
function bossDexXp(price: number): number {
  if (price <= 0) return 20
  if (price >= 50 * EOK) return 80
  if (price >= 10 * EOK) return 40
  if (price >= EOK) return 20
  return 12
}

const BOSS_DEX: readonly AchievementDefinition[] = ALL_BOSSES.map((boss) => ({
  id: `boss-${bossKey(boss.name, boss.difficulty)}`,
  category: 'boss',
  group: boss.name,
  name: `${boss.name} ${boss.difficulty}`,
  description: `${boss.name}(${boss.difficulty}) 처치하기`,
  xp: bossDexXp(boss.price),
  goal: { kind: 'boss', bossKey: bossKey(boss.name, boss.difficulty) }
}))

/** 수집 세트 아이템 하나씩의 업적 */
function itemAchievements(collectionId: string, xp: number): AchievementDefinition[] {
  const collection = findCollection(collectionId)!
  return collection.items.map((item) => ({
    id: `item-${collectionId}-${item.name}`,
    category: 'item',
    group: collection.name,
    name: item.name,
    description: `${item.name} 획득하기`,
    xp,
    goal: { kind: 'item', keyword: item.keyword }
  }))
}

/** 수집 세트를 target종 모으는 업적 */
function collectionSteps(collectionId: string, steps: readonly Step[]): AchievementDefinition[] {
  const collection = findCollection(collectionId)!
  return steps.map(([target, name, xp]) => ({
    id: `collection-${collectionId}-${target}`,
    category: 'item',
    group: collection.name,
    name,
    description:
      target >= collection.items.length
        ? `${collection.name} ${collection.items.length}종 모두 획득`
        : `${collection.name} ${target}종 획득`,
    xp,
    goal: { kind: 'collection', collectionId, target }
  }))
}

function single(
  id: string,
  category: AchievementCategory,
  group: string,
  name: string,
  keyword: string,
  xp: number
): AchievementDefinition {
  return {
    id,
    category,
    group,
    name,
    description: `${keyword} 획득하기`,
    xp,
    goal: { kind: 'item', keyword }
  }
}

const hours = (minutes: number): number => minutes * 60

/*
 * 경험치는 달성하기 어려울수록 많이 준다. 대부분 20~120이고 아주 먼 목표만 200 이상이다.
 * 모두 달성해도 Lv42까지 필요한 경험치(22,550 XP)를 넘지 않게 테스트가 지킨다 —
 * 오래 쓴 사용자가 업데이트하자마자 지난 기록으로 몇 레벨 오르는 정도에 그친다
 */
export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  // ─── 출석 ───
  ...ladder('attendance', '연속 출석', 'bestStreak', 'streak', (t) => `${t}일 연속 출석`, [
    [3, '작심삼일 극복', 20],
    [7, '일주일 개근', 20],
    [14, '2주 개근', 40],
    [30, '한 달 개근', 60],
    [50, '50일 개근', 80],
    [100, '백일 개근', 120],
    [200, '200일 개근', 160],
    [365, '365일 개근', 240]
  ]),
  ...ladder('attendance', '누적 출석', 'attendanceDays', 'attendance', (t) => `누적 출석 ${t}일`, [
    [1, '첫 출석', 20],
    [7, '일주일째 모험', 20],
    [30, '한 달째 모험', 20],
    [50, '단골 손님', 40],
    [100, '단골 모험가', 60],
    [200, '메이플 주민', 80],
    [365, '1년 동행', 120],
    [500, '500일의 동행', 160],
    [1000, '천일의 동행', 240]
  ]),

  // ─── 계정 레벨 ─── (업적 경험치가 다시 레벨을 올리므로 작게 준다)
  ...ladder(
    'level',
    '계정 레벨',
    'accountLevel',
    'account-level',
    (t) => `계정 레벨 Lv.${t} 달성`,
    [
      [2, '첫 레벨 업', 20],
      [5, '초보 모험가', 20],
      [10, '견습 모험가', 20],
      [15, '숙련 모험가', 20],
      [20, '베테랑 모험가', 20],
      [25, '정예 모험가', 20],
      [30, '영웅의 길', 20],
      [40, '전설의 시작', 40],
      [50, '반백의 모험가', 40],
      [60, '노련한 수호자', 40],
      [70, '메이플 원로', 40],
      [80, '살아있는 전설', 40],
      [90, '만렙을 향해', 40],
      [99, '계정 만렙', 40]
    ]
  ),

  // ─── 퀘스트 ───
  ...ladder(
    'quest',
    '일일 퀘스트 완주',
    'questFullDays',
    'quest-full',
    (t) => `일일 퀘스트를 모두 끝낸 날 ${t}일`,
    [
      [1, '오늘 할 일 끝', 20],
      [3, '사흘 완주', 20],
      [7, '일주일 완주', 20],
      [10, '성실한 모험가', 40],
      [30, '한 달 완주', 60],
      [50, '부지런함의 화신', 80],
      [100, '백일 완주', 120],
      [200, '퀘스트 장인', 160]
    ]
  ),
  ...ladder('quest', '퀘스트 완료', 'questCompleted', 'quest-done', (t) => `퀘스트 ${t}개 끝내기`, [
    [1, '첫 퀘스트', 20],
    [10, '퀘스트 입문', 20],
    [50, '퀘스트 단골', 40],
    [100, '퀘스트 마니아', 60],
    [300, '퀘스트 중독', 80],
    [500, '퀘스트 달인', 120],
    [1000, '퀘스트 전설', 160]
  ]),

  // ─── 보스 ───
  ...ladder(
    'boss',
    '처치 횟수',
    'settledBossClears',
    'boss-clears',
    (t) => `결산한 보스 처치 ${t.toLocaleString()}회`,
    [
      [1, '첫 보스 결산', 20],
      [10, '보스 사냥 입문', 20],
      [50, '보스 단골', 20],
      [100, '보스 헌터', 40],
      [300, '보스 전문가', 60],
      [500, '보스 학살자', 80],
      [1000, '천 번의 승리', 120],
      [3000, '보스의 악몽', 160],
      [5000, '보스 정복자', 160]
    ]
  ),
  ...ladder(
    'boss',
    '한 주 처치',
    'bestWeekBossClears',
    'boss-week',
    (t) => `한 주에 보스 ${t}회 처치 (결산 기준)`,
    [
      [14, '바쁜 한 주', 20],
      [30, '보스 러시', 40],
      [60, '쉴 틈 없는 한 주', 60],
      [90, '결정 한도 도전', 80],
      [180, '멀티 월드 원정대', 120]
    ]
  ),
  ...ladder('boss', '보스 종류', 'bossKinds', 'boss-kinds', (t) => `보스 ${t}종 처치 (이름 기준)`, [
    [5, '보스 탐방', 20],
    [10, '보스 수집가', 40],
    [15, '보스 도감 절반', 60],
    [20, '보스 박사', 80],
    [25, '보스 백과사전', 120],
    [30, '보스 도감 마스터', 160]
  ]),
  ...ladder('boss', '난이도', 'bossKeyKinds', 'boss-key-kinds', (t) => `보스·난이도 ${t}종 처치`, [
    [10, '난이도 탐험가', 40],
    [30, '난이도 수집가', 60],
    [50, '난이도 정복자', 120],
    [70, '난이도 마스터', 160]
  ]),
  ...ladder('boss', '난이도', 'easyBossKinds', 'boss-easy', (t) => `이지 보스 ${t}종 처치`, [
    [bossKeyCount('이지'), '이지 완전 정복', 60, 'all']
  ]),
  ...ladder('boss', '난이도', 'normalBossKinds', 'boss-normal', (t) => `노멀 보스 ${t}종 처치`, [
    [10, '노멀 숙련자', 40],
    [bossKeyCount('노멀'), '노멀 완전 정복', 120, 'all']
  ]),
  ...ladder('boss', '난이도', 'hardBossKinds', 'boss-hard', (t) => `하드 보스 ${t}종 처치`, [
    [1, '첫 하드 처치', 20],
    [5, '하드 입문', 40],
    [10, '하드 숙련자', 60],
    [15, '하드 전문가', 100],
    [bossKeyCount('하드'), '하드 완전 정복', 200, 'all']
  ]),
  ...ladder('boss', '난이도', 'chaosBossKinds', 'boss-chaos', (t) => `카오스 보스 ${t}종 처치`, [
    [1, '첫 카오스 처치', 20],
    [5, '카오스 숙련자', 40],
    [bossKeyCount('카오스'), '카오스 완전 정복', 120, 'all']
  ]),
  ...ladder(
    'boss',
    '난이도',
    'extremeBossKinds',
    'boss-extreme',
    (t) => `익스트림 보스 ${t}종 처치`,
    [
      [1, '첫 익스트림 처치', 80],
      [3, '익스트림 도전자', 120],
      [5, '익스트림 전문가', 160]
    ]
  ),
  // 시즌 보스(힐데)는 챌린저스 월드에서 시즌 동안만 잡을 수 있어 목표와 진행 모두에서 뺀다
  ...ladder(
    'boss',
    '난이도',
    'regularExtremeBossKinds',
    'boss-extreme',
    (t) => `익스트림 보스 ${t}종 처치 (시즌 보스 제외)`,
    [[REGULAR_EXTREME_BOSS_KEYS.size, '익스트림 완전 정복', 200, 'all']]
  ),
  ...ladder('boss', '솔로', 'soloBossKinds', 'boss-solo', (t) => `혼자서 보스·난이도 ${t}종 처치`, [
    [1, '솔로 플레이어', 20],
    [10, '솔로 사냥꾼', 40],
    [30, '고독한 늑대', 80],
    [50, '혼자서도 잘해요', 120]
  ]),
  ...ladder(
    'boss',
    '솔로',
    'soloHardBossKinds',
    'boss-solo-hard',
    (t) => `혼자서 하드 이상 보스·난이도 ${t}종 처치`,
    [
      [1, '솔로 하드 격파', 40],
      [5, '솔로 하드 숙련자', 80],
      [10, '솔로 하드 마스터', 160]
    ]
  ),
  ...BOSS_DEX,

  // ─── 아이템 ───
  ...ladder('item', '획득 개수', 'dropCount', 'drop', (t) => `드롭 아이템 ${t}개 기록`, [
    [1, '첫 드롭', 20],
    [10, '드롭 맛보기', 20],
    [30, '드롭 단골', 20],
    [50, '득템의 기쁨', 40],
    [100, '드롭 수집가', 60],
    [300, '드롭 부자', 80],
    [500, '득템 장인', 120],
    [1000, '드롭의 신', 160]
  ]),
  ...ladder('item', '아이템 종류', 'dropKinds', 'drop-kinds', (t) => `드롭 아이템 ${t}종 기록`, [
    [3, '다양한 수확', 20],
    [10, '아이템 수집가', 40],
    [20, '아이템 박물관', 60],
    [30, '아이템 백과사전', 80],
    [50, '아이템 도감 마스터', 120]
  ]),
  ...ladder(
    'item',
    '아이템 가치',
    'bestDropPrice',
    'drop-price',
    (t) => `${mesoLabel(t)} 메소 이상 아이템 획득`,
    [
      [EOK, '억대 득템', 20],
      [10 * EOK, '10억짜리 득템', 40],
      [50 * EOK, '대박 득템', 80],
      [100 * EOK, '인생템', 120],
      [500 * EOK, '전설의 득템', 160]
    ]
  ),
  ...ladder('item', '판매·사용', 'soldDropCount', 'drop-sold', (t) => `드롭 아이템 판매 ${t}회`, [
    [1, '첫 판매', 20],
    [10, '경매장 단골', 40],
    [50, '경매장 큰손', 60],
    [100, '경매장 상인', 100]
  ]),
  ...ladder('item', '판매·사용', 'usedDropCount', 'drop-used', (t) => `보관함 아이템 ${t}개 사용`, [
    [1, '아낌없이 사용', 20],
    [10, '보관함 활용가', 40]
  ]),
  ...itemAchievements('pitch', 20),
  ...collectionSteps('pitch', [
    [3, '칠흑 입문', 40],
    [5, '칠흑 절반', 80],
    [10, '칠흑 세트 완성', 160]
  ]),
  ...itemAchievements('radiance', 40),
  ...collectionSteps('radiance', [
    [3, '광휘 입문', 80],
    [6, '광휘 세트 완성', 200]
  ]),
  ...itemAchievements('dawn', 20),
  ...collectionSteps('dawn', [[4, '여명 세트 완성', 60]]),
  ...itemAchievements('hammer', 20),
  ...collectionSteps('hammer', [
    [3, '해머 수집가', 40],
    [7, '익셉셔널 해머 완전 수집', 120]
  ]),
  single('item-life-stone', 'item', '강화 재료·특수 아이템', '생명의 연마석', '생명의 연마석', 40),
  single('item-faith-stone', 'item', '강화 재료·특수 아이템', '신념의 연마석', '신념의 연마석', 60),
  single('item-soul-ether', 'item', '강화 재료·특수 아이템', '소울 에테르', '소울 에테르', 40),
  single('item-eternel', 'item', '강화 재료·특수 아이템', '에테르넬 상자', '에테르넬', 60),
  single(
    'item-genesis',
    'item',
    '강화 재료·특수 아이템',
    '제네시스 무기',
    '봉인된 제네시스 무기 상자',
    120
  ),
  single(
    'item-pitch-box',
    'item',
    '강화 재료·특수 아이템',
    '혼돈의 칠흑 장신구 상자',
    '혼돈의 칠흑 장신구 상자',
    60
  ),
  single(
    'item-restraint',
    'item',
    '강화 재료·특수 아이템',
    '리스트레인트 링',
    '리스트레인트 링',
    80
  ),
  single('item-continuous', 'item', '강화 재료·특수 아이템', '컨티뉴어스 링', '컨티뉴어스 링', 80),

  // ─── 수익 ───
  ...ladder(
    'income',
    '결정 수익 누적',
    'totalCrystalIncome',
    'crystal',
    (t) => `결산한 보스 결정 수익 누적 ${mesoLabel(t)} 메소`,
    [
      [EOK, '첫 억', 20],
      [10 * EOK, '결정 수집가', 20],
      [50 * EOK, '결정 상인', 40],
      [100 * EOK, '결정 부자', 60],
      [500 * EOK, '결정 거상', 80],
      [1000 * EOK, '결정 재벌', 120],
      [5000 * EOK, '결정 대부호', 160],
      [JO, '결정 조만장자', 160]
    ]
  ),
  ...ladder(
    'income',
    '한 주 결정 수익',
    'bestWeekCrystalIncome',
    'crystal-week',
    (t) => `결산한 한 주 보스 결정 수익 ${mesoLabel(t)} 메소`,
    [
      [EOK, '억대 주급', 20],
      [5 * EOK, '5억 주급', 40],
      [10 * EOK, '억 소리 나는 한 주', 60],
      [30 * EOK, '30억 주급', 80],
      [50 * EOK, '50억 주급', 120],
      [100 * EOK, '100억 주급', 160]
    ]
  ),
  ...ladder(
    'income',
    '드롭 수익',
    'totalDropIncome',
    'drop-income',
    (t) => `결산한 드롭 수익 누적 ${mesoLabel(t)} 메소`,
    [
      [EOK, '드롭으로 1억', 20],
      [10 * EOK, '드롭으로 10억', 40],
      [100 * EOK, '드롭으로 100억', 80],
      [1000 * EOK, '드롭으로 1,000억', 120],
      [JO, '드롭으로 1조', 160]
    ]
  ),
  ...ladder(
    'income',
    '드롭 수익',
    'bestWeekDropIncome',
    'drop-income-week',
    (t) => `결산한 한 주 드롭 수익 ${mesoLabel(t)} 메소`,
    [
      [10 * EOK, '대박 난 한 주', 40],
      [100 * EOK, '잭팟 위크', 100],
      [500 * EOK, '전설의 한 주', 160]
    ]
  ),
  ...ladder(
    'income',
    '총 수익',
    'totalSettledIncome',
    'income-total',
    (t) => `결산한 결정·드롭 수익 누적 ${mesoLabel(t)} 메소`,
    [
      [10 * EOK, '10억 모험가', 20],
      [100 * EOK, '100억 모험가', 60],
      [1000 * EOK, '1,000억 모험가', 120],
      [JO, '1조 모험가', 200],
      [5 * JO, '메소의 지배자', 200]
    ]
  ),
  ...ladder(
    'income',
    '총 수익',
    'bestWeekSettledIncome',
    'income-week',
    (t) => `결산한 한 주 결정·드롭 수익 ${mesoLabel(t)} 메소`,
    [
      [10 * EOK, '황금 같은 한 주', 40],
      [100 * EOK, '다이아몬드 위크', 100],
      [1000 * EOK, '역대급 한 주', 160]
    ]
  ),
  ...ladder(
    'income',
    '가계부',
    'ledgerIncomeTotal',
    'ledger-income',
    (t) => `가계부 수입 누적 ${mesoLabel(t)} 메소`,
    [
      [EOK, '알뜰 수입', 20],
      [10 * EOK, '든든한 수입', 40],
      [100 * EOK, '두둑한 수입', 80],
      [1000 * EOK, '수입의 제왕', 120]
    ]
  ),
  ...ladder(
    'income',
    '가계부',
    'bestLedgerIncome',
    'ledger-best',
    (t) => `가계부 수입 한 건 ${mesoLabel(t)} 메소`,
    [
      [10 * EOK, '한 방에 10억', 40],
      [100 * EOK, '한 방에 100억', 120]
    ]
  ),
  ...ladder(
    'income',
    '지출',
    'ledgerExpenseTotal',
    'ledger-expense',
    (t) => `가계부 지출 누적 ${mesoLabel(t)} 메소`,
    [
      [EOK, '첫 투자', 20],
      [10 * EOK, '강화 입문', 40],
      [100 * EOK, '큰손', 60],
      [1000 * EOK, '메소 블랙홀', 120],
      [JO, '전설의 큰손', 160]
    ]
  ),

  // ─── 사냥 ───
  ...ladder(
    'hunting',
    '사냥 시간',
    'huntingMinutes',
    'hunt-time',
    (t) => `누적 사냥 ${t / 60}시간`,
    [
      [hours(1), '사냥 입문', 20],
      [hours(10), '사냥꾼', 20],
      [hours(50), '숙련된 사냥꾼', 40],
      [hours(100), '베테랑 사냥꾼', 80],
      [hours(300), '사냥의 달인', 120],
      [hours(500), '사냥 중독', 160],
      [hours(1000), '사냥의 전설', 160]
    ]
  ),
  ...ladder(
    'hunting',
    '사냥 횟수',
    'huntingSessions',
    'hunt-sessions',
    (t) => `사냥 기록 ${t}번 저장`,
    [
      [1, '첫 사냥 기록', 20],
      [10, '꾸준한 사냥', 20],
      [50, '사냥 일지', 40],
      [100, '사냥 백서', 80],
      [300, '사냥 연대기', 120]
    ]
  ),
  ...ladder(
    'hunting',
    '한 번에 사냥',
    'longestHuntMinutes',
    'hunt-long',
    (t) => `한 번에 ${t / 60}시간 사냥`,
    [
      [hours(1), '한 시간 사냥', 20],
      [hours(2), '재획 한 판', 20],
      [hours(4), '재획 두 판', 40],
      [hours(6), '마라톤 사냥', 80],
      [hours(10), '철인 사냥꾼', 120]
    ]
  ),
  ...ladder(
    'hunting',
    '사냥 메소',
    'huntingMeso',
    'hunt-meso',
    (t) => `사냥으로 누적 ${mesoLabel(t)} 메소`,
    [
      [EOK, '사냥으로 1억', 20],
      [10 * EOK, '사냥으로 10억', 40],
      [50 * EOK, '사냥으로 50억', 80],
      [100 * EOK, '사냥으로 100억', 120],
      [500 * EOK, '사냥으로 500억', 160]
    ]
  ),
  ...ladder(
    'hunting',
    '사냥 메소',
    'bestHuntMeso',
    'hunt-meso-best',
    (t) => `한 번 사냥으로 ${mesoLabel(t)} 메소`,
    [
      [EOK, '억대 사냥', 40],
      [5 * EOK, '대박 사냥', 80],
      [10 * EOK, '전설의 사냥', 120]
    ]
  ),
  ...ladder(
    'hunting',
    '솔 에르다 조각',
    'solErdaFragments',
    'sol-erda',
    (t) => `솔 에르다 조각 누적 ${t.toLocaleString()}개`,
    [
      [10, '조각 줍기', 20],
      [100, '조각 수집가', 40],
      [500, '에르다의 축복', 80],
      [1000, '조각 부자', 120],
      [3000, '에르다의 주인', 160]
    ]
  ),

  // ─── 캐릭터·기록 ───
  ...ladder('record', '캐릭터 수', 'characterCount', 'characters', (t) => `캐릭터 ${t}명 등록`, [
    [1, '모험의 시작', 20],
    [3, '부캐 육성', 20],
    [6, '든든한 군단', 40],
    [12, '12캐릭 군단', 60],
    [20, '대규모 군단', 100]
  ]),
  ...ladder(
    'record',
    '캐릭터 레벨',
    'maxCharacterLevel',
    'level',
    (t) => `Lv.${t} 이상 캐릭터 보유`,
    [
      [260, 'Lv.260 모험가', 20],
      [265, 'Lv.265 모험가', 20],
      [270, 'Lv.270 모험가', 40],
      [275, 'Lv.275 모험가', 60],
      [280, 'Lv.280 모험가', 80],
      [285, 'Lv.285 모험가', 120],
      [290, 'Lv.290 모험가', 160],
      [295, 'Lv.295 모험가', 160],
      [300, 'Lv.300 모험가', 200]
    ]
  ),
  ...ladder(
    'record',
    '캐릭터 레벨',
    'level260Characters',
    'level260-count',
    (t) => `Lv.260 이상 캐릭터 ${t}명`,
    [
      [3, '260 삼총사', 40],
      [6, '260 군단', 80],
      [12, '260 대군단', 120]
    ]
  ),
  ...ladder('record', '캐릭터 수', 'worldCount', 'worlds', (t) => `${t}개 월드에 캐릭터 보유`, [
    [2, '두 월드의 모험가', 40],
    [3, '월드 여행자', 80]
  ]),
  ...ladder('record', '결산', 'settledWeeks', 'settle', (t) => `주간 결산 ${t}주 받기`, [
    [1, '첫 결산', 20],
    [4, '한 달 결산', 20],
    [12, '석 달 결산', 60],
    [26, '반년 결산', 100],
    [52, '1년 결산', 160],
    [104, '2년 결산', 160]
  ]),
  ...ladder('record', '가계부 기록', 'ledgerEntryCount', 'ledger', (t) => `가계부 기록 ${t}개`, [
    [1, '가계부 시작', 20],
    [10, '가계부 습관', 20],
    [50, '가계부 단골', 40],
    [100, '꼼꼼한 가계부', 60],
    [500, '가계부 장인', 100],
    [1000, '가계부의 신', 120]
  ]),

  // ─── 이색·재미 ─── (유쾌한 에피소드 + 달성 전 이름·조건이 가려지는 히든 업적)
  {
    id: 'fun-night-boss-1',
    category: 'fun',
    group: '시간대·타이밍',
    name: '새벽 감성 보스전',
    description: '새벽 2시~6시(KST) 사이 보스 1회 처치',
    hint: '모두가 잠든 새벽(02~06시)에 보스를 잡아 보세요',
    secret: true,
    xp: 15,
    goal: { kind: 'count', stat: 'nightOwlBossClears', target: 1 }
  },
  {
    id: 'fun-night-boss-10',
    category: 'fun',
    group: '시간대·타이밍',
    name: '올빼미 보스 헌터',
    description: '새벽 2시~6시(KST) 사이 보스 10회 처치',
    xp: 25,
    goal: { kind: 'count', stat: 'nightOwlBossClears', target: 10 }
  },
  {
    id: 'fun-thu-openrun-1',
    category: 'fun',
    group: '시간대·타이밍',
    name: '목요일 0시 오픈런',
    description: '목요일 00시~02시(KST) 사이 보스 1회 처치',
    hint: '주간 초기화 직후 보스를 잡아 보세요',
    secret: true,
    xp: 20,
    goal: { kind: 'count', stat: 'thursdayOpenRunClears', target: 1 }
  },
  {
    id: 'fun-wed-lastmin-1',
    category: 'fun',
    group: '시간대·타이밍',
    name: '초기화 막차 탑승',
    description: '수요일 22시~24시(KST) 사이 보스 1회 처치',
    hint: '목요일 초기화 직전 수요일 밤에 숙제를 마감해 보세요',
    secret: true,
    xp: 20,
    goal: { kind: 'count', stat: 'wednesdayLastMinuteClears', target: 1 }
  },
  {
    id: 'fun-night-hunt-1',
    category: 'fun',
    group: '시간대·타이밍',
    name: '새벽 재획 감성',
    description: '새벽 2시~6시(KST) 사이 사냥 1회 기록',
    xp: 15,
    goal: { kind: 'count', stat: 'nightHuntSessions', target: 1 }
  },

  {
    id: 'fun-duo-boss-1',
    category: 'fun',
    group: '보스 에피소드',
    name: '환상의 2인조',
    description: '2인 파티로 보스 1회 처치',
    xp: 15,
    goal: { kind: 'count', stat: 'duoBossClears', target: 1 }
  },
  ...ladder(
    'fun',
    '보스 에피소드',
    'fullPartyBossClears',
    'fun-full-party',
    (t) => `6인 풀파티로 보스 ${t}회 처치`,
    [
      [1, '함께라면 두렵지 않아', 15],
      [20, '풀파티 단골', 25]
    ]
  ),
  ...ladder(
    'fun',
    '보스 에피소드',
    'bestDayBossClears',
    'fun-day-boss',
    (t) => `하루(KST)에 보스 ${t}회 처치`,
    [
      [5, '보스 도장 깨기', 15],
      [15, '오늘 보스 다 잡는다', 25]
    ]
  ),
  {
    id: 'fun-day-boss-30',
    category: 'fun',
    group: '보스 에피소드',
    name: '손목 괜찮으세요?',
    description: '하루(KST)에 보스 30회 처치',
    hint: '하루에 보스를 엄청나게 몰아 잡아 보세요',
    secret: true,
    xp: 35,
    goal: { kind: 'count', stat: 'bestDayBossClears', target: 30 }
  },
  ...ladder(
    'fun',
    '보스 에피소드',
    'maxSameBossClears',
    'fun-same-boss',
    (t) => `같은 보스·난이도 누적 ${t}회 처치`,
    [
      [10, '단골 맛집', 15],
      [50, '이 보스는 눈 감고도', 25],
      [100, '보스 출근 도장', 40]
    ]
  ),

  {
    id: 'fun-solo-loot-1',
    category: 'fun',
    group: '득템·운빨',
    name: '주사위 신의 선택',
    description: '파티 드롭 분배 제외(독식) 1회 기록',
    hint: '파티 드롭을 분배 제외(독식)로 기록해 보세요',
    secret: true,
    xp: 20,
    goal: { kind: 'count', stat: 'soloLootDropCount', target: 1 }
  },
  {
    id: 'fun-party-split-1',
    category: 'fun',
    group: '득템·운빨',
    name: '깔끔한 1/N 정산',
    description: '파티 드롭 분배 정산 1회 완료',
    xp: 15,
    goal: { kind: 'count', stat: 'settledPartyDropCount', target: 1 }
  },
  ...ladder(
    'fun',
    '득템·운빨',
    'bestWeekDropCount',
    'fun-week-drop',
    (t) => `한 주에 드롭 아이템 ${t}개 획득`,
    [
      [3, '비틱의 기운', 15],
      [5, '이번 주 운 다 썼다', 25],
      [10, '드롭 폭포', 35]
    ]
  ),
  {
    id: 'fun-week-rare-2',
    category: 'fun',
    group: '득템·운빨',
    name: '오늘 로또 사세요',
    description: '한 주에 칠흑·광휘 아이템 2개 이상 획득',
    hint: '한 주에 칠흑·광휘 아이템이 두 번 이상 뜬다면...',
    secret: true,
    xp: 40,
    goal: { kind: 'count', stat: 'bestWeekRareDropCount', target: 2 }
  },
  ...ladder(
    'fun',
    '득템·운빨',
    'dropStorageCount',
    'fun-storage',
    (t) => `드롭 보관함에 ${t}개 이상 보관`,
    [
      [5, '일단 묵혀두기', 15],
      [15, '보관함 만물상', 25]
    ]
  ),

  ...ladder(
    'fun',
    '강화·소비',
    'starforceExpenseTotal',
    'fun-sf',
    (t) => `스타포스 강화 지출 누적 ${mesoLabel(t)} 메소`,
    [
      [10 * EOK, '별에 진심', 15, '10'],
      [100 * EOK, '스타포스 단골', 25, '100'],
      [500 * EOK, '파괴 방지권이 부족해', 35, '500']
    ]
  ),
  {
    id: 'fun-sf-1000',
    category: 'fun',
    group: '강화·소비',
    name: '별의 노예',
    description: '스타포스 강화 지출 누적 1,000억 메소',
    hint: '스타포스에 엄청난 메소를 쏟아부어 보세요',
    secret: true,
    xp: 45,
    goal: { kind: 'count', stat: 'starforceExpenseTotal', target: 1000 * EOK }
  },
  ...ladder(
    'fun',
    '강화·소비',
    'cubeExpenseTotal',
    'fun-cube',
    (t) => `잠재능력 재설정 지출 누적 ${mesoLabel(t)} 메소`,
    [
      [10 * EOK, '큐브 한 번만 더', 15, '10'],
      [100 * EOK, '이탈 옵션을 찾아서', 25, '100'],
      [500 * EOK, '큐브 중독자', 40, '500']
    ]
  ),
  ...ladder(
    'fun',
    '강화·소비',
    'bestLedgerExpense',
    'fun-spend-single',
    (t) => `가계부 지출 한 건 ${mesoLabel(t)} 메소 이상`,
    [
      [50 * EOK, '질렀다!', 20, '50'],
      [200 * EOK, '지갑이 울고 있어요', 30, '200']
    ]
  ),
  {
    id: 'fun-spend-over-income',
    category: 'fun',
    group: '강화·소비',
    name: '버는 족족 강화로',
    description: '가계부 지출 10억 이상 및 수입의 2배 초과',
    hint: '가계부 지출이 수입의 두 배를 훌쩍 넘겼을 때...',
    secret: true,
    xp: 25,
    goal: { kind: 'count', stat: 'overspendFlag', target: 1 }
  },

  {
    id: 'fun-short-hunt-1',
    category: 'fun',
    group: '사냥 에피소드',
    name: '30분만 하고 끌게요',
    description: '30분 이하 사냥 1회 기록',
    hint: '아주 짧게 사냥하고 기록을 남겨 보세요',
    secret: true,
    xp: 15,
    goal: { kind: 'count', stat: 'shortHuntCount', target: 1 }
  },
  {
    id: 'fun-zero-frag-1',
    category: 'fun',
    group: '사냥 에피소드',
    name: '조각은 어디로 갔나요?',
    description: '30분 이상 사냥에서 솔 에르다 조각 0개 기록',
    hint: '30분 넘게 사냥했는데 조각이 하나도 안 떴다면...',
    secret: true,
    xp: 20,
    goal: { kind: 'count', stat: 'zeroFragmentHuntCount', target: 1 }
  },
  ...ladder(
    'fun',
    '사냥 에피소드',
    'bestHuntFragments',
    'fun-frag-best',
    (t) => `한 번 사냥으로 솔 에르다 조각 ${t}개 획득`,
    [
      [30, '조각이 쏟아진다', 20],
      [60, '조각 잭팟', 30],
      [100, '인간 자석펫', 40]
    ]
  ),

  ...ladder(
    'fun',
    '모험가 스타일',
    'uniqueClassCount',
    'fun-classes',
    (t) => `서로 다른 직업 ${t}종 캐릭터 보유`,
    [
      [5, '직업 체험단', 20],
      [10, '다직업 장인', 30]
    ]
  ),
  ...ladder(
    'fun',
    '모험가 스타일',
    'maxCombatPower',
    'fun-cp',
    (t) => `최고 전투력 ${mesoLabel(t)} 달성`,
    [
      [EOK, '전투력 1억 돌파', 20, '1eok'],
      [3 * EOK, '3억 딜러', 30, '3eok'],
      [5 * EOK, '5억 괴수', 40, '5eok'],
      [10 * EOK, '10억 신화', 50, '10eok']
    ]
  ),
  {
    id: 'fun-ledger-cats-5',
    category: 'fun',
    group: '모험가 스타일',
    name: '꼼꼼한 재무 관리자',
    description: '가계부 분류 5종 이상 사용',
    xp: 15,
    goal: { kind: 'count', stat: 'ledgerCategoryKinds', target: 5 }
  },
  {
    id: 'fun-equip-title-1',
    category: 'fun',
    group: '모험가 스타일',
    name: '나만의 칭호',
    description: '칭호 1회 장착하기',
    xp: 10,
    goal: { kind: 'count', stat: 'equippedTitleFlag', target: 1 }
  },
  {
    id: 'fun-equip-skin-1',
    category: 'fun',
    group: '모험가 스타일',
    name: '프로필 꾸미기',
    description: '프로필 배경 직접 선택하기',
    xp: 10,
    goal: { kind: 'count', stat: 'customSkinFlag', target: 1 }
  }
]

const ACHIEVEMENT_BY_ID: ReadonlyMap<string, AchievementDefinition> = new Map(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement])
)

export function findAchievement(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENT_BY_ID.get(id)
}

/** 업적 진행도. 보스·아이템 업적은 달성했으면 1 / 1, 수집 세트는 모은 종류 수 */
export function achievementProgress(
  achievement: AchievementDefinition,
  stats: AchievementStats
): { current: number; target: number } {
  const { goal } = achievement
  switch (goal.kind) {
    case 'boss':
      return { current: stats.defeatedBossKeys.includes(goal.bossKey) ? 1 : 0, target: 1 }
    case 'item':
      return { current: hasItem(stats.acquiredItemNames, goal.keyword) ? 1 : 0, target: 1 }
    case 'collection': {
      const collection = findCollection(goal.collectionId)
      const owned = collection ? collectionOwnedCount(collection, stats.acquiredItemNames) : 0
      return { current: Math.min(owned, goal.target), target: goal.target }
    }
    case 'count':
      return { current: Math.min(stats[goal.stat], goal.target), target: goal.target }
  }
}

/** 캐릭터 레벨 업적(260~300)의 목표 간격 (진행 막대는 이 구간 안에서 센다) */
const LEVEL_STEP = 5

/**
 * 진행 막대 비율 (0~1). 레벨 업적은 바로 앞 단계(목표 − 5)부터 센다 —
 * 0부터 세면 Lv.285 캐릭터의 Lv.290 업적이 98%로 보여 곧 달성할 것처럼 보인다
 */
export function achievementRatio(
  achievement: AchievementDefinition,
  stats: AchievementStats
): number {
  const { current, target } = achievementProgress(achievement, stats)
  const { goal } = achievement
  if (goal.kind === 'count' && goal.stat === 'maxCharacterLevel') {
    return Math.min(1, Math.max(0, current - (target - LEVEL_STEP)) / LEVEL_STEP)
  }
  return target > 0 ? Math.min(1, current / target) : 0
}

export function isAchievementMet(
  achievement: AchievementDefinition,
  stats: AchievementStats
): boolean {
  const { current, target } = achievementProgress(achievement, stats)
  return current >= target
}

// ─── 기록에서 통계 모으기 ─────────────────────────────────

type DropSource = {
  dropItemId: string
  dropItemName?: string
  quantity: number
  storage?: DropStorageKind
  salePrice?: number
  splitExcluded?: boolean
  distributions?: readonly Pick<DropPartyDistribution, 'settled' | 'direction'>[]
  recordedAt?: string
  weekKey?: string
}

export interface AchievementSources {
  attendanceDays: number
  bestStreak: number
  questFullDays: number
  questCompleted: number
  accountLevel: number
  /** 현재 장착 중인 칭호 id */
  selectedTitleId?: string
  /** 직접 선택한 프로필 배경 id */
  selectedPillSkinId?: string
  /** 드롭 보관함에 보관 중인 아이템 개수 */
  dropStorageCount?: number
  characters: readonly {
    id?: string
    level: number | null
    worldName: string | null
    className?: string | null
    peakCombatPower?: CharacterPeakCombatPower | null
    bosses: readonly (Pick<CharacterBossEntry, 'bossKey' | 'clearState' | 'partySize'> & {
      clearedAt?: string | null
    })[]
  }[]
  incomeHistory: readonly (Pick<
    WeeklyIncomeRecord,
    'crystalIncome' | 'dropIncome' | 'bossIncomes' | 'dropItems'
  > & { weekKey?: string })[]
  /** 결산 전(이번 주) 드롭 기록 */
  dropRecords: readonly (DropSource & { snapshotPrice?: number })[]
  /** 드롭 아이템 목록 (기록에 이름이 없으면 id로 찾는다) */
  dropItems: readonly { id: string; name: string }[]
  ledgerEntries: readonly (Pick<LedgerEntry, 'type' | 'amount'> & {
    category?: string
  })[]
  potionSessionEntries: readonly (Pick<
    PotionSessionEntry,
    'durationMinutes' | 'mesoEarned' | 'solErdaFragmentCount'
  > & { date?: string })[]
}

const HARD_OR_ABOVE: ReadonlySet<string> = new Set(['하드', '카오스', '익스트림'])

const CUBE_EXPENSE_CATEGORIES: ReadonlySet<string> = new Set([
  '잠재능력 재설정',
  '잠재능력 세공',
  '큐브 구매'
])

const RARE_DROP_KEYWORDS: readonly string[] = ITEM_COLLECTIONS.filter(
  (collection) => collection.id === 'pitch' || collection.id === 'radiance'
).flatMap((collection) => collection.items.map((item) => item.keyword))

function isRareDropName(name: string | undefined): boolean {
  return !!name && RARE_DROP_KEYWORDS.some((keyword) => name.includes(keyword))
}

interface ParsedKstTime {
  dateKey: string
  dayOfWeek: number
  hour: number
  hasTime: boolean
}

/** ISO 시각(또는 YYYY-MM-DD)을 KST 기준으로 파싱한다. 날짜만 있는 문자열은 hasTime=false, 수동 월간 잠금은 무시 */
function parseKstTime(value: string | null | undefined): ParsedKstTime | null {
  if (!value || isManualMonthlyLock(value)) return null
  const clean = stripLockSuffix(value).trim()
  if (!clean) return null
  const date = new Date(clean)
  if (Number.isNaN(date.getTime())) return null
  const kst = new Date(date.getTime() + KST_OFFSET_MS)
  return {
    dateKey: toKstDateStr(date),
    dayOfWeek: kst.getUTCDay(),
    hour: kst.getUTCHours(),
    hasTime: clean.includes('T')
  }
}

function maxOf(values: Iterable<number>): number {
  let max = 0
  for (const value of values) {
    if (value > max) max = value
  }
  return max
}

const DIFFICULTY_STAT: Record<Difficulty, CountStat> = {
  이지: 'easyBossKinds',
  노멀: 'normalBossKinds',
  하드: 'hardBossKinds',
  카오스: 'chaosBossKinds',
  익스트림: 'extremeBossKinds'
}

function positive(value: number | undefined | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

function splitBossKey(key: string): { name: string; difficulty: string } {
  const [name, difficulty = ''] = key.split('__')
  return { name, difficulty }
}

export function collectAchievementStats(sources: AchievementSources): AchievementStats {
  const itemNames = new Map(sources.dropItems.map((item) => [item.id, item.name]))

  // 보스: 결산한 처치 기록 + 지금 클리어(잠금 포함) 상태
  const defeated = new Set<string>()
  const solo = new Set<string>()
  const sameBossCounts = new Map<string, number>()
  const dayBossCounts = new Map<string, number>()
  const settledClearKeys = new Set<string>()
  let nightOwlBossClears = 0
  let thursdayOpenRunClears = 0
  let wednesdayLastMinuteClears = 0
  let duoBossClears = 0
  let fullPartyBossClears = 0

  const addDefeat = (key: string, partySize: number | undefined): void => {
    defeated.add(key)
    if (partySize === 1) solo.add(key)
  }

  const recordBossEpisode = (
    key: string,
    partySize: number | undefined,
    clearedAt: string | null | undefined,
    allowTimeOfDay = true
  ): void => {
    sameBossCounts.set(key, (sameBossCounts.get(key) ?? 0) + 1)
    if (partySize === 2) duoBossClears += 1
    if (partySize === 6) fullPartyBossClears += 1
    const parsed = parseKstTime(clearedAt)
    if (!parsed) return
    dayBossCounts.set(parsed.dateKey, (dayBossCounts.get(parsed.dateKey) ?? 0) + 1)
    if (!allowTimeOfDay || !parsed.hasTime) return
    if (parsed.hour >= 2 && parsed.hour < 6) nightOwlBossClears += 1
    if (parsed.dayOfWeek === 4 && parsed.hour < 2) thursdayOpenRunClears += 1
    if (parsed.dayOfWeek === 3 && parsed.hour >= 22) wednesdayLastMinuteClears += 1
  }

  let settledBossClears = 0
  let bestWeekBossClears = 0
  let totalCrystalIncome = 0
  let bestWeekCrystalIncome = 0
  let totalDropIncome = 0
  let bestWeekDropIncome = 0
  let bestWeekSettledIncome = 0
  for (const record of sources.incomeHistory) {
    const crystal = positive(record.crystalIncome)
    const drop = positive(record.dropIncome)
    totalCrystalIncome += crystal
    totalDropIncome += drop
    bestWeekCrystalIncome = Math.max(bestWeekCrystalIncome, crystal)
    bestWeekDropIncome = Math.max(bestWeekDropIncome, drop)
    bestWeekSettledIncome = Math.max(bestWeekSettledIncome, crystal + drop)
    const bossIncomes = record.bossIncomes ?? []
    settledBossClears += bossIncomes.length
    bestWeekBossClears = Math.max(bestWeekBossClears, bossIncomes.length)
    for (const boss of bossIncomes) {
      const normalizedKey = migrateSeasonBossKey(boss.bossKey)
      addDefeat(normalizedKey, boss.partySize)
      // 결산된 일간 보스는 실제 시각 대신 `${date}T00:00:00+09:00` 합성 시각을 쓰므로 시간대 업적에서 제외한다
      recordBossEpisode(normalizedKey, boss.partySize, boss.clearedAt, boss.resetType !== 'daily')
      if (boss.clearedAt) {
        settledClearKeys.add(
          `${boss.characterId ?? ''}|${normalizedKey}|${stripLockSuffix(boss.clearedAt)}`
        )
      }
    }
  }

  for (const character of sources.characters) {
    for (const entry of character.bosses) {
      if (entry.clearState === 'cleared' || entry.clearState === 'locked') {
        const normalizedKey = migrateSeasonBossKey(entry.bossKey)
        addDefeat(normalizedKey, entry.partySize)
        const dedupKey = entry.clearedAt
          ? `${character.id ?? ''}|${normalizedKey}|${stripLockSuffix(entry.clearedAt)}`
          : ''
        if (!dedupKey || !settledClearKeys.has(dedupKey)) {
          recordBossEpisode(normalizedKey, entry.partySize, entry.clearedAt)
        }
      }
    }
  }

  // 드롭: 결산한 주의 묶음 + 이번 주 기록
  const acquiredNames = new Set<string>()
  const dropKinds = new Set<string>()
  const weekDropCounts = new Map<string, number>()
  const weekRareDropCounts = new Map<string, number>()
  let dropCount = 0
  let bestDropPrice = 0
  let soldDropCount = 0
  let usedDropCount = 0
  let soloLootDropCount = 0
  let settledPartyDropCount = 0

  const addDrop = (drop: DropSource, unitPrice: number, weekBucket: string): void => {
    const quantity = positive(drop.quantity)
    bestDropPrice = Math.max(bestDropPrice, unitPrice)
    // 분배받은 기록은 다른 파티원이 판 것이라 내 판매로 세지 않는다
    const isReceived = drop.distributions?.some((member) => member.direction === 'receive')
    if (positive(drop.salePrice) > 0 && !isReceived) soldDropCount += 1
    if (
      quantity > 0 &&
      drop.distributions &&
      drop.distributions.length > 0 &&
      drop.distributions.every((member) => member.settled)
    ) {
      settledPartyDropCount += 1
    }
    // 보관함에서 판 기록(pastSale)은 지난 주에 얻은 아이템이라 획득으로 세지 않는다
    if (drop.storage === 'pastSale' || quantity === 0) return
    dropCount += quantity
    if (drop.storage === 'used') usedDropCount += quantity
    if (drop.splitExcluded) soloLootDropCount += 1
    dropKinds.add(drop.dropItemId)
    const name = drop.dropItemName ?? itemNames.get(drop.dropItemId)
    if (name) acquiredNames.add(name)
    weekDropCounts.set(weekBucket, (weekDropCounts.get(weekBucket) ?? 0) + quantity)
    if (isRareDropName(name)) {
      weekRareDropCounts.set(weekBucket, (weekRareDropCounts.get(weekBucket) ?? 0) + quantity)
    }
  }
  sources.incomeHistory.forEach((record, index) => {
    const weekBucket = record.weekKey || `settled-${index}`
    for (const drop of record.dropItems ?? []) {
      const quantity = positive(drop.quantity)
      // 묶음 금액은 파티원 수로 나눈 몫이라 1개 가격으로 되돌린다
      const unitPrice =
        positive(drop.salePrice) ||
        (quantity > 0
          ? (positive(drop.totalPrice) * Math.max(1, drop.partySize ?? 1)) / quantity
          : 0)
      addDrop(drop, unitPrice, weekBucket)
    }
  })
  for (const drop of sources.dropRecords) {
    const weekBucket =
      drop.weekKey || (drop.recordedAt ? getWeekKeyFromIso(drop.recordedAt) : '') || '__current__'
    addDrop(drop, positive(drop.salePrice) || positive(drop.snapshotPrice), weekBucket)
  }

  let ledgerIncomeTotal = 0
  let ledgerExpenseTotal = 0
  let bestLedgerIncome = 0
  let bestLedgerExpense = 0
  let starforceExpenseTotal = 0
  let cubeExpenseTotal = 0
  const ledgerCategories = new Set<string>()
  for (const entry of sources.ledgerEntries) {
    const amount = positive(entry.amount)
    const category = entry.category?.trim()
    if (category) ledgerCategories.add(category)
    if (entry.type === 'income') {
      ledgerIncomeTotal += amount
      bestLedgerIncome = Math.max(bestLedgerIncome, amount)
    } else {
      ledgerExpenseTotal += amount
      bestLedgerExpense = Math.max(bestLedgerExpense, amount)
      if (category === '스타포스 강화') starforceExpenseTotal += amount
      else if (category && CUBE_EXPENSE_CATEGORIES.has(category)) cubeExpenseTotal += amount
    }
  }

  let huntingMinutes = 0
  let longestHuntMinutes = 0
  let huntingMeso = 0
  let bestHuntMeso = 0
  let solErdaFragments = 0
  let nightHuntSessions = 0
  let shortHuntCount = 0
  let zeroFragmentHuntCount = 0
  let bestHuntFragments = 0
  for (const entry of sources.potionSessionEntries) {
    const minutes = positive(entry.durationMinutes)
    const meso = positive(entry.mesoEarned)
    const fragments = positive(entry.solErdaFragmentCount)
    huntingMinutes += minutes
    longestHuntMinutes = Math.max(longestHuntMinutes, minutes)
    huntingMeso += meso
    bestHuntMeso = Math.max(bestHuntMeso, meso)
    solErdaFragments += fragments
    bestHuntFragments = Math.max(bestHuntFragments, fragments)
    if (minutes > 0 && minutes <= 30) shortHuntCount += 1
    if (minutes >= 30 && fragments === 0) zeroFragmentHuntCount += 1
    const parsed = parseKstTime(entry.date)
    if (parsed?.hasTime && parsed.hour >= 2 && parsed.hour < 6) nightHuntSessions += 1
  }

  const difficultyKinds: Record<string, number> = {}
  for (const key of defeated) {
    const { difficulty } = splitBossKey(key)
    difficultyKinds[difficulty] = (difficultyKinds[difficulty] ?? 0) + 1
  }
  const levels = sources.characters.map((character) => positive(character.level))
  const worlds = new Set(
    sources.characters.map((character) => character.worldName).filter((world) => !!world)
  )
  const classes = new Set(
    sources.characters
      .map((character) => character.className?.trim())
      .filter((className): className is string => !!className)
  )
  const maxCombatPower = maxOf(
    sources.characters.map((character) => positive(character.peakCombatPower?.value))
  )

  return {
    attendanceDays: sources.attendanceDays,
    bestStreak: sources.bestStreak,
    questFullDays: sources.questFullDays,
    questCompleted: sources.questCompleted,
    accountLevel: sources.accountLevel,
    settledBossClears,
    bestWeekBossClears,
    bossKinds: new Set([...defeated].map((key) => splitBossKey(key).name)).size,
    bossKeyKinds: defeated.size,
    ...(Object.fromEntries(
      (Object.entries(DIFFICULTY_STAT) as [Difficulty, CountStat][]).map(([difficulty, stat]) => [
        stat,
        difficultyKinds[difficulty] ?? 0
      ])
    ) as Pick<
      AchievementStats,
      'easyBossKinds' | 'normalBossKinds' | 'hardBossKinds' | 'chaosBossKinds' | 'extremeBossKinds'
    >),
    regularExtremeBossKinds: [...defeated].filter((key) => REGULAR_EXTREME_BOSS_KEYS.has(key))
      .length,
    soloBossKinds: solo.size,
    soloHardBossKinds: [...solo].filter((key) => HARD_OR_ABOVE.has(splitBossKey(key).difficulty))
      .length,
    settledWeeks: sources.incomeHistory.length,
    totalCrystalIncome,
    bestWeekCrystalIncome,
    totalDropIncome,
    bestWeekDropIncome,
    totalSettledIncome: totalCrystalIncome + totalDropIncome,
    bestWeekSettledIncome,
    ledgerIncomeTotal,
    ledgerExpenseTotal,
    bestLedgerIncome,
    dropCount,
    dropKinds: dropKinds.size,
    bestDropPrice,
    soldDropCount,
    usedDropCount,
    huntingMinutes,
    huntingSessions: sources.potionSessionEntries.length,
    longestHuntMinutes,
    huntingMeso,
    bestHuntMeso,
    solErdaFragments,
    characterCount: sources.characters.length,
    maxCharacterLevel: maxOf(levels),
    level260Characters: levels.filter((level) => level >= 260).length,
    worldCount: worlds.size,
    ledgerEntryCount: sources.ledgerEntries.length,
    nightOwlBossClears,
    thursdayOpenRunClears,
    wednesdayLastMinuteClears,
    nightHuntSessions,
    duoBossClears,
    fullPartyBossClears,
    bestDayBossClears: maxOf(dayBossCounts.values()),
    maxSameBossClears: maxOf(sameBossCounts.values()),
    soloLootDropCount,
    settledPartyDropCount,
    bestWeekDropCount: maxOf(weekDropCounts.values()),
    bestWeekRareDropCount: maxOf(weekRareDropCounts.values()),
    dropStorageCount: positive(sources.dropStorageCount),
    starforceExpenseTotal,
    cubeExpenseTotal,
    bestLedgerExpense,
    overspendFlag:
      ledgerExpenseTotal >= 10 * EOK &&
      ledgerIncomeTotal > 0 &&
      ledgerExpenseTotal > ledgerIncomeTotal * 2
        ? 1
        : 0,
    shortHuntCount,
    zeroFragmentHuntCount,
    bestHuntFragments,
    uniqueClassCount: classes.size,
    maxCombatPower,
    ledgerCategoryKinds: ledgerCategories.size,
    equippedTitleFlag: sources.selectedTitleId ? 1 : 0,
    customSkinFlag: sources.selectedPillSkinId ? 1 : 0,
    defeatedBossKeys: [...defeated],
    acquiredItemNames: [...acquiredNames]
  }
}

/** 조건을 채웠지만 아직 달성으로 기록하지 않은 업적 id */
export function newlyMetAchievementIds(
  stats: AchievementStats,
  unlocked: Readonly<Record<string, string>>
): string[] {
  return ACHIEVEMENTS.filter(
    (achievement) => !unlocked[achievement.id] && isAchievementMet(achievement, stats)
  ).map((achievement) => achievement.id)
}

// ─── 달성 기록 ─────────────────────────────────────────

export interface AchievementUnlockResult {
  /** 업적 id → 달성 시각 (ISO) */
  unlocks: Record<string, string>
  /** 이번에 새로 달성한 업적 */
  unlocked: AchievementDefinition[]
  gainedXp: number
}

/** 업적을 달성으로 기록한다. 없는 업적이나 이미 달성한 업적은 건너뛴다 */
export function applyAchievementUnlocks(
  unlocks: Readonly<Record<string, string>>,
  ids: readonly string[],
  nowIso: string
): AchievementUnlockResult {
  const next = { ...unlocks }
  const unlocked: AchievementDefinition[] = []
  for (const id of ids) {
    const achievement = findAchievement(id)
    if (!achievement || next[id]) continue
    next[id] = nowIso
    unlocked.push(achievement)
  }
  return {
    unlocks: next,
    unlocked,
    gainedXp: unlocked.reduce((sum, achievement) => sum + achievement.xp, 0)
  }
}

/** 칭호로 고를 수 있는지 ('' 는 칭호를 붙이지 않음) */
export function canSelectTitle(unlocks: Readonly<Record<string, string>>, id: string): boolean {
  return id === '' || (!!findAchievement(id) && !!unlocks[id])
}

/** 예전 단일 시즌 보스 업적 id('boss-시즌 보스__*')를 현재 시즌 보스('boss-메이린__*')로 변환한다 */
export function migrateAchievementId(id: string): string {
  if (!id.startsWith('boss-')) return id
  const migratedKey = migrateSeasonBossKey(id.slice('boss-'.length))
  return `boss-${migratedKey}`
}

/** 파일에서 읽은 달성 기록을 알려진 업적과 올바른 시각만 남겨 맞춘다 */
export function parseAchievementUnlocks(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const unlocks: Record<string, string> = {}
  for (const [rawId, at] of Object.entries(value as Record<string, unknown>)) {
    const id = migrateAchievementId(rawId)
    if (!findAchievement(id) || typeof at !== 'string' || Number.isNaN(Date.parse(at))) continue
    // 예전 id와 새 id가 함께 있으면 더 이른 달성 시각을 유지한다
    const existing = unlocks[id]
    if (!existing || Date.parse(at) < Date.parse(existing)) {
      unlocks[id] = at
    }
  }
  return unlocks
}
