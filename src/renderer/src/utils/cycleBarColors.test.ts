import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CYCLE_BAR_COLORS,
  cycleBarColorsToSave,
  isSameCycleBarColors,
  parseCycleBarColors,
  readStoredCycleBarColors,
  resolveCycleBarColors
} from './cycleBarColors'

describe('진행 막대 색 (cycleBarColors)', () => {
  it('#rrggbb인 항목만 소문자로 받고, 알 수 없는 항목·깨진 색은 버린다', () => {
    expect(
      parseCycleBarColors({ weekly: '#FF8800', daily: 'red', monthly: 3, extra: '#000000' })
    ).toEqual({ weekly: '#ff8800' })
    expect(parseCycleBarColors(null)).toEqual({})
    expect(parseCycleBarColors('#ff8800')).toEqual({})
  })

  it('저장값이 없거나 JSON이 깨졌으면 빈 값', () => {
    expect(readStoredCycleBarColors({ getItem: () => null })).toEqual({})
    expect(readStoredCycleBarColors({ getItem: () => '{broken' })).toEqual({})
    expect(readStoredCycleBarColors({ getItem: () => '{"complete":"#123456"}' })).toEqual({
      complete: '#123456'
    })
  })

  it('기본 색과 같은 항목은 저장하지 않는다 (대소문자 무시)', () => {
    expect(
      cycleBarColorsToSave({
        ...DEFAULT_CYCLE_BAR_COLORS,
        weekly: DEFAULT_CYCLE_BAR_COLORS.weekly.toUpperCase(),
        monthly: '#AA00AA'
      })
    ).toEqual({ monthly: '#aa00aa' })
    expect(cycleBarColorsToSave({ ...DEFAULT_CYCLE_BAR_COLORS })).toEqual({})
  })

  it('저장값을 기본 색으로 채우고, 항목별로 같은지 비교한다', () => {
    expect(resolveCycleBarColors({ daily: '#000000' })).toEqual({
      ...DEFAULT_CYCLE_BAR_COLORS,
      daily: '#000000'
    })
    expect(isSameCycleBarColors({ daily: '#000000' }, { daily: '#000000' })).toBe(true)
    expect(isSameCycleBarColors({ daily: '#000000' }, {})).toBe(false)
  })
})
