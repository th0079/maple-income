import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { BossPartyMemo } from '@shared/types'
import { dueBossPartyReminders } from '../../utils/bossPartyReminder'
import { BossPartyReminderView } from './BossPartyReminderBanner'

function party(id: string, title: string, time: string): BossPartyMemo {
  return {
    id,
    title,
    bossKey: '검은 마법사__익스트림',
    bossName: '검은 마법사',
    difficulty: '익스트림',
    time,
    members: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z'
  }
}

const nowMs = new Date('2026-11-26T20:54:30+09:00').getTime()

const render = (parties: BossPartyMemo[]): string =>
  renderToStaticMarkup(
    createElement(BossPartyReminderView, {
      reminders: dueBossPartyReminders(parties, nowMs),
      nowMs,
      onOpen: () => {},
      onDismiss: () => {}
    })
  )

describe('보스 파티 시작 알림', () => {
  it('10분 안에 시작하는 파티만 이름·시각·남은 분과 [보기]를 보여 준다', () => {
    const html = render([
      party('soon', '익스 검마 고정팟', '21:00'),
      party('later', '카칼 3인팟', '21:30')
    ])
    expect(html).toContain('익스 검마 고정팟')
    expect(html).toContain('21:00 · 6분 후 시작')
    expect(html).toContain('보기')
    expect(html).not.toContain('카칼 3인팟')
  })

  it('알릴 파티가 없으면 아무것도 그리지 않는다', () => {
    expect(render([])).toBe('')
  })
})
