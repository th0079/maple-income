import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PROGRESS, type UserProgress } from '@shared/attendance'
import { TIER_STYLES, type AchievementTier } from '../Quests/achievementDisplay'
import indexCss from '../../index.css?raw'

const mockStoreState: { loaded: boolean; progress: UserProgress } = {
  loaded: true,
  progress: EMPTY_PROGRESS
}

vi.mock('../../stores/progressStore', () => ({
  useProgressStore: (selector: (state: typeof mockStoreState) => unknown) =>
    selector(mockStoreState)
}))

import ProfileProgressStats from '../Settings/ProfileProgressStats'
import AccountLevelCard from './AccountLevelCard'

function setTitleState(selectedTitleId: string): void {
  mockStoreState.loaded = true
  mockStoreState.progress = {
    ...EMPTY_PROGRESS,
    selectedTitleId,
    achievements: selectedTitleId ? { [selectedTitleId]: '2026-10-27T03:00:00.000Z' } : {}
  }
}

beforeEach(() => {
  setTitleState('')
})

describe('프로필 칭호 희귀도 색상', () => {
  it('칭호가 없으면 faint 톤의 "계정 레벨"과 "없음"을 표시한다', () => {
    setTitleState('')
    const pillHtml = renderToStaticMarkup(createElement(AccountLevelCard))
    expect(pillHtml).toContain('data-pill-text="faint"')
    expect(pillHtml).not.toContain('data-title-tier=')
    expect(pillHtml).toContain('계정 레벨')

    const statsHtml = renderToStaticMarkup(createElement(ProfileProgressStats))
    expect(statsHtml).not.toContain('data-title-tier=')
    expect(statsHtml).toContain('없음')
  })

  it.each<[string, AchievementTier]>([
    ['attendance-1', 'common'],
    ['streak-14', 'rare'],
    ['streak-50', 'epic'],
    ['streak-365', 'legendary'],
    ['fun-thu-openrun-1', 'secret']
  ])('업적 %s 장착 시 %s 희귀도 속성과 색 규칙을 적용한다', (achievementId, tier) => {
    setTitleState(achievementId)
    const pillHtml = renderToStaticMarkup(createElement(AccountLevelCard))
    expect(pillHtml).toContain(`data-title-tier="${tier}"`)
    expect(pillHtml).toContain(`data-pill-text="tier-${tier}"`)
    for (const token of TIER_STYLES[tier].titleText.split(' ')) {
      expect(pillHtml).toContain(token)
    }

    const statsHtml = renderToStaticMarkup(createElement(ProfileProgressStats))
    expect(statsHtml).toContain(`data-title-tier="${tier}"`)
    for (const token of TIER_STYLES[tier].titleText.split(' ')) {
      expect(statsHtml).toContain(token)
    }

    expect(indexCss).toContain(`[data-pill-tone='light'] [data-pill-text='tier-${tier}']`)
    expect(indexCss).toContain(`[data-pill-tone='dark'] [data-pill-text='tier-${tier}']`)
  })
})
