import { describe, expect, it } from 'vitest'
import { parsePresetMemory } from './starforcePresetMemory'

describe('parsePresetMemory', () => {
  it('캐릭터별 프리셋 번호(1~3)만 남긴다', () => {
    expect(parsePresetMemory(JSON.stringify({ a: 2, b: 3, c: 4, d: '1', e: null }))).toEqual({
      a: 2,
      b: 3
    })
  })

  it('비었거나 깨진 값은 빈 기록', () => {
    expect(parsePresetMemory(null)).toEqual({})
    expect(parsePresetMemory('{')).toEqual({})
    expect(parsePresetMemory('[1,2]')).toEqual({})
  })
})
