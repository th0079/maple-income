import { describe, expect, it } from 'vitest'
import {
  BUFF_INTERVAL_MS,
  DEFAULT_ALARM_VOLUME,
  INITIAL_ALARMS,
  alarmCycle,
  alarmRemainingMs,
  clampMinutesInput,
  clampSecondsInput,
  clampVolume,
  customIntervalMs,
  formatCountdown,
  parseAlarmsState
} from './alarmSchedule'
import { volumeToGain } from './alarmSound'

describe('customIntervalMs', () => {
  it('분·초를 합친 간격을 돌려준다', () => {
    expect(customIntervalMs('1', '0')).toBe(60_000)
    expect(customIntervalMs('1', '30')).toBe(90_000)
    expect(customIntervalMs('', '45')).toBe(45_000)
  })

  it('5초보다 짧으면 0 (켤 수 없음)', () => {
    expect(customIntervalMs('0', '4')).toBe(0)
    expect(customIntervalMs('', '')).toBe(0)
    expect(customIntervalMs('0', '5')).toBe(5_000)
  })
})

describe('입력 정리', () => {
  it('분은 숫자만 남기고 180분까지', () => {
    expect(clampMinutesInput('1a2')).toBe('12')
    expect(clampMinutesInput('999')).toBe('180')
    expect(clampMinutesInput('')).toBe('')
  })

  it('초는 59초까지', () => {
    expect(clampSecondsInput('75')).toBe('59')
    expect(clampSecondsInput('07')).toBe('7')
  })
})

describe('alarmCycle / alarmRemainingMs', () => {
  const start = 1_000_000

  it('켠 직후에는 0번째 주기, 한 주기를 다 남긴다', () => {
    expect(alarmCycle(start, BUFF_INTERVAL_MS, start)).toBe(0)
    expect(alarmRemainingMs(start, BUFF_INTERVAL_MS, start)).toBe(BUFF_INTERVAL_MS)
  })

  it('간격마다 주기가 하나씩 늘고 남은 시간은 다시 한 주기가 된다', () => {
    expect(alarmCycle(start, 90_000, start + 89_999)).toBe(0)
    expect(alarmRemainingMs(start, 90_000, start + 89_999)).toBe(1)
    expect(alarmCycle(start, 90_000, start + 90_000)).toBe(1)
    expect(alarmRemainingMs(start, 90_000, start + 90_000)).toBe(90_000)
    expect(alarmCycle(start, 90_000, start + 270_500)).toBe(3)
  })

  it('시계가 켠 시각보다 앞서 있어도 음수가 되지 않는다', () => {
    expect(alarmCycle(start, 60_000, start - 5_000)).toBe(0)
    expect(alarmRemainingMs(start, 60_000, start - 5_000)).toBe(60_000)
  })

  it('간격이 0이면 0', () => {
    expect(alarmCycle(start, 0, start + 10_000)).toBe(0)
    expect(alarmRemainingMs(start, 0, start + 10_000)).toBe(0)
  })
})

describe('formatCountdown', () => {
  it('초 단위로 올려 분:초로 보여 준다', () => {
    expect(formatCountdown(BUFF_INTERVAL_MS)).toBe('30:00')
    expect(formatCountdown(90_000)).toBe('1:30')
    expect(formatCountdown(1)).toBe('0:01')
    expect(formatCountdown(0)).toBe('0:00')
  })

  it('1시간 이상이면 시:분:초', () => {
    expect(formatCountdown(3 * 3600_000)).toBe('3:00:00')
    expect(formatCountdown(3600_000 + 61_000)).toBe('1:01:01')
  })
})

describe('parseAlarmsState', () => {
  it('없거나 깨진 값이면 기본값', () => {
    expect(parseAlarmsState(null)).toEqual(INITIAL_ALARMS)
    expect(parseAlarmsState('{oops')).toEqual(INITIAL_ALARMS)
  })

  it('저장된 상태를 되살린다', () => {
    const state = {
      buffStartedAt: 123,
      customStartedAt: 456,
      customMinutes: '1',
      customSeconds: '30',
      volume: 40
    }
    expect(parseAlarmsState(JSON.stringify(state))).toEqual(state)
  })

  it('소리 크기가 없던 예전 저장값은 기본 크기, 범위를 넘으면 0~100으로', () => {
    expect(parseAlarmsState(JSON.stringify({ customMinutes: '1' })).volume).toBe(
      DEFAULT_ALARM_VOLUME
    )
    expect(parseAlarmsState(JSON.stringify({ volume: 250 })).volume).toBe(100)
    expect(parseAlarmsState(JSON.stringify({ volume: -3 })).volume).toBe(0)
    expect(parseAlarmsState(JSON.stringify({ volume: 'x' })).volume).toBe(DEFAULT_ALARM_VOLUME)
    expect(clampVolume('35.4')).toBe(35)
  })

  it('잘못된 시각·범위를 넘는 간격은 바로잡는다', () => {
    expect(
      parseAlarmsState(
        JSON.stringify({
          buffStartedAt: 'x',
          customStartedAt: -1,
          customMinutes: '500',
          customSeconds: '99'
        })
      )
    ).toEqual({
      buffStartedAt: null,
      customStartedAt: null,
      customMinutes: '180',
      customSeconds: '59',
      volume: DEFAULT_ALARM_VOLUME
    })
  })

  it('켤 수 없는 간격으로 저장돼 있으면 원하는 간격 알람은 꺼진 상태로', () => {
    expect(
      parseAlarmsState(
        JSON.stringify({ customStartedAt: 456, customMinutes: '0', customSeconds: '2' })
      ).customStartedAt
    ).toBeNull()
  })
})

describe('알람 소리 크기 → 음량', () => {
  it('0%는 소리 없음, 100%는 최대, 기본 70%는 예전 고정 음량(0.3)과 거의 같다', () => {
    expect(volumeToGain(0)).toBe(0)
    expect(volumeToGain(100)).toBeCloseTo(0.6)
    expect(volumeToGain(DEFAULT_ALARM_VOLUME)).toBeCloseTo(0.294, 3)
  })

  it('작은 소리 쪽은 더 잘게 줄어든다 (제곱)', () => {
    expect(volumeToGain(50)).toBeCloseTo(0.15)
    expect(volumeToGain(150)).toBeCloseTo(0.6)
    expect(volumeToGain(-10)).toBe(0)
  })
})
