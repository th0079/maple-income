import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  /** 날짜(최신은 'live') → 외형 모드. 없는 날짜는 데이터 없음 */
  modes: new Map<string, string>(),
  calls: [] as string[],
  fail: null as Error | null
}))

vi.mock('./nexonClient', () => ({
  getCharacterResourceQuietly: async (
    path: string,
    _ocid: string,
    { date = 'live' }: { date?: string } = {}
  ) => {
    api.calls.push(`${path.split('/')[1]}@${date}`)
    if (api.fail) throw api.fail
    const mode = api.modes.get(date)
    if (mode === undefined) return null
    return path === 'character/basic'
      ? { character_image: `https://example.com/${date}` }
      : { character_look_mode: mode }
  }
}))

import { getZeroLook } from './zeroLook'

const day = (ago: number): string =>
  new Date(Date.parse('2026-12-24T00:00:00Z') - ago * 86_400_000).toISOString().slice(0, 10)

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T03:00:00Z') })
  api.modes.clear()
  api.calls.length = 0
  api.fail = null
})
afterEach(() => {
  vi.useRealTimers()
})

describe('제로의 다른 모습 찾기', () => {
  it('지금이 베타면 알파였던 가장 최근 날의 이미지를 찾고 거기서 멈춘다', async () => {
    api.modes.set('live', '1').set(day(1), '1').set(day(2), '0').set(day(3), '0')
    expect(await getZeroLook({ ocid: 'h:zero' })).toEqual({
      form: 'beta',
      today: '2026-12-24',
      other: { url: `https://example.com/${day(2)}`, date: day(2), refreshedAt: '2026-12-24' },
      checkedThrough: day(1)
    })
    expect(api.calls).not.toContain(`cashitem-equipment@${day(3)}`)
  })

  it('이미 확인한 날짜 뒤만 본다', async () => {
    api.modes.set('live', '0').set(day(1), '0').set(day(2), '1')
    const result = await getZeroLook({ ocid: 'h:zero', checkedThrough: day(2) })
    expect(result).toMatchObject({ form: 'alpha', other: null, checkedThrough: day(1) })
    expect(api.calls).toEqual(['cashitem-equipment@live', `cashitem-equipment@${day(1)}`])
  })

  it('어제 데이터가 아직 없으면 확인한 날짜에 넣지 않아 다음에 다시 본다', async () => {
    api.modes.set('live', '0').set(day(2), '0').set(day(3), '1')
    const result = await getZeroLook({ ocid: 'h:zero' })
    expect(result).toMatchObject({ checkedThrough: day(2), other: { date: day(3) } })
  })

  it('데이터 없는 날이 사흘 이어지면 그만 찾고, 한 모습뿐이면 30일까지만 본다', async () => {
    api.modes.set('live', '0')
    expect(await getZeroLook({ ocid: 'h:zero' })).toMatchObject({
      other: null,
      checkedThrough: null
    })
    expect(api.calls).toHaveLength(4)

    api.calls.length = 0
    for (let ago = 1; ago <= 40; ago += 1) api.modes.set(day(ago), '0')
    expect(await getZeroLook({ ocid: 'h:zero' })).toMatchObject({
      other: null,
      checkedThrough: day(1)
    })
    expect(api.calls).toHaveLength(31)
  })

  it('다른 쪽 이미지가 오래됐으면 확인한 날짜도 다시 보고, 없으면 그 이미지의 날짜를 다시 받는다', async () => {
    for (let ago = 1; ago <= 30; ago += 1) api.modes.set(day(ago), '0')
    api.modes.set('live', '0').set(day(40), '1')
    const query = { ocid: 'h:zero', checkedThrough: day(1) }
    // 지금 조작 중인 쪽(알파)이 오래된 것은 상관없다
    const renewDates = { alpha: day(40), beta: day(40) }
    expect(await getZeroLook({ ...query, renewDates: { alpha: day(40) } })).toMatchObject({
      other: null
    })
    expect(await getZeroLook({ ...query, renewDates })).toMatchObject({
      other: { date: day(40), refreshedAt: '2026-12-24' },
      checkedThrough: day(1)
    })
    // 이미지를 받은 날의 날짜별 데이터가 다른 모습으로 남았어도, 그 전에 베타였던 날을 찾는다
    api.modes.set(day(25), '0').set(day(26), '1')
    expect(await getZeroLook({ ...query, renewDates: { beta: day(25) } })).toMatchObject({
      other: { date: day(26) }
    })
  })

  it('외형 모드를 모르면 null, 호출이 실패하면 그대로 던진다', async () => {
    expect(await getZeroLook({ ocid: 'h:zero' })).toBeNull()
    api.fail = new Error('429')
    await expect(getZeroLook({ ocid: 'h:zero' })).rejects.toThrow('429')
  })
})
