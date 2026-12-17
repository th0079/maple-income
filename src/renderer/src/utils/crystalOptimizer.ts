import type {
  Character,
  BossTemplate,
  CharacterIncome,
  AccountIncome,
  CrystalLimitGroupCount,
  CrystalLimitGroupMember
} from '@shared/types'
import {
  calcCrystalIncome,
  WORLD_CRYSTAL_LIMIT,
  CHARACTER_CRYSTAL_LIMIT
} from '@shared/incomeCalculator'
import {
  candidateCrystalCount,
  collectWeekClears,
  crystalLimitKey,
  crystalWorldKey,
  getLimitExcludedBossKeys,
  getWeekClearedAts,
  getWorldLimitExclusions,
  parseCrystalLimitKey,
  scopeCrystalIncomeSummary,
  summarizeCrystalIncome,
  type CharacterCrystalIncome,
  type LimitedCrystal
} from '@shared/crystalIncome'
import { toWeekKey } from '@shared/kstTime'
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

type CandidateCrystal = LimitedCrystal

function getExpectedMonthlyOpportunityCount(
  entry: {
    isCleared: boolean
    clearedAt: string | null
    pendingWeeklySnapshotClearedAt?: string | null
  },
  now: Date = getNow()
): number {
  const completedThisWeek = getWeekClearedAts(entry, toWeekKey(now)).length
  const monthlyState = getEntryClearState(entry, 'monthly', now)

  return completedThisWeek + (monthlyState === 'pending' ? 1 : 0)
}

/** 캐릭터의 이번 주(now) 판매 한도 묶음 키 */
function characterLimitKey(char: Character, now: Date): string {
  return crystalLimitKey(char.worldName, char.mapleIdGroup, toWeekKey(now))
}

/** 캐릭터의 판매 후보 결정 수 (주간 보스는 캐릭터당 12개까지, 시즌 제외) */
/**
 * 등록된 캐릭터의 판매 한도 묶음 (캐릭터 순서, 처치가 없어도 0으로).
 * crystalCount는 요약(summarizeCrystalIncome)의 같은 묶음 키 값
 */
function listCrystalLimitGroups(
  characters: Character[],
  countByKey: ReadonlyMap<string, number>,
  incomeById: ReadonlyMap<string, CharacterCrystalIncome>,
  now: Date
): CrystalLimitGroupCount[] {
  const groups = new Map<string, CrystalLimitGroupCount>()
  for (const char of characters) {
    const key = characterLimitKey(char, now)
    const worldName = crystalWorldKey(char.worldName)
    let group = groups.get(key)
    if (!group) {
      group = { key, worldNames: [], crystalCount: countByKey.get(key) ?? 0, members: [] }
      groups.set(key, group)
    }
    if (!group.worldNames.includes(worldName)) group.worldNames.push(worldName)
    group.members.push({
      characterId: char.id,
      name: char.name,
      level: char.level,
      crystalCount: candidateCrystalCount(incomeById.get(char.id))
    })
  }
  return [...groups.values()]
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
  pool?: Character[]
): AccountIncome {
  const all = pool ?? characters
  const full = summarizeCrystalIncome(collectWeekClears(all, bossMap, toWeekKey(now)))
  const ids = new Set(characters.map((char) => char.id))
  const summary = pool ? scopeCrystalIncomeSummary(full, (id) => ids.has(id)) : full
  const incomeById = new Map(full.characters.map((income) => [income.characterId, income]))
  const totalCrystalCount = summary.worlds.reduce((sum, world) => sum + world.crystalCount, 0)
  const countByKey = new Map(full.limitGroups.map((group) => [group.key, group.crystalCount]))
  const crystalLimitGroups = listCrystalLimitGroups(all, countByKey, incomeById, now)

  return {
    totalOptimalIncome: summary.total,
    totalWeeklyBossIncome: summary.weekly + summary.seasonal,
    totalMonthlyBossIncome: summary.monthly,
    totalDailyIncome: summary.daily,
    totalCrystalCount,
    // 월드 보기면 고른 캐릭터가 든 묶음만, 게이지를 나눠 칠할 이 월드 몫(scopedCrystalCount)과 함께
    crystalLimitGroups: pool
      ? crystalLimitGroups
          .filter((group) => group.members.some((member) => ids.has(member.characterId)))
          .map((group) => ({
            ...group,
            scopedCrystalCount: group.members
              .filter((member) => ids.has(member.characterId))
              .reduce((sum, member) => sum + member.crystalCount, 0)
          }))
      : crystalLimitGroups,
    characters: characters.map((char) => toCharacterIncome(char, incomeById.get(char.id)))
  }
}

export function calcExpectedCharacterIncomeBreakdown(
  char: Character,
  bossMap: Map<string, BossTemplate>
): ExpectedIncomeBreakdown {
  const selectedWeekly: number[] = []
  let selectedSeasonal = 0
  let monthlyBossIncome = 0
  let dailyIncome = 0

  for (const entry of char.bosses) {
    const template = bossMap.get(entry.bossKey)
    if (!template) continue
    const income = calcCrystalIncome(template.price, entry.partySize)

    if (template.resetType === 'weekly') {
      selectedWeekly.push(income)
      continue
    }

    if (template.resetType === 'seasonal') {
      selectedSeasonal += income
      continue
    }

    if (template.resetType === 'daily') {
      dailyIncome += income * 7
      continue
    }

    monthlyBossIncome += getExpectedMonthlyOpportunityCount(entry) * income
  }

  const weeklyBossIncome =
    [...selectedWeekly]
      .sort((a, b) => b - a)
      .slice(0, CHARACTER_CRYSTAL_LIMIT)
      .reduce((s, v) => s + v, 0) + selectedSeasonal

  return {
    weeklyBossIncome,
    monthlyBossIncome,
    dailyIncome,
    totalIncome: weeklyBossIncome + monthlyBossIncome + dailyIncome
  }
}

/**
 * 계정 전체 예상 수익 (선택된 모든 보스, 클리어 여부 무관)
 * - partySize 반영, 판매 한도 묶음마다 최대 90결정 최적화
 */
export function calcExpectedAccountIncome(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  /** characters가 일부(월드 보기)일 때 모든 캐릭터 — 판매 한도는 pool로 적용한다 */
  pool?: Character[]
): number {
  return calcExpectedAccountIncomeBreakdown(characters, bossMap, pool).totalIncome
}

export function calcExpectedAccountIncomeBreakdown(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  pool?: Character[]
): ExpectedIncomeBreakdown {
  return sumExpectedIncome(calcExpectedIncomeByCharacter(characters, bossMap, undefined, pool))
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
 * 같은 한도 묶음 캐릭터들의 결정 중 가격이 낮은 결정부터 그 캐릭터 몫에서 뺀다.
 */
export function calcExpectedIncomeByCharacter(
  characters: Character[],
  bossMap: Map<string, BossTemplate>,
  now: Date = getNow(),
  /** characters가 일부(월드 보기)일 때 모든 캐릭터 — 판매 한도는 pool로 적용하고 characters만 돌려준다 */
  pool?: Character[]
): Map<string, ExpectedIncomeBreakdown> {
  if (pool) {
    const all = calcExpectedIncomeByCharacter(pool, bossMap, now)
    const ids = new Set(characters.map((char) => char.id))
    return new Map([...all].filter(([characterId]) => ids.has(characterId)))
  }
  // 90개 한도는 묶음 기준(이번 주 규칙) — 같은 묶음 캐릭터의 결정끼리 후보로 모은다
  const candidatesByGroup = new Map<string, CandidateCrystal[]>()
  const byCharacter = new Map<string, ExpectedIncomeBreakdown>()

  for (const char of characters) {
    const limitKey = characterLimitKey(char, now)
    let candidateCrystals = candidatesByGroup.get(limitKey)
    if (!candidateCrystals) {
      candidateCrystals = []
      candidatesByGroup.set(limitKey, candidateCrystals)
    }
    // 캐릭터 혼자일 때의 예상 수익 (주간 12개 한도까지만 적용)
    byCharacter.set(char.id, calcExpectedCharacterIncomeBreakdown(char, bossMap))
    const selectedWeekly: { income: number; bossKey: string }[] = []

    for (const entry of char.bosses) {
      const template = bossMap.get(entry.bossKey)
      if (!template) continue
      const income = calcCrystalIncome(template.price, entry.partySize)
      const { bossKey } = entry

      if (template.resetType === 'weekly') {
        selectedWeekly.push({ income, bossKey })
      } else if (template.resetType === 'monthly') {
        const monthlyCount = getExpectedMonthlyOpportunityCount(entry)
        for (let i = 0; i < monthlyCount; i++) {
          candidateCrystals.push({ income, type: 'monthly', characterId: char.id, bossKey })
        }
      } else if (template.resetType === 'daily') {
        // daily: 주 7회 처치 기회
        for (let i = 0; i < 7; i++) {
          candidateCrystals.push({ income, type: 'daily', characterId: char.id, bossKey })
        }
      }
      // 시즌 보스는 판매 한도와 무관하다
    }

    // Per-character weekly limit (상위 12개)
    const topWeekly = [...selectedWeekly]
      .sort((a, b) => b.income - a.income)
      .slice(0, CHARACTER_CRYSTAL_LIMIT)
    for (const crystal of topWeekly) {
      candidateCrystals.push({
        income: crystal.income,
        type: 'weekly',
        characterId: char.id,
        bossKey: crystal.bossKey
      })
    }
  }

  // 판매 한도로 빠지는 결정을 각 캐릭터 몫에서 뺀다
  for (const candidateCrystals of candidatesByGroup.values()) {
    for (const [characterId, excluded] of getWorldLimitExclusions(candidateCrystals)) {
      const breakdown = byCharacter.get(characterId)
      if (!breakdown) continue
      breakdown.weeklyBossIncome -= excluded.weekly
      breakdown.monthlyBossIncome -= excluded.monthly
      breakdown.dailyIncome -= excluded.daily
      breakdown.totalIncome -= excluded.weekly + excluded.monthly + excluded.daily
    }
    for (const [characterId, bossKeys] of getLimitExcludedBossKeys(candidateCrystals)) {
      const breakdown = byCharacter.get(characterId)
      if (breakdown) breakdown.limitExcludedBossKeys = bossKeys
    }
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
