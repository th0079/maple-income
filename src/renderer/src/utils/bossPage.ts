import type {
  BossClearTimeRecord,
  BossPartyDay,
  BossPartyMemo,
  BossTemplate,
  Difficulty,
  ResetType,
  WeeklyIncomeBossIncome,
  WeeklyIncomeRecord
} from '@shared/types'
import { ALL_BOSSES, bossKey as toBossKey } from '@shared/bossRegistry'
import { calcCrystalIncome } from '@shared/incomeCalculator'
import { KST_OFFSET_MS, addDaysToDateStr, toWeekKey } from '@shared/kstTime'
import { migrateSeasonBossKey } from '@shared/seasonBossMigration'
import { BOSS_PARTY_DAYS, getPartyDays, normalizePartyTime } from './bossParty'
import { bossClearTimeScope } from './bossClearTime'

const DIFFICULTY_ORDER: Record<Difficulty, number> = {
  이지: 0,
  노멀: 1,
  하드: 2,
  카오스: 3,
  익스트림: 4
}

function splitBossKey(key: string): { name: string; difficulty: Difficulty } {
  const [name, difficulty] = key.split('__')
  return { name: name ?? key, difficulty: (difficulty ?? '노멀') as Difficulty }
}

// ─── 주간 파티 일정표 ─────────────────────────────────────────────────────────

export interface ScheduledParty {
  party: BossPartyMemo
  /** HH:mm (KST, 시각을 넣지 않았으면 null) */
  time: string | null
}

export interface WeeklyPartySchedule {
  days: { day: BossPartyDay; items: ScheduledParty[] }[]
  /** 요일·시각을 모두 넣지 않은 파티 */
  unscheduled: BossPartyMemo[]
}

/**
 * 목~수 요일 칸마다 파티를 시각 순으로 (시각 없는 파티는 아래). 요일 없이 시각만 넣은 파티는
 * 시작 알림처럼 매일 칸에 넣고, 요일·시각이 모두 없으면 따로 모은다
 */
export function buildWeeklyPartySchedule(parties: readonly BossPartyMemo[]): WeeklyPartySchedule {
  const byDay = new Map<BossPartyDay, ScheduledParty[]>(BOSS_PARTY_DAYS.map((day) => [day, []]))
  const unscheduled: BossPartyMemo[] = []
  for (const party of parties) {
    const time = normalizePartyTime(party.time) ?? null
    const days = getPartyDays(party)
    if (days.length === 0 && !time) {
      unscheduled.push(party)
      continue
    }
    for (const day of days.length > 0 ? days : BOSS_PARTY_DAYS) {
      byDay.get(day)?.push({ party, time })
    }
  }
  const byTime = (a: ScheduledParty, b: ScheduledParty): number => {
    if (a.time === b.time) return a.party.title.localeCompare(b.party.title)
    if (a.time === null) return 1
    if (b.time === null) return -1
    return a.time.localeCompare(b.time)
  }
  return {
    days: BOSS_PARTY_DAYS.map((day) => ({ day, items: (byDay.get(day) ?? []).sort(byTime) })),
    unscheduled
  }
}

const KST_WEEKDAY_DAYS: readonly BossPartyDay[] = ['일', '월', '화', '수', '목', '금', '토']

/** 오늘 요일 (KST) */
export function kstPartyDay(nowMs: number): BossPartyDay {
  return KST_WEEKDAY_DAYS[new Date(nowMs + KST_OFFSET_MS).getUTCDay()]
}

// ─── 결정 가격표 ───────────────────────────────────────────────────────────────

export interface BossPriceRow {
  bossKey: string
  name: string
  difficulty: Difficulty
  resetType: ResetType
  price: number
  maxPartySize: number
  /** 고른 인원의 1인 몫 (그 보스의 최대 인원보다 많으면 null) */
  share: number | null
}

/** 주기별 결정 가격표 — 보스를 고르면 그 보스만(null이면 전체), 결정 가격 높은 순 */
export function buildBossPriceRows(
  bossMap: Map<string, BossTemplate>,
  resetType: ResetType,
  partySize: number,
  bossName: string | null,
  maxPartySizeOf: (name: string, difficulty: Difficulty) => number
): BossPriceRow[] {
  const rows: BossPriceRow[] = []
  for (const base of ALL_BOSSES) {
    if (base.resetType !== resetType) continue
    if (bossName !== null && base.name !== bossName) continue
    const key = toBossKey(base.name, base.difficulty)
    const price = bossMap.get(key)?.price ?? base.price
    const maxPartySize = maxPartySizeOf(base.name, base.difficulty)
    rows.push({
      bossKey: key,
      name: base.name,
      difficulty: base.difficulty,
      resetType,
      price,
      maxPartySize,
      share: partySize <= maxPartySize ? calcCrystalIncome(price, partySize) : null
    })
  }
  return rows.sort(
    (a, b) =>
      b.price - a.price ||
      a.name.localeCompare(b.name) ||
      DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty]
  )
}

/** 그 주기에 결정이 있는 보스 이름 (가격표 선택창에서 나머지는 흐리게) */
export function bossNamesInResetType(resetType: ResetType): Set<string> {
  return new Set(ALL_BOSSES.filter((boss) => boss.resetType === resetType).map((boss) => boss.name))
}

// ─── 클리어 타임 추이 ─────────────────────────────────────────────────────────

export interface ClearTimeBossOption {
  bossKey: string
  bossName: string
  difficulty: Difficulty
  count: number
}

/** 기록이 있는 보스 (기록 많은 순) */
export function clearTimeBossOptions(
  records: readonly BossClearTimeRecord[]
): ClearTimeBossOption[] {
  const options = new Map<string, ClearTimeBossOption>()
  for (const record of records) {
    const option = options.get(record.bossKey)
    if (option) option.count += 1
    else {
      options.set(record.bossKey, {
        bossKey: record.bossKey,
        bossName: record.bossName,
        difficulty: record.difficulty,
        count: 1
      })
    }
  }
  return [...options.values()].sort(
    (a, b) => b.count - a.count || a.bossName.localeCompare(b.bossName)
  )
}

/**
 * 고른 보스·난이도 → 그래프에 그릴 보스. 그 난이도 기록이 없으면 그 보스에서 기록이 많은 난이도,
 * 보스에 기록이 없으면(또는 아직 안 골랐으면) 기록이 가장 많은 보스
 */
export function resolveClearTimeSelection(
  options: readonly ClearTimeBossOption[],
  bossName: string | null,
  difficulty: Difficulty | null
): ClearTimeBossOption | null {
  const sameBoss = options.filter((option) => option.bossName === bossName)
  return (
    sameBoss.find((option) => option.difficulty === difficulty) ?? sameBoss[0] ?? options[0] ?? null
  )
}

/** 보스 이름별 기록 수 (선택창 숫자·비활성 판단) */
export function clearTimeCountsByBossName(
  options: readonly ClearTimeBossOption[]
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const option of options) {
    counts.set(option.bossName, (counts.get(option.bossName) ?? 0) + option.count)
  }
  return counts
}

export type ClearTimePoint = { date: string } & Record<string, number | string>

export interface ClearTimeSeries {
  /** worldName: 가장 최근 기록의 월드 (예전 기록에는 없다) */
  characters: { id: string; name: string; worldName?: string }[]
  /** 날짜 오름차순, 캐릭터 id → 그날 가장 빠른 클리어 시간(초) */
  points: ClearTimePoint[]
}

export interface ClearTimeScopeOption {
  /** `size:<인원>` 또는 `party:<id>` (`bossClearTimeScope`) */
  scope: string
  partySize: number
  partyId?: string
  /** 가장 최근 기록에 남은 파티 이름 (화면은 지금 파티 이름을 먼저 쓴다) */
  partyTitle?: string
  count: number
}

/** 한 보스에 기록된 인원·파티 (인원 오름차순, 그 뒤에 파티 — 기록 많은 순) */
export function clearTimeScopeOptions(
  records: readonly BossClearTimeRecord[],
  bossKey: string
): ClearTimeScopeOption[] {
  const options = new Map<string, ClearTimeScopeOption>()
  /** 범위 → 가장 최근 기록 (클리어 날짜·만든 시각) */
  const latestByScope = new Map<string, string>()
  for (const record of records) {
    if (record.bossKey !== bossKey) continue
    const scope = bossClearTimeScope(record)
    const latest = `${record.clearedDate} ${record.createdAt}`
    const option = options.get(scope)
    if (!option) {
      options.set(scope, {
        scope,
        partySize: record.partySize ?? 1,
        ...(record.partyId ? { partyId: record.partyId } : {}),
        ...(record.partyTitle ? { partyTitle: record.partyTitle } : {}),
        count: 1
      })
      latestByScope.set(scope, latest)
      continue
    }
    option.count += 1
    // 파티는 인원·이름이 바뀔 수 있어 가장 최근 기록의 값을 쓴다
    if (latest > (latestByScope.get(scope) ?? '')) {
      latestByScope.set(scope, latest)
      option.partySize = record.partySize ?? 1
      if (record.partyTitle) option.partyTitle = record.partyTitle
    }
  }
  return [...options.values()].sort((a, b) => {
    const aParty = a.partyId ? 1 : 0
    const bParty = b.partyId ? 1 : 0
    if (aParty !== bParty) return aParty - bParty
    if (!aParty) return a.partySize - b.partySize
    return b.count - a.count || a.scope.localeCompare(b.scope)
  })
}

/** 고른 인원 범위가 이 보스에 있으면 그대로, 없으면 기록이 가장 많은 범위 */
export function resolveClearTimeScope(
  options: readonly ClearTimeScopeOption[],
  picked: string | null
): string | null {
  if (picked && options.some((option) => option.scope === picked)) return picked
  let best: ClearTimeScopeOption | null = null
  for (const option of options) {
    if (!best || option.count > best.count) best = option
  }
  return best?.scope ?? null
}

/** 한 보스의 날짜별 클리어 시간 (캐릭터마다 한 줄). scope를 주면 그 인원·파티 기록만 */
export function buildClearTimeSeries(
  records: readonly BossClearTimeRecord[],
  bossKey: string,
  scope?: string | null
): ClearTimeSeries {
  const characters = new Map<string, string>()
  /** 캐릭터마다 가장 최근 기록의 월드 — 월드 리프 뒤에는 새 월드를 쓴다 */
  const worlds = new Map<string, { date: string; name: string }>()
  const byDate = new Map<string, ClearTimePoint>()
  for (const record of records) {
    if (record.bossKey !== bossKey) continue
    if (scope && bossClearTimeScope(record) !== scope) continue
    characters.set(record.characterId, record.characterName)
    if (record.worldName && record.clearedDate > (worlds.get(record.characterId)?.date ?? '')) {
      worlds.set(record.characterId, { date: record.clearedDate, name: record.worldName })
    }
    const point = byDate.get(record.clearedDate) ?? { date: record.clearedDate }
    const current = point[record.characterId]
    if (typeof current !== 'number' || record.clearTimeSeconds < current) {
      point[record.characterId] = record.clearTimeSeconds
    }
    byDate.set(record.clearedDate, point)
  }
  return {
    characters: [...characters].map(([id, name]) => {
      const worldName = worlds.get(id)?.name
      return { id, name, ...(worldName ? { worldName } : {}) }
    }),
    points: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
  }
}

// ─── 보스별 수익 ───────────────────────────────────────────────────────────────

export interface BossIncomeRankRow {
  bossKey: string
  name: string
  difficulty: Difficulty
  clears: number
  /** 결정 금액 합계 (판매 한도 적용 전) */
  income: number
  lastClearedAt: string
}

/** recentWeeks주 전 주차 키 (이번 주 포함, null이면 전체) */
export function rankFromWeekKey(now: Date, recentWeeks: number | null): string | null {
  if (recentWeeks === null) return null
  return addDaysToDateStr(toWeekKey(now), -7 * (recentWeeks - 1))
}

/**
 * 결산 기록과 이번 주 처치로 보스별 결정 합계·처치 수 — 많이 번 순. 이번 주가 이미 결산 기록에 있으면 이번 주 처치는 넣지 않는다
 */
export function buildBossIncomeRanking(
  history: readonly WeeklyIncomeRecord[],
  currentWeekKey: string,
  currentClears: readonly WeeklyIncomeBossIncome[],
  fromWeekKey: string | null
): BossIncomeRankRow[] {
  const rows = new Map<string, BossIncomeRankRow>()
  const add = (clear: WeeklyIncomeBossIncome): void => {
    const normalizedKey = migrateSeasonBossKey(clear.bossKey)
    const row = rows.get(normalizedKey)
    if (row) {
      row.clears += 1
      row.income += clear.income
      if (clear.clearedAt > row.lastClearedAt) row.lastClearedAt = clear.clearedAt
      return
    }
    rows.set(normalizedKey, {
      bossKey: normalizedKey,
      ...splitBossKey(normalizedKey),
      clears: 1,
      income: clear.income,
      lastClearedAt: clear.clearedAt
    })
  }
  const inRange = (weekKey: string): boolean => fromWeekKey === null || weekKey >= fromWeekKey
  for (const record of history) {
    if (!inRange(record.weekKey)) continue
    for (const clear of record.bossIncomes ?? []) add(clear)
  }
  if (inRange(currentWeekKey) && !history.some((record) => record.weekKey === currentWeekKey)) {
    for (const clear of currentClears) add(clear)
  }
  return [...rows.values()].sort((a, b) => b.income - a.income || b.clears - a.clears)
}
