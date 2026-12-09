import { describe, expect, it } from 'vitest'
import { MANUAL_GROUPS, MANUAL_SECTIONS } from './userManualContent'

describe('사용설명서 내용', () => {
  it('구역 id가 겹치지 않고 모든 묶음에 내용이 있다', () => {
    const ids = MANUAL_SECTIONS.map((section) => section.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const group of MANUAL_GROUPS) {
      expect(MANUAL_SECTIONS.some((section) => section.group === group)).toBe(true)
    }
  })

  it('빈 설명이 없고 강조 표시(`)가 짝이 맞는다', () => {
    for (const section of MANUAL_SECTIONS) {
      expect(section.summary.trim()).not.toBe('')
      expect(section.items.length).toBeGreaterThan(0)
      const texts = [
        section.summary,
        ...section.items.flatMap((item) => [item.title ?? '', item.body]),
        ...(section.tips ?? [])
      ]
      for (const text of texts) {
        expect(text.split('`').length % 2, `${section.id}: ${text}`).toBe(1)
      }
      for (const item of section.items) expect(item.body.trim()).not.toBe('')
    }
  })

  it('사이드바의 모든 화면을 설명한다', () => {
    const pages = new Set(MANUAL_SECTIONS.map((section) => section.page).filter(Boolean))
    expect([...pages].sort()).toEqual(
      [
        'boss',
        'calendar',
        'character-history',
        'dashboard',
        'drop-settings',
        'enhance-history',
        'equipment',
        'events',
        'homework',
        'income',
        'ledger',
        'notes',
        'potion-session',
        'spec'
      ].sort()
    )
  })
})
