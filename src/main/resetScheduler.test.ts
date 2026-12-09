import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ResetTimestamps, WeeklyIncomeRecord } from '@shared/types'

/* 데이터를 통째로 바꾼 뒤의 결산과 시작 순서 (OPUS-5) */

const state = vi.hoisted(() => ({
  now: new Date('2026-10-09T03:00:00.000Z'), // 10/9(금) 12:00 KST, 이번 주 10/8(목)
  timestamps: null as unknown as ResetTimestamps,
  history: [] as WeeklyIncomeRecord[],
  failRead: false,
  handlers: [] as string[]
}))

vi.mock('electron', () => ({
  app: { isPackaged: false },
  BrowserWindow: { getAllWindows: () => [] }
}))
vi.mock('./store', () => ({
  default: {
    getResetTimestamps: () => {
      if (state.failRead) throw new Error('읽기 전용 저장소')
      return state.timestamps
    },
    getCharacters: () => [],
    getDropItems: () => [],
    getDropRecords: () => [],
    getLedgerEntries: () => [
      { id: 'l', type: 'income', category: '기타', amount: 1_000, date: '2026-10-03T03:00:00.000Z' }
    ],
    getIncomeHistory: () => state.history,
    getSettings: () => ({}),
    persistWeeklySnapshot: (input: {
      existingHistory: WeeklyIncomeRecord[]
      snapshotRecord: WeeklyIncomeRecord | null
      nextResetTimestamps: ResetTimestamps
    }) => {
      if (input.snapshotRecord) state.history = [...input.existingHistory, input.snapshotRecord]
      state.timestamps = input.nextResetTimestamps
    }
  }
}))
vi.mock('./lib/autoBackup', () => ({ runAutoBackup: vi.fn() }))
vi.mock('./ipc/trustedIpc', () => ({
  handleTrusted: (channel: string) => void state.handlers.push(channel)
}))
vi.mock('./lib/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))
vi.mock('./lib/virtualTime', () => ({
  ensureRealDataBackup: vi.fn(),
  getNow: () => state.now,
  getVirtualNowIso: () => null,
  loadPersistedVirtualTime: vi.fn(),
  restoreRealDataBackup: vi.fn(),
  setVirtualNow: vi.fn()
}))

const { initResetScheduler, settleAfterDataReplaced } = await import('./resetScheduler')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval'] })
  state.history = []
  state.failRead = false
  state.handlers = []
  state.timestamps = {
    lastDailyReset: '2026-10-09T00:00:00.000Z',
    lastWeeklyReset: '2026-10-07T15:00:00.000Z',
    lastMonthlyReset: '2026-10-09T00:00:00.000Z'
  }
})

afterEach(() => {
  vi.useRealTimers()
})

describe('settleAfterDataReplaced', () => {
  it('이번 주에 지난 주 백업을 복원하면 그 주를 결산한다', async () => {
    // 복원한 데이터: 10/1 주차 중에 만든 백업 (그 주 가계부 1,000)
    state.timestamps = { ...state.timestamps, lastWeeklyReset: '2026-09-30T15:00:00.000Z' }

    await settleAfterDataReplaced()

    expect(state.history.map((record) => record.weekKey)).toEqual(['2026-10-01'])
    expect(state.history[0].ledgerNet).toBe(1_000)
    expect(state.timestamps.lastWeeklyReset).toBe(state.now.toISOString())
  })

  it('같은 주 데이터면 결산하지 않는다', async () => {
    await settleAfterDataReplaced()
    expect(state.history).toEqual([])
  })
})

describe('initResetScheduler', () => {
  it('시작 결산이 실패해도 시각 핸들러를 등록하고 앱 시작을 막지 않는다', async () => {
    state.failRead = true

    await expect(initResetScheduler()).resolves.toBeUndefined()

    expect(state.handlers).toEqual(
      expect.arrayContaining(['dev:get-virtual-now', 'dev:set-virtual-now'])
    )
  })
})
