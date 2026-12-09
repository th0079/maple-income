import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Character, ResetTimestamps } from '@shared/types'

/* 캐릭터 저장 직전 주간 결산 — Renderer 자정 초기화가 Main 30초 확인보다 먼저 와도 결산 전 데이터를 덮지 않는다 */

const state = vi.hoisted(() => ({
  now: new Date('2026-10-07T15:00:05.000Z'), // 10/8(목) 00:00:05 KST
  timestamps: null as unknown as ResetTimestamps,
  saved: [] as unknown[],
  settleCalls: 0,
  settings: { apiKey: 'live_SAVED_KEY_1234', goalAsset: 0 } as Record<string, unknown>
}))

vi.mock('electron', () => ({ app: { isPackaged: false } }))
vi.mock('../store', () => ({
  default: {
    getResetTimestamps: () => state.timestamps,
    getSettings: () => state.settings,
    setCharacters: (characters: unknown) => void state.saved.push(characters)
  },
  getActiveDatabasePath: () => ''
}))
vi.mock('../resetScheduler', () => ({
  checkMissedResets: async () => {
    state.settleCalls++
    state.timestamps = { ...state.timestamps, lastWeeklyReset: state.now.toISOString() }
  }
}))
vi.mock('../lib/virtualTime', () => ({ getNow: () => state.now }))
vi.mock('../lib/logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))
vi.mock('../repository/sqliteRepository', () => ({ searchSqliteDebugRecords: vi.fn() }))
vi.mock('./trustedIpc', () => ({ handleTrusted: vi.fn() }))
vi.mock('./storeNotifications', () => ({ notifyStoreChanged: vi.fn() }))
vi.mock('../lib/autoBackup', () => ({ scheduleChangeBackup: vi.fn() }))
vi.mock('../lib/profileSwitch', () => ({ assertNotSwitchingProfile: vi.fn() }))

const { keepSavedApiKey, setCharactersIfCurrent, toRendererSettings } =
  await import('./storeHandlers')

const LAST_WEEK_RESET = '2026-09-30T15:00:00.000Z' // 10/1(목) 00:00 KST
const characters = [{ id: 'a' }] as unknown as Character[]

beforeEach(() => {
  state.timestamps = {
    lastDailyReset: '2026-10-07T03:00:00.000Z',
    lastWeeklyReset: LAST_WEEK_RESET,
    lastMonthlyReset: '2026-10-01T03:00:00.000Z'
  }
  state.saved = []
  state.settleCalls = 0
})

describe('setCharactersIfCurrent', () => {
  it('주간 경계를 넘었는데 결산 전이면 먼저 결산하고, 결산 전 기준의 저장은 거부한다', async () => {
    const result = await setCharactersIfCurrent(characters, { baseWeeklyReset: LAST_WEEK_RESET })

    expect(state.settleCalls).toBe(1)
    expect(result).toEqual({ applied: false, reason: 'stale-weekly-reset' })
    expect(state.saved).toHaveLength(0)
  })

  it('결산 뒤 새 기준으로 보낸 저장은 받아들인다', async () => {
    await setCharactersIfCurrent(characters, { baseWeeklyReset: LAST_WEEK_RESET })
    const result = await setCharactersIfCurrent(characters, {
      baseWeeklyReset: state.timestamps.lastWeeklyReset
    })

    expect(state.settleCalls).toBe(1)
    expect(result).toEqual({ applied: true })
    expect(state.saved).toHaveLength(1)
  })

  it('같은 주 안의 저장은 결산하지 않고 그대로 저장한다', async () => {
    state.now = new Date('2026-10-07T14:59:59.000Z') // 10/7(수) 23:59:59 KST
    const result = await setCharactersIfCurrent(characters, { baseWeeklyReset: LAST_WEEK_RESET })
    state.now = new Date('2026-10-07T15:00:05.000Z')

    expect(state.settleCalls).toBe(0)
    expect(result).toEqual({ applied: true })
  })

  it('기준 없이 보낸 저장(예전 방식)은 결산 여부와 상관없이 그대로 저장한다', async () => {
    const result = await setCharactersIfCurrent(characters)

    expect(state.settleCalls).toBe(0)
    expect(result).toEqual({ applied: true })
  })
})

describe('API 키는 Main에만 (AGENTS.md §5)', () => {
  it('화면으로 보내는 설정에는 키 원문 대신 저장 여부와 뒤 4자리만 있다', () => {
    const sent = toRendererSettings(state.settings as never)
    expect(JSON.stringify(sent)).not.toContain('SAVED_KEY')
    expect(sent).toMatchObject({ hasApiKey: true, apiKeyHint: '1234', goalAsset: 0 })
    expect('apiKey' in sent).toBe(false)
    expect(toRendererSettings({ apiKey: '' } as never)).toMatchObject({
      hasApiKey: false,
      apiKeyHint: ''
    })
  })

  it('화면이 보낸 설정의 빈 키는 저장된 키를 덮지 않고, 새 키만 바꾼다', () => {
    expect(keepSavedApiKey({ goalAsset: 5 })).toEqual({
      goalAsset: 5,
      apiKey: 'live_SAVED_KEY_1234'
    })
    expect(keepSavedApiKey({ apiKey: '  ' })).toEqual({ apiKey: 'live_SAVED_KEY_1234' })
    expect(keepSavedApiKey({ apiKey: ' new-key ' })).toEqual({ apiKey: 'new-key' })
    // 화면용 표시 칸이 섞여 와도 저장하지 않는다
    expect(keepSavedApiKey({ hasApiKey: true, apiKeyHint: '1234' } as never)).toEqual({
      apiKey: 'live_SAVED_KEY_1234'
    })
  })
})
