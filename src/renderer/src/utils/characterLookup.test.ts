import { resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character } from '@shared/types'
import {
  findOwnMapleIdGroup,
  isLookupCharacter,
  lookupCharacterByName,
  toLookupCharacter
} from './characterLookup'

const lookup = {
  ocid: 'h:other',
  character_name: '타계정캐릭',
  world_name: '루나',
  character_class: '히어로',
  character_level: 280,
  character_image: 'https://example.com/a.png',
  character_guild_name: '길드'
}

function registered(overrides: Partial<Character> = {}): Character {
  return {
    id: 'char-1',
    name: 'dknice',
    ocid: 'h:mine',
    worldName: '엘리시움',
    className: '아란',
    level: 293,
    avatarUrl: null,
    guildName: null,
    bosses: [],
    ...overrides
  }
}

beforeEach(() => {
  resetFakeWindow()
})

describe('API 키 계정 캐릭터 확인 (등록 가능 여부)', () => {
  it('계정 목록에 있으면 메이플 ID 묶음 키를 돌려주고 캐시를 다시 받지 않는다', async () => {
    const forced: boolean[] = []
    stubApi('getMapleIdGroups', (force) => {
      forced.push(force === true)
      return [{ ocid: 'h:mine', mapleIdGroup: 'm:main' }]
    })
    expect(await findOwnMapleIdGroup('h:mine')).toBe('m:main')
    expect(forced).toEqual([false])
  })

  it('목록에 없으면 캐시를 건너뛰고 한 번 더 확인한다 — 막 만든 캐릭터는 찾고, 다른 계정이면 null', async () => {
    const forced: boolean[] = []
    stubApi('getMapleIdGroups', (force) => {
      forced.push(force === true)
      return force === true ? [{ ocid: 'h:new', mapleIdGroup: 'm:main' }] : []
    })
    expect(await findOwnMapleIdGroup('h:new')).toBe('m:main')
    expect(await findOwnMapleIdGroup('h:other')).toBeNull()
    expect(forced).toEqual([false, true, false, true])
  })

  it('조회 오류는 그대로 던진다 (확인하지 못한 캐릭터를 등록하지 않는다)', async () => {
    stubApi('getMapleIdGroups', () => {
      throw new Error('API 키가 올바르지 않습니다.')
    })
    await expect(findOwnMapleIdGroup('h:mine')).rejects.toThrow('API 키가 올바르지 않습니다.')
  })
})

describe('캐릭터 검색 (스펙·장비 화면에서 보기만)', () => {
  it('등록하지 않은 캐릭터는 저장하지 않는 검색 캐릭터로 만든다', async () => {
    stubApi('lookupCharacter', () => lookup)
    const character = await lookupCharacterByName(' 타계정캐릭 ', [registered()])
    expect(isLookupCharacter(character)).toBe(true)
    expect(character).toEqual(toLookupCharacter(lookup))
    expect(character).toMatchObject({
      name: '타계정캐릭',
      ocid: 'h:other',
      worldName: '루나',
      level: 280,
      bosses: []
    })
  })

  it('이미 등록한 캐릭터를 검색하면 등록한 캐릭터를 쓴다', async () => {
    stubApi('lookupCharacter', () => ({ ...lookup, ocid: 'h:mine', character_name: 'dknice' }))
    const character = await lookupCharacterByName('dknice', [registered()])
    expect(character.id).toBe('char-1')
    expect(isLookupCharacter(character)).toBe(false)
  })

  it('찾지 못하면 오류', async () => {
    stubApi('lookupCharacter', () => null)
    await expect(lookupCharacterByName('없는캐릭', [])).rejects.toThrow(
      '캐릭터를 찾을 수 없습니다.'
    )
  })
})
