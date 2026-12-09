import { bossKey } from '@shared/bossRegistry'
import type { CharacterStatResponse } from '@shared/types'

/**
 * 보스 요구 포스·몬스터 레벨과, 포스·레벨 차이에 따른 주는 피해 배율.
 * 출처: 나무위키 메이플스토리/스탯(포스·레벨 피해표), 각 보스 문서의 요구 포스·레벨 (2026-11 확인).
 * 게임 패치로 요구 포스나 레벨이 바뀌면 BOSS_FORCE_DATA만 고친다.
 */

export type ForceType = 'arcane' | 'authentic'

/** 페이즈 하나의 요구 포스·몬스터 레벨 (페이즈마다 같으면 label 없이 한 개) */
export interface BossForcePhase {
  label: string | null
  required: number
  level: number
}

export interface BossForceRequirement {
  name: string
  difficulty: string
  type: ForceType
  phases: readonly BossForcePhase[]
}

const ARC: ForceType = 'arcane'
const AUT: ForceType = 'authentic'

/** 난이도 → [요구 포스, 몬스터 레벨], 페이즈마다 다르면 [페이즈 이름, 요구 포스, 레벨] 목록 */
type DifficultySpec = readonly [number, number] | ReadonlyArray<readonly [string, number, number]>

function isPhaseList(
  spec: DifficultySpec
): spec is ReadonlyArray<readonly [string, number, number]> {
  return Array.isArray(spec[0])
}

function rows(
  name: string,
  type: ForceType,
  byDifficulty: Record<string, DifficultySpec>
): BossForceRequirement[] {
  return Object.entries(byDifficulty).map(([difficulty, spec]) => ({
    name,
    difficulty,
    type,
    phases: isPhaseList(spec)
      ? spec.map(([label, required, level]) => ({ label, required, level }))
      : [{ label: null, required: spec[0], level: spec[1] }]
  }))
}

export const BOSS_FORCE_DATA: readonly BossForceRequirement[] = [
  ...rows('루시드', ARC, { 이지: [360, 230], 노멀: [360, 230], 하드: [360, 230] }),
  ...rows('윌', ARC, { 이지: [560, 235], 노멀: [760, 250], 하드: [760, 250] }),
  ...rows('더스크', ARC, { 노멀: [730, 255], 카오스: [730, 255] }),
  ...rows('진 힐라', ARC, { 노멀: [820, 250], 하드: [900, 250] }),
  ...rows('듄켈', ARC, { 노멀: [850, 265], 하드: [850, 265] }),
  ...rows('검은 마법사', ARC, {
    하드: [
      ['1·4페이즈', 1320, 265],
      ['2·3페이즈', 1320, 275]
    ],
    익스트림: [
      ['1·4페이즈', 1320, 275],
      ['2·3페이즈', 1320, 280]
    ]
  }),
  ...rows('선택받은 세렌', AUT, {
    노멀: [
      ['1페이즈', 150, 270],
      ['2페이즈', 200, 270]
    ],
    하드: [
      ['1페이즈', 150, 275],
      ['2페이즈', 200, 275]
    ],
    익스트림: [
      ['1페이즈', 150, 275],
      ['2페이즈', 200, 280]
    ]
  }),
  ...rows('감시자 칼로스', AUT, {
    이지: [200, 270],
    노멀: [
      ['1페이즈', 250, 275],
      ['2페이즈', 300, 280]
    ],
    카오스: [330, 285],
    익스트림: [440, 285]
  }),
  ...rows('최초의 대적자', AUT, {
    이지: [220, 270],
    노멀: [320, 280],
    하드: [340, 285],
    익스트림: [460, 290]
  }),
  ...rows('카링', AUT, {
    이지: [230, 275],
    노멀: [330, 285],
    하드: [350, 285],
    익스트림: [480, 285]
  }),
  ...rows('찬란한 흉성', AUT, { 노멀: [400, 280], 하드: [550, 280] }),
  ...rows('벨로나', AUT, { 이지: [400, 280], 노멀: [450, 280], 하드: [550, 280] }),
  ...rows('림보', AUT, { 노멀: [500, 285], 하드: [500, 285], 익스트림: [810, 285] }),
  ...rows('발드릭스', AUT, { 노멀: [700, 290], 하드: [700, 290], 익스트림: [830, 290] }),
  ...rows('유피테르', AUT, { 노멀: [810, 295], 하드: [810, 295] })
]

/** 캐릭터 레벨이 몬스터보다 1~4 낮을 때의 배율(%) — 그 아래는 2.5 × (40 − 차이)를 올림 */
const LEVEL_PENALTY_NEAR: Record<number, number> = { 1: 105.84, 2: 100.7, 3: 96.72, 4: 91.8 }

/** 레벨 배율의 최대(%) — 캐릭터가 몬스터보다 5레벨 이상 높을 때 */
export const LEVEL_MAX_DAMAGE_PERCENT = 120

/** 레벨 차이(캐릭터 − 몬스터)에 따른 주는 피해(%). 5 이상 120, 같으면 110, −40 이하 0 */
export function levelDamagePercent(characterLevel: number, monsterLevel: number): number {
  const diff = characterLevel - monsterLevel
  if (diff >= 5) return LEVEL_MAX_DAMAGE_PERCENT
  if (diff >= 0) return 110 + 2 * diff
  const below = -diff
  if (below >= 40) return 0
  return LEVEL_PENALTY_NEAR[below] ?? Math.ceil(2.5 * (40 - below))
}

/** 포스 배율 × 레벨 배율 (%) — 소수 첫째 자리까지 */
export function combinedDamagePercent(forcePercent: number, levelPercent: number): number {
  return Math.round((forcePercent * levelPercent) / 10) / 10
}

/** 아케인포스: 보유/요구 비율(%) 하한 → 주는 피해(%) (높은 단계부터) */
const ARCANE_TIERS: ReadonlyArray<{ minPercent: number; damage: number }> = [
  { minPercent: 150, damage: 150 },
  { minPercent: 130, damage: 130 },
  { minPercent: 110, damage: 110 },
  { minPercent: 100, damage: 100 },
  { minPercent: 70, damage: 80 },
  { minPercent: 50, damage: 70 },
  { minPercent: 30, damage: 60 },
  { minPercent: 10, damage: 30 },
  { minPercent: 0, damage: 10 }
]

const AUTHENTIC_MAX_BONUS_STEPS = 5
const AUTHENTIC_MIN_DAMAGE = 5

/** 포스 배율의 최대(%) — 아케인 150, 어센틱 125 */
export function forceMaxDamagePercent(type: ForceType): number {
  return type === 'arcane' ? ARCANE_TIERS[0].damage : 100 + 5 * AUTHENTIC_MAX_BONUS_STEPS
}

/** 포스에 따른 주는 피해(%) */
export function forceDamagePercent(type: ForceType, owned: number, required: number): number {
  if (type === 'arcane') {
    // 비율은 정수 곱으로 비교해 소수 오차를 피한다
    const tier = ARCANE_TIERS.find((t) => owned * 100 >= required * t.minPercent)
    return tier?.damage ?? ARCANE_TIERS[ARCANE_TIERS.length - 1].damage
  }
  const diff = owned - required
  if (diff >= 0) return 100 + 5 * Math.min(Math.floor(diff / 10), AUTHENTIC_MAX_BONUS_STEPS)
  // 모자라면 10포스마다(조금이라도 모자라면 그 단계) 10%씩 내려간다
  return Math.max(100 - 10 * Math.ceil(-diff / 10), AUTHENTIC_MIN_DAMAGE)
}

/** 다음 단계까지 더 필요한 포스와 그 단계의 주는 피해(%). 최대 단계면 null */
export function nextForceTier(
  type: ForceType,
  owned: number,
  required: number
): { needed: number; damage: number } | null {
  const current = forceDamagePercent(type, owned, required)
  if (type === 'arcane') {
    const next = [...ARCANE_TIERS].reverse().find((t) => t.damage > current)
    if (!next) return null
    return { needed: Math.ceil((required * next.minPercent) / 100) - owned, damage: next.damage }
  }
  const diff = owned - required
  if (diff >= AUTHENTIC_MAX_BONUS_STEPS * 10) return null
  const nextDiff =
    diff >= 0 ? (Math.floor(diff / 10) + 1) * 10 : -(Math.min(Math.ceil(-diff / 10), 10) - 1) * 10
  return {
    needed: required + nextDiff - owned,
    damage: forceDamagePercent(type, required + nextDiff, required)
  }
}

/** 등록된 보스(레지스트리)에 있는 요구 포스만, 표에 넣은 순서대로 */
export function getBossForceRows(bossKeys: ReadonlySet<string>): BossForceRequirement[] {
  return BOSS_FORCE_DATA.filter((row) => bossKeys.has(bossKey(row.name, row.difficulty)))
}

export type BossForceSortKey = 'level' | 'required' | 'force' | 'levelRate' | 'final'
export type SortDirection = 'asc' | 'desc'

/**
 * 정렬 기준 값 — 페이즈가 여럿이면 가장 불리한 페이즈 (레벨·요구 포스는 가장 높은 값, 배율은 가장 낮은 값).
 * 포스·레벨을 모르면 null
 */
export function bossForceSortValue(
  row: BossForceRequirement,
  key: BossForceSortKey,
  owned: number | null,
  characterLevel: number | null
): number | null {
  const max = (values: number[]): number => Math.max(...values)
  const min = (values: number[]): number => Math.min(...values)
  const forcePercents = (): number[] =>
    row.phases.map((p) => forceDamagePercent(row.type, owned as number, p.required))
  const levelPercents = (): number[] =>
    row.phases.map((p) => levelDamagePercent(characterLevel as number, p.level))
  switch (key) {
    case 'level':
      return max(row.phases.map((p) => p.level))
    case 'required':
      return max(row.phases.map((p) => p.required))
    case 'force':
      return owned === null ? null : min(forcePercents())
    case 'levelRate':
      return characterLevel === null ? null : min(levelPercents())
    case 'final':
      if (owned === null || characterLevel === null) return null
      return min(
        row.phases.map((p) =>
          combinedDamagePercent(
            forceDamagePercent(row.type, owned, p.required),
            levelDamagePercent(characterLevel, p.level)
          )
        )
      )
  }
}

/** 정렬한 새 목록 (값이 같거나 모르면 원래 순서 유지). sort가 null이면 원래 순서 */
export function sortBossForceRows(
  rows: readonly BossForceRequirement[],
  sort: { key: BossForceSortKey; direction: SortDirection } | null,
  owned: number | null,
  characterLevel: number | null
): BossForceRequirement[] {
  if (!sort) return [...rows]
  const sign = sort.direction === 'asc' ? 1 : -1
  return rows
    .map((row, index) => ({
      row,
      index,
      value: bossForceSortValue(row, sort.key, owned, characterLevel)
    }))
    .sort((a, b) => {
      if (a.value !== null && b.value !== null && a.value !== b.value) {
        return (a.value - b.value) * sign
      }
      return a.index - b.index
    })
    .map(({ row }) => row)
}

function parseForceValue(raw: unknown): number | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const value = Number(String(raw).replace(/,/g, ''))
  return Number.isFinite(value) && value >= 0 ? value : null
}

/** 능력치 응답의 아케인포스·어센틱포스 (응답이 비었거나 값이 없으면 null) */
export function parseForceFromStat(stat: CharacterStatResponse | null | undefined): {
  arcane: number | null
  authentic: number | null
} {
  const finalStat = Array.isArray(stat?.final_stat) ? stat.final_stat : []
  const find = (name: string): number | null =>
    parseForceValue(finalStat.find((s) => s?.stat_name === name)?.stat_value)
  return { arcane: find('아케인포스'), authentic: find('어센틱포스') }
}
