import { describe, expect, it } from 'vitest'
import type { ResetTimestamps } from '@shared/types'
import {
  computeResetStatus,
  getBossClearState,
  getEntryClearState,
  getKstWeeklyStart,
  isInCurrentWeekKst
} from './resetTracker'

// 2026-10-01(목) 주차: 10/1 00:00 ~ 10/8 00:00 KST
const IN_WEEK = '2026-10-03T12:00:00.000Z' // 10/3(토) 21:00 KST
const MID_WEEK_NOW = new Date('2026-10-06T03:00:00.000Z') // 10/6(화) 12:00 KST
const NEXT_WEEK_NOW = new Date('2026-10-10T03:00:00.000Z') // 10/10(토) 12:00 KST
const MANUAL_LOCK = '2026-09-30T15:00:00.000Z#locked' // 10월 수동 잠금

describe('KST 주 경계 (목요일 00:00)', () => {
  it('수요일 23:59:59.999는 지난 주, 목요일 00:00은 새 주로 본다', () => {
    expect(getKstWeeklyStart(new Date('2026-10-07T14:59:59.999Z')).toISOString()).toBe(
      '2026-09-30T15:00:00.000Z'
    )
    expect(getKstWeeklyStart(new Date('2026-10-07T15:00:00.000Z')).toISOString()).toBe(
      '2026-10-07T15:00:00.000Z'
    )
  })

  it('#locked가 붙은 값은 이번 주 클리어로 보지 않는다', () => {
    expect(isInCurrentWeekKst(IN_WEEK, MID_WEEK_NOW)).toBe(true)
    expect(isInCurrentWeekKst(`${IN_WEEK}#locked`, MID_WEEK_NOW)).toBe(false)
    expect(isInCurrentWeekKst(IN_WEEK, NEXT_WEEK_NOW)).toBe(false)
  })
})

describe('getBossClearState', () => {
  it('주간 보스는 이번 주 클리어만 cleared로 본다', () => {
    expect(getBossClearState(true, IN_WEEK, 'weekly', MID_WEEK_NOW)).toBe('cleared')
    expect(getBossClearState(true, IN_WEEK, 'weekly', NEXT_WEEK_NOW)).toBe('pending')
    expect(getBossClearState(false, IN_WEEK, 'weekly', MID_WEEK_NOW)).toBe('pending')
  })

  it('월간 보스는 이번 주면 cleared, 이번 달 지난 주면 locked, 지난 달이면 pending이다', () => {
    expect(getBossClearState(true, IN_WEEK, 'monthly', MID_WEEK_NOW)).toBe('cleared')
    expect(getBossClearState(true, IN_WEEK, 'monthly', NEXT_WEEK_NOW)).toBe('locked')
    expect(getBossClearState(true, '2026-09-26T12:00:00.000Z', 'monthly', MID_WEEK_NOW)).toBe(
      'pending'
    )
  })

  it('예전 형식 수동 잠금 값은 잠근 주에도 locked로 본다', () => {
    expect(getBossClearState(true, MANUAL_LOCK, 'monthly', MID_WEEK_NOW)).toBe('locked')
  })
})

describe('getEntryClearState', () => {
  const locked = { isCleared: true, clearedAt: null, manualLockMonth: '2026-10' }

  it('월간 보스 수동 잠금은 그 달에만 locked이고 달이 바뀌면 pending이다', () => {
    expect(getEntryClearState(locked, 'monthly', MID_WEEK_NOW)).toBe('locked')
    expect(getEntryClearState(locked, 'monthly', new Date('2026-11-02T03:00:00.000Z'))).toBe(
      'pending'
    )
  })

  it('수동 잠금이 없으면 처치 시각으로 판정한다', () => {
    const cleared = { isCleared: true, clearedAt: IN_WEEK, manualLockMonth: null }
    expect(getEntryClearState(cleared, 'monthly', MID_WEEK_NOW)).toBe('cleared')
    expect(getEntryClearState(cleared, 'monthly', NEXT_WEEK_NOW)).toBe('locked')
  })
})

describe('computeResetStatus', () => {
  const lastReset = (iso: string): ResetTimestamps => ({
    lastDailyReset: iso,
    lastWeeklyReset: iso,
    lastMonthlyReset: iso
  })

  it('KST 자정을 넘기면 일간, 1일 00:00을 넘기면 월간 초기화로 판정한다', () => {
    // 9/30(수) 23:00 KST → 10/1(목) 00:10 KST
    const status = computeResetStatus(
      lastReset('2026-09-30T14:00:00.000Z'),
      new Date('2026-09-30T15:10:00.000Z')
    )

    expect(status.dailyReset).toBe(true)
    expect(status.monthlyReset).toBe(true)
  })

  // OS 시간대와 무관해야 한다 (테스트는 TZ=UTC). 예전 hasThursdayPassed()는 로컬 자정을 써서 여기서 실패했다
  it('10/7(수) 23:00 KST → 10/8(목) 00:30 KST를 주간 초기화로 판정한다', () => {
    const status = computeResetStatus(
      lastReset('2026-10-07T14:00:00.000Z'),
      new Date('2026-10-07T15:30:00.000Z')
    )

    expect(status.weeklyReset).toBe(true)
  })
})
