import { resetFakeWindow, setVirtualNow } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character } from '@shared/types'
import { useCharacterStore } from './characterStore'
import { useIncomeStore } from './incomeStore'
import { useSettingsStore } from './settingsStore'

// 두 시즌 보스 모두 시즌이 끝나기 전인 주 (끝난 시즌 보스의 처치는 수익에 넣지 않는다)
const IN_WEEK = '2026-06-06T12:00:00.000Z' // 6/6(토) 21:00 KST

const meilinCharacter: Character = {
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
      bossKey: '메이린__하드',
      partySize: 1,
      isCleared: true,
      clearedAt: IN_WEEK,
      pendingWeeklySnapshotClearedAt: null,
      clearState: 'cleared',
      weeklyDailyClearedDates: []
    }
  ]
}

const kaiCharacter: Character = {
  ...meilinCharacter,
  id: 'b',
  name: 'b',
  bosses: [
    {
      bossKey: '카이__노멀',
      partySize: 1,
      isCleared: true,
      clearedAt: IN_WEEK,
      pendingWeeklySnapshotClearedAt: null,
      clearState: 'cleared',
      weeklyDailyClearedDates: []
    }
  ]
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow('2026-06-09T03:00:00.000Z')
})

describe('시즌 보스 가격', () => {
  it('보스별 시즌 보스 가격으로 수익을 계산하고, 가격이 바뀌면 다시 계산한다', () => {
    useSettingsStore.setState({
      seasonBossPrices: {
        byBoss: {
          메이린: { normal: 0, hard: 300_000_000, extreme: 0 },
          카이: { normal: 150_000_000, hard: 0, extreme: 0 }
        }
      }
    })
    useCharacterStore.setState({ characters: [meilinCharacter, kaiCharacter], loaded: true })
    expect(useIncomeStore.getState().income?.totalOptimalIncome).toBe(450_000_000)

    useSettingsStore.setState({
      seasonBossPrices: {
        byBoss: {
          메이린: { normal: 0, hard: 500_000_000, extreme: 0 },
          카이: { normal: 200_000_000, hard: 0, extreme: 0 }
        }
      }
    })
    expect(useIncomeStore.getState().income?.totalOptimalIncome).toBe(700_000_000)
  })
})
