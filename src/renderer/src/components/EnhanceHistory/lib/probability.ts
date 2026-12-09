import type { StarforceEventInfo, StarforceHistoryItem } from '@shared/types'
import type { PotentialLikeHistoryItem } from '../types'
import { STARFORCE_REVAMP_DATE } from './dates'
import {
  getRepresentativeOptionGrade,
  isCubePulseEnhancerUse,
  isMiracleTimeApplied,
  POTENTIAL_GRADE_ORDER
} from './potential'
import {
  getAppliedStarforceEvents,
  isAppliedFlag,
  isStarforceNonMesoUse,
  parseDiscountRate
} from './starforce'

// ── 스타포스 ────────────────────────────────────────────

/** 15성 이상 구간의 공식 확률 (%). 성공·파괴 외 나머지는 실패(유지·하락) */
export interface StarforceRate {
  fromStar: number
  success: number
  destroy: number
}

export { STARFORCE_REVAMP_DATE }

/** 개편 후 (2025.03.20~) 15성 이상 확률 */
export const STARFORCE_RATES: readonly StarforceRate[] = [
  { fromStar: 15, success: 30, destroy: 2.1 },
  { fromStar: 16, success: 30, destroy: 2.1 },
  { fromStar: 17, success: 15, destroy: 6.8 },
  { fromStar: 18, success: 15, destroy: 6.8 },
  { fromStar: 19, success: 15, destroy: 8.5 },
  { fromStar: 20, success: 30, destroy: 10.5 },
  { fromStar: 21, success: 15, destroy: 12.75 },
  { fromStar: 22, success: 15, destroy: 17 },
  { fromStar: 23, success: 10, destroy: 18 },
  { fromStar: 24, success: 10, destroy: 18 },
  { fromStar: 25, success: 10, destroy: 18 },
  { fromStar: 26, success: 7, destroy: 18.6 },
  { fromStar: 27, success: 5, destroy: 19 },
  { fromStar: 28, success: 3, destroy: 19.4 },
  { fromStar: 29, success: 1, destroy: 19.8 }
]

/** 개편 전 (~2025.03.19) 15성 이상 확률 (최대 25성) */
const LEGACY_STARFORCE_RATES: readonly StarforceRate[] = [
  { fromStar: 15, success: 30, destroy: 2.1 },
  { fromStar: 16, success: 30, destroy: 2.1 },
  { fromStar: 17, success: 30, destroy: 2.1 },
  { fromStar: 18, success: 30, destroy: 2.8 },
  { fromStar: 19, success: 30, destroy: 2.8 },
  { fromStar: 20, success: 30, destroy: 7 },
  { fromStar: 21, success: 30, destroy: 7 },
  { fromStar: 22, success: 3, destroy: 19.4 },
  { fromStar: 23, success: 2, destroy: 29.4 },
  { fromStar: 24, success: 1, destroy: 39.6 }
]

/** 스타캐치 성공 시 성공 확률 배율 (늘어난 만큼 실패·파괴가 비율대로 줄어든다) */
const STARCATCH_MULTIPLIER = 1.05

/**
 * 스타캐치 삭제일. 이날 점검부터 스타캐치 미니게임이 없어지고 스타캐치 성공 확률 상승이 항상 적용된다
 * (API의 starcatch_result도 이후로는 null로 온다). 그 전 강화는 스타캐치에 성공한 경우에만 적용.
 */
export const STARCATCH_REMOVAL_DATE = '2026-03-19'

/** 성공·파괴 확률(0~1)에 스타캐치 성공 효과를 적용한다 */
export function applyStarcatch(
  success: number,
  destroy: number
): { success: number; destroy: number } {
  if (success >= 1) return { success, destroy }
  const boosted = Math.min(1, success * STARCATCH_MULTIPLIER)
  return { success: boosted, destroy: (destroy * (1 - boosted)) / (1 - success) }
}

function isStarcatchApplied(item: StarforceHistoryItem): boolean {
  return (
    item.date_create.slice(0, 10) >= STARCATCH_REMOVAL_DATE || isAppliedFlag(item.starcatch_result)
  )
}

/** 지금 게임에서 적용되는 15성 이상 확률 (%, 스타캐치 효과가 항상 적용된 값) */
export const CURRENT_STARFORCE_RATES: readonly StarforceRate[] = STARFORCE_RATES.map((rate) => {
  const odds = applyStarcatch(rate.success / 100, rate.destroy / 100)
  return { fromStar: rate.fromStar, success: odds.success * 100, destroy: odds.destroy * 100 }
})

/** 샤이닝 스타포스 파괴 확률 감소 (21성 이하 강화에만) */
const SHINING_DESTROY_DECREASE = 0.3
const SHINING_DESTROY_DECREASE_MAX_STAR = 21

/** 샤이닝 스타포스 기간의 15성 이상 확률 (%, 파괴 확률 30% 감소 뒤 스타캐치 효과 적용) */
export const SHINING_STARFORCE_RATES: readonly StarforceRate[] = STARFORCE_RATES.map((rate) => {
  const destroy =
    rate.fromStar <= SHINING_DESTROY_DECREASE_MAX_STAR
      ? rate.destroy * (1 - SHINING_DESTROY_DECREASE)
      : rate.destroy
  const odds = applyStarcatch(rate.success / 100, destroy / 100)
  return { fromStar: rate.fromStar, success: odds.success * 100, destroy: odds.destroy * 100 }
})

export function isLegacyStarforceAttempt(item: Pick<StarforceHistoryItem, 'date_create'>): boolean {
  return item.date_create.slice(0, 10) < STARFORCE_REVAMP_DATE
}

function getBaseStarforceRate(item: StarforceHistoryItem): StarforceRate | null {
  const table = isLegacyStarforceAttempt(item) ? LEGACY_STARFORCE_RATES : STARFORCE_RATES
  return table.find((rate) => rate.fromStar === item.before_starforce_count) ?? null
}

function parseNumbers(raw: string | undefined): number[] {
  return (raw ?? '')
    .split(',')
    .map((value) => Number(value.trim().replace('%', '')))
    .filter((value) => Number.isFinite(value))
}

/** 5·10·15성 100% 같은 확정 성공 이벤트인지 (구간 목록과 확률 목록이 같은 순서로 온다) */
function isGuaranteedByEvent(event: StarforceEventInfo, star: number): boolean {
  const rates = parseNumbers(event.success_rate)
  if (rates.length === 0) return false
  const stars = parseNumbers(event.starforce_event_range)
  const index = stars.length === rates.length ? stars.indexOf(star) : -1
  const rate = index >= 0 ? rates[index] : Math.max(...rates)
  return rate >= 100
}

/** 강화 기록 한 건의 실제 성공·파괴 확률 (0~1). 확률을 알 수 없는 강화는 null */
export function getStarforceAttemptOdds(
  item: StarforceHistoryItem
): { success: number; destroy: number } | null {
  const base = getBaseStarforceRate(item)
  if (!base) return null

  let success = base.success / 100
  let destroy = base.destroy / 100
  const events = getAppliedStarforceEvents(item)

  if (
    isAppliedFlag(item.chance_time) ||
    events.some((event) => isGuaranteedByEvent(event, item.before_starforce_count))
  ) {
    return { success: 1, destroy: 0 }
  }
  if (isAppliedFlag(item.destroy_defence)) destroy = 0
  const destroyDecrease = Math.max(
    0,
    ...events.map((event) => parseDiscountRate(event.destroy_decrease_rate))
  )
  destroy *= 1 - Math.min(1, destroyDecrease)

  if (isStarcatchApplied(item)) ({ success, destroy } = applyStarcatch(success, destroy))
  return { success, destroy }
}

/** 확률 비교에 넣는 강화인지: 15성 이상 메소 강화 (강화권·펄스 인핸서·슈페리얼 제외) */
export function isComparableStarforceAttempt(item: StarforceHistoryItem): boolean {
  return (
    item.before_starforce_count >= 15 &&
    !isStarforceNonMesoUse(item) &&
    !isAppliedFlag(item.superior_item_flag) &&
    getBaseStarforceRate(item) !== null
  )
}

export interface StarforceStageComparison {
  fromStar: number
  attemptCount: number
  successCount: number
  destroyCount: number
  /** 각 강화의 실제 확률(스타캐치·파괴 방지·이벤트 반영)을 더한 기대 성공 횟수 */
  expectedSuccessCount: number
  expectedDestroyCount: number
  /** 개편 전 확률로 계산한 강화 수 */
  legacyAttemptCount: number
}

export function buildStarforceComparison(
  items: StarforceHistoryItem[]
): StarforceStageComparison[] {
  const stages = new Map<number, StarforceStageComparison>()
  for (const item of items) {
    if (!isComparableStarforceAttempt(item)) continue
    const odds = getStarforceAttemptOdds(item)
    if (!odds) continue
    const fromStar = item.before_starforce_count
    const stage = stages.get(fromStar) ?? {
      fromStar,
      attemptCount: 0,
      successCount: 0,
      destroyCount: 0,
      expectedSuccessCount: 0,
      expectedDestroyCount: 0,
      legacyAttemptCount: 0
    }
    stage.attemptCount += 1
    if (item.item_upgrade_result === '파괴') stage.destroyCount += 1
    else if (item.after_starforce_count > item.before_starforce_count) stage.successCount += 1
    stage.expectedSuccessCount += odds.success
    stage.expectedDestroyCount += odds.destroy
    if (isLegacyStarforceAttempt(item)) stage.legacyAttemptCount += 1
    stages.set(fromStar, stage)
  }
  return [...stages.values()].sort((a, b) => a.fromStar - b.fromStar)
}

export interface ExpectationSummary {
  attemptCount: number
  successCount: number
  expectedSuccessCount: number
  destroyCount: number
  expectedDestroyCount: number
}

/** 단계별 비교를 합친 기대 대비 결과 (단계·아이템이 섞여도 강화마다 확률을 따로 더했으므로 비교할 수 있다) */
export function summarizeStarforceComparison(
  stages: StarforceStageComparison[]
): ExpectationSummary {
  return stages.reduce<ExpectationSummary>(
    (sum, stage) => ({
      attemptCount: sum.attemptCount + stage.attemptCount,
      successCount: sum.successCount + stage.successCount,
      expectedSuccessCount: sum.expectedSuccessCount + stage.expectedSuccessCount,
      destroyCount: sum.destroyCount + stage.destroyCount,
      expectedDestroyCount: sum.expectedDestroyCount + stage.expectedDestroyCount
    }),
    {
      attemptCount: 0,
      successCount: 0,
      expectedSuccessCount: 0,
      destroyCount: 0,
      expectedDestroyCount: 0
    }
  )
}

// ── 잠재능력·큐브 ────────────────────────────────────────

type Grade = (typeof POTENTIAL_GRADE_ORDER)[number]

/** 등급 상승 확률(%)과 보장 횟수. 인덱스 0: 레어→에픽, 1: 에픽→유니크, 2: 유니크→레전드리 (null = 불가) */
export interface PotentialMethod {
  id: string
  label: string
  /** 강화 기록 화면의 탭 (소울 잠재능력은 따로 탭) */
  tab: 'potential' | 'soul' | 'cube'
  variant: 'main' | 'additional'
  /** 기록의 이름(접두어·괄호를 뗀 형태)이 이 중 하나면 이 방식으로 본다 */
  names: readonly string[]
  rates: readonly [number | null, number | null, number | null]
  guarantee: readonly [number | null, number | null, number | null] | null
}

/** 메이플스토리 공식 확률 정보 (가이드 > 확률형 아이템) */
export const POTENTIAL_METHODS: readonly PotentialMethod[] = [
  {
    id: 'potential-reset',
    label: '잠재능력 재설정',
    tab: 'potential',
    variant: 'main',
    names: ['잠재능력 재설정'],
    rates: [15, 3.5, 1.4],
    guarantee: [10, 42, 107]
  },
  {
    id: 'additional-reset',
    label: '에디셔널 잠재능력 재설정',
    tab: 'potential',
    variant: 'additional',
    names: ['에디셔널 잠재능력 재설정'],
    rates: [2.381, 0.9804, 0.7],
    guarantee: [62, 152, 214]
  },
  {
    id: 'soul-reset',
    label: '소울 잠재능력 재설정',
    tab: 'soul',
    variant: 'main',
    names: ['소울 잠재능력 재설정'],
    rates: [1.5, 0.5875, 0.3322],
    guarantee: [100, 256, 451]
  },
  {
    id: 'black',
    label: '블랙 큐브',
    tab: 'cube',
    variant: 'main',
    names: ['블랙 큐브', '프라임 큐브'],
    rates: [15, 3.5, 1.4],
    guarantee: [10, 42, 107]
  },
  {
    id: 'red',
    label: '레드 큐브',
    tab: 'cube',
    variant: 'main',
    names: ['레드 큐브'],
    rates: [6, 1.8, 0.3],
    guarantee: [25, 83, 500]
  },
  {
    id: 'artisan',
    label: '명장의 큐브',
    tab: 'cube',
    variant: 'main',
    names: ['명장의 큐브', '골드 큐브'],
    rates: [7.9994, 1.6959, 0.1996],
    guarantee: null
  },
  {
    id: 'master',
    label: '장인의 큐브',
    tab: 'cube',
    variant: 'main',
    names: ['장인의 큐브', '실버 큐브'],
    rates: [4.7619, 1.1858, null],
    guarantee: null
  },
  {
    id: 'strange',
    label: '수상한 큐브',
    tab: 'cube',
    variant: 'main',
    names: ['수상한 큐브'],
    rates: [0.9901, null, null],
    guarantee: null
  },
  {
    id: 'additional-cube',
    label: '에디셔널 큐브',
    tab: 'cube',
    variant: 'additional',
    names: ['에디셔널 큐브', '화이트 에디셔널 큐브', '프라임 에디셔널 큐브'],
    rates: [4.7619, 1.9608, 0.7],
    guarantee: [31, 76, 214]
  },
  {
    id: 'strange-additional',
    label: '수상한 에디셔널 큐브',
    tab: 'cube',
    variant: 'additional',
    names: ['수상한 에디셔널 큐브', '브론즈 에디셔널 큐브'],
    rates: [0.4, null, null],
    guarantee: null
  }
]

/** 확률이 같은 파생 큐브의 접두어·괄호 설명을 뗀다. 예: "메멘토 골드 큐브 (200제)" → "골드 큐브" */
export function normalizePotentialTypeName(name: string): string {
  return name
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/^(카르마|대적자의|메멘토|이벤트 링 전용)\s+/, '')
    .trim()
}

export function resolvePotentialMethod(typeName: string): PotentialMethod | null {
  const name = normalizePotentialTypeName(typeName)
  return POTENTIAL_METHODS.find((method) => method.names.includes(name)) ?? null
}

export interface GradeUpComparisonRow {
  fromGrade: Grade
  toGrade: Grade
  attemptCount: number
  successCount: number
  /** 공식 확률 (%) */
  officialRate: number
}

export interface PotentialMethodComparison {
  method: PotentialMethod
  /** 이 방식으로 묶인 실제 기록 이름들 (예: 카르마 블랙 큐브, 대적자의 블랙 큐브) */
  typeNames: string[]
  rows: GradeUpComparisonRow[]
}

export interface PotentialComparison {
  methods: PotentialMethodComparison[]
  /** 미라클 타임·등급 상승 보장·펄스 인핸서로 빠진 기록 수 */
  excludedCount: number
  /** 공식 확률을 모르는 재설정 방식 이름 */
  unknownTypeNames: string[]
}

/** 방식·등급을 모두 합친 등급 상승 기대 대비 결과 (등급마다 공식 확률로 기대 횟수를 더한다) */
export function summarizePotentialComparison(comparison: PotentialComparison): {
  attemptCount: number
  successCount: number
  expectedSuccessCount: number
} {
  const rows = comparison.methods.flatMap((method) => method.rows)
  return {
    attemptCount: rows.reduce((sum, row) => sum + row.attemptCount, 0),
    successCount: rows.reduce((sum, row) => sum + row.successCount, 0),
    expectedSuccessCount: rows.reduce(
      (sum, row) => sum + (row.attemptCount * row.officialRate) / 100,
      0
    )
  }
}

/**
 * 재설정 방식(큐브 종류)별로 등급 상승 기록을 공식 확률과 비교한다.
 * 에디셔널 방식은 에디셔널 잠재능력 등급만, 나머지는 잠재능력 등급만 본다.
 */
export function buildPotentialComparison(
  items: PotentialLikeHistoryItem[],
  getTypeName: (item: PotentialLikeHistoryItem) => string
): PotentialComparison {
  const byMethod = new Map<string, { typeNames: Set<string>; rows: GradeUpComparisonRow[] }>()
  const unknown = new Set<string>()
  let excludedCount = 0

  for (const item of items) {
    if (
      isMiracleTimeApplied(item.miracle_time_flag) ||
      item.upgrade_guarantee ||
      isCubePulseEnhancerUse(item)
    ) {
      excludedCount += 1
      continue
    }
    const typeName = getTypeName(item)
    const method = resolvePotentialMethod(typeName)
    if (!method) {
      if (typeName) unknown.add(typeName)
      continue
    }

    const before = getRepresentativeOptionGrade(
      method.variant === 'main'
        ? item.before_potential_option
        : item.before_additional_potential_option
    )
    const fromIndex = POTENTIAL_GRADE_ORDER.indexOf(before as Grade)
    const officialRate = fromIndex >= 0 ? method.rates[fromIndex] : null
    // 레전드리이거나, 그 큐브로 더 올릴 수 없는 등급(최고 등급 제한)이면 등급 상승 시도로 보지 않는다
    if (officialRate == null) continue

    const entry = byMethod.get(method.id) ?? {
      typeNames: new Set<string>(),
      rows: method.rates.flatMap((rate, index) =>
        rate == null
          ? []
          : [
              {
                fromGrade: POTENTIAL_GRADE_ORDER[index],
                toGrade: POTENTIAL_GRADE_ORDER[index + 1],
                attemptCount: 0,
                successCount: 0,
                officialRate: rate
              }
            ]
      )
    }
    entry.typeNames.add(typeName)
    const row = entry.rows.find((candidate) => candidate.fromGrade === before)
    if (row) {
      row.attemptCount += 1
      const after = getRepresentativeOptionGrade(
        method.variant === 'main'
          ? item.after_potential_option
          : item.after_additional_potential_option
      )
      if (after === row.toGrade) row.successCount += 1
    }
    byMethod.set(method.id, entry)
  }

  return {
    methods: POTENTIAL_METHODS.filter((method) => byMethod.has(method.id)).map((method) => {
      const entry = byMethod.get(method.id)!
      return {
        method,
        typeNames: [...entry.typeNames].sort((a, b) => a.localeCompare(b, 'ko')),
        rows: entry.rows
      }
    }),
    excludedCount,
    unknownTypeNames: [...unknown].sort((a, b) => a.localeCompare(b, 'ko'))
  }
}
