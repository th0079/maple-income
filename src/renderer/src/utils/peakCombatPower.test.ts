import { describe, expect, it } from 'vitest'
import { findNewPeakCombatPower, runningPeak } from './peakCombatPower'

describe('findNewPeakCombatPower', () => {
  it('처음 본 전투력이 최고가 된다', () => {
    expect(findNewPeakCombatPower(null, [{ value: 100, dateKey: '2026-11-01' }])).toEqual({
      value: 100,
      dateKey: '2026-11-01'
    })
  })

  it('더 높은 값이 있을 때만 바꾼다', () => {
    const current = { value: 300, dateKey: '2026-10-01' }
    expect(
      findNewPeakCombatPower(current, [
        { value: 200, dateKey: '2026-11-01' },
        { value: 300, dateKey: '2026-11-02' }
      ])
    ).toBeNull()
    expect(
      findNewPeakCombatPower(current, [
        { value: 350, dateKey: '2026-11-03' },
        { value: 320, dateKey: '2026-11-04' }
      ])
    ).toEqual({ value: 350, dateKey: '2026-11-03' })
  })

  it('같은 값이면 먼저 기록한 날짜를 남긴다', () => {
    expect(
      findNewPeakCombatPower({ value: 300, dateKey: '2026-10-05' }, [
        { value: 300, dateKey: '2026-10-01' }
      ])
    ).toEqual({ value: 300, dateKey: '2026-10-01' })
  })

  it('값 없음·0·숫자가 아닌 값은 버린다', () => {
    expect(
      findNewPeakCombatPower(undefined, [
        { value: null, dateKey: '2026-11-01' },
        { value: 0, dateKey: '2026-11-01' },
        { value: Number.NaN, dateKey: '2026-11-01' }
      ])
    ).toBeNull()
  })
})

describe('runningPeak', () => {
  it('각 점까지의 최고값 (앞에 값이 없으면 null)', () => {
    expect(runningPeak([null, 100, 80, null, 150, 120])).toEqual([null, 100, 100, 100, 150, 150])
  })
})
