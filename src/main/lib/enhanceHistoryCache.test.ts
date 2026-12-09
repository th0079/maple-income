import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' } }))
vi.mock('better-sqlite3', () => ({ default: vi.fn() }))
vi.mock('./nexonClient', () => ({ getEnhanceHistory: vi.fn(), requireApiKey: () => '' }))
vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))

const { CACHE_REFRESH_MS, isCacheFresh, staleCacheCutoff } = await import('./enhanceHistoryService')

describe('강화 기록 캐시 갱신 기한', () => {
  const now = Date.parse('2026-11-08T00:00:00.000Z')

  it('정리 기준 시각은 갱신 기한(29일) 전이고, 그보다 먼저 받은 행만 지운다', () => {
    const cutoff = staleCacheCutoff(now)
    expect(Date.parse(cutoff)).toBe(now - CACHE_REFRESH_MS)
    // 기준보다 먼저 받은 행 = 오래된 캐시 (DELETE WHERE fetched_at < cutoff)
    const stale = new Date(now - CACHE_REFRESH_MS - 1).toISOString()
    const fresh = new Date(now - CACHE_REFRESH_MS + 60_000).toISOString()
    expect(stale < cutoff).toBe(true)
    expect(fresh < cutoff).toBe(false)
    expect(isCacheFresh(stale, now)).toBe(false)
    expect(isCacheFresh(fresh, now)).toBe(true)
  })
})
