import type {
  Character,
  BossTemplate,
  CharacterIncome,
  AccountIncome,
  CrystalLimitGroupCount,
  CrystalLimitGroupMember,
  WeeklyIncomeBossIncome
} from '@shared/types'
import {
  calcCrystalIncome,
  WORLD_CRYSTAL_LIMIT,
  CHARACTER_CRYSTAL_LIMIT
} from '@shared/incomeCalculator'
import {
  collectWeekClears,
  crystalLimitKey,
  characterWorldAt,
  crystalWorldKey,
  getWeekClearedAts,
  getWeekDailyClearDates,
  parseCrystalLimitKey,
  scopeCrystalIncomeSummary,
  summarizeCrystalIncome,
  type CharacterCrystalIncome,
  type CrystalIncomeSummary,
  type CrystalShareFilter
} from '@shared/crystalIncome'
import { isSeasonBossOver } from '@shared/bossRegistry'
import { toKstDateStr, toWeekKey } from '@shared/kstTime'
import { getEntryClearState, getNow } from './resetTracker'

export type { CharacterIncome, AccountIncome }
export { WORLD_CRYSTAL_LIMIT, CHARACTER_CRYSTAL_LIMIT, calcCrystalIncome }

export interface ExpectedIncomeBreakdown {
  weeklyBossIncome: number
  monthlyBossIncome: number
  dailyIncome: number
  totalIncome: number
  /** 선택한 보스를 다 잡았을 때 판매 한도로 결정이 빠지는 보스 (캐릭터별 예상에만 있다) */
  limitExcludedBossKeys?: string[]
}

/** 캐릭터의 이번 주(now) 판매 한도 묶음 키 */
function characterLimitKey(char: Character, now: Date): string {
  return crystalLimitKey(char.worldName, char.mapleIdGroup, toWeekKey(now))
}

/**
 * 판매 한도 묶음 (캐릭터 순서, 처치가 없어도 0으로).
 * 이번 주에 리프한 캐릭터는 지금 월드의 묶음과, 떠난 월드에서 잡은 결정이 있으면 그 묶음에도 든다 (뒤에 둔다)
 */
function listCrystalLimitGroups(
  characters: Character[],
  summary: CrystalIncomeSummary,
  now: Date
): CrystalLimitGroupCount[] {
  const incomeById = new Map(summary.characters.map((income) => [income.characterId, income]))
  const groups = new Map<string, CrystalLimitGroupCount>()
  const addMember = (char: Character, key: string, worldName: string): void => {
    let group = groups.get(key)
    if (!group) {
      const crystalCount = summary.limitGroups.find((item) => item.key === key)?.crystalCount ?? 0
      group = { key, worldNames: [], crystalCount, members: [] }
      groups.set(key, group)
    }
    if (!group.worldNames.includes(worldName)) group.worldNames.push(worldName)
    if (group.members.some((member) => member.characterId === char.id)) return
    group.members.push({
      characterId: char.id,
      name: char.name,
      level: char.level,
      crystalCount: sumCrystalCount(incomeById.get(char.id), (share) => share.limitKey === key)
    })
  }
  for (const char of characters) {
    addMember(char, characterLimitKey(char, now), crystalWorldKey(char.worldName))
  }
  for (const char of characters) {
    for (const share of incomeById.get(char.id)?.shares ?? []) {
      if (share.crystalCount > 0) addMember(char, share.limitKey, share.worldName)
    }
  }
  return [...groups.values()]
}

/** 캐릭터의 판매 후보 결정 수 중 고른 몫 */
function sumCrystalCount(
  income: CharacterCrystalIncome | undefined,
  include: (share: CharacterCrystalIncome['shares'][number]) => boolean
): number {
  return (income?.shares ?? []).filter(include).reduce((sum, share) => sum + share.crystalCount, 0)
}

/** 묶음의 대표 캐릭터: 레벨이 가장 높은 캐릭터 (같으면 먼저 등록한 캐릭터) */
export function representativeMember(
  group: Pick<CrystalLimitGroupCount, 'members'>
): CrystalLimitGroupMember | null {
  let best: CrystalLimitGroupMember | null = null
  for (const member of group.members) {
    if (!best || (member.level ?? 0) > (best.level ?? 0)) best = member
  }
  return best
}

/** 주간 결정 제한 줄 이름 — 메이플 ID는 화면에 쓸 수 없어 대표 캐릭터로 부른다 (`dknice 외 4`) */
export function crystalLimitGroupLabel(group: Pick<CrystalLimitGroupCount, 'members'>): string {
  const representative = representativeMember(group)
  if (!representative) return ''
  const others = group.members.length - 1
  return others > 0 ? `${representative.name} 외 ${others}` : representative.name
}

/**
 * 주간 결정 제한 줄 이름. 앞에서부터 있는 것을 쓴다.
 * 1. 줄에 붙인 이름 (limitNames, 묶음 키 → 이름)
 * 2. 메이플 ID 이름 (챌린저스·스페셜처럼 같은 ID라도 따로 세는 줄은 `이름 · 월드`)
 * 3. 대표 캐릭터 이름 `외 N` (crystalLimitGroupLabel)
 */
export function crystalLimitGroupDisplayName(
  group: Pick<CrystalLimitGroupCount, 'key' | 'members'>,
  mapleIdNames: Readonly<Record<string, string>>,
  limitNames: Readonly<Record<string, string>> = {}
): string {
  if (limitNames[group.key]) return limitNames[group.key]
  const parsed = parseCrystalLimitKey(group.key)
  const custom = parsed ? mapleIdNames[parsed.mapleIdGroup] : undefined
  if (!custom) return crystalLimitGroupLabel(group)
  return parsed?.separateWorld ? `${custom} · ${parsed.separateWorld}` : custom
}

/** 캐릭터 수익 (판매 한도 90개로 빠진 금액을 뺀 실제 판매 수익 — 캐릭터 합이 계정 합계와 같다) */
function toCharacterIncome(char: Character, income?: CharacterCrystalIncome): CharacterIncome {
  const excluded = income?.excludedByWorldLimit
  const weeklyIncome = (income?.weekly ?? 0) - (excluded?.weekly ?? 0) + (income?.seasonal ?? 0)
  const dailyIncome = (income?.daily ?? 0) - (excluded?.daily ?? 0)
  const monthlyIncome = (income?.monthly ?? 0) - (excluded?.monthly ?? 0)
  return {
    characterId: char.id,
    characterName: char.name,
    weeklyIncome,
    dailyIncome,
    monthlyIncome,
    totalIncome: weeklyIncome + monthlyIncome + dailyIncome,
    excludedByWorldLimit: excluded ? excluded.weekly + excluded.monthly + excluded.daily : 0,
    excludedByWorldLimitByCycle: excluded
      ? { weekly: excluded.weekly, monthly: excluded.monthly, daily: excluded.daily }
      : { weekly: 0, monthly: 0, daily: 0 },
    limitExcludedBossKeys: income?.limitExcludedBossKeys ?? [],
    weeklyBossCount: (income?.weeklyCount ?? 0) + (income?.seasonalCount ?? 0),
    dailyBossCount: income?.dailyCount ?? 0
  }
}

/**
 * 계정 전체 이번 주 수익 최적화 (규칙은 @shared/crystalIncome)
 * - 주간 보스는 캐릭터당 최대 12개 제한 먼저 적용
 * - 한도 묶음(메이플 ID, 그 전 주차·모르면 월드)마다 가격 높은 순으로 최대 90개(WORLD_CRYSTAL_LIMIT)만 합산
 * - 시즌 보스는 판매 제한과 무관하게 전액 합산
 * - now: 주차 판정 기준 시각
 */
export function calcAccountIncome(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  now: Date = getNow(),
  /**
   * 월드 보기처럼 characters가 일부일 때 모든 캐릭터. 판매 한도는 pool로 적용하고 characters의 몫만 합친다.
   * 주간 결정 제한 게이지는 characters가 든 묶음을 묶음 전체(다른 월드 캐릭터 포함)로 보여 준다
   */
  pool?: Character[],
  /** pool에서 합칠 몫 (기본은 characters의 모든 몫). 월드 보기는 이번 주에 리프한 캐릭터를 월드로 나눈다 */
  include: CrystalShareFilter = includeCharacters(characters)
): AccountIncome {
  const all = pool ?? characters
  const full = summarizeCrystalIncome(collectWeekClears(all, bossMap, toWeekKey(now)))
  const summary = pool ? scopeCrystalIncomeSummary(full, include) : full
  const incomeById = new Map(summary.characters.map((income) => [income.characterId, income]))
  const totalCrystalCount = summary.worlds.reduce((sum, world) => sum + world.crystalCount, 0)
  const crystalLimitGroups = listCrystalLimitGroups(all, full, now)
  const scopedKeys = new Set([
    ...characters.map((char) => characterLimitKey(char, now)),
    ...summary.limitGroups.map((group) => group.key)
  ])

  return {
    totalOptimalIncome: summary.total,
    totalWeeklyBossIncome: summary.weekly + summary.seasonal,
    totalMonthlyBossIncome: summary.monthly,
    totalDailyIncome: summary.daily,
    totalCrystalCount,
    // 월드 보기면 고른 몫이 든 묶음만, 게이지를 나눠 칠할 이 월드 몫(scopedCrystalCount)과 함께
    crystalLimitGroups: pool
      ? crystalLimitGroups
          .filter((group) => scopedKeys.has(group.key))
          .map((group) => ({
            ...group,
            scopedCrystalCount: summary.characters.reduce(
              (sum, income) =>
                sum + sumCrystalCount(income, (share) => share.limitKey === group.key),
              0
            )
          }))
      : crystalLimitGroups,
    // 월드 보기면 다른 월드로 리프했지만 이 월드에서 잡은 캐릭터도 넣는다
    characters: (pool
      ? all.filter((char) => incomeById.has(char.id) || characters.includes(char))
      : characters
    ).map((char) => toCharacterIncome(char, incomeById.get(char.id)))
  }
}

/** 고른 캐릭터들의 모든 몫 */
function includeCharacters(characters: readonly Character[]): CrystalShareFilter {
  const ids = new Set(characters.map((char) => char.id))
  return (characterId) => ids.has(characterId)
}

/** 이번 주에 보상을 받을 수 있는 시즌 보스의 1인 수익 (끝난 시즌은 0) */
function expectedSeasonalIncome(
  entry: Character['bosses'][number],
  template: BossTemplate,
  now: Date
): number {
  return isSeasonBossOver(template.name, toKstDateStr(now))
    ? 0
    : calcCrystalIncome(template.price, entry.partySize)
}

/**
 * 시즌 보스는 명의당 주 1회라 한 캐릭터만 잡을 수 있다 — 수익에서 뺄 항목을 돌려준다.
 * 같은 시즌 보스마다 이번 주에 잡은 캐릭터(없으면 전체) 중 가장 비싼 한 캐릭터(같으면 앞선 캐릭터)의 몫만 남긴다 —
 * 실현 수익(collectWeekClears)이 남기는 처치와 같다
 */
function getSeasonalDuplicates(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  now: Date
): Set<Character['bosses'][number]> {
  interface Candidate {
    entry: Character['bosses'][number]
    bossName: string
    income: number
    cleared: boolean
  }
  const candidates: Candidate[] = []
  for (const char of characters) {
    for (const entry of char.bosses) {
      const template = bossMap.get(entry.bossKey)
      if (template?.resetType !== 'seasonal') continue
      const income = expectedSeasonalIncome(entry, template, now)
      if (income <= 0) continue
      const cleared = getEntryClearState(entry, 'seasonal', now) === 'cleared'
      candidates.push({ entry, bossName: template.name, income, cleared })
    }
  }

  const kept = new Map<string, Candidate>()
  for (const candidate of candidates) {
    const current = kept.get(candidate.bossName)
    const isBetter =
      !current ||
      (candidate.cleared !== current.cleared
        ? candidate.cleared
        : candidate.income > current.income)
    if (isBetter) kept.set(candidate.bossName, candidate)
  }
  return new Set(
    candidates
      .filter((candidate) => kept.get(candidate.bossName) !== candidate)
      .map((candidate) => candidate.entry)
  )
}

/**
 * 선택한 보스를 이번 주에 다 잡았을 때의 처치 목록 — 이미 잡은 것은 잡은 월드로, 남은 것은 지금 월드로 센다.
 * 주간은 1번, 월간은 이번 주에 잡은 것 + 남아 있으면 1번, 일간은 7번. 시즌 보스는 getSeasonalDuplicates로 겹치는 몫을 뺀다
 */
function collectExpectedClears(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  now: Date
): WeeklyIncomeBossIncome[] {
  const weekKey = toWeekKey(now)
  const nowIso = now.toISOString()
  const duplicates = getSeasonalDuplicates(characters, bossMap, now)
  return characters.flatMap((char) => {
    const mapleIdGroup = char.mapleIdGroup?.trim()
    return char.bosses.flatMap((entry) => {
      const template = bossMap.get(entry.bossKey)
      if (!template) return []
      const { resetType } = template
      let clearedAts: string[]
      if (resetType === 'daily') {
        clearedAts = getWeekDailyClearDates(entry, weekKey)
          .map((date) => `${date}T00:00:00+09:00`)
          .slice(0, 7)
        while (clearedAts.length < 7) clearedAts.push(nowIso)
      } else {
        clearedAts = getWeekClearedAts(entry, weekKey)
        if (resetType === 'monthly') {
          if (getEntryClearState(entry, 'monthly', now) === 'pending') clearedAts.push(nowIso)
        } else {
          clearedAts = [clearedAts[0] ?? nowIso]
        }
      }
      const income =
        resetType !== 'seasonal'
          ? calcCrystalIncome(template.price, entry.partySize)
          : duplicates.has(entry)
            ? 0
            : expectedSeasonalIncome(entry, template, now)
      return clearedAts.map((clearedAt) => ({
        characterId: char.id,
        characterName: char.name,
        worldName: characterWorldAt(char, clearedAt),
        ...(mapleIdGroup ? { mapleIdGroup } : {}),
        bossKey: entry.bossKey,
        resetType,
        clearedAt,
        income
      }))
    })
  })
}

/**
 * 계정 전체 예상 수익 (선택된 모든 보스, 클리어 여부 무관)
 * - partySize 반영, 판매 한도 묶음마다 최대 90결정 최적화
 * - 시즌 보스는 계정에서 한 번만, 끝난 시즌은 뺀다
 */
export function calcExpectedAccountIncome(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  /** characters가 일부(월드 보기)일 때 모든 캐릭터 — 판매 한도는 pool로 적용한다 */
  pool?: Character[],
  include?: CrystalShareFilter
): number {
  return calcExpectedAccountIncomeBreakdown(characters, bossMap, pool, include).totalIncome
}

export function calcExpectedAccountIncomeBreakdown(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  pool?: Character[],
  include?: CrystalShareFilter
): ExpectedIncomeBreakdown {
  return sumExpectedIncome(
    calcExpectedIncomeByCharacter(characters, bossMap, undefined, pool, include)
  )
}

/** 캐릭터별 예상 수익(calcExpectedIncomeByCharacter)의 계정 합계 */
export function sumExpectedIncome(
  byCharacter: Map<string, ExpectedIncomeBreakdown>
): ExpectedIncomeBreakdown {
  const account = { weeklyBossIncome: 0, monthlyBossIncome: 0, dailyIncome: 0, totalIncome: 0 }
  for (const breakdown of byCharacter.values()) {
    account.weeklyBossIncome += breakdown.weeklyBossIncome
    account.monthlyBossIncome += breakdown.monthlyBossIncome
    account.dailyIncome += breakdown.dailyIncome
    account.totalIncome += breakdown.totalIncome
  }
  return account
}

/**
 * 캐릭터별 예상 수익 (판매 한도 90개 적용 후 — 캐릭터 합이 계정 예상 수익과 같다).
 * 같은 한도 묶음 캐릭터들의 결정 중 가격이 낮은 결정부터 그 캐릭터 몫에서 뺀다 (실현 수익과 같은 summarizeCrystalIncome).
 */
export function calcExpectedIncomeByCharacter(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  now: Date = getNow(),
  /** characters가 일부(월드 보기)일 때 모든 캐릭터 — 판매 한도는 pool로 적용하고 고른 몫만 돌려준다 */
  pool?: Character[],
  /** pool에서 돌려줄 몫 (기본은 characters의 모든 몫, calcAccountIncome과 같다) */
  include: CrystalShareFilter = includeCharacters(characters)
): Map<string, ExpectedIncomeBreakdown> {
  const full = summarizeCrystalIncome(collectExpectedClears(pool ?? characters, bossMap, now))
  const summary = pool ? scopeCrystalIncomeSummary(full, include) : full
  // 보스를 고르지 않은 캐릭터도 0으로 둔다
  const byCharacter = new Map<string, ExpectedIncomeBreakdown>(
    characters.map((char) => [
      char.id,
      { weeklyBossIncome: 0, monthlyBossIncome: 0, dailyIncome: 0, totalIncome: 0 }
    ])
  )
  for (const income of summary.characters) {
    const excluded = income.excludedByWorldLimit
    const weeklyBossIncome = income.weekly + income.seasonal - excluded.weekly
    const monthlyBossIncome = income.monthly - excluded.monthly
    const dailyIncome = income.daily - excluded.daily
    byCharacter.set(income.characterId, {
      weeklyBossIncome,
      monthlyBossIncome,
      dailyIncome,
      totalIncome: weeklyBossIncome + monthlyBossIncome + dailyIncome,
      ...(income.limitExcludedBossKeys.length > 0 && {
        limitExcludedBossKeys: income.limitExcludedBossKeys
      })
    })
  }
  return byCharacter
}

/**
 * 캐릭터별 결정 한도 초과 여부
 */
export function getCharacterCrystalWarning(
  char: Character,
  bossMap: Map<string, BossTemplate>
): { over: boolean; count: number } {
  let count = 0
  for (const entry of char.bosses) {
    const template = bossMap.get(entry.bossKey)
    if (!template) continue
    const clearState = getEntryClearState(entry, template.resetType)
    if (template.resetType === 'weekly' && clearState === 'cleared') count++
  }
  return { over: count > CHARACTER_CRYSTAL_LIMIT, count }
}
