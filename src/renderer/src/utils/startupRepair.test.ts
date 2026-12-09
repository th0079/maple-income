import { describe, expect, it } from 'vitest'
import source from '../App.tsx?raw'
import type { WeeklyIncomeRecord } from '@shared/types'
import { dedupeIncomeHistory, getFutureResetTimestampPatch } from './startupRepair'

const NOW = '2026-10-06T03:00:00.000Z'

describe('getFutureResetTimestampPatch', () => {
  it('미래 초기화 시각만 지금으로 되돌린다', () => {
    expect(
      getFutureResetTimestampPatch(
        {
          lastDailyReset: '2026-10-06T02:00:00.000Z',
          lastWeeklyReset: '2026-10-20T00:00:00.000Z',
          lastMonthlyReset: '2026-10-01T00:00:00.000Z'
        },
        NOW
      )
    ).toEqual({ lastWeeklyReset: NOW })
  })

  it('고칠 것이 없으면 빈 값', () => {
    expect(
      getFutureResetTimestampPatch(
        { lastDailyReset: NOW, lastWeeklyReset: NOW, lastMonthlyReset: NOW },
        NOW
      )
    ).toEqual({})
  })
})

describe('dedupeIncomeHistory', () => {
  it('같은 주차 결산은 먼저 나온 것만 남기고 미래 주차 결산도 지우지 않는다', () => {
    const record = (id: string, weekKey: string): WeeklyIncomeRecord =>
      ({ id, weekKey }) as WeeklyIncomeRecord
    const history = [
      record('a', '2026-10-01'),
      record('b', '2026-10-01'),
      record('c', '2026-12-31')
    ]
    expect(dedupeIncomeHistory(history).map((item) => item.id)).toEqual(['a', 'c'])
  })
})

describe('앱 시작 보정', () => {
  // App.tsx는 화면 전체를 불러와 단위 테스트로 돌리기 어려워, 시작 보정이 어떤 저장을 하는지 소스로 고정한다
  const body = source.slice(
    source.indexOf('async function sanitizePersistedDataIfNeeded'),
    source.indexOf('type Page =')
  )

  it('가계부·드롭·캐릭터를 다시 쓰거나 결산 팝업 기록을 비우지 않는다', () => {
    expect(body).not.toMatch(/setBootstrapData|writeBootstrapData|setLedgerEntries|setDropRecords/)
    expect(body).not.toMatch(/setCharacters|setPendingWeeklyResetRecord/)
    expect(body).toMatch(/patchResetTimestamps/)
    expect(body).toMatch(/setIncomeHistory/)
  })
})
