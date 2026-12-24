import type {
  BossTemplate,
  Character,
  DropItem,
  DropRecord,
  LedgerEntry,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  collectWeekClears,
  scopeCrystalIncomeSummary,
  summarizeCrystalIncome,
  type CrystalShareFilter
} from '@shared/crystalIncome'
import { addDaysToDateStr, getWeekKeyFromIso } from '@shared/kstTime'
import { calcExpectedAccountIncome } from './crystalOptimizer'
import { getDropRecordTotal } from './dropAnalytics'
import { getCurrentWeekKey, toKstDateStr } from './resetTracker'

export interface BarData {
  label: string
  subLabel?: string
  crystalIncome: number
  dropIncome: number
  ledgerNet: number
  expectedIncome?: number
  isCurrent?: boolean
}

export interface AggregatedWeekRecord {
  id: string
  weekKey: string
  crystalIncome: number
  monthlyBossIncome?: number
  dropIncome: number
  ledgerNet: number
  isCurrent?: boolean
}

export interface AggregatedMonthRecord {
  crystalIncome: number
  dropIncome: number
  ledgerNet: number
}

function monthDayLabel(dateStr: string): string {
  const [, month, day] = dateStr.split('-').map(Number)
  return `${month}/${day}`
}

/**
 * 목록·차트에서 연도가 바뀌는 항목에만 붙일 연도 (예: '26년'). 앞 항목과 연도가 같으면 빈 문자열이고,
 * 첫 항목(previousKey 없음)은 올해가 아닐 때만 붙인다. 키는 YYYY-로 시작하는 주차/월 키
 */
export function yearChangeMark(
  key: string,
  previousKey?: string,
  currentYear = getCurrentKstYear()
): string {
  const year = Number(key.slice(0, 4))
  if (!year) return ''
  const baseYear = previousKey ? Number(previousKey.slice(0, 4)) : currentYear
  return year === baseYear ? '' : `${String(year).slice(-2)}년`
}

/** 단독으로 보이는 기간이 올해가 아니면 앞에 붙일 연도 (예: '25년 '). 올해면 빈 문자열 */
export function pastYearPrefix(dateKey: string, currentYear?: number): string {
  const mark = yearChangeMark(dateKey, undefined, currentYear)
  return mark ? `${mark} ` : ''
}

/** 현재 KST 연도 (개발 모드 가상 시간 반영) */
function getCurrentKstYear(): number {
  return Number(toKstDateStr().slice(0, 4))
}

/** 주차 날짜 범위 (목~수, KST 날짜). OS 시간대와 무관하게 주차 키의 날짜로 계산한다 */
export function weekRangeLabel(weekKey: string): string {
  return `${monthDayLabel(weekKey)}~${monthDayLabel(addDaysToDateStr(weekKey, 6))}`
}

/** 공백이 포함된 주차 날짜 범위 (예: '10/1 ~ 10/7') */
export function weekDateSpanLabel(weekKey: string): string {
  return `${monthDayLabel(weekKey)} ~ ${monthDayLabel(addDaysToDateStr(weekKey, 6))}`
}

/** 단독 주차 라벨. 올해가 아닌 주차(그 주 목요일 기준)는 앞에 연도를 붙인다 (예: 25년 12/25~12/31) */
export function weekLabel(weekKey: string, currentYear?: number): string {
  return `${pastYearPrefix(weekKey, currentYear)}${weekRangeLabel(weekKey)}`
}

/**
 * 주차가 속한 달의 몇 번째 주차인지 (예: '10월 1주차', '9월 4주차').
 * 올해가 아닌 주차(목요일 기준)는 앞에 연도를 붙인다 (예: '25년 12월 4주차').
 */
export function weekMonthNthLabel(weekKey: string, currentYear?: number): string {
  const [year, month, day] = weekKey.split('-').map(Number)
  if (!year || !month || !day || Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
    return ''
  }

  const firstDay = new Date(Date.UTC(year, month - 1, 1))
  const firstDayOfWeek = firstDay.getUTCDay()
  const offsetToThursday = (4 - firstDayOfWeek + 7) % 7
  const firstThursdayDate = 1 + offsetToThursday

  const weekNumber = Math.floor((day - firstThursdayDate) / 7) + 1
  const yearPrefix = pastYearPrefix(weekKey, currentYear)

  return `${yearPrefix}${month}월 ${weekNumber}주차`
}

/** 목록용 주차 라벨. 보이는 순서상 앞 항목과 연도가 바뀌는 주차에만 연도를 붙인다 (예: 26년 1/1~1/7) */
export function weekListLabel(
  weekKey: string,
  previousWeekKey?: string,
  currentYear?: number
): string {
  const mark = yearChangeMark(weekKey, previousWeekKey, currentYear)
  return `${mark ? `${mark} ` : ''}${weekRangeLabel(weekKey)}`
}

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']
const DAY_MS = 24 * 60 * 60 * 1000

/** KST 날짜 라벨 (예: 10/1 (목)). OS 시간대와 무관하게 날짜 문자열로 요일을 구한다 */
export function dayWithWeekdayLabel(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const weekday = WEEKDAY_LABELS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  return `${monthDayLabel(dateStr)} (${weekday})`
}

/** 드롭을 등록한 시각을 KST "M/D (요일) HH:mm"으로 (잘못된 값이면 빈 문자열) */
export function recordedAtLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${dayWithWeekdayLabel(toKstDateStr(date))} ${pad(kst.getUTCHours())}:${pad(kst.getUTCMinutes())}`
}

/**
 * 드롭을 기록할 수 있는 날짜 (KST YYYY-MM-DD, 오래된 순). 주차의 목~수 중 오늘 이후는 뺀다.
 * 주차 전체가 오늘 이후라 남는 날이 없으면 (개발 모드 가상 시간 등) 주차 7일을 그대로 쓴다
 */
export function getDropRecordDateOptions(weekKey: string, todayKst: string): string[] {
  const weekDates = Array.from({ length: 7 }, (_, index) => addDaysToDateStr(weekKey, index))
  const recordable = weekDates.filter((dateStr) => dateStr <= todayKst)
  return recordable.length > 0 ? recordable : weekDates
}

/**
 * 고른 날짜의 드롭 기록 시각. 오늘(이후)이면 지금 시각을 그 날짜로 옮겨(KST 시:분 유지) 같은 날 기록끼리 등록 순서를 지키고,
 * 지난 날짜면 그날 KST 23:59. KST는 일광 절약 시간이 없어 하루 단위로 옮겨도 시:분이 바뀌지 않는다
 */
export function toDropRecordedAt(dateStr: string, now: Date): string {
  // 지난 날짜는 그날이 지난 뒤에 등록한 것이므로 그날의 마지막 시각(KST 23:59)으로 둔다 —
  // 지금 시:분을 옮기면 자정 넘어 등록한 기록이 그날 가장 이른 시각이 된다
  if (dateStr < toKstDateStr(now)) {
    return new Date(Date.parse(`${dateStr}T23:59:00+09:00`)).toISOString()
  }
  const todayStartMs = Date.parse(`${toKstDateStr(now)}T00:00:00+09:00`)
  const dateStartMs = Date.parse(`${dateStr}T00:00:00+09:00`)
  const dayOffset = Math.round((todayStartMs - dateStartMs) / DAY_MS)
  return new Date(now.getTime() - dayOffset * DAY_MS).toISOString()
}

/** 주차가 속한 달 (그 주 목요일의 KST 연-월) */
export function getMonthKey(weekKey: string): string {
  return weekKey.slice(0, 7)
}

export function getKstMonthFromIso(isoDate: string): string {
  try {
    const clean = isoDate.split('#')[0]
    const d = new Date(clean)
    if (Number.isNaN(d.getTime())) return isoDate.slice(0, 7)
    const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000)
    return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(2, '0')}`
  } catch {
    return isoDate.slice(0, 7)
  }
}

/** 목록·차트용 짧은 월 라벨. 보이는 순서상 앞 항목과 연도가 바뀌는 달에만 연도를 붙인다 (예: 26년 1월) */
export function monthListLabel(
  monthKey: string,
  previousMonthKey?: string,
  currentYear?: number
): string {
  const [, month] = monthKey.split('-')
  const mark = yearChangeMark(monthKey, previousMonthKey, currentYear)
  return `${mark ? `${mark} ` : ''}${Number(month)}월`
}

export function monthLabelFull(monthKey: string): string {
  const [year, month] = monthKey.split('-')
  return `${year}년 ${Number(month)}월`
}

export function monthRangeLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month || Number.isNaN(year) || Number.isNaN(month)) {
    return ''
  }
  const firstDay = new Date(year, month - 1, 1)
  const lastDay = new Date(year, month, 0)
  if (Number.isNaN(firstDay.getTime()) || Number.isNaN(lastDay.getTime())) {
    return ''
  }

  const firstThursday = new Date(firstDay)
  let count = 0
  while (firstThursday.getDay() !== 4 && count < 7) {
    firstThursday.setDate(firstThursday.getDate() + 1)
    count++
  }

  const lastThursday = new Date(lastDay)
  count = 0
  while (lastThursday.getDay() !== 4 && count < 7) {
    lastThursday.setDate(lastThursday.getDate() - 1)
    count++
  }

  const lastWeekEnd = new Date(lastThursday)
  lastWeekEnd.setDate(lastWeekEnd.getDate() + 6)

  return `${firstThursday.getMonth() + 1}/${firstThursday.getDate()}~${lastWeekEnd.getMonth() + 1}/${lastWeekEnd.getDate()}`
}

/** 현재 주차 기준 상대 표기 (이번 주 / 지난 주 / N주 전) */
export function getRelativeWeekLabel(currentWeekKey: string, targetWeekKey: string): string {
  const { startMs: currentStartMs } = getWeekRangeMs(currentWeekKey)
  const { startMs: targetStartMs } = getWeekRangeMs(targetWeekKey)
  const weekMs = 7 * 24 * 60 * 60 * 1000
  const diffWeeks = Math.round((currentStartMs - targetStartMs) / weekMs)

  if (diffWeeks <= 0) return '이번 주'
  if (diffWeeks === 1) return '지난 주'
  return `${diffWeeks}주 전`
}

/** 현재 달 기준 상대 표기 (이번달 / N개월 전) */
export function getRelativeMonthLabel(currentMonthKey: string, targetMonthKey: string): string {
  const [currentYear, currentMonth] = currentMonthKey.split('-').map(Number)
  const [targetYear, targetMonth] = targetMonthKey.split('-').map(Number)
  const diffMonths = (currentYear - targetYear) * 12 + (currentMonth - targetMonth)

  if (diffMonths <= 0) return '이번달'
  return `${diffMonths}개월 전`
}

export function getWeekRangeMs(weekKey: string): { startMs: number; endMs: number } {
  const start = new Date(`${weekKey}T00:00:00+09:00`)
  if (Number.isNaN(start.getTime())) {
    const fallback = new Date(`${getCurrentWeekKey()}T00:00:00+09:00`)
    return { startMs: fallback.getTime(), endMs: fallback.getTime() + 7 * 24 * 60 * 60 * 1000 }
  }
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000)
  return { startMs: start.getTime(), endMs: end.getTime() }
}

/** 시각이 속한 주차 키. 비어 있거나 해석할 수 없으면 이번 주 */
export function getWeekKeyFromDate(date: string): string {
  if (!date) return getCurrentWeekKey()
  return getWeekKeyFromIso(date) || getCurrentWeekKey()
}

export function getLedgerNetByRange(
  entries: LedgerEntry[],
  startMs: number,
  endMs: number
): number {
  return entries.reduce((sum, entry) => {
    const entryTime = new Date(entry.date).getTime()
    if (entryTime < startMs || entryTime >= endMs) return sum
    return sum + (entry.type === 'income' ? entry.amount : -entry.amount)
  }, 0)
}

export interface IncomePageSummaryInput {
  items: DropItem[]
  records: DropRecord[]
  incomeHistory: WeeklyIncomeRecord[]
  characters: Character[]
  /** characters가 일부(월드 보기)일 때 모든 캐릭터 — 결정 판매 한도(메이플 ID당 90개)는 pool로 적용한다 */
  poolCharacters?: Character[]
  /** 월드 보기에 드는 결정 몫 (useWorldScope의 includeShare, 없으면 characters의 모든 몫) */
  includeShare?: CrystalShareFilter
  entries: LedgerEntry[]
  currentCrystalIncome: number
  /** 시즌 보스 가격을 반영한 보스 맵 (useBossMap) */
  bossMap: Map<string, BossTemplate>
}

export interface IncomePageSummary {
  currentWeekKey: string
  currentDropIncome: number
  expectedIncome: number
  allWeeks: AggregatedWeekRecord[]
  monthlyMap: Map<string, AggregatedMonthRecord>
  allMonthKeys: string[]
  weekChartData: BarData[]
  monthChartData: BarData[]
}

export function buildIncomePageSummary({
  items,
  records,
  incomeHistory,
  characters,
  poolCharacters,
  includeShare,
  entries,
  currentCrystalIncome,
  bossMap
}: IncomePageSummaryInput): IncomePageSummary {
  const currentWeekKey = getCurrentWeekKey()
  const characterIds = new Set(characters.map((character) => character.id))
  const historicalWeekKeys = new Set(incomeHistory.map((record) => record.weekKey))
  const currentDropIncome = records
    .filter((record) => record.weekKey === currentWeekKey)
    .reduce((sum, record) => {
      const item = items.find((dropItem) => dropItem.id === record.dropItemId)
      return sum + getDropRecordTotal(record, item)
    }, 0)
  const expectedIncome = calcExpectedAccountIncome(
    characters,
    bossMap,
    poolCharacters,
    includeShare
  )
  const weekMap = new Map<string, AggregatedWeekRecord>()
  const monthlyBossIncomeByMonth = new Map<string, number>()

  for (const record of records) {
    if (record.weekKey !== currentWeekKey && historicalWeekKeys.has(record.weekKey)) {
      continue
    }
    const item = items.find((dropItem) => dropItem.id === record.dropItemId)
    const previous = weekMap.get(record.weekKey) ?? {
      id: record.weekKey,
      weekKey: record.weekKey,
      crystalIncome: 0,
      dropIncome: 0,
      ledgerNet: 0
    }
    weekMap.set(record.weekKey, {
      ...previous,
      dropIncome: previous.dropIncome + getDropRecordTotal(record, item)
    })
  }

  // 이번 주 보스 수익은 실시간 수익·주간 결산과 같은 공용 규칙(@shared/crystalIncome)으로 구한다
  // 월드 보기면 판매 한도는 모든 월드 캐릭터로 적용하고 이 월드 몫만 남긴다
  const weekBossSummary = summarizeCrystalIncome(
    collectWeekClears(poolCharacters ?? characters, bossMap, currentWeekKey)
  )
  const currentBossSummary = poolCharacters
    ? scopeCrystalIncomeSummary(weekBossSummary, includeShare ?? ((id) => characterIds.has(id)))
    : weekBossSummary
  if (currentBossSummary.characters.length > 0) {
    const previous = weekMap.get(currentWeekKey) ?? {
      weekKey: currentWeekKey,
      id: currentWeekKey,
      crystalIncome: 0,
      dropIncome: 0,
      ledgerNet: 0
    }
    weekMap.set(currentWeekKey, {
      ...previous,
      crystalIncome: currentBossSummary.total,
      monthlyBossIncome:
        currentBossSummary.monthly > 0 ? currentBossSummary.monthly : previous.monthlyBossIncome
    })
    if (currentBossSummary.monthly > 0) {
      const monthKey = getMonthKey(currentWeekKey)
      monthlyBossIncomeByMonth.set(
        monthKey,
        (monthlyBossIncomeByMonth.get(monthKey) ?? 0) + currentBossSummary.monthly
      )
    }
  }

  for (const entry of entries) {
    const weekKey = getWeekKeyFromDate(entry.date)
    const previous = weekMap.get(weekKey) ?? {
      weekKey,
      id: weekKey,
      crystalIncome: 0,
      dropIncome: 0,
      ledgerNet: 0
    }
    weekMap.set(weekKey, {
      ...previous,
      ledgerNet: previous.ledgerNet + (entry.type === 'income' ? entry.amount : -entry.amount)
    })
  }

  for (const historyRecord of incomeHistory) {
    if (historyRecord.weekKey === currentWeekKey) continue
    const historyLedgerNet = historyRecord.ledgerNet ?? 0
    if (
      historyRecord.crystalIncome === 0 &&
      historyRecord.dropIncome === 0 &&
      historyLedgerNet === 0
    )
      continue

    const previous = weekMap.get(historyRecord.weekKey) ?? {
      weekKey: historyRecord.weekKey,
      id: historyRecord.weekKey,
      crystalIncome: 0,
      dropIncome: 0,
      ledgerNet: 0
    }

    weekMap.set(historyRecord.weekKey, {
      ...previous,
      crystalIncome: historyRecord.crystalIncome,
      monthlyBossIncome: historyRecord.monthlyBossIncome ?? previous.monthlyBossIncome,
      dropIncome: previous.dropIncome + historyRecord.dropIncome,
      // 가계부 항목은 지우지 않는 한 계속 남으므로 결산한 주도 실시간 합계를 쓴다 (0이어도 — 그 주 항목을 모두
      // 지웠으면 0이 맞다. 결산 당시 값을 쓰면 지운 항목이 계속 보였다)
      ledgerNet: previous.ledgerNet
    })

    if (historyRecord.bossIncomes && historyRecord.bossIncomes.length > 0) {
      for (const bossIncome of historyRecord.bossIncomes) {
        if (bossIncome.resetType !== 'monthly') continue
        const monthKey = getMonthKey(historyRecord.weekKey)
        monthlyBossIncomeByMonth.set(
          monthKey,
          (monthlyBossIncomeByMonth.get(monthKey) ?? 0) + bossIncome.income
        )
      }
    } else if (historyRecord.monthlyBossIncome && historyRecord.monthlyBossIncome > 0) {
      const monthKey = getMonthKey(historyRecord.weekKey)
      monthlyBossIncomeByMonth.set(
        monthKey,
        (monthlyBossIncomeByMonth.get(monthKey) ?? 0) + historyRecord.monthlyBossIncome
      )
    }
  }

  const currentWeekRange = getWeekRangeMs(currentWeekKey)
  const currentWeekData = weekMap.get(currentWeekKey) ?? {
    weekKey: currentWeekKey,
    id: currentWeekKey,
    crystalIncome: 0,
    dropIncome: 0,
    ledgerNet: 0
  }
  weekMap.set(currentWeekKey, {
    ...currentWeekData,
    crystalIncome: currentCrystalIncome,
    monthlyBossIncome: currentWeekData.monthlyBossIncome ?? 0,
    dropIncome: currentDropIncome,
    ledgerNet: getLedgerNetByRange(entries, currentWeekRange.startMs, currentWeekRange.endMs),
    isCurrent: true
  })

  const allWeeks = Array.from(weekMap.values()).sort((left, right) =>
    right.weekKey.localeCompare(left.weekKey)
  )
  const monthlyMap = new Map<string, AggregatedMonthRecord>()
  for (const weekRecord of allWeeks) {
    const monthKey = getMonthKey(weekRecord.weekKey)
    const previous = monthlyMap.get(monthKey) ?? { crystalIncome: 0, dropIncome: 0, ledgerNet: 0 }
    monthlyMap.set(monthKey, {
      crystalIncome:
        previous.crystalIncome + weekRecord.crystalIncome - (weekRecord.monthlyBossIncome ?? 0),
      dropIncome: previous.dropIncome + weekRecord.dropIncome,
      ledgerNet: previous.ledgerNet + weekRecord.ledgerNet
    })
  }

  for (const [monthKey, monthlyBossIncome] of monthlyBossIncomeByMonth) {
    const previous = monthlyMap.get(monthKey) ?? { crystalIncome: 0, dropIncome: 0, ledgerNet: 0 }
    monthlyMap.set(monthKey, {
      ...previous,
      crystalIncome: previous.crystalIncome + monthlyBossIncome
    })
  }

  const currentMonthKey = getMonthKey(currentWeekKey)
  // 월 이동(월간 요약·월별 수익 상세·드롭 기록)은 기록이 있는 모든 달을 쓰고, 월간 차트만 최근 6개월로 자른다
  const allMonthKeys = [...monthlyMap.keys()].sort()
  const monthChartData = allMonthKeys.slice(-6).map((monthKey, index, chartMonths) => {
    const monthData = monthlyMap.get(monthKey) ?? { crystalIncome: 0, dropIncome: 0, ledgerNet: 0 }
    return {
      label: monthListLabel(monthKey, chartMonths[index - 1]),
      subLabel: monthRangeLabel(monthKey),
      crystalIncome: monthData.crystalIncome,
      dropIncome: monthData.dropIncome,
      ledgerNet: monthData.ledgerNet,
      isCurrent: monthKey === currentMonthKey,
      expectedIncome: monthKey === currentMonthKey ? expectedIncome : undefined
    }
  })
  const weekChartData = [...allWeeks]
    .slice(0, 8)
    .reverse()
    .map((weekRecord, index, chartWeeks) => ({
      label: weekListLabel(weekRecord.weekKey, chartWeeks[index - 1]?.weekKey),
      crystalIncome: weekRecord.crystalIncome,
      dropIncome: weekRecord.dropIncome,
      ledgerNet: weekRecord.ledgerNet,
      expectedIncome: weekRecord.isCurrent ? expectedIncome : undefined,
      isCurrent: weekRecord.isCurrent
    }))

  return {
    currentWeekKey,
    currentDropIncome,
    expectedIncome,
    allWeeks,
    monthlyMap,
    allMonthKeys,
    weekChartData,
    monthChartData
  }
}
