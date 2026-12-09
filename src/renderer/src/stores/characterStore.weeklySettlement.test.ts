import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, ResetTimestamps, WeeklyIncomeRecord } from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import { hasWeeklyResetPassed } from '@shared/kstTime'
import { buildWeeklySnapshot } from '../../../main/lib/weeklyReset'
import { useCharacterStore } from './characterStore'

/*
 * 목요일 00시 — Renderer 일간 초기화(자정 타이머)가 Main 주간 결산(30초 주기)보다 먼저 와도
 * 지난주 일간 보스 수익이 결산에 그대로 들어가야 한다.
 */

const DAILY_BOSS = bossKey('시그너스', '노멀')
const WED_EVENING = '2026-10-07T12:00:00.000Z' // 10/7(수) 21:00 KST
const THU_MIDNIGHT = '2026-10-07T15:00:05.000Z' // 10/8(목) 00:00:05 KST
const LAST_WEEK_RESET = '2026-09-30T15:00:00.000Z' // 10/1(목) 00:00 KST

/** 저장소·결산을 흉내 낸 Main (저장 직전 결산 규칙은 ipc/storeHandlers의 setCharactersIfCurrent와 같다) */
const main = {
  characters: [] as Character[],
  timestamps: null as unknown as ResetTimestamps,
  history: [] as WeeklyIncomeRecord[]
}

function settle(nowIso: string): void {
  const snapshot = buildWeeklySnapshot({
    weekKey: '2026-10-01',
    nowIso,
    characters: main.characters,
    dropItems: [],
    dropRecords: [],
    ledgerEntries: [],
    timestamps: main.timestamps,
    bossMap: BOSS_MAP
  })
  main.history.push(snapshot.record)
  main.characters = snapshot.resetCharacters
  main.timestamps = snapshot.nextResetTimestamps
}

function character(): Character {
  return {
    id: 'a',
    name: 'a',
    ocid: null,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses: [
      {
        bossKey: DAILY_BOSS,
        partySize: 1,
        isCleared: true,
        clearedAt: WED_EVENING,
        pendingWeeklySnapshotClearedAt: null,
        clearState: 'cleared',
        // 지난주(10/1 주차) 목·월·수
        weeklyDailyClearedDates: ['2026-10-01', '2026-10-05', '2026-10-07']
      }
    ]
  }
}

beforeEach(() => {
  resetFakeWindow()
  main.characters = [character()]
  main.history = []
  main.timestamps = {
    lastDailyReset: '2026-10-07T03:00:00.000Z',
    lastWeeklyReset: LAST_WEEK_RESET,
    lastMonthlyReset: '2026-10-01T03:00:00.000Z'
  }
  stubApi('getResetTimestamps', () => main.timestamps)
  stubApi('getCharacters', () => structuredClone(main.characters))
  stubApi('patchResetTimestamps', (partial) => {
    main.timestamps = { ...main.timestamps, ...(partial as Partial<ResetTimestamps>) }
  })
  stubApi('setCharacters', (characters, options) => {
    const base = (options as { baseWeeklyReset?: string } | undefined)?.baseWeeklyReset
    if (base !== undefined) {
      const now = new Date(localStorage.getItem('msi.virtualNowIso') ?? Date.now())
      if (hasWeeklyResetPassed(new Date(main.timestamps.lastWeeklyReset), now)) {
        settle(now.toISOString())
      }
      if (base !== main.timestamps.lastWeeklyReset) {
        return { applied: false, reason: 'stale-weekly-reset' }
      }
    }
    main.characters = structuredClone(characters as Character[])
    return { applied: true }
  })
  useCharacterStore.setState({ characters: [], loaded: false })
})

describe('목요일 00시 일간 초기화와 주간 결산 순서', () => {
  it('Renderer 일간 초기화가 먼저 와도 지난주 일간 보스 3일분이 결산된다', async () => {
    setVirtualNow(WED_EVENING)
    await useCharacterStore.getState().load()

    // 앱을 켠 채 목요일 00시를 넘겼다 — Main 30초 확인 전에 Renderer 자정 타이머가 먼저 돈다
    setVirtualNow(THU_MIDNIGHT)
    await useCharacterStore.getState().applyResets()

    expect(main.history).toHaveLength(1)
    expect(main.history[0].crystalIncome).toBe(3 * BOSS_MAP.get(DAILY_BOSS)!.price)
  })

  it('결산 뒤 다시 불러온 상태에 일간 초기화가 적용되고 초기화 시각이 저장된다', async () => {
    setVirtualNow(WED_EVENING)
    await useCharacterStore.getState().load()
    setVirtualNow(THU_MIDNIGHT)
    await useCharacterStore.getState().applyResets()

    const [entry] = useCharacterStore.getState().characters[0].bosses
    expect(entry.isCleared).toBe(false)
    expect(entry.weeklyDailyClearedDates).toEqual([])
    expect(main.characters[0].bosses[0].isCleared).toBe(false)
    expect(main.timestamps.lastDailyReset).toBe(THU_MIDNIGHT)
    expect(main.timestamps.lastWeeklyReset).toBe(THU_MIDNIGHT)
  })

  it('같은 주 안의 일간 초기화는 이번 주 날짜를 남기고 결산하지 않는다', async () => {
    setVirtualNow('2026-10-06T03:00:00.000Z') // 10/6(화) 12:00 KST
    main.characters[0].bosses[0].weeklyDailyClearedDates = ['2026-10-01', '2026-10-05']
    main.characters[0].bosses[0].clearedAt = '2026-10-05T03:00:00.000Z'
    main.timestamps.lastDailyReset = '2026-10-05T03:00:00.000Z'
    await useCharacterStore.getState().load()

    expect(main.history).toHaveLength(0)
    expect(main.characters[0].bosses[0].weeklyDailyClearedDates).toEqual([
      '2026-10-01',
      '2026-10-05'
    ])
    expect(main.characters[0].bosses[0].isCleared).toBe(false)
    expect(main.timestamps.lastDailyReset).toBe('2026-10-06T03:00:00.000Z')
  })
})
