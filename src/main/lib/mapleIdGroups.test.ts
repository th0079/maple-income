import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountCharacterListResponse } from '@shared/types'

const mockGetSettings = vi.fn()

vi.mock('../store', () => ({
  default: {
    getSettings: () => mockGetSettings()
  }
}))

import {
  fetchMapleIdGroups,
  parseMapleIdGroups,
  resetMapleIdGroupCacheForTest,
  toMapleIdGroup
} from './nexonClient'

const ACCOUNT_A = 'a'.repeat(32)
const ACCOUNT_B = 'b'.repeat(32)

/** 2026-11-12 실제 `/character/list` 응답 모양 (메이플 ID마다 account_id와 캐릭터 목록) */
const response = {
  account_list: [
    {
      account_id: ACCOUNT_A,
      character_list: [
        {
          ocid: 'ocid-1',
          character_name: '본캐',
          world_name: '엘리시움',
          character_class: '아란',
          character_level: 293
        },
        {
          ocid: 'ocid-2',
          character_name: '챌섭',
          world_name: '챌린저스',
          character_class: '아델',
          character_level: 270
        }
      ]
    },
    {
      account_id: ACCOUNT_B,
      character_list: [
        {
          ocid: 'ocid-3',
          character_name: '부캐',
          world_name: '이노시스',
          character_class: '히어로',
          character_level: 82
        }
      ]
    },
    { character_list: [{ ocid: 'ocid-4' }] }
  ]
} as unknown as AccountCharacterListResponse

describe('메이플 ID 묶음', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    resetMapleIdGroupCacheForTest()
    mockGetSettings.mockReturnValue({ apiKey: 'valid-api-key' })
  })

  it('account_id 원문 대신 해시 키를 쓰고, 같은 메이플 ID 캐릭터는 같은 키다', () => {
    const items = parseMapleIdGroups(response)
    expect(items.map((item) => item.ocid)).toEqual(['ocid-1', 'ocid-2', 'ocid-3'])
    expect(items[0].mapleIdGroup).toBe(items[1].mapleIdGroup)
    expect(items[2].mapleIdGroup).not.toBe(items[0].mapleIdGroup)
    expect(items[0].mapleIdGroup).toMatch(/^m:[0-9a-f]{32}$/)
    expect(JSON.stringify(items)).not.toContain(ACCOUNT_A)
    expect(toMapleIdGroup(ACCOUNT_A)).toBe(items[0].mapleIdGroup)
  })

  it('목록 모양이 다르면 빈 목록', () => {
    expect(parseMapleIdGroups({})).toEqual([])
    expect(parseMapleIdGroups({ character_list: [] })).toEqual([])
  })

  it('한 시간 안에는 다시 부르지 않고, API 키가 바뀌면 다시 부른다', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        ({
          ok: true,
          status: 200,
          json: async () => response,
          text: async () => JSON.stringify(response)
        }) as Response
    )
    const first = await fetchMapleIdGroups()
    await fetchMapleIdGroups()
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(first).toHaveLength(3)

    mockGetSettings.mockReturnValue({ apiKey: 'other-api-key' })
    await fetchMapleIdGroups()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })
})
