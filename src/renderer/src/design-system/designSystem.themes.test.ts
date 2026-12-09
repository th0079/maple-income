import { describe, expect, it } from 'vitest'
import themeCss from './theme.css?raw'
import themesCss from './themes.css?raw'
import {
  CARD_COLOR_VARIABLE_NAMES,
  CUSTOM_THEME,
  DEFAULT_CUSTOM_PALETTE,
  DEFAULT_THEME,
  LEGACY_CARD_COLORS,
  SUMMARY_CARD_GRADIENT,
  THEMES,
  THEME_IDS,
  TONE_FAMILIES,
  buildThemeVariables,
  cardColorIssues,
  cardColorVariables,
  cardColorsToSave,
  lightSurfaces,
  contrastRatio,
  defaultCardColors,
  hexToOklch,
  isThemeId,
  oklabDistance,
  oklchToHex,
  relativeLuminance,
  summaryCardStops,
  type PresetThemeId,
  type SummaryCard
} from './index'
import {
  anchorHues,
  expectHarmoniousCards,
  expectSeparatedSurfaces,
  expectToneOrder,
  resolveColorReference,
  tailwindHex,
  whiteTextContrast
} from '../test/themeColors'

/*
 * 팔레트 테마(themes.css)와 테마 목록(tokens/themes.ts)이 서로 맞는지 고정한다.
 * - 팔레트 테마마다 회색 계열·주 강조색 스케일이 빠짐없이 있고, 설정 화면 미리보기·4색이 실제 값과 같다
 * - 나머지 유채색(의미 색)은 모든 팔레트 테마·커스텀·예시 화면이 톤 변수로 받고, 팔레트 테마는 14색의
 *   색상 이동·채도를 모두 정하며, 옮긴 뒤에도 색 순서(의미 구분)가 유지된다
 * - 글자 대비가 기존 Tailwind 팔레트와 비슷한 수준을 유지한다
 */

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
/** 팔레트에서 직접 고른 스케일 (hex) */
const PALETTE_FAMILIES = ['gray', 'sky', 'blue', 'indigo'] as const

const PRESET_IDS = Object.keys(THEMES) as PresetThemeId[]
/** themes.css가 색을 정하는 테마 (화이트·다크는 Tailwind 기본값) */
const PALETTE_THEMES = PRESET_IDS.filter((id) => id !== 'light' && id !== 'dark')
/** 설정 화면 커스텀 예시 화면 */
const SCOPE = '[data-theme-scope]'

/** 선택자(테마 이름 또는 [data-theme-scope]) → 선언(변수 → 값). 여러 선택자가 함께 쓰는 규칙은 각각에 넣는다 */
function declarationsBySelector(css: string): Map<string, Map<string, string>> {
  const result = new Map<string, Map<string, string>>()
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const [, selectorList, body] of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const targets = selectorList.split(',').map((selector) => {
      const trimmed = selector.trim()
      const theme = trimmed.match(/^:root\[data-theme='([a-z]+)'\]$/)?.[1]
      if (theme) return theme
      if (trimmed === SCOPE) return SCOPE
      throw new Error(`테마 선택자가 아닌 규칙: ${trimmed}`)
    })
    for (const target of targets) {
      const declarations = result.get(target) ?? new Map<string, string>()
      for (const declaration of body.split(';')) {
        const colon = declaration.indexOf(':')
        if (colon < 0) continue
        declarations.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim())
      }
      result.set(target, declarations)
    }
  }
  return result
}

const declarations = declarationsBySelector(themesCss)

function value(target: string, variable: string): string {
  const found = declarations.get(target)?.get(variable)
  if (found === undefined) throw new Error(`${target}: ${variable} 없음`)
  return found
}

const hex = (theme: string, family: string, step: number): string =>
  value(theme, `--color-${family}-${step}`).toUpperCase()

describe('테마 목록', () => {
  it('화이트·다크·세이지·코랄 민트·미드나잇·린넨·커스텀이고 기본은 다크다', () => {
    expect([...THEME_IDS]).toEqual([
      'light',
      'dark',
      'sage',
      'coral',
      'midnight',
      'linen',
      'custom'
    ])
    expect(PRESET_IDS).toEqual(THEME_IDS.filter((id) => id !== 'custom'))
    expect(DEFAULT_THEME).toBe('dark')
    expect(PRESET_IDS.filter((id) => THEMES[id].scheme === 'dark')).toEqual(['dark', 'midnight'])
    expect(CUSTOM_THEME.label).toBe('커스텀')
    expect(DEFAULT_CUSTOM_PALETTE).toEqual(THEMES.sage.roles)
  })

  it('테마 이름을 가려낸다', () => {
    for (const id of THEME_IDS) expect(isThemeId(id)).toBe(true)
    for (const value of ['', 'neon', 'Dark', null, undefined, 1])
      expect(isThemeId(value)).toBe(false)
  })

  it.each(PRESET_IDS)('%s: 대표 색은 겹치지 않고, 4색이 미리보기 바탕·테두리를 정한다', (id) => {
    const { swatches, roles, preview } = THEMES[id]
    expect(new Set(swatches).size).toBe(swatches.length)
    // 다크·화이트는 바탕색 그대로(화이트는 그레이톤으로 짙어지지 않게 유지), 밝은 팔레트 테마는 lightSurfaces로 계산
    const canvas =
      THEMES[id].scheme === 'dark' || id === 'light'
        ? roles.background
        : lightSurfaces(roles.background, roles.panel).canvas
    expect(canvas.toLowerCase()).toBe(preview.canvas.toLowerCase())
    expect(roles.border).toBe(preview.border)
    if (THEMES[id].scheme === 'dark') expect(roles.panel).toBe(preview.surface)
  })
})

describe('팔레트 테마 (themes.css)', () => {
  it('themes.css에는 팔레트 테마와 커스텀·예시 화면의 공통 규칙만 있다 (화이트·다크는 Tailwind 기본값)', () => {
    expect([...declarations.keys()].sort()).toEqual([...PALETTE_THEMES, 'custom', SCOPE].sort())
  })

  it.each(PALETTE_THEMES)(
    '%s: 회색 계열·주 강조색 스케일이 모두 hex로 있고 slate는 gray를 따른다',
    (theme) => {
      for (const family of PALETTE_FAMILIES) {
        for (const step of STEPS) {
          expect(value(theme, `--color-${family}-${step}`)).toMatch(/^#[0-9a-f]{6}$/)
        }
      }
      for (const step of STEPS) {
        expect(value(theme, `--color-slate-${step}`)).toBe(`var(--color-gray-${step})`)
      }
      for (const variable of [
        '--app-focus-ring',
        '--app-scrollbar-thumb',
        '--app-scrollbar-thumb-hover',
        '--app-scrollbar-thumb-active'
      ]) {
        expect(value(theme, variable)).toMatch(/^#[0-9a-f]{6}$/)
      }
    }
  )

  it.each(PALETTE_THEMES)('%s: 회색 계열·주 강조색은 단계가 오를수록 어두워진다', (theme) => {
    for (const family of PALETTE_FAMILIES) {
      const levels = STEPS.map((step) =>
        relativeLuminance(value(theme, `--color-${family}-${step}`))
      )
      for (let i = 1; i < levels.length; i++) {
        expect(levels[i], `${family}-${STEPS[i]}`).toBeLessThan(levels[i - 1])
      }
    }
  })

  it.each([...PALETTE_THEMES, 'custom', SCOPE])(
    '%s: 나머지 유채색은 Tailwind 기본값을 톤 변수로 바꾼다 (밝기 이동은 옅은 단계일수록 줄임)',
    (target) => {
      for (const family of TONE_FAMILIES) {
        for (const step of STEPS) {
          expect(value(target, `--color-${family}-${step}`)).toBe(
            `oklch(from --theme(--color-${family}-${step} inline) calc(l + var(--tone-${family}-l, 0) * min(1, (1 - l) * 3)) calc(c * var(--tone-${family}-c, 1)) calc(h + var(--tone-${family}-h, 0)))`
          )
        }
      }
    }
  )

  it.each(PALETTE_THEMES)('%s: 14색의 톤(색상 이동·채도·밝기)을 모두 정한다', (theme) => {
    for (const family of TONE_FAMILIES) {
      const shift = Number(value(theme, `--tone-${family}-h`))
      const chroma = Number(value(theme, `--tone-${family}-c`))
      const lightness = Number(value(theme, `--tone-${family}-l`))
      expect(Number.isInteger(shift), family).toBe(true)
      expect(Math.abs(shift), family).toBeLessThanOrEqual(20)
      // 채도를 너무 낮추면 물빠져 보인다 — 낮출 때는 밝기를 함께 낮춰 깊은 색으로 만든다
      expect(chroma, family).toBeGreaterThanOrEqual(0.55)
      expect(chroma, family).toBeLessThanOrEqual(1)
      if (chroma < 0.8) expect(lightness, family).toBeLessThan(0)
      expect(lightness, family).toBeGreaterThanOrEqual(-0.1)
      expect(lightness, family).toBeLessThanOrEqual(0)
      // 다크 화면은 의미 색 글자가 옅은 단계(300·400)라 어둡게 하지 않는다
      if (THEMES[theme].scheme === 'dark') expect(lightness, family).toBe(0)
    }
  })

  it.each(PALETTE_THEMES)(
    '%s: 톤을 옮겨도 색 순서가 그대로이고 이웃 색과 8° 이상 떨어진다',
    (theme) => {
      expectToneOrder((family) => Number(value(theme, `--tone-${family}-h`)), 8)
    }
  )

  it.each(PALETTE_THEMES)('%s: 설정 화면 미리보기 색과 4색이 실제 테마 값과 같다', (theme) => {
    const { preview, roles, scheme } = THEMES[theme]
    const blues = STEPS.map((step) => hex(theme, 'blue', step))
    expect(preview.accent).toBe(hex(theme, 'blue', 600))
    expect(blues).toContain(roles.accent.toUpperCase())
    if (scheme === 'dark') {
      expect(preview.canvas).toBe(hex(theme, 'gray', 900))
      expect(preview.surface).toBe(hex(theme, 'gray', 800))
      expect(preview.border).toBe(hex(theme, 'gray', 700))
      expect(preview.text).toBe(hex(theme, 'gray', 100))
    } else {
      expect(preview.canvas).toBe(value(theme, '--color-canvas').toUpperCase())
      expect(roles.panel).toBe(hex(theme, 'gray', 100))
      expect(preview.border).toBe(hex(theme, 'gray', 200))
      expect(preview.text).toBe(hex(theme, 'gray', 900))
      // 카드(bg-white)는 바꾸지 않는다
      expect(preview.surface).toBe('#FFFFFF')
    }
    expect(declarations.get(theme)?.has('--color-white')).toBe(false)
  })

  it.each(PRESET_IDS)('%s: 흰 카드·카드 안 옅은 바탕(gray-50)·앱 바탕이 서로 구별된다', (theme) => {
    if (THEMES[theme].scheme === 'dark') {
      // 다크 화면 앱 바탕은 theme.css html.dark의 gray-900
      expect(declarations.get(theme)?.has('--color-canvas') ?? false).toBe(false)
      return
    }
    // 화이트는 theme.css 기본값과 Tailwind gray, 팔레트 테마는 themes.css
    const css = (variable: string): string =>
      theme === 'light'
        ? variable === '--color-canvas'
          ? (themeCss.match(/--color-canvas: (#[0-9a-f]{6});/)?.[1] ?? '')
          : tailwindHex(variable)
        : value(theme, variable)
    const canvas = css('--color-canvas')
    const tint = css('--color-gray-50')
    const { roles } = THEMES[theme]
    expect(THEMES[theme].preview.canvas).toBe(canvas.toUpperCase())
    if (theme === 'light') {
      // 화이트 테마는 그레이톤으로 짙어지지 않도록 화이트 계열(#f9fafb, Tailwind gray-50)을 유지한다
      expect(canvas).toBe(roles.background.toLowerCase())
      expect(tint).toBe(roles.background.toLowerCase())
      return
    }
    const expected = lightSurfaces(roles.background, roles.panel)
    expect(canvas).toBe(expected.canvas)
    expect(tint).toBe(expected.tint)
    expectSeparatedSurfaces(canvas, tint, css('--color-gray-100'))
    // 옅은 바탕이 보조 바탕(gray-100)보다 밝아 단계 순서가 그대로다
    expect(relativeLuminance(tint)).toBeGreaterThan(relativeLuminance(css('--color-gray-100')))
  })

  it.each(PALETTE_THEMES)('%s: 원본 팔레트 4색이 모두 테마에 쓰인다', (theme) => {
    const used = new Set([...(declarations.get(theme)?.values() ?? [])].map((v) => v.toUpperCase()))
    for (const swatch of THEMES[theme].swatches) expect(used).toContain(swatch.toUpperCase())
  })

  it.each(PALETTE_THEMES)('%s: 글자 대비가 기존 팔레트 수준이다', (theme) => {
    const white = '#ffffff'
    const color = (family: string, step: number): string =>
      value(theme, `--color-${family}-${step}`)
    // 저장 버튼 등 채움 버튼의 흰 글자 (기존 blue-600 5.2)
    expect(contrastRatio(white, color('blue', 600))).toBeGreaterThanOrEqual(4.2)
    if (THEMES[theme].scheme === 'dark') {
      // 본문 글자 / 앱 바탕, 보조 글자 gray-400 / 카드 (기존 다크 6.0)
      expect(contrastRatio(color('gray', 100), color('gray', 900))).toBeGreaterThan(12)
      expect(contrastRatio(color('gray', 400), color('gray', 800))).toBeGreaterThanOrEqual(4.5)
      // 강조 글자 blue-400 / 카드
      expect(contrastRatio(color('blue', 400), color('gray', 800))).toBeGreaterThanOrEqual(4.5)
    } else {
      expect(contrastRatio(color('gray', 900), color('gray', 50))).toBeGreaterThan(12)
      // 보조 글자 gray-500 / 카드 (기존 4.8)
      expect(contrastRatio(color('gray', 500), white)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('대시보드 요약 카드 색 (theme.css --color-card-*)', () => {
  const CARDS = Object.keys(SUMMARY_CARD_GRADIENT) as Array<keyof typeof SUMMARY_CARD_GRADIENT>
  const CARD_VARIABLES = CARDS.flatMap((card) => [
    `--color-card-${card}-start`,
    `--color-card-${card}-end`
  ])

  it('레시피는 카드마다 시작·끝 색 변수를 쓴다', () => {
    for (const card of CARDS) {
      expect(SUMMARY_CARD_GRADIENT[card]).toContain(`from-card-${card}-start to-card-${card}-end`)
    }
  })

  /** theme.css @theme 기본값(화이트·다크 신규) — Tailwind 기본 팔레트를 가리킨다 */
  const themeBlock = themeCss.match(/@theme\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  const DEFAULT_CARDS = new Map(
    [...themeBlock.matchAll(/(--color-card-[a-z]+-(?:start|end)): (var\([^)]*\));/g)].map(
      (match) => [match[1], match[2]]
    )
  )

  /** theme.css :root[data-card-style='legacy'] (화이트·다크 기존) */
  const legacyBlock =
    themeCss.match(/:root\[data-card-style=['"]legacy['"]\]\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  const LEGACY_CARDS = new Map(
    [...legacyBlock.matchAll(/(--color-card-[a-z]+-(?:start|end)): (var\([^)]*\));/g)].map(
      (match) => [match[1], match[2]]
    )
  )

  // 화이트·다크는 의미 색 톤이 없다 — CSS 대체값(이동 없음·채도 ×1)과 같다
  const readDefault = (variable: string): string => {
    if (variable.startsWith('--tone-')) return variable.endsWith('-c') ? '1' : '0'
    return DEFAULT_CARDS.get(variable) ?? tailwindHex(variable)
  }

  it('기본값(화이트·다크)은 블루 계열 넷이다 — 로열 블루·인디고 바이올렛·애저·스틸 네이비', () => {
    expect(Object.fromEntries(DEFAULT_CARDS)).toEqual({
      '--color-card-forecast-start': 'var(--color-blue-600)',
      '--color-card-forecast-end': 'var(--color-blue-800)',
      '--color-card-goal-start': 'var(--color-indigo-500)',
      '--color-card-goal-end': 'var(--color-violet-700)',
      '--color-card-realized-start': 'var(--color-sky-600)',
      '--color-card-realized-end': 'var(--color-sky-800)',
      '--color-card-point-start': 'var(--color-slate-600)',
      '--color-card-point-end': 'var(--color-slate-800)'
    })
  })

  it('기존 값(data-card-style=legacy)은 이전 화면의 4색이다 — 파랑·보라·초록·청록', () => {
    expect(Object.fromEntries(LEGACY_CARDS)).toEqual({
      '--color-card-forecast-start': 'var(--color-blue-600)',
      '--color-card-forecast-end': 'var(--color-indigo-600)',
      '--color-card-goal-start': 'var(--color-purple-600)',
      '--color-card-goal-end': 'var(--color-pink-600)',
      '--color-card-realized-start': 'var(--color-emerald-500)',
      '--color-card-realized-end': 'var(--color-teal-600)',
      '--color-card-point-start': 'var(--color-cyan-600)',
      '--color-card-point-end': 'var(--color-sky-600)'
    })
  })

  it.each(['light', 'dark'] as const)(
    '%s: 카드 넷이 서로 구별되고 블루 테마와 어울리며 흰 글자 대비가 3 이상이다',
    (theme) => {
      const resolve = (variable: string): string =>
        resolveColorReference(readDefault(variable), readDefault)
      for (const variable of CARD_VARIABLES) {
        expect(whiteTextContrast(resolve(variable)), variable).toBeGreaterThanOrEqual(3)
      }
      const { swatches, preview } = THEMES[theme]
      expectHarmoniousCards(
        CARDS.map((card) => resolve(`--color-card-${card}-start`)),
        anchorHues([...swatches, preview.accent])
      )
    }
  )

  it.each(PALETTE_THEMES)('%s: 4종 카드의 시작·끝 색을 테마 템플릿 색(hex)으로 정한다', (theme) => {
    for (const variable of CARD_VARIABLES) {
      expect(value(theme, variable), variable).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it.each(PALETTE_THEMES)(
    '%s: 카드 넷이 서로 구별되고, 한 장만 다른 계열이 아니며, 테마 팔레트와 어울린다',
    (theme) => {
      const { swatches, preview } = THEMES[theme]
      expectHarmoniousCards(
        CARDS.map((card) => value(theme, `--color-card-${card}-start`)),
        anchorHues([...swatches, preview.accent])
      )
    }
  )

  it.each(PALETTE_THEMES)('%s: 카드 흰 글자 대비가 3 이상이다 (큰 글자 기준)', (theme) => {
    const read = (variable: string): string => value(theme, variable)
    for (const variable of CARD_VARIABLES) {
      const hex = resolveColorReference(read(variable), read)
      expect(whiteTextContrast(hex), `${variable} ${hex}`).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('의미 색 구별 — 강조색·드롭·가계부·성공·실패 (2026-10-04 요청)', () => {
  /** theme.css @theme의 성공 색 기본값 (var(--color-blue-*)를 가리킨다) */
  const SUCCESS_DEFAULTS = new Map(
    [...themeCss.matchAll(/(--color-success-\d+): (var\([^)]*\));/g)].map((match) => [
      match[1],
      match[2]
    ])
  )

  it('성공 색 기본값은 주 강조색(blue) 11단계이고, 코랄 민트는 아쿠아(sky)·린넨은 제이드(emerald)로 바꾼다', () => {
    expect(Object.fromEntries(SUCCESS_DEFAULTS)).toEqual(
      Object.fromEntries(
        STEPS.map((step) => [`--color-success-${step}`, `var(--color-blue-${step})`])
      )
    )
    const OVERRIDES: Partial<Record<PresetThemeId, string>> = { coral: 'sky', linen: 'emerald' }
    for (const theme of PALETTE_THEMES) {
      for (const step of STEPS) {
        const variable = `--color-success-${step}`
        const family = OVERRIDES[theme]
        if (family) expect(value(theme, variable)).toBe(`var(--color-${family}-${step})`)
        else expect(declarations.get(theme)?.has(variable), `${theme} ${variable}`).toBe(false)
      }
    }
  })

  /** 테마의 색 변수 — 팔레트 테마 값, 없으면 theme.css 성공 색 기본값, 화이트·다크는 Tailwind 기본값 */
  const reader =
    (theme: PresetThemeId) =>
    (variable: string): string => {
      const own = declarations.get(theme)?.get(variable)
      if (own !== undefined) return own
      const success = SUCCESS_DEFAULTS.get(variable)
      if (success !== undefined) return success
      if (variable.startsWith('--tone-')) return variable.endsWith('-c') ? '1' : '0'
      return tailwindHex(variable)
    }

  /**
   * 뜻이 달라 한 화면에서 구별돼야 하는 색 짝. 활동 달력: 보스(blue)·월간·캐릭터 합계(indigo)·드롭(emerald)·
   * 가계부(amber)·적자(rose), 강화 기록: 성공(success)·실패(rose).
   * 강조색과 실패색(blue·rose)은 짝에서 뺐다 — 코랄 민트는 강조색 자체가 빨강 계열이라 색으로 떼어 낼 수 없어,
   * 성공 색을 따로 두어(success) 강화 기록의 성공·실패를 구별한다.
   * 성공·실패는 옅은 바탕(카드 50·표 머리)으로도 구별되므로 바탕 단계(밝은 화면 50·200, 다크 화면 950·900)도 본다
   */
  const PAIRS = [
    ['blue', 'emerald'],
    ['blue', 'amber'],
    ['indigo', 'emerald'],
    ['indigo', 'amber'],
    ['success', 'rose'],
    ['emerald', 'amber'],
    ['emerald', 'rose'],
    ['amber', 'rose']
  ] as const

  it.each(PRESET_IDS)(
    '%s: 강조 계열과 드롭·가계부, 성공과 실패가 글자·점 색에서 OKLab 거리 0.1 이상 떨어진다',
    (theme) => {
      const read = reader(theme)
      const color = (family: string, step: number): string =>
        resolveColorReference(`var(--color-${family}-${step})`, read)
      // 글자는 밝은 화면 600 · 다크 화면 400, 점·아이콘은 500
      const textStep = THEMES[theme].scheme === 'dark' ? 400 : 600
      for (const [a, b] of PAIRS) {
        for (const step of [textStep, 500]) {
          expect(
            oklabDistance(color(a, step), color(b, step)),
            `${a}-${step} ${color(a, step)} ~ ${b}-${step} ${color(b, step)}`
          ).toBeGreaterThanOrEqual(0.1)
        }
      }
      // 성공·실패 카드 바탕·테두리 (화이트 테마 0.025·0.097 수준)
      const [surface, edge] = THEMES[theme].scheme === 'dark' ? [950, 900] : [50, 200]
      expect(
        oklabDistance(color('success', surface), color('rose', surface))
      ).toBeGreaterThanOrEqual(0.018)
      expect(oklabDistance(color('success', edge), color('rose', edge))).toBeGreaterThanOrEqual(
        0.07
      )
    }
  )
})

describe('결정·수익 색 (theme.css --color-income-*, 2026-11-17 요청)', () => {
  const INCOME_DEFAULTS = new Map(
    [...themeCss.matchAll(/(--color-income-\d+): (var\([^)]*\));/g)].map((match) => [
      match[1],
      match[2]
    ])
  )

  /**
   * 테마의 결정·수익 색 한 단계: 기본값은 var(--color-blue-*)(강조색), 코랄 민트·린넨은
   * oklch(from --theme(--color-blue-N inline) <밝기> calc(c * K) calc(h ± H))를 Tailwind blue로 다시 계산한다
   */
  function incomeHex(theme: PresetThemeId, step: number): string {
    const variable = `--color-income-${step}`
    const own = declarations.get(theme)?.get(variable)
    const read = (name: string): string => declarations.get(theme)?.get(name) ?? tailwindHex(name)
    if (own === undefined) return resolveColorReference(INCOME_DEFAULTS.get(variable)!, read)
    const base = hexToOklch(tailwindHex(`--color-blue-${step}`))
    const chroma = Number(own.match(/calc\(c \* ([\d.]+)\)/)?.[1])
    const hue = own.match(/calc\(h ([+-]) ([\d.]+)\)/)
    const lightness = own.match(/calc\(l - ([\d.]+) \* min/)
    expect(
      Number.isFinite(chroma) && hue,
      `${theme} ${variable} 식을 읽지 못함: ${own}`
    ).toBeTruthy()
    const shift = Number(hue![2]) * (hue![1] === '-' ? -1 : 1)
    const deepen = lightness ? Number(lightness[1]) * Math.min(1, (1 - base.l) * 3) : 0
    return oklchToHex({ l: base.l - deepen, c: base.c * chroma, h: base.h + shift })
  }

  it('기본값은 주 강조색(blue) 11단계이고, 코랄 민트·린넨만 따로 정한다', () => {
    expect(Object.fromEntries(INCOME_DEFAULTS)).toEqual(
      Object.fromEntries(
        STEPS.map((step) => [`--color-income-${step}`, `var(--color-blue-${step})`])
      )
    )
    for (const theme of PALETTE_THEMES) {
      const own = STEPS.filter((step) => declarations.get(theme)?.has(`--color-income-${step}`))
      expect(own.length, theme).toBe(theme === 'coral' || theme === 'linen' ? STEPS.length : 0)
    }
  })

  it.each(PRESET_IDS)(
    '%s: 번 돈이 손실·드롭·가계부 색과 글자·점 색에서 OKLab 거리 0.1 이상 떨어진다',
    (theme) => {
      const read = (variable: string): string =>
        declarations.get(theme)?.get(variable) ??
        (variable.startsWith('--tone-')
          ? variable.endsWith('-c')
            ? '1'
            : '0'
          : tailwindHex(variable))
      const textStep = THEMES[theme].scheme === 'dark' ? 400 : 600
      for (const step of [textStep, 500]) {
        const income = incomeHex(theme, step)
        for (const other of ['red', 'rose', 'emerald', 'amber']) {
          const hex = resolveColorReference(`var(--color-${other}-${step})`, read)
          expect(
            oklabDistance(income, hex),
            `income-${step} ${income} ~ ${other}-${step} ${hex}`
          ).toBeGreaterThanOrEqual(0.1)
        }
      }
    }
  )

  it.each(['coral', 'linen'] as const)(
    '%s: 따로 정한 결정·수익 색은 강조색(blue)과도 구별된다',
    (theme) => {
      for (const step of [500, 600]) {
        const accent = value(theme, `--color-blue-${step}`)
        expect(oklabDistance(incomeHex(theme, step), accent), `${step}`).toBeGreaterThanOrEqual(0.1)
      }
    }
  )
})

describe('대시보드 카드 색 직접 고르기 (cardColors.ts)', () => {
  const CARDS = Object.keys(SUMMARY_CARD_GRADIENT) as SummaryCard[]
  const themeBlock = themeCss.match(/@theme\s*\{([^}]*--color-card-[\s\S]*?)\}/)?.[1] ?? ''
  const legacyBlock =
    themeCss.match(/:root\[data-card-style=['"]legacy['"]\]\s*\{([\s\S]*?)\}/)?.[1] ?? ''
  /** 화이트·다크: Tailwind 기본값, 의미 색 톤은 이동 없음 */
  const readTailwind = (variable: string): string =>
    variable.startsWith('--tone-') ? (variable.endsWith('-c') ? '1' : '0') : tailwindHex(variable)
  /** theme.css 블록의 카드 시작 색 → Tailwind 기본값 hex */
  const startsOf = (block: string): Record<string, string> =>
    Object.fromEntries(
      CARDS.map((card) => {
        const name = `--color-card-${card}-start: `
        const from = block.indexOf(name)
        if (from < 0) throw new Error(`theme.css에 ${card} 시작 색 없음`)
        const reference = block.slice(from + name.length, block.indexOf(';', from))
        return [card, resolveColorReference(reference, readTailwind)]
      })
    )

  it('테마 목록의 기본 카드 시작 색은 theme.css·themes.css 값과 같다', () => {
    const lower = (colors: Record<string, string>): Record<string, string> =>
      Object.fromEntries(Object.entries(colors).map(([card, hex]) => [card, hex.toLowerCase()]))
    expect(lower(THEMES.light.cards)).toEqual(startsOf(themeBlock))
    expect(lower(THEMES.dark.cards)).toEqual(startsOf(themeBlock))
    expect(lower(LEGACY_CARD_COLORS)).toEqual(startsOf(legacyBlock))
    for (const theme of PALETTE_THEMES) {
      for (const card of CARDS) {
        expect(THEMES[theme].cards[card].toLowerCase(), `${theme} ${card}`).toBe(
          value(theme, `--color-card-${card}-start`)
        )
      }
    }
  })

  it('테마 기본 카드 색: 화이트·다크는 카드 색 방식, 커스텀은 4색으로 계산한 템플릿, 나머지는 테마 값', () => {
    const options = { customPalette: THEMES.coral.roles, cardStyle: 'legacy' as const }
    for (const theme of ['light', 'dark'] as const) {
      expect(defaultCardColors(theme, options)).toEqual(
        Object.fromEntries(CARDS.map((card) => [card, LEGACY_CARD_COLORS[card].toLowerCase()]))
      )
      expect(defaultCardColors(theme, { ...options, cardStyle: 'new' }).forecast).toBe(
        THEMES[theme].cards.forecast.toLowerCase()
      )
    }
    // 팔레트 테마는 카드 색 방식과 관계없이 테마 템플릿
    expect(defaultCardColors('sage', options).goal).toBe(THEMES.sage.cards.goal.toLowerCase())
    const { variables } = buildThemeVariables(THEMES.coral.roles)
    for (const card of CARDS) {
      expect(defaultCardColors('custom', options)[card]).toBe(
        variables[`--color-card-${card}-start`]
      )
    }
  })

  it('고른 시작 색으로 카드 색 변수 8개를 만든다 — 끝 색은 테마 템플릿과 같은 규칙으로 깊게', () => {
    const colors = { forecast: '#1F4E79', goal: '#7b2d5b', realized: '#2f6b3a', point: '#5b4a8a' }
    const variables = cardColorVariables(colors)
    expect(Object.keys(variables).sort()).toEqual([...CARD_COLOR_VARIABLE_NAMES].sort())
    for (const card of CARDS) {
      const start = colors[card].toLowerCase()
      expect(variables[`--color-card-${card}-start`]).toBe(start)
      expect(variables[`--color-card-${card}-end`]).toBe(summaryCardStops(hexToOklch(start))[1])
    }
  })

  it('밝아 흰 글자가 안 보이는 카드와 거의 같은 색 짝을 찾는다 — 테마 기본 색(기존 방식 제외)은 문제 없다', () => {
    expect(
      cardColorIssues({
        forecast: '#ffe066',
        goal: '#1f4e79',
        realized: '#1f4e7a',
        point: '#5b4a8a'
      })
    ).toEqual({ lowContrast: ['forecast'], similar: [['goal', 'realized']] })
    for (const id of PRESET_IDS) {
      expect(cardColorIssues(THEMES[id].cards), id).toEqual({ lowContrast: [], similar: [] })
    }
    // 예전 카드 색의 실현 수익(emerald-500)은 흰 글자 대비 2.5라 안내된다 (§10.5 4번)
    expect(cardColorIssues(LEGACY_CARD_COLORS).lowContrast).toEqual(['realized'])
  })

  it('[적용]할 색: 테마 기본 색과 같으면 null(직접 고른 색을 지운다), 다르면 소문자로', () => {
    const defaults = { ...THEMES.sage.cards }
    expect(cardColorsToSave(defaults, defaults)).toBeNull()
    expect(cardColorsToSave({ ...defaults, point: '#ABCDEF' }, defaults)).toEqual({
      forecast: defaults.forecast.toLowerCase(),
      goal: defaults.goal.toLowerCase(),
      realized: defaults.realized.toLowerCase(),
      point: '#abcdef'
    })
  })
})
