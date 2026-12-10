// 보스 설정 팝업과 프리셋 화면의 순수 필터·요약·변경 감지·난이도 색상 로직
import type { BossTemplate, CharacterBossEntry, Difficulty, ResetType } from '@shared/types'
import { BOSS_MAP } from '../../utils/bossData'
import { calcCrystalIncome } from '../../utils/incomeCalculator'
import { matchItemSearch } from '../../utils/koreanSearch'
import { getEntryClearState } from '../../utils/resetTracker'

const CYCLE_ORDER: readonly ResetType[] = ['weekly', 'monthly', 'seasonal', 'daily']

const CYCLE_LABEL: Record<ResetType, string> = {
  weekly: '주간',
  monthly: '월간',
  seasonal: '시즌',
  daily: '일간'
}

/** 보스 선택 줄·요약 카드 왼쪽 포인트 바 색상 (난이도별 고유 색) */
export const DIFFICULTY_ACCENT_BAR: Record<Difficulty, string> = {
  이지: 'bg-difficulty-easy dark:bg-gray-400',
  노멀: 'bg-difficulty-normal',
  하드: 'bg-difficulty-hard dark:bg-difficulty-hard-rim',
  카오스: 'bg-[#b08900] dark:bg-[#d4a600]',
  익스트림:
    'bg-gradient-to-b from-[#3d0a0a] via-[#ef1616] to-[#3d0a0a] dark:from-[#4a0e0e] dark:via-[#ff2626] dark:to-[#4a0e0e]'
}

/** 선택한 보스와 파티원 수만 비교해 변경 여부를 판정한다 */
export function serializeSelection(list: readonly CharacterBossEntry[]): string {
  return JSON.stringify(
    [...list]
      .map((entry) => ({ key: entry.bossKey, party: entry.partySize ?? 1 }))
      .sort((left, right) => left.key.localeCompare(right.key))
  )
}

export function hasClearedOrLockedMonthlyBoss(list: readonly CharacterBossEntry[]): boolean {
  return list.some((entry) => {
    const template = BOSS_MAP.get(entry.bossKey)
    if (!template || template.resetType !== 'monthly') return false
    const state = getEntryClearState(entry, template.resetType)
    return state === 'cleared' || state === 'locked' || entry.isCleared
  })
}

/** 보스 이름 목록을 검색어(초성 지원)와 '선택만 보기' 조건으로 거른다 */
export function filterBossNames(
  names: readonly string[],
  query: string,
  onlySelected: boolean,
  selectedNames: ReadonlySet<string>
): string[] {
  const trimmed = query.trim()
  return names.filter((name) => {
    if (onlySelected && !selectedNames.has(name)) return false
    if (trimmed && !matchItemSearch(name, trimmed)) return false
    return true
  })
}

export interface SelectedBossItem {
  entry: CharacterBossEntry
  boss: BossTemplate
  /** 파티원 수를 반영한 1인 예상 수익 */
  income: number
}

export interface SelectedBossGroup {
  cycle: ResetType
  label: string
  items: SelectedBossItem[]
  income: number
}

export interface SelectedBossSummary {
  totalCount: number
  weeklyCount: number
  totalIncome: number
  weeklyIncome: number
  monthlyIncome: number
  seasonalIncome: number
  dailyIncome: number
  /** 주간·시즌 4주 + 월간 예상 합계 (시즌 보스도 주마다 초기화) */
  estimatedMonthlyTotal: number
  groups: SelectedBossGroup[]
}

/** 선택한 보스 전체를 주기별 묶음과 예상 수익으로 요약한다 (묶음 안은 1인 수익 높은 순) */
export function summarizeSelectedBosses(
  entries: readonly CharacterBossEntry[],
  resolveBoss: (bossKey: string) => BossTemplate | undefined,
  getPrice: (boss: BossTemplate) => number
): SelectedBossSummary {
  const byCycle: Record<ResetType, SelectedBossItem[]> = {
    weekly: [],
    monthly: [],
    seasonal: [],
    daily: []
  }

  for (const entry of entries) {
    const boss = resolveBoss(entry.bossKey)
    if (!boss) continue
    const income = calcCrystalIncome(getPrice(boss), entry.partySize ?? 1)
    byCycle[boss.resetType].push({ entry, boss, income })
  }

  const groups: SelectedBossGroup[] = []
  let weeklyIncome = 0
  let monthlyIncome = 0
  let seasonalIncome = 0
  let dailyIncome = 0

  for (const cycle of CYCLE_ORDER) {
    const items = byCycle[cycle]
    if (items.length === 0) continue
    items.sort((a, b) => b.income - a.income || a.boss.name.localeCompare(b.boss.name, 'ko'))
    const income = items.reduce((sum, item) => sum + item.income, 0)
    if (cycle === 'weekly') weeklyIncome = income
    else if (cycle === 'monthly') monthlyIncome = income
    else if (cycle === 'seasonal') seasonalIncome = income
    else dailyIncome = income
    groups.push({ cycle, label: CYCLE_LABEL[cycle], items, income })
  }

  return {
    totalCount: groups.reduce((sum, group) => sum + group.items.length, 0),
    weeklyCount: byCycle.weekly.length,
    totalIncome: weeklyIncome + monthlyIncome + seasonalIncome + dailyIncome,
    weeklyIncome,
    monthlyIncome,
    seasonalIncome,
    dailyIncome,
    estimatedMonthlyTotal: (weeklyIncome + seasonalIncome) * 4 + monthlyIncome,
    groups
  }
}

/** 프리셋 목록을 이름·환산 구간·포함된 보스 이름(초성 지원)으로 거른다 */
export function filterPresetItems<
  T extends { name: string; cut?: string; bosses: readonly { name: string }[] }
>(items: readonly T[], query: string): T[] {
  const trimmed = query.trim()
  if (!trimmed) return [...items]
  return items.filter(
    (item) =>
      matchItemSearch(item.name, trimmed) ||
      (item.cut ? matchItemSearch(item.cut, trimmed) : false) ||
      item.bosses.some((boss) => matchItemSearch(boss.name, trimmed))
  )
}
