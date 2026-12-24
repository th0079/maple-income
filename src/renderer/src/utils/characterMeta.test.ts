import { describe, expect, it } from 'vitest'
import { formatCharacterLabel, formatCharacterMeta } from './characterMeta'

describe('캐릭터 한 줄 요약', () => {
  it('월드 · 직업 · 레벨 순으로 잇는다', () => {
    expect(formatCharacterMeta({ worldName: '스카니아', className: '비숍', level: 280 })).toBe(
      '스카니아 · 비숍 · Lv.280'
    )
  })

  it('아직 받지 못한 항목은 뺀다', () => {
    expect(formatCharacterMeta({ worldName: null, className: '비숍', level: 280 })).toBe(
      '비숍 · Lv.280'
    )
    expect(formatCharacterMeta({ worldName: '스카니아', className: null, level: null })).toBe(
      '스카니아'
    )
  })

  it('정보가 하나도 없으면 빈 문자열을 돌려준다', () => {
    expect(formatCharacterMeta({ worldName: null, className: null, level: null })).toBe('')
  })
})

describe('캐릭터 한 줄 이름', () => {
  it('월드 │ 이름, 월드를 모르면 이름만', () => {
    expect(formatCharacterLabel('아델12', '루나')).toBe('루나 │ 아델12')
    expect(formatCharacterLabel('아델12', null)).toBe('아델12')
    expect(formatCharacterLabel('아델12', '')).toBe('아델12')
  })
})
