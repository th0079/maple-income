import { describe, expect, it } from 'vitest'
import type {
  BossClearTimeRecord,
  BossPartyMemo,
  WeeklyIncomeBossIncome,
  WeeklyIncomeRecord
} from '@shared/types'
import { BOSS_MAP } from '@shared/bossRegistry'
import {
  buildBossIncomeRanking,
  bossNamesInResetType,
  buildBossPriceRows,
  buildClearTimeSeries,
  buildWeeklyPartySchedule,
  clearTimeBossOptions,
  clearTimeCountsByBossName,
  clearTimeScopeOptions,
  resolveClearTimeScope,
  resolveClearTimeSelection,
  kstPartyDay,
  rankFromWeekKey
} from './bossPage'

const kst = (iso: string): Date => new Date(`${iso}+09:00`)
/** 2026-11-26(목)부터의 주 */
const now = kst('2026-11-27T12:00')

function party(overrides: Partial<BossPartyMemo>): BossPartyMemo {
  return {
    id: 'p',
    title: '파티',
    bossKey: '검은 마법사__익스트림',
    bossName: '검은 마법사',
    difficulty: '익스트림',
    members: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides
  }
}

describe('주간 파티 일정표', () => {
  it('목~수 칸에 시각 순, 요일 없으면 매일, 요일·시각 없으면 따로', () => {
    const schedule = buildWeeklyPartySchedule([
      party({ id: 'late', title: '검마', daysOfWeek: ['목', '일'], time: '21:00' }),
      party({ id: 'early', title: '카칼', dayOfWeek: '목', time: '20:00' }),
      party({ id: 'notime', title: '시각 미정', dayOfWeek: '목' }),
      party({ id: 'daily', title: '매일팟', time: '23:00' }),
      party({ id: 'none', title: '미정' })
    ])
    expect(schedule.days.map((day) => day.day)).toEqual(['목', '금', '토', '일', '월', '화', '수'])
    expect(schedule.days[0].items.map((item) => item.party.id)).toEqual([
      'early',
      'late',
      'daily',
      'notime'
    ])
    expect(schedule.days[3].items.map((item) => item.party.id)).toEqual(['late', 'daily'])
    expect(schedule.days[1].items.map((item) => item.party.id)).toEqual(['daily'])
    expect(schedule.unscheduled.map((item) => item.id)).toEqual(['none'])
  })

  it('오늘 요일은 KST', () => {
    expect(kstPartyDay(kst('2026-11-26T23:59').getTime())).toBe('목')
    expect(kstPartyDay(kst('2026-11-27T00:01').getTime())).toBe('금')
  })
})

describe('결정 가격표', () => {
  it('주기별·가격 높은 순, 보스를 고르면 그 보스만, 최대 인원을 넘으면 몫 없음', () => {
    const rows = buildBossPriceRows(BOSS_MAP, 'weekly', 2, null, () => 6)
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.every((row) => row.resetType === 'weekly')).toBe(true)
    expect(rows[0].price).toBeGreaterThanOrEqual(rows[1].price)
    expect(rows[0].share).toBe(Math.floor(rows[0].price / 2))
    const lucid = buildBossPriceRows(BOSS_MAP, 'weekly', 1, '루시드', () => 6)
    expect(lucid.length).toBeGreaterThan(0)
    expect(lucid.every((row) => row.name === '루시드')).toBe(true)
    expect(buildBossPriceRows(BOSS_MAP, 'weekly', 3, '루시드', () => 2)[0].share).toBeNull()
    expect(bossNamesInResetType('weekly').has('루시드')).toBe(true)
    expect(bossNamesInResetType('monthly').has('루시드')).toBe(false)
  })
})

function clearTime(
  characterId: string,
  bossKey: string,
  clearedDate: string,
  seconds: number
): BossClearTimeRecord {
  const [bossName, difficulty] = bossKey.split('__')
  return {
    id: `${characterId}-${clearedDate}-${seconds}`,
    characterId,
    characterName: characterId,
    bossKey,
    bossName,
    difficulty: difficulty as BossClearTimeRecord['difficulty'],
    clearTimeSeconds: seconds,
    clearedDate,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z'
  }
}

describe('클리어 타임 추이', () => {
  const records = [
    clearTime('A', '검은 마법사__하드', '2026-11-20', 600),
    clearTime('A', '검은 마법사__하드', '2026-11-27', 540),
    clearTime('A', '검은 마법사__하드', '2026-11-27', 560),
    clearTime('B', '검은 마법사__하드', '2026-11-27', 700),
    clearTime('A', '루시드__하드', '2026-11-27', 300)
  ]

  it('기록이 많은 보스부터', () => {
    expect(clearTimeBossOptions(records).map((option) => [option.bossKey, option.count])).toEqual([
      ['검은 마법사__하드', 4],
      ['루시드__하드', 1]
    ])
  })

  it('고른 난이도에 기록이 없으면 그 보스의 다른 난이도, 보스에 기록이 없으면 가장 많은 보스', () => {
    const options = clearTimeBossOptions([
      ...records,
      clearTime('A', '검은 마법사__익스트림', '2026-11-27', 900)
    ])
    expect(resolveClearTimeSelection(options, '검은 마법사', '익스트림')?.bossKey).toBe(
      '검은 마법사__익스트림'
    )
    expect(resolveClearTimeSelection(options, '검은 마법사', '노멀')?.bossKey).toBe(
      '검은 마법사__하드'
    )
    expect(resolveClearTimeSelection(options, '윌', '하드')?.bossKey).toBe('검은 마법사__하드')
    expect(resolveClearTimeSelection(options, null, null)?.bossKey).toBe('검은 마법사__하드')
    expect(resolveClearTimeSelection([], null, null)).toBeNull()
    expect([...clearTimeCountsByBossName(options)]).toEqual([
      ['검은 마법사', 5],
      ['루시드', 1]
    ])
  })

  it('날짜 순, 캐릭터마다 그날 가장 빠른 기록', () => {
    expect(buildClearTimeSeries(records, '검은 마법사__하드')).toEqual({
      characters: [
        { id: 'A', name: 'A' },
        { id: 'B', name: 'B' }
      ],
      points: [
        { date: '2026-11-20', A: 600 },
        { date: '2026-11-27', A: 540, B: 700 }
      ]
    })
  })

  it('선 이름에 쓸 월드는 순서와 상관없이 가장 최근 기록의 것 (월드 리프)', () => {
    const key = '스우__하드'
    const records = [
      { ...clearTime('A', key, '2026-11-27', 540), worldName: '루나' },
      { ...clearTime('A', key, '2026-11-20', 600), worldName: '챌린저스' },
      { ...clearTime('A', key, '2026-11-13', 620) }
    ]
    const expected = [{ id: 'A', name: 'A', worldName: '루나' }]
    expect(buildClearTimeSeries(records, key).characters).toEqual(expected)
    expect(buildClearTimeSeries([...records].reverse(), key).characters).toEqual(expected)
  })

  it('인원·파티별로 나눠 그린다 (인원 오름차순, 파티는 뒤에, 기본은 기록 많은 범위)', () => {
    const key = '스우__하드'
    const scoped = [
      { ...clearTime('A', key, '2026-11-20', 900), id: 's1' },
      { ...clearTime('A', key, '2026-11-21', 880), id: 's2', partySize: 1 },
      { ...clearTime('A', key, '2026-11-21', 300), id: 't1', partySize: 3 },
      {
        ...clearTime('A', key, '2026-11-22', 250),
        id: 'p1',
        partySize: 3,
        partyId: 'party-1',
        partyTitle: '옛 이름'
      },
      {
        ...clearTime('A', key, '2026-11-23', 240),
        id: 'p2',
        partySize: 4,
        partyId: 'party-1',
        partyTitle: '새 이름'
      }
    ]
    const options = clearTimeScopeOptions(scoped, key)
    expect(options.map((option) => [option.scope, option.count])).toEqual([
      ['size:1', 2],
      ['size:3', 1],
      ['party:party-1', 2]
    ])
    // 파티는 가장 최근 기록의 인원·이름
    expect(options[2]).toMatchObject({ partySize: 4, partyTitle: '새 이름' })

    // 고른 범위가 없으면 기록이 가장 많은 범위 (같으면 앞의 것)
    expect(resolveClearTimeScope(options, null)).toBe('size:1')
    expect(resolveClearTimeScope(options, 'size:3')).toBe('size:3')
    expect(resolveClearTimeScope(options, 'size:6')).toBe('size:1')
    expect(resolveClearTimeScope([], null)).toBeNull()

    // 솔격만 그리면 3인·파티 기록은 빠진다
    expect(buildClearTimeSeries(scoped, key, 'size:1').points).toEqual([
      { date: '2026-11-20', A: 900 },
      { date: '2026-11-21', A: 880 }
    ])
    expect(buildClearTimeSeries(scoped, key, 'party:party-1').points).toEqual([
      { date: '2026-11-22', A: 250 },
      { date: '2026-11-23', A: 240 }
    ])
  })
})

function clear(bossKey: string, income: number, clearedAt: string): WeeklyIncomeBossIncome {
  return {
    characterId: 'A',
    characterName: 'A',
    bossKey,
    resetType: 'weekly',
    clearedAt,
    income
  }
}

function record(weekKey: string, bossIncomes: WeeklyIncomeBossIncome[]): WeeklyIncomeRecord {
  return {
    id: weekKey,
    weekKey,
    weekEnd: weekKey,
    crystalIncome: 0,
    bossIncomes,
    dropIncome: 0,
    characterIncomes: []
  }
}

describe('보스별 수익', () => {
  const history = [
    record('2026-11-12', [clear('검은 마법사__하드', 100, '2026-11-12T22:00:00.000Z')]),
    record('2026-11-19', [
      clear('검은 마법사__하드', 100, '2026-11-19T22:00:00.000Z'),
      clear('루시드__하드', 30, '2026-11-20T22:00:00.000Z')
    ])
  ]
  const current = [clear('루시드__하드', 30, '2026-11-26T22:00:00.000Z')]

  it('결산 기록 + 이번 주 처치, 많이 번 순', () => {
    expect(buildBossIncomeRanking(history, '2026-11-26', current, null)).toEqual([
      {
        bossKey: '검은 마법사__하드',
        name: '검은 마법사',
        difficulty: '하드',
        clears: 2,
        income: 200,
        lastClearedAt: '2026-11-19T22:00:00.000Z'
      },
      {
        bossKey: '루시드__하드',
        name: '루시드',
        difficulty: '하드',
        clears: 2,
        income: 60,
        lastClearedAt: '2026-11-26T22:00:00.000Z'
      }
    ])
  })

  it('기간을 고르면 그 주부터, 이번 주가 결산되어 있으면 두 번 세지 않는다', () => {
    const from = rankFromWeekKey(now, 2)
    expect(from).toBe('2026-11-19')
    expect(
      buildBossIncomeRanking(history, '2026-11-26', current, from).map((row) => [
        row.bossKey,
        row.income
      ])
    ).toEqual([
      ['검은 마법사__하드', 100],
      ['루시드__하드', 60]
    ])
    const settled = [...history, record('2026-11-26', current)]
    expect(
      buildBossIncomeRanking(settled, '2026-11-26', current, null).find(
        (row) => row.bossKey === '루시드__하드'
      )?.clears
    ).toBe(2)
    expect(rankFromWeekKey(now, null)).toBeNull()
  })
})
