import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetSettings = vi.fn()

vi.mock('../store', () => ({
  default: {
    getSettings: () => mockGetSettings()
  }
}))

import { fetchAccountCharacters } from './nexonClient'

describe('fetchAccountCharacters', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSettings.mockReturnValue({ apiKey: 'valid-api-key' })
  })

  it('API 키가 설정되어 있지 않으면 오류를 던진다', async () => {
    mockGetSettings.mockReturnValue({ apiKey: '' })

    await expect(fetchAccountCharacters()).rejects.toThrow(
      'API 키가 설정되어 있지 않습니다. 설정에서 API 키를 입력해 주세요.'
    )
  })

  it('character_list 응답에서 260레벨 이상 캐릭터만 필터링하고 레벨 내림차순으로 정렬한다', async () => {
    const mockApiResponse = {
      character_list: [
        {
          ocid: 'ocid-1',
          character_name: '캐릭터1',
          world_name: '스카니아',
          character_class: '아델',
          character_level: 250
        },
        {
          ocid: 'ocid-2',
          character_name: '캐릭터2',
          world_name: '루나',
          character_class: '나이트로드',
          character_level: 285
        },
        {
          ocid: 'ocid-3',
          character_name: '캐릭터3',
          world_name: '엘리시움',
          character_class: '히어로',
          character_level: 260
        },
        {
          ocid: 'ocid-4',
          character_name: '캐릭터4',
          world_name: '크로아',
          character_class: '비숍',
          character_level: 259
        },
        {
          ocid: 'ocid-5',
          character_name: '캐릭터5',
          world_name: '오로라',
          character_class: '바이퍼',
          character_level: 270
        }
      ]
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockApiResponse,
      headers: new Headers()
    } as unknown as Response)

    const result = await fetchAccountCharacters()

    // 260레벨 이상인 캐릭터는 캐릭터2(285), 캐릭터5(270), 캐릭터3(260) 총 3개여야 함
    expect(result).toHaveLength(3)
    expect(result.map((c) => c.character_name)).toEqual(['캐릭터2', '캐릭터5', '캐릭터3'])
    expect(result.map((c) => c.character_level)).toEqual([285, 270, 260])
  })

  it('account_list 계층 구조 응답에서도 캐릭터들을 수집하여 260레벨 이상만 필터링한다', async () => {
    const mockApiResponse = {
      account_list: [
        {
          account_id: 'acc-1',
          character_list: [
            {
              ocid: 'ocid-10',
              character_name: '본캐',
              world_name: '스카니아',
              character_class: '섀도어',
              character_level: 290
            }
          ]
        },
        {
          account_id: 'acc-2',
          character_list: [
            {
              ocid: 'ocid-20',
              character_name: '부캐1',
              world_name: '스카니아',
              character_class: '듀얼블레이더',
              character_level: 240
            },
            {
              ocid: 'ocid-30',
              character_name: '부캐2',
              world_name: '스카니아',
              character_class: '팬텀',
              character_level: 265
            }
          ]
        }
      ]
    }

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockApiResponse,
      headers: new Headers()
    } as unknown as Response)

    const result = await fetchAccountCharacters()

    expect(result).toHaveLength(2)
    expect(result[0].character_name).toBe('본캐')
    expect(result[0].character_level).toBe(290)
    expect(result[1].character_name).toBe('부캐2')
    expect(result[1].character_level).toBe(265)
  })
})
