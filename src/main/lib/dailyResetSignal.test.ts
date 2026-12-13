import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getNextDailyResetSignalAt, startDailyResetSignal } from './dailyResetSignal'

const at = (iso: string): number => new Date(iso).getTime()

describe('일간 초기화 직전 신호', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('다음 23:59:40(KST)을 찾는다', () => {
    const today = at('2026-12-13T23:59:40+09:00')
    expect(getNextDailyResetSignalAt(at('2026-12-13T00:00:00+09:00'))).toBe(today)
    expect(getNextDailyResetSignalAt(today - 1)).toBe(today)
    expect(getNextDailyResetSignalAt(today)).toBe(at('2026-12-14T23:59:40+09:00'))
  })

  it('하루에 한 번, 자정 전에 부른다', () => {
    vi.setSystemTime(at('2026-12-13T20:00:00+09:00'))
    const calls: number[] = []
    const stop = startDailyResetSignal(() => calls.push(Date.now()))
    vi.advanceTimersByTime(48 * 60 * 60 * 1000)
    stop()
    expect(calls).toEqual([at('2026-12-13T23:59:40+09:00'), at('2026-12-14T23:59:40+09:00')])
    vi.advanceTimersByTime(48 * 60 * 60 * 1000)
    expect(calls).toHaveLength(2)
  })

  it('절전으로 자정을 넘겨 깨어나면 그날은 부르지 않고 다음 날 부른다', () => {
    vi.setSystemTime(at('2026-12-13T23:50:00+09:00'))
    const calls: number[] = []
    const stop = startDailyResetSignal(() => calls.push(Date.now()))
    vi.setSystemTime(at('2026-12-14T08:00:00+09:00'))
    vi.advanceTimersByTime(60_000)
    expect(calls).toEqual([])
    vi.advanceTimersByTime(24 * 60 * 60 * 1000)
    stop()
    expect(calls).toEqual([at('2026-12-14T23:59:40+09:00')])
  })
})
