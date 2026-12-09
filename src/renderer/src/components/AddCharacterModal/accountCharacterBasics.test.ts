import { describe, expect, it } from 'vitest'
import { loadAccountCharacterBasics, toAccountCharacterBasic } from './accountCharacterBasics'

describe('toAccountCharacterBasic', () => {
  it('기본 정보 응답에서 이미지와 길드를 꺼낸다', () => {
    expect(
      toAccountCharacterBasic({
        character_image: 'https://img/a.png',
        character_guild_name: '길드'
      })
    ).toEqual({ image: 'https://img/a.png', guildName: '길드' })
  })

  it('넥슨의 빈 응답(null 필드)이나 null 응답은 null로 돌려준다', () => {
    expect(toAccountCharacterBasic({ character_image: null, character_guild_name: null })).toEqual({
      image: null,
      guildName: null
    })
    expect(toAccountCharacterBasic(null)).toEqual({ image: null, guildName: null })
  })
})

describe('loadAccountCharacterBasics', () => {
  it('동시 요청 수를 넘기지 않고 모든 캐릭터 결과를 알린다 (실패는 null)', async () => {
    let active = 0
    let maxActive = 0
    const results: Record<string, unknown> = {}

    await loadAccountCharacterBasics(
      ['a', 'b', 'c', 'd', 'e'],
      async (ocid) => {
        active++
        maxActive = Math.max(maxActive, active)
        await new Promise((resolve) => setTimeout(resolve, 1))
        active--
        if (ocid === 'c') throw new Error('429')
        return { character_image: `img-${ocid}` }
      },
      (ocid, basic) => {
        results[ocid] = basic
      },
      { concurrency: 2 }
    )

    expect(maxActive).toBe(2)
    expect(results).toEqual({
      a: { image: 'img-a', guildName: null },
      b: { image: 'img-b', guildName: null },
      c: null,
      d: { image: 'img-d', guildName: null },
      e: { image: 'img-e', guildName: null }
    })
  })

  it('취소되면 새 요청을 시작하지 않고 결과도 알리지 않는다', async () => {
    let cancelled = false
    const requested: string[] = []
    const notified: string[] = []

    await loadAccountCharacterBasics(
      ['a', 'b', 'c'],
      async (ocid) => {
        requested.push(ocid)
        cancelled = true
        return { character_image: ocid }
      },
      (ocid) => notified.push(ocid),
      { concurrency: 1, isCancelled: () => cancelled }
    )

    expect(requested).toEqual(['a'])
    expect(notified).toEqual([])
  })

  it('받을 캐릭터가 없으면 아무것도 요청하지 않는다', async () => {
    let calls = 0
    await loadAccountCharacterBasics(
      [],
      async () => calls++,
      () => {}
    )
    expect(calls).toBe(0)
  })
})
