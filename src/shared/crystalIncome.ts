/**
 * 보스 결정 수익 규칙 (Main 주간 결산과 Renderer 실시간 수익이 함께 쓴다).
 *
 * 1. collectWeekClears: 캐릭터들의 보스 기록에서 한 주차의 처치 목록을 뽑는다.
 * 2. summarizeCrystalIncome: 처치 목록에 판매 한도(캐릭터당 주간 12개 → 한도 묶음당 90개)를 적용해 합계를 낸다.
 *    90개 한도는 같은 묶음(crystalLimitKey) 캐릭터끼리 나눠 쓰고, 묶음마다 따로 적용한다 —
 *    2026-11-19 주차부터 메이플 ID 기준(챌린저스·스페셜 월드는 따로), 그 전 주차는 월드 기준.
 *
 * 규칙을 바꿀 때는 이 파일만 고친다. 결산(weeklyReset), 실시간 수익(crystalOptimizer),
 * 수익 현황(incomePage), 목표 달성률(dashboard)이 모두 이 결과를 쓴다.
 */

import type {
  BossTemplate,
  Character,
  CharacterBossEntry,
  WeeklyIncomeBossIncome,
  WeeklyIncomeCharacterIncome
} from './types'
import { CHARACTER_CRYSTAL_LIMIT, WORLD_CRYSTAL_LIMIT, calcCrystalIncome } from './incomeCalculator'
import { isManualMonthlyLock, stripLockSuffix } from './bossLock'
import { isSeasonBossOver } from './bossRegistry'
import { getWeekKeyFromIso, toKstDateStr } from './kstTime'

export interface CollectWeekClearsOptions {
  /** 이 조건을 만족하는 처치만 센다 (예: 목표 시작 이후) */
  includeClear?: (clear: WeeklyIncomeBossIncome) => boolean
}

/**
 * 주간·월간·시즌 보스의 해당 주차 처치 시각.
 * 초기화 전에 옮겨 둔 pendingWeeklySnapshotClearedAt과 현재 clearedAt을 함께 보고, 같은 시각은 한 번만 센다.
 * 수동 잠금은 처치가 아니므로 빼고, 자동 잠금(실제 처치 시각 + #locked)은 처치로 센다.
 */
export function getWeekClearedAts(
  entry: Pick<CharacterBossEntry, 'clearedAt' | 'pendingWeeklySnapshotClearedAt'>,
  weekKey: string
): string[] {
  const seen = new Set<string>()
  const clearedAts: string[] = []
  for (const value of [entry.pendingWeeklySnapshotClearedAt, entry.clearedAt]) {
    if (typeof value !== 'string' || value.length === 0 || isManualMonthlyLock(value)) continue
    const instant = stripLockSuffix(value)
    if (seen.has(instant) || getWeekKeyFromIso(value) !== weekKey) continue
    seen.add(instant)
    clearedAts.push(value)
  }
  return clearedAts
}

/**
 * 일간 보스의 해당 주차 처치 날짜 (KST YYYY-MM-DD, 날짜별 한 번).
 * weeklyDailyClearedDates에 더해, 날짜 목록이 없던 예전 형식의 clearedAt도 센다.
 */
export function getWeekDailyClearDates(
  entry: Pick<CharacterBossEntry, 'clearedAt' | 'clearState' | 'weeklyDailyClearedDates'>,
  weekKey: string
): string[] {
  const dates = new Set<string>()
  if (Array.isArray(entry.weeklyDailyClearedDates)) {
    for (const date of entry.weeklyDailyClearedDates) {
      if (getWeekKeyFromIso(date) === weekKey) dates.add(date)
    }
  }
  if (entry.clearedAt && (entry.clearState === 'cleared' || !entry.clearState)) {
    const clearedAt = new Date(stripLockSuffix(entry.clearedAt))
    if (!Number.isNaN(clearedAt.getTime())) {
      const date = toKstDateStr(clearedAt)
      if (getWeekKeyFromIso(date) === weekKey) dates.add(date)
    }
  }
  return Array.from(dates)
}

/**
 * 결정 판매 한도를 나누는 월드 이름. 월드를 모르는 캐릭터(직접 입력 등)는 빈 문자열 — 그런 캐릭터끼리 한 묶음
 */
export function crystalWorldKey(worldName: string | null | undefined): string {
  return typeof worldName === 'string' ? worldName.trim() : ''
}

/**
 * 결정 판매 한도가 월드당 90개에서 메이플 ID당 90개로 바뀐 주차 (2026-11-19 목 업데이트,
 * 테스트월드 패치노트 2026-11-12 「강렬한 힘의 결정 개편」 — 그 주 0시 이후 점검 전 판매량도 새 기준)
 */
export const MAPLE_ID_CRYSTAL_LIMIT_WEEK = '2026-11-19'

/** 메이플 ID 한도와 따로 세는 월드 (챌린저스·챌린저스2~4·스페셜) — 메이플 ID 안에서 월드마다 따로 */
function isSeparateCrystalLimitWorld(worldName: string): boolean {
  return worldName.startsWith('챌린저스') || worldName.startsWith('스페셜')
}

/**
 * 결정 판매 한도(90개)를 함께 쓰는 묶음 키. weekKey는 그 처치가 속한 주차(YYYY-MM-DD 목요일).
 * - 2026-11-19 이전 주차이거나 메이플 ID를 모르는 캐릭터: 월드
 * - 챌린저스·스페셜 월드: 메이플 ID + 월드
 * - 그 밖(에오스·핼리오스 포함 일반 월드): 메이플 ID
 */
export function crystalLimitKey(
  worldName: string | null | undefined,
  mapleIdGroup: string | null | undefined,
  weekKey: string
): string {
  const world = crystalWorldKey(worldName)
  const group = typeof mapleIdGroup === 'string' ? mapleIdGroup.trim() : ''
  if (!group || weekKey < MAPLE_ID_CRYSTAL_LIMIT_WEEK) return `world:${world}`
  return isSeparateCrystalLimitWorld(world) ? `maple:${group}|world:${world}` : `maple:${group}`
}

/**
 * 한도 묶음 키의 메이플 ID 묶음과 따로 세는 월드 (crystalLimitKey의 거꾸로).
 * 월드 묶음(`world:`)이면 null — 메이플 ID 이름을 붙일 수 없다
 */
export function parseCrystalLimitKey(
  key: string
): { mapleIdGroup: string; separateWorld: string | null } | null {
  if (!key.startsWith('maple:')) return null
  const rest = key.slice('maple:'.length)
  const index = rest.indexOf('|world:')
  return index < 0
    ? { mapleIdGroup: rest, separateWorld: null }
    : { mapleIdGroup: rest.slice(0, index), separateWorld: rest.slice(index + '|world:'.length) }
}

/**
 * 시즌 보스 보상은 명의당 주 1회다 — 같은 시즌 보스 처치가 여럿이면 가장 비싼 하나(같으면 앞선 처치)만
 * 수익을 남기고 나머지는 0으로 바꾼다
 */
function keepOneSeasonalReward(
  seasonal: { bossName: string; clear: WeeklyIncomeBossIncome }[]
): void {
  const best = new Map<string, WeeklyIncomeBossIncome>()
  for (const { bossName, clear } of seasonal) {
    const current = best.get(bossName)
    if (!current || clear.income > current.income) best.set(bossName, clear)
  }
  for (const { bossName, clear } of seasonal) {
    if (best.get(bossName) !== clear) clear.income = 0
  }
}

/**
 * 한 주차의 보스 처치 목록. 일간 보스는 날짜마다 `YYYY-MM-DDT00:00:00+09:00` 처치 하나로 센다.
 * 시즌 보스는 명의당 주 1회만 수익으로 세고, 그 주차에 이미 끝난 시즌이면 보상이 없다 —
 * 두 경우 모두 처치 기록은 남기고 수익만 0으로 둔다
 */
export function collectWeekClears(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  weekKey: string,
  options: CollectWeekClearsOptions = {}
): WeeklyIncomeBossIncome[] {
  const clears: WeeklyIncomeBossIncome[] = []
  const seasonal: { bossName: string; clear: WeeklyIncomeBossIncome }[] = []

  for (const character of characters) {
    for (const entry of character.bosses) {
      const template = bossMap.get(entry.bossKey)
      if (!template) continue

      const partySize = entry.partySize ?? 1
      const isOver = template.resetType === 'seasonal' && isSeasonBossOver(template.name, weekKey)
      const income = isOver ? 0 : calcCrystalIncome(template.price, partySize)
      const clearedAts =
        template.resetType === 'daily'
          ? getWeekDailyClearDates(entry, weekKey).map((date) => `${date}T00:00:00+09:00`)
          : getWeekClearedAts(entry, weekKey)

      for (const clearedAt of clearedAts) {
        const worldName = crystalWorldKey(character.worldName)
        const mapleIdGroup = character.mapleIdGroup?.trim()
        const clear: WeeklyIncomeBossIncome = {
          characterId: character.id,
          characterName: character.name,
          ...(worldName ? { worldName } : {}),
          ...(mapleIdGroup ? { mapleIdGroup } : {}),
          bossKey: entry.bossKey,
          resetType: template.resetType,
          clearedAt,
          income,
          partySize
        }
        clears.push(clear)
        if (template.resetType === 'seasonal') seasonal.push({ bossName: template.name, clear })
      }
    }
  }
  keepOneSeasonalReward(seasonal)

  return options.includeClear ? clears.filter(options.includeClear) : clears
}

export interface LimitedCrystal {
  income: number
  type: 'weekly' | 'monthly' | 'daily'
  /** 어느 캐릭터의 결정인지 (월드 한도로 빠진 금액을 캐릭터별로 나눌 때 쓴다) */
  characterId?: string
  /** 어느 보스의 결정인지 (한도에서 빠진 보스를 캐릭터 카드에 표시할 때 쓴다) */
  bossKey?: string
}

/** 결정 종류별 금액 */
export interface CrystalAmounts {
  weekly: number
  monthly: number
  daily: number
}

/**
 * 한도 묶음(crystalLimitKey) 하나의 판매 한도(90개)에 드는 결정 — 가격이 높은 결정부터 고른다.
 * 후보는 같은 묶음 캐릭터의 결정만 넣는다.
 * 시즌 보스 결정은 한도와 무관하므로 후보에 넣지 않는다. 가격이 같으면 먼저 들어온 후보가 남는다.
 */
export function selectWorldCrystals(candidates: LimitedCrystal[]): LimitedCrystal[] {
  return [...candidates].sort((a, b) => b.income - a.income).slice(0, WORLD_CRYSTAL_LIMIT)
}

/** 한도 묶음 하나의 판매 한도(90개)를 적용한 종류별 합계 */
export function applyWorldCrystalLimit(candidates: LimitedCrystal[]): CrystalAmounts {
  const totals = { weekly: 0, monthly: 0, daily: 0 }
  for (const crystal of selectWorldCrystals(candidates)) totals[crystal.type] += crystal.income
  return totals
}

/**
 * 판매 한도로 판매 수익에서 빠진 금액을 캐릭터별로 나눈다 (후보에 characterId가 있어야 한다).
 * 같은 한도 묶음 캐릭터끼리 90개를 나눠 쓰므로, 가격이 낮은 결정을 가진 캐릭터의 몫이 먼저 빠진다.
 */
export function getWorldLimitExclusions(candidates: LimitedCrystal[]): Map<string, CrystalAmounts> {
  const excluded = new Map<string, CrystalAmounts>()
  const selected = new Set(selectWorldCrystals(candidates))
  for (const crystal of candidates) {
    if (selected.has(crystal) || !crystal.characterId) continue
    let amounts = excluded.get(crystal.characterId)
    if (!amounts) {
      amounts = { weekly: 0, monthly: 0, daily: 0 }
      excluded.set(crystal.characterId, amounts)
    }
    amounts[crystal.type] += crystal.income
  }
  return excluded
}

/**
 * 판매 한도로 빠진 결정의 보스를 캐릭터별로 모은다 (후보에 characterId·bossKey가 있어야 한다, 처음 나온 순서·중복 없음).
 * 캐릭터 카드에서 이번 주에 잡아도 팔 수 없는 보스를 표시할 때 쓴다
 */
export function getLimitExcludedBossKeys(candidates: LimitedCrystal[]): Map<string, string[]> {
  const excluded = new Map<string, string[]>()
  const selected = new Set(selectWorldCrystals(candidates))
  for (const crystal of candidates) {
    if (selected.has(crystal) || !crystal.characterId || !crystal.bossKey) continue
    const keys = excluded.get(crystal.characterId) ?? []
    if (!keys.includes(crystal.bossKey)) keys.push(crystal.bossKey)
    excluded.set(crystal.characterId, keys)
  }
  return excluded
}

export interface CharacterCrystalIncome {
  characterId: string
  characterName: string
  /** 월드 (모르면 빈 문자열) */
  worldName: string
  /** 주간 보스 (캐릭터당 상위 12개) */
  weekly: number
  seasonal: number
  monthly: number
  daily: number
  /** 캐릭터 합계 (판매 한도 90개 적용 전) */
  total: number
  /** 판매 한도 90개로 판매 수익에서 빠진 금액 (같은 한도 묶음 캐릭터들보다 싼 결정부터 빠진다) */
  excludedByWorldLimit: CrystalAmounts
  /** 판매 한도 90개로 결정이 빠진 보스 (처음 나온 순서) */
  limitExcludedBossKeys: string[]
  /** 한도 적용 전 처치 수 */
  weeklyCount: number
  seasonalCount: number
  monthlyCount: number
  dailyCount: number
}

/** 월드 하나의 결정 수익 (판매 한도 90개 적용 후 — 한도 묶음이 여러 월드에 걸치면 그 묶음에서 고른 결정 중 이 월드 몫) */
export interface WorldCrystalIncome {
  /** 월드 이름 (모르면 빈 문자열) */
  worldName: string
  weekly: number
  seasonal: number
  monthly: number
  daily: number
  total: number
  /** 판매 후보 결정 수 — 주간 보스는 캐릭터당 12개까지만, 월간·일간은 처치한 만큼 (시즌 제외) */
  crystalCount: number
}

/** 판매 한도 묶음 하나 (crystalLimitKey) */
export interface CrystalLimitGroup {
  key: string
  /** 묶음에 든 월드 (처음 나온 순서, 모르는 월드는 빈 문자열) */
  worldNames: string[]
  /** 묶음에 든 처치가 있는 캐릭터 (처음 나온 순서) */
  characterIds: string[]
  /**
   * 판매 후보 결정 수 — 대시보드 "주간 결정 제한" x / 90. 90을 넘으면 넘은 만큼 싼 결정이 수익에서 빠진다
   */
  crystalCount: number
}

export interface CrystalIncomeSummary {
  /** 한도 묶음별 한도 적용 후 합계 */
  weekly: number
  seasonal: number
  monthly: number
  daily: number
  total: number
  /** 처치가 있는 캐릭터만, 처음 나온 순서대로 */
  characters: CharacterCrystalIncome[]
  /** 처치가 있는 월드만, 처음 나온 순서대로 */
  worlds: WorldCrystalIncome[]
  /** 처치가 있는 한도 묶음만, 처음 나온 순서대로 */
  limitGroups: CrystalLimitGroup[]
}

export function summarizeCrystalIncome(clears: WeeklyIncomeBossIncome[]): CrystalIncomeSummary {
  interface CharacterCrystals {
    income: CharacterCrystalIncome
    weeklyCrystals: { income: number; bossKey: string }[]
    // 일간·월간 결정은 처치 순서대로 후보에 넣는다 (가격이 같을 때 한도 경계 판정 순서 유지)
    candidates: LimitedCrystal[]
  }

  const byCharacter = new Map<string, CharacterCrystals>()
  // 캐릭터의 한도 묶음은 처음 나온 처치로 정한다 (한 요약은 한 주차의 처치만 받는다)
  const limitKeyById = new Map<string, string>()
  for (const clear of clears) {
    let crystals = byCharacter.get(clear.characterId)
    if (!crystals) {
      limitKeyById.set(
        clear.characterId,
        crystalLimitKey(clear.worldName, clear.mapleIdGroup, getWeekKeyFromIso(clear.clearedAt))
      )
      crystals = {
        income: {
          characterId: clear.characterId,
          characterName: clear.characterName,
          worldName: crystalWorldKey(clear.worldName),
          weekly: 0,
          seasonal: 0,
          monthly: 0,
          daily: 0,
          total: 0,
          excludedByWorldLimit: { weekly: 0, monthly: 0, daily: 0 },
          limitExcludedBossKeys: [],
          weeklyCount: 0,
          seasonalCount: 0,
          monthlyCount: 0,
          dailyCount: 0
        },
        weeklyCrystals: [],
        candidates: []
      }
      byCharacter.set(clear.characterId, crystals)
    }

    const { income } = crystals
    if (clear.resetType === 'weekly') {
      crystals.weeklyCrystals.push({ income: clear.income, bossKey: clear.bossKey })
      income.weeklyCount++
    } else if (clear.resetType === 'seasonal') {
      income.seasonal += clear.income
      income.seasonalCount++
    } else if (clear.resetType === 'monthly') {
      income.monthly += clear.income
      income.monthlyCount++
      crystals.candidates.push({
        income: clear.income,
        type: 'monthly',
        characterId: clear.characterId,
        bossKey: clear.bossKey
      })
    } else {
      income.daily += clear.income
      income.dailyCount++
      crystals.candidates.push({
        income: clear.income,
        type: 'daily',
        characterId: clear.characterId,
        bossKey: clear.bossKey
      })
    }
  }

  interface LimitGroupCrystals {
    candidates: LimitedCrystal[]
    worldNames: string[]
    characterIds: string[]
  }
  const byGroup = new Map<string, LimitGroupCrystals>()
  const byWorld = new Map<string, WorldCrystalIncome>()
  const characters: CharacterCrystalIncome[] = []

  for (const crystals of byCharacter.values()) {
    const topWeekly = [...crystals.weeklyCrystals]
      .sort((a, b) => b.income - a.income)
      .slice(0, CHARACTER_CRYSTAL_LIMIT)
    const { income } = crystals
    income.weekly = topWeekly.reduce((sum, crystal) => sum + crystal.income, 0)
    income.total = income.weekly + income.seasonal + income.monthly + income.daily
    characters.push(income)

    const candidates: LimitedCrystal[] = [
      ...crystals.candidates,
      ...topWeekly.map((crystal) => ({
        income: crystal.income,
        type: 'weekly' as const,
        characterId: income.characterId,
        bossKey: crystal.bossKey
      }))
    ]

    let world = byWorld.get(income.worldName)
    if (!world) {
      world = {
        worldName: income.worldName,
        weekly: 0,
        seasonal: 0,
        monthly: 0,
        daily: 0,
        total: 0,
        crystalCount: 0
      }
      byWorld.set(income.worldName, world)
    }
    world.seasonal += income.seasonal
    world.crystalCount += candidates.length

    const key = limitKeyById.get(income.characterId) ?? `world:${income.worldName}`
    let group = byGroup.get(key)
    if (!group) {
      group = { candidates: [], worldNames: [], characterIds: [] }
      byGroup.set(key, group)
    }
    group.candidates.push(...candidates)
    group.characterIds.push(income.characterId)
    if (!group.worldNames.includes(income.worldName)) group.worldNames.push(income.worldName)
  }

  const incomeById = new Map(characters.map((income) => [income.characterId, income]))

  // 90개 한도는 묶음마다 따로 적용하고, 고른 결정은 그 결정을 가진 캐릭터의 월드 합계로 돌린다
  const limitGroups: CrystalLimitGroup[] = []
  for (const [key, group] of byGroup) {
    for (const crystal of selectWorldCrystals(group.candidates)) {
      const income = crystal.characterId ? incomeById.get(crystal.characterId) : undefined
      const world = income ? byWorld.get(income.worldName) : undefined
      if (world) world[crystal.type] += crystal.income
    }
    for (const [characterId, excluded] of getWorldLimitExclusions(group.candidates)) {
      const income = incomeById.get(characterId)
      if (income) income.excludedByWorldLimit = excluded
    }
    for (const [characterId, bossKeys] of getLimitExcludedBossKeys(group.candidates)) {
      const income = incomeById.get(characterId)
      if (income) income.limitExcludedBossKeys = bossKeys
    }
    limitGroups.push({
      key,
      worldNames: group.worldNames,
      characterIds: group.characterIds,
      crystalCount: group.candidates.length
    })
  }

  const worlds = [...byWorld.values()]
  for (const world of worlds) {
    world.total = world.weekly + world.seasonal + world.monthly + world.daily
  }

  const sum = (key: 'weekly' | 'seasonal' | 'monthly' | 'daily' | 'total'): number =>
    worlds.reduce((total, world) => total + world[key], 0)
  return {
    weekly: sum('weekly'),
    seasonal: sum('seasonal'),
    monthly: sum('monthly'),
    daily: sum('daily'),
    total: sum('total'),
    characters,
    worlds,
    limitGroups
  }
}

/** 캐릭터의 판매 후보 결정 수 (주간 보스는 캐릭터당 12개까지, 시즌 제외) */
export function candidateCrystalCount(
  income: Pick<CharacterCrystalIncome, 'weeklyCount' | 'monthlyCount' | 'dailyCount'> | undefined
): number {
  if (!income) return 0
  return (
    Math.min(income.weeklyCount, CHARACTER_CRYSTAL_LIMIT) + income.monthlyCount + income.dailyCount
  )
}

/**
 * 판매 한도를 전체 캐릭터로 적용한 요약에서 일부 캐릭터(월드 보기 등)의 몫만 남긴다.
 * 2026-11-19 주차부터 90개는 메이플 ID 전체가 나눠 쓰므로, 한 월드만 걸러 다시 계산하면 다른 월드와 나눠 쓰는 몫이
 * 빠져 수익이 커진다. 캐릭터별로 한도에서 빠진 금액을 뺀 값을 더하므로 월드 몫을 모두 더하면 전체 합계와 같다.
 * limitGroups는 남긴 캐릭터가 든 묶음을 묶음 전체 결정 수 그대로 둔다 (한도는 묶음 전체로 차기 때문)
 */
export function scopeCrystalIncomeSummary(
  summary: CrystalIncomeSummary,
  include: (characterId: string) => boolean
): CrystalIncomeSummary {
  const characters = summary.characters.filter((income) => include(income.characterId))
  const byWorld = new Map<string, WorldCrystalIncome>()
  for (const income of characters) {
    const excluded = income.excludedByWorldLimit
    let world = byWorld.get(income.worldName)
    if (!world) {
      world = {
        worldName: income.worldName,
        weekly: 0,
        seasonal: 0,
        monthly: 0,
        daily: 0,
        total: 0,
        crystalCount: 0
      }
      byWorld.set(income.worldName, world)
    }
    world.weekly += income.weekly - excluded.weekly
    world.seasonal += income.seasonal
    world.monthly += income.monthly - excluded.monthly
    world.daily += income.daily - excluded.daily
    world.crystalCount += candidateCrystalCount(income)
  }
  const worlds = [...byWorld.values()]
  for (const world of worlds) {
    world.total = world.weekly + world.seasonal + world.monthly + world.daily
  }
  const ids = new Set(characters.map((income) => income.characterId))
  const sum = (key: 'weekly' | 'seasonal' | 'monthly' | 'daily' | 'total'): number =>
    worlds.reduce((total, world) => total + world[key], 0)
  return {
    weekly: sum('weekly'),
    seasonal: sum('seasonal'),
    monthly: sum('monthly'),
    daily: sum('daily'),
    total: sum('total'),
    characters,
    worlds,
    limitGroups: summary.limitGroups.filter((group) =>
      group.characterIds.some((characterId) => ids.has(characterId))
    )
  }
}

/** 결산 기록(WeeklyIncomeRecord)의 캐릭터별 수익 형식. 수익이 있는 캐릭터만 담는다. */
export function toWeeklyCharacterIncomes(
  summary: CrystalIncomeSummary
): WeeklyIncomeCharacterIncome[] {
  return summary.characters
    .filter((character) => character.total > 0)
    .map((character) => ({
      characterId: character.characterId,
      characterName: character.characterName,
      crystalIncome: character.total,
      weeklyBossIncome: character.weekly + character.seasonal,
      monthlyBossIncome: character.monthly
    }))
}

/** 결산 기록(WeeklyIncomeRecord)의 보스 결정 합계 */
export interface BossIncomeSummary {
  totalCrystalIncome: number
  totalWeeklyBossIncome: number
  totalMonthlyBossIncome: number
  characterIncomes: WeeklyIncomeCharacterIncome[]
}

/**
 * 처치 기록 목록으로 결산 합계를 낸다. 결산 기록에서는 일간·시즌 수익을 주간 보스 수익에 합친다.
 * Main 주간 결산과 Renderer 월드별 보기(결산 기록을 월드로 나눌 때)가 같이 쓴다.
 * include를 주면 판매 한도는 모든 처치로 적용하고 그 캐릭터들의 몫만 합친다 (scopeCrystalIncomeSummary)
 */
export function summarizeBossIncomes(
  bossIncomes: WeeklyIncomeBossIncome[],
  include?: (characterId: string) => boolean
): BossIncomeSummary {
  const full = summarizeCrystalIncome(bossIncomes)
  const summary = include ? scopeCrystalIncomeSummary(full, include) : full
  return {
    totalCrystalIncome: summary.total,
    totalWeeklyBossIncome: summary.weekly + summary.seasonal + summary.daily,
    totalMonthlyBossIncome: summary.monthly,
    characterIncomes: toWeeklyCharacterIncomes(summary)
  }
}
