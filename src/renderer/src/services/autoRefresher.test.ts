import { resetFakeWindow, stubApi } from '../test/fakeWindow'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Character } from '@shared/types'
import { createAutoRefresher } from './autoRefresher'
import { useCharacterStore, type SchedulerSyncResult } from '../stores/characterStore'
import { useSettingsStore } from '../stores/settingsStore'
import { ALL_BOSSES, bossKey } from '../utils/bossData'

const MIN = 60_000
const at = (iso: string): number => new Date(iso).getTime()
const OK: SchedulerSyncResult = { syncedCount: 1, failedCount: 0, totalCount: 1 }
const FAILED: SchedulerSyncResult = { syncedCount: 0, failedCount: 1, totalCount: 1 }

const weekly = ALL_BOSSES.find((boss) => boss.resetType === 'weekly')!
const character = {
  id: 'char-1',
  name: '히어로',
  ocid: 'ocid-1',
  bossMode: 'auto',
  bosses: [
    {
      bossKey: bossKey(weekly.name, weekly.difficulty),
      partySize: 1,
      isCleared: false,
      clearedAt: null,
      clearState: 'pending'
    }
  ]
} as unknown as Character

const syncAll = vi.fn<() => Promise<SchedulerSyncResult>>()
const syncPending = vi.fn<() => Promise<SchedulerSyncResult>>()
const refresh = vi.fn()

function setup(now: string, minutes = 30, bossCheckMinutes = 5): void {
  vi.setSystemTime(at(now))
  stubApi('getDesktopPreferences', () => ({ autoRefreshMinutes: minutes, bossCheckMinutes }))
  stubApi('getSystemIdleSeconds', () => 0)
  useCharacterStore.setState({
    characters: [character],
    loaded: true,
    isRefreshingCharacters: false,
    isSyncingSchedulers: false,
    lastRefreshedAt: Date.now(),
    lastSchedulersSyncedAt: Date.now(),
    syncAllAutoSchedulers: syncAll,
    syncPendingSchedulers: syncPending,
    refreshCharacters: refresh
  })
  useSettingsStore.setState({ hasApiKey: true })
}

beforeEach(() => {
  vi.useFakeTimers()
  resetFakeWindow()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  syncAll.mockReset().mockResolvedValue(OK)
  syncPending.mockReset().mockResolvedValue(OK)
  refresh.mockReset().mockResolvedValue({ updatedCount: 1, failedCount: 0, scheduler: OK })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('자동 갱신 확인', () => {
  it('전체 갱신 사이에는 창을 보지 않아도 5분 뒤 남은 보스만 확인한다', async () => {
    setup('2026-12-13T20:00:00+09:00')
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 4 * MIN)
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
    vi.setSystemTime(Date.now() + MIN)
    await check('tick')
    expect(syncPending).toHaveBeenCalledTimes(1)
    expect(refresh).not.toHaveBeenCalled()
  })

  it('보스 처치 확인 간격을 바꾸면 그 간격으로 확인한다', async () => {
    setup('2026-12-13T20:00:00+09:00', 30, 15)
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 14 * MIN)
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
    vi.setSystemTime(Date.now() + MIN)
    await check('tick')
    expect(syncPending).toHaveBeenCalledTimes(1)
  })

  it('보스 처치 확인 간격이 전체 갱신 주기 이상이면 전체 갱신에 맡긴다', async () => {
    setup('2026-12-13T20:00:00+09:00', 15, 15)
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 15 * MIN)
    useCharacterStore.setState({ lastRefreshedAt: Date.now() - 14 * MIN })
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
    vi.setSystemTime(Date.now() + MIN)
    await check('tick')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('하루 한도에서 남겨 둘 몫은 보스 처치 확인 간격이 아니라 전체 갱신 주기로 잰다', async () => {
    setup('2026-12-13T20:00:00+09:00')
    // 남은 전체 갱신 8번 × 2건이면 여유가 있고, 5분 간격(47번)으로 재면 한도를 넘는다
    localStorage.setItem('msi.autoRefreshCalls', JSON.stringify({ date: '2026-12-13', count: 850 }))
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 5 * MIN)
    await check('tick')
    expect(syncPending).toHaveBeenCalledTimes(1)
  })

  it('보스 처치 확인이 꺼져 있어도 전체 갱신과 초기화 직전 동기화는 한다', async () => {
    setup('2026-12-13T23:20:00+09:00', 30, 0)
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 29 * MIN)
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
    vi.setSystemTime(Date.now() + MIN)
    await check('tick')
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.setSystemTime(at('2026-12-13T23:59:40+09:00'))
    await check('beforeReset')
    expect(syncAll).toHaveBeenCalledTimes(1)
  })

  it('마지막 동기화 뒤 PC 입력이 없었으면 확인하지 않는다', async () => {
    setup('2026-12-13T20:00:00+09:00')
    stubApi('getSystemIdleSeconds', () => 10 * 60)
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 10 * MIN)
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
  })

  it('초기화 직전에는 자동 모드 캐릭터를 모두 동기화하고, 자동 갱신이 꺼져 있으면 하지 않는다', async () => {
    setup('2026-12-13T23:59:40+09:00')
    await createAutoRefresher()('beforeReset')
    expect(syncAll).toHaveBeenCalledTimes(1)
    setup('2026-12-13T23:59:40+09:00', 0)
    await createAutoRefresher()('beforeReset')
    expect(syncAll).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['자정 전이면 한 번 하고', '2026-12-13T23:59:50+09:00', 1],
    ['자정이 지났으면 하지 않는다', '2026-12-14T00:00:01+09:00', 0]
  ])('앞의 확인이 도는 중이면 끝난 뒤 %s', async (_name, finishedAt, expected) => {
    setup('2026-12-13T23:59:35+09:00')
    const check = createAutoRefresher()
    useCharacterStore.setState({ lastSchedulersSyncedAt: Date.now() - 6 * MIN })
    let finish = (): void => {}
    syncPending.mockImplementation(() => new Promise((resolve) => (finish = () => resolve(OK))))
    const ticking = check('tick')
    await vi.waitFor(() => expect(syncPending).toHaveBeenCalled())
    vi.setSystemTime(at('2026-12-13T23:59:40+09:00'))
    await check('beforeReset')
    expect(syncAll).not.toHaveBeenCalled()
    vi.setSystemTime(at(finishedAt))
    finish()
    await ticking
    expect(syncAll).toHaveBeenCalledTimes(expected)
  })

  it('다른 곳에서 동기화 중이면 끝나기를 기다렸다가 초기화 직전 동기화를 한다', async () => {
    setup('2026-12-13T23:59:40+09:00')
    useCharacterStore.setState({ isSyncingSchedulers: true })
    const checking = createAutoRefresher()('beforeReset')
    await vi.advanceTimersByTimeAsync(1000)
    expect(syncAll).not.toHaveBeenCalled()
    useCharacterStore.setState({ isSyncingSchedulers: false })
    await checking
    expect(syncAll).toHaveBeenCalledTimes(1)
  })

  it('전체 갱신이 실패하는 동안에는 남은 보스를 확인하지 않는다', async () => {
    setup('2026-12-13T20:00:00+09:00')
    refresh.mockResolvedValue({ updatedCount: 0, failedCount: 1, scheduler: FAILED })
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 30 * MIN)
    await check('tick')
    expect(refresh).toHaveBeenCalledTimes(1)
    useCharacterStore.setState({ lastRefreshedAt: Date.now() })
    vi.setSystemTime(Date.now() + 20 * MIN)
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
  })

  it('남은 보스 확인이 실패해 늘린 간격은 전체 갱신이 성공하면 되돌린다', async () => {
    setup('2026-12-13T20:00:00+09:00')
    const check = createAutoRefresher()
    syncPending.mockResolvedValue(FAILED)
    vi.setSystemTime(Date.now() + 5 * MIN)
    await check('tick')
    expect(syncPending).toHaveBeenCalledTimes(1)
    useCharacterStore.setState({ lastSchedulersSyncedAt: Date.now() })
    vi.setSystemTime(Date.now() + 5 * MIN)
    await check('tick')
    expect(syncPending).toHaveBeenCalledTimes(1)

    vi.setSystemTime(Date.now() + 20 * MIN)
    await check('tick')
    expect(refresh).toHaveBeenCalledTimes(1)
    useCharacterStore.setState({ lastRefreshedAt: Date.now(), lastSchedulersSyncedAt: Date.now() })
    vi.setSystemTime(Date.now() + 5 * MIN)
    await check('tick')
    expect(syncPending).toHaveBeenCalledTimes(2)
  })

  it('오늘 쓴 호출이 한도에 닿으면 남은 보스 확인만 멈춘다', async () => {
    setup('2026-12-13T20:00:00+09:00')
    localStorage.setItem('msi.autoRefreshCalls', JSON.stringify({ date: '2026-12-13', count: 900 }))
    const check = createAutoRefresher()
    vi.setSystemTime(Date.now() + 5 * MIN)
    await check('tick')
    expect(syncPending).not.toHaveBeenCalled()
    vi.setSystemTime(at('2026-12-13T23:59:40+09:00'))
    await check('beforeReset')
    expect(syncAll).toHaveBeenCalledTimes(1)
  })
})
