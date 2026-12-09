import { describe, expect, it } from 'vitest'
import { formatMeso } from './incomeCalculator'
import {
  toKoreanAmount,
  formatMesoInput,
  parseMesoInput,
  parseMesoInputOrNaN
} from './koreanNumber'

describe('경 단위', () => {
  it('formatMeso는 1경 이상을 경·조로 올려 표기한다', () => {
    expect(formatMeso(22336_5962_0000_0000)).toBe('2경 2,336조')
    expect(formatMeso(1_0000_0000_0000_0000)).toBe('1경')
    expect(formatMeso(-3_0000_0000_0000_0000)).toBe('-3경')
    // 9,999.995조 이상은 1경으로 올린다
    expect(formatMeso(9999_9990_0000_0000)).toBe('1경')
    expect(formatMeso(9999_0000_0000_0000)).toBe('9999조')
  })

  it('1경 미만 표기는 그대로', () => {
    expect(formatMeso(6_5000_0000_0000)).toBe('6조 5,000억')
    expect(formatMeso(1_5000_0000)).toBe('1.5억')
  })

  it('toKoreanAmount도 경 단위를 쓴다', () => {
    expect(toKoreanAmount(2_0000_0000_0000_0000)).toBe('2경')
  })
})

describe('메소 입력 (OS 지역 형식과 무관)', () => {
  it('항상 쉼표 형식으로 쓰고, 점으로 나눈 지역 형식도 숫자만 읽는다', () => {
    expect(formatMesoInput('1234567')).toBe('1,234,567')
    expect(parseMesoInput('1.234.567')).toBe(1_234_567)
    expect(parseMesoInput('1 234 567')).toBe(1_234_567)
    expect(parseMesoInputOrNaN('1.234.567')).toBe(1_234_567)
    expect(parseMesoInputOrNaN('')).toBeNaN()
  })
})

describe('상위 단위 올림 표기 (formatMeso)', () => {
  it('만·억·조 경계에서 하위 단위가 넘치지 않는다', () => {
    expect(formatMeso(99_999_999)).toBe('9,999만')
    expect(formatMeso(100_000_000)).toBe('1억')
    expect(formatMeso(1_0000_0000_0000)).toBe('1조')
    expect(formatMeso(2_5000_0000_0000)).toBe('2조 5,000억')
    expect(formatMeso(10_000_000)).toBe('1,000만')
  })
})
