import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CharacterBossEntry, CharacterIncome } from '@shared/types'
import type { CycleBarColors } from '../../utils/cycleBarColors'
import {
  CharacterIncomePanel,
  type CharacterBossGroups,
  type CharacterClearProgress
} from './index'

// KST 2026-12-07 15:00 (자정 리셋 경계와 무관한 고정 시각)
const FIXED_NOW = new Date('2026-12-07T06:00:00.000Z')
const CLEARED_TODAY = '2026-12-07T03:00:00.000Z'

function makeEntries(
  count: number,
  prefix: string,
  clearedCount = 0,
  overrides: Partial<CharacterBossEntry> = {}
): CharacterBossEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    bossKey: `${prefix}-${i}`,
    partySize: 1,
    isCleared: i < clearedCount,
    clearedAt: i < clearedCount ? CLEARED_TODAY : null,
    clearState: i < clearedCount ? 'cleared' : 'pending',
    ...overrides
  }))
}

function makeIncome(overrides: Partial<CharacterIncome> = {}): CharacterIncome {
  return {
    characterId: 'char-1',
    characterName: '아델본캐',
    weeklyIncome: 18_4200_0000,
    dailyIncome: 0,
    monthlyIncome: 0,
    totalIncome: 18_4200_0000,
    excludedByWorldLimit: 0,
    excludedByWorldLimitByCycle: { weekly: 0, monthly: 0, daily: 0 },
    limitExcludedBossKeys: [],
    weeklyBossCount: 8,
    dailyBossCount: 0,
    ...overrides
  }
}

function renderPanel(
  opts: {
    charIncome?: CharacterIncome | undefined
    expectedIncome?: number
    groups?: CharacterBossGroups
    progress?: CharacterClearProgress
    barColors?: CycleBarColors
  } = {}
): string {
  const charIncome = 'charIncome' in opts ? opts.charIncome : makeIncome()
  const expectedIncome = opts.expectedIncome ?? 24_1500_0000
  const groups = opts.groups ?? {
    weekly: makeEntries(12, 'w', 8),
    daily: [],
    monthly: [],
    seasonal: []
  }
  const progress = opts.progress ?? {
    weeklyClearedCount: 8,
    dailyClearedCount: 0,
    monthlyClearedCount: 0,
    isWeeklyCleared: false,
    isAllCleared: false
  }
  return renderToStaticMarkup(
    createElement(CharacterIncomePanel, {
      isWeeklyCleared: progress.isWeeklyCleared,
      isAllCleared: progress.isAllCleared,
      charIncome,
      expectedIncome,
      groups,
      progress,
      barColors: opts.barColors
    })
  )
}

/** 특정 주기 행(data-cycle-progress-row="...") 마크업 구간을 추출한다 */
function extractCycleRow(html: string, label: '주간' | '일간' | '월간'): string {
  const marker = `data-cycle-progress-row="${label}"`
  const start = html.indexOf(marker)
  if (start < 0) return ''
  const next = html.indexOf('data-cycle-progress-row="', start + marker.length)
  return next < 0 ? html.slice(start) : html.slice(start, next)
}

function extractBarWidth(
  rowHtml: string,
  attr: 'data-progress-sold' | 'data-progress-excluded'
): number | null {
  const match = rowHtml.match(new RegExp(`${attr}="true"[^>]*style="width:([0-9.]+)%`))
  return match ? Number(match[1]) : null
}

describe('대시보드 캐릭터 카드 CharacterIncomePanel', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('charIncome이 없으면 아무것도 렌더링하지 않는다', () => {
    expect(renderPanel({ charIncome: undefined })).toBe('')
  })

  it('주간 전용 캐릭터는 주간 진행 바에 금액을 표시하고 일간·월간은 숨긴다', () => {
    const html = renderPanel()
    expect(html).toContain('18.42억')
    expect(html).toContain('24.15억')
    const weeklyRow = extractCycleRow(html, '주간')
    expect(weeklyRow).toContain('주간 8/12')
    expect(weeklyRow).toContain('text-violet-500')
    expect(weeklyRow).toContain('bg-purple-400')
    expect(weeklyRow).toContain('data-progress-sold')
    expect(weeklyRow).not.toContain('data-progress-excluded')
    expect(extractCycleRow(html, '일간')).toBe('')
    expect(extractCycleRow(html, '월간')).toBe('')
  })

  it('주간(보라)·일간(파랑)·월간(파스텔 노랑)과 시즌 보스 합산을 함께 표시한다', () => {
    const html = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 52_4000_0000,
        dailyIncome: 2800_0000,
        monthlyIncome: 12_5000_0000,
        totalIncome: 65_1800_0000
      }),
      expectedIncome: 65_1800_0000,
      groups: {
        weekly: makeEntries(11, 'w', 11),
        daily: makeEntries(2, 'd', 1),
        monthly: makeEntries(2, 'm', 1),
        seasonal: makeEntries(1, 's', 1)
      },
      progress: {
        weeklyClearedCount: 12,
        dailyClearedCount: 1,
        monthlyClearedCount: 1,
        isWeeklyCleared: true,
        isAllCleared: false
      }
    })
    // 주간 완료 단독 상태는 상단 합계가 에메랄드
    expect(html).toContain('text-emerald-500')
    const weeklyRow = extractCycleRow(html, '주간')
    expect(weeklyRow).toContain('주간 12/12')
    expect(weeklyRow).toContain('bg-emerald-500')
    const dailyRow = extractCycleRow(html, '일간')
    expect(dailyRow).toContain('text-income-500')
    expect(dailyRow).toContain('bg-income-400')
    expect(dailyRow).toContain('2,800만')
    expect(dailyRow).toContain('일간 1/2')
    const monthlyRow = extractCycleRow(html, '월간')
    expect(monthlyRow).toContain('월간 1/2')
    expect(monthlyRow).toContain('dark:text-yellow-200')
    expect(monthlyRow).toContain('bg-yellow-300')
  })

  it('판매 한도 초과 시 주기별로 2색 진행 바 비율을 정확히 분리 렌더링한다', () => {
    const html = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 44_4700_0000,
        dailyIncome: 0,
        monthlyIncome: 12_5000_0000,
        totalIncome: 56_9700_0000,
        excludedByWorldLimit: 3_4800_0000,
        excludedByWorldLimitByCycle: {
          weekly: 3_2000_0000,
          monthly: 0,
          daily: 2800_0000
        },
        limitExcludedBossKeys: ['w-10', 'w-11', 'd-0', 'd-1']
      }),
      expectedIncome: 56_9700_0000,
      groups: {
        weekly: makeEntries(12, 'w', 12),
        daily: makeEntries(2, 'd', 2),
        monthly: makeEntries(1, 'm', 1),
        seasonal: []
      },
      progress: {
        weeklyClearedCount: 12,
        dailyClearedCount: 2,
        monthlyClearedCount: 1,
        isWeeklyCleared: true,
        isAllCleared: true
      }
    })
    expect(html).toContain('한도 제외 3.48억')

    // 주간: 10/12 판매(에메랄드 83.33%) + 2/12 한도 제외(주황 16.67%)
    const weeklyRow = extractCycleRow(html, '주간')
    expect(weeklyRow).toContain('판매 한도 90개 초과로 3.2억 제외')
    expect(extractBarWidth(weeklyRow, 'data-progress-sold')).toBeCloseTo((10 / 12) * 100, 2)
    expect(extractBarWidth(weeklyRow, 'data-progress-excluded')).toBeCloseTo((2 / 12) * 100, 2)

    // 일간: 2/2 전부 한도 제외 → 판매 바 없음, 100% 주황 바, 금액 0 주황
    const dailyRow = extractCycleRow(html, '일간')
    expect(dailyRow).toContain('판매 한도 90개 초과로 2,800만 제외')
    expect(extractBarWidth(dailyRow, 'data-progress-sold')).toBeNull()
    expect(extractBarWidth(dailyRow, 'data-progress-excluded')).toBeCloseTo(100, 2)
    expect(dailyRow).toContain('text-orange-500')

    // 월간: 제외 없음 → 100% 에메랄드 바만
    const monthlyRow = extractCycleRow(html, '월간')
    expect(extractBarWidth(monthlyRow, 'data-progress-sold')).toBeCloseTo(100, 2)
    expect(extractBarWidth(monthlyRow, 'data-progress-excluded')).toBeNull()
  })

  it('일간 다일 처치 부분 제외 및 어제 제외·오늘 미처치 경계를 왜곡 없이 표시한다', () => {
    // 1종 일간 보스 이번 주 3일 처치 중 2일 판매(2,000만) + 1일 제외(1,000만), 오늘 처치 포함
    const partialHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        dailyIncome: 2000_0000,
        totalIncome: 2000_0000,
        excludedByWorldLimit: 1000_0000,
        excludedByWorldLimitByCycle: { weekly: 0, monthly: 0, daily: 1000_0000 },
        limitExcludedBossKeys: ['d-0']
      }),
      expectedIncome: 2000_0000,
      groups: { weekly: [], daily: makeEntries(1, 'd', 1), monthly: [], seasonal: [] },
      progress: {
        weeklyClearedCount: 0,
        dailyClearedCount: 1,
        monthlyClearedCount: 0,
        isWeeklyCleared: false,
        isAllCleared: false
      }
    })
    const partialDaily = extractCycleRow(partialHtml, '일간')
    expect(partialDaily).toContain('2,000만')
    expect(extractBarWidth(partialDaily, 'data-progress-sold')).toBeCloseTo((2 / 3) * 100, 2)
    expect(extractBarWidth(partialDaily, 'data-progress-excluded')).toBeCloseTo((1 / 3) * 100, 2)

    // 어제 처치만 한도 제외, 오늘은 0/2 미처치 → 바는 비워 두고 아이콘·툴팁으로 제외 안내
    const yesterdayExcludedHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        dailyIncome: 0,
        totalIncome: 0,
        excludedByWorldLimit: 1400_0000,
        excludedByWorldLimitByCycle: { weekly: 0, monthly: 0, daily: 1400_0000 },
        limitExcludedBossKeys: ['d-0']
      }),
      expectedIncome: 0,
      groups: { weekly: [], daily: makeEntries(2, 'd', 0), monthly: [], seasonal: [] },
      progress: {
        weeklyClearedCount: 0,
        dailyClearedCount: 0,
        monthlyClearedCount: 0,
        isWeeklyCleared: false,
        isAllCleared: false
      }
    })
    const yesterdayDaily = extractCycleRow(yesterdayExcludedHtml, '일간')
    expect(yesterdayDaily).toContain('일간 0/2')
    expect(yesterdayDaily).not.toContain('data-progress-sold')
    expect(yesterdayDaily).not.toContain('data-progress-excluded')
    expect(yesterdayDaily).toContain('판매 한도 90개 초과로 1,400만 제외')
  })

  it('주간 12개 초과 클리어 + 90개 한도 초과 시 13번째 미판매 보스를 판매 인정으로 표시하지 않는다', () => {
    // 13개 클리어, 상위 12개 전부 90개 한도 제외 → weeklyIncome 0, 바도 100% 주황(판매 0%)
    const allExcluded13Html = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        totalIncome: 0,
        excludedByWorldLimit: 12_0000_0000,
        excludedByWorldLimitByCycle: { weekly: 12_0000_0000, monthly: 0, daily: 0 },
        limitExcludedBossKeys: Array.from({ length: 12 }, (_, i) => `w-${i}`)
      }),
      expectedIncome: 0,
      groups: { weekly: makeEntries(13, 'w', 13), daily: [], monthly: [], seasonal: [] },
      progress: {
        weeklyClearedCount: 13,
        dailyClearedCount: 0,
        monthlyClearedCount: 0,
        isWeeklyCleared: true,
        isAllCleared: true
      }
    })
    const row13All = extractCycleRow(allExcluded13Html, '주간')
    expect(row13All).not.toContain('data-progress-sold')
    expect(row13All).toContain('data-progress-excluded')
    expect(row13All).toContain('width:100%')
    expect(row13All).toContain('캐릭터 주간 한도 12개 초과 1개')

    // 13개 클리어, 90개 한도 제외는 0개 → 12/13 판매 + 1/13(캐릭터 12개 초과) 주황
    const charLimitOnlyHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 20_0000_0000,
        totalIncome: 20_0000_0000,
        excludedByWorldLimit: 0,
        excludedByWorldLimitByCycle: { weekly: 0, monthly: 0, daily: 0 },
        limitExcludedBossKeys: []
      }),
      expectedIncome: 20_0000_0000,
      groups: { weekly: makeEntries(13, 'w', 13), daily: [], monthly: [], seasonal: [] },
      progress: {
        weeklyClearedCount: 13,
        dailyClearedCount: 0,
        monthlyClearedCount: 0,
        isWeeklyCleared: true,
        isAllCleared: true
      }
    })
    const row13CharOnly = extractCycleRow(charLimitOnlyHtml, '주간')
    expect(row13CharOnly).toContain('data-progress-sold')
    expect(row13CharOnly).toContain('data-progress-excluded')
    expect(row13CharOnly).toContain('캐릭터 주간 한도 12개 초과 1개')
  })

  it('월간 보스 월초 2회 부분 제외와 수동 잠금+제외 경계를 정확히 표시한다', () => {
    // 월초 2회 처치 중 1회 판매(12.5억) + 1회 제외(12.5억) → 50% 판매 / 50% 제외
    const splitMonthlyHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        monthlyIncome: 12_5000_0000,
        totalIncome: 12_5000_0000,
        excludedByWorldLimit: 12_5000_0000,
        excludedByWorldLimitByCycle: { weekly: 0, monthly: 12_5000_0000, daily: 0 },
        limitExcludedBossKeys: ['m-0']
      }),
      expectedIncome: 12_5000_0000,
      groups: { weekly: [], daily: [], monthly: makeEntries(1, 'm', 1), seasonal: [] },
      progress: {
        weeklyClearedCount: 0,
        dailyClearedCount: 0,
        monthlyClearedCount: 1,
        isWeeklyCleared: false,
        isAllCleared: true
      }
    })
    const splitRow = extractCycleRow(splitMonthlyHtml, '월간')
    expect(splitRow).toContain('data-progress-sold')
    expect(splitRow).toContain('data-progress-excluded')
    expect(splitRow).toContain('width:50%')

    // 전월 말 처치 한도 제외 + 새 달 수동 잠금(locked) → 판매 0% / 제외 100% 주황
    const lockedExcludedHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        monthlyIncome: 0,
        totalIncome: 0,
        excludedByWorldLimit: 12_5000_0000,
        excludedByWorldLimitByCycle: { weekly: 0, monthly: 12_5000_0000, daily: 0 },
        limitExcludedBossKeys: ['m-0']
      }),
      expectedIncome: 0,
      groups: {
        weekly: [],
        daily: [],
        monthly: makeEntries(1, 'm', 0, {
          clearState: 'locked',
          manualLockMonth: '2026-12'
        }),
        seasonal: []
      },
      progress: {
        weeklyClearedCount: 0,
        dailyClearedCount: 0,
        monthlyClearedCount: 1,
        isWeeklyCleared: false,
        isAllCleared: true
      }
    })
    const lockedRow = extractCycleRow(lockedExcludedHtml, '월간')
    expect(lockedRow).not.toContain('data-progress-sold')
    expect(lockedRow).toContain('data-progress-excluded')
    expect(lockedRow).toContain('width:100%')
  })

  it('등록 보스와 수익이 모두 없으면 빈 진행 바 래퍼를 렌더링하지 않고, 수익만 남으면 바 없이 표시한다', () => {
    const emptyHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        dailyIncome: 0,
        monthlyIncome: 0,
        totalIncome: 0
      }),
      expectedIncome: 0,
      groups: { weekly: [], daily: [], monthly: [], seasonal: [] },
      progress: {
        weeklyClearedCount: 0,
        dailyClearedCount: 0,
        monthlyClearedCount: 0,
        isWeeklyCleared: false,
        isAllCleared: false
      }
    })
    expect(emptyHtml).not.toContain('data-cycle-progress-row')
    expect(emptyHtml).not.toContain('space-y-1.5')

    const residualHtml = renderPanel({
      charIncome: makeIncome({
        weeklyIncome: 0,
        dailyIncome: 1400_0000,
        monthlyIncome: 25_0000_0000,
        totalIncome: 25_1400_0000
      }),
      expectedIncome: 25_1400_0000,
      groups: { weekly: [], daily: [], monthly: [], seasonal: [] },
      progress: {
        weeklyClearedCount: 0,
        dailyClearedCount: 0,
        monthlyClearedCount: 0,
        isWeeklyCleared: false,
        isAllCleared: false
      }
    })
    expect(extractCycleRow(residualHtml, '주간')).toBe('')
    expect(extractCycleRow(residualHtml, '일간')).toContain('1,400만')
    expect(extractCycleRow(residualHtml, '월간')).toContain('25억')
    expect(residualHtml).not.toContain('data-progress-sold')
  })

  it('진행률이 100%를 넘더라도 100%로 클램핑되고 올클 시 골드 색상을 적용한다', () => {
    const html = renderPanel({
      groups: {
        weekly: makeEntries(4, 'w', 4),
        daily: makeEntries(2, 'd', 2),
        monthly: [],
        seasonal: []
      },
      progress: {
        weeklyClearedCount: 5,
        dailyClearedCount: 2,
        monthlyClearedCount: 0,
        isWeeklyCleared: true,
        isAllCleared: true
      }
    })
    expect(html).toContain('text-amber-500')
    expect(extractCycleRow(html, '주간')).toContain('width:100%')
    expect(html).not.toContain('width:125%')
  })

  it('설정에서 고른 진행 막대 색을 막대·금액 글자에 쓰고, 고르지 않은 주기는 기본 색을 쓴다', () => {
    const html = renderPanel({
      barColors: { weekly: '#ff8800', complete: '#123456' },
      charIncome: makeIncome({
        weeklyIncome: 18_4200_0000,
        dailyIncome: 2800_0000,
        totalIncome: 18_7000_0000
      }),
      groups: {
        weekly: makeEntries(12, 'w', 8),
        daily: makeEntries(2, 'd', 2),
        monthly: [],
        seasonal: []
      },
      progress: {
        weeklyClearedCount: 8,
        dailyClearedCount: 2,
        monthlyClearedCount: 0,
        isWeeklyCleared: false,
        isAllCleared: false
      }
    })
    const weeklyRow = extractCycleRow(html, '주간')
    expect(weeklyRow).toContain('background-color:#ff8800')
    expect(weeklyRow).toContain('--cycle-color:#ff8800')
    expect(weeklyRow).not.toContain('bg-purple-400')
    expect(weeklyRow).not.toContain('text-violet-500')
    // 일간은 진행 중 색을 고르지 않았지만, 다 깨서 고른 완료 색을 쓴다
    const dailyRow = extractCycleRow(html, '일간')
    expect(dailyRow).toContain('background-color:#123456')
    expect(dailyRow).not.toContain('bg-emerald-500')
    expect(dailyRow).toContain('text-income-500')
  })
})
