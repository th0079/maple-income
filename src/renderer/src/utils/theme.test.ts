import { describe, expect, it } from 'vitest'
import {
  CARD_COLOR_VARIABLE_NAMES,
  DEFAULT_CUSTOM_PALETTE,
  THEMES,
  THEME_IDS,
  THEME_VARIABLE_NAMES,
  buildThemeVariables,
  cardColorVariables
} from '../design-system'
import {
  CARD_COLORS_STORAGE_KEY,
  CARD_STYLE_STORAGE_KEY,
  CUSTOM_PALETTE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyTheme,
  parseCardColorOverrides,
  parseCardColors,
  parseThemePalette,
  readStoredCardColors,
  readStoredCardStyle,
  readStoredCustomPalette,
  readStoredTheme,
  storeCardColors,
  storeCardStyle,
  storeCustomPalette,
  storeTheme,
  themeCanvasColor,
  themeScheme
} from './theme'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, String(value)),
    removeItem: (key) => void values.delete(key),
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size
    }
  }
}

const throwingStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  }
}

type FakeRoot = Pick<HTMLElement, 'dataset' | 'classList' | 'style'> & {
  properties: Map<string, string>
}

function fakeRoot(classes: string[] = []): FakeRoot {
  const set = new Set(classes)
  const properties = new Map<string, string>()
  return {
    properties,
    style: {
      setProperty: (name: string, value: string) => void properties.set(name, value),
      removeProperty: (name: string) => {
        const previous = properties.get(name) ?? ''
        properties.delete(name)
        return previous
      }
    } as unknown as CSSStyleDeclaration,
    dataset: {} as DOMStringMap,
    classList: {
      toggle: (name: string, force?: boolean) => {
        const on = force ?? !set.has(name)
        if (on) set.add(name)
        else set.delete(name)
        return on
      },
      contains: (name: string) => set.has(name)
    } as unknown as DOMTokenList
  }
}

describe('저장된 테마 읽기', () => {
  it('고른 적이 없으면 기본 테마(다크)', () => {
    expect(readStoredTheme(memoryStorage())).toBe('dark')
  })

  it('고른 테마를 그대로 돌려준다', () => {
    for (const theme of THEME_IDS) {
      expect(readStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: theme }))).toBe(theme)
    }
  })

  it('테마 선택 이전의 다크 모드 토글 값을 이어받는다 (직접 끈 경우 화이트 유지)', () => {
    expect(readStoredTheme(memoryStorage({ darkMode: 'true' }))).toBe('dark')
    expect(readStoredTheme(memoryStorage({ darkMode: 'false' }))).toBe('light')
  })

  it('새 테마 값이 예전 토글 값보다 우선한다', () => {
    expect(readStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'sage', darkMode: 'true' }))).toBe(
      'sage'
    )
  })

  it('알 수 없는 값은 무시하고 예전 토글 값 → 기본 테마 순으로 정한다', () => {
    expect(readStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'neon' }))).toBe('dark')
    expect(readStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'neon', darkMode: 'false' }))).toBe(
      'light'
    )
  })

  it('저장소를 읽지 못하면 기본 테마', () => {
    expect(readStoredTheme(throwingStorage)).toBe('dark')
  })
})

describe('테마 저장', () => {
  it('고른 테마를 저장하면 다시 읽힌다', () => {
    const storage = memoryStorage({ darkMode: 'true' })
    storeTheme('coral', storage)
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('coral')
    expect(readStoredTheme(storage)).toBe('coral')
  })

  it('저장소에 쓰지 못해도 오류를 던지지 않는다', () => {
    expect(() => storeTheme('sage', throwingStorage)).not.toThrow()
  })
})

describe('저장된 카드 색 방식 읽기', () => {
  it('고른 적이 없으면 기본값(기존: legacy)', () => {
    expect(readStoredCardStyle(memoryStorage())).toBe('legacy')
  })

  it('고른 방식을 그대로 돌려준다 (new / legacy)', () => {
    expect(readStoredCardStyle(memoryStorage({ [CARD_STYLE_STORAGE_KEY]: 'legacy' }))).toBe(
      'legacy'
    )
    expect(readStoredCardStyle(memoryStorage({ [CARD_STYLE_STORAGE_KEY]: 'new' }))).toBe('new')
  })

  it('알 수 없는 값은 기본값(legacy)', () => {
    expect(readStoredCardStyle(memoryStorage({ [CARD_STYLE_STORAGE_KEY]: 'invalid' }))).toBe(
      'legacy'
    )
  })

  it('저장소를 읽지 못하면 기본값(legacy)', () => {
    expect(readStoredCardStyle(throwingStorage)).toBe('legacy')
  })
})

describe('카드 색 방식 저장', () => {
  it('고른 방식을 저장하면 다시 읽힌다', () => {
    const storage = memoryStorage()
    storeCardStyle('legacy', storage)
    expect(storage.getItem(CARD_STYLE_STORAGE_KEY)).toBe('legacy')
    expect(readStoredCardStyle(storage)).toBe('legacy')
  })

  it('저장소에 쓰지 못해도 오류를 던지지 않는다', () => {
    expect(() => storeCardStyle('legacy', throwingStorage)).not.toThrow()
  })
})

describe('테마 적용', () => {
  it('다크·미드나잇만 dark 클래스를 켜고, 모든 테마가 data-theme을 남긴다', () => {
    const root = fakeRoot()
    for (const theme of ['dark', 'midnight'] as const) {
      applyTheme(theme, { root })
      expect(root.dataset.theme).toBe(theme)
      expect(root.classList.contains('dark')).toBe(true)
    }
    for (const theme of ['light', 'sage', 'coral', 'linen'] as const) {
      applyTheme(theme, { root })
      expect(root.dataset.theme).toBe(theme)
      expect(root.classList.contains('dark')).toBe(false)
    }
    expect(root.properties.size).toBe(0)
  })

  it('커스텀은 팔레트로 계산한 색 변수를 달고, 다른 테마로 바꾸면 모두 지운다', () => {
    const root = fakeRoot()
    applyTheme('custom', { root, customPalette: THEMES.linen.roles })
    expect(root.dataset.theme).toBe('custom')
    expect(root.classList.contains('dark')).toBe(false)
    expect([...root.properties.keys()].sort()).toEqual([...THEME_VARIABLE_NAMES].sort())
    expect(root.properties.get('--color-canvas')).toBe('#f3f1ee')
    expect(root.properties.get('--color-gray-50')).toBe('#f9f8f6')

    applyTheme('sage', { root })
    expect(root.dataset.theme).toBe('sage')
    expect(root.properties.size).toBe(0)
  })

  it('커스텀은 바탕이 어두우면 dark 클래스를 켠다', () => {
    const root = fakeRoot()
    applyTheme('custom', { root, customPalette: THEMES.midnight.roles })
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.properties.get('--color-gray-900')).toBe('#010736')
    applyTheme('custom', { root, customPalette: THEMES.sage.roles })
    expect(root.classList.contains('dark')).toBe(false)
  })

  it('밝은/다크 화면 판단: 미리 만든 테마는 목록 값, 커스텀은 바탕 밝기', () => {
    expect(themeScheme('dark', DEFAULT_CUSTOM_PALETTE)).toBe('dark')
    expect(themeScheme('linen', DEFAULT_CUSTOM_PALETTE)).toBe('light')
    expect(themeScheme('custom', THEMES.midnight.roles)).toBe('dark')
    expect(themeScheme('custom', THEMES.coral.roles)).toBe('light')
  })

  it('화이트·다크 테마에서 cardStyle="legacy"면 data-card-style="legacy"를 달고, "new"면 지운다', () => {
    const root = fakeRoot()
    for (const theme of ['light', 'dark'] as const) {
      applyTheme(theme, { root, cardStyle: 'legacy' })
      expect(root.dataset.cardStyle).toBe('legacy')

      applyTheme(theme, { root, cardStyle: 'new' })
      expect(root.dataset.cardStyle).toBeUndefined()
    }
  })

  it('팔레트·커스텀 테마에서는 cardStyle="legacy"여도 data-card-style을 달지 않고, 테마 전환 시 지운다', () => {
    const root = fakeRoot()
    // 화이트에서 기존 카드 색 적용
    applyTheme('light', { root, cardStyle: 'legacy' })
    expect(root.dataset.cardStyle).toBe('legacy')

    // 팔레트 테마로 바꾸면 cardStyle이 legacy여도 data-card-style이 지워진다
    for (const theme of ['sage', 'coral', 'midnight', 'linen'] as const) {
      applyTheme(theme, { root, cardStyle: 'legacy' })
      expect(root.dataset.cardStyle).toBeUndefined()
    }

    // 커스텀 테마도 마찬가지로 지워진다
    applyTheme('custom', { root, cardStyle: 'legacy' })
    expect(root.dataset.cardStyle).toBeUndefined()
  })
})

describe('커스텀 팔레트 저장', () => {
  const palette = { background: '#101010', panel: '#202020', border: '#303030', accent: '#E9C46A' }

  it('4색이 모두 #rrggbb여야 받고, 소문자로 맞춘다', () => {
    expect(parseThemePalette(palette)).toEqual({ ...palette, accent: '#e9c46a' })
    expect(parseThemePalette({ ...palette, accent: '#abc' })).toBeNull()
    expect(parseThemePalette({ ...palette, border: undefined })).toBeNull()
    expect(parseThemePalette('#101010')).toBeNull()
    expect(parseThemePalette(null)).toBeNull()
  })

  it('저장한 팔레트를 다시 읽고, 없거나 깨졌으면 기본 팔레트', () => {
    const storage = memoryStorage()
    expect(readStoredCustomPalette(storage)).toEqual(DEFAULT_CUSTOM_PALETTE)
    storeCustomPalette(palette, storage)
    expect(storage.getItem(CUSTOM_PALETTE_STORAGE_KEY)).toBe(JSON.stringify(palette))
    expect(readStoredCustomPalette(storage)).toEqual({ ...palette, accent: '#e9c46a' })

    expect(
      readStoredCustomPalette(memoryStorage({ [CUSTOM_PALETTE_STORAGE_KEY]: '{깨진' }))
    ).toEqual(DEFAULT_CUSTOM_PALETTE)
    expect(readStoredCustomPalette(throwingStorage)).toEqual(DEFAULT_CUSTOM_PALETTE)
    expect(() => storeCustomPalette(palette, throwingStorage)).not.toThrow()
  })

  it('기본 팔레트를 고쳐도 다음에 읽는 기본값은 바뀌지 않는다 (복사본을 돌려준다)', () => {
    const first = readStoredCustomPalette(memoryStorage())
    first.accent = '#000000'
    expect(readStoredCustomPalette(memoryStorage()).accent).toBe(DEFAULT_CUSTOM_PALETTE.accent)
  })
})

describe('테마별로 직접 고른 대시보드 카드 색', () => {
  const colors = { forecast: '#1F4E79', goal: '#7b2d5b', realized: '#2f6b3a', point: '#5b4a8a' }
  const lower = { ...colors, forecast: '#1f4e79' }

  it('카드 4종이 모두 #rrggbb여야 받고, 소문자로 맞춘다', () => {
    expect(parseCardColors(colors)).toEqual(lower)
    expect(parseCardColors({ ...colors, point: '#abc' })).toBeNull()
    expect(parseCardColors({ ...colors, goal: undefined })).toBeNull()
    expect(parseCardColors('#1f4e79')).toBeNull()
    expect(parseCardColors(null)).toBeNull()
  })

  it('테마별 값에서 알 수 없는 테마·깨진 색은 버리고 나머지만 받는다', () => {
    expect(
      parseCardColorOverrides({
        dark: colors,
        sage: { ...colors, goal: 'red' },
        neon: colors,
        custom: lower
      })
    ).toEqual({ dark: lower, custom: lower })
    expect(parseCardColorOverrides('dark')).toEqual({})
    expect(parseCardColorOverrides(null)).toEqual({})
  })

  it('저장한 값을 다시 읽고, 없거나 깨졌으면 빈 값(모든 테마가 기본 카드 색)', () => {
    const storage = memoryStorage()
    expect(readStoredCardColors(storage)).toEqual({})
    storeCardColors({ linen: lower }, storage)
    expect(storage.getItem(CARD_COLORS_STORAGE_KEY)).toBe(JSON.stringify({ linen: lower }))
    expect(readStoredCardColors(storage)).toEqual({ linen: lower })

    expect(readStoredCardColors(memoryStorage({ [CARD_COLORS_STORAGE_KEY]: '{깨진' }))).toEqual({})
    expect(readStoredCardColors(throwingStorage)).toEqual({})
    expect(() => storeCardColors({ linen: lower }, throwingStorage)).not.toThrow()
  })

  it('그 테마의 카드 색을 골랐으면 카드 색 변수 8개를 인라인으로 덮어쓰고, 고르지 않은 테마로 바꾸면 지운다', () => {
    const root = fakeRoot()
    const cardColors = { dark: lower }
    applyTheme('dark', { root, cardColors, cardStyle: 'legacy' })
    expect(Object.fromEntries(root.properties)).toEqual(cardColorVariables(lower))
    // legacy 속성은 그대로 달지만 인라인 변수가 우선한다
    expect(root.dataset.cardStyle).toBe('legacy')

    applyTheme('light', { root, cardColors })
    expect(root.properties.size).toBe(0)
    applyTheme('dark', { root, cardColors })
    applyTheme('sage', { root, cardColors: {} })
    expect(root.properties.size).toBe(0)
  })

  it('커스텀은 계산한 변수를 달되 카드 색은 직접 고른 색이 우선하고, 지우면 계산값으로 돌아간다', () => {
    const root = fakeRoot()
    const palette = THEMES.coral.roles
    applyTheme('custom', { root, customPalette: palette, cardColors: { custom: lower } })
    expect([...root.properties.keys()].sort()).toEqual([...THEME_VARIABLE_NAMES].sort())
    const own = cardColorVariables(lower)
    for (const name of CARD_COLOR_VARIABLE_NAMES) expect(root.properties.get(name)).toBe(own[name])
    expect(root.properties.get('--color-gray-50')).toBe(
      buildThemeVariables(palette).variables['--color-gray-50']
    )

    applyTheme('custom', { root, customPalette: palette, cardColors: {} })
    const computed = buildThemeVariables(palette).variables
    for (const name of CARD_COLOR_VARIABLE_NAMES)
      expect(root.properties.get(name)).toBe(computed[name])
  })
})

describe('창 바탕색 (다시 불러올 때 흰 화면 방지)', () => {
  it('미리 만든 테마는 앱 바탕색(미리보기 바탕), 커스텀은 고른 바탕색으로 계산한 값', () => {
    expect(themeCanvasColor('light', DEFAULT_CUSTOM_PALETTE)).toBe('#f9fafb')
    expect(themeCanvasColor('dark', DEFAULT_CUSTOM_PALETTE)).toBe('#101828')
    expect(themeCanvasColor('midnight', DEFAULT_CUSTOM_PALETTE)).toBe(
      THEMES.midnight.preview.canvas.toLowerCase()
    )
    expect(themeCanvasColor('custom', THEMES.midnight.roles)).toBe('#010736')
    for (const theme of THEME_IDS) {
      expect(themeCanvasColor(theme, DEFAULT_CUSTOM_PALETTE)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
