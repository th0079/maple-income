import { describe, expect, it } from 'vitest'
import { formatRefreshFailureMessage } from './refreshMessage'

const scheduler = (
  failedCount: number
): { syncedCount: number; failedCount: number; totalCount: number } => ({
  syncedCount: 2 - failedCount,
  failedCount,
  totalCount: 2
})

describe('formatRefreshFailureMessage', () => {
  it('모두 성공하면 안내하지 않는다', () => {
    expect(
      formatRefreshFailureMessage({ updatedCount: 3, failedCount: 0, scheduler: scheduler(0) })
    ).toBe('')
  })

  it('캐릭터 정보와 스케줄러 실패 수를 함께 알려 준다', () => {
    expect(
      formatRefreshFailureMessage({ updatedCount: 2, failedCount: 1, scheduler: scheduler(2) })
    ).toBe('캐릭터 정보 1명 · 스케줄러 2명의 갱신에 실패했습니다. 잠시 후 다시 시도해 주세요.')
  })

  it('스케줄러만 실패해도 알려 준다', () => {
    expect(
      formatRefreshFailureMessage({ updatedCount: 3, failedCount: 0, scheduler: scheduler(1) })
    ).toBe('스케줄러 1명의 갱신에 실패했습니다. 잠시 후 다시 시도해 주세요.')
  })
})
