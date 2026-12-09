import type { SpecGoalItem, SpecGoalPriority } from '@shared/types'
import { MAX_MESO_AMOUNT } from './koreanNumber'

export const ACCOUNT_GOAL_CHARACTER_ID = '__account__'
export const ACCOUNT_GOAL_CHARACTER_NAME = '공통'

export const SPEC_GOAL_CATEGORIES = [
  '장비 교체',
  '스타포스',
  '잠재·에디',
  '6차·심볼',
  '기타'
] as const

export const SPEC_GOAL_PRIORITY_ORDER: Record<SpecGoalPriority, number> = {
  high: 0,
  normal: 1,
  low: 2
}

export const SPEC_GOAL_PRIORITY_LABEL: Record<SpecGoalPriority, string> = {
  high: '높음',
  normal: '보통',
  low: '낮음'
}

export interface SpecGoalSummary {
  totalCount: number
  pendingCount: number
  completedCount: number
  pendingCost: number
  completedCost: number
}

/** 예상 비용(메소)을 양의 정수로 정규화한다. 0 이하·비숫자면 undefined. */
export function normalizeSpecGoalCost(raw?: number | null): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined
  const rounded = Math.floor(raw)
  if (rounded <= 0) return undefined
  return Math.min(rounded, MAX_MESO_AMOUNT)
}

/**
 * 미완료 항목을 먼저 두고, 미완료는 우선순위(높음→보통→낮음) 후 최신순,
 * 완료 항목은 완료 시각 내림차순으로 정렬한다.
 */
export function sortSpecGoals(items: SpecGoalItem[]): SpecGoalItem[] {
  return [...items].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    if (a.completed) {
      const aDone = a.completedAt ?? a.updatedAt
      const bDone = b.completedAt ?? b.updatedAt
      return bDone.localeCompare(aDone)
    }
    const priorityDiff =
      (SPEC_GOAL_PRIORITY_ORDER[a.priority] ?? 9) - (SPEC_GOAL_PRIORITY_ORDER[b.priority] ?? 9)
    if (priorityDiff !== 0) return priorityDiff
    return b.createdAt.localeCompare(a.createdAt)
  })
}

/** 대시보드 목표로 등록할 수 있는지 — 진행 중이고 예상 비용이 있어야 한다 */
export function canRegisterDashboardGoal(item: SpecGoalItem): boolean {
  return !item.completed && normalizeSpecGoalCost(item.estimatedCost) !== undefined
}

/** 채우는 순서: 정한 순서(dashboardGoalOrder) → 없으면 뒤로, 같으면 먼저 등록한 순 */
function compareDashboardOrder(a: SpecGoalItem, b: SpecGoalItem): number {
  const orderA = a.dashboardGoalOrder ?? Number.MAX_SAFE_INTEGER
  const orderB = b.dashboardGoalOrder ?? Number.MAX_SAFE_INTEGER
  if (orderA !== orderB) return orderA - orderB
  return (a.dashboardGoalAt ?? '').localeCompare(b.dashboardGoalAt ?? '')
}

/** 대시보드 목표 카드에 보일 스펙업 목표 (등록했고 아직 등록할 수 있는 것, 채우는 순서대로) */
export function getDashboardSpecGoals(items: SpecGoalItem[]): SpecGoalItem[] {
  return items
    .filter((item) => !!item.dashboardGoalAt && canRegisterDashboardGoal(item))
    .sort(compareDashboardOrder)
}

/**
 * 대시보드 목표 순서에서 한 칸 옮긴 뒤의 순서 값 (id → 0부터의 순서). 맨 끝이라 못 옮기면 null.
 * 지금 보이는 순서로 0..n-1을 다시 매기고 이웃과 맞바꾼다
 */
export function moveDashboardGoalOrder(
  items: SpecGoalItem[],
  id: string,
  direction: -1 | 1
): Map<string, number> | null {
  const ordered = getDashboardSpecGoals(items)
  const index = ordered.findIndex((item) => item.id === id)
  const target = index + direction
  if (index < 0 || target < 0 || target >= ordered.length) return null
  const ids = ordered.map((item) => item.id)
  ;[ids[index], ids[target]] = [ids[target], ids[index]]
  return new Map(ids.map((goalId, order) => [goalId, order]))
}

/** 새로 등록하는 목표의 순서 — 지금 등록한 목표들 맨 뒤 */
export function nextDashboardGoalOrder(items: SpecGoalItem[]): number {
  return getDashboardSpecGoals(items).reduce(
    (max, item, index) => Math.max(max, (item.dashboardGoalOrder ?? index) + 1),
    0
  )
}

export function summarizeSpecGoals(items: SpecGoalItem[]): SpecGoalSummary {
  let pendingCount = 0
  let completedCount = 0
  let pendingCost = 0
  let completedCost = 0
  for (const item of items) {
    const cost = normalizeSpecGoalCost(item.estimatedCost) ?? 0
    if (item.completed) {
      completedCount += 1
      completedCost += cost
    } else {
      pendingCount += 1
      pendingCost += cost
    }
  }
  return {
    totalCount: items.length,
    pendingCount,
    completedCount,
    pendingCost,
    completedCost
  }
}
