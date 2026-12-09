import type { PotentialOption } from '@shared/types'
import type { PotentialLikeHistoryItem } from '../types'
import {
  countValues,
  getCubeHistoryCost,
  getPotentialCategory,
  getPotentialHistoryResetCost,
  getRepresentativeOptionGrade,
  POTENTIAL_GRADE_ORDER
} from './potential'

/** 한 아이템의 잠재(또는 에디셔널) 구역 등급 변화 */
export interface PotentialGradeChange {
  /** 기간 첫 재설정 직전 등급 */
  startGrade: string | null
  /** 마지막 재설정 후 등급 */
  finalGrade: string | null
  /** 이 구역을 재설정한 횟수 */
  resetCount: number
  /** 이 구역의 등급이 오른 횟수 */
  gradeUpCount: number
  /** 마지막 재설정 후 옵션 (기록에 옵션이 없으면 빈 배열) */
  finalOptions: PotentialOption[]
}

/** 잠재능력·소울 잠재능력·큐브 탭의 아이템별 묶음 (캐릭터·아이템마다) */
export interface PotentialSummaryItem {
  id: string
  itemName: string
  characterName: string
  /** 재설정 비용 또는 감정 비용 합 */
  totalCost: number
  count: number
  /** 등급 상승 보장(천장)으로 등급이 오른 횟수 */
  guaranteeCount: number
  main: PotentialGradeChange | null
  additional: PotentialGradeChange | null
  /** 재설정 종류·큐브 이름별 횟수 (많은 순) */
  typeCounts: Array<{ label: string; count: number }>
  startDate: string
  endDate: string
}

function gradeRank(grade: string | null): number {
  return grade ? POTENTIAL_GRADE_ORDER.indexOf(grade as (typeof POTENTIAL_GRADE_ORDER)[number]) : -1
}

function getTypeLabel(item: PotentialLikeHistoryItem): string {
  return 'cube_type' in item ? item.cube_type : item.potential_type
}

/** 기록 한 건의 재설정 비용 (큐브는 감정 비용 + 등록한 큐브 가격). 목록 카드와 같은 규칙 */
export function getPotentialLikeHistoryCost(
  item: PotentialLikeHistoryItem,
  cubePrices?: Record<string, number>
): number | null {
  return 'cube_type' in item
    ? getCubeHistoryCost(item, cubePrices)
    : getPotentialHistoryResetCost(item, item.potential_type)
}

function afterGrade(options: PotentialOption[], fallback: string): string | null {
  return (
    getRepresentativeOptionGrade(options) ?? (fallback && fallback !== '없음' ? fallback : null)
  )
}

function applyGradeChange(
  change: PotentialGradeChange | null,
  before: string | null,
  afterOptions: PotentialOption[],
  afterGradeFallback: string
): PotentialGradeChange {
  const after = afterGrade(afterOptions, afterGradeFallback)
  const next = change ?? {
    startGrade: before,
    finalGrade: after,
    resetCount: 0,
    gradeUpCount: 0,
    finalOptions: []
  }
  next.resetCount += 1
  next.finalGrade = after
  next.finalOptions = afterOptions
  if (gradeRank(before) >= 0 && gradeRank(after) > gradeRank(before)) next.gradeUpCount += 1
  return next
}

/**
 * 잠재능력·소울 잠재능력·큐브 기록을 캐릭터·아이템별로 묶는다 (스타포스 아이템별과 같은 묶음).
 * 재설정 종류(에디셔널 여부)에 따라 잠재·에디셔널 구역의 첫 등급 → 마지막 등급과 등급 상승 횟수를 센다
 */
export function buildPotentialSummary(
  items: PotentialLikeHistoryItem[],
  cubePrices?: Record<string, number>
): PotentialSummaryItem[] {
  const grouped = new Map<string, PotentialLikeHistoryItem[]>()
  for (const item of items) {
    const key = `${item.character_name}::${item.target_item}`
    const list = grouped.get(key)
    if (list) list.push(item)
    else grouped.set(key, [item])
  }

  return Array.from(grouped.entries())
    .map(([key, list]): PotentialSummaryItem => {
      const sorted = [...list].sort(
        (a, b) => new Date(a.date_create).getTime() - new Date(b.date_create).getTime()
      )
      let totalCost = 0
      let guaranteeCount = 0
      let main: PotentialGradeChange | null = null
      let additional: PotentialGradeChange | null = null
      for (const item of sorted) {
        totalCost += getPotentialLikeHistoryCost(item, cubePrices) ?? 0
        if (item.upgrade_guarantee) guaranteeCount += 1
        // 소울 잠재능력은 잠재 구역 하나뿐
        if (getPotentialCategory(item) === 'additional') {
          additional = applyGradeChange(
            additional,
            getRepresentativeOptionGrade(item.before_additional_potential_option),
            item.after_additional_potential_option,
            item.additional_potential_option_grade
          )
        } else {
          main = applyGradeChange(
            main,
            getRepresentativeOptionGrade(item.before_potential_option),
            item.after_potential_option,
            item.potential_option_grade
          )
        }
      }
      const earliest = sorted[0]
      const latest = sorted[sorted.length - 1]
      return {
        id: key,
        itemName: latest.target_item,
        characterName: latest.character_name,
        totalCost,
        count: sorted.length,
        guaranteeCount,
        main,
        additional,
        typeCounts: countValues(sorted.map(getTypeLabel)),
        startDate: earliest.date_create,
        endDate: latest.date_create
      }
    })
    .sort((a, b) => b.totalCost - a.totalCost || b.count - a.count)
}
