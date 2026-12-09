import { describe, expect, it } from 'vitest'
import type { SpecGoalItem } from '@shared/types'
import { MAX_MESO_AMOUNT } from './koreanNumber'
import {
  canRegisterDashboardGoal,
  getDashboardSpecGoals,
  moveDashboardGoalOrder,
  nextDashboardGoalOrder,
  normalizeSpecGoalCost,
  sortSpecGoals,
  summarizeSpecGoals
} from './specGoals'

function makeGoal(overrides: Partial<SpecGoalItem>): SpecGoalItem {
  return {
    id: 'g1',
    characterId: 'c1',
    characterName: '아델',
    title: '에테르넬 상의 22성',
    priority: 'normal',
    completed: false,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides
  }
}

describe('대시보드 목표 등록', () => {
  it('진행 중이고 예상 비용이 있어야 등록할 수 있다', () => {
    expect(canRegisterDashboardGoal(makeGoal({ estimatedCost: 10_0000_0000 }))).toBe(true)
    expect(canRegisterDashboardGoal(makeGoal({}))).toBe(false)
    expect(canRegisterDashboardGoal(makeGoal({ estimatedCost: 0 }))).toBe(false)
    expect(
      canRegisterDashboardGoal(makeGoal({ estimatedCost: 10_0000_0000, completed: true }))
    ).toBe(false)
  })

  it('등록한 목표만, 먼저 등록한 순 — 완료했거나 비용을 지운 목표는 빠진다', () => {
    const goals = [
      makeGoal({ id: 'later', estimatedCost: 1, dashboardGoalAt: '2026-11-25T00:00:00.000Z' }),
      makeGoal({ id: 'earlier', estimatedCost: 1, dashboardGoalAt: '2026-11-21T00:00:00.000Z' }),
      makeGoal({ id: 'not-registered', estimatedCost: 1 }),
      makeGoal({
        id: 'done',
        estimatedCost: 1,
        completed: true,
        dashboardGoalAt: '2026-11-20T00:00:00.000Z'
      }),
      makeGoal({ id: 'no-cost', dashboardGoalAt: '2026-11-20T00:00:00.000Z' })
    ]
    expect(getDashboardSpecGoals(goals).map((g) => g.id)).toEqual(['earlier', 'later'])
  })

  it('정한 순서가 있으면 그 순서, 순서가 없는 목표는 뒤에(먼저 등록한 순)', () => {
    const goals = [
      makeGoal({ id: 'a', estimatedCost: 1, dashboardGoalAt: '2026-11-21T00:00:00.000Z' }),
      makeGoal({
        id: 'b',
        estimatedCost: 1,
        dashboardGoalAt: '2026-11-22T00:00:00.000Z',
        dashboardGoalOrder: 1
      }),
      makeGoal({
        id: 'c',
        estimatedCost: 1,
        dashboardGoalAt: '2026-11-23T00:00:00.000Z',
        dashboardGoalOrder: 0
      })
    ]
    expect(getDashboardSpecGoals(goals).map((g) => g.id)).toEqual(['c', 'b', 'a'])
    expect(nextDashboardGoalOrder(goals)).toBe(3)
  })

  it('moveDashboardGoalOrder: 이웃과 맞바꾸고 0부터 다시 매긴다, 끝이면 null', () => {
    const goals = [
      makeGoal({ id: 'a', estimatedCost: 1, dashboardGoalAt: '2026-11-21T00:00:00.000Z' }),
      makeGoal({ id: 'b', estimatedCost: 1, dashboardGoalAt: '2026-11-22T00:00:00.000Z' }),
      makeGoal({ id: 'c', estimatedCost: 1, dashboardGoalAt: '2026-11-23T00:00:00.000Z' })
    ]
    expect([...(moveDashboardGoalOrder(goals, 'c', -1) ?? [])]).toEqual([
      ['a', 0],
      ['c', 1],
      ['b', 2]
    ])
    expect(moveDashboardGoalOrder(goals, 'a', -1)).toBeNull()
    expect(moveDashboardGoalOrder(goals, 'c', 1)).toBeNull()
    expect(moveDashboardGoalOrder(goals, 'missing', 1)).toBeNull()
  })
})

describe('specGoals', () => {
  it('예상 비용을 양의 정수로 정규화하고 상한을 적용한다', () => {
    expect(normalizeSpecGoalCost(undefined)).toBeUndefined()
    expect(normalizeSpecGoalCost(null)).toBeUndefined()
    expect(normalizeSpecGoalCost(0)).toBeUndefined()
    expect(normalizeSpecGoalCost(-100)).toBeUndefined()
    expect(normalizeSpecGoalCost(Number.NaN)).toBeUndefined()
    expect(normalizeSpecGoalCost(15_000_000_000.9)).toBe(15_000_000_000)
    expect(normalizeSpecGoalCost(MAX_MESO_AMOUNT + 12345)).toBe(MAX_MESO_AMOUNT)
  })

  it('미완료(높음→보통→낮음, 최신순) 우선 정렬 후 완료 항목을 완료 시각 내림차순으로 정렬한다', () => {
    const sorted = sortSpecGoals([
      makeGoal({
        id: 'done-old',
        priority: 'high',
        completed: true,
        completedAt: '2026-11-21T10:00:00.000Z'
      }),
      makeGoal({ id: 'low-new', priority: 'low', createdAt: '2026-11-23T10:00:00.000Z' }),
      makeGoal({ id: 'normal-old', priority: 'normal', createdAt: '2026-11-20T10:00:00.000Z' }),
      makeGoal({ id: 'high-old', priority: 'high', createdAt: '2026-11-21T10:00:00.000Z' }),
      makeGoal({ id: 'high-new', priority: 'high', createdAt: '2026-11-22T10:00:00.000Z' }),
      makeGoal({
        id: 'done-new',
        priority: 'low',
        completed: true,
        completedAt: '2026-11-23T12:00:00.000Z'
      })
    ])

    expect(sorted.map((g) => g.id)).toEqual([
      'high-new',
      'high-old',
      'normal-old',
      'low-new',
      'done-new',
      'done-old'
    ])
  })

  it('남은 예산과 완료 비용을 정확히 합산한다', () => {
    const summary = summarizeSpecGoals([
      makeGoal({ id: '1', estimatedCost: 50_0000_0000, completed: false }),
      makeGoal({ id: '2', estimatedCost: 120_0000_0000, completed: false }),
      makeGoal({ id: '3', completed: false }),
      makeGoal({ id: '4', estimatedCost: 30_0000_0000, completed: true })
    ])

    expect(summary).toEqual({
      totalCount: 4,
      pendingCount: 3,
      completedCount: 1,
      pendingCost: 170_0000_0000,
      completedCost: 30_0000_0000
    })
  })
})
