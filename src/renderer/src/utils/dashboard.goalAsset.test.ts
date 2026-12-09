import { resetFakeWindow, setVirtualNow } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { WeeklyIncomeBossIncome, WeeklyIncomeRecord } from '@shared/types'
import { BOSS_MAP } from './bossData'
import { calculateDashboardMetrics, trackedAssetCorrection } from './dashboard'

// 2026-10-17(토) — 이번 주는 2026-10-15 주차
const NOW = '2026-10-17T03:00:00.000Z'
// 목표 시작: 2026-10-02(금) 21:55 KST — 2026-10-01 주차 중간
const GOAL_START = '2026-10-02T12:55:30.756Z'
const START_ASSET = 268_0000_0000

function clear(
  clearedAt: string,
  income: number,
  resetType: WeeklyIncomeBossIncome['resetType'] = 'weekly'
): WeeklyIncomeBossIncome {
  return {
    characterId: 'c1',
    characterName: '히어로',
    worldName: '스카니아',
    bossKey: '스우__하드',
    resetType,
    clearedAt,
    income
  }
}

function record(
  weekKey: string,
  bossIncomes: WeeklyIncomeBossIncome[] | undefined,
  dropItems: WeeklyIncomeRecord['dropItems'],
  crystalIncome: number,
  dropIncome: number
): WeeklyIncomeRecord {
  return {
    id: weekKey,
    weekKey,
    weekEnd: '',
    crystalIncome,
    weeklyBossIncome: crystalIncome,
    monthlyBossIncome: 0,
    bossIncomes,
    dropIncome,
    dropItems,
    characterIncomes: []
  }
}

function trackedAsset(history: WeeklyIncomeRecord[]): number {
  return calculateDashboardMetrics({
    characters: [],
    dropItems: [],
    records: [],
    history,
    entries: [],
    goalAsset: 1000_0000_0000,
    goalStartAsset: START_ASSET,
    goalStartDate: GOAL_START,
    expectedIncome: 0,
    clearedIncome: 0,
    crystalLimitGroups: [],
    cashPerHundredMillionWon: 0,
    bossMap: BOSS_MAP
  }).trackedAsset
}

const drop = (
  totalPrice: number,
  recordedAt?: string
): NonNullable<WeeklyIncomeRecord['dropItems']>[number] => ({
  dropItemId: `d${totalPrice}`,
  dropItemName: '드롭',
  characterId: 'c1',
  quantity: 1,
  totalPrice,
  ...(recordedAt && { recordedAt })
})

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
})

describe('목표 자산: 목표를 시작한 주의 결산', () => {
  it('시작 자산에 이미 들어간 시작 전 처치·드롭은 결산 뒤에 다시 더하지 않는다', () => {
    const startWeek = record(
      '2026-10-01',
      [
        clear('2026-10-01T10:00:00.000Z', 3_0000_0000), // 시작 전
        clear('2026-10-02T12:00:00.000Z', 2_0000_0000), // 시작 전 (같은 날)
        clear('2026-10-03T10:00:00.000Z', 1_0000_0000), // 시작 후
        clear('2026-10-02T00:00:00+09:00', 1000_0000, 'daily') // 일간은 날짜 단위: 시작일 당일은 센다
      ],
      [
        drop(4_0000_0000, '2026-10-02T05:00:00.000Z'), // 시작 전 기록
        drop(5_0000_0000, '2026-10-04T05:00:00.000Z'), // 시작 후 기록
        drop(6_0000_0000) // 주차가 끝난 뒤 늦게 등록 (시각 없음)
      ],
      6_1000_0000,
      15_0000_0000
    )
    const nextWeek = record(
      '2026-10-08',
      [clear('2026-10-09T10:00:00.000Z', 7_0000_0000)],
      [],
      7_0000_0000,
      0
    )

    // 시작 주: 보스 1억 + 일간 0.1억, 드롭 5억 + 6억 / 다음 주: 결산 전체 7억
    expect(trackedAsset([startWeek, nextWeek])).toBe(
      START_ASSET + 1_1000_0000 + 11_0000_0000 + 7_0000_0000
    )
  })

  it('처치별 기록이 없는 예전 결산은 나눌 수 없으므로 전체를 센다', () => {
    const legacy = record('2026-10-01', undefined, undefined, 6_0000_0000, 2_0000_0000)
    expect(trackedAsset([legacy])).toBe(START_ASSET + 8_0000_0000)
  })

  it('목표 시작 전 주의 결산은 세지 않는다', () => {
    const before = record(
      '2026-09-24',
      [clear('2026-09-25T10:00:00.000Z', 5_0000_0000)],
      [],
      5_0000_0000,
      0
    )
    expect(trackedAsset([before])).toBe(START_ASSET)
  })
})

describe('목표 자산: 현재 금액 보정 (가계부 자산 보정 항목)', () => {
  it('보유 메소가 많으면 자산 보정 수입, 적으면 자산 보정 지출로 차이만큼, 같으면 없음', () => {
    expect(trackedAssetCorrection(12_0000_0000, 10_0000_0000)).toEqual({
      type: 'income',
      amount: 2_0000_0000,
      description: '현재 자산 보정 10억 → 12억'
    })
    expect(trackedAssetCorrection(7_0000_0000, 10_0000_0000)).toEqual({
      type: 'expense',
      amount: 3_0000_0000,
      description: '현재 자산 보정 10억 → 7억'
    })
    expect(trackedAssetCorrection(10_0000_0000, 10_0000_0000.4)).toBeNull()
    expect(trackedAssetCorrection(NaN, 10_0000_0000)).toBeNull()
  })

  it('보정 항목을 더하면 현재 금액이 입력한 보유 메소와 같아진다', () => {
    const base = {
      characters: [],
      dropItems: [],
      records: [],
      history: [],
      goalAsset: 1000_0000_0000,
      goalStartAsset: START_ASSET,
      goalStartDate: GOAL_START,
      expectedIncome: 0,
      clearedIncome: 0,
      crystalLimitGroups: [],
      cashPerHundredMillionWon: 0,
      bossMap: BOSS_MAP
    }
    const actual = START_ASSET - 5_0000_0000
    const correction = trackedAssetCorrection(actual, START_ASSET)!
    const tracked = calculateDashboardMetrics({
      ...base,
      entries: [
        {
          id: 'u1',
          type: correction.type,
          category: '자산 보정',
          amount: correction.amount,
          date: NOW
        }
      ]
    }).trackedAsset
    expect(tracked).toBe(actual)
  })
})
