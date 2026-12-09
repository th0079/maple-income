import { describe, expect, it } from 'vitest'
import type { BossPartyMemo } from '@shared/types'
import {
  buildBossPartyReminderMessage,
  dueBossPartyReminders,
  minutesUntilStart,
  nextBossParty,
  partyStartDayLabel
} from './bossPartyReminder'

function party(overrides: Partial<BossPartyMemo>): BossPartyMemo {
  return {
    id: 'party-1',
    title: '익스 검마 고정팟',
    bossKey: '검은 마법사__익스트림',
    bossName: '검은 마법사',
    difficulty: '익스트림',
    members: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides
  }
}

/** KST 시각 → epoch ms (2026-11-26은 목요일) */
const kst = (iso: string): number => new Date(`${iso}+09:00`).getTime()

describe('dueBossPartyReminders', () => {
  it('시작 10분 전부터 시작 직전까지만 알린다', () => {
    const parties = [party({ dayOfWeek: '목', time: '21:00' })]
    expect(dueBossPartyReminders(parties, kst('2026-11-26T20:49:59'))).toEqual([])
    const due = dueBossPartyReminders(parties, kst('2026-11-26T20:50:00'))
    expect(due).toHaveLength(1)
    expect(due[0]).toMatchObject({
      partyId: 'party-1',
      title: '익스 검마 고정팟',
      time: '21:00',
      startAt: kst('2026-11-26T21:00:00')
    })
    expect(dueBossPartyReminders(parties, kst('2026-11-26T20:59:59'))).toHaveLength(1)
    expect(dueBossPartyReminders(parties, kst('2026-11-26T21:00:00'))).toEqual([])
  })

  it('요일이 다르면 알리지 않고, 요일이 없으면 매일 알린다', () => {
    const now = kst('2026-11-27T20:55:00') // 금요일
    expect(dueBossPartyReminders([party({ dayOfWeek: '목', time: '21:00' })], now)).toEqual([])
    expect(dueBossPartyReminders([party({ time: '21:00' })], now)).toHaveLength(1)
  })

  it('자정을 넘는 파티는 다음 날 요일 기준으로 알린다', () => {
    const now = kst('2026-11-25T23:55:00') // 수요일 밤
    const due = dueBossPartyReminders([party({ dayOfWeek: '목', time: '00:03' })], now)
    expect(due.map((r) => r.startAt)).toEqual([kst('2026-11-26T00:03:00')])
    expect(dueBossPartyReminders([party({ dayOfWeek: '수', time: '00:03' })], now)).toEqual([])
  })

  it('시각이 없거나 잘못된 파티는 건너뛰고, 이름이 비면 보스 이름을 쓴다', () => {
    const now = kst('2026-11-26T20:55:00')
    const due = dueBossPartyReminders(
      [
        party({ id: 'no-time' }),
        party({ id: 'bad', time: '25:00' }),
        party({ id: 'late', title: ' ', time: '21:05' }),
        party({ id: 'early', time: '21:00' })
      ],
      now
    )
    expect(due.map((r) => r.partyId)).toEqual(['early', 'late'])
    expect(due[1].title).toBe('검은 마법사')
    expect(due[0].key).not.toBe(due[1].key)
  })

  it('같은 파티라도 날마다 다른 키를 준다', () => {
    const parties = [party({ time: '21:00' })]
    const first = dueBossPartyReminders(parties, kst('2026-11-26T20:55:00'))[0]
    const next = dueBossPartyReminders(parties, kst('2026-11-27T20:55:00'))[0]
    expect(first.key).not.toBe(next.key)
  })
})

describe('minutesUntilStart', () => {
  it('남은 분을 올림하고 최소 1분으로 둔다', () => {
    const start = kst('2026-11-26T21:00:00')
    expect(minutesUntilStart(start, kst('2026-11-26T20:50:00'))).toBe(10)
    expect(minutesUntilStart(start, kst('2026-11-26T20:55:30'))).toBe(5)
    expect(minutesUntilStart(start, kst('2026-11-26T20:59:59'))).toBe(1)
  })
})

describe('여러 요일·알림 시점', () => {
  it('고른 요일마다 알리고, 알림 시점(분)을 바꿀 수 있다', () => {
    const parties = [party({ daysOfWeek: ['목', '일'], dayOfWeek: '목', time: '21:00' })]
    expect(dueBossPartyReminders(parties, kst('2026-11-29T20:55:00'))).toHaveLength(1) // 일요일
    expect(dueBossPartyReminders(parties, kst('2026-11-28T20:55:00'))).toEqual([]) // 토요일
    const thirty = 30 * 60_000
    expect(dueBossPartyReminders(parties, kst('2026-11-26T20:31:00'), thirty)).toHaveLength(1)
    expect(dueBossPartyReminders(parties, kst('2026-11-26T20:31:00'))).toEqual([])
  })
})

describe('nextBossParty', () => {
  it('7일 안에 가장 먼저 시작하는 회차를 고른다 (시각 없는 파티는 뺀다)', () => {
    const parties = [
      party({ id: 'sun', title: '일요팟', daysOfWeek: ['일'], time: '20:00' }),
      party({ id: 'fri', title: '금요팟', dayOfWeek: '금', time: '22:30' }),
      party({ id: 'no-time', title: '시각 없음', dayOfWeek: '목' })
    ]
    const now = kst('2026-11-26T21:00:00') // 목요일
    expect(nextBossParty(parties, now)).toMatchObject({
      partyId: 'fri',
      startAt: kst('2026-11-27T22:30:00')
    })
    // 오늘 이미 지난 시각이면 다음 주 같은 요일
    expect(nextBossParty([party({ dayOfWeek: '목', time: '20:00' })], now)?.startAt).toBe(
      kst('2026-12-03T20:00:00')
    )
    expect(nextBossParty([party({ id: 'no-time' })], now)).toBeNull()
  })

  it('시작 날은 오늘·내일, 그 뒤는 요일로 적는다', () => {
    const now = kst('2026-11-26T21:00:00')
    expect(partyStartDayLabel(kst('2026-11-26T23:00:00'), now)).toBe('오늘')
    expect(partyStartDayLabel(kst('2026-11-27T00:30:00'), now)).toBe('내일')
    expect(partyStartDayLabel(kst('2026-11-29T20:00:00'), now)).toBe('일')
  })
})

describe('buildBossPartyReminderMessage', () => {
  it('파티 이름·시작 시각·남은 분·보스를 담는다', () => {
    const [reminder] = dueBossPartyReminders([party({ time: '21:00' })], kst('2026-11-26T20:52:00'))
    expect(buildBossPartyReminderMessage(reminder, kst('2026-11-26T20:52:00'))).toEqual({
      title: '익스 검마 고정팟',
      body: '21:00 · 8분 후 시작',
      detail: '검은 마법사 익스트림'
    })
  })
})
