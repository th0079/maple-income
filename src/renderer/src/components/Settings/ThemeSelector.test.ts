import React, { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import {
  CARD_COLOR_VARIABLE_NAMES,
  CUSTOM_THEME,
  DEFAULT_CUSTOM_PALETTE,
  SUMMARY_CARD_GRADIENT,
  THEMES,
  THEME_IDS,
  buildThemeVariables,
  cardColorVariables,
  type PresetThemeId
} from '../../design-system'
import CardColorSettings, { CardColorEditor } from './CardColorSettings'
import CustomThemeEditor from './CustomThemeEditor'
import ThemeExample from './ThemeExample'
import ThemeSelector from './ThemeSelector'

/* 설정 > 테마 (테스트 환경이 node라 정적 렌더링 문자열과 요소 트리를 본다) */

const PRESET_IDS = Object.keys(THEMES) as PresetThemeId[]
const LIGHT_PALETTE = THEMES.linen.roles
const DARK_PALETTE = THEMES.midnight.roles

function buttonTags(html: string): string[] {
  return [...html.matchAll(/<button[^>]*>/g)].map((match) => match[0])
}

describe('ThemeSelector', () => {
  it('모든 테마를 버튼으로 보여 주고 고른 테마만 눌린 상태다', () => {
    const html = renderToStaticMarkup(
      createElement(ThemeSelector, {
        value: 'sage',
        customPalette: DEFAULT_CUSTOM_PALETTE,
        onChange: () => {}
      })
    )

    expect(html).toContain('role="group"')
    expect(html).toContain('aria-label="테마"')
    const buttons = buttonTags(html)
    // 7개 테마 버튼 + 화이트/다크의 슬라이딩 서브메뉴 버튼 4개(신규/기존 2쌍)
    expect(buttons).toHaveLength(THEME_IDS.length + 4)
    const mainThemeButtons = buttons.filter((button) => button.includes('aria-pressed='))
    expect(mainThemeButtons).toHaveLength(THEME_IDS.length)
    expect(buttons.filter((button) => button.includes('aria-pressed="true"'))).toHaveLength(1)
    expect(buttons.every((button) => button.includes('type="button"'))).toBe(true)
    for (const id of PRESET_IDS) expect(html).toContain(`>${THEMES[id].label}<`)
    expect(html).toContain(`>${CUSTOM_THEME.label}<`)
    // 고른 테마(세이지) 버튼이 눌린 상태
    const pressed = buttons.find((button) => button.includes('aria-pressed="true"'))
    expect(pressed).toContain(`title="${THEMES.sage.description}"`)
  })

  it('커스텀 칸은 저장된 팔레트로 미리보기를 그린다', () => {
    const html = renderToStaticMarkup(
      createElement(ThemeSelector, {
        value: 'custom',
        customPalette: DARK_PALETTE,
        onChange: () => {}
      })
    )
    const { preview } = buildThemeVariables(DARK_PALETTE)
    const custom = html.slice(html.lastIndexOf('<button'))
    expect(custom).toContain('aria-pressed="true"')
    expect(custom).toContain(`background-color:${preview.canvas}`)
    expect(custom).toContain(`background-color:${preview.accent}`)
  })

  it('테마를 누르면 그 테마를 알린다', () => {
    const onChange = vi.fn()
    const useStateSpy = vi.spyOn(React, 'useState').mockReturnValue([null, vi.fn()])
    const tree = ThemeSelector({
      value: 'dark',
      customPalette: DEFAULT_CUSTOM_PALETTE,
      onChange
    }) as ReactElement<{
      children: ReactElement<{ children: [ReactElement<{ onClick: () => void }>] }>[]
    }>
    for (const id of ['coral', 'custom']) {
      const card = tree.props.children.find((item) => item.key === id)
      const mainButton = Array.isArray(card?.props.children)
        ? card?.props.children[0]
        : card?.props.children
      mainButton?.props.onClick()
    }
    expect(onChange.mock.calls).toEqual([['coral'], ['custom']])
    useStateSpy.mockRestore()
  })

  it('화이트·다크 테마 서브메뉴의 카드 색상(신규/기존)을 누르면 스타일 변경 및 테마 전환을 알리고 메뉴를 닫는다', () => {
    const onChange = vi.fn()
    const onCardStyleChange = vi.fn()
    const setActiveMenu = vi.fn()
    const useStateSpy = vi.spyOn(React, 'useState').mockReturnValue(['light', setActiveMenu])

    const tree = ThemeSelector({
      value: 'sage',
      customPalette: DEFAULT_CUSTOM_PALETTE,
      onChange,
      cardStyle: 'new',
      onCardStyleChange
    }) as ReactElement<{
      children: ReactElement<{
        children: [
          ReactElement,
          ReactElement<{
            children: ReactElement<{
              children: [
                ReactElement,
                ReactElement<{ onClick: (e: { stopPropagation: () => void }) => void }>,
                ReactElement<{ onClick: (e: { stopPropagation: () => void }) => void }>
              ]
            }>
          }>
        ]
      }>[]
    }>

    const lightCard = tree.props.children.find((item) => item.key === 'light')
    expect(lightCard).toBeDefined()
    const submenu = lightCard!.props.children[1].props.children
    const legacyBtn = submenu.props.children[2]
    const stopPropagation = vi.fn()
    legacyBtn.props.onClick({ stopPropagation })

    expect(stopPropagation).toHaveBeenCalled()
    expect(onCardStyleChange).toHaveBeenCalledWith('legacy', 'light')
    // 세이지 상태에서 화이트의 기존을 눌렀으므로 화이트로 테마 변경 호출
    expect(onChange).toHaveBeenCalledWith('light')
    // 선택 후 메뉴 닫힘(null) 호출 확인
    expect(setActiveMenu).toHaveBeenCalledWith(null)

    useStateSpy.mockRestore()
  })
})

describe('ThemeSelector — 직접 고른 카드 색', () => {
  const checkCount = (html: string): number => [...html.matchAll(/lucide-check/g)].length

  it('카드 색을 직접 고른 화이트·다크 테마는 신규/기존 대신 "직접"으로 표시하고 서브메뉴에 체크를 두지 않는다', () => {
    const props = {
      value: 'dark' as const,
      customPalette: DEFAULT_CUSTOM_PALETTE,
      onChange: () => {},
      cardStyle: 'new' as const
    }
    const plain = renderToStaticMarkup(createElement(ThemeSelector, props))
    const own = renderToStaticMarkup(
      createElement(ThemeSelector, { ...props, cardColorThemes: ['dark'] })
    )
    expect(plain).toContain('· 신규')
    expect(own).toContain('· 직접')
    expect(own).not.toContain('· 신규')
    // 고른 테마 체크 1 + 화이트·다크 서브메뉴의 신규 체크 2 → 다크 서브메뉴 체크가 빠진다
    expect(checkCount(plain)).toBe(3)
    expect(checkCount(own)).toBe(2)
  })
})

describe('ThemeExample (커스텀 예시 화면)', () => {
  it('고르는 중인 팔레트의 색 변수를 [data-theme-scope] 요소에 단다', () => {
    const html = renderToStaticMarkup(createElement(ThemeExample, { palette: LIGHT_PALETTE }))
    const { variables } = buildThemeVariables(LIGHT_PALETTE)
    expect(html).toContain('data-theme-scope="true"')
    expect(html).toContain(`--color-gray-50:${variables['--color-gray-50']}`)
    expect(html).toContain(`--color-blue-600:${variables['--color-blue-600']}`)
    expect(html).toContain(`--tone-violet-h:${variables['--tone-violet-h']}`)
    expect(html).toContain(`--tone-violet-c:${variables['--tone-violet-c']}`)
  })

  it('대시보드 요약 카드 4종을 실제 카드와 같은 레시피로 보여 준다', () => {
    const html = renderToStaticMarkup(createElement(ThemeExample, { palette: LIGHT_PALETTE }))
    for (const recipe of Object.values(SUMMARY_CARD_GRADIENT)) expect(html).toContain(recipe)
    const { variables } = buildThemeVariables(LIGHT_PALETTE)
    expect(html).toContain(`--color-card-goal-start:${variables['--color-card-goal-start']}`)
  })

  it('대시보드 카드 색을 직접 골랐으면 예시 카드도 그 색으로 그린다', () => {
    const cardColors = {
      forecast: '#123456',
      goal: '#654321',
      realized: '#0a7f55',
      point: '#7a2e8e'
    }
    const html = renderToStaticMarkup(
      createElement(ThemeExample, { palette: LIGHT_PALETTE, cardColors })
    )
    const variables = cardColorVariables(cardColors)
    for (const name of CARD_COLOR_VARIABLE_NAMES)
      expect(html).toContain(`${name}:${variables[name]}`)
  })

  it('dark: 변형 없이 팔레트 밝기에 맞는 클래스를 쓴다 (앱이 다크 테마여도 밝은 예시가 밝게 보인다)', () => {
    const light = renderToStaticMarkup(createElement(ThemeExample, { palette: LIGHT_PALETTE }))
    const dark = renderToStaticMarkup(createElement(ThemeExample, { palette: DARK_PALETTE }))
    for (const html of [light, dark]) expect(html).not.toContain('dark:')
    expect(light).toContain('bg-canvas')
    expect(light).not.toContain('bg-gray-900')
    expect(dark).toContain('bg-gray-900')
    expect(dark).not.toContain('bg-gray-50')
  })
})

describe('CustomThemeEditor', () => {
  const render = (): string =>
    renderToStaticMarkup(
      createElement(CustomThemeEditor, { value: DARK_PALETTE, onApply: () => {} })
    )

  it('4색 선택기(색 고르기 + hex 입력)와 예시 화면을 보여 준다', () => {
    const html = render()
    expect([...html.matchAll(/type="color"/g)]).toHaveLength(4)
    for (const label of ['바탕', '보조 바탕', '테두리', '강조']) {
      expect(html).toContain(`aria-label="${label} 색 고르기"`)
    }
    for (const hex of Object.values(DARK_PALETTE)) {
      expect(html).toContain(`value="${hex.toUpperCase()}"`)
      expect(html).toContain(`value="${hex.toLowerCase()}"`)
    }
    expect(html).toContain('data-theme-scope')
    // 다크 팔레트라 보조 바탕은 카드·사이드바에 쓰인다고 안내한다
    expect(html).toContain('카드·사이드바')
    expect(html).toContain('다크 화면으로 만들어집니다')
  })

  it('미리 만든 테마의 4색을 불러올 수 있다', () => {
    const html = render()
    for (const id of PRESET_IDS) expect(html).toContain(`${THEMES[id].label}</button>`)
  })

  it('바꾼 색이 없으면 되돌리기·적용이 꺼져 있다', () => {
    const buttons = buttonTags(render())
    const actions = buttons.filter((button) => button.includes('disabled'))
    expect(actions).toHaveLength(2)
    expect(render()).not.toContain('적용하지 않은 변경')
  })
})

describe('CardColorSettings (세부 설정 · 대시보드 카드 색)', () => {
  const defaults = { ...THEMES.sage.cards }
  const own = { forecast: '#1f4e79', goal: '#7b2d5b', realized: '#2f6b3a', point: '#5b4a8a' }
  const props = { theme: 'sage' as const, defaults, onApply: () => {}, onReset: () => {} }

  it('접힌 상태로 시작하고, 직접 고른 색이 있는지와 지금 카드 색을 보여 준다', () => {
    const plain = renderToStaticMarkup(createElement(CardColorSettings, { ...props, value: null }))
    expect(plain).toContain('aria-expanded="false"')
    expect(plain).toContain('세부 설정 · 대시보드 카드 색')
    expect(plain).toContain('테마 기본 색')
    expect(plain).not.toContain('type="color"')
    for (const hex of Object.values(defaults)) expect(plain).toContain(`background-color:${hex}`)

    const custom = renderToStaticMarkup(createElement(CardColorSettings, { ...props, value: own }))
    expect(custom).toContain('직접 고른 색')
    for (const hex of Object.values(own)) expect(custom).toContain(`background-color:${hex}`)
  })

  it('직접 고른 색이 있을 때만 머리 줄에 [원래 색으로]를 보여 준다 (되돌리기 취소는 지운 뒤에만)', () => {
    const plain = renderToStaticMarkup(createElement(CardColorSettings, { ...props, value: null }))
    const custom = renderToStaticMarkup(createElement(CardColorSettings, { ...props, value: own }))
    expect(plain).not.toContain('원래 색으로')
    expect(custom).toContain('원래 색으로</button>')
    for (const html of [plain, custom]) expect(html).not.toContain('되돌리기 취소')
  })

  it('편집기: 카드 4종 색 선택기와 실제 카드 레시피로 그린 미리보기를 보여 준다', () => {
    const html = renderToStaticMarkup(createElement(CardColorEditor, { ...props, value: own }))
    expect([...html.matchAll(/type="color"/g)]).toHaveLength(4)
    for (const label of ['예상 수익', '목표 자산', '실현 수익', '메이플포인트 환산']) {
      expect(html).toContain(`aria-label="${label} 색 고르기"`)
    }
    for (const recipe of Object.values(SUMMARY_CARD_GRADIENT)) expect(html).toContain(recipe)
    const variables = cardColorVariables(own)
    for (const name of CARD_COLOR_VARIABLE_NAMES)
      expect(html).toContain(`${name}:${variables[name]}`)
    expect(html).toContain('세이지 테마에서만 쓰입니다')
    // 테마 기본 색 불러오기
    expect(html).toContain('테마 기본 색</button>')
  })

  it('편집기: 바꾼 색이 없으면 되돌리기·적용이 꺼져 있다', () => {
    const html = renderToStaticMarkup(createElement(CardColorEditor, { ...props, value: null }))
    expect(buttonTags(html).filter((button) => button.includes('disabled'))).toHaveLength(2)
    expect(html).not.toContain('적용하지 않은 변경')
  })

  it('편집기: 흰 글자가 안 보이는 밝은 색·거의 같은 색을 안내한다', () => {
    const html = renderToStaticMarkup(
      createElement(CardColorEditor, {
        ...props,
        value: { forecast: '#ffe066', goal: '#1f4e79', realized: '#1f4e7a', point: '#5b4a8a' }
      })
    )
    expect(html).toContain('예상 수익 카드가 밝아 흰 글자가 잘 보이지 않습니다')
    expect(html).toContain('목표 자산 카드와 실현 수익 카드 색이 거의 같습니다')
  })

  it('편집기: 화이트·다크는 신규/기존을 다시 고르면 직접 고른 색이 지워진다고 안내한다', () => {
    const html = renderToStaticMarkup(
      createElement(CardColorEditor, { ...props, theme: 'dark', value: own })
    )
    expect(html).toContain('다크 테마에서만 쓰입니다')
    expect(html).toContain('직접 고른 색은 지워집니다')
  })
})
