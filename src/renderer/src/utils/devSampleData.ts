// 개발 모드 전용: 수익 추이·사냥 기록 등을 실험할 수 있게 임의의 과거 기록을 만든다.
// 모든 샘플 기록의 id는 SAMPLE_ID_PREFIX로 시작해서 기존 데이터와 섞이지 않고 한 번에 지울 수 있다.
import type {
  Character,
  CharacterBossEntry,
  DropItem,
  ExpenseCategory,
  LedgerEntry,
  PotionSessionEntry,
  WeeklyIncomeCharacterIncome,
  WeeklyIncomeDropItem,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  DAY_MS,
  WEEK_MS,
  getKstWeeklyStart,
  toKstDateStr,
  toKstMonthKey,
  toWeekKey
} from '@shared/kstTime'
import { BOSS_MAP } from '@shared/bossRegistry'

export const SAMPLE_ID_PREFIX = 'sample-'

export function isSampleId(id: string | undefined): boolean {
  return Boolean(id?.startsWith(SAMPLE_ID_PREFIX))
}

const EOK = 100_000_000
const COMMON_DROP_MAX_PRICE = 50 * EOK
const RARE_DROP_CHANCE = 0.03
/** 가계부 주 성격 비율: 큰 강화 지출로 손실인 주, 아이템을 크게 판 주, 아주 큰 손실 주 */
const SPENDING_WEEK_CHANCE = 0.25
const SELLING_WEEK_CHANCE = 0.12
const RARE_BIG_LOSS_CHANCE = 0.04
/** 캐릭터 1명의 주간 결정 수익 평균 (아래 주간 보스 2~11억의 가운데). 가계부 금액의 기준 */
const AVERAGE_WEEKLY_CRYSTAL_PER_CHARACTER = 6.5 * EOK
const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  '스타포스 강화',
  '잠재능력 재설정',
  '주문서 강화',
  '아이템 구매',
  '심볼 업그레이드'
]

export interface MonthBoundaryScenarioTimes {
  /** 새 달 (YYYY-MM) */
  monthKey: string
  /** 지난 달 마지막 날 23:55 KST (월간 초기화 직전 처치) */
  beforeResetIso: string
  /** 새 달 1일 00:05 KST (월간 초기화 직후 처치) */
  afterResetIso: string
}

/**
 * 월간 초기화(1일 0시)가 주 중간에 있는 가장 가까운 다음 달의 처치 시각.
 * 1일이 목요일이면 주간 초기화와 겹쳐 두 처치가 다른 주가 되므로 건너뛴다.
 */
export function findMidWeekMonthBoundary(now: Date): MonthBoundaryScenarioTimes {
  const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000)
  let year = kstNow.getUTCFullYear()
  let month = kstNow.getUTCMonth() + 1 // 다음 달 (0부터 세므로 +1이 다음 달)
  for (;;) {
    if (month > 11) {
      year += 1
      month = 0
    }
    const firstDay = new Date(Date.UTC(year, month, 1))
    if (firstDay.getUTCDay() !== 4) {
      const lastDay = new Date(Date.UTC(year, month, 0))
      const toDateStr = (date: Date): string => date.toISOString().slice(0, 10)
      return {
        monthKey: toDateStr(firstDay).slice(0, 7),
        beforeResetIso: new Date(`${toDateStr(lastDay)}T23:55:00+09:00`).toISOString(),
        afterResetIso: new Date(`${toDateStr(firstDay)}T00:05:00+09:00`).toISOString()
      }
    }
    month += 1
  }
}

/** 같은 seed면 같은 값을 내는 난수 (mulberry32) */
function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SampleDataInput {
  now: Date
  characters: Array<Pick<Character, 'id' | 'name'>>
  dropItems: Array<Pick<DropItem, 'id' | 'name' | 'price'>>
  /** 이미 기록이 있는 주차 (그 주는 건너뛴다) */
  existingWeekKeys: Iterable<string>
  /** 이번 주 이전 몇 주를 채울지 */
  weeks?: number
  /** 사냥 기록을 채울 최근 주 수 */
  huntingWeeks?: number
  seed?: number
}

export interface SampleData {
  incomeHistory: WeeklyIncomeRecord[]
  ledgerEntries: LedgerEntry[]
  potionSessionEntries: PotionSessionEntry[]
}

export function buildSampleData(input: SampleDataInput): SampleData {
  const random = createRandom(input.seed ?? 20260929)
  const between = (min: number, max: number): number => min + (max - min) * random()
  const roundTo = (value: number, unit: number): number => Math.round(value / unit) * unit
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)]

  const characters =
    input.characters.length > 0
      ? input.characters
      : [{ id: `${SAMPLE_ID_PREFIX}char-1`, name: '샘플 캐릭터' }]
  const pricedItems = input.dropItems.filter((item) => item.price > 0)
  const existing = new Set(input.existingWeekKeys)
  const weeks = input.weeks ?? 52
  const huntingWeeks = input.huntingWeeks ?? 12
  const currentWeekStart = getKstWeeklyStart(input.now).getTime()

  const incomeHistory: WeeklyIncomeRecord[] = []
  const ledgerEntries: LedgerEntry[] = []
  const potionSessionEntries: PotionSessionEntry[] = []

  for (let w = 1; w <= weeks; w += 1) {
    const weekStart = currentWeekStart - w * WEEK_MS
    const weekKey = toWeekKey(new Date(weekStart))
    const atInWeek = (dayOffset: number): string =>
      new Date(weekStart + dayOffset * DAY_MS + between(1, 22) * 60 * 60 * 1000).toISOString()
    // 오래된 주일수록 수익이 적도록 완만하게 성장시킨다
    const growth = 0.55 + 0.45 * ((weeks - w) / Math.max(1, weeks - 1))

    // 가계부: 주마다 성격을 정해 순이익·손실이 섞이게 한다. 금액은 그 계정의 주간 결정 수익(캐릭터 수에 비례)을
    // 기준으로 잡아, 캐릭터가 몇 명이든 손실 주 비율이 비슷하게 나오게 한다
    // - 평범한 주: 소액 수입 1~2건, 지출 0~2건
    // - 강화 주: 스타포스·큐브 등 큰 지출로 가계부 손실 (일부는 그 주 총수익까지 마이너스)
    // - 판매 주: 아이템을 크게 팔아 순이익
    // - 대형 손실 주(드묾): 추이 차트 아래쪽 축 단절을 확인할 수 있을 만큼 큰 손실
    const weeklyBase = characters.length * AVERAGE_WEEKLY_CRYSTAL_PER_CHARACTER * growth
    const weekLedger: LedgerEntry[] = []
    const roll = random()
    const weekType =
      roll < RARE_BIG_LOSS_CHANCE
        ? 'bigLoss'
        : roll < RARE_BIG_LOSS_CHANCE + SPENDING_WEEK_CHANCE
          ? 'spending'
          : roll < RARE_BIG_LOSS_CHANCE + SPENDING_WEEK_CHANCE + SELLING_WEEK_CHANCE
            ? 'selling'
            : 'normal'
    // [건수, 1건 금액 범위(주간 결정 수익 배수)]
    const [incomeCount, incomeRange]: [number, [number, number]] =
      weekType === 'selling'
        ? [1 + Math.floor(random() * 2), [0.6, 2]]
        : weekType === 'normal'
          ? [1 + Math.floor(random() * 2), [0.05, 0.3]]
          : [Math.floor(random() * 2), [0.05, 0.2]]
    const [expenseCount, expenseRange]: [number, [number, number]] =
      weekType === 'bigLoss'
        ? [1, [4, 8]]
        : weekType === 'spending'
          ? [2 + Math.floor(random() * 2), [0.3, 0.8]]
          : [Math.floor(random() * 3), [0.02, 0.2]]
    for (let i = 0; i < incomeCount; i += 1) {
      weekLedger.push({
        id: `${SAMPLE_ID_PREFIX}ledger-${weekKey}-in-${i}`,
        type: 'income',
        category: weekType === 'selling' || random() < 0.6 ? '아이템 판매' : '기타',
        amount: roundTo(between(...incomeRange) * weeklyBase, 10_000),
        description: weekType === 'selling' ? '샘플 아이템 판매' : '샘플 수입',
        characterId: pick(characters).id,
        date: atInWeek(Math.floor(random() * 7))
      })
    }
    for (let i = 0; i < expenseCount; i += 1) {
      weekLedger.push({
        id: `${SAMPLE_ID_PREFIX}ledger-${weekKey}-out-${i}`,
        type: 'expense',
        category:
          weekType === 'normal' ? pick(EXPENSE_CATEGORIES) : pick(EXPENSE_CATEGORIES.slice(0, 2)),
        amount: roundTo(between(...expenseRange) * weeklyBase, 10_000),
        description: weekType === 'normal' ? '샘플 지출' : '샘플 강화 지출',
        characterId: pick(characters).id,
        date: atInWeek(Math.floor(random() * 7))
      })
    }

    // 사냥: 최근 몇 주만 주 2~4회
    if (w <= huntingWeeks) {
      for (let i = 0, n = 2 + Math.floor(random() * 3); i < n; i += 1) {
        const units = 1 + Math.floor(random() * 6)
        potionSessionEntries.push({
          id: `${SAMPLE_ID_PREFIX}potion-${weekKey}-${i}`,
          characterId: pick(characters).id,
          durationMinutes: units * 30,
          mesoEarned: roundTo(units * between(0.9, 1.6) * EOK, 10_000),
          solErdaFragmentCount: Math.round(units * between(2, 8)),
          date: atInWeek(Math.floor(random() * 7)),
          memo: '샘플 사냥'
        })
      }
    }

    // 이미 주간 결산이 있는 주는 결산만 건너뛴다 (가계부·사냥 기록은 그대로 둔다)
    ledgerEntries.push(...weekLedger)
    if (existing.has(weekKey)) continue

    const weekStartDate = new Date(weekStart)
    const isMonthlyBossWeek = new Date(weekStart + 9 * 60 * 60 * 1000).getUTCDate() <= 7 // 그 달 첫 목요일이 있는 주
    const characterIncomes: WeeklyIncomeCharacterIncome[] = characters.map((character, index) => {
      const weeklyBossIncome = roundTo(between(2, 11) * EOK * growth, 100_000)
      const monthlyBossIncome =
        isMonthlyBossWeek && index === 0 ? roundTo(between(8, 15) * EOK, 100_000) : 0
      return {
        characterId: character.id,
        characterName: character.name,
        crystalIncome: weeklyBossIncome + monthlyBossIncome,
        weeklyBossIncome,
        monthlyBossIncome
      }
    })

    const dropItems: WeeklyIncomeDropItem[] = []
    // 비싼 아이템(50억 초과)은 드물게만 나오게 해서 추이 차트가 한 주에 쏠리지 않게 한다
    const commonItems = pricedItems.filter((item) => item.price <= COMMON_DROP_MAX_PRICE)
    for (let i = 0, n = Math.floor(random() * 3); i < n; i += 1) {
      const pool =
        random() < RARE_DROP_CHANCE || commonItems.length === 0 ? pricedItems : commonItems
      if (pool.length > 0) {
        const item = pick(pool)
        const quantity = item.price > COMMON_DROP_MAX_PRICE ? 1 : 1 + Math.floor(random() * 2)
        dropItems.push({
          dropItemId: item.id,
          dropItemName: item.name,
          characterId: pick(characters).id,
          quantity,
          totalPrice: item.price * quantity,
          partySize: 1
        })
      }
    }

    incomeHistory.push({
      id: `${SAMPLE_ID_PREFIX}income-${weekKey}`,
      weekKey,
      weekEnd: new Date(weekStartDate.getTime() + WEEK_MS).toISOString(),
      crystalIncome: characterIncomes.reduce((sum, income) => sum + income.crystalIncome, 0),
      weeklyBossIncome: characterIncomes.reduce(
        (sum, income) => sum + (income.weeklyBossIncome ?? 0),
        0
      ),
      monthlyBossIncome: characterIncomes.reduce(
        (sum, income) => sum + (income.monthlyBossIncome ?? 0),
        0
      ),
      dropIncome: dropItems.reduce((sum, item) => sum + item.totalPrice, 0),
      ledgerNet: weekLedger.reduce(
        (sum, entry) => sum + (entry.type === 'income' ? entry.amount : -entry.amount),
        0
      ),
      characterIncomes,
      dropItems
    })
  }

  incomeHistory.sort((a, b) => a.weekKey.localeCompare(b.weekKey))
  return { incomeHistory, ledgerEntries, potionSessionEntries }
}

/** 결정 한도 초과 대시보드 시나리오의 월드 (캐릭터 전원이 이 월드) */
export const CRYSTAL_LIMIT_SCENARIO_WORLD = '스카니아'
const CRYSTAL_LIMIT_SCENARIO_CHARACTERS = 8
const CRYSTAL_LIMIT_SCENARIO_MONTHLY_KEY = '검은 마법사__하드'

/**
 * 대시보드 결정 한도 표시를 확인하는 테스트 캐릭터 (개발 모드 · 가상 시간 안에서만 쓴다).
 * - 같은 월드 8명이 가장 비싼 주간 보스 12개씩 처치(96개) → "주간 결정 제한"이 90을 넘고 캐릭터 카드에 "월드 한도로 … 제외"
 * - 주간 보스 13번째도 골라 두지만 잡지 않음 (캐릭터당 12개 한도 밖이라 수익 없음)
 * - 1번은 검은 마법사 하드를 이번 주 처치, 2번은 이번 달 수동 잠금 → 예상 월간 칩은 1개, 클리어 줄에 "• 잠금 1"
 * - 모두 가장 싼 일간 보스 2개를 이번 주 지난 날(오늘 제외 최대 2일) 처치 → 일간 "x/112회"
 * 남은 클리어는 모두 가장 싼 결정이라 월드 한도에 걸려, 실현 수익 = 예상 수익 → 클리어 바 "완료 (done/total)"
 */
export function buildCrystalLimitScenarioCharacters(now: Date): Character[] {
  const nowIso = now.toISOString()
  const templates = [...BOSS_MAP.entries()]
  const weeklyKeys = templates
    .filter(([, template]) => template.resetType === 'weekly')
    .sort(([, a], [, b]) => b.price - a.price)
    .map(([key]) => key)
  const dailyKeys = templates
    .filter(([, template]) => template.resetType === 'daily')
    .sort(([, a], [, b]) => a.price - b.price)
    .slice(0, 2)
    .map(([key]) => key)

  // 일간 보스 처치 날짜: 이번 주 시작일부터 어제까지 중 앞의 최대 2일 (오늘·미래 날짜는 넣지 않는다)
  const weekStart = getKstWeeklyStart(now).getTime()
  const today = toKstDateStr(now)
  const dailyDates: string[] = []
  for (let day = 0; day < 2; day++) {
    const date = toKstDateStr(new Date(weekStart + day * DAY_MS))
    if (date < today) dailyDates.push(date)
  }

  const base = {
    partySize: 1,
    pendingWeeklySnapshotClearedAt: null,
    weeklyDailyClearedDates: []
  }
  const cleared = (bossKey: string): CharacterBossEntry => ({
    ...base,
    bossKey,
    isCleared: true,
    clearedAt: nowIso,
    clearState: 'cleared'
  })
  const pending = (bossKey: string): CharacterBossEntry => ({
    ...base,
    bossKey,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending'
  })

  return Array.from({ length: CRYSTAL_LIMIT_SCENARIO_CHARACTERS }, (_, index) => {
    const bosses: CharacterBossEntry[] = [
      ...weeklyKeys.slice(0, 12).map(cleared),
      ...weeklyKeys.slice(12, 13).map(pending),
      ...dailyKeys.map((bossKey) => ({ ...pending(bossKey), weeklyDailyClearedDates: dailyDates }))
    ]
    if (index === 0) bosses.push(cleared(CRYSTAL_LIMIT_SCENARIO_MONTHLY_KEY))
    if (index === 1) {
      bosses.push({
        ...pending(CRYSTAL_LIMIT_SCENARIO_MONTHLY_KEY),
        isCleared: true,
        manualLockMonth: toKstMonthKey(now),
        clearState: 'locked'
      })
    }
    return {
      id: `${SAMPLE_ID_PREFIX}limit-${index + 1}`,
      name: `한도테스트${index + 1}`,
      ocid: null,
      worldName: CRYSTAL_LIMIT_SCENARIO_WORLD,
      className: '테스트',
      level: 280 - index,
      avatarUrl: null,
      guildName: null,
      bossMode: 'manual',
      bosses
    }
  })
}

/** 메이플 ID 결정 한도 시나리오의 가상 시각 — 바뀐 규칙이 적용되는 첫 주차의 금요일 21:00 KST */
export const MAPLE_ID_SCENARIO_TIME = '2026-11-20T12:00:00.000Z'
/** 시나리오 캐릭터의 메이플 ID 묶음 키 (실제 키와 겹치지 않게 sample- 를 붙인다) */
export const MAPLE_ID_SCENARIO_MAIN_GROUP = 'm:sample-main'
export const MAPLE_ID_SCENARIO_SIDE_GROUP = 'm:sample-side'

/**
 * 메이플 ID 결정 한도(2026-11-19 주차부터 메이플 ID당 90개)를 확인하는 테스트 캐릭터 (개발 모드 · 가상 시간 안에서만 쓴다).
 * - 본 ID: 스카니아 2명 + 루나 6명이 가장 비싼 주간 보스 12개씩 골랐다. 루나 1~3은 12개 모두, 루나 4~6은 11개를 잡고
 *   가장 싼 1개는 아직 안 잡음 → 실현 93개(3개 초과, 잡은 보스 표시) · 예상 96개(6개 초과, 안 잡은 보스도 표시).
 *   월드 보기(스카니아·루나)에서 게이지가 이 월드·다른 월드로 나뉜다
 * - 본 ID 챌린저스 1명: 같은 ID라도 따로 세는 줄
 * - 부 ID 엘리시움 1명: 메이플 ID가 여러 개일 때 대표 캐릭터 이름으로 나뉜 줄
 * 같은 가격이면 먼저 든 결정이 남으므로 스카니아·루나 1~3은 빠지지 않고 뒤 캐릭터의 가장 싼 결정이 빠진다
 */
export function buildMapleIdLimitScenarioCharacters(now: Date): Character[] {
  const nowIso = now.toISOString()
  const weeklyKeys = [...BOSS_MAP.entries()]
    .filter(([, template]) => template.resetType === 'weekly')
    .sort(([, a], [, b]) => b.price - a.price)
    .map(([key]) => key)
    .slice(0, 12)
  const base = {
    partySize: 1,
    pendingWeeklySnapshotClearedAt: null,
    weeklyDailyClearedDates: []
  }
  const cleared = (bossKey: string): CharacterBossEntry => ({
    ...base,
    bossKey,
    isCleared: true,
    clearedAt: nowIso,
    clearState: 'cleared'
  })
  const pending = (bossKey: string): CharacterBossEntry => ({
    ...base,
    bossKey,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending'
  })
  const character = (
    key: string,
    name: string,
    worldName: string,
    level: number,
    mapleIdGroup: string,
    pendingCheapest = false
  ): Character => ({
    id: `${SAMPLE_ID_PREFIX}maple-${key}`,
    name,
    ocid: null,
    worldName,
    className: '테스트',
    level,
    avatarUrl: null,
    guildName: null,
    bossMode: 'manual',
    bosses: weeklyKeys.map((bossKey, index) =>
      pendingCheapest && index === weeklyKeys.length - 1 ? pending(bossKey) : cleared(bossKey)
    ),
    mapleIdGroup
  })
  const main = MAPLE_ID_SCENARIO_MAIN_GROUP
  return [
    character('scania-1', '본ID스카1', '스카니아', 295, main),
    character('scania-2', '본ID스카2', '스카니아', 290, main),
    ...Array.from({ length: 6 }, (_, index) =>
      character(`luna-${index + 1}`, `본ID루나${index + 1}`, '루나', 285 - index, main, index >= 3)
    ),
    character('challengers', '본ID챌섭', '챌린저스', 270, main),
    character('side', '부ID엘리', '엘리시움', 275, MAPLE_ID_SCENARIO_SIDE_GROUP)
  ]
}
