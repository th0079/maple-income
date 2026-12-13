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

/** 목표로 고르는 옵션 — 자주 쓰는 옵션 또는 그 밖에 확률표에 나오는 옵션(`num|이름|부호|단위` 수치, `exact|이름` 수치 없음) */
export type PotentialTargetKey = PotentialStatKey | `num|${string}` | `exact|${string}`

export interface PotentialTargetOption {
  key: PotentialTargetKey
  label: string
  unit: string
  /** 최소값을 정할 수 있는지 (쓸만한 스킬 등은 나왔는지만 본다) */
  hasValue: boolean
}

export interface PotentialOptionCondition {
  key: PotentialTargetKey
  /** 이 값 이상 */
  min: number
}

/** 최소값을 정하지 않은 조건 — 값과 상관없이 그 옵션이 나오면 된다 */
export const ANY_VALUE_MIN = 1e-6

/** 메이플 옥션의 잠재능력 검색처럼 거는 조건 묶음. 안의 조건은 모두 채워야 한다 */
export interface PotentialTargetGroup {
  /** 합산 — true면 조건마다 세 줄 합계, false면 조건마다 서로 다른 한 줄이 최소값 이상 */
  sum: boolean
  conditions: readonly PotentialOptionCondition[]
}

export interface PotentialOptionProbabilityOptions {
  /** 첫 번째 줄을 고정하고 2·3번째 줄만 재설정하는 방식 (프라임 큐브) */
  fixedFirstLine?: boolean
  /** 고정된 첫 번째 줄 옵션 이름 (없으면 목표 옵션에 기여하지 않는 옵션으로 본다) */
  fixedFirstOption?: string | null
}

const SUM_EPSILON = 1e-9
const MAIN_STATS = new Set(['STR', 'DEX', 'INT', 'LUK'])
const NUMERIC_OPTION_PATTERN = /^(.+?)\s+([+-])(\d+(?:\.\d+)?)(%|초)?$/

interface CompiledTarget {
  min: number
  getContribution: (name: string) => number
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

/** 옵션 한 줄이 목표 옵션에 더하는 값 (해당 없으면 0, 수치 없는 옵션은 1) */
export function getTargetContribution(name: string, key: PotentialTargetKey): number {
  if (key.startsWith('exact|')) return name.trim() === key.slice('exact|'.length) ? 1 : 0
  if (!key.startsWith('num|')) return getOptionContribution(name, key as PotentialStatKey)
  const [, label, sign, unit] = key.split('|')
  const parsed = parseNumericOption(name.trim())
  if (!parsed || parsed.sign !== sign || parsed.unit !== unit) return 0
  // 주스탯 고정 수치에는 올스탯 고정 수치도 더한다
  const matched = parsed.label === label || (MAIN_STATS.has(label) && parsed.label === '올스탯')
  return matched ? parsed.value : 0
}

/** 고른 옵션의 화면 표시 */
export function describeTargetKey(key: PotentialTargetKey): PotentialTargetOption {
  if (key.startsWith('exact|')) {
    return { key, label: key.slice('exact|'.length), unit: '', hasValue: false }
  }
  if (key.startsWith('num|')) {
    const [, label, , unit] = key.split('|')
    return { key, label, unit, hasValue: true }
  }
  const option = POTENTIAL_TARGET_OPTIONS.find((candidate) => candidate.key === key)
  return { key, label: option?.label ?? key, unit: option?.unit ?? '', hasValue: true }
}

/** 확률표에 나오는 옵션만 고를 수 있게 모은다 — 자주 쓰는 옵션 먼저, 그다음 나머지 수치 옵션·수치 없는 옵션 */
export function getAvailableTargetOptions(
  lines: ReadonlyArray<readonly Pick<PotentialOptionCandidate, 'name'>[]>
): PotentialTargetOption[] {
  const names = [...new Set(lines.flatMap((line) => line.map((option) => option.name.trim())))]
  const contributes = (name: string, key: PotentialStatKey): boolean =>
    getOptionContribution(name, key) > 0
  const common = POTENTIAL_TARGET_OPTIONS.filter((option) =>
    names.some((name) => contributes(name, option.key))
  )
  const others = new Set<PotentialTargetKey>()
  for (const name of names) {
    if (POTENTIAL_TARGET_OPTIONS.some((option) => contributes(name, option.key))) continue
    const numeric = parseNumericOption(name)
    others.add(numeric ? `num|${numeric.label}|${numeric.sign}|${numeric.unit}` : `exact|${name}`)
  }
  return [
    ...common.map((option) => describeTargetKey(option.key)),
    ...[...others]
      .map(describeTargetKey)
      .sort(
        (a, b) =>
          Number(b.hasValue) - Number(a.hasValue) ||
          `${a.label} ${a.unit}`.localeCompare(`${b.label} ${b.unit}`, 'ko')
      )
  ]
}

interface CompiledGroup {
  sum: boolean
  /** 묶음의 조건이 기여값 배열(LineCandidate.contributions)에서 차지하는 자리 */
  targets: ReadonlyArray<CompiledTarget & { index: number }>
}

interface LineCandidate {
  rate: number
  limit: ReturnType<typeof getLimitGroup>
  contributions: number[]
}

/** 묶음의 조건에 자리를 매긴다. 합산을 끈 조건은 그 줄이 최소값 이상인지(1/0)만 본다 */
function compileGroups(groups: readonly PotentialTargetGroup[]): CompiledGroup[] {
  let nextIndex = 0
  return groups
    .map(({ sum, conditions }) => ({
      sum,
      conditions: conditions.filter((condition) => condition.min > 0)
    }))
    .filter(({ conditions }) => conditions.length > 0)
    .map(({ sum, conditions }) => ({
      sum,
      targets: conditions.map(({ key, min }) => {
        const index = nextIndex++
        if (sum) return { index, min, getContribution: (name) => getTargetContribution(name, key) }
        return {
          index,
          min: 1,
          getContribution: (name) => (getTargetContribution(name, key) + SUM_EPSILON >= min ? 1 : 0)
        }
      })
    }))
}

/** 조건마다 서로 다른 줄을 하나씩 맞출 수 있는지 */
function matchDistinctLines(
  picked: readonly LineCandidate[],
  targets: CompiledGroup['targets'],
  targetIndex = 0,
  usedLines = 0
): boolean {
  if (targetIndex === targets.length) return true
  return picked.some(
    (line, lineIndex) =>
      (usedLines & (1 << lineIndex)) === 0 &&
      line.contributions[targets[targetIndex].index] > 0 &&
      matchDistinctLines(picked, targets, targetIndex + 1, usedLines | (1 << lineIndex))
  )
}

function isGroupSatisfied(group: CompiledGroup, picked: readonly LineCandidate[]): boolean {
  if (!group.sum) return matchDistinctLines(picked, group.targets)
  return group.targets.every(
    ({ index, min }) =>
      picked.reduce((sum, line) => sum + line.contributions[index], 0) + SUM_EPSILON >= min
  )
}

/** 목표에 더하는 값과 줄 수 제한 묶음이 같은 후보는 결과가 같으므로 확률을 더해 하나로 본다 (세 줄 조합 수를 줄인다) */
function mergeLineCandidates(
  line: PotentialOptionTable['lines'][number],
  targets: readonly CompiledTarget[]
): LineCandidate[] {
  const merged = new Map<string, LineCandidate>()
  for (const option of line) {
    const limit = getLimitGroup(option.name)
    const contributions = targets.map((target) => target.getContribution(option.name))
    const key = `${limit?.group ?? ''}|${contributions.join(',')}`
    const same = merged.get(key)
    if (same) same.rate += option.rate / 100
    else merged.set(key, { rate: option.rate / 100, limit, contributions })
  }
  return [...merged.values()]
}

/**
 * 한 번 재설정했을 때 세 줄이 조건 묶음을 하나라도 채울 확률 (0~1).
 * 묶음 안의 조건은 모두(그리고), 묶음끼리는 하나만(또는) 채우면 되고, 여러 묶음을 함께 채우는 조합도 한 번만 센다.
 * 조건이 없는 묶음은 빼고, 남는 묶음이 없으면 1
 */
export function getOptionTargetProbability(
  table: PotentialOptionTable,
  targetGroups: readonly PotentialTargetGroup[],
  options?: PotentialOptionProbabilityOptions
): number {
  const groups = compileGroups(targetGroups)
  if (groups.length === 0) return 1
  const targets = groups.flatMap((group) => group.targets)
  const lines = table.lines.map((line) => mergeLineCandidates(line, targets))
  if (lines.length === 0) return 0

  const walk = (
    lineIndex: number,
    picked: readonly LineCandidate[],
    groupCounts: Record<string, number>
  ): number => {
    if (lineIndex === lines.length) {
      return groups.some((group) => isGroupSatisfied(group, picked)) ? 1 : 0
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
      probability += (option.rate / total) * walk(lineIndex + 1, [...picked, option], nextCounts)
    }
    return probability
  }

  if (!options?.fixedFirstLine) return walk(0, [], {})
  // 첫 번째 줄은 고정하고 2·3번째 줄만 굴린다
  if (lines.length < 2) return 0
  const fixedName = options.fixedFirstOption?.trim() ?? ''
  if (!fixedName) return walk(1, [], {})
  const [fixedLine] = mergeLineCandidates([{ name: fixedName, rate: 100 }], targets)
  return walk(1, [fixedLine], fixedLine.limit ? { [fixedLine.limit.group]: 1 } : {})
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
