import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, CharacterBossEntry, ResetTimestamps } from '@shared/types'
import { useCharacterStore } from './characterStore'

const WEEKLY_BOSS = '카링__익스트림'
const NOW = '2026-10-06T03:00:00.000Z' // 10/6 12:00 KST

function weeklyEntry(clearedAt: string | null): CharacterBossEntry {
  return {
    bossKey: WEEKLY_BOSS,
    partySize: 1,
    isCleared: clearedAt !== null,
    clearedAt,
    pendingWeeklySnapshotClearedAt: null,
    clearState: clearedAt ? 'cleared' : 'pending',
    weeklyDailyClearedDates: []
  }
}

function character(clearedAt: string | null): Character {
  return {
    id: 'a',
    name: 'a',
    ocid: null,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses: [weeklyEntry(clearedAt)]
  }
}

function timestamps(weekly: string): ResetTimestamps {
  // 일간·월간은 방금 적용된 것으로 둬서 applyResets가 할 일이 없게 한다
  return { lastDailyReset: NOW, lastWeeklyReset: weekly, lastMonthlyReset: NOW }
}

function clearedAtOfStore(): string | null {
  return useCharacterStore.getState().characters[0].bosses[0].clearedAt
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useCharacterStore.setState({ characters: [], loaded: false })
})

describe('동시 작성자 갱신 손실 방지', () => {
  it('불러오는 동안 사용자가 바꾼 내용은 늦게 도착한 읽기 결과로 되돌리지 않는다', async () => {
    stubApi('getResetTimestamps', () => timestamps('2026-10-01T00:00:00.000Z'))
    stubApi('getCharacters', () => [character(null)])
    stubApi('setCharacters', () => ({ applied: true }))
    await useCharacterStore.getState().load()

    let resolveRead: (value: Character[]) => void = () => {}
    stubApi('getCharacters', () => new Promise<Character[]>((resolve) => (resolveRead = resolve)))
    const reload = useCharacterStore.getState().load()
    await Promise.resolve()
    await Promise.resolve()

    useCharacterStore.getState().toggleClear('a', WEEKLY_BOSS)
    resolveRead([character(null)]) // 클릭 전 상태를 담은 늦은 응답
    await reload

    expect(clearedAtOfStore()).toBe(NOW)
  })

  it('주간 초기화 이후에 거부된 저장은 다시 불러와 초기화 결과를 따른다', async () => {
    stubApi('getResetTimestamps', () => timestamps('2026-09-24T00:00:00.000Z'))
    stubApi('getCharacters', () => [character('2026-09-30T12:00:00.000Z')])
    await useCharacterStore.getState().load()

    // Main이 주간 초기화를 적용했다: 캐릭터는 초기화됐고 lastWeeklyReset이 바뀌었다
    stubApi('getResetTimestamps', () => timestamps('2026-10-01T00:00:10.000Z'))
    stubApi('getCharacters', () => [character(null)])
    stubApi('setCharacters', (_characters, options) =>
      (options as { baseWeeklyReset?: string }).baseWeeklyReset === '2026-10-01T00:00:10.000Z'
        ? { applied: true }
        : { applied: false, reason: 'stale-weekly-reset' }
    )

    await useCharacterStore.getState().persist()

    expect(clearedAtOfStore()).toBeNull()
    const saves = apiCalls.filter((call) => call.method === 'setCharacters')
    expect(saves[0].args[1]).toEqual({ baseWeeklyReset: '2026-09-24T00:00:00.000Z' })
  })

  it('일간 초기화는 바뀐 시각만 보내고 주간 초기화 시각은 건드리지 않는다', async () => {
    useCharacterStore.setState({ characters: [character(null)], loaded: true })
    stubApi('getResetTimestamps', () => ({
      lastDailyReset: '2026-10-05T03:00:00.000Z',
      lastWeeklyReset: '2026-10-01T00:00:00.000Z',
      lastMonthlyReset: NOW
    }))

    await useCharacterStore.getState().applyResets()

    const patches = apiCalls.filter((call) => call.method === 'patchResetTimestamps')
    expect(patches).toHaveLength(1)
    expect(patches[0].args[0]).toEqual({ lastDailyReset: NOW })
    expect(apiCalls.some((call) => call.method === 'setResetTimestamps')).toBe(false)
  })
})
