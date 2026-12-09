import { describe, expect, it } from 'vitest'
import type { WeeklyIncomeRecord } from '@shared/types'
import {
  buildIncomePageSummary,
  dayWithWeekdayLabel,
  getDropRecordDateOptions,
  getMonthKey,
  getWeekKeyFromDate,
  monthListLabel,
  pastYearPrefix,
  recordedAtLabel,
  toDropRecordedAt,
  weekDateSpanLabel,
  weekLabel,
  weekListLabel,
  weekMonthNthLabel,
  weekRangeLabel,
  yearChangeMark
} from './incomePage'

describe('드롭 기록 날짜', () => {
  it('KST 날짜를 요일과 함께 표시한다', () => {
    expect(dayWithWeekdayLabel('2026-10-01')).toBe('10/1 (목)')
    expect(dayWithWeekdayLabel('2026-10-07')).toBe('10/7 (수)')
    expect(dayWithWeekdayLabel('2026-12-31')).toBe('12/31 (목)')
  })

  it('등록 시각은 KST 날짜·요일과 시:분으로 표시한다', () => {
    // UTC 15:05 = KST 다음 날 00:05 (테스트는 TZ=UTC로 돈다)
    expect(recordedAtLabel('2026-10-17T15:05:00.000Z')).toBe('10/18 (일) 00:05')
    expect(recordedAtLabel('2026-10-18T05:30:00.000Z')).toBe('10/18 (일) 14:30')
    expect(recordedAtLabel('잘못된 값')).toBe('')
  })

  it('이번 주는 목요일부터 오늘까지만 고를 수 있다', () => {
    expect(getDropRecordDateOptions('2026-10-01', '2026-10-03')).toEqual([
      '2026-10-01',
      '2026-10-02',
      '2026-10-03'
    ])
    expect(getDropRecordDateOptions('2026-10-01', '2026-10-01')).toEqual(['2026-10-01'])
  })

  it('지난 주차는 목~수 7일을 모두 고를 수 있고, 월 경계를 넘는다', () => {
    expect(getDropRecordDateOptions('2026-09-24', '2026-10-03')).toEqual([
      '2026-09-24',
      '2026-09-25',
      '2026-09-26',
      '2026-09-27',
      '2026-09-28',
      '2026-09-29',
      '2026-09-30'
    ])
  })

  it('주차 전체가 오늘 이후면 7일을 그대로 보여 준다 (빈 목록 방지)', () => {
    expect(getDropRecordDateOptions('2026-10-08', '2026-10-03')).toHaveLength(7)
  })

  it('오늘이면 지금 시각, 지난 날짜면 그날 KST 23:59', () => {
    const now = new Date('2026-10-02T06:30:00.000Z') // KST 10/2 15:30
    expect(toDropRecordedAt('2026-10-02', now)).toBe(now.toISOString())
    expect(toDropRecordedAt('2026-09-29', now)).toBe('2026-09-29T14:59:00.000Z') // KST 9/29 23:59
  })

  it('자정을 넘겨 어제 날짜로 등록해도 그날 가장 이른 시각이 되지 않는다 (KST 날짜 기준)', () => {
    const now = new Date('2026-10-01T15:10:00.000Z') // KST 10/2 00:10 (UTC로는 10/1)
    expect(toDropRecordedAt('2026-10-02', now)).toBe(now.toISOString())
    expect(toDropRecordedAt('2026-10-01', now)).toBe('2026-10-01T14:59:00.000Z') // KST 10/1 23:59
  })
})

// 테스트는 TZ=UTC에서 돈다. 예전 구현은 로컬 시간을 써서 KST가 아니면 하루 앞 날짜가 나왔다.
describe('주차 라벨', () => {
  it('주차 키의 목요일~수요일을 KST 날짜로 표시한다', () => {
    expect(weekLabel('2026-10-01', 2026)).toBe('10/1~10/7')
    expect(weekLabel('2026-10-29', 2026)).toBe('10/29~11/4')
    expect(weekRangeLabel('2025-12-25')).toBe('12/25~12/31')
    expect(weekDateSpanLabel('2026-10-01')).toBe('10/1 ~ 10/7')
  })

  it('해당 월의 몇 번째 주차인지와 연도를 표시한다', () => {
    expect(weekMonthNthLabel('2026-10-01', 2026)).toBe('10월 1주차')
    expect(weekMonthNthLabel('2026-10-08', 2026)).toBe('10월 2주차')
    expect(weekMonthNthLabel('2026-10-29', 2026)).toBe('10월 5주차')
    expect(weekMonthNthLabel('2026-09-03', 2026)).toBe('9월 1주차')
    expect(weekMonthNthLabel('2026-09-24', 2026)).toBe('9월 4주차')
    expect(weekMonthNthLabel('2025-12-25', 2026)).toBe('25년 12월 4주차')
  })

  it('단독 주차 라벨은 올해가 아니면 앞에 연도를 붙인다 (주차는 목요일이 속한 연도 기준)', () => {
    expect(weekLabel('2025-12-25', 2026)).toBe('25년 12/25~12/31')
    expect(weekLabel('2025-12-31', 2026)).toBe('25년 12/31~1/6')
    expect(weekLabel('2026-01-01', 2026)).toBe('1/1~1/7')
    expect(pastYearPrefix('2026-01', 2026)).toBe('')
    expect(pastYearPrefix('', 2026)).toBe('')
  })

  it('목록·차트 라벨은 앞 항목과 연도가 바뀌는 항목에만 연도를 붙인다', () => {
    // 오래된 순 차트: 25년 11월, 12월, 26년 1월, 2월
    const months = ['2025-11', '2025-12', '2026-01', '2026-02']
    expect(months.map((key, i) => monthListLabel(key, months[i - 1], 2026))).toEqual([
      '25년 11월',
      '12월',
      '26년 1월',
      '2월'
    ])
    // 최신 순 목록: 첫 항목이 올해면 연도 없이 시작하고, 지난해로 넘어가는 주차에만 붙인다
    const weeks = ['2026-01-08', '2026-01-01', '2025-12-25', '2025-12-18']
    expect(weeks.map((key, i) => weekListLabel(key, weeks[i - 1], 2026))).toEqual([
      '1/8~1/14',
      '1/1~1/7',
      '25년 12/25~12/31',
      '12/18~12/24'
    ])
    expect(yearChangeMark('2026-03', '2026-02', 2026)).toBe('')
    expect(yearChangeMark('', undefined, 2026)).toBe('')
  })

  it('주차가 속한 달은 그 주 목요일의 연-월이다', () => {
    expect(getMonthKey('2026-10-01')).toBe('2026-10')
    expect(getMonthKey('2026-10-29')).toBe('2026-10')
  })

  it('시각을 주차 키로 바꾸고, 잠금 접미사는 무시한다', () => {
    expect(getWeekKeyFromDate('2026-10-03T12:00:00.000Z')).toBe('2026-10-01')
    expect(getWeekKeyFromDate('2026-09-30T15:00:00.000Z#locked')).toBe('2026-10-01')
  })
})

describe('수익 현황 월 목록', () => {
  // 매달 첫 목요일 주차에 결산이 하나씩 있는 10개월 기록
  const weekKeys = [
    '2025-10-02',
    '2025-11-06',
    '2025-12-04',
    '2026-01-01',
    '2026-02-05',
    '2026-03-05',
    '2026-04-02',
    '2026-05-07',
    '2026-06-04',
    '2026-07-02'
  ]
  const incomeHistory: WeeklyIncomeRecord[] = weekKeys.map((weekKey) => ({
    id: `income-${weekKey}`,
    weekKey,
    weekEnd: `${weekKey}T00:00:00.000Z`,
    crystalIncome: 100,
    dropIncome: 0,
    ledgerNet: 0,
    characterIncomes: []
  }))
  const summary = buildIncomePageSummary({
    items: [],
    records: [],
    incomeHistory,
    characters: [],
    entries: [],
    currentCrystalIncome: 0,
    bossMap: new Map()
  })

  it('월 이동에 쓰는 목록은 6개월로 자르지 않고 기록이 있는 모든 달을 담는다', () => {
    for (const weekKey of weekKeys) {
      expect(summary.allMonthKeys).toContain(getMonthKey(weekKey))
    }
    expect(summary.allMonthKeys).toEqual([...summary.allMonthKeys].sort())
  })

  it('월간 차트 데이터만 최근 6개월로 자른다', () => {
    expect(summary.monthChartData).toHaveLength(6)
  })
})

describe('결산한 주의 가계부 합계', () => {
  const settled: WeeklyIncomeRecord = {
    id: 'w',
    weekKey: '2026-09-24',
    weekEnd: '2026-09-30T15:00:00.000Z',
    crystalIncome: 100,
    dropIncome: 0,
    // 결산 당시 가계부 합계
    ledgerNet: 5_000,
    characterIncomes: []
  }
  const ledgerOf = (summary: ReturnType<typeof buildIncomePageSummary>): number | undefined =>
    summary.allWeeks.find((week) => week.weekKey === '2026-09-24')?.ledgerNet

  const summarize = (
    entries: Parameters<typeof buildIncomePageSummary>[0]['entries']
  ): ReturnType<typeof buildIncomePageSummary> =>
    buildIncomePageSummary({
      items: [],
      records: [],
      incomeHistory: [settled],
      characters: [],
      entries,
      currentCrystalIncome: 0,
      bossMap: new Map()
    })

  it('결산한 주의 가계부를 모두 지우면 0이다 (결산 당시 값을 쓰지 않는다)', () => {
    expect(ledgerOf(summarize([]))).toBe(0)
  })

  it('남아 있는 항목의 실시간 합계를 쓴다', () => {
    expect(
      ledgerOf(
        summarize([
          {
            id: 'a',
            type: 'income',
            category: '기타',
            amount: 3_000,
            date: '2026-09-25T03:00:00.000Z'
          },
          {
            id: 'b',
            type: 'expense',
            category: '기타',
            amount: 1_000,
            date: '2026-09-26T03:00:00.000Z'
          }
        ] as Parameters<typeof buildIncomePageSummary>[0]['entries'])
      )
    ).toBe(2_000)
  })
})
