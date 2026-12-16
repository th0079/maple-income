import { describe, expect, it } from 'vitest'
import {
  buildExpHistoryPoints,
  buildHistoryAxis,
  buildHistoryDateTicks,
  expGainBetween,
  formatCombatPowerAxisValue,
  formatHistoryShortDate,
  historyChange,
  parseCombatPowerFromStat,
  pickHistoryQueryDates,
  pickLevelMarks,
  shouldShowHistoryYear
} from './characterHistory'

const EOK = 100_000_000
const CHEONMAN = 10_000_000

describe('히스토리 차트 축', () => {
  describe('레벨', () => {
    const levelAxis = (values: number[]): ReturnType<typeof buildHistoryAxis> =>
      buildHistoryAxis(values, { minStep: 1, fallback: [0, 300], ceiling: 300 })

    it('좁은 범위는 1레벨 단위', () => {
      expect(levelAxis([280, 283, 286])).toEqual({
        domain: [280, 286],
        ticks: [280, 281, 282, 283, 284, 285, 286]
      })
    })

    it('넓어지면 5·10 단위로 올린다', () => {
      expect(levelAxis([281, 290]).ticks).toEqual([280, 285, 290])
      expect(levelAxis([250, 290]).ticks).toEqual([250, 260, 270, 280, 290])
    })

    it('만렙 300을 넘지 않는다', () => {
      expect(levelAxis([298, 300]).domain).toEqual([298, 300])
      expect(levelAxis([300, 300])).toEqual({ domain: [299, 300], ticks: [299, 300] })
    })

    it('변화가 없으면 위아래로 한 칸씩 띄운다', () => {
      expect(levelAxis([285, 285]).domain).toEqual([284, 286])
    })
  })

  describe('전투력', () => {
    const combatAxis = (values: number[]): ReturnType<typeof buildHistoryAxis> =>
      buildHistoryAxis(values, { minStep: CHEONMAN, fallback: [0, EOK] })

    it('작게는 1천만 단위', () => {
      expect(combatAxis([5.32 * EOK, 5.34 * EOK])).toEqual({
        domain: [5.3 * EOK, 5.4 * EOK],
        ticks: [5.3 * EOK, 5.4 * EOK]
      })
      expect(combatAxis([5.21 * EOK, 5.58 * EOK]).ticks).toEqual([
        5.2 * EOK,
        5.3 * EOK,
        5.4 * EOK,
        5.5 * EOK,
        5.6 * EOK
      ])
    })

    it('크게는 1억 단위, 더 크게는 5억 단위', () => {
      expect(combatAxis([3 * EOK, 7 * EOK]).ticks).toEqual([3, 4, 5, 6, 7].map((n) => n * EOK))
      expect(combatAxis([30 * EOK, 42 * EOK]).ticks).toEqual([30, 35, 40, 45].map((n) => n * EOK))
    })

    it('눈금은 모두 1천만의 배수다', () => {
      const { ticks } = combatAxis([1.234 * EOK, 9.876 * EOK])
      for (const tick of ticks) expect(tick % CHEONMAN).toBe(0)
    })

    it('값이 없으면 기본 범위로 그린다', () => {
      expect(combatAxis([])).toEqual({ domain: [0, EOK], ticks: [0, 0.5 * EOK, EOK] })
    })
  })

  describe('유니온', () => {
    const unionAxis = (values: number[]): ReturnType<typeof buildHistoryAxis> =>
      buildHistoryAxis(values, { minStep: 10, fallback: [0, 10000] })

    it('10 단위에서 시작해 50·100·500 단위로 올린다', () => {
      expect(unionAxis([9729, 9752]).ticks).toEqual([9720, 9730, 9740, 9750, 9760])
      expect(unionAxis([9729, 9790]).ticks).toEqual([9700, 9750, 9800])
      expect(unionAxis([8100, 9900]).ticks).toEqual([8000, 8500, 9000, 9500, 10000])
    })
  })
})

describe('전투력 축 눈금 표기', () => {
  it('천만 단위는 N천만으로 줄여 쓴다', () => {
    expect(formatCombatPowerAxisValue(5.3 * EOK)).toBe('5억 3천만')
    expect(formatCombatPowerAxisValue(5 * CHEONMAN)).toBe('5천만')
    expect(formatCombatPowerAxisValue(5 * EOK)).toBe('5억')
  })

  it('천만 배수가 아니면 만 단위로 쓴다', () => {
    expect(formatCombatPowerAxisValue(5.32 * EOK)).toBe('5억 3200만')
  })

  it('1조 이상은 조 단위로 올려 쓴다', () => {
    expect(formatCombatPowerAxisValue(12_000 * EOK)).toBe('1조 2000억')
  })

  it('0은 0', () => {
    expect(formatCombatPowerAxisValue(0)).toBe('0')
  })
})

describe('경험치 차트 점', () => {
  it('전 기록 대비 오른 %(레벨업을 넘으면 넘은 만큼)와 레벨이 바뀐 첫 기록을 붙인다', () => {
    const points = buildExpHistoryPoints([
      { level: 285, expRate: 90 },
      { level: 285, expRate: null },
      { level: 285, expRate: 95.5 },
      { level: 286, expRate: 2 },
      { level: 286, expRate: 5 }
    ])
    expect(points.map((point) => point.levelStart)).toEqual([true, false, false, true, false])
    expect(points.map((point) => point.expGain)).toEqual([null, null, 5.5, 6.5, 3])
    expect(expGainBetween({ level: 285, expRate: 99 }, { level: 287, expRate: 1 })).toBe(102)
  })

  it('기간 중 마지막 값과 첫 값 대비 변화 (모르는 값은 빼고)', () => {
    expect(historyChange([null, 100, 120, null, 150])).toEqual({ latest: 150, change: 50 })
    expect(historyChange([null, undefined])).toBeNull()
  })

  it('기간에 올해(KST)가 아닌 날이 있으면 가로축에 연도를 적는다', () => {
    expect(shouldShowHistoryYear(['2026-10-01', '2026-10-30'], '2026-10-30')).toBe(false)
    expect(shouldShowHistoryYear(['2025-12-30', '2026-01-02'], '2026-01-02')).toBe(true)
    expect(shouldShowHistoryYear(['2025-03-01', '2025-04-01'], '2026-10-30')).toBe(true)
  })

  it('가로축 날짜는 KST 월/일', () => {
    // 2026-10-01 23:30 UTC = 10-02 08:30 KST
    expect(formatHistoryShortDate('2026-10-01T23:30:00.000Z')).toBe('10/2')
  })
})

describe('가로축 눈금·레벨 표시 고르기', () => {
  const days = (start: string, count: number): string[] =>
    Array.from({ length: count }, (_, offset) => {
      const date = new Date(`${start}T00:00:00Z`)
      date.setUTCDate(date.getUTCDate() + offset)
      return date.toISOString().slice(0, 10)
    })

  it('고르게 고르고, 해가 바뀐 첫 날을 가까운 눈금 자리에 넣어 그 눈금에 연도를 적는다', () => {
    const keys = days('2025-12-20', 30) // 2025-12-20 ~ 2026-01-18
    const { ticks, yearTicks } = buildHistoryDateTicks(keys, 4, true)
    expect(ticks).toHaveLength(4)
    expect(ticks[0]).toBe('2025-12-20')
    expect(ticks[ticks.length - 1]).toBe('2026-01-18')
    expect(ticks).toContain('2026-01-01')
    expect([...yearTicks]).toEqual(['2025-12-20', '2026-01-01'])
    // 연도를 적지 않는 기간이면 비운다
    expect(buildHistoryDateTicks(keys, 4, false).yearTicks.size).toBe(0)
    // 날이 적으면 모두
    expect(buildHistoryDateTicks(days('2026-10-01', 3), 6, false).ticks).toHaveLength(3)
    expect(buildHistoryDateTicks([], 6, true).ticks).toEqual([])
  })

  it('해가 바뀐 날이 옆 눈금과 너무 가까우면 옮기지 않고 다음 눈금에 연도를 적는다', () => {
    const keys = Array.from({ length: 90 }, (_, i) => {
      const date = new Date('2025-12-18T00:00:00Z')
      date.setUTCDate(date.getUTCDate() + i * 4)
      return date.toISOString().slice(0, 10)
    })
    for (const maxTicks of [6, 10]) {
      const { ticks, yearTicks } = buildHistoryDateTicks(keys, maxTicks, true)
      const indexes = ticks.map((tick) => keys.indexOf(tick))
      const gaps = indexes.slice(1).map((index, i) => index - indexes[i])
      expect(ticks).toHaveLength(maxTicks)
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(89 / (maxTicks - 1) / 2)
      expect([...yearTicks]).toEqual([ticks[0], ticks[1]])
    }
  })

  it('레벨이 바뀐 첫 기록 중 앞서 적은 점과 가까운 것은 건너뛴다', () => {
    const points = [true, false, true, false, false, true, true].map((levelStart, id) => ({
      id,
      levelStart
    }))
    expect(pickLevelMarks(points, 3).map((point) => point.id)).toEqual([0, 5])
    expect(pickLevelMarks(points, 1).map((point) => point.id)).toEqual([0, 2, 5, 6])
  })
})

describe('pickHistoryQueryDates', () => {
  const days = (start: string, count: number): string[] =>
    Array.from({ length: count }, (_, i) => {
      const date = new Date(`${start}T00:00:00Z`)
      date.setUTCDate(date.getUTCDate() + i)
      return date.toISOString().slice(0, 10)
    })

  it('짧은 기간은 모든 날짜', () => {
    const dates = days('2026-10-29', 7)
    expect(pickHistoryQueryDates(dates, '2026-11-04', 90)).toEqual(dates)
  })

  it('긴 기간도 어제(가장 최근 API 기록)와 오늘을 넣는다', () => {
    const dates = days('2025-11-05', 365)
    const picked = pickHistoryQueryDates(dates, '2026-11-04', 90)
    expect(picked).toHaveLength(90)
    expect(picked[0]).toBe('2025-11-05')
    expect(picked.slice(-2)).toEqual(['2026-11-03', '2026-11-04'])
    expect([...picked].sort()).toEqual(picked)
  })

  it('오늘이 없는 기간은 마지막 날까지 고르게', () => {
    const dates = days('2025-01-01', 365)
    const picked = pickHistoryQueryDates(dates, '2026-11-04', 90)
    expect(picked).toHaveLength(90)
    expect(picked[picked.length - 1]).toBe('2025-12-31')
  })
})

describe('parseCombatPowerFromStat', () => {
  it('쉼표가 든 문자열 전투력을 숫자로 바꾼다', () => {
    const stat = {
      final_stat: [{ stat_name: '전투력', stat_value: '123,456,789' }]
    } as unknown as Parameters<typeof parseCombatPowerFromStat>[0]
    expect(parseCombatPowerFromStat(stat)).toBe(123456789)
  })

  it('200이지만 final_stat·stat_value가 비어 있으면 오류 없이 0', () => {
    const cast = (value: unknown): Parameters<typeof parseCombatPowerFromStat>[0] =>
      value as Parameters<typeof parseCombatPowerFromStat>[0]
    expect(parseCombatPowerFromStat(null)).toBe(0)
    expect(parseCombatPowerFromStat(cast({ final_stat: null }))).toBe(0)
    expect(parseCombatPowerFromStat(cast({ final_stat: [null] }))).toBe(0)
    expect(
      parseCombatPowerFromStat(cast({ final_stat: [{ stat_name: '전투력', stat_value: null }] }))
    ).toBe(0)
  })
})
