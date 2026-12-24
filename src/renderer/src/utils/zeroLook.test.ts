import { describe, expect, it } from 'vitest'
import type { ZeroLook, ZeroLookImage } from '@shared/types'
import { buildZeroLookQuery, findZeroLook, getZeroPair, mergeZeroLook } from './zeroLook'

const image = (url: string, refreshedAt = '2026-12-20'): ZeroLookImage => ({
  url,
  date: refreshedAt,
  refreshedAt
})
const look = (overrides: Partial<ZeroLook> = {}): ZeroLook => ({
  alpha: image('a'),
  beta: image('b'),
  checkedThrough: '2026-12-19',
  ...overrides
})
const update = {
  form: 'beta' as const,
  today: '2026-12-24',
  other: null,
  checkedThrough: '2026-12-23'
}

describe('제로 알파·베타 이미지', () => {
  it('둘 다 있을 때만 함께 그린다', () => {
    expect(getZeroPair(look())).toEqual({ alpha: 'a', beta: 'b' })
    expect(getZeroPair(look({ beta: null }))).toBeNull()
    expect(getZeroPair(null)).toBeNull()
  })

  it('조작 중인 쪽만 새 이미지로 바꾸고 다른 쪽은 그대로 둔다', () => {
    const merged = mergeZeroLook(look(), update, 'b2')
    expect(getZeroPair(merged)).toEqual({ alpha: 'a', beta: 'b2' })
    expect(merged.checkedThrough).toBe('2026-12-23')
  })

  it('다른 쪽을 새로 찾으면 그 이미지를 쓴다', () => {
    const merged = mergeZeroLook(null, { ...update, other: image('a2') }, 'b2')
    expect(getZeroPair(merged)).toEqual({ alpha: 'a2', beta: 'b2' })
  })

  it('받은 지 30일이 지난 이미지는 버린다', () => {
    const stored = look({ alpha: image('a', '2026-11-20') })
    expect(mergeZeroLook(stored, update, 'b2').alpha).toBeNull()
  })

  it('받은 지 25일이 되면 그 날짜를 다시 받도록 넘긴다', () => {
    expect(buildZeroLookQuery('h:zero', look(), '2026-12-24')).toEqual({
      ocid: 'h:zero',
      checkedThrough: '2026-12-19',
      renewDates: {}
    })
    // 두 장을 같은 날 받았어도 둘 다 넘긴다 (Main이 지금 조작하지 않는 쪽을 고른다)
    const stored = { ...look(), alpha: image('a', '2026-11-29'), beta: image('b', '2026-11-29') }
    expect(buildZeroLookQuery('h:zero', stored, '2026-12-24').renewDates).toEqual({
      alpha: '2026-11-29',
      beta: '2026-11-29'
    })
    expect(buildZeroLookQuery('h:zero', null, '2026-12-24').checkedThrough).toBeNull()
  })

  it('이미지 주소가 같은 캐릭터에서만 찾는다', () => {
    const owners = [{ avatarUrl: 'other' }, { avatarUrl: 'b', zeroLook: look() }]
    expect(findZeroLook(owners, 'b')).toBe(owners[1].zeroLook)
    expect(findZeroLook(owners, 'other')).toBeNull()
    expect(findZeroLook(owners, null)).toBeNull()
  })
})
