import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildResetNotices,
  detectResetCrossing,
  isNeverReset,
  resetNoticeTimeLabel,
  resetNoticeTitle
} from './resetNotice'
import { resetResetNotice, useResetNoticeStore } from '../stores/resetNoticeStore'

/** KST 시각 → epoch ms (2026-11-26은 목요일) */
const kst = (iso: string): number => new Date(`${iso}+09:00`).getTime()
const notices = (): ReturnType<typeof useResetNoticeStore.getState>['notices'] =>
  useResetNoticeStore.getState().notices

describe('detectResetCrossing', () => {
  it('KST 자정을 넘으면 일간 초기화', () => {
    expect(detectResetCrossing(kst('2026-11-25T23:59:50'), kst('2026-11-26T00:00:05'))).toEqual({
      daily: true,
      monthly: false
    })
  })

  it('매월 1일 0시를 넘으면 일간·월간 초기화', () => {
    expect(detectResetCrossing(kst('2026-11-30T23:59:50'), kst('2026-12-01T00:00:05'))).toEqual({
      daily: true,
      monthly: true
    })
  })

  it('같은 날 안이거나 시각이 거꾸로 가면 초기화 아님', () => {
    const none = { daily: false, monthly: false }
    expect(detectResetCrossing(kst('2026-11-25T01:00:00'), kst('2026-11-25T23:00:00'))).toEqual(
      none
    )
    expect(detectResetCrossing(kst('2026-11-26T00:00:05'), kst('2026-11-25T23:00:00'))).toEqual(
      none
    )
  })
})

describe('buildResetNotices', () => {
  it('일간 초기화는 그날 00:00 KST로 알린다', () => {
    const built = buildResetNotices({ daily: true, monthly: false }, kst('2026-11-26T09:30:00'))
    expect(built).toEqual([
      { kind: 'daily', key: '2026-11-26', resetAt: kst('2026-11-26T00:00:00') }
    ])
    expect(resetNoticeTitle('daily')).toBe('일간 초기화')
    expect(resetNoticeTimeLabel(built[0])).toBe('11월 26일 (목) 00:00')
  })

  it('매월 1일에는 일간·월간을 따로 만든다', () => {
    const built = buildResetNotices({ daily: true, monthly: true }, kst('2026-12-01T00:00:01'))
    expect(built.map((n) => [n.kind, n.key])).toEqual([
      ['daily', '2026-12-01'],
      ['monthly', '2026-12']
    ])
    expect(resetNoticeTitle('monthly')).toBe('월간 초기화')
    expect(resetNoticeTimeLabel(built[1])).toBe('12월 1일 (화) 00:00')
  })

  it('월 중간에 앱을 켜도 월간 초기화 시각은 그달 1일이다', () => {
    const [monthly] = buildResetNotices({ daily: false, monthly: true }, kst('2026-12-15T10:00:00'))
    expect(resetNoticeTimeLabel(monthly)).toBe('12월 1일 (화) 00:00')
  })

  it('초기화가 없으면 만들지 않는다', () => {
    expect(buildResetNotices({ daily: false, monthly: false }, kst('2026-11-26T00:00:01'))).toEqual(
      []
    )
  })
})

describe('isNeverReset', () => {
  it('기본 초기화 시각이면 처음이다', () => {
    expect(isNeverReset({ lastDailyReset: '2000-01-01T00:00:00.000Z' })).toBe(true)
    expect(isNeverReset({ lastDailyReset: '2026-11-25T00:00:00.000Z' })).toBe(false)
  })
})

describe('useResetNoticeStore', () => {
  beforeEach(() => resetResetNotice())

  it('매월 1일에는 일간·월간 알림이 따로 뜬다', () => {
    useResetNoticeStore
      .getState()
      .announce({ daily: true, monthly: true }, kst('2026-12-01T00:00:01'))
    expect(notices().daily?.key).toBe('2026-12-01')
    expect(notices().monthly?.key).toBe('2026-12')
  })

  it('하나를 닫아도 다른 하나는 남는다', () => {
    const { announce, dismiss } = useResetNoticeStore.getState()
    announce({ daily: true, monthly: true }, kst('2026-12-01T00:00:01'))
    dismiss('daily')
    expect(notices().daily).toBe(null)
    expect(notices().monthly?.key).toBe('2026-12')
  })

  it('같은 초기화를 여러 번 알려도 하나만 뜨고, 일간이 먼저 와도 월간은 뒤에 붙는다', () => {
    const { announce } = useResetNoticeStore.getState()
    announce({ daily: true, monthly: false }, kst('2026-12-01T00:00:01'))
    const daily = notices().daily
    announce({ daily: true, monthly: true }, kst('2026-12-01T00:00:10'))
    expect(notices().daily).toBe(daily)
    expect(notices().monthly?.key).toBe('2026-12')
  })

  it('닫은 알림은 같은 날·달에 다시 띄우지 않고, 다음 초기화는 띄운다', () => {
    const { announce, dismiss } = useResetNoticeStore.getState()
    announce({ daily: true, monthly: true }, kst('2026-12-01T00:00:01'))
    dismiss('daily')
    dismiss('monthly')
    announce({ daily: true, monthly: true }, kst('2026-12-01T00:00:10'))
    expect(notices()).toEqual({ daily: null, monthly: null })

    announce({ daily: true, monthly: false }, kst('2026-12-02T00:00:01'))
    expect(notices().daily?.key).toBe('2026-12-02')
    expect(notices().monthly).toBe(null)
  })
})

describe('useResetNoticeStore.preview', () => {
  beforeEach(() => resetResetNotice())

  it('닫은 날에도 띄우고, 닫아도 실제 알림의 닫은 기록을 남기지 않는다', () => {
    const { announce, preview, dismiss } = useResetNoticeStore.getState()
    announce({ daily: true, monthly: false }, kst('2026-11-26T00:00:01'))
    dismiss('daily')

    preview('daily', kst('2026-11-26T10:00:00'))
    expect(notices().daily).toMatchObject({ key: '2026-11-26', preview: true })
    preview('monthly', kst('2026-11-26T10:00:00'))
    dismiss('daily')
    dismiss('monthly')
    expect(useResetNoticeStore.getState().dismissed).toEqual({
      daily: '2026-11-26',
      monthly: null
    })
  })

  it('테스트 알림이 떠 있을 때 같은 초기화가 오면 실제 알림으로 바꾼다', () => {
    const { announce, preview } = useResetNoticeStore.getState()
    preview('monthly', kst('2026-12-01T10:00:00'))
    announce({ daily: true, monthly: true }, kst('2026-12-01T10:00:05'))
    expect(notices().monthly).toEqual({
      kind: 'monthly',
      key: '2026-12',
      resetAt: kst('2026-12-01T00:00:00')
    })
  })
})
