import { describe, expect, it } from 'vitest'
import type { Character, CharacterBossEntry } from '@shared/types'
import {
  getAutoRefreshIntervalMs,
  hasBossSyncBudget,
  isBossSyncFailed,
  isRefreshFailed,
  needsBossSync,
  shouldAutoRefresh,
  shouldSyncBosses
} from './autoRefresh'
import { ALL_BOSSES, bossKey } from './bossData'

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

describe('전체 갱신 사이의 남은 보스 확인', () => {
  const sync = {
    now: 100 * MIN,
    lastSyncedAt: 95 * MIN,
    idleMs: 0,
    minutes: 5,
    pendingCount: 2,
    consecutiveFailures: 0
  }

  it('마지막 동기화에서 정한 간격이 지나면 확인하고, 꺼져 있거나 남은 보스가 없으면 하지 않는다', () => {
    expect(shouldSyncBosses(sync)).toBe(true)
    expect(shouldSyncBosses({ ...sync, lastSyncedAt: 96 * MIN })).toBe(false)
    expect(shouldSyncBosses({ ...sync, minutes: 10 })).toBe(false)
    expect(shouldSyncBosses({ ...sync, minutes: 10, lastSyncedAt: 90 * MIN })).toBe(true)
    expect(shouldSyncBosses({ ...sync, minutes: 0 })).toBe(false)
    expect(shouldSyncBosses({ ...sync, pendingCount: 0 })).toBe(false)
    expect(shouldSyncBosses({ ...sync, lastSyncedAt: null })).toBe(false)
  })

  it('마지막 동기화 뒤 PC 입력이 없었으면 하지 않는다', () => {
    expect(shouldSyncBosses({ ...sync, idleMs: 5 * MIN })).toBe(false)
    expect(shouldSyncBosses({ ...sync, idleMs: 4 * MIN })).toBe(true)
    // 마지막 동기화가 실패했으면 입력이 없어도 다시 확인한다
    expect(
      shouldSyncBosses({
        ...sync,
        lastSyncedAt: 90 * MIN,
        idleMs: 10 * MIN,
        consecutiveFailures: 1
      })
    ).toBe(true)
  })

  it('캐릭터가 많거나 연달아 실패하면 간격을 늘린다', () => {
    expect(shouldSyncBosses({ ...sync, pendingCount: 12 })).toBe(false)
    expect(shouldSyncBosses({ ...sync, pendingCount: 12, lastSyncedAt: 88 * MIN })).toBe(true)
    expect(shouldSyncBosses({ ...sync, consecutiveFailures: 1 })).toBe(false)
    expect(shouldSyncBosses({ ...sync, consecutiveFailures: 1, lastSyncedAt: 90 * MIN })).toBe(true)
  })

  it('자동 모드이고 지금 주기에 잡지 않은 보스가 남은 캐릭터만 확인한다', () => {
    const now = new Date('2026-12-13T12:00:00+09:00')
    const weekly = ALL_BOSSES.find((boss) => boss.resetType === 'weekly')!
    const entry = (clearedAt: string | null): CharacterBossEntry => ({
      bossKey: bossKey(weekly.name, weekly.difficulty),
      partySize: 1,
      isCleared: !!clearedAt,
      clearedAt,
      clearState: clearedAt ? 'cleared' : 'pending'
    })
    const character = (
      bosses: CharacterBossEntry[]
    ): Pick<Character, 'bossMode' | 'ocid' | 'bosses'> => ({
      bossMode: 'auto',
      ocid: 'ocid-1',
      bosses
    })
    expect(needsBossSync(character([entry(null)]), now)).toBe(true)
    expect(needsBossSync(character([entry('2026-12-12T12:00:00+09:00')]), now)).toBe(false)
    // 지난주 처치는 이번 주에 다시 잡아야 한다
    expect(needsBossSync(character([entry('2026-12-08T12:00:00+09:00')]), now)).toBe(true)
    expect(needsBossSync({ ...character([entry(null)]), bossMode: 'manual' }, now)).toBe(false)
    expect(needsBossSync({ ...character([entry(null)]), ocid: null }, now)).toBe(false)
  })

  it('오늘 남은 전체 갱신 몫을 빼고 하루 한도가 남을 때만 확인한다', () => {
    const five = { minutes: 30, characterCount: 5, autoCount: 5, pendingCount: 5 }
    const midnight = new Date('2026-12-13T00:00:00+09:00').getTime()
    const evening = new Date('2026-12-13T18:00:00+09:00').getTime()
    // 남은 전체 갱신 48번 × 10건 + 초기화 직전 5건 = 485건을 남겨 둔다
    expect(hasBossSyncBudget({ ...five, now: midnight, usedToday: 410 })).toBe(true)
    expect(hasBossSyncBudget({ ...five, now: midnight, usedToday: 411 })).toBe(false)
    const twelve = { minutes: 30, characterCount: 12, autoCount: 12, pendingCount: 12 }
    expect(hasBossSyncBudget({ ...twelve, now: midnight, usedToday: 0 })).toBe(false)
    expect(hasBossSyncBudget({ ...twelve, now: evening, usedToday: 0 })).toBe(true)
  })

  it('대상이 있는데 모두 실패했을 때만 실패로 본다', () => {
    expect(isBossSyncFailed({ syncedCount: 0, failedCount: 2, totalCount: 2 })).toBe(true)
    expect(isBossSyncFailed({ syncedCount: 1, failedCount: 1, totalCount: 2 })).toBe(false)
    expect(isBossSyncFailed({ syncedCount: 0, failedCount: 0, totalCount: 0 })).toBe(false)
  })
})
