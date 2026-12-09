import type {
  BossTemplate,
  Character,
  CharacterBossEntry,
  DropItem,
  DropRecord,
  LedgerEntry,
  SpecGoalItem,
  WeeklyIncomeBossIncome,
  WeeklyIncomeRecord,
  CrystalLimitGroupCount
} from '@shared/types'
import { stripLockSuffix } from '@shared/bossLock'
import { getDashboardSpecGoals, normalizeSpecGoalCost } from './specGoals'
import {
  collectWeekClears,
  getWeekClearedAts,
  getWeekDailyClearDates,
  summarizeCrystalIncome
} from '@shared/crystalIncome'
import { toWeekKey } from '@shared/kstTime'
import { isStorageIncomeExcluded } from '@shared/dropStorage'
import { ALL_BOSSES, BOSS_MAP } from './bossData'
import { WORLD_CRYSTAL_LIMIT } from './crystalOptimizer'
import { ASSET_CORRECTION_CATEGORY } from './ledgerCategories'
import { formatMeso } from './incomeCalculator'
import {
  getEntryClearState,
  getCurrentWeekKey,
  getKstWeeklyStart,
  getNow,
  toKstDateStr
} from './resetTracker'

export function getBossSortValue(entry: CharacterBossEntry): number {
  const bossName = BOSS_MAP.get(entry.bossKey)?.name
  if (!bossName) return 0

  const prices = ALL_BOSSES.filter((template) => template.name === bossName).map(
    (template) => template.price
  )
  return prices.length > 0 ? Math.min(...prices) : 0
}

export function getNextWeeklyReset(now: Date = getNow()): Date {
  const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000)
  const dayOfWeek = kstNow.getUTCDay()
  const daysUntil = dayOfWeek === 4 ? 7 : (4 - dayOfWeek + 7) % 7
  const nextThursdayKst = new Date(kstNow)
  nextThursdayKst.setUTCDate(kstNow.getUTCDate() + daysUntil)
  nextThursdayKst.setUTCHours(0, 0, 0, 0)
  return new Date(nextThursdayKst.getTime() - 9 * 60 * 60 * 1000)
}

export function formatCountdownLabel(target: Date, now: Date = getNow()): string {
  const diff = target.getTime() - now.getTime()
  if (diff <= 0) return '초기화 중...'

  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
  const seconds = Math.floor((diff % (1000 * 60)) / 1000)

  if (days > 0) return `${days}일 ${hours}시간 ${minutes}분 후`
  return `${hours}시간 ${minutes}분 ${seconds}초 후`
}

export function formatResetDateLabel(target: Date): string {
  const kstDate = new Date(target.getTime() + 9 * 60 * 60 * 1000)
  return `${kstDate.getUTCMonth() + 1}월 ${kstDate.getUTCDate()}일 (목) 초기화`
}

function toTimeMs(value?: string | null): number {
  if (!value) return 0
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? 0 : time
}

function weekKeyToKstTime(weekKey: string): number {
  return new Date(`${weekKey}T00:00:00+09:00`).getTime()
}

function dedupeWeeklyHistory(history: WeeklyIncomeRecord[]): WeeklyIncomeRecord[] {
  const seenWeekKeys = new Set<string>()
  return history.filter((record) => {
    if (seenWeekKeys.has(record.weekKey)) return false
    seenWeekKeys.add(record.weekKey)
    return true
  })
}

function buildDropItemPriceMap(dropItems: DropItem[]): Map<string, number> {
  return new Map(dropItems.map((item) => [item.id, item.price]))
}

function calculateCurrentDropIncome(
  records: DropRecord[],
  currentWeekKey: string,
  goalStartTime: number,
  dropItemPriceMap: Map<string, number>
): number {
  return records.reduce((sum, record) => {
    if (record.weekKey !== currentWeekKey) return sum
    if (goalStartTime > 0 && toTimeMs(record.recordedAt) < goalStartTime) return sum
    // 보관함에 넣은 획득 기록은 판매·사용 전이라 수익이 아니다 (판매하면 판매 기록이 수익이 된다)
    if (isStorageIncomeExcluded(record.storage)) return sum

    const unitPrice = record.snapshotPrice ?? dropItemPriceMap.get(record.dropItemId) ?? 0
    // 파티 분배 인원만큼 나눈 1인 몫으로 계산한다 (dropAnalytics.getDropRecordTotal과 동일)
    const sharePrice = Math.floor(unitPrice / Math.max(1, record.partySize ?? 1))

    return sum + sharePrice * record.quantity
  }, 0)
}

export interface BossProgressSummary {
  totalSelectedBosses: number
  totalClearedBosses: number
  weeklySelectedBosses: number
  weeklyClearedBosses: number
  monthlySelectedBosses: number
  monthlyClearedBosses: number
  /** 이번 달에 이미 잡아 잠긴(이번 주 수익에는 포함되지 않는) 월간 보스 수 */
  monthlyLockedBosses: number
  dailySelectedBosses: number
  dailyClearedBosses: number
  weeklyDailyClearedTotalCount: number
}

/** 일간 보스는 하루 한 번, 한 주에 7번 잡을 수 있다 (예상 수익도 보스마다 7번으로 계산한다) */
export const DAILY_CLEARS_PER_WEEK = 7

export interface ClearCount {
  done: number
  total: number
}

/**
 * 이번 주 보스 클리어 현황 — 실현 수익과 같은 기준(이번 주 처치)으로 센다.
 * - 주간·시즌: 처치한 보스 / 선택한 보스
 * - 월간: 이번 주에 잡은 보스 / 이번 주에 잡을 수 있는 보스 (이번 달에 이미 잡아 잠긴 보스는 뺀다)
 * - 일간: 이번 주 처치 횟수 / 선택한 일간 보스 × 7일
 */
export interface WeeklyClearProgress {
  weekly: ClearCount
  monthly: ClearCount & {
    /** 이번 달에 이미 잡아 잠겨 이번 주 수익·클리어에서 빠지는 월간 보스 수 */
    locked: number
  }
  daily: ClearCount & {
    /** 선택한 일간 보스 수 */
    bosses: number
  }
  /** 주간 + 월간 + 일간(횟수) 합계 */
  done: number
  total: number
}

export function getWeeklyClearProgress(
  summary: Pick<
    BossProgressSummary,
    | 'weeklySelectedBosses'
    | 'weeklyClearedBosses'
    | 'monthlySelectedBosses'
    | 'monthlyClearedBosses'
    | 'monthlyLockedBosses'
    | 'dailySelectedBosses'
    | 'weeklyDailyClearedTotalCount'
  >
): WeeklyClearProgress {
  const weekly = { done: summary.weeklyClearedBosses, total: summary.weeklySelectedBosses }
  const monthly = {
    done: summary.monthlyClearedBosses,
    total: Math.max(
      summary.monthlySelectedBosses - summary.monthlyLockedBosses,
      summary.monthlyClearedBosses
    ),
    locked: summary.monthlyLockedBosses
  }
  const dailyTotal = summary.dailySelectedBosses * DAILY_CLEARS_PER_WEEK
  const daily = {
    done: Math.min(summary.weeklyDailyClearedTotalCount, dailyTotal),
    total: dailyTotal,
    bosses: summary.dailySelectedBosses
  }
  return {
    weekly,
    monthly,
    daily,
    done: weekly.done + monthly.done + daily.done,
    total: weekly.total + monthly.total + daily.total
  }
}

/**
 * 퍼센트를 소수점 한 자리로 내림한다. 99.96%처럼 아직 다 채우지 않았는데 100%로 올라가는 일이 없다.
 * (0.29 × 100 = 28.999…처럼 생기는 부동소수점 오차는 아주 작은 값을 더해 바로잡는다)
 */
export function floorPercentToTenth(percent: number): number {
  if (!Number.isFinite(percent)) return 0
  return Math.floor(percent * 10 + 1e-9) / 10
}

/** 수익 달성률·목표 자산 진행도 표기 (소수점 한 자리, 예: 87.4%) */
export function formatAchievementPercent(percent: number): string {
  return `${floorPercentToTenth(percent).toFixed(1)}%`
}

export interface ClearBarState {
  /** 0 ~ 1 */
  ratio: number
  /** 실현 수익이 예상 수익에 닿아, 남은 보스를 잡아도 더 받을 수익이 없다 (바를 가득 채운다) */
  incomeComplete: boolean
}

/**
 * "이번 주 보스 클리어" 바 — 보통은 클리어 수 / 전체 수.
 * 실현 수익이 예상 수익과 같아지면(예: 월드 90개 한도로 남은 결정이 수익에 들지 않을 때)
 * 남은 클리어가 수익을 늘리지 않으므로 100%로 채운다.
 */
export function getClearBarState(
  clear: Pick<WeeklyClearProgress, 'done' | 'total'>,
  clearedIncome: number,
  expectedIncome: number
): ClearBarState {
  const incomeComplete = expectedIncome > 0 && clearedIncome >= expectedIncome
  if (incomeComplete) return { ratio: 1, incomeComplete }
  return { ratio: clear.total > 0 ? Math.min(1, clear.done / clear.total) : 0, incomeComplete }
}

function calculateBossProgress(characters: Character[]): BossProgressSummary {
  const summary: BossProgressSummary = {
    totalSelectedBosses: 0,
    totalClearedBosses: 0,
    weeklySelectedBosses: 0,
    weeklyClearedBosses: 0,
    monthlySelectedBosses: 0,
    monthlyClearedBosses: 0,
    monthlyLockedBosses: 0,
    dailySelectedBosses: 0,
    dailyClearedBosses: 0,
    weeklyDailyClearedTotalCount: 0
  }

  const nowDate = getNow()
  const currentWeekKey = toWeekKey(nowDate)

  for (const character of characters) {
    summary.totalSelectedBosses += character.bosses.length

    for (const entry of character.bosses) {
      const template = BOSS_MAP.get(entry.bossKey)
      if (!template) continue

      if (template.resetType === 'weekly' || template.resetType === 'seasonal') {
        summary.weeklySelectedBosses++
        const clearState = getEntryClearState(entry, template.resetType, nowDate)
        if (clearState === 'cleared') {
          summary.weeklyClearedBosses++
          summary.totalClearedBosses++
        }
      } else if (template.resetType === 'monthly') {
        summary.monthlySelectedBosses++
        if (getWeekClearedAts(entry, currentWeekKey).length > 0) {
          summary.monthlyClearedBosses++
          summary.totalClearedBosses++
        } else if (getEntryClearState(entry, template.resetType, nowDate) === 'locked') {
          // 지난 주에 잡아 이번 달에는 더 잡을 수 없는 상태 (미처치와 구분해서 표시한다)
          summary.monthlyLockedBosses++
        }
      } else {
        // daily
        summary.dailySelectedBosses++
        const clearState = getEntryClearState(entry, template.resetType, nowDate)
        if (clearState === 'cleared') {
          summary.dailyClearedBosses++
          summary.totalClearedBosses++
        }

        // 이번 주 누적 일간 보스 처치 수
        summary.weeklyDailyClearedTotalCount += getWeekDailyClearDates(entry, currentWeekKey).length
      }
    }
  }

  return summary
}

export interface WeeklyProgress {
  /** 0~1 */
  ratio: number
  /** 표시용 백분율. 다 끝나기 전에는 100이 되지 않도록 내림한다 */
  percent: number
  isComplete: boolean
}

/** 대시보드 프로필 사진 링에 쓰는 주간 진행률 (주간·시즌 보스 클리어 수 / 등록 수) */
export function getWeeklyProgress(clearedCount: number, totalCount: number): WeeklyProgress {
  if (totalCount <= 0) return { ratio: 0, percent: 0, isComplete: false }
  const ratio = Math.min(1, Math.max(0, clearedCount / totalCount))
  return { ratio, percent: Math.floor(ratio * 100), isComplete: clearedCount >= totalCount }
}

/**
 * 목표 시작 이후 이번 주에 번 보스 결정 수익.
 * 실시간 수익과 같은 판매 한도(캐릭터당 주간 12개·월드당 90개) 규칙을 따른다 (@shared/crystalIncome).
 */
function calculateCurrentClearedIncome(
  characters: Character[],
  goalStartTime: number,
  bossMap: Map<string, BossTemplate>
): number {
  const clears = collectWeekClears(characters, bossMap, getCurrentWeekKey(), {
    includeClear: (clear) => isClearSinceGoalStart(clear, goalStartTime)
  })
  return summarizeCrystalIncome(clears).total
}

/** 목표 시작 이후의 처치인지. 일간 보스는 날짜 단위로만 기록되므로 목표 시작일 이후 날짜를 센다 */
function isClearSinceGoalStart(
  clear: Pick<WeeklyIncomeBossIncome, 'resetType' | 'clearedAt'>,
  goalStartTime: number
): boolean {
  if (goalStartTime <= 0) return true
  if (clear.resetType === 'daily') {
    return clear.clearedAt.slice(0, 10) >= toKstDateStr(new Date(goalStartTime))
  }
  return toTimeMs(stripLockSuffix(clear.clearedAt)) >= goalStartTime
}

/**
 * 목표를 시작한 주의 결산에서 목표 시작 이후 수익만 센다 (이번 주 수익과 같은 기준).
 * 시작 전 수익은 시작 자산에 이미 들어 있으므로, 결산 전체를 더하면 결산 뒤에 두 번 더해진다.
 * - 보스: 처치별 기록(bossIncomes)을 거른 뒤 판매 한도를 다시 적용한다. 처치별 기록이 없는 예전 결산은 전체를 쓴다
 * - 드롭: 아이템·캐릭터별로 묶인 기록이라 마지막 기록 시각이 시작 전인 묶음만 뺀다.
 *   시각이 없는 묶음은 주차가 끝난 뒤 늦게 등록한 기록이므로 센다
 */
function incomeSinceGoalStart(
  record: WeeklyIncomeRecord,
  goalStartTime: number
): { bossIncome: number; dropIncome: number } {
  const bossIncome = record.bossIncomes?.length
    ? summarizeCrystalIncome(
        record.bossIncomes.filter((clear) => isClearSinceGoalStart(clear, goalStartTime))
      ).total
    : record.crystalIncome
  const dropIncome = record.dropItems?.length
    ? record.dropItems.reduce(
        (sum, item) =>
          item.recordedAt && toTimeMs(item.recordedAt) < goalStartTime
            ? sum
            : sum + item.totalPrice,
        0
      )
    : record.dropIncome
  return { bossIncome, dropIncome }
}

function calculateHistoricalIncome(
  history: WeeklyIncomeRecord[],
  currentWeekKey: string,
  goalStartTime: number,
  goalStartWeekTime: number
): {
  bossIncomeSinceGoalStart: number
  dropIncomeSinceGoalStart: number
  weeklySpeedIncomes: number[]
} {
  return history.reduce(
    (acc, record) => {
      if (record.weekKey === currentWeekKey) return acc
      const recordWeekTime = weekKeyToKstTime(record.weekKey)
      if (goalStartWeekTime > 0 && recordWeekTime < goalStartWeekTime) return acc

      const { bossIncome, dropIncome } =
        recordWeekTime === goalStartWeekTime && goalStartTime > goalStartWeekTime
          ? incomeSinceGoalStart(record, goalStartTime)
          : { bossIncome: record.crystalIncome, dropIncome: record.dropIncome }
      acc.bossIncomeSinceGoalStart += bossIncome
      acc.dropIncomeSinceGoalStart += dropIncome
      // 평균 속도는 한 주에 버는 양이므로 시작 주도 결산 전체로 센다
      acc.weeklySpeedIncomes.push(calculateSpeedIncome(record.crystalIncome, record.dropIncome))
      return acc
    },
    {
      bossIncomeSinceGoalStart: 0,
      dropIncomeSinceGoalStart: 0,
      weeklySpeedIncomes: [] as number[]
    }
  )
}

// 평균 속도 산정용 수익: 보스 결정 수익 + 드롭 수익
function calculateSpeedIncome(bossIncome: number, dropIncome: number): number {
  return bossIncome + dropIncome
}

// 수익이 없는 주는 제외하고, 수익이 발생한 주의 중앙값을 구한다 (대박 주의 영향 완화)
function calculateMedianProfitableWeekIncome(weeklyIncomes: number[]): number {
  const sorted = weeklyIncomes.filter((income) => income > 0).sort((a, b) => a - b)
  if (sorted.length === 0) return 0

  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function calculateLedgerNetSinceGoalStart(entries: LedgerEntry[], goalStartTime: number): number {
  if (goalStartTime <= 0) return 0

  return entries.reduce((sum, entry) => {
    if (toTimeMs(entry.date) < goalStartTime) return sum
    return sum + (entry.type === 'income' ? entry.amount : -entry.amount)
  }, 0)
}

export function buildRealizedCashTrend({
  history,
  clearedIncome,
  cashPerHundredMillionWon,
  characters,
  bossMap
}: {
  history: WeeklyIncomeRecord[]
  clearedIncome: number
  cashPerHundredMillionWon: number
  characters: Character[]
  bossMap: Map<string, BossTemplate>
}): number[] {
  if (cashPerHundredMillionWon <= 0) return []

  const conversionFactor = cashPerHundredMillionWon / 100_000_000

  // 1. 과거 주차 기록 (시간순 정렬)
  const currentWeek = getCurrentWeekKey()
  const sortedHistory = [...history]
    .filter((h) => h.weekKey !== currentWeek)
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey))

  // 최근 최대 7주 과거 기록 추출
  const recentHistory = sortedHistory.slice(-7)

  if (recentHistory.length >= 2) {
    const points = recentHistory.map((h) => (h.crystalIncome ?? 0) * conversionFactor)
    points.push(clearedIncome * conversionFactor)
    return points
  }

  // 과거 주차 기록이 부족한 경우: 현재 주차의 캐릭터별 누적 실현 수익 단계 반영
  const clearedCumulative: number[] = [0]
  let runningMeso = 0

  for (const char of characters) {
    for (const entry of char.bosses) {
      const template = bossMap.get(entry.bossKey)
      if (!template) continue
      const isCleared = getEntryClearState(entry, template.resetType) === 'cleared'
      if (isCleared) {
        runningMeso += Math.floor(template.price / Math.max(entry.partySize || 1, 1))
        clearedCumulative.push(runningMeso * conversionFactor)
      }
    }
  }

  if (clearedCumulative.length >= 2) {
    return clearedCumulative
  }

  // 클리어된 보스가 아직 없는 경우
  return [0, clearedIncome * conversionFactor]
}

/** 추세 그래프 좌표계 (viewBox 0 0 220 56) */
export const TREND_VIEW_WIDTH = 220
export const TREND_VIEW_HEIGHT = 56

interface TrendPoint {
  x: number
  y: number
}

/** 한 구간의 3차 베지어 (시작점·조절점 2개·끝점) */
interface TrendSegment {
  p1: TrendPoint
  cp1: TrendPoint
  cp2: TrendPoint
  p2: TrendPoint
}

/** 값들을 지나는 부드러운 스플라인 곡선 (viewBox 좌표, 값이 2개 미만이면 빈 배열) */
function trendSegments(values: number[]): TrendSegment[] {
  if (values.length < 2) return []

  const width = TREND_VIEW_WIDTH
  const height = TREND_VIEW_HEIGHT
  const min = Math.min(...values)
  const max = Math.max(...values)
  const range = Math.max(max - min, 1)

  const pts = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width
    const y = height - 6 - ((value - min) / range) * (height - 14)
    return { x, y }
  })

  const segments: TrendSegment[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    segments.push({
      p1,
      cp1: { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      cp2: { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2
    })
  }
  return segments
}

export function buildTrendPath(values: number[]): string {
  const segments = trendSegments(values)
  if (segments.length === 0) return ''

  // 부드러운 스플라인 곡선 생성
  const start = segments[0].p1
  let d = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`
  for (const { cp1, cp2, p2 } of segments) {
    d += ` C ${cp1.x.toFixed(1)} ${cp1.y.toFixed(1)}, ${cp2.x.toFixed(1)} ${cp2.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }

  return d
}

export function buildTrendAreaPath(values: number[]): string {
  const linePath = buildTrendPath(values)
  if (!linePath) return ''

  return `${linePath} L ${TREND_VIEW_WIDTH} ${TREND_VIEW_HEIGHT} L 0 ${TREND_VIEW_HEIGHT} Z`
}

/**
 * 추세 곡선을 촘촘한 점으로 바꾼다 (viewBox 좌표, 왼쪽→오른쪽). 그래프를 지면으로 쓰는 펫이 곡선 위 높이를 구할 때 쓴다
 */
export function sampleTrendCurve(values: number[], stepsPerSegment = 16): TrendPoint[] {
  const segments = trendSegments(values)
  if (segments.length === 0) return []
  const points: TrendPoint[] = [segments[0].p1]
  for (const { p1, cp1, cp2, p2 } of segments) {
    for (let step = 1; step <= stepsPerSegment; step++) {
      const t = step / stepsPerSegment
      const u = 1 - t
      const a = u * u * u
      const b = 3 * u * u * t
      const c = 3 * u * t * t
      const d = t * t * t
      points.push({
        x: a * p1.x + b * cp1.x + c * cp2.x + d * p2.x,
        y: a * p1.y + b * cp1.y + c * cp2.y + d * p2.y
      })
    }
  }
  return points
}

export interface DashboardMetricsInput {
  characters: Character[]
  dropItems: DropItem[]
  records: DropRecord[]
  history: WeeklyIncomeRecord[]
  entries: LedgerEntry[]
  goalAsset: number
  goalStartAsset: number
  goalStartDate?: string
  expectedIncome: number
  clearedIncome: number
  /** 판매 한도 묶음마다 이번 주 결정 수 (한도는 묶음당 90개) */
  crystalLimitGroups: CrystalLimitGroupCount[]
  cashPerHundredMillionWon: number
  /** 시즌 보스 가격을 반영한 보스 맵 (useBossMap) */
  bossMap: Map<string, BossTemplate>
}

export interface DashboardMetrics {
  currentDropIncome: number
  currentClearedIncome: number
  totalSelectedBosses: number
  totalClearedBosses: number
  weeklySelectedBosses: number
  weeklyClearedBosses: number
  monthlySelectedBosses: number
  monthlyClearedBosses: number
  monthlyLockedBosses: number
  dailySelectedBosses: number
  dailyClearedBosses: number
  weeklyDailyClearedTotalCount: number
  overLimit: boolean
  bossIncomeSinceGoalStart: number
  dropIncomeSinceGoalStart: number
  ledgerNetSinceGoalStart: number
  totalDropIncome: number
  trackedAsset: number
  remainingAsset: number
  averageWeeklyProfit: number
  remainingWeeks: number
  estimatedDate: Date | null
  progressRatio: number
  progressBoostIfAllDone: number
  weeklyCashValue: number
  mesoRateTrend: number[]
  realizedCashTrend: number[]
}

export type GoalProgressMetrics = Pick<
  DashboardMetrics,
  | 'trackedAsset'
  | 'remainingAsset'
  | 'averageWeeklyProfit'
  | 'remainingWeeks'
  | 'estimatedDate'
  | 'progressRatio'
  | 'progressBoostIfAllDone'
>

export interface SpecGoalQueueItem {
  goal: SpecGoalItem
  /** trackedAsset = 이 목표에 채운 수익 */
  metrics: GoalProgressMetrics
}

/**
 * 대시보드에 등록한 스펙업 목표들을 수익 하나로 순서대로 채운다.
 * - 수익: 가장 먼저 등록한 시각부터의 보스 결정·드롭·가계부 **수입**만 (지출은 빼지 않는다 — 목표 자산 카드는 순이익,
 *   목표 자산 보정으로 만든 자산 보정 수입도 세지 않는다)
 * - 등록한 채로 완료한 목표의 예상 비용은 이미 쓴 돈으로 보고 뺀다 ([목표 완료] 뒤 남은 돈이 다음 목표로)
 * - 남은 돈을 채우는 순서(getDashboardSpecGoals)대로 앞 목표부터 가득 채우고 넘친 만큼 다음 목표로
 * - 남은 기간은 앞 목표들이 아직 못 채운 금액까지 더해 평균 속도로 나눈다
 */
export function calculateSpecGoalQueue(
  input: Omit<DashboardMetricsInput, 'goalAsset' | 'goalStartAsset' | 'goalStartDate'>,
  goals: SpecGoalItem[]
): SpecGoalQueueItem[] {
  const active = getDashboardSpecGoals(goals)
  if (active.length === 0) return []
  const registered = goals.filter((goal) => !!goal.dashboardGoalAt)
  const startAt = registered
    .map((goal) => goal.dashboardGoalAt as string)
    .sort((a, b) => toTimeMs(a) - toTimeMs(b))[0]
  const pool = calculateDashboardMetrics({
    ...input,
    // 자산 보정(목표 자산 보정)은 수입이 아니라 잔액 차이라 빼고 센다 — 수입만 더하면 보정 지출은 빠지지 않아 한쪽으로 쏠린다
    entries: input.entries.filter(
      (entry) => entry.type === 'income' && entry.category !== ASSET_CORRECTION_CATEGORY
    ),
    goalAsset: 0,
    goalStartAsset: 0,
    goalStartDate: startAt
  })
  const spent = registered
    .filter((goal) => goal.completed)
    .reduce((sum, goal) => sum + (normalizeSpecGoalCost(goal.estimatedCost) ?? 0), 0)
  const averageWeeklyProfit = pool.averageWeeklyProfit
  const nowTime = getNow().getTime()
  let available = Math.max(pool.trackedAsset - spent, 0)
  let unfilledBefore = 0

  return active.map((goal) => {
    const cost = normalizeSpecGoalCost(goal.estimatedCost) ?? 0
    const filled = Math.min(available, cost)
    available -= filled
    const remainingAsset = cost - filled
    unfilledBefore += remainingAsset
    const remainingWeeks =
      averageWeeklyProfit > 0 && remainingAsset > 0
        ? Math.ceil(unfilledBefore / averageWeeklyProfit)
        : 0
    return {
      goal,
      metrics: {
        trackedAsset: filled,
        remainingAsset,
        averageWeeklyProfit,
        remainingWeeks,
        estimatedDate:
          remainingWeeks > 0 ? new Date(nowTime + remainingWeeks * 7 * 24 * 60 * 60 * 1000) : null,
        progressRatio:
          cost > 0 ? Math.min(100, Math.max(0, floorPercentToTenth((filled / cost) * 100))) : 0,
        progressBoostIfAllDone: 0
      }
    }
  })
}

/**
 * 목표 자산 현재 금액을 실제 보유 메소로 맞출 가계부 항목 — 보유 메소가 많으면 자산 보정 수입, 적으면 자산 보정 지출.
 * 메모는 `현재 자산 보정 이전 → 이후`. 같으면 null (메소 정수 단위로 비교)
 */
export function trackedAssetCorrection(
  actual: number,
  trackedAsset: number
): { type: 'income' | 'expense'; amount: number; description: string } | null {
  const before = Math.round(trackedAsset)
  const after = Math.round(actual)
  const diff = after - before
  if (!Number.isFinite(diff) || diff === 0) return null
  return {
    type: diff > 0 ? 'income' : 'expense',
    amount: Math.abs(diff),
    description: `현재 자산 보정 ${formatMeso(before)} → ${formatMeso(after)}`
  }
}

export function calculateDashboardMetrics({
  characters,
  dropItems,
  records,
  history,
  entries,
  goalAsset,
  goalStartAsset,
  goalStartDate,
  expectedIncome,
  clearedIncome,
  crystalLimitGroups,
  cashPerHundredMillionWon,
  bossMap
}: DashboardMetricsInput): DashboardMetrics {
  const goalStartTime = toTimeMs(goalStartDate)
  const currentWeekKey = getCurrentWeekKey()
  const uniqueHistory = dedupeWeeklyHistory(history)
  const dropItemPriceMap = buildDropItemPriceMap(dropItems)
  const currentDropIncome = calculateCurrentDropIncome(
    records,
    currentWeekKey,
    goalStartTime,
    dropItemPriceMap
  )
  const bossProgress = calculateBossProgress(characters)
  const currentClearedIncome = calculateCurrentClearedIncome(characters, goalStartTime, bossMap)
  const goalStartWeekTime =
    goalStartTime > 0 ? getKstWeeklyStart(new Date(goalStartTime)).getTime() : 0
  const { bossIncomeSinceGoalStart, dropIncomeSinceGoalStart, weeklySpeedIncomes } =
    goalStartTime > 0
      ? calculateHistoricalIncome(uniqueHistory, currentWeekKey, goalStartTime, goalStartWeekTime)
      : { bossIncomeSinceGoalStart: 0, dropIncomeSinceGoalStart: 0, weeklySpeedIncomes: [] }
  const ledgerNetSinceGoalStart = calculateLedgerNetSinceGoalStart(entries, goalStartTime)

  const totalDropIncome = currentDropIncome + dropIncomeSinceGoalStart
  const bossClearedIncome = currentClearedIncome + bossIncomeSinceGoalStart
  const realizedForAsset = bossClearedIncome + totalDropIncome + ledgerNetSinceGoalStart
  const trackedAsset = Math.max(goalStartAsset, 0) + realizedForAsset
  const remainingAsset = goalAsset > 0 ? Math.max(goalAsset - trackedAsset, 0) : 0
  const nowTime = getNow().getTime()
  // 수익이 발생한 주(이번 주 포함)의 주간 수익 중앙값을 평균 속도로 사용한다
  const averageWeeklyProfit =
    goalStartTime > 0
      ? calculateMedianProfitableWeekIncome([
          ...weeklySpeedIncomes,
          calculateSpeedIncome(currentClearedIncome, currentDropIncome)
        ])
      : 0
  const remainingWeeks =
    averageWeeklyProfit > 0 ? Math.ceil(remainingAsset / averageWeeklyProfit) : 0
  const estimatedDate =
    remainingWeeks > 0 ? new Date(nowTime + remainingWeeks * 7 * 24 * 60 * 60 * 1000) : null
  // 목표 자산 진행도는 소수점 한 자리까지 (내림 — 목표에 닿기 전에는 100%가 되지 않는다)
  const progressRatio =
    goalAsset > 0
      ? Math.min(100, Math.max(0, floorPercentToTenth((trackedAsset / goalAsset) * 100)))
      : 0
  const remainingBossIncome = Math.max(expectedIncome - clearedIncome, 0)
  const progressAfterAllBossClear =
    goalAsset > 0
      ? Math.min(
          100,
          Math.max(0, floorPercentToTenth(((trackedAsset + remainingBossIncome) / goalAsset) * 100))
        )
      : 0
  const weeklyCashValue =
    cashPerHundredMillionWon > 0 ? (clearedIncome / 100_000_000) * cashPerHundredMillionWon : 0
  const realizedCashTrend = buildRealizedCashTrend({
    history: uniqueHistory,
    clearedIncome,
    cashPerHundredMillionWon,
    characters,
    bossMap
  })

  return {
    currentDropIncome,
    currentClearedIncome,
    totalSelectedBosses: bossProgress.totalSelectedBosses,
    totalClearedBosses: bossProgress.totalClearedBosses,
    weeklySelectedBosses: bossProgress.weeklySelectedBosses,
    weeklyClearedBosses: bossProgress.weeklyClearedBosses,
    monthlySelectedBosses: bossProgress.monthlySelectedBosses,
    monthlyClearedBosses: bossProgress.monthlyClearedBosses,
    monthlyLockedBosses: bossProgress.monthlyLockedBosses,
    dailySelectedBosses: bossProgress.dailySelectedBosses,
    dailyClearedBosses: bossProgress.dailyClearedBosses,
    weeklyDailyClearedTotalCount: bossProgress.weeklyDailyClearedTotalCount,
    overLimit: crystalLimitGroups.some((group) => group.crystalCount > WORLD_CRYSTAL_LIMIT),
    bossIncomeSinceGoalStart,
    dropIncomeSinceGoalStart,
    ledgerNetSinceGoalStart,
    totalDropIncome,
    trackedAsset,
    remainingAsset,
    averageWeeklyProfit,
    remainingWeeks,
    estimatedDate,
    progressRatio,
    // 두 값의 차이에서 생기는 부동소수점 꼬리(0.30000000000000004 등)를 소수점 한 자리로 정리한다
    progressBoostIfAllDone: Math.max(
      Math.round((progressAfterAllBossClear - progressRatio) * 10) / 10,
      0
    ),
    weeklyCashValue,
    mesoRateTrend: realizedCashTrend,
    realizedCashTrend
  }
}
