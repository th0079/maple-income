import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Character } from '@shared/types'
import { useCharacterStore } from './characterStore'

const basic = (className: string): Record<string, unknown> => ({
  character_name: '캐릭',
  world_name: '루나',
  character_class: className,
  character_level: 280,
  character_image: 'https://example.com/beta.png',
  character_guild_name: null
})

const alpha = {
  url: 'https://example.com/alpha.png',
  date: '2026-12-22',
  refreshedAt: '2026-12-24'
}

async function loadWith(className: string): Promise<void> {
  const character: Character = {
    id: 'char-1',
    name: '캐릭',
    ocid: 'h:1',
    worldName: '루나',
    className,
    level: 280,
    avatarUrl: 'https://example.com/old.png',
    guildName: null,
    bosses: []
  }
  const now = new Date().toISOString()
  stubApi('getResetTimestamps', () => ({
    lastDailyReset: now,
    lastWeeklyReset: now,
    lastMonthlyReset: now
  }))
  stubApi('getCharacters', () => [character])
  stubApi('getCharacterBasic', () => basic(className))
  useCharacterStore.setState({ characters: [], loaded: false })
  await useCharacterStore.getState().load()
}

const current = (): Character => useCharacterStore.getState().characters[0]

beforeEach(() => {
  resetFakeWindow()
})

describe('제로 캐릭터 새로고침', () => {
  it('새 이미지는 조작 중인 쪽에, 찾은 이미지는 다른 쪽에 넣어 저장한다', async () => {
    stubApi('getZeroLook', () => ({
      form: 'beta',
      today: '2026-12-24',
      other: alpha,
      checkedThrough: '2026-12-23'
    }))
    await loadWith('제로')
    await useCharacterStore.getState().refreshCharacterBasics(['char-1'])
    await vi.waitFor(() => expect(current().zeroLook).toBeTruthy())
    expect(current().zeroLook).toMatchObject({
      alpha,
      beta: { url: 'https://example.com/beta.png' },
      checkedThrough: '2026-12-23'
    })
    await vi.waitFor(() => {
      const saved = apiCalls.filter((call) => call.method === 'setCharacters').at(-1)
      expect((saved?.args[0] as Character[])[0].zeroLook).toBeTruthy()
    })
  })

  it('이미지를 못 받아도 새로고침은 성공하고 가지고 있던 이미지를 지우지 않는다', async () => {
    stubApi('getZeroLook', () => Promise.reject(new Error('429')))
    await loadWith('제로')
    const zeroLook = { alpha, beta: alpha, checkedThrough: '2026-12-20' }
    useCharacterStore.setState({ characters: [{ ...current(), zeroLook }] })
    const result = await useCharacterStore.getState().refreshCharacterBasics(['char-1'])
    await vi.waitFor(() =>
      expect(apiCalls.some((call) => call.method === 'getZeroLook')).toBe(true)
    )
    expect(result.failedCount).toBe(0)
    expect(current().zeroLook).toEqual(zeroLook)
  })

  it('받는 동안 새로고침이 겹치면 마지막에 받은 이미지로 맞춘다', async () => {
    const update = { form: 'beta', today: '2026-12-24', other: alpha, checkedThrough: '2026-12-23' }
    let release: () => void = () => undefined
    const first = new Promise<void>((resolve) => (release = resolve))
    let calls = 0
    stubApi('getZeroLook', async () => {
      calls += 1
      if (calls === 1) await first
      return update
    })
    await loadWith('제로')
    await useCharacterStore.getState().refreshCharacterBasics(['char-1'])
    stubApi('getCharacterBasic', () => ({
      ...basic('제로'),
      character_image: 'https://example.com/beta-2.png'
    }))
    await useCharacterStore.getState().refreshCharacterBasics(['char-1'])
    expect(calls).toBe(1)
    release()
    await vi.waitFor(() =>
      expect(current().zeroLook?.beta?.url).toBe('https://example.com/beta-2.png')
    )
    expect(calls).toBe(2)
  })

  it('제로가 아니면 넥슨을 더 부르지 않는다', async () => {
    await loadWith('히어로')
    await useCharacterStore.getState().refreshCharacterBasics(['char-1'])
    expect(apiCalls.some((call) => call.method === 'getZeroLook')).toBe(false)
  })
})
