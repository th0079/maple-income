import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BOSS_PARTY_REMINDER,
  DEFAULT_REMINDERS,
  DEFAULT_SUNDAY_MAPLE_NOTICE,
  MAX_REMINDERS,
  parseDesktopPreferencesFile,
  parseDesktopPreferencesPatch,
  parseReminderMessage,
  parseReminders
} from './desktopPreferences'

const reminder = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'r1',
  kind: 'custom',
  enabled: true,
  days: [1, 3],
  hour: 9,
  minute: 30,
  message: '우르스',
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...overrides
})

describe('desktopPreferences', () => {
  it('파일이 없으면 트레이 끔 · 수요일 21시 남은 보스 알림 하나', () => {
    expect(parseDesktopPreferencesFile(null)).toEqual({
      closeToTray: false,
      autoRefreshMinutes: 30,
      bossCheckMinutes: 5,
      reminders: DEFAULT_REMINDERS,
      bossPartyReminder: DEFAULT_BOSS_PARTY_REMINDER,
      sundayMapleNotice: DEFAULT_SUNDAY_MAPLE_NOTICE,
      reminderNotified: {}
    })
    expect(DEFAULT_REMINDERS[0]).toMatchObject({ kind: 'bosses', days: [3], hour: 21, minute: 0 })
  })

  it('알림을 모두 지웠으면 기본 알림으로 되돌리지 않는다', () => {
    expect(parseDesktopPreferencesFile({ reminders: [] }).reminders).toEqual([])
  })

  it('잘못된 알림·같은 id는 버리고 요일은 정렬·중복 제거, 문구는 다듬는다', () => {
    expect(
      parseReminders([
        reminder({ days: [5, 1, 1, 9], message: '  우르스  ' }),
        reminder(),
        reminder({ id: 'r2', hour: 24 }),
        reminder({ id: 'r3', days: [] }),
        reminder({ id: 'r4', kind: 'other' }),
        reminder({ id: 'r5', updatedAt: 'x' })
      ])
    ).toEqual([
      { ...reminder(), days: [1, 5] },
      { ...reminder({ id: 'r5' }), updatedAt: new Date(0).toISOString() }
    ])
  })

  it(`알림은 최대 ${MAX_REMINDERS}개`, () => {
    const many = Array.from({ length: MAX_REMINDERS + 2 }, (_, i) => reminder({ id: `r${i}` }))
    expect(parseReminders(many)).toHaveLength(MAX_REMINDERS)
  })

  it('알린 기록은 계정·알림별 문자열만 남긴다', () => {
    expect(
      parseDesktopPreferencesFile({
        reminderNotified: { a: { r1: '2026-11-04T12:00:00.000Z', r2: 1 }, b: 'x' }
      }).reminderNotified
    ).toEqual({ a: { r1: '2026-11-04T12:00:00.000Z' } })
  })

  it('자동 갱신 주기는 고를 수 있는 값만 (아니면 30분)', () => {
    expect(parseDesktopPreferencesFile({ autoRefreshMinutes: 0 }).autoRefreshMinutes).toBe(0)
    expect(parseDesktopPreferencesFile({ autoRefreshMinutes: 7 }).autoRefreshMinutes).toBe(30)
    expect(parseDesktopPreferencesPatch({ autoRefreshMinutes: 60 })).toEqual({
      autoRefreshMinutes: 60
    })
    expect(parseDesktopPreferencesPatch({ autoRefreshMinutes: 5 })).toEqual({})
  })

  it('보스 처치 확인 간격은 5분 이상 고를 수 있는 값과 끔만 (아니면 5분)', () => {
    expect(parseDesktopPreferencesFile({ bossCheckMinutes: 0 }).bossCheckMinutes).toBe(0)
    expect(parseDesktopPreferencesFile({ bossCheckMinutes: 15 }).bossCheckMinutes).toBe(15)
    expect(parseDesktopPreferencesFile({ bossCheckMinutes: 1 }).bossCheckMinutes).toBe(5)
    expect(parseDesktopPreferencesPatch({ bossCheckMinutes: 10 })).toEqual({ bossCheckMinutes: 10 })
    expect(parseDesktopPreferencesPatch({ bossCheckMinutes: 4 })).toEqual({})
  })

  it('변경 요청은 알맞은 값만 남긴다', () => {
    expect(
      parseDesktopPreferencesPatch({
        closeToTray: 'yes',
        launchAtLogin: true,
        reminders: [reminder()],
        reminderNotified: { a: {} }
      })
    ).toEqual({ launchAtLogin: true, reminders: [reminder()] })
  })

  it('보스 파티 알림은 앱 상단·Windows 알림을 켜고 10분 전이 기본, 모르는 값은 기본값', () => {
    expect(DEFAULT_BOSS_PARTY_REMINDER).toEqual({ banner: true, windows: true, leadMinutes: 10 })
    expect(
      parseDesktopPreferencesFile({
        bossPartyReminder: { banner: false, windows: 'no', leadMinutes: 30 }
      }).bossPartyReminder
    ).toEqual({ banner: false, windows: true, leadMinutes: 30 })
    expect(
      parseDesktopPreferencesFile({ bossPartyReminder: { leadMinutes: 7 } }).bossPartyReminder
        .leadMinutes
    ).toBe(10)
    expect(
      parseDesktopPreferencesPatch({ bossPartyReminder: { windows: false, leadMinutes: 5 } })
    ).toEqual({ bossPartyReminder: { banner: true, windows: false, leadMinutes: 5 } })
    expect(parseDesktopPreferencesPatch({ bossPartyReminder: 'x' })).toEqual({})
  })

  it('썬데이 메이플 공지는 켜짐이 기본, 닫은 공지 id는 양의 정수만', () => {
    expect(DEFAULT_SUNDAY_MAPLE_NOTICE).toEqual({ enabled: true, dismissedNoticeId: null })
    expect(
      parseDesktopPreferencesFile({
        sundayMapleNotice: { enabled: false, dismissedNoticeId: 1420 }
      }).sundayMapleNotice
    ).toEqual({ enabled: false, dismissedNoticeId: 1420 })
    for (const bad of [0, -3, 1.5, '1420', null]) {
      expect(
        parseDesktopPreferencesFile({ sundayMapleNotice: { dismissedNoticeId: bad } })
          .sundayMapleNotice
      ).toEqual(DEFAULT_SUNDAY_MAPLE_NOTICE)
    }
    expect(parseDesktopPreferencesPatch({ sundayMapleNotice: { dismissedNoticeId: 7 } })).toEqual({
      sundayMapleNotice: { enabled: true, dismissedNoticeId: 7 }
    })
    expect(parseDesktopPreferencesPatch({ sundayMapleNotice: true })).toEqual({})
  })

  it('알림 문구는 제목·본문이 모두 문자열일 때만', () => {
    expect(parseReminderMessage({ title: 't', body: '' })).toEqual({ title: 't', body: '' })
    expect(parseReminderMessage({ title: 't' })).toBeNull()
    expect(parseReminderMessage(null)).toBeNull()
  })
})
