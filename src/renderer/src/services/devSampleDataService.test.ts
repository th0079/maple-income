import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, CharacterBossEntry, ResetTimestamps } from '@shared/types'
import { useCharacterStore } from '../stores/characterStore'
import {
  reproduceCrystalLimitScenario,
  reproduceMonthBoundaryMonthlyBoss,
  restoreDataBeforeScenario
} from './devSampleDataService'
import { getVirtualNowIso } from '../utils/resetTracker'

const BLACK_MAGE_HARD = '검은 마법사__하드'
const REAL_NOW = '2026-09-30T03:00:00.000Z' // 9/30 12:00 KST (다음 날 10/1이 목요일)

function character(id: string, bosses: CharacterBossEntry[], bossMode?: 'auto'): Character {
  return {
    id,
    name: id,
    ocid: null,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bossMode,
    bosses
  }
}

/** 캐릭터·초기화 시각을 메모리에 두는 가짜 Main */
function fakeMain(initial: Character[]): { characters: () => Character[] } {
  let saved = structuredClone(initial)
  let timestamps: ResetTimestamps = {
    lastDailyReset: REAL_NOW,
    lastWeeklyReset: REAL_NOW,
    lastMonthlyReset: REAL_NOW
  }
  stubApi('getCharacters', () => structuredClone(saved))
  stubApi('setCharacters', (next) => {
    saved = structuredClone(next as Character[])
    return { applied: true }
  })
  stubApi('getResetTimestamps', () => ({ ...timestamps }))
  stubApi('patchResetTimestamps', (patch) => {
    timestamps = { ...timestamps, ...(patch as Partial<ResetTimestamps>) }
  })
  return { characters: () => saved }
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(REAL_NOW)
})

describe('월 경계 월간 보스 재현', () => {
  it('말일 23:55 처치 → 월간 초기화 → 1일 00:05 처치를 밟아 같은 주에 2회가 남는다', async () => {
    const main = fakeMain([
      character('auto-char', [], 'auto'),
      character('main-char', [
        {
          bossKey: BLACK_MAGE_HARD,
          partySize: 2,
          isCleared: true,
          clearedAt: '2026-09-05T03:00:00.000Z',
          clearState: 'locked',
          weeklyDailyClearedDates: []
        }
      ])
    ])
    await useCharacterStore.getState().load()

    const result = await reproduceMonthBoundaryMonthlyBoss()

    // 10/1은 목요일이라 건너뛰고 10/31 → 11/1 경계를 쓴다
    expect(result).toMatchObject({
      characterName: 'main-char',
      beforeResetIso: '2026-10-31T14:55:00.000Z',
      afterResetIso: '2026-10-31T15:05:00.000Z',
      weekClearCount: 2
    })
    const entry = main.characters().find((c) => c.id === 'main-char')!.bosses[0]
    expect(entry).toMatchObject({
      bossKey: BLACK_MAGE_HARD,
      partySize: 2,
      clearState: 'cleared',
      clearedAt: '2026-10-31T15:05:00.000Z',
      pendingWeeklySnapshotClearedAt: '2026-10-31T14:55:00.000Z'
    })
  })

  it('월간 보스가 없으면 수동 모드 캐릭터에 검은 마법사 하드를 넣어 재현한다', async () => {
    const main = fakeMain([character('solo', [])])
    await useCharacterStore.getState().load()

    const result = await reproduceMonthBoundaryMonthlyBoss()

    expect(result.weekClearCount).toBe(2)
    expect(main.characters()[0].bosses.map((entry) => entry.bossKey)).toEqual([BLACK_MAGE_HARD])
  })

  it('캐릭터가 없으면 안내한다', async () => {
    fakeMain([])
    await useCharacterStore.getState().load()
    await expect(reproduceMonthBoundaryMonthlyBoss()).rejects.toThrow(
      '캐릭터를 먼저 등록해 주세요.'
    )
  })
})

describe('결정 한도 초과 시나리오 재현과 되돌리기', () => {
  it('지금 시각으로 가상 시간을 켠 뒤(실제 데이터 백업) 테스트 캐릭터 8명으로 바꾼다', async () => {
    const main = fakeMain([character('real-char', [])])
    const result = await reproduceCrystalLimitScenario()

    expect(result).toMatchObject({ characterCount: 8, worldName: '스카니아', nowIso: REAL_NOW })
    const setNowIndex = apiCalls.findIndex(
      (call) => call.method === 'setVirtualNow' && call.args[0] === REAL_NOW
    )
    const saveIndex = apiCalls.findIndex((call) => call.method === 'setCharacters')
    expect(setNowIndex).toBeGreaterThanOrEqual(0)
    expect(setNowIndex).toBeLessThan(saveIndex)
    expect(main.characters().map((c) => c.name)).toEqual(
      Array.from({ length: 8 }, (_, i) => `한도테스트${i + 1}`)
    )
    expect(useCharacterStore.getState().characters).toHaveLength(8)
  })

  it('가상 시간이 켜져 있으면 끄면서(Main이 백업으로 복원) true를 돌려준다', async () => {
    expect(await restoreDataBeforeScenario()).toBe(true)
    expect(apiCalls).toContainEqual({ method: 'setVirtualNow', args: [null] })
    expect(getVirtualNowIso()).toBeNull()
  })

  it('가상 시간이 꺼져 있으면 되돌릴 백업이 없으므로 아무것도 하지 않고 false', async () => {
    setVirtualNow(null)
    expect(await restoreDataBeforeScenario()).toBe(false)
    expect(apiCalls.some((call) => call.method === 'setVirtualNow')).toBe(false)
  })
})
