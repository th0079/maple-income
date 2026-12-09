import { resetFakeWindow, setVirtualNow } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  LedgerEntry,
  SpecGoalItem,
  WeeklyIncomeBossIncome,
  WeeklyIncomeRecord
} from '@shared/types'
import { BOSS_MAP } from './bossData'
import { calculateDashboardMetrics, calculateSpecGoalQueue } from './dashboard'

// 2026-10-17(토) — 이번 주는 2026-10-15 주차
const NOW = '2026-10-17T03:00:00.000Z'
// 첫 등록: 2026-10-02(금) 21:55 KST
const FIRST_AT = '2026-10-02T12:55:30.756Z'

function clear(clearedAt: string, income: number): WeeklyIncomeBossIncome {
  return {
    characterId: 'c1',
    characterName: '히어로',
    worldName: '스카니아',
    bossKey: '스우__하드',
    resetType: 'weekly',
    clearedAt,
    income
  }
}

function week(weekKey: string, bossIncomes: WeeklyIncomeBossIncome[]): WeeklyIncomeRecord {
  const total = bossIncomes.reduce((sum, b) => sum + b.income, 0)
  return {
    id: weekKey,
    weekKey,
    weekEnd: '',
    crystalIncome: total,
    weeklyBossIncome: total,
    monthlyBossIncome: 0,
    bossIncomes,
    dropIncome: 0,
    dropItems: [],
    characterIncomes: []
  }
}

function ledger(type: LedgerEntry['type'], amount: number, date: string): LedgerEntry {
  return { id: `${type}-${amount}-${date}`, type, category: '기타', amount, date } as LedgerEntry
}

function goal(
  id: string,
  estimatedCost: number,
  dashboardGoalAt: string | undefined,
  extra: Partial<SpecGoalItem> = {}
): SpecGoalItem {
  return {
    id,
    characterId: 'c1',
    characterName: '아델',
    title: id,
    estimatedCost,
    priority: 'normal',
    completed: false,
    ...(dashboardGoalAt && { dashboardGoalAt }),
    createdAt: FIRST_AT,
    updatedAt: FIRST_AT,
    ...extra
  }
}

// 첫 등록 뒤 수익: 보스 3억(10-03) + 4억(10-09) + 가계부 수입 2억 = 9억 (등록 전 5억·9억은 빼고, 지출 6억은 빼지 않는다)
const INPUT = {
  characters: [],
  dropItems: [],
  records: [],
  expectedIncome: 0,
  clearedIncome: 0,
  crystalLimitGroups: [],
  cashPerHundredMillionWon: 0,
  bossMap: BOSS_MAP,
  history: [
    week('2026-10-01', [
      clear('2026-10-01T10:00:00.000Z', 5_0000_0000),
      clear('2026-10-03T10:00:00.000Z', 3_0000_0000)
    ]),
    week('2026-10-08', [clear('2026-10-09T10:00:00.000Z', 4_0000_0000)])
  ],
  entries: [
    ledger('income', 2_0000_0000, '2026-10-05T10:00:00.000Z'),
    ledger('income', 9_0000_0000, '2026-09-30T10:00:00.000Z'),
    ledger('expense', 6_0000_0000, '2026-10-06T10:00:00.000Z')
  ]
}

const filled = (items: ReturnType<typeof calculateSpecGoalQueue>): Array<[string, number]> =>
  items.map((item) => [item.goal.id, item.metrics.trackedAsset])

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
})

describe('스펙업 목표 순서대로 채우기 (수익만, 지출은 빼지 않음)', () => {
  it('목표 하나: 첫 등록 뒤 수익 9억을 채운다 (같은 기록의 목표 자산 순이익은 지출만큼 적은 3억)', () => {
    const queue = calculateSpecGoalQueue(INPUT, [goal('A', 20_0000_0000, FIRST_AT)])
    expect(queue[0].metrics).toMatchObject({
      trackedAsset: 9_0000_0000,
      remainingAsset: 11_0000_0000,
      progressRatio: 45
    })
    const net = calculateDashboardMetrics({
      ...INPUT,
      goalAsset: 20_0000_0000,
      goalStartAsset: 0,
      goalStartDate: FIRST_AT
    })
    expect(net.trackedAsset).toBe(3_0000_0000)
  })

  it('여러 개: 앞 목표를 가득 채우고 넘친 만큼만 다음 목표로 — 같은 돈을 두 번 세지 않는다', () => {
    const queue = calculateSpecGoalQueue(INPUT, [
      goal('A', 5_0000_0000, FIRST_AT, { dashboardGoalOrder: 0 }),
      goal('B', 10_0000_0000, '2026-10-10T00:00:00.000Z', { dashboardGoalOrder: 1 })
    ])
    expect(filled(queue)).toEqual([
      ['A', 5_0000_0000],
      ['B', 4_0000_0000]
    ])
    expect(queue[0].metrics.progressRatio).toBe(100)
    expect(queue[1].metrics.progressRatio).toBe(40)
  })

  it('목표 자산 보정으로 만든 자산 보정 수입은 스펙업 목표 수익에 세지 않는다', () => {
    const queue = calculateSpecGoalQueue(
      {
        ...INPUT,
        entries: [
          ...INPUT.entries,
          { ...ledger('income', 110_0000_0000, '2026-10-10T10:00:00.000Z'), category: '자산 보정' }
        ]
      },
      [goal('A', 20_0000_0000, FIRST_AT)]
    )
    expect(queue[0].metrics.trackedAsset).toBe(9_0000_0000)
  })

  it('순서를 바꾸면 바뀐 순서대로 채운다', () => {
    const queue = calculateSpecGoalQueue(INPUT, [
      goal('A', 5_0000_0000, FIRST_AT, { dashboardGoalOrder: 1 }),
      goal('B', 10_0000_0000, '2026-10-10T00:00:00.000Z', { dashboardGoalOrder: 0 })
    ])
    expect(filled(queue)).toEqual([
      ['B', 9_0000_0000],
      ['A', 0]
    ])
  })

  it('[목표 완료]한 목표의 비용은 쓴 돈으로 빼고, 남은 돈을 다음 목표가 이어서 쓴다', () => {
    const queue = calculateSpecGoalQueue(INPUT, [
      goal('A', 5_0000_0000, FIRST_AT, { completed: true, dashboardGoalOrder: 0 }),
      goal('B', 10_0000_0000, '2026-10-10T00:00:00.000Z', { dashboardGoalOrder: 1 })
    ])
    expect(filled(queue)).toEqual([['B', 4_0000_0000]])
  })

  it('남은 기간은 앞 목표가 못 채운 금액까지 더해 계산한다', () => {
    const queue = calculateSpecGoalQueue(INPUT, [
      goal('A', 20_0000_0000, FIRST_AT, { dashboardGoalOrder: 0 }),
      goal('B', 10_0000_0000, FIRST_AT, { dashboardGoalOrder: 1 })
    ])
    const [a, b] = queue.map((item) => item.metrics)
    expect(a.averageWeeklyProfit).toBeGreaterThan(0)
    expect(a.remainingWeeks).toBe(Math.ceil(11_0000_0000 / a.averageWeeklyProfit))
    expect(b.remainingWeeks).toBe(Math.ceil((11_0000_0000 + 10_0000_0000) / b.averageWeeklyProfit))
  })

  it('등록한 진행 중 목표가 없으면 빈 목록', () => {
    expect(calculateSpecGoalQueue(INPUT, [goal('A', 5_0000_0000, undefined)])).toEqual([])
  })
})
