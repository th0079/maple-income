import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, ResetTimestamps } from '@shared/types'
import { useCharacterStore } from './characterStore'

const NOW = '2026-09-29T03:00:00.000Z'

function challengersCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'zero',
    name: '제로캐릭',
    ocid: 'old-ocid',
    worldName: '챌린저스',
    className: '제로',
    level: 285,
    avatarUrl: null,
    guildName: null,
    bosses: [],
    ...overrides
  }
}

const leapedLookup = {
  ocid: 'new-ocid',
  character_name: '제로캐릭',
  world_name: '오로라',
  character_class: '제로',
  character_level: 285,
  character_image: 'img',
  character_guild_name: null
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

function stored(): Character {
  return useCharacterStore.getState().characters[0]
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useCharacterStore.setState({ characters: [], loaded: false })
})

describe('챌린저스 월드 리프', () => {
  it('새로고침 때 이전 ocid가 비어 있으면 이름으로 새 ocid를 찾아 같은 캐릭터에 잇는다', async () => {
    await loadWith([challengersCharacter()])
    stubApi('getCharacterBasic', () => ({ character_name: null }))
    stubApi('lookupCharacter', () => leapedLookup)

    const result = await useCharacterStore.getState().refreshCharacters()

    expect(result).toMatchObject({ updatedCount: 1, failedCount: 0 })
    expect(stored()).toMatchObject({
      id: 'zero',
      ocid: 'new-ocid',
      worldName: '오로라',
      previousOcids: ['old-ocid'],
      previousWorlds: [{ worldName: '챌린저스', until: NOW }]
    })
  })

  it('ocid가 그대로거나 모르던 ocid를 채울 때는 떠난 월드를 남기지 않는다', async () => {
    await loadWith([challengersCharacter({ worldName: '오로라' })])
    stubApi('getCharacterBasic', () => ({ ...leapedLookup, ocid: undefined, world_name: '루나' }))
    await useCharacterStore.getState().refreshCharacters()
    expect(stored()).toMatchObject({ ocid: 'old-ocid', worldName: '루나' })
    expect(stored().previousWorlds).toBeUndefined()

    await loadWith([challengersCharacter({ ocid: null })])
    stubApi('lookupCharacter', () => leapedLookup)
    await useCharacterStore.getState().refreshCharacters()
    expect(stored()).toMatchObject({ ocid: 'new-ocid', worldName: '오로라' })
    expect(stored().previousWorlds).toBeUndefined()
  })

  it('빈 응답에 덮여 이름·월드·직업을 잃은 기록도 이전 ocid의 랭킹에서 되찾아 잇는다', async () => {
    await loadWith([
      challengersCharacter({
        name: null as unknown as string,
        worldName: null,
        className: null,
        level: null
      })
    ])
    stubApi('getCharacterBasic', () => ({ character_name: null }))
    stubApi('getCharacterProgressHistory', () => [
      {
        characterId: 'deleted',
        characterName: '제로캐릭',
        ocid: 'old-ocid',
        recordedAt: '2026-08-20T05:57:18.557Z',
        level: 285
      }
    ])
    stubApi('getOverallRanking', (params) =>
      (params as { date: string }).date === '2026-08-20'
        ? {
            ranking: [
              {
                character_name: '제로캐릭',
                world_name: '챌린저스',
                class_name: '초월자',
                sub_class_name: '제로',
                character_level: 285
              }
            ]
          }
        : { ranking: [] }
    )
    stubApi('lookupCharacter', (name) => (name === '제로캐릭' ? leapedLookup : null))

    const result = await useCharacterStore.getState().refreshCharacters()

    expect(result).toMatchObject({ updatedCount: 1, failedCount: 0 })
    expect(stored()).toMatchObject({
      id: 'zero',
      name: '제로캐릭',
      ocid: 'new-ocid',
      worldName: '오로라',
      className: '제로',
      level: 285,
      previousOcids: ['old-ocid'],
      previousWorlds: [{ worldName: '챌린저스', until: NOW }]
    })
  })

  it('이름이 같아도 직업이 다르면 잇지 않는다', async () => {
    await loadWith([challengersCharacter()])
    stubApi('getCharacterBasic', () => ({ character_name: null }))
    stubApi('lookupCharacter', () => ({ ...leapedLookup, character_class: '아델' }))

    const result = await useCharacterStore.getState().refreshCharacters()

    expect(result).toMatchObject({ updatedCount: 0, failedCount: 1 })
    expect(stored().ocid).toBe('old-ocid')
    expect(stored().previousOcids).toBeUndefined()
  })

  it('리프한 새 ocid가 이미 다른 캐릭터로 등록돼 있으면 옮기지 않는다 (중복 방지)', async () => {
    await loadWith([
      challengersCharacter(),
      challengersCharacter({ id: 'readded', ocid: 'new-ocid', worldName: '오로라' })
    ])
    stubApi('getCharacterBasic', (ocid) =>
      ocid === 'new-ocid' ? leapedLookup : { character_name: null }
    )
    stubApi('lookupCharacter', () => leapedLookup)

    await useCharacterStore.getState().refreshCharacters()

    const byId = new Map(useCharacterStore.getState().characters.map((c) => [c.id, c]))
    expect(byId.get('zero')?.ocid).toBe('old-ocid')
    expect(byId.get('readded')?.ocid).toBe('new-ocid')
  })

  it('일반 월드 캐릭터도 다른 일반 월드로 리프하면 새 ocid로 잇는다 (오로라 → 엘리시움)', async () => {
    await loadWith([challengersCharacter({ worldName: '오로라', bossMode: 'auto' })])
    stubApi('getCharacterBasic', () => ({ character_name: null }))
    stubApi('lookupCharacter', () => ({ ...leapedLookup, world_name: '엘리시움' }))
    const schedulerOcids: string[] = []
    stubApi('getSchedulerCharacterState', (ocid) => {
      schedulerOcids.push(ocid as string)
      return null
    })

    const result = await useCharacterStore.getState().refreshCharacters()

    expect(result).toMatchObject({ updatedCount: 1, failedCount: 0 })
    expect(stored()).toMatchObject({
      id: 'zero',
      ocid: 'new-ocid',
      worldName: '엘리시움',
      previousOcids: ['old-ocid']
    })
    // 이어서 하는 스케줄러 동기화는 새 ocid로 조회한다
    expect(schedulerOcids).toEqual(['new-ocid'])
  })

  it('잠깐 빈 응답이 와도 이름으로 찾은 캐릭터가 같은 ocid면 그대로 둔다', async () => {
    await loadWith([challengersCharacter({ worldName: '스카니아' })])
    stubApi('getCharacterBasic', () => ({ character_name: null }))
    stubApi('lookupCharacter', () => ({
      ...leapedLookup,
      ocid: 'old-ocid',
      world_name: '스카니아'
    }))

    const result = await useCharacterStore.getState().refreshCharacters()

    expect(result).toMatchObject({ updatedCount: 0, failedCount: 1 })
    expect(stored().ocid).toBe('old-ocid')
    expect(stored().previousOcids).toBeUndefined()
  })

  it('리프한 캐릭터를 다시 추가하면 새로 만들지 않고 기존 캐릭터에 잇는다', async () => {
    await loadWith([challengersCharacter()])

    const result = useCharacterStore.getState().addCharacter({
      name: '제로캐릭',
      ocid: 'new-ocid',
      worldName: '오로라',
      className: '제로',
      level: 285,
      avatarUrl: 'img',
      guildName: null
    })

    expect(result.status).toBe('merged')
    expect(useCharacterStore.getState().characters).toHaveLength(1)
    expect(stored()).toMatchObject({
      id: 'zero',
      ocid: 'new-ocid',
      previousOcids: ['old-ocid'],
      previousWorlds: [{ worldName: '챌린저스', until: NOW }]
    })
  })

  it('리프 전 ocid를 나중에 이어 둘 수 있다 (중복은 무시)', async () => {
    await loadWith([
      challengersCharacter({ ocid: 'new-ocid', worldName: '오로라', previousOcids: ['a'] })
    ])

    useCharacterStore.getState().linkPreviousOcids('zero', ['old-ocid', 'a', 'new-ocid'])

    expect(stored().previousOcids).toEqual(['old-ocid', 'a'])
  })
})
