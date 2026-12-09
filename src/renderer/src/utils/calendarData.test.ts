import { describe, expect, it } from 'vitest'
import type { WeeklyIncomeRecord } from '@shared/types'
import { buildCalendarActivity, clampDropIsoToWeek, toKstDateString } from './calendarData'

// 2026-09-24(목) 주차: 9/24 00:00 ~ 10/1 00:00 KST
const WEEK_KEY = '2026-09-24'

describe('clampDropIsoToWeek', () => {
  it('주차 안의 시각은 그대로 둔다', () => {
    const iso = '2026-09-28T03:00:00.000Z'
    expect(clampDropIsoToWeek(iso, WEEK_KEY)).toBe(iso)
  })

  it('결산(초기화) 시각처럼 다음 주에 속한 시각은 주차 마지막 날(수)로 당긴다', () => {
    const resetAt = '2026-09-30T15:00:00.000Z' // 10/1(목) 00:00 KST
    const clamped = clampDropIsoToWeek(resetAt, WEEK_KEY)
    expect(toKstDateString(clamped)).toBe('2026-09-30')
  })

  it('지난 주차로 뒤늦게 등록한 시각도 그 주차 안에 표시한다', () => {
    const registeredAt = '2026-10-01T05:00:00.000Z#suffix' // 10/1(목) 14:00 KST
    expect(toKstDateString(clampDropIsoToWeek(registeredAt, WEEK_KEY))).toBe('2026-09-30')
  })

  it('주차 시작 전 시각은 주차 첫날로 맞춘다', () => {
    const before = '2026-09-20T03:00:00.000Z'
    expect(toKstDateString(clampDropIsoToWeek(before, WEEK_KEY))).toBe('2026-09-24')
  })

  it('주차 키를 해석할 수 없으면 시각을 그대로 둔다', () => {
    const iso = '2026-10-01T05:00:00.000Z'
    expect(clampDropIsoToWeek(iso, undefined)).toBe(iso)
    expect(clampDropIsoToWeek(iso, 'invalid')).toBe(iso)
  })
})

describe('지난 주 결산 드롭 활동 id', () => {
  it('같은 캐릭터·아이템이 보관함 구분으로 따로 묶여도 활동 id(React key)가 겹치지 않는다', () => {
    const drop = {
      dropItemId: 'item',
      dropItemName: '몽환의 벨트',
      characterId: 'char',
      quantity: 1,
      totalPrice: 1_000,
      recordedAt: '2026-09-28T03:00:00.000Z'
    }
    const record = {
      weekKey: WEEK_KEY,
      weekStart: '2026-09-23T15:00:00.000Z',
      weekEnd: '2026-09-30T15:00:00.000Z',
      crystalIncome: 0,
      dropIncome: 2_000,
      totalIncome: 2_000,
      characterIncomes: [],
      dropItems: [drop, { ...drop, storage: 'stored' }]
    } as unknown as WeeklyIncomeRecord
    const { allActivities } = buildCalendarActivity({
      year: 2026,
      month: 9,
      characters: [],
      incomeHistory: [record],
      dropRecords: [],
      dropItems: [],
      ledgerEntries: [],
      bossMap: new Map()
    })
    const ids = allActivities.filter((activity) => activity.type === 'drop').map((a) => a.id)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })
})
