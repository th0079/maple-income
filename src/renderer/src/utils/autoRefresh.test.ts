import { describe, expect, it } from 'vitest'
import { getAutoRefreshIntervalMs, isRefreshFailed, shouldAutoRefresh } from './autoRefresh'

const MIN = 60 * 1000
const base = { now: 100 * MIN, minutes: 30, consecutiveFailures: 0 }

describe('자동 갱신 주기', () => {
  it('주기가 지나야 갱신하고, 꺼져 있으면 하지 않는다', () => {
    expect(shouldAutoRefresh({ ...base, lastRefreshedAt: 71 * MIN, reason: 'tick' })).toBe(false)
    expect(shouldAutoRefresh({ ...base, lastRefreshedAt: 70 * MIN, reason: 'tick' })).toBe(true)
    expect(shouldAutoRefresh({ ...base, minutes: 0, lastRefreshedAt: 0, reason: 'tick' })).toBe(
      false
    )
  })

  it('한 번도 갱신하지 않았으면(나중에 API 키를 넣음) 1분 확인 때 바로 갱신한다', () => {
    expect(shouldAutoRefresh({ ...base, lastRefreshedAt: null, reason: 'tick' })).toBe(true)
    expect(shouldAutoRefresh({ ...base, lastRefreshedAt: null, reason: 'focus' })).toBe(false)
  })

  it('창으로 돌아오면 5분만 지나도 갱신한다', () => {
    expect(shouldAutoRefresh({ ...base, lastRefreshedAt: 96 * MIN, reason: 'focus' })).toBe(false)
    expect(shouldAutoRefresh({ ...base, lastRefreshedAt: 95 * MIN, reason: 'focus' })).toBe(true)
  })

  it('연달아 실패하면 두 배씩 늘리되 4시간까지 (창으로 돌아와도 앞당기지 않는다)', () => {
    expect(getAutoRefreshIntervalMs(30, 0)).toBe(30 * MIN)
    expect(getAutoRefreshIntervalMs(30, 2)).toBe(120 * MIN)
    expect(getAutoRefreshIntervalMs(30, 10)).toBe(240 * MIN)
    // 주기 자체가 4시간보다 길면 그 주기를 그대로 쓴다
    expect(getAutoRefreshIntervalMs(300, 3)).toBe(300 * MIN)
    expect(
      shouldAutoRefresh({
        ...base,
        consecutiveFailures: 1,
        lastRefreshedAt: 95 * MIN,
        reason: 'focus'
      })
    ).toBe(false)
  })

  it('받아 오려 한 것이 모두 실패했을 때만 실패로 본다', () => {
    const scheduler = { syncedCount: 0, failedCount: 0, totalCount: 0 }
    expect(isRefreshFailed({ updatedCount: 0, failedCount: 3, scheduler })).toBe(true)
    expect(isRefreshFailed({ updatedCount: 1, failedCount: 2, scheduler })).toBe(false)
    expect(
      isRefreshFailed({
        updatedCount: 0,
        failedCount: 3,
        scheduler: { syncedCount: 1, failedCount: 1, totalCount: 2 }
      })
    ).toBe(false)
    expect(isRefreshFailed({ updatedCount: 0, failedCount: 0, scheduler })).toBe(false)
  })
})
