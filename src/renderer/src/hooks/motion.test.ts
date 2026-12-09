import { describe, expect, it } from 'vitest'
import { findAddedIds } from './useFreshIds'

describe('새로 추가된 목록 줄', () => {
  it('처음 그릴 때는 새 줄이 없다', () => {
    expect(findAddedIds(null, ['a', 'b'])).toEqual([])
  })

  it('이전에 본 적 없는 id만 새 줄이다 (순서·삭제는 상관없다)', () => {
    expect(findAddedIds(new Set(['a', 'b']), ['c', 'b'])).toEqual(['c'])
    expect(findAddedIds(new Set(['a', 'b']), ['b'])).toEqual([])
  })
})
