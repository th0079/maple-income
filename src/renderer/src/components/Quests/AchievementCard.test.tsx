import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { collectAchievementStats, findAchievement } from '@shared/achievements'
import { AchievementCard } from './AchievementCard'

const EMPTY_STATS = collectAchievementStats({
  attendanceDays: 0,
  bestStreak: 0,
  questFullDays: 0,
  questCompleted: 0,
  accountLevel: 1,
  characters: [],
  incomeHistory: [],
  dropRecords: [],
  dropItems: [],
  ledgerEntries: [],
  potionSessionEntries: []
})

describe('업적 카드', () => {
  it('미달성 히든 업적은 이름과 조건을 숨기고 힌트만 보여 준다', () => {
    const secret = findAchievement('fun-thu-openrun-1')!
    const html = renderToStaticMarkup(
      createElement(AchievementCard, {
        achievement: secret,
        stats: EMPTY_STATS,
        unlockedAt: undefined
      })
    )
    expect(html).toContain('???')
    expect(html).toContain(secret.hint!)
    expect(html).toContain('미발견 히든 업적')
    expect(html).not.toContain(secret.name)
    expect(html).not.toContain('role="progressbar"')
  })

  it('달성한 히든 업적은 이름·조건을 공개하고 칭호 장착 단추를 보여 준다', () => {
    const secret = findAchievement('fun-thu-openrun-1')!
    const html = renderToStaticMarkup(
      createElement(AchievementCard, {
        achievement: secret,
        stats: EMPTY_STATS,
        unlockedAt: '2026-10-27T03:00:00.000Z',
        isEquippedTitle: true,
        onToggleTitle: () => {}
      })
    )
    expect(html).toContain(secret.name)
    expect(html).toContain(secret.description)
    expect(html).toContain('히든')
    expect(html).toContain('장착 중')
    expect(html).toContain('data-equip-title="fun-thu-openrun-1"')
  })

  it('전설 등급과 플래그 목표(미달성 시 숫자 숨김)를 올바르게 표시한다', () => {
    const legendary = findAchievement('streak-365')!
    const legendaryHtml = renderToStaticMarkup(
      createElement(AchievementCard, {
        achievement: legendary,
        stats: EMPTY_STATS,
        unlockedAt: '2026-10-27T03:00:00.000Z',
        onToggleTitle: () => {}
      })
    )
    expect(legendaryHtml).toContain('data-achievement-tier="legendary"')
    expect(legendaryHtml).toContain('전설')
    expect(legendaryHtml).toContain('칭호 장착')

    const flagAch = findAchievement('fun-equip-title-1')!
    const flagHtml = renderToStaticMarkup(
      createElement(AchievementCard, {
        achievement: flagAch,
        stats: EMPTY_STATS,
        unlockedAt: undefined
      })
    )
    expect(flagHtml).toContain('role="progressbar"')
    expect(flagHtml).not.toContain('미달성 / 달성')
  })
})
