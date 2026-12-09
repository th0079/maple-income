import { describe, expect, it } from 'vitest'
import {
  THEMES,
  THEME_STEPS,
  TONE_FAMILIES,
  THEME_VARIABLE_NAMES,
  buildThemeVariables,
  lightSurfaces,
  contrastRatio,
  hexToOklch,
  isHexColor,
  normalizeHexColor,
  oklabDistance,
  oklchToHex,
  paletteScheme,
  relativeLuminance,
  type ThemePalette,
  type ToneFamily
} from './index'
import {
  expectHarmoniousCards,
  expectSeparatedSurfaces,
  expectToneOrder,
  resolveColorReference,
  tonedHex,
  whiteTextContrast
} from '../test/themeColors'

/*
 * 커스텀 테마 — 사용자가 고른 4색으로 팔레트 변수를 계산하는 규칙을 고정한다.
 * 어떤 색을 골라도 버튼 흰 글자·본문 글자가 읽히고, 고른 색은 정해진 단계에 그대로 남아야 한다.
 */

const LIGHT: ThemePalette = {
  background: '#f5f3ff',
  panel: '#ede9fe',
  border: '#ddd6fe',
  accent: '#7c3aed'
}
const DARK: ThemePalette = {
  background: '#0f1f17',
  panel: '#173326',
  border: '#24503b',
  accent: '#e9c46a'
}

/** 사용자가 고를 수 있는 극단적인 색까지 섞은 팔레트 */
const PALETTES: ThemePalette[] = [
  LIGHT,
  DARK,
  ...Object.values(THEMES).map((theme) => theme.roles),
  { background: '#ffffff', panel: '#ffffff', border: '#ffffff', accent: '#ffffff' },
  { background: '#000000', panel: '#000000', border: '#000000', accent: '#000000' },
  { background: '#fafafa', panel: '#f0f0f0', border: '#e0e0e0', accent: '#ffff00' },
  { background: '#fff8e7', panel: '#ffeccc', border: '#ffd9a0', accent: '#808080' },
  { background: '#1a1a1a', panel: '#2a2a2a', border: '#3a3a3a', accent: '#ff0000' },
  { background: '#202040', panel: '#d0d0ff', border: '#f0f0f0', accent: '#00ffcc' }
]

const scale = (variables: Record<string, string>, family: string): string[] =>
  THEME_STEPS.map((step) => variables[`--color-${family}-${step}`])

describe('색 계산 (color.ts)', () => {
  it('hex ↔ OKLCH가 왕복해도 같은 색이다', () => {
    for (const hex of [
      '#000000',
      '#ffffff',
      '#8b9a6e',
      '#f29191',
      '#010736',
      '#155dfc',
      '#c9b59c'
    ]) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex)
    }
  })

  it('sRGB 밖의 색은 채도를 줄여 맞춘다', () => {
    expect(oklchToHex({ l: 0.6, c: 0.5, h: 260 })).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('WCAG 대비', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#777777')).toBe(1)
    expect(relativeLuminance('#ffffff')).toBe(1)
  })

  it('입력란 글자를 #rrggbb로 맞춘다', () => {
    expect(normalizeHexColor('#ABCDEF')).toBe('#abcdef')
    expect(normalizeHexColor(' abcdef ')).toBe('#abcdef')
    expect(normalizeHexColor('#abc')).toBeNull()
    expect(normalizeHexColor('#abcdeg')).toBeNull()
    expect(normalizeHexColor('')).toBeNull()
    expect(isHexColor('#ABCDEF')).toBe(true)
    expect(isHexColor('ABCDEF')).toBe(false)
  })
})

describe('커스텀 테마 팔레트 생성', () => {
  it('바탕 밝기로 밝은/다크 화면을 정한다', () => {
    expect(paletteScheme(LIGHT)).toBe('light')
    expect(paletteScheme(DARK)).toBe('dark')
    expect(paletteScheme(THEMES.midnight.roles)).toBe('dark')
    expect(paletteScheme(THEMES.coral.roles)).toBe('light')
  })

  it('밝은 화면: 바탕은 앱 바탕(canvas), 카드 안 옅은 바탕·보조 바탕·테두리가 gray 50·100·200, 강조색은 버튼(600)에 그대로', () => {
    const { scheme, variables, preview } = buildThemeVariables(LIGHT)
    expect(scheme).toBe('light')
    const surfaces = lightSurfaces(LIGHT.background, LIGHT.panel)
    expect(variables['--color-canvas']).toBe(surfaces.canvas)
    expect(scale(variables, 'gray').slice(0, 3)).toEqual([surfaces.tint, LIGHT.panel, LIGHT.border])
    expect(variables['--color-blue-600']).toBe(LIGHT.accent)
    expect(preview).toEqual({
      canvas: surfaces.canvas,
      surface: '#ffffff',
      border: LIGHT.border,
      text: variables['--color-gray-900'],
      accent: LIGHT.accent
    })
  })

  it('다크 화면: 테두리·보조 바탕·바탕이 gray 700·800·900, 밝은 강조색은 밝은 단계에 두고 버튼은 진하게', () => {
    const { scheme, variables, preview } = buildThemeVariables(DARK)
    expect(scheme).toBe('dark')
    expect(scale(variables, 'gray').slice(7, 10)).toEqual([
      DARK.border,
      DARK.panel,
      DARK.background
    ])
    expect(variables['--color-blue-600']).not.toBe(DARK.accent)
    expect(scale(variables, 'blue')).toContain(DARK.accent)
    expect(preview.canvas).toBe(DARK.background)
    expect(variables['--color-canvas']).toBe(DARK.background)
    expect(preview.surface).toBe(DARK.panel)
    expect(preview.text).toBe(variables['--color-gray-100'])
  })

  it.each(PALETTES)(
    '$background · $accent: 모든 변수가 유효하고 slate는 gray와 같다',
    (palette) => {
      const { variables } = buildThemeVariables(palette)
      expect(Object.keys(variables).sort()).toEqual([...THEME_VARIABLE_NAMES].sort())
      for (const name of THEME_VARIABLE_NAMES) {
        // 톤은 숫자, 요약 카드는 다른 색 변수를 가리키는 var() (아래 카드 테스트), 차트 톤은 숫자 (아래)
        if (
          name.startsWith('--tone-') ||
          name.startsWith('--color-card-') ||
          name.startsWith('--chart-')
        )
          continue
        expect(variables[name], name).toMatch(/^#[0-9a-f]{6}$/)
      }
      // 가계부 도넛 카테고리 색의 톤: 채도 배율 0.75~1, 밝기 이동 없음
      expect(Number(variables['--chart-c'])).toBeGreaterThanOrEqual(0.75)
      expect(Number(variables['--chart-c'])).toBeLessThanOrEqual(1)
      expect(variables['--chart-l']).toBe('0')
      expect(scale(variables, 'slate')).toEqual(scale(variables, 'gray'))
      for (const family of TONE_FAMILIES) {
        const shift = Number(variables[`--tone-${family}-h`])
        const chroma = Number(variables[`--tone-${family}-c`])
        const lightness = Number(variables[`--tone-${family}-l`])
        expect(Number.isInteger(shift)).toBe(true)
        expect(Math.abs(shift)).toBeLessThanOrEqual(30)
        expect(chroma).toBeGreaterThanOrEqual(0.75)
        expect(chroma).toBeLessThanOrEqual(1)
        expect(lightness).toBeGreaterThanOrEqual(-0.06)
        expect(lightness).toBeLessThanOrEqual(0)
        if (paletteScheme(palette) === 'dark') expect(lightness).toBe(0)
      }
      // 강조색 둘레를 비워도 색 순서(의미 구분)는 그대로다
      expectToneOrder((family) => Number(variables[`--tone-${family}-h`]), 4)
    }
  )

  // 순백·색 범위 끝의 거의 흰 바탕(채도가 깎이는 경우)도 넣는다
  it.each([
    ...PALETTES,
    ...['#ffffff', '#fffff0', '#faf5f5', '#fff5f0', '#f0fff0'].map((background) => ({
      ...LIGHT,
      background
    }))
  ])(
    '$background · $accent: 밝은 화면이면 흰 카드·카드 안 옅은 바탕·앱 바탕이 서로 구별된다',
    (palette) => {
      const { scheme, variables } = buildThemeVariables(palette)
      if (scheme === 'dark') return
      expectSeparatedSurfaces(
        variables['--color-canvas'],
        variables['--color-gray-50'],
        variables['--color-gray-100']
      )
    }
  )

  it.each(PALETTES)('$background · $accent: 버튼 흰 글자와 본문 글자가 읽힌다', (palette) => {
    const { scheme, variables } = buildThemeVariables(palette)
    // 버튼 흰 글자 (WCAG AA)
    expect(contrastRatio('#ffffff', variables['--color-blue-600'])).toBeGreaterThanOrEqual(4.5)
    // 본문 글자 / 바탕 (고른 바탕색과 계산한 글자색)
    const text = variables[scheme === 'dark' ? '--color-gray-100' : '--color-gray-900']
    expect(contrastRatio(text, palette.background)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(PALETTES)(
    '$background · $accent: 강조 계열 스케일은 단계가 오를수록 어두워진다',
    (palette) => {
      const { variables } = buildThemeVariables(palette)
      for (const family of ['blue', 'sky', 'indigo', 'success']) {
        const levels = scale(variables, family).map(relativeLuminance)
        for (let i = 1; i < levels.length; i++) {
          expect(levels[i], `${family}-${THEME_STEPS[i]}`).toBeLessThanOrEqual(levels[i - 1])
        }
      }
    }
  )

  it('고른 색이 아닌 회색 단계도 단계가 오를수록 어두워진다 (보통 순서로 고른 경우)', () => {
    for (const palette of [LIGHT, DARK, ...Object.values(THEMES).map((theme) => theme.roles)]) {
      const levels = scale(buildThemeVariables(palette).variables, 'gray').map(relativeLuminance)
      for (let i = 1; i < levels.length; i++) {
        expect(levels[i], `${palette.background} gray-${THEME_STEPS[i]}`).toBeLessThanOrEqual(
          levels[i - 1]
        )
      }
    }
  })

  it('의미 색 채도는 강조색이 옅을수록 조금 낮추고(0.75~1), 차분한 밝은 팔레트는 조금 깊게 한다', () => {
    const vivid = buildThemeVariables({ ...LIGHT, accent: '#ff0000' }).variables
    const pale = buildThemeVariables({ ...LIGHT, accent: '#c9b59c' }).variables
    expect(vivid['--tone-emerald-c']).toBe('1.00')
    expect(pale['--tone-emerald-c']).toBe('0.75')
    // 차분한 강조색은 의미 색을 조금 깊게 (흙빛 테마처럼), 선명한 강조색은 밝기 그대로
    expect(vivid['--tone-emerald-l']).toBe('0')
    expect(pale['--tone-emerald-l']).toBe('-0.06')
    // 다크 화면은 차분한 강조색이어도 밝기를 옮기지 않는다
    expect(buildThemeVariables({ ...DARK, accent: '#c9b59c' }).variables['--tone-emerald-l']).toBe(
      '0'
    )
  })

  it('의미 색 색상은 강조색 둘레를 비운다 — 가까울수록 반대쪽으로 크게(최대 30°), 75° 밖은 그대로', () => {
    const shift = (accent: string, family: ToneFamily): number =>
      Number(buildThemeVariables({ ...LIGHT, accent }).variables[`--tone-${family}-h`])
    // 보라 강조색(#7c3aed, 색상 약 293°): 퍼플(304°)은 + 쪽으로 밀리고, 멀리 있는 시안(215°)·빨강은 그대로
    expect(shift(LIGHT.accent, 'purple')).toBeGreaterThan(15)
    expect(shift(LIGHT.accent, 'cyan')).toBe(0)
    expect(shift(LIGHT.accent, 'red')).toBe(0)
    // 초록 강조색(색상 약 153°): 드롭(emerald, 162°)은 청록 쪽(+)으로, 연두(lime, 131°)는 반대쪽(-)으로
    expect(shift('#2e9e5b', 'emerald')).toBeGreaterThan(20)
    expect(shift('#2e9e5b', 'lime')).toBeLessThan(-15)
    // 탠 강조색(린넨 #c9b59c, 색상 약 74°): 가계부(amber, 70°)는 주황 쪽(-)으로 크게
    expect(shift('#c9b59c', 'amber')).toBeLessThanOrEqual(-25)
    // 파랑 강조색(Tailwind blue-600): 드롭·가계부·실패 색은 그대로 (화이트 테마와 같은 색)
    for (const family of ['emerald', 'amber', 'rose'] as const) {
      expect(shift('#155dfc', family)).toBe(0)
    }
  })

  /** 강조색 색상을 한 바퀴 돌리며 만든 밝은 팔레트 — 선명한(채도 0.16)·차분한(0.07) 강조색 */
  const ACCENT_SWEEP = (['vivid', 'muted'] as const).flatMap((kind) =>
    Array.from({ length: 36 }, (_, i) => ({
      kind,
      palette: {
        background: '#fafafa',
        panel: '#f0f0f0',
        border: '#e0e0e0',
        accent: oklchToHex({ l: 0.55, c: kind === 'vivid' ? 0.16 : 0.07, h: i * 10 })
      }
    }))
  )

  /** 커스텀 변수로 의미 색 한 단계를 계산한다 (themes.css 3번 공통 블록과 같은 식) */
  const toned = (variables: Record<string, string>, family: ToneFamily, step: number): string =>
    tonedHex(family, step, {
      h: Number(variables[`--tone-${family}-h`]),
      c: Number(variables[`--tone-${family}-c`]),
      l: Number(variables[`--tone-${family}-l`])
    })

  it('어떤 색상의 강조색이어도 드롭(emerald)·가계부(amber)·실패(rose) 색이 강조 계열과 섞이지 않는다', () => {
    for (const { kind, palette } of ACCENT_SWEEP) {
      const { variables } = buildThemeVariables(palette)
      // 차분한 강조색은 의미 색 채도도 낮아(0.75배) 색상 차이가 거리로 덜 드러난다 (예전 규칙: 0.04 / 0.021)
      const minDistance = kind === 'vivid' ? 0.07 : 0.04
      for (const family of ['emerald', 'amber', 'rose'] as const) {
        for (const accentFamily of ['blue', 'indigo']) {
          for (const step of [500, 600]) {
            expect(
              oklabDistance(
                toned(variables, family, step),
                variables[`--color-${accentFamily}-${step}`]
              ),
              `${palette.accent} ${family}-${step} ~ ${accentFamily}-${step}`
            ).toBeGreaterThanOrEqual(minDistance)
          }
        }
      }
      expectToneOrder((family) => Number(variables[`--tone-${family}-h`]), 4)
    }
  })

  it('성공 색은 강조색 스케일 그대로, 빨강 계열 강조색이면 보색 스케일이라 실패(rose)와 구별된다', () => {
    const violet = buildThemeVariables(LIGHT).variables
    expect(scale(violet, 'success')).toEqual(scale(violet, 'blue'))
    // 코랄 민트 4색: 코랄 강조색(약 20°) → 아쿠아 성공 색 (팔레트 테마와 같은 선택)
    const coral = buildThemeVariables(THEMES.coral.roles).variables
    const successHue = hexToOklch(coral['--color-success-600']).h
    expect(Math.abs(successHue - (hexToOklch(THEMES.coral.roles.accent).h + 180))).toBeLessThan(5)
    for (const { palette } of ACCENT_SWEEP) {
      const { variables } = buildThemeVariables(palette)
      for (const step of [50, 300, 600]) {
        expect(
          oklabDistance(variables[`--color-success-${step}`], toned(variables, 'rose', step)),
          `${palette.accent} success-${step} ~ rose-${step}`
        ).toBeGreaterThanOrEqual(step === 50 ? 0.01 : 0.08)
      }
    }
  })

  it('결정·수익 색은 파랑 계열 강조색이면 강조색 그대로, 아니면 파랑이라 손실·드롭·가계부 색과 구별된다', () => {
    const blueAccent = buildThemeVariables({ ...LIGHT, accent: '#2563eb' }).variables
    expect(scale(blueAccent, 'income')).toEqual(scale(blueAccent, 'blue'))
    // 코랄 민트 4색: 코랄 강조색 → 파랑 (번 돈이 손실처럼 빨갛게 보이지 않게)
    const coral = buildThemeVariables(THEMES.coral.roles).variables
    expect(Math.abs(hexToOklch(coral['--color-income-600']).h - 262.9)).toBeLessThan(5)
    // 회색 강조색이어도 번 돈은 색이 있다
    const grayAccent = buildThemeVariables({ ...LIGHT, accent: '#6b7280' }).variables
    expect(hexToOklch(grayAccent['--color-income-600']).c).toBeGreaterThanOrEqual(0.07)
    for (const { palette } of ACCENT_SWEEP) {
      const { variables } = buildThemeVariables(palette)
      for (const step of [500, 600]) {
        for (const family of ['rose', 'emerald', 'amber'] as const) {
          expect(
            oklabDistance(variables[`--color-income-${step}`], toned(variables, family, step)),
            `${palette.accent} income-${step} ~ ${family}-${step}`
          ).toBeGreaterThanOrEqual(0.07)
        }
      }
    }
  })

  it('강조색·회색 계열이 모두 무채색이면 색상을 옮기지 않는다', () => {
    const gray: ThemePalette = {
      background: '#fafafa',
      panel: '#f0f0f0',
      border: '#e0e0e0',
      accent: '#555555'
    }
    const { variables } = buildThemeVariables(gray)
    for (const family of TONE_FAMILIES) expect(variables[`--tone-${family}-h`]).toBe('0')
  })

  it.each([LIGHT, DARK, ...Object.values(THEMES).map((theme) => theme.roles)])(
    '$background · $accent: 대시보드 요약 카드는 기준 색상 둘레의 유사색 넷이고 흰 글자 대비가 3 이상이다',
    (palette) => {
      const { variables } = buildThemeVariables(palette)
      const read = (variable: string): string => {
        const found = variables[variable]
        if (found === undefined) throw new Error(`${variable} 없음`)
        return found
      }
      for (const card of ['forecast', 'goal', 'realized', 'point']) {
        for (const edge of ['start', 'end']) {
          const variable = `--color-card-${card}-${edge}`
          expect(read(variable)).toMatch(/^#[0-9a-f]{6}$/)
          const hex = resolveColorReference(read(variable), read)
          expect(whiteTextContrast(hex), `${variable} ${hex}`).toBeGreaterThanOrEqual(3)
        }
      }
      const accent = hexToOklch(palette.accent)
      const tint = [palette.background, palette.panel, palette.border]
        .map(hexToOklch)
        .reduce((most, color) => (color.c > most.c ? color : most))
      expectHarmoniousCards(
        ['forecast', 'goal', 'realized', 'point'].map((card) => read(`--color-card-${card}-start`)),
        [accent.c >= 0.02 ? accent.h : tint.h]
      )
    }
  )

  it('무채색 팔레트는 카드 넷을 밝기로 구별한다', () => {
    const gray: ThemePalette = {
      background: '#fafafa',
      panel: '#f0f0f0',
      border: '#e0e0e0',
      accent: '#555555'
    }
    const { variables } = buildThemeVariables(gray)
    const starts = ['forecast', 'goal', 'realized', 'point'].map(
      (card) => variables[`--color-card-${card}-start`]
    )
    expectHarmoniousCards(starts, [])
    for (const start of starts) expect(whiteTextContrast(start)).toBeGreaterThanOrEqual(3)
  })
})
