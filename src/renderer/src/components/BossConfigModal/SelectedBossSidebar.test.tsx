import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BOSS_MAP } from '../../utils/bossData'
import { summarizeSelectedBosses } from './bossConfigHelpers'
import SelectedBossSidebar from './SelectedBossSidebar'

describe('선택한 보스 요약 패널', () => {
  afterEach(() => vi.useRealTimers())

  const sampleSummary = summarizeSelectedBosses(
    [
      {
        bossKey: '스우__하드',
        partySize: 2,
        isCleared: false,
        clearedAt: null,
        clearState: 'pending'
      },
      {
        bossKey: '검은 마법사__하드',
        partySize: 6,
        isCleared: false,
        clearedAt: null,
        clearState: 'pending'
      }
    ],
    (key) => BOSS_MAP.get(key),
    (boss) => boss.price
  )

  it('ul/li 없이 div 구조로 선택한 보스·원클릭 해제·전체 해제만 표시한다', () => {
    const html = renderToStaticMarkup(
      createElement(SelectedBossSidebar, {
        summary: sampleSummary,
        activeTab: 'weekly',
        isAutoMode: false,
        onSelectCycle: () => {},
        onRemove: () => {},
        onClearAll: () => {}
      })
    )
    // E2E bossConfig.cjs가 모달 내 ul > li를 보스 목록으로만 읽도록 사이드바에는 ul/li를 쓰지 않는다
    expect(html).not.toMatch(/<ul[\s>]/)
    expect(html).not.toMatch(/<li[\s>]/)
    // 주간 결정 한도 게이지·예상 수익 카드는 팝업 툴바 요약으로 옮겨 사이드바에는 없다
    expect(html).not.toContain('1 / 12')
    expect(html).not.toContain('role="progressbar"')
    expect(html).toContain('전체 해제')
    expect(html).toContain('data-selected-boss-item="스우__하드"')
    expect(html).toContain('data-selected-boss-item="검은 마법사__하드"')
    expect(html).toContain('2인')
    expect(html).toContain('6인')
    expect(html).toContain('aria-label="스우 하드 선택 해제"')
  })

  it('자동 모드에서는 전체 해제와 개별 해제 단추를 숨긴다', () => {
    const html = renderToStaticMarkup(
      createElement(SelectedBossSidebar, {
        summary: sampleSummary,
        activeTab: 'weekly',
        isAutoMode: true,
        onSelectCycle: () => {},
        onRemove: () => {},
        onClearAll: () => {}
      })
    )
    expect(html).not.toContain('전체 해제')
    expect(html).not.toContain('선택 해제')
  })

  it('끝난 시즌 보스는 금액 대신 지난 시즌으로 표시한다', () => {
    const summary = summarizeSelectedBosses(
      [
        {
          bossKey: '힐데__하드',
          partySize: 1,
          isCleared: false,
          clearedAt: null,
          clearState: 'pending'
        }
      ],
      (key) => BOSS_MAP.get(key),
      (boss) => boss.price
    )
    const render = (): string =>
      renderToStaticMarkup(
        createElement(SelectedBossSidebar, {
          summary,
          activeTab: 'seasonal',
          isAutoMode: false,
          onSelectCycle: () => {},
          onRemove: () => {},
          onClearAll: () => {}
        })
      )
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-03-17T14:59:00.000Z')) // 23:59 KST
    expect(render()).not.toContain('지난 시즌')
    vi.setSystemTime(new Date('2027-03-17T15:00:00.000Z'))
    expect(render()).toContain('지난 시즌')
  })

  it('선택한 보스가 없으면 빈 안내를 표시한다', () => {
    const empty = summarizeSelectedBosses(
      [],
      (key) => BOSS_MAP.get(key),
      (boss) => boss.price
    )
    const html = renderToStaticMarkup(
      createElement(SelectedBossSidebar, {
        summary: empty,
        activeTab: 'weekly',
        isAutoMode: false,
        onSelectCycle: () => {},
        onRemove: () => {},
        onClearAll: () => {}
      })
    )
    expect(html).toContain('선택한 보스가 없습니다')
    expect(html).not.toContain('전체 해제')
  })
})
