import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, CharacterProgressSnapshot } from '@shared/types'
import {
  buildRankingProbeDates,
  fetchCharacterHistoryRecord,
  findRankingIdentity,
  resolvePreviousOcids
} from './characterHistoryService'

const character: Character = {
  id: 'zero',
  name: '제로캐릭',
  ocid: 'new-ocid',
  worldName: '오로라',
  className: '제로',
  level: 285,
  avatarUrl: null,
  guildName: null,
  bosses: []
}

const EMPTY_BASIC = { date: '2026-09-05T00:00+09:00', character_name: null, character_level: null }

function rankingOf(worldName: string, level = 285): { ranking: unknown[] } {
  return {
    ranking: [
      {
        date: '2026-09-05',
        world_name: worldName,
        class_name: '초월자',
        character_level: level,
        character_exp: 4_468_826_054_262
      }
    ]
  }
}

function snapshot(fields: Partial<CharacterProgressSnapshot>): CharacterProgressSnapshot {
  return {
    id: 's',
    characterId: 'deleted',
    characterName: '제로캐릭',
    ocid: 'old-ocid',
    recordedAt: '2026-08-20T05:57:18.557Z',
    level: 285,
    expRate: 1.5,
    characterExp: 1,
    combatPower: 1,
    unionLevel: null,
    ...fields
  }
}

beforeEach(() => {
  resetFakeWindow()
})

describe('하루치 히스토리 조회', () => {
  it('현재 ocid에 데이터가 있으면 그대로 쓴다', async () => {
    stubApi('getCharacterBasicByDate', () => ({
      character_level: 285,
      character_exp_rate: '5.118',
      character_exp: 100
    }))
    stubApi('getCharacterStatByDate', () => ({
      final_stat: [{ stat_name: '전투력', stat_value: '163980000' }]
    }))
    stubApi('getUnionByDate', () => ({ union_level: 9717, union_artifact_level: 51 }))

    const record = await fetchCharacterHistoryRecord(character, '2026-09-11', ['old-ocid'])

    expect(record).toMatchObject({
      source: 'api',
      ocid: 'new-ocid',
      level: 285,
      expRate: 5.118,
      combatPower: 163_980_000,
      unionLevel: 9717,
      artifactLevel: 51
    })
    expect(apiCalls.some((call) => call.method === 'getOverallRanking')).toBe(false)
  })

  it('현재 ocid가 빈 응답이면(리프 전) 이전 ocid의 랭킹으로 레벨·누적 경험치를 채운다', async () => {
    stubApi('getCharacterBasicByDate', () => EMPTY_BASIC)
    stubApi('getOverallRanking', () => rankingOf('챌린저스'))

    const record = await fetchCharacterHistoryRecord(character, '2026-09-05', ['old-ocid'])

    expect(record).toMatchObject({
      source: 'ranking',
      ocid: 'old-ocid',
      level: 285,
      characterExp: 4_468_826_054_262,
      expRate: null,
      combatPower: null,
      unionLevel: null,
      artifactLevel: null
    })
    expect(apiCalls.find((call) => call.method === 'getOverallRanking')?.args[0]).toEqual({
      date: '2026-09-05',
      ocid: 'old-ocid'
    })
  })

  it('레벨 없는 빈 응답을 0레벨 기록으로 만들지 않는다', async () => {
    stubApi('getCharacterBasicByDate', () => EMPTY_BASIC)
    expect(await fetchCharacterHistoryRecord(character, '2026-09-05', [])).toBeNull()
  })

  it('조회가 실패한 날은 리프 전으로 착각해 이전 ocid로 채우지 않는다', async () => {
    stubApi('getCharacterBasicByDate', () => Promise.reject(new Error('429')))
    stubApi('getOverallRanking', () => rankingOf('챌린저스'))

    expect(await fetchCharacterHistoryRecord(character, '2026-09-20', ['old-ocid'])).toBeNull()
  })
})

describe('리프 전 ocid 찾기', () => {
  it('같은 이름으로 저장된 다른 ocid가 랭킹상 챌린저스 월드 캐릭터면 잇는다', async () => {
    stubApi('getOverallRanking', () => rankingOf('챌린저스'))

    const result = await resolvePreviousOcids(character, [snapshot({})])

    expect(result).toEqual({ previousOcids: ['old-ocid'], newlyLinked: ['old-ocid'] })
    expect(apiCalls.find((call) => call.method === 'getOverallRanking')?.args[0]).toEqual({
      date: '2026-08-20',
      ocid: 'old-ocid'
    })
  })

  it('챌린저스 월드 캐릭터가 아니었으면 잇지 않는다', async () => {
    stubApi('getOverallRanking', () => rankingOf('스카니아'))

    const result = await resolvePreviousOcids(character, [snapshot({ ocid: 'other-world' })])

    expect(result).toEqual({ previousOcids: [], newlyLinked: [] })
  })

  it('랭킹 조회가 실패하면 거절로 기억하지 않고 다음에 다시 확인한다', async () => {
    stubApi('getOverallRanking', () => Promise.reject(new Error('429')))
    expect(
      (await resolvePreviousOcids(character, [snapshot({ ocid: 'retry' })])).newlyLinked
    ).toEqual([])

    stubApi('getOverallRanking', () => rankingOf('챌린저스'))
    expect(
      (await resolvePreviousOcids(character, [snapshot({ ocid: 'retry' })])).newlyLinked
    ).toEqual(['retry'])
  })

  it('지금보다 레벨이 높은 스냅샷이나 다른 이름은 후보로 보지 않는다', async () => {
    const result = await resolvePreviousOcids(character, [
      snapshot({ ocid: 'higher', level: 290 }),
      snapshot({ ocid: 'renamed', characterName: '다른캐릭' })
    ])

    expect(result.newlyLinked).toEqual([])
    expect(apiCalls.some((call) => call.method === 'getOverallRanking')).toBe(false)
  })

  it('아직 챌린저스 월드에 있는 캐릭터는 찾지 않고 이어 둔 ocid만 돌려준다', async () => {
    const result = await resolvePreviousOcids(
      { ...character, worldName: '챌린저스', previousOcids: ['kept'] },
      [snapshot({})]
    )

    expect(result).toEqual({ previousOcids: ['kept'], newlyLinked: [] })
  })
})

describe('랭킹에서 캐릭터 정보 되찾기', () => {
  it('저장된 스냅샷 날짜를 먼저, 이어서 최근 7일과 주 단위 날짜를 본다', () => {
    const dates = buildRankingProbeDates('2026-09-29', ['2026-08-20', '2026-08-21', '2026-08-21'])
    expect(dates.slice(0, 4)).toEqual(['2026-08-21', '2026-08-20', '2026-09-28', '2026-09-27'])
    expect(dates).toContain('2026-09-15')
    expect(dates[dates.length - 1]).toBe('2026-03-31')
    expect(new Set(dates).size).toBe(dates.length)
  })

  it('처음 찾은 랭킹 기록을 돌려주고, 못 찾은 ocid는 세션 동안 다시 훑지 않는다', async () => {
    stubApi('getOverallRanking', (params) =>
      (params as { date: string; ocid: string }).ocid === 'found' &&
      (params as { date: string }).date === '2026-09-28'
        ? {
            ranking: [{ character_name: '제로캐릭', world_name: '챌린저스', character_level: 285 }]
          }
        : { ranking: [] }
    )
    expect((await findRankingIdentity('found', [], '2026-09-29'))?.character_name).toBe('제로캐릭')

    expect(await findRankingIdentity('missing', [], '2026-09-29')).toBeNull()
    const callsAfterMiss = apiCalls.length
    expect(await findRankingIdentity('missing', [], '2026-09-29')).toBeNull()
    expect(apiCalls.length).toBe(callsAfterMiss)
  })
})
