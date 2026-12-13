import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  Character,
  ResetTimestamps,
  SchedulerBossContent,
  SchedulerCharacterStateResponse
} from '@shared/types'
import { useCharacterStore } from './characterStore'

const NOW = '2026-09-29T03:00:00.000Z'

function testCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'char-1',
    name: '히어로',
    ocid: 'ocid-1',
    worldName: '스카니아',
    className: '히어로',
    level: 270,
    avatarUrl: null,
    guildName: null,
    bossMode: 'auto',
    bosses: [],
    ...overrides
  }
}

const mockBasicResponse = {
  character_name: '히어로',
  world_name: '스카니아',
  character_class: '히어로',
  character_level: 275,
  character_image: 'https://example.com/avatar.png',
  character_guild_name: '테스트길드'
}

const mockSchedulerResponse: SchedulerCharacterStateResponse = {
  date: '2026-09-29T02:00:00.000Z',
  character_name: '히어로',
  world_name: '스카니아',
  character_level: 275,
  character_class: '히어로',
  weekly_boss_clear_count: 1,
  weekly_boss_clear_limit_count: 12,
  boss_contents: [
    {
      content_name: '자쿰',
      difficulty: '노말',
      cycle: '주간',
      list_order_no: 1,
      registration_flag: 'true',
      complete_flag: 'true'
    }
  ]
}

async function loadWith(characters: Character[]): Promise<void> {
  const timestamps: ResetTimestamps = {
    lastDailyReset: NOW,
    lastWeeklyReset: NOW,
    lastMonthlyReset: NOW
  }
  stubApi('getResetTimestamps', () => timestamps)
  stubApi('getCharacters', () => characters)
  stubApi('setCharacters', () => ({ applied: true }))
  await useCharacterStore.getState().load()
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useCharacterStore.setState({
    characters: [],
    loaded: false,
    isRefreshingCharacters: false,
    isSyncingSchedulers: false
  })
})

describe('캐릭터 새로고침 및 스케줄러 동기화 상태 관리', () => {
  it('refreshCharacters 호출 시 isRefreshingCharacters 상태가 관리되고 스케줄러 동기화도 함께 실행된다', async () => {
    await loadWith([testCharacter()])

    let refreshingDuringBasic = false
    stubApi('getCharacterBasic', async () => {
      refreshingDuringBasic = useCharacterStore.getState().isRefreshingCharacters
      return mockBasicResponse
    })

    let syncingDuringScheduler = false
    stubApi('getSchedulerCharacterState', async () => {
      syncingDuringScheduler = useCharacterStore.getState().isSyncingSchedulers
      return mockSchedulerResponse
    })

    const refreshPromise = useCharacterStore.getState().refreshCharacters()
    expect(useCharacterStore.getState().isRefreshingCharacters).toBe(true)

    const result = await refreshPromise
    expect(result).toEqual({
      updatedCount: 1,
      failedCount: 0,
      scheduler: { syncedCount: 1, failedCount: 0, totalCount: 1 }
    })
    expect(refreshingDuringBasic).toBe(true)
    expect(syncingDuringScheduler).toBe(true)

    expect(useCharacterStore.getState().isRefreshingCharacters).toBe(false)
    expect(useCharacterStore.getState().isSyncingSchedulers).toBe(false)

    // 레벨과 아바타가 업데이트되었는지 확인
    const updatedChar = useCharacterStore.getState().characters[0]
    expect(updatedChar.level).toBe(275)
    expect(updatedChar.avatarUrl).toBe('https://example.com/avatar.png')
    expect(updatedChar.guildName).toBe('테스트길드')
  })

  it('syncAllAutoSchedulers 단독 호출 시 isSyncingSchedulers 상태가 올바르게 관리된다', async () => {
    await loadWith([testCharacter()])

    let syncingState = false
    stubApi('getSchedulerCharacterState', async () => {
      syncingState = useCharacterStore.getState().isSyncingSchedulers
      return mockSchedulerResponse
    })

    const syncPromise = useCharacterStore.getState().syncAllAutoSchedulers()
    expect(useCharacterStore.getState().isSyncingSchedulers).toBe(true)

    const result = await syncPromise
    expect(result).toEqual({ syncedCount: 1, failedCount: 0, totalCount: 1 })
    expect(syncingState).toBe(true)

    expect(useCharacterStore.getState().isSyncingSchedulers).toBe(false)
    expect(useCharacterStore.getState().isRefreshingCharacters).toBe(false)
  })

  it('refreshCharacterBasics는 고른 캐릭터의 기본 정보(길드)만 갱신하고 스케줄러는 부르지 않는다', async () => {
    await loadWith([
      testCharacter({ guildName: '이전길드' }),
      testCharacter({ id: 'char-2', name: '팔라딘', ocid: 'ocid-2', guildName: '이전길드' })
    ])

    const requested: string[] = []
    stubApi('getCharacterBasic', async (ocid) => {
      requested.push(String(ocid))
      return mockBasicResponse
    })
    let schedulerCalled = false
    stubApi('getSchedulerCharacterState', async () => {
      schedulerCalled = true
      return mockSchedulerResponse
    })

    const result = await useCharacterStore.getState().refreshCharacterBasics(['char-1'])
    expect(result).toEqual({ updatedCount: 1, failedCount: 0 })
    expect(requested).toEqual(['ocid-1'])
    expect(schedulerCalled).toBe(false)

    const [first, second] = useCharacterStore.getState().characters
    expect(first.guildName).toBe('테스트길드')
    expect(second.guildName).toBe('이전길드')
  })

  it('refreshCharacterBasics는 고른 캐릭터에 메이플 ID 묶음을 붙이고, 목록에 없으면 비우며, 못 받으면 그대로 둔다', async () => {
    await loadWith([
      testCharacter({ mapleIdGroup: 'm:old' }),
      testCharacter({ id: 'char-2', name: '팔라딘', ocid: 'ocid-2', mapleIdGroup: 'm:old' }),
      testCharacter({ id: 'char-3', name: '다크나이트', ocid: 'ocid-3', mapleIdGroup: 'm:old' })
    ])
    stubApi('getCharacterBasic', async () => mockBasicResponse)
    stubApi('getMapleIdGroups', async () => [{ ocid: 'ocid-1', mapleIdGroup: 'm:main' }])
    const saved: Character[][] = []
    stubApi('setCharacters', (characters) => {
      saved.push(characters as Character[])
      return { applied: true }
    })

    await useCharacterStore.getState().refreshCharacterBasics(['char-1', 'char-2'])
    expect(
      useCharacterStore.getState().characters.map((character) => character.mapleIdGroup)
    ).toEqual(['m:main', null, 'm:old'])
    expect(saved.at(-1)?.map((character) => character.mapleIdGroup)).toEqual([
      'm:main',
      null,
      'm:old'
    ])

    stubApi('getMapleIdGroups', async () => {
      throw new Error('API 키 오류')
    })
    await useCharacterStore.getState().refreshCharacterBasics(['char-1', 'char-2'])
    expect(
      useCharacterStore.getState().characters.map((character) => character.mapleIdGroup)
    ).toEqual(['m:main', null, 'm:old'])
  })

  it('이미 실행 중일 때 중복 호출 시 조기 반환된다', async () => {
    await loadWith([testCharacter()])

    useCharacterStore.setState({ isRefreshingCharacters: true })
    const refreshRes = await useCharacterStore.getState().refreshCharacters()
    expect(refreshRes).toEqual({
      updatedCount: 0,
      failedCount: 0,
      scheduler: { syncedCount: 0, failedCount: 0, totalCount: 0 }
    })

    useCharacterStore.setState({ isRefreshingCharacters: false, isSyncingSchedulers: true })
    const syncRes = await useCharacterStore.getState().syncAllAutoSchedulers()
    expect(syncRes).toEqual({ syncedCount: 0, failedCount: 0, totalCount: 0 })
  })

  it('syncPendingSchedulers는 보스가 남은 자동 캐릭터만 부르고, 보스가 바뀌었을 때만 저장한다', async () => {
    const content = (name: string, complete: boolean): SchedulerBossContent => ({
      content_name: name,
      difficulty: 'hard',
      cycle: 'bossWeekly',
      list_order_no: 1,
      registration_flag: 'true',
      complete_flag: complete ? 'true' : 'false'
    })
    await loadWith([
      testCharacter(),
      testCharacter({ id: 'char-2', name: '팔라딘', ocid: 'ocid-2' }),
      testCharacter({ id: 'char-3', name: '다크나이트', ocid: 'ocid-3', bossMode: 'manual' })
    ])
    const cleared = new Set(['ocid-2'])
    const requested: string[] = []
    stubApi('getSchedulerCharacterState', async (ocid) => {
      requested.push(String(ocid))
      return {
        ...mockSchedulerResponse,
        boss_contents: [content('스우', cleared.has(String(ocid)))]
      }
    })
    await useCharacterStore.getState().syncAllAutoSchedulers()
    expect(requested.sort()).toEqual(['ocid-1', 'ocid-2'])

    let saveCount = 0
    stubApi('setCharacters', () => {
      saveCount += 1
      return { applied: true }
    })
    requested.length = 0
    setVirtualNow('2026-09-29T03:05:00.000Z')
    const unchanged = await useCharacterStore.getState().syncPendingSchedulers()
    expect(unchanged).toEqual({ syncedCount: 1, failedCount: 0, totalCount: 1 })
    expect(requested).toEqual(['ocid-1'])
    expect(saveCount).toBe(0)
    expect(useCharacterStore.getState().characters[0].lastSchedulerSyncedAt).toBe(
      '2026-09-29T03:05:00.000Z'
    )

    cleared.add('ocid-1')
    setVirtualNow('2026-09-29T03:10:00.000Z')
    await useCharacterStore.getState().syncPendingSchedulers()
    expect(saveCount).toBe(1)
    expect(useCharacterStore.getState().characters[0].bosses[0]).toMatchObject({
      isCleared: true,
      clearedAt: '2026-09-29T03:10:00.000Z'
    })

    // 남은 보스가 없으면 부르지 않는다
    requested.length = 0
    await useCharacterStore.getState().syncPendingSchedulers()
    expect(requested).toEqual([])
  })

  it('응답이 자정을 넘겨 오면 보낸 날의 처치로 남긴다', async () => {
    setVirtualNow('2026-09-29T14:59:50.000Z') // 화요일 23:59:50 KST
    await loadWith([testCharacter()])
    stubApi('getSchedulerCharacterState', async () => {
      setVirtualNow('2026-09-29T15:00:05.000Z')
      return {
        ...mockSchedulerResponse,
        boss_contents: [
          {
            content_name: '스우',
            difficulty: 'hard',
            cycle: 'bossWeekly',
            list_order_no: 1,
            registration_flag: 'true',
            complete_flag: 'true'
          }
        ]
      }
    })
    await useCharacterStore.getState().syncAllAutoSchedulers()
    expect(useCharacterStore.getState().characters[0].bosses[0]).toMatchObject({
      isCleared: true,
      clearedAt: '2026-09-29T14:59:50.000Z'
    })
  })

  it('응답이 주간 초기화를 넘겨 오면 새 주 처치로 남기지 않고 버린다', async () => {
    setVirtualNow('2026-09-30T14:59:50.000Z') // 수요일 23:59:50 KST
    await loadWith([testCharacter()])
    stubApi('getSchedulerCharacterState', async () => {
      setVirtualNow('2026-09-30T15:00:05.000Z')
      return mockSchedulerResponse
    })
    const result = await useCharacterStore.getState().syncAllAutoSchedulers()
    expect(result).toEqual({ syncedCount: 0, failedCount: 1, totalCount: 1 })
    expect(useCharacterStore.getState().characters[0].bosses).toEqual([])
  })
})
