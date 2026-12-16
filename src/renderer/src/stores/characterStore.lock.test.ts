import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, CharacterBossEntry, ResetTimestamps } from '@shared/types'
import { collectWeekClears } from '@shared/crystalIncome'
import { BOSS_MAP } from '@shared/bossRegistry'
import { getEntryClearState } from '../utils/resetTracker'
import { useCharacterStore } from './characterStore'

const BLACK_MAGE_HARD = '검은 마법사__하드'

function monthlyEntry(overrides: Partial<CharacterBossEntry> = {}): CharacterBossEntry {
  return {
    bossKey: BLACK_MAGE_HARD,
    partySize: 1,
    isCleared: false,
    clearedAt: null,
    pendingWeeklySnapshotClearedAt: null,
    clearState: 'pending',
    weeklyDailyClearedDates: [],
    ...overrides
  }
}

function character(bosses: CharacterBossEntry[]): Character {
  return {
    id: 'a',
    name: 'a',
    ocid: null,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses
  }
}

function resetTimestampsAt(iso: string): ResetTimestamps {
  return { lastDailyReset: iso, lastWeeklyReset: iso, lastMonthlyReset: iso }
}

function entryOf(): CharacterBossEntry {
  return useCharacterStore.getState().characters[0].bosses[0]
}

beforeEach(() => {
  resetFakeWindow()
})

describe('월간 보스 수동 잠금', () => {
  it('잠그면 이번 달로 manualLockMonth를 기록하고 처치 시각은 비우며, 다시 누르면 풀린다', () => {
    setVirtualNow('2026-10-06T03:00:00.000Z') // 10/6 12:00 KST
    useCharacterStore.setState({ characters: [character([monthlyEntry()])], loaded: true })

    useCharacterStore.getState().toggleBossLock('a', BLACK_MAGE_HARD)
    expect(entryOf()).toMatchObject({
      manualLockMonth: '2026-10',
      clearedAt: null,
      isCleared: true,
      clearState: 'locked'
    })

    useCharacterStore.getState().toggleBossLock('a', BLACK_MAGE_HARD)
    expect(entryOf()).toMatchObject({ manualLockMonth: null, clearState: 'pending' })
  })

  it('처치한 보스를 잠그면 처치 시각을 비우고, 풀면 미처치가 된다', () => {
    setVirtualNow('2026-10-06T03:00:00.000Z')
    const cleared = monthlyEntry({
      isCleared: true,
      clearedAt: '2026-10-05T03:00:00.000Z',
      clearState: 'cleared'
    })
    useCharacterStore.setState({ characters: [character([cleared])], loaded: true })

    useCharacterStore.getState().toggleBossLock('a', BLACK_MAGE_HARD)
    expect(entryOf()).toMatchObject({ clearedAt: null, clearState: 'locked' })

    useCharacterStore.getState().toggleBossLock('a', BLACK_MAGE_HARD)
    expect(entryOf()).toMatchObject({ isCleared: false, clearedAt: null, clearState: 'pending' })
  })

  it('처치한 뒤 주간 초기화가 지나면 자동으로 잠긴 상태가 된다', () => {
    const entry = monthlyEntry({ isCleared: true, clearedAt: '2026-10-06T03:00:00.000Z' })
    // 목요일 0시(KST) 초기화 직전·직후
    expect(getEntryClearState(entry, 'monthly', new Date('2026-10-07T14:59:00.000Z'))).toBe(
      'cleared'
    )
    expect(getEntryClearState(entry, 'monthly', new Date('2026-10-07T15:01:00.000Z'))).toBe(
      'locked'
    )
  })

  it('불러올 때 예전 형식(#locked 접미사) 수동 잠금을 manualLockMonth로 바꾼다', async () => {
    setVirtualNow('2026-10-06T03:00:00.000Z')
    stubApi('getCharacters', () => [
      character([
        monthlyEntry({
          isCleared: true,
          clearedAt: '2026-09-30T15:00:00.000Z#locked',
          clearState: 'locked'
        })
      ])
    ])
    stubApi('getResetTimestamps', () => resetTimestampsAt('2026-10-06T02:00:00.000Z'))

    await useCharacterStore.getState().load()

    expect(entryOf()).toMatchObject({
      manualLockMonth: '2026-10',
      clearedAt: null,
      clearState: 'locked'
    })
  })

  it('달이 바뀌면 지난 달 수동 잠금이 풀린다', async () => {
    setVirtualNow('2026-11-02T03:00:00.000Z') // 11/2 12:00 KST
    useCharacterStore.setState({
      characters: [
        character([
          monthlyEntry({ manualLockMonth: '2026-10', isCleared: true, clearState: 'locked' })
        ])
      ],
      loaded: true
    })
    stubApi('getResetTimestamps', () => resetTimestampsAt('2026-10-30T03:00:00.000Z'))

    await useCharacterStore.getState().applyResets()

    expect(entryOf()).toMatchObject({ manualLockMonth: null, clearState: 'pending' })
    expect(apiCalls.some((call) => call.method === 'setCharacters')).toBe(true)
  })
})

describe('월 경계가 주 중간에 있을 때 월간 보스', () => {
  it('지난 달 마지막 처치(10/31)와 새 달 처치(11/2)가 같은 주 결산에 모두 남는다', async () => {
    // 10/31(토) 21:00 KST 처치 → 11/1(일) 월간 초기화 → 11/2(월) 다시 처치 → 11/3(화) 일간 초기화
    const oct31 = '2026-10-31T12:00:00.000Z'
    const nov2 = '2026-11-02T03:00:00.000Z'
    useCharacterStore.setState({
      characters: [
        character([monthlyEntry({ isCleared: true, clearedAt: oct31, clearState: 'cleared' })])
      ],
      loaded: true
    })

    setVirtualNow('2026-10-31T15:10:00.000Z') // 11/1 00:10 KST
    stubApi('getResetTimestamps', () => resetTimestampsAt('2026-10-31T12:30:00.000Z'))
    await useCharacterStore.getState().applyResets()
    expect(entryOf()).toMatchObject({ clearedAt: null, pendingWeeklySnapshotClearedAt: oct31 })

    setVirtualNow(nov2)
    useCharacterStore.getState().toggleClear('a', BLACK_MAGE_HARD)
    expect(entryOf()).toMatchObject({ clearedAt: nov2, pendingWeeklySnapshotClearedAt: oct31 })

    setVirtualNow('2026-11-02T15:10:00.000Z') // 11/3 00:10 KST
    stubApi('getResetTimestamps', () => resetTimestampsAt('2026-11-02T03:30:00.000Z'))
    await useCharacterStore.getState().applyResets()

    const weekClears = collectWeekClears(
      useCharacterStore.getState().characters,
      BOSS_MAP,
      '2026-10-29'
    )
    expect(weekClears.map((clear) => clear.clearedAt)).toEqual([oct31, nov2])
  })

  const oct31 = '2026-10-31T14:55:00.000Z' // 10/31 23:55 KST
  const nov1 = '2026-10-31T15:05:00.000Z' // 11/1 00:05 KST
  const clearedAtsOfWeek = (): string[] =>
    collectWeekClears(useCharacterStore.getState().characters, BOSS_MAP, '2026-10-29').map(
      (clear) => clear.clearedAt
    )

  it('월간 초기화가 두 번 적용돼도(초기화 시각 저장 전 다시 불러오기) 지난 달 처치가 남는다', async () => {
    useCharacterStore.setState({
      characters: [
        character([monthlyEntry({ isCleared: true, clearedAt: oct31, clearState: 'cleared' })])
      ],
      loaded: true
    })
    setVirtualNow(nov1)
    stubApi('getResetTimestamps', () => resetTimestampsAt(oct31))
    await useCharacterStore.getState().applyResets()
    await useCharacterStore.getState().applyResets()
    useCharacterStore.getState().toggleClear('a', BLACK_MAGE_HARD)

    expect(clearedAtsOfWeek()).toEqual([oct31, nov1])
  })

  it('새 달에 다시 잡지 않아도 다음 날 일간 초기화 뒤에 지난 달 처치가 이번 주 결산에 남는다', async () => {
    useCharacterStore.setState({
      characters: [
        character([monthlyEntry({ isCleared: true, clearedAt: oct31, clearState: 'cleared' })])
      ],
      loaded: true
    })
    setVirtualNow(nov1)
    stubApi('getResetTimestamps', () => resetTimestampsAt(oct31))
    await useCharacterStore.getState().applyResets()

    setVirtualNow('2026-11-01T15:10:00.000Z') // 11/2 00:10 KST (일간 초기화만)
    stubApi('getResetTimestamps', () => resetTimestampsAt(nov1))
    await useCharacterStore.getState().applyResets()

    expect(clearedAtsOfWeek()).toEqual([oct31])
    expect(entryOf().clearState).toBe('pending')
  })

  it('월간 초기화가 적용되기 전에 새 달 처치를 눌러도 지난 달 처치를 덮어쓰지 않는다', () => {
    useCharacterStore.setState({
      characters: [
        character([monthlyEntry({ isCleared: true, clearedAt: oct31, clearState: 'cleared' })])
      ],
      loaded: true
    })
    setVirtualNow(nov1)
    useCharacterStore.getState().toggleClear('a', BLACK_MAGE_HARD)

    expect(entryOf()).toMatchObject({ clearedAt: nov1, clearState: 'cleared' })
    expect(clearedAtsOfWeek()).toEqual([oct31, nov1])
  })
})
