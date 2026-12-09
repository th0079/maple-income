import { describe, expect, it } from 'vitest'
import { detectPointRise } from './usePointRise'

describe('detectPointRise', () => {
  it('같은 시세에서 오르면 오른 양을 돌려준다', () => {
    expect(detectPointRise({ value: 1000, rate: 2500 }, { value: 1600, rate: 2500 })).toBe(600)
  })

  it('처음, 그대로, 내려감, 시세 변경, 시세 미설정이면 0', () => {
    expect(detectPointRise(null, { value: 1000, rate: 2500 })).toBe(0)
    expect(detectPointRise({ value: 1000, rate: 2500 }, { value: 1000, rate: 2500 })).toBe(0)
    expect(detectPointRise({ value: 1000, rate: 2500 }, { value: 400, rate: 2500 })).toBe(0)
    expect(detectPointRise({ value: 1000, rate: 2500 }, { value: 1200, rate: 3000 })).toBe(0)
    expect(detectPointRise({ value: 0, rate: 0 }, { value: 0, rate: 0 })).toBe(0)
  })
})
