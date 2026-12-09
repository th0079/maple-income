import {
  DEFAULT_CARD_STYLE,
  DEFAULT_CUSTOM_PALETTE,
  DEFAULT_THEME,
  SUMMARY_CARDS,
  THEMES,
  THEME_IDS,
  THEME_VARIABLE_NAMES,
  buildThemeVariables,
  cardColorVariables,
  isCardStyle,
  isHexColor,
  isThemeId,
  paletteScheme,
  type CardStyle,
  type SummaryCardColors,
  type ThemeId,
  type ThemePalette,
  type ThemeScheme
} from '../design-system'

/**
 * 고른 테마와 커스텀 팔레트는 기기마다 localStorage에 둔다 (설정 DB·클라우드 동기화 대상 아님).
 * 사냥 위젯 창도 같은 저장소를 읽고, storage 이벤트로 바뀐 테마를 바로 따른다.
 */
export const THEME_STORAGE_KEY = 'theme'

/** 커스텀 테마의 4색 (JSON: { background, panel, border, accent }) */
export const CUSTOM_PALETTE_STORAGE_KEY = 'customTheme'

/** 화이트·다크 테마의 대시보드 카드 색 방식 ('new' | 'legacy') */
export const CARD_STYLE_STORAGE_KEY = 'cardStyle'

/** 대시보드 카드 색을 직접 고른 테마별 시작 색 (JSON: { [테마]: { forecast, goal, realized, point } }) */
export const CARD_COLORS_STORAGE_KEY = 'cardColors'

/** 테마 → 직접 고른 카드 색. 없는 테마는 테마 기본 카드 색을 쓴다 */
export type CardColorOverrides = Partial<Record<ThemeId, SummaryCardColors>>

/** 테마 선택 이전의 다크 모드 토글 값('true' | 'false'). 이전 선택을 이어받는 데만 읽는다 */
const LEGACY_DARK_MODE_KEY = 'darkMode'

type ThemeReader = Pick<Storage, 'getItem'>
type ThemeWriter = Pick<Storage, 'setItem'>

/** 저장된 테마. 고른 적이 없으면 예전 다크 모드 토글 값을 따르고, 그것도 없으면 기본(다크) */
export function readStoredTheme(storage?: ThemeReader): ThemeId {
  try {
    const reader = storage ?? localStorage
    const saved = reader.getItem(THEME_STORAGE_KEY)
    if (isThemeId(saved)) return saved
    // 예전 토글은 화이트가 기본이라 'false'는 다크를 켰다가 직접 끈 경우다 — 화이트를 유지한다
    const legacy = reader.getItem(LEGACY_DARK_MODE_KEY)
    if (legacy === 'true') return 'dark'
    if (legacy === 'false') return 'light'
  } catch {
    // 저장소를 읽지 못하면 기본 테마
  }
  return DEFAULT_THEME
}

export function storeTheme(theme: ThemeId, storage?: ThemeWriter): void {
  try {
    const writer = storage ?? localStorage
    writer.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // 기억하지 못해도 이번 실행에는 적용된다
  }
}

/** 4색이 모두 #rrggbb인 팔레트만 받아 소문자로 맞춘다 (아니면 null) */
export function parseThemePalette(value: unknown): ThemePalette | null {
  if (!value || typeof value !== 'object') return null
  const { background, panel, border, accent } = value as Record<string, unknown>
  if (!isHexColor(background) || !isHexColor(panel) || !isHexColor(border) || !isHexColor(accent)) {
    return null
  }
  return {
    background: background.toLowerCase(),
    panel: panel.toLowerCase(),
    border: border.toLowerCase(),
    accent: accent.toLowerCase()
  }
}

/** 저장된 커스텀 팔레트. 없거나 깨졌으면 기본 팔레트 */
export function readStoredCustomPalette(storage?: ThemeReader): ThemePalette {
  try {
    const raw = (storage ?? localStorage).getItem(CUSTOM_PALETTE_STORAGE_KEY)
    const parsed = raw ? parseThemePalette(JSON.parse(raw)) : null
    if (parsed) return parsed
  } catch {
    // 읽지 못하거나 JSON이 깨졌으면 기본 팔레트
  }
  return { ...DEFAULT_CUSTOM_PALETTE }
}

export function storeCustomPalette(palette: ThemePalette, storage?: ThemeWriter): void {
  try {
    const writer = storage ?? localStorage
    writer.setItem(CUSTOM_PALETTE_STORAGE_KEY, JSON.stringify(palette))
  } catch {
    // 기억하지 못해도 이번 실행에는 적용된다
  }
}

/** 저장된 카드 색 방식. 없거나 알 수 없으면 기본값('legacy') */
export function readStoredCardStyle(storage?: ThemeReader): CardStyle {
  try {
    const saved = (storage ?? localStorage).getItem(CARD_STYLE_STORAGE_KEY)
    if (isCardStyle(saved)) return saved
  } catch {
    // 읽지 못하면 기본값
  }
  return DEFAULT_CARD_STYLE
}

export function storeCardStyle(cardStyle: CardStyle, storage?: ThemeWriter): void {
  try {
    const writer = storage ?? localStorage
    writer.setItem(CARD_STYLE_STORAGE_KEY, cardStyle)
  } catch {
    // 기억하지 못해도 이번 실행에는 적용된다
  }
}

/** 카드 4종이 모두 #rrggbb인 색만 받아 소문자로 맞춘다 (아니면 null) */
export function parseCardColors(value: unknown): SummaryCardColors | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const colors: Partial<SummaryCardColors> = {}
  for (const card of SUMMARY_CARDS) {
    const color = record[card]
    if (!isHexColor(color)) return null
    colors[card] = color.toLowerCase()
  }
  return colors as SummaryCardColors
}

/** 테마별 카드 색 — 알 수 없는 테마·깨진 색은 버리고 나머지만 받는다 */
export function parseCardColorOverrides(value: unknown): CardColorOverrides {
  const overrides: CardColorOverrides = {}
  if (!value || typeof value !== 'object') return overrides
  for (const theme of THEME_IDS) {
    const colors = parseCardColors((value as Record<string, unknown>)[theme])
    if (colors) overrides[theme] = colors
  }
  return overrides
}

/** 저장된 테마별 카드 색. 없거나 깨졌으면 빈 값(모든 테마가 기본 카드 색) */
export function readStoredCardColors(storage?: ThemeReader): CardColorOverrides {
  try {
    const raw = (storage ?? localStorage).getItem(CARD_COLORS_STORAGE_KEY)
    return raw ? parseCardColorOverrides(JSON.parse(raw)) : {}
  } catch {
    // 읽지 못하거나 JSON이 깨졌으면 기본 카드 색
    return {}
  }
}

export function storeCardColors(overrides: CardColorOverrides, storage?: ThemeWriter): void {
  try {
    const writer = storage ?? localStorage
    writer.setItem(CARD_COLORS_STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // 기억하지 못해도 이번 실행에는 적용된다
  }
}

/** 테마의 앱 바탕색(#rrggbb, bg-canvas / 다크 gray-900) — 창 바탕색으로 써서 다시 불러올 때 흰 화면을 막는다 */
export function themeCanvasColor(theme: ThemeId, customPalette: ThemePalette): string {
  const canvas =
    theme === 'custom'
      ? buildThemeVariables(customPalette).preview.canvas
      : THEMES[theme].preview.canvas
  return canvas.toLowerCase()
}

/** 밝은 화면인지 다크 화면인지 — 커스텀은 고른 바탕색의 밝기로 정한다 */
export function themeScheme(theme: ThemeId, customPalette: ThemePalette): ThemeScheme {
  return theme === 'custom' ? paletteScheme(customPalette) : THEMES[theme].scheme
}

type ThemeRoot = Pick<HTMLElement, 'dataset' | 'classList' | 'style'>

/**
 * <html data-theme>와 dark 클래스(화면 코드의 dark: 변형)를 테마에 맞춘다.
 * 커스텀이면 팔레트로 계산한 색 변수를 <html> 인라인 스타일로 달고, 다른 테마로 바꾸면 지운다
 * (인라인 스타일이 themes.css의 테마 규칙보다 우선하므로 남겨 두면 안 된다).
 * 화이트·다크 테마에서 대시보드 카드 색을 'legacy'로 고른 경우 <html data-card-style="legacy">를 달고,
 * 그 외(신규 색 또는 팔레트·커스텀 테마)는 속성을 지운다.
 * 그 테마의 카드 색을 직접 골랐으면(cardColors) 카드 색 변수 8개를 인라인으로 덮어써 테마 기본값·legacy보다 우선한다.
 * 고른 색이 없으면 위에서 지운(또는 커스텀 계산값으로 다시 단) 값이 그대로 남는다.
 */
export function applyTheme(
  theme: ThemeId,
  options: {
    customPalette?: ThemePalette
    cardStyle?: CardStyle
    cardColors?: CardColorOverrides
    root?: ThemeRoot
  } = {}
): void {
  const root = options.root ?? document.documentElement
  const customPalette = options.customPalette ?? DEFAULT_CUSTOM_PALETTE
  const cardStyle = options.cardStyle ?? DEFAULT_CARD_STYLE
  root.dataset.theme = theme
  if (theme === 'custom') {
    const { variables } = buildThemeVariables(customPalette)
    for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value)
  } else {
    for (const name of THEME_VARIABLE_NAMES) root.style.removeProperty(name)
  }
  const cardColors = options.cardColors?.[theme]
  if (cardColors) {
    for (const [name, value] of Object.entries(cardColorVariables(cardColors))) {
      root.style.setProperty(name, value)
    }
  }
  root.classList.toggle('dark', themeScheme(theme, customPalette) === 'dark')

  if ((theme === 'light' || theme === 'dark') && cardStyle === 'legacy') {
    root.dataset.cardStyle = 'legacy'
  } else {
    delete root.dataset.cardStyle
  }
}
