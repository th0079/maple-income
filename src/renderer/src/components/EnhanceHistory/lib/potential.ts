import type { CubeHistoryItem, PotentialOption, SoulPotentialHistoryItem } from '@shared/types'
import { getCubeUnitPrice } from '../../../utils/cubePrices'
import type { PotentialLikeHistoryItem, SoulPotentialListItem } from '../types'
import { isPulseEnhancerName } from './format'

export const POTENTIAL_GRADE_ORDER = ['레어', '에픽', '유니크', '레전드리'] as const

export function getRepresentativeOptionGrade(options: PotentialOption[]): string | null {
  const grade = options.find((option) => option.grade && option.grade !== '없음')?.grade
  return grade ?? null
}

/**
 * 미라클 타임 적용 여부. API는 "이벤트 적용중" / "이벤트 적용되지 않음" 문자열로 내려준다.
 */
export function isMiracleTimeApplied(flag: string | null | undefined): boolean {
  const normalized = (flag ?? '').replace(/\s+/g, '').toLowerCase()
  if (!normalized) return false
  if (normalized === 'y' || normalized === 'true') return true
  if (/않|미적용|없음|해제/.test(normalized) || normalized === 'n' || normalized === 'false') {
    return false
  }
  return normalized.includes('적용')
}

export const SOUL_POTENTIAL_TYPE_LABEL = '소울 잠재능력 재설정'

/** 소울 잠재능력 재설정 비용 (재설정 전 등급 기준) */
const SOUL_POTENTIAL_RESET_COST: Record<string, number> = {
  레어: 20_000_000,
  에픽: 40_000_000,
  유니크: 65_000_000,
  레전드리: 88_000_000
}

/** 소울 잠재능력 재설정 1회 비용 (재설정 전 등급 기준, 레벨과 상관없다). 모르는 등급이면 null */
export function getSoulPotentialResetCost(grade: string): number | null {
  return SOUL_POTENTIAL_RESET_COST[grade] ?? null
}

export function toSoulPotentialListItem(item: SoulPotentialHistoryItem): SoulPotentialListItem {
  return {
    id: item.id,
    character_name: item.character_name,
    date_create: item.date_create,
    potential_type: SOUL_POTENTIAL_TYPE_LABEL,
    item_upgrade_result: item.item_upgrade_result,
    miracle_time_flag: '',
    // 소울은 무기에만 장착한다
    item_equipment_part: '무기',
    item_level: 0,
    target_item: item.target_item,
    potential_option_grade: item.soul_potential_grade,
    additional_potential_option_grade: '',
    upgrade_guarantee: item.upgrade_guarantee,
    upgrade_guarantee_count: item.upgrade_guarantee_count,
    before_potential_option: item.before_soul_potential_option ?? [],
    before_additional_potential_option: [],
    after_potential_option: item.after_soul_potential_option ?? [],
    after_additional_potential_option: [],
    soulAmplifiedGrade:
      typeof item.soul_potential_amplified_grade === 'number'
        ? item.soul_potential_amplified_grade
        : null
  }
}

export function isSoulPotentialListItem(
  item: PotentialLikeHistoryItem
): item is SoulPotentialListItem {
  return 'soulAmplifiedGrade' in item
}

/** 잠재능력 탭의 종류 필터 (잠재능력 · 에디셔널 잠재능력 · 소울 잠재능력) */
export type PotentialCategory = 'main' | 'additional' | 'soul'

export const POTENTIAL_CATEGORY_LABEL: Record<PotentialCategory, string> = {
  main: '잠재능력',
  additional: '에디셔널 잠재능력',
  soul: '소울 잠재능력'
}

export function getPotentialCategory(item: PotentialLikeHistoryItem): PotentialCategory {
  if (isSoulPotentialListItem(item)) return 'soul'
  return getPotentialVariantFromLabel('cube_type' in item ? item.cube_type : item.potential_type)
}

/** 큐브 사용 결과 중 펄스 인핸서(특수 재화)로 재설정한 기록인지 판별한다 */
export function isCubePulseEnhancerUse(item: PotentialLikeHistoryItem): boolean {
  return 'cube_type' in item && isPulseEnhancerName(item.cube_type)
}

export function countValues(items: string[]): Array<{ label: string; count: number }> {
  const counts = new Map<string, number>()
  for (const item of items) {
    if (!item) continue
    counts.set(item, (counts.get(item) ?? 0) + 1)
  }

  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'))
}

export function buildGradeCountMap(
  items: PotentialLikeHistoryItem[],
  variant: 'main' | 'additional'
): Record<string, number> {
  const counts = Object.fromEntries(POTENTIAL_GRADE_ORDER.map((grade) => [grade, 0])) as Record<
    string,
    number
  >

  for (const item of items) {
    const grade =
      variant === 'main'
        ? getRepresentativeOptionGrade(item.before_potential_option)
        : getRepresentativeOptionGrade(item.before_additional_potential_option)

    if (!grade || !(grade in counts)) continue
    counts[grade] += 1
  }

  return counts
}

export function getPotentialVariantFromLabel(label: string): 'main' | 'additional' {
  const normalized = label.toLowerCase().replace(/\s+/g, '')
  return normalized.includes('에디') || normalized.includes('additional') ? 'additional' : 'main'
}

export function getPotentialAppraisalCost(level: number | null | undefined): number {
  if (typeof level !== 'number' || !Number.isFinite(level) || level <= 30) return 0
  if (level <= 70) return Math.round(0.5 * level ** 2)
  if (level <= 120) return Math.round(2.5 * level ** 2)
  return 20 * level ** 2
}

export function getPotentialResetCost(
  level: number | null | undefined,
  grade: string | null,
  variant: 'main' | 'additional'
): number | null {
  if (typeof level !== 'number' || !Number.isFinite(level) || !grade) return null

  const band = level >= 250 ? '250+' : level >= 200 ? '200+' : level >= 160 ? '160+' : '1+'

  const table: Record<'main' | 'additional', Record<string, Record<string, number>>> = {
    main: {
      '1+': { 레어: 4_000_000, 에픽: 16_000_000, 유니크: 34_000_000, 레전드리: 40_000_000 },
      '160+': { 레어: 4_250_000, 에픽: 17_000_000, 유니크: 36_125_000, 레전드리: 42_500_000 },
      '200+': { 레어: 4_500_000, 에픽: 18_000_000, 유니크: 38_250_000, 레전드리: 45_000_000 },
      '250+': { 레어: 5_000_000, 에픽: 20_000_000, 유니크: 42_500_000, 레전드리: 50_000_000 }
    },
    additional: {
      '1+': { 레어: 9_750_000, 에픽: 27_300_000, 유니크: 66_300_000, 레전드리: 78_000_000 },
      '160+': { 레어: 10_375_000, 에픽: 29_050_000, 유니크: 70_550_000, 레전드리: 83_000_000 },
      '200+': { 레어: 11_000_000, 에픽: 30_800_000, 유니크: 74_800_000, 레전드리: 88_000_000 },
      '250+': { 레어: 12_250_000, 에픽: 34_300_000, 유니크: 83_300_000, 레전드리: 98_000_000 }
    }
  }

  return table[variant][band][grade] ?? null
}

export function getPotentialHistoryAppraisalCost(item: PotentialLikeHistoryItem): number {
  return getPotentialAppraisalCost(item.item_level)
}

/** 큐브 탭 기록의 감정 비용(장비 감정 비용 + 등록한 큐브 가격). 펄스 인핸서는 특수 재화라 0 */
export function getCubeHistoryCost(
  item: CubeHistoryItem,
  cubePrices?: Record<string, number>
): number {
  if (isCubePulseEnhancerUse(item)) return 0
  return getPotentialHistoryAppraisalCost(item) + getCubeUnitPrice(item.cube_type, cubePrices)
}

export function getPotentialHistoryResetCost(
  item: PotentialLikeHistoryItem,
  label: string
): number | null {
  // 소울 잠재능력은 레벨 구간 없이 재설정 전 등급으로만 비용이 정해진다
  if (isSoulPotentialListItem(item)) {
    const grade = getRepresentativeOptionGrade(item.before_potential_option)
    return grade ? (SOUL_POTENTIAL_RESET_COST[grade] ?? null) : null
  }
  const variant = getPotentialVariantFromLabel(label)
  const grade =
    variant === 'main'
      ? getRepresentativeOptionGrade(item.before_potential_option)
      : getRepresentativeOptionGrade(item.before_additional_potential_option)

  return getPotentialResetCost(item.item_level, grade, variant)
}
