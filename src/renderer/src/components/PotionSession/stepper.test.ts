import { describe, expect, it } from 'vitest'
import { steppedValue } from './stepper'

describe('사냥 시간 위아래 화살표', () => {
  it('비어 있으면 0에서 시작해 1씩, 범위를 넘지 않는다', () => {
    expect(steppedValue('', 1, { min: 0 })).toBe('1')
    expect(steppedValue('3', -1, { min: 0 })).toBe('2')
    expect(steppedValue('0', -1, { min: 0 })).toBe('0')
    expect(steppedValue('59', 1, { min: 0, max: 59 })).toBe('59')
    expect(steppedValue('58', 1, { min: 0, max: 59 })).toBe('59')
  })
})
