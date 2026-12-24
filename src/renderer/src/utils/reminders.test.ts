import { describe, expect, it } from 'vitest'
import type { Character, CharacterBossEntry } from '@shared/types'
import type { ReminderSchedule } from '@shared/desktopPreferences'
import {
  buildBossReminderMessage,
  buildCustomReminderMessage,
  countRemainingWeeklyBosses,
  formatTimeUntilWeeklyReset,
  getDueReminders,
  getLatestOccurrence
} from './reminders'

// KST 2026-10-14(수) 21:00 = UTC 12:00 · 다음 주간 초기화 2026-10-15(목) 00:00 KST
const WED_21 = new Date('2026-10-14T12:00:00.000Z')
const at = (iso: string): Date => new Date(iso)
const OLD = '2026-01-01T00:00:00.000Z'

const schedule = (overrides: Partial<ReminderSchedule> = {}): ReminderSchedule => ({
  id: 'r1',
  kind: 'bosses',
  enabled: true,
  days: [3],
  hour: 21,
  minute: 0,
  message: '',
  updatedAt: OLD,
  ...overrides
})

const entry = (bossKey: string, clearedAt: string | null = null): CharacterBossEntry => ({
  bossKey,
  partySize: 1,
  isCleared: clearedAt !== null,
  clearedAt,
  clearState: clearedAt ? 'cleared' : 'pending'
})

const character = (id: string, bosses: CharacterBossEntry[]): Character => ({
  id,
  name: id,
  ocid: null,
  worldName: null,
  className: null,
  level: null,
  avatarUrl: null,
  guildName: null,
  bosses
})

describe('알림 시각 (KST)', () => {
  it('고른 요일 중 지금과 같거나 앞선 가장 최근 시각', () => {
    expect(getLatestOccurrence(schedule(), WED_21)).toEqual(WED_21)
    // 수 20:59 KST면 지난주 수요일 21시
    expect(getLatestOccurrence(schedule(), at('2026-10-14T11:59:00.000Z'))).toEqual(
      at('2026-10-07T12:00:00.000Z')
    )
    // 월·금 09:30 → 수요일 21시 기준 가장 최근은 월요일 09:30 KST
    expect(getLatestOccurrence(schedule({ days: [1, 5], hour: 9, minute: 30 }), WED_21)).toEqual(
      at('2026-10-12T00:30:00.000Z')
    )
  })
})

describe('getDueReminders', () => {
  it('알림 시각부터 3시간 안에, 회차마다 한 번만', () => {
    const due = getDueReminders([schedule()], {}, WED_21)
    expect(due.map((d) => d.occurrence)).toEqual([WED_21])
    expect(getDueReminders([schedule()], { r1: WED_21.toISOString() }, WED_21)).toEqual([])
    // 3시간이 지나면 늦게 켜도 알리지 않는다 (직접 입력, 목 00:01 KST)
    const custom = schedule({ kind: 'custom', message: '우르스' })
    expect(getDueReminders([custom], {}, at('2026-10-14T15:01:00.000Z'))).toEqual([])
    expect(getDueReminders([custom], {}, at('2026-10-14T14:59:00.000Z'))).toHaveLength(1)
  })

  it('남은 보스 알림은 그 사이 주간 초기화가 지났으면 알리지 않는다', () => {
    // 수 23:00 알림, 목 00:30에 확인
    const late = schedule({ hour: 23 })
    expect(getDueReminders([late], {}, at('2026-10-14T15:30:00.000Z'))).toEqual([])
    expect(
      getDueReminders(
        [{ ...late, kind: 'custom', message: 'x' }],
        {},
        at('2026-10-14T15:30:00.000Z')
      )
    ).toHaveLength(1)
  })

  it('꺼진 알림·문구 없는 직접 입력·바꾸기 전의 회차는 알리지 않는다', () => {
    expect(getDueReminders([schedule({ enabled: false })], {}, WED_21)).toEqual([])
    expect(getDueReminders([schedule({ kind: 'custom' })], {}, WED_21)).toEqual([])
    expect(
      getDueReminders(
        [schedule({ updatedAt: '2026-10-14T12:30:00.000Z' })],
        {},
        at('2026-10-14T13:00:00.000Z')
      )
    ).toEqual([])
  })
})

describe('남은 보스', () => {
  it('이번 주에 잡지 않은 주간·시즌 보스만 센다 (월간은 빼고, 카오스 자쿰은 주간)', () => {
    const characters = [
      character('a', [
        entry('스우__하드'),
        entry('메이린__노멀'),
        entry('검은 마법사__하드'),
        entry('자쿰__카오스', '2026-10-12T01:00:00.000Z')
      ]),
      character('b', [entry('스우__하드', '2026-10-10T01:00:00.000Z')]),
      // 지난주 처치는 이번 주 처치가 아니다
      character('c', [entry('스우__하드', '2026-10-06T01:00:00.000Z')])
    ]
    expect(countRemainingWeeklyBosses(characters, WED_21)).toEqual({
      characterCount: 2,
      bossCount: 3,
      totalCount: 5,
      clearedCount: 2,
      characters: [
        { name: 'a', remaining: 2 },
        { name: 'c', remaining: 1 }
      ]
    })
  })

  it('주간 초기화까지 남은 시간은 일·시간·분으로 (시간 단위로 올리지 않는다)', () => {
    // 수 19:30 KST → 4시간 30분 (예전에는 5시간으로 보였다)
    expect(formatTimeUntilWeeklyReset(at('2026-10-14T10:30:00.000Z'))).toBe('4시간 30분')
    // 월 21:15 KST → 2일 2시간 45분
    expect(formatTimeUntilWeeklyReset(at('2026-10-12T12:15:00.000Z'))).toBe('2일 2시간 45분')
    // 수 23:59:50 KST → 1분 (0분이 되지 않게)
    expect(formatTimeUntilWeeklyReset(at('2026-10-14T14:59:50.000Z'))).toBe('1분')
  })

  it('제때 띄우면 알림 시각 기준, 늦게 띄우면 지금 기준으로 남은 시간을 센다', () => {
    const remainingOne = {
      characterCount: 1,
      bossCount: 1,
      totalCount: 1,
      clearedCount: 0,
      characters: [{ name: 'a', remaining: 1 }]
    }
    const occurrence = at('2026-10-14T10:30:00.000Z')
    // 1분 확인 주기로 19:30:40에 확인돼도 4시간 30분
    expect(
      buildBossReminderMessage(remainingOne, at('2026-10-14T10:30:40.000Z'), occurrence)?.title
    ).toBe('주간 초기화 4시간 30분 전')
    // 앱을 2시간 늦게 켰으면 지금 기준 2시간 30분
    expect(
      buildBossReminderMessage(remainingOne, at('2026-10-14T12:30:00.000Z'), occurrence)?.title
    ).toBe('주간 초기화 2시간 30분 전')
  })

  it('주간 초기화까지 남은 시간은 일·시간으로, 남은 보스가 없으면 알리지 않는다', () => {
    expect(formatTimeUntilWeeklyReset(WED_21)).toBe('3시간')
    // 월 21:00 KST → 2일 3시간
    expect(formatTimeUntilWeeklyReset(at('2026-10-12T12:00:00.000Z'))).toBe('2일 3시간')
    // 목 00:00 KST 정각 → 7일
    expect(formatTimeUntilWeeklyReset(at('2026-10-14T15:00:00.000Z'))).toBe('7일')
    const remaining = {
      characterCount: 4,
      bossCount: 12,
      totalCount: 57,
      clearedCount: 45,
      characters: [
        { name: '히어로', remaining: 5 },
        { name: '보마', remaining: 4 },
        { name: '비숍', remaining: 2 },
        { name: '나로', remaining: 1 }
      ]
    }
    expect(buildBossReminderMessage(remaining, WED_21)).toEqual({
      title: '주간 초기화 3시간 전',
      body: '보스 남은 캐릭터 4명 · 12마리',
      detail: '히어로 5마리 · 보마 4마리 외 2명',
      progress: { title: '이번 주 보스', value: 45 / 57, valueLabel: '45/57', status: '78%' }
    })
    expect(
      buildBossReminderMessage(
        { characterCount: 0, bossCount: 0, totalCount: 10, clearedCount: 10, characters: [] },
        WED_21
      )
    ).toBeNull()
  })

  it('직접 쓴 문구 알림은 맨 아래에 알림 시각', () => {
    expect(buildCustomReminderMessage({ message: '우르스 가기', hour: 9, minute: 5 })).toEqual({
      title: '우르스 가기',
      body: '',
      attribution: '09:05'
    })
  })
})
