import type { PotentialOptionCandidate, PotentialOptionTable } from '@shared/types'
import { POTENTIAL_METHODS, type PotentialMethod } from './probability'
import {
  POTENTIAL_GRADE_ORDER,
  getPotentialAppraisalCost,
  getPotentialResetCost,
  getSoulPotentialResetCost
} from './potential'

/**
 * 잠재능력·큐브 기댓값 계산기.
 * - 등급 상승: 공식 등급 상승 확률(probability.ts POTENTIAL_METHODS)과 등급 상승 보장 횟수(천장)
 * - 옵션 목표: 공식 홈페이지 옵션 확률표(줄마다의 후보·확률)로 세 줄 조합을 모두 따져, 목표를 채우는 확률을 구한다
 *   (쓸만한 스킬·피격 후 무적시간은 한 줄, 피격 시 데미지 무시·피격 시 무적은 두 줄까지 — 넘치면 빼고 나머지 확률을 다시 나눈다)
 */

export type PotentialGrade = (typeof POTENTIAL_GRADE_ORDER)[number]

/** 소울 잠재능력 재설정의 옵션 확률표 표시 (CubeItemID가 아니다) */
export const SOUL_OPTION_TABLE_ID = 'soul'

/** 계산기에서 고르는 재설정 방식 → 옵션 확률표 종류 (공식 홈페이지 확률형 아이템 CubeItemID) */
const OPTION_TABLE_ID_BY_METHOD: Record<string, string> = {
  'potential-reset': '5062010',
  'additional-reset': '5062500',
  black: '5062010',
  red: '5062009',
  artisan: '2711004',
  master: '2711003',
  strange: '2711000',
  'additional-cube': '5062500',
  'strange-additional': '2730002',
  // 소울 잠재능력은 큐브 확률표가 아니라 소울 잠재능력 확률표(등급·증폭 단계)를 쓴다
  'soul-reset': SOUL_OPTION_TABLE_ID
}

export interface PotentialCalcMethod extends PotentialMethod {
  optionTableId: string
  /** 이 방식을 쓸 수 있는 가장 낮은 등급 (프라임 큐브는 레전드리 전용) */
  minGrade: PotentialGrade
  /** 이 방식으로 오를 수 있는 가장 높은 등급 */
  maxGrade: PotentialGrade
  /** 첫 번째 줄을 고정하고 2·3번째 줄만 재설정하는 방식 (프라임 큐브·프라임 에디셔널 큐브) */
  fixedFirstLine?: boolean
}

/** 레전드리 전용 · 첫 번째 줄 고정 후 2·3번째 줄만 재설정하는 프라임 큐브 계열 */
const PRIME_CALC_METHODS: readonly PotentialCalcMethod[] = [
  {
    id: 'prime',
    label: '프라임 큐브',
    tab: 'cube',
    variant: 'main',
    names: ['프라임 큐브'],
    rates: [null, null, null],
    guarantee: null,
    optionTableId: '5062010',
    minGrade: '레전드리',
    maxGrade: '레전드리',
    fixedFirstLine: true
  },
  {
    id: 'prime-additional',
    label: '프라임 에디셔널 큐브',
    tab: 'cube',
    variant: 'additional',
    names: ['프라임 에디셔널 큐브'],
    rates: [null, null, null],
    guarantee: null,
    optionTableId: '5062500',
    minGrade: '레전드리',
    maxGrade: '레전드리',
    fixedFirstLine: true
  }
]

export const POTENTIAL_CALC_METHODS: readonly PotentialCalcMethod[] = [
  ...POTENTIAL_METHODS.flatMap((method) => {
    const optionTableId = OPTION_TABLE_ID_BY_METHOD[method.id]
    if (!optionTableId) return []
    const lastRate = method.rates.reduce<number>(
      (last, rate, index) => (rate != null ? index : last),
      -1
    )
    return [
      {
        ...method,
        optionTableId,
        minGrade: '레어' as PotentialGrade,
        maxGrade: POTENTIAL_GRADE_ORDER[lastRate + 1]
      }
    ]
  }),
  ...PRIME_CALC_METHODS
]

/** 소울 잠재능력 재설정인지 (장비 분류·레벨 대신 증폭 단계로 확률표를 찾고, 비용이 등급별 고정) */
export function isSoulPotentialMethod(method: Pick<PotentialCalcMethod, 'optionTableId'>): boolean {
  return method.optionTableId === SOUL_OPTION_TABLE_ID
}

/** 첫 번째 줄을 고정하고 2·3번째 줄만 재설정하는 프라임 큐브 방식인지 */
export function isFixedFirstLineMethod(
  method: Pick<PotentialCalcMethod, 'fixedFirstLine'>
): boolean {
  return Boolean(method.fixedFirstLine)
}

/** 공식 홈페이지 장비 분류 (번호 = 확률 검색의 nPartsType) */
export const POTENTIAL_PARTS: ReadonlyArray<{ id: number; label: string }> = [
  { id: 1, label: '무기' },
  { id: 2, label: '엠블렘' },
  { id: 3, label: '보조무기' },
  { id: 4, label: '포스실드, 소울링' },
  { id: 5, label: '방패' },
  { id: 6, label: '모자' },
  { id: 7, label: '상의' },
  { id: 8, label: '한벌옷' },
  { id: 9, label: '하의' },
  { id: 10, label: '신발' },
  { id: 11, label: '장갑' },
  { id: 12, label: '망토' },
  { id: 13, label: '벨트' },
  { id: 14, label: '어깨장식' },
  { id: 15, label: '얼굴장식' },
  { id: 16, label: '눈장식' },
  { id: 17, label: '귀고리' },
  { id: 18, label: '반지' },
  { id: 19, label: '펜던트' },
  { id: 20, label: '기계심장' }
]

const PART_ID_BY_SLOT: Record<string, number> = {
  무기: 1,
  엠블렘: 2,
  모자: 6,
  상의: 7,
  하의: 9,
  신발: 10,
  장갑: 11,
  망토: 12,
  벨트: 13,
  어깨장식: 14,
  얼굴장식: 15,
  눈장식: 16,
  귀고리: 17,
  반지1: 18,
  반지2: 18,
  반지3: 18,
  반지4: 18,
  펜던트: 19,
  펜던트2: 19,
  '기계 심장': 20
}

/** 착용 장비 칸·종류(item_equipment_part)로 공식 장비 분류를 찾는다. 잠재능력이 없는 칸이면 null */
export function getPotentialPartId(slot: string, part: string): number | null {
  if (slot === '보조무기') {
    if (/포스실드|소울링/.test(part)) return 4
    if (part.includes('방패')) return 5
    return 3
  }
  if (slot === '상의' && part.includes('한벌옷')) return 8
  return PART_ID_BY_SLOT[slot] ?? null
}

export type PotentialStatKey =
  | 'STR'
  | 'DEX'
  | 'INT'
  | 'LUK'
  | 'allStat'
  | 'STRPerLevel'
  | 'DEXPerLevel'
  | 'INTPerLevel'
  | 'LUKPerLevel'
  | 'maxHp'
  | 'attack'
  | 'magic'
  | 'attackFlat'
  | 'magicFlat'
  | 'boss'
  | 'ignoreDefense'
  | 'damage'
  | 'critDamage'
  | 'critRate'
  | 'cooldown'
  | 'meso'
  | 'drop'

export const POTENTIAL_TARGET_OPTIONS: ReadonlyArray<{
  key: PotentialStatKey
  label: string
  /** 빈 문자열은 % 없는 수치 (공격력 +14, 레벨 당 STR +2) */
  unit: '%' | '초' | ''
}> = [
  { key: 'STR', label: 'STR', unit: '%' },
  { key: 'DEX', label: 'DEX', unit: '%' },
  { key: 'INT', label: 'INT', unit: '%' },
  { key: 'LUK', label: 'LUK', unit: '%' },
  { key: 'allStat', label: '올스탯', unit: '%' },
  { key: 'STRPerLevel', label: '레벨 당 STR', unit: '' },
  { key: 'DEXPerLevel', label: '레벨 당 DEX', unit: '' },
  { key: 'INTPerLevel', label: '레벨 당 INT', unit: '' },
  { key: 'LUKPerLevel', label: '레벨 당 LUK', unit: '' },
  { key: 'maxHp', label: '최대 HP', unit: '%' },
  { key: 'attack', label: '공격력', unit: '%' },
  { key: 'magic', label: '마력', unit: '%' },
  { key: 'attackFlat', label: '공격력', unit: '' },
  { key: 'magicFlat', label: '마력', unit: '' },
  { key: 'boss', label: '보스 몬스터 데미지', unit: '%' },
  { key: 'ignoreDefense', label: '몬스터 방어율 무시', unit: '%' },
  { key: 'damage', label: '데미지', unit: '%' },
  { key: 'critDamage', label: '크리티컬 데미지', unit: '%' },
  { key: 'critRate', label: '크리티컬 확률', unit: '%' },
  { key: 'cooldown', label: '스킬 재사용 대기시간', unit: '초' },
  { key: 'meso', label: '메소 획득량', unit: '%' },
  { key: 'drop', label: '아이템 드롭률', unit: '%' }
]

// 수치는 소수점도 읽는다 (소울 잠재능력 `STR +1.5%`·`올스탯 +1.5%`)
const STAT_PATTERNS: Record<PotentialStatKey, RegExp[]> = {
  // 주스탯 %에는 올스탯 %도 더한다
  STR: [/^STR \+(\d+(?:\.\d+)?)%$/, /^올스탯 \+(\d+(?:\.\d+)?)%$/],
  DEX: [/^DEX \+(\d+(?:\.\d+)?)%$/, /^올스탯 \+(\d+(?:\.\d+)?)%$/],
  INT: [/^INT \+(\d+(?:\.\d+)?)%$/, /^올스탯 \+(\d+(?:\.\d+)?)%$/],
  LUK: [/^LUK \+(\d+(?:\.\d+)?)%$/, /^올스탯 \+(\d+(?:\.\d+)?)%$/],
  allStat: [/^올스탯 \+(\d+(?:\.\d+)?)%$/],
  STRPerLevel: [/^캐릭터 기준 \d+레벨 당 STR \+(\d+(?:\.\d+)?)$/],
  DEXPerLevel: [/^캐릭터 기준 \d+레벨 당 DEX \+(\d+(?:\.\d+)?)$/],
  INTPerLevel: [/^캐릭터 기준 \d+레벨 당 INT \+(\d+(?:\.\d+)?)$/],
  LUKPerLevel: [/^캐릭터 기준 \d+레벨 당 LUK \+(\d+(?:\.\d+)?)$/],
  maxHp: [/^최대 HP \+(\d+(?:\.\d+)?)%$/],
  attack: [/^공격력 \+(\d+(?:\.\d+)?)%$/],
  magic: [/^마력 \+(\d+(?:\.\d+)?)%$/],
  attackFlat: [/^공격력 \+(\d+(?:\.\d+)?)$/],
  magicFlat: [/^마력 \+(\d+(?:\.\d+)?)$/],
  boss: [/^보스 몬스터 데미지 \+(\d+(?:\.\d+)?)%$/],
  ignoreDefense: [/^몬스터 방어율 무시 \+(\d+(?:\.\d+)?)%$/],
  damage: [/^데미지 \+(\d+(?:\.\d+)?)%$/],
  critDamage: [/^크리티컬 데미지 \+(\d+(?:\.\d+)?)%$/],
  critRate: [/^크리티컬 확률 \+(\d+(?:\.\d+)?)%$/],
  cooldown: [/^스킬 재사용 대기시간 -(\d+)초$/],
  meso: [/^메소 획득량 \+(\d+(?:\.\d+)?)%$/],
  drop: [/^아이템 드롭률 \+(\d+(?:\.\d+)?)%$/]
}

/** 옵션 한 줄이 목표 옵션에 더하는 값 (해당 없으면 0) */
export function getOptionContribution(name: string, key: PotentialStatKey): number {
  for (const pattern of STAT_PATTERNS[key]) {
    const match = pattern.exec(name)
    if (match) return Number(match[1])
  }
  return 0
}

/** 세 줄 중 몇 줄까지만 붙는 옵션 묶음 */
function getLimitGroup(name: string): { group: string; max: number } | null {
  if (name.startsWith('<쓸만한')) return { group: 'usefulSkill', max: 1 }
  if (name.startsWith('피격 후 무적시간')) return { group: 'invincibleTime', max: 1 }
  if (/^피격 시 \d+% 확률로 데미지의 \d+% 무시$/.test(name)) {
    return { group: 'damageIgnore', max: 2 }
  }
  if (/^피격 시 \d+% 확률로 \d+초간 무적$/.test(name)) return { group: 'invincibleChance', max: 2 }
  return null
}

function normalizeEquipOptionName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, '')
    .replace(/\s*:\s*/g, ' ')
    .replace(/보스 몬스터 공격 시 데미지/g, '보스 몬스터 데미지')
    .replace(/모든 스킬의 재사용 대기시간/g, '스킬 재사용 대기시간')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 착용 장비의 잠재능력 옵션 문자열을 공식 확률표의 옵션 이름으로 맞춘다. 없으면 null */
export function matchEquipmentOptionToTable(
  equipOption: string | null | undefined,
  lineOptions: readonly Pick<PotentialOptionCandidate, 'name'>[]
): string | null {
  if (!equipOption) return null
  const normalized = normalizeEquipOptionName(equipOption)
  if (!normalized) return null
  const matched = lineOptions.find(
    (candidate) => normalizeEquipOptionName(candidate.name) === normalized
  )
  return matched?.name ?? null
}

export interface PotentialOptionCondition {
  key: PotentialStatKey
  /** 세 줄 합계가 이 값 이상 */
  min: number
}

export interface PotentialOptionProbabilityOptions {
  /** 첫 번째 줄을 고정하고 2·3번째 줄만 재설정하는 방식 (프라임 큐브) */
  fixedFirstLine?: boolean
  /** 고정된 첫 번째 줄 옵션 이름 (없으면 목표 옵션에 기여하지 않는 옵션으로 본다) */
  fixedFirstOption?: string | null
}

const SUM_EPSILON = 1e-9
const MAIN_STATS = new Set(['STR', 'DEX', 'INT', 'LUK'])
const PER_LEVEL_OPTION_PATTERN = /^캐릭터 기준 (\d+)레벨 당 (.+?)\s+\+(\d+(?:\.\d+)?)$/
const NUMERIC_OPTION_PATTERN = /^(.+?)\s+([+-])(\d+(?:\.\d+)?)(%|초)?$/

interface CompiledTarget {
  min: number
  getContribution: (name: string) => number
}

interface ParsedLineOption {
  featureKey: string
  getContribution: (candidateName: string) => number
}

function parseNumericOption(
  name: string
): { label: string; sign: '+' | '-'; value: number; unit: string } | null {
  const match = NUMERIC_OPTION_PATTERN.exec(name)
  if (!match) return null
  const value = Number(match[3])
  if (!Number.isFinite(value) || value <= 0) return null
  return {
    label: match[1],
    sign: match[2] as '+' | '-',
    value,
    unit: match[4] ?? ''
  }
}

function parsePerLevelOption(name: string): { stat: string; perLevelValue: number } | null {
  const match = PER_LEVEL_OPTION_PATTERN.exec(name)
  if (!match) return null
  const step = Number(match[1])
  const value = Number(match[3])
  if (!Number.isFinite(step) || step <= 0 || !Number.isFinite(value) || value <= 0) return null
  return { stat: match[2], perLevelValue: value / step }
}

/** 공식 확률표 옵션 문자열을 "이상" 비교용 종류·기여도 계산 함수로 바꾼다 */
function parseLineOptionFeature(rawName: string): ParsedLineOption {
  const name = rawName.trim()
  const perLevel = parsePerLevelOption(name)
  if (perLevel) {
    return {
      featureKey: `perLevel:${perLevel.stat}`,
      getContribution: (candidateName) => {
        const parsed = parsePerLevelOption(candidateName.trim())
        return parsed && parsed.stat === perLevel.stat ? parsed.perLevelValue : 0
      }
    }
  }

  const numeric = parseNumericOption(name)
  if (numeric) {
    // 주스탯(STR/DEX/INT/LUK) % 및 고정 수치에는 같은 단위의 올스탯도 포함한다
    if (
      numeric.sign === '+' &&
      MAIN_STATS.has(numeric.label) &&
      (numeric.unit === '%' || numeric.unit === '')
    ) {
      return {
        featureKey: `stat:${numeric.label}:${numeric.unit}`,
        getContribution: (candidateName) => {
          const parsed = parseNumericOption(candidateName.trim())
          if (!parsed || parsed.sign !== '+' || parsed.unit !== numeric.unit) return 0
          return parsed.label === numeric.label || parsed.label === '올스탯' ? parsed.value : 0
        }
      }
    }
    return {
      featureKey: `num:${numeric.label}:${numeric.sign}:${numeric.unit}`,
      getContribution: (candidateName) => {
        const parsed = parseNumericOption(candidateName.trim())
        if (
          !parsed ||
          parsed.label !== numeric.label ||
          parsed.sign !== numeric.sign ||
          parsed.unit !== numeric.unit
        ) {
          return 0
        }
        return parsed.value
      }
    }
  }

  return {
    featureKey: `exact:${name}`,
    getContribution: (candidateName) => (candidateName.trim() === name ? 1 : 0)
  }
}

function compileLineTargets(targetLines: readonly (string | null | undefined)[]): CompiledTarget[] {
  const chosen = targetLines.map((line) => line?.trim() ?? '').filter((line) => line.length > 0)
  if (chosen.length === 0) return []

  // 선택한 줄들에서 고유한 옵션 종류를 모은 뒤, 각 종류의 목표 합계는 선택한 모든 줄의 기여도를 더해 계산한다
  // (예: STR +12% · STR +9% · 올스탯 +9% → STR 30% 이상 & 올스탯 9% 이상으로 이중 계산을 막는다)
  const features = new Map<string, ParsedLineOption>()
  for (const name of chosen) {
    const parsed = parseLineOptionFeature(name)
    if (!features.has(parsed.featureKey)) {
      features.set(parsed.featureKey, parsed)
    }
  }

  return Array.from(features.values()).map((feature) => ({
    min: chosen.reduce((sum, name) => sum + feature.getContribution(name), 0),
    getContribution: feature.getContribution
  }))
}

function evaluateTargetProbability(
  table: PotentialOptionTable,
  targets: readonly CompiledTarget[],
  options?: PotentialOptionProbabilityOptions & {
    /** 고정된 첫 번째 줄의 기여도를 목표 합계에 포함할지 (합계 목표: true, 줄별 목표: false) */
    includeFixedFirstInSums?: boolean
  }
): number {
  const active = targets.filter((target) => target.min > 0)
  if (active.length === 0) return 1
  const lines = table.lines.map((line) =>
    line.map((option) => ({
      rate: option.rate / 100,
      limit: getLimitGroup(option.name),
      contributions: active.map((target) => target.getContribution(option.name))
    }))
  )
  if (lines.length === 0) return 0

  const walk = (lineIndex: number, sums: number[], groupCounts: Record<string, number>): number => {
    if (lineIndex === lines.length) {
      return active.every((target, index) => sums[index] + SUM_EPSILON >= target.min) ? 1 : 0
    }
    // 한도를 다 채운 묶음은 이 줄 후보에서 빼고, 남은 후보의 확률을 다시 나눈다
    const candidates = lines[lineIndex].filter(
      (option) => !option.limit || (groupCounts[option.limit.group] ?? 0) < option.limit.max
    )
    const total = candidates.reduce((sum, option) => sum + option.rate, 0)
    if (total <= 0) return 0
    let probability = 0
    for (const option of candidates) {
      const nextCounts = option.limit
        ? { ...groupCounts, [option.limit.group]: (groupCounts[option.limit.group] ?? 0) + 1 }
        : groupCounts
      const nextSums = sums.map((sum, index) => sum + option.contributions[index])
      probability += (option.rate / total) * walk(lineIndex + 1, nextSums, nextCounts)
    }
    return probability
  }

  if (options?.fixedFirstLine) {
    if (lines.length < 2) return 0
    const fixedName = options.fixedFirstOption?.trim() ?? ''
    const initialSums =
      options.includeFixedFirstInSums && fixedName
        ? active.map((target) => target.getContribution(fixedName))
        : active.map(() => 0)
    const fixedLimit = fixedName ? getLimitGroup(fixedName) : null
    const initialGroupCounts: Record<string, number> = fixedLimit ? { [fixedLimit.group]: 1 } : {}
    // 첫 번째 줄은 고정하고 2·3번째 줄만 굴린다
    return walk(1, initialSums, initialGroupCounts)
  }

  return walk(
    0,
    active.map(() => 0),
    {}
  )
}

/** 한 번 재설정했을 때 세 줄이 모든 조건을 채울 확률 (0~1). 조건이 없으면 1 */
export function getOptionTargetProbability(
  table: PotentialOptionTable,
  conditions: readonly PotentialOptionCondition[],
  options?: PotentialOptionProbabilityOptions
): number {
  const targets = conditions
    .filter((condition) => condition.min > 0)
    .map((condition) => ({
      min: condition.min,
      getContribution: (name: string) => getOptionContribution(name, condition.key)
    }))
  return evaluateTargetProbability(table, targets, {
    ...options,
    includeFixedFirstInSums: true
  })
}

export type PotentialLineTargets = [string, string, string]

export const EMPTY_LINE_TARGETS: readonly [string, string, string] = ['', '', '']

/**
 * 새로 받은 공식 확률표에 없는 줄별 목표를 비운다.
 * 빈 확률표(`lines.length === 0`, 옵션 확률이 없는 분류·레벨)에서는 기존 선택을 유지해
 * 화면에서 `-`로 해제하거나 장비 레벨을 되돌릴 수 있게 둔다.
 */
export function pruneLineTargetsForTable(
  lineTargets: readonly [string, string, string],
  table: PotentialOptionTable | null,
  fixedFirstLine = false
): PotentialLineTargets {
  if (!table || table.lines.length === 0) return [lineTargets[0], lineTargets[1], lineTargets[2]]
  return [0, 1, 2].map((index) => {
    if (fixedFirstLine && index === 0) return ''
    const selected = lineTargets[index]
    if (!selected) return ''
    return table.lines[index]?.some((option) => option.name === selected) ? selected : ''
  }) as PotentialLineTargets
}

/**
 * 선택한 줄별 옵션 이상의 옵션이 한 번 재설정으로 뜰 확률 (0~1). 선택한 옵션이 없으면 1.
 * - 줄 순서와 상관없이 선택한 옵션의 종류별 합계 이상이면 성공으로 본다 (주스탯에는 올스탯도 포함).
 * - `fixedFirstLine`이면 첫 번째 줄은 고정(`fixedFirstOption`의 한도 묶음만 반영)하고 2·3번째 줄만 굴려
 *   `targetLines`에 넣은 2·3번째 줄 목표를 채울 확률을 구한다.
 */
export function getLineTargetProbability(
  table: PotentialOptionTable,
  targetLines: readonly (string | null | undefined)[],
  options?: PotentialOptionProbabilityOptions
): number {
  const targets = compileLineTargets(targetLines)
  return evaluateTargetProbability(table, targets, {
    ...options,
    includeFixedFirstInSums: false
  })
}

/** 성공 확률 p(0~1), 보장 횟수 N이면 기대 시도 횟수 = (1 - (1-p)^N) / p (N번째에는 반드시 오른다) */
export function getExpectedGradeUpAttempts(probability: number, guarantee: number | null): number {
  if (guarantee != null && guarantee >= 1) {
    if (probability <= 0) return guarantee
    return (1 - (1 - probability) ** guarantee) / probability
  }
  return probability > 0 ? 1 / probability : Number.POSITIVE_INFINITY
}

export interface PotentialCalcInput {
  method: PotentialCalcMethod
  /** 썬데이 메이플 미라클 타임 — 등급 상승 확률 2배 (옵션 확률·천장은 그대로) */
  miracleTime?: boolean
  level: number
  currentGrade: PotentialGrade
  targetGrade: PotentialGrade
  /** 목표 등급에서 세 줄이 목표를 채울 확률 (0~1, 옵션 목표가 없으면 null) */
  optionProbability: number | null
  /** 큐브 방식일 때 1회 감정 비용에 더할 등록 큐브 가격 (메소) */
  cubeUnitPrice?: number
}

export interface PotentialCalcStage {
  /** 등급 상승 단계면 오르기 전 등급, 옵션 단계면 null */
  fromGrade: PotentialGrade | null
  /** 1회 성공 확률 (0~1) */
  probability: number
  attempts: number
  /** 재설정 메소(잠재능력 재설정) 또는 감정 메소(큐브) */
  meso: number
}

export interface PotentialCalcResult {
  stages: PotentialCalcStage[]
  attempts: number
  meso: number
}

/** 1회 재설정 메소 — 잠재능력 재설정은 재설정 전 등급·레벨별 비용, 소울 잠재능력은 등급별 고정, 큐브는 감정 비용 + 등록한 큐브 가격 */
export function getPotentialAttemptMeso(
  method: PotentialCalcMethod,
  level: number,
  grade: PotentialGrade,
  cubeUnitPrice = 0
): number {
  if (isSoulPotentialMethod(method)) return getSoulPotentialResetCost(grade) ?? 0
  if (method.tab === 'potential') return getPotentialResetCost(level, grade, method.variant) ?? 0
  const unitPrice =
    Number.isFinite(cubeUnitPrice) && cubeUnitPrice > 0 ? Math.floor(cubeUnitPrice) : 0
  return getPotentialAppraisalCost(level) + unitPrice
}

/** 입력이 맞지 않거나(등급 순서·방식의 최고 등급) 목표 옵션이 나올 수 없으면 null */
export function calculatePotentialExpectation(
  input: PotentialCalcInput
): PotentialCalcResult | null {
  const { method, level, currentGrade, targetGrade, optionProbability } = input
  const miracleTime = input.miracleTime ?? false
  const cubeUnitPrice = input.cubeUnitPrice ?? 0
  const from = POTENTIAL_GRADE_ORDER.indexOf(currentGrade)
  const to = POTENTIAL_GRADE_ORDER.indexOf(targetGrade)
  const min = POTENTIAL_GRADE_ORDER.indexOf(method.minGrade)
  const max = POTENTIAL_GRADE_ORDER.indexOf(method.maxGrade)
  if (!Number.isFinite(level) || level < 0 || from < min || to < from || to > max) return null
  if (optionProbability != null && optionProbability <= 0) return null

  const stages: PotentialCalcStage[] = []
  for (let index = from; index < to; index += 1) {
    const rate = method.rates[index]
    if (rate == null) return null
    const probability = Math.min(1, (rate / 100) * (miracleTime ? 2 : 1))
    const attempts = getExpectedGradeUpAttempts(probability, method.guarantee?.[index] ?? null)
    const grade = POTENTIAL_GRADE_ORDER[index]
    stages.push({
      fromGrade: grade,
      probability,
      attempts,
      meso: attempts * getPotentialAttemptMeso(method, level, grade, cubeUnitPrice)
    })
  }

  if (optionProbability != null) {
    // 등급이 오르는 재설정에서도 새 등급 옵션이 한 번 나오므로, 오르고 나서는 (1 - p) / p번 더 돌린다
    const attempts =
      from === to ? 1 / optionProbability : (1 - optionProbability) / optionProbability
    stages.push({
      fromGrade: null,
      probability: optionProbability,
      attempts,
      meso: attempts * getPotentialAttemptMeso(method, level, targetGrade, cubeUnitPrice)
    })
  }

  return {
    stages,
    attempts: stages.reduce((sum, stage) => sum + stage.attempts, 0),
    meso: stages.reduce((sum, stage) => sum + stage.meso, 0)
  }
}
