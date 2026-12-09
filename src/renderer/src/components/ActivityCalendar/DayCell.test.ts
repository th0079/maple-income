import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DayActivitySummary, DayCharacterSummary } from '../../utils/calendarData'
import { DayCell } from './DayCell'
import {
  characterColumnsThatFit,
  characterRowsThatFit,
  visibleCharacterCount
} from './dayCellLayout'

/* 달력 날짜 칸: 캐릭터는 3칸 × 2줄 안에 맞춘다 (테스트 환경이 node라 정적 렌더링 문자열을 본다) */

const character = (index: number): DayCharacterSummary => ({
  id: `c${index}`,
  name: `캐릭${index}`,
  avatarUrl: null,
  bossCount: 1,
  dropCount: 0,
  ledgerCount: 0
})

function dayWith(count: number): DayActivitySummary {
  return {
    dateKey: '2026-11-20',
    year: 2026,
    month: 11,
    day: 20,
    dayOfWeek: 5,
    isCurrentMonth: true,
    isToday: false,
    items: [],
    activeCharacters: Array.from({ length: count }, (_, index) => character(index + 1)),
    bossCount: count,
    dropCount: 0,
    ledgerCount: 0,
    bossIncome: 0,
    dropIncome: 0,
    ledgerIncome: 0,
    totalIncome: 0
  }
}

const render = (count: number): string =>
  renderToStaticMarkup(
    createElement(DayCell, { day: dayWith(count), isSelected: false, onClick: () => {} })
  )

/** 그린 캐릭터 아바타 수 (툴팁이 `이름 (보스 …`로 시작하는 칸) */
const avatarCount = (html: string): number => (html.match(/title="캐릭\d+ \(보스/g) ?? []).length

describe('달력 날짜 칸 캐릭터', () => {
  it('6명까지는 모두 그리고 +N을 두지 않는다', () => {
    const html = render(6)
    expect(avatarCount(html)).toBe(6)
    expect(html).not.toContain('data-day-more-characters')
  })

  it('6명을 넘으면 5명과 +N을 그려 6칸(2줄) 안에 맞추고, +N 툴팁에 가려진 캐릭터 이름을 적는다', () => {
    const html = render(8)
    expect(avatarCount(html)).toBe(5)
    expect(html).toContain('data-day-more-characters')
    expect(html).toContain('>+3<')
    expect(html).toContain('title="캐릭6, 캐릭7, 캐릭8"')
  })

  it('7명이면 +2', () => {
    const html = render(7)
    expect(avatarCount(html)).toBe(5)
    expect(html).toContain('>+2<')
  })
})

describe('칸 크기에 맞춘 캐릭터 줄·칸 수', () => {
  it('들어가는 줄 수: (높이 + 줄 간격) ÷ (줄 높이 + 줄 간격), 가장 작은 칸에 들어가는 2줄 밑으로는 줄이지 않는다', () => {
    // 줄 높이 42px, 간격 6px
    expect(characterRowsThatFit(90, 42, 6)).toBe(2)
    expect(characterRowsThatFit(137, 42, 6)).toBe(2)
    expect(characterRowsThatFit(138, 42, 6)).toBe(3)
    expect(characterRowsThatFit(200, 42, 6)).toBe(4)
    expect(characterRowsThatFit(30, 42, 6)).toBe(2)
    expect(characterRowsThatFit(82, 40, 6)).toBe(2)
    // 아직 재지 못했으면 기본 2줄
    expect(characterRowsThatFit(0, 42, 6)).toBe(2)
    expect(characterRowsThatFit(100, 0, 6)).toBe(2)
  })

  it('그릴 캐릭터 수: 칸에 다 들어가면 모두, 넘치면 마지막 칸을 +N으로', () => {
    expect(visibleCharacterCount(6, 2)).toBe(6)
    expect(visibleCharacterCount(7, 2)).toBe(5)
    expect(visibleCharacterCount(9, 3)).toBe(9)
    expect(visibleCharacterCount(12, 3)).toBe(8)
    expect(visibleCharacterCount(12, 4)).toBe(12)
    expect(visibleCharacterCount(4, 1)).toBe(2)
    // 한 줄 칸 수까지 넣으면 (줄 × 칸)
    expect(visibleCharacterCount(10, 2, 5)).toBe(10)
    expect(visibleCharacterCount(12, 2, 5)).toBe(9)
    expect(visibleCharacterCount(20, 3, 6)).toBe(17)
  })

  it('한 줄 칸 수: (폭 + 칸 간격) ÷ (캐릭터 폭 + 칸 간격), 가장 작은 칸의 3칸 밑으로는 줄이지 않는다', () => {
    // 캐릭터 폭 30px, 간격 8px
    expect(characterColumnsThatFit(124, 30, 8)).toBe(3)
    expect(characterColumnsThatFit(143, 30, 8)).toBe(3)
    expect(characterColumnsThatFit(144, 30, 8)).toBe(4)
    expect(characterColumnsThatFit(204, 30, 8)).toBe(5)
    expect(characterColumnsThatFit(60, 30, 8)).toBe(3)
    // 아직 재지 못했으면 기본 3칸
    expect(characterColumnsThatFit(0, 30, 8)).toBe(3)
    expect(characterColumnsThatFit(200, 0, 8)).toBe(3)
  })
})
