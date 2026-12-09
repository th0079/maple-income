import { contrastRatio, hexToOklch, oklabDistance } from './color'
import { SUMMARY_CARDS, buildThemeVariables, summaryCardStops } from './themePalette'
import {
  LEGACY_CARD_COLORS,
  THEMES,
  type CardStyle,
  type SummaryCard,
  type SummaryCardColors,
  type ThemeId,
  type ThemePalette
} from './tokens'

/**
 * 대시보드 요약 카드 색 직접 고르기 (설정 > 테마 > 세부 설정, DESIGN_SYSTEM.md §10.6).
 * 카드마다 시작 색 하나를 고르면 끝 색은 테마 템플릿과 같은 규칙(summaryCardStops: 밝기 −0.08 · 색상 +6°)으로 만든다.
 * 고른 색은 테마마다 따로 저장하고(utils/theme.ts), applyTheme이 --color-card-* 8개를 <html> 인라인으로 달아
 * 테마 기본값(theme.css·themes.css·커스텀 계산값)보다 우선한다.
 */

/** 카드 색 변수 8개 (카드마다 시작·끝) */
export const CARD_COLOR_VARIABLE_NAMES: readonly string[] = SUMMARY_CARDS.flatMap((card) => [
  `--color-card-${card}-start`,
  `--color-card-${card}-end`
])

/** 카드 글자(흰색)가 읽히는 최소 대비 — 큰 글자 기준, 테마 템플릿 규칙과 같다 (§10.5 4번) */
export const CARD_MIN_WHITE_CONTRAST = 3
/** 두 카드의 시작 색이 이보다 가까우면 거의 같은 색으로 본다 — 테마 템플릿 규칙과 같다 (§10.5 1번) */
export const CARD_MIN_DISTANCE = 0.06

/** 고른 시작 색 4개 → 카드 색 변수 8개. 시작은 고른 색 그대로, 끝은 같은 색이 깊어지는 쪽 */
export function cardColorVariables(colors: SummaryCardColors): Record<string, string> {
  const variables: Record<string, string> = {}
  for (const card of SUMMARY_CARDS) {
    const start = colors[card].toLowerCase()
    variables[`--color-card-${card}-start`] = start
    variables[`--color-card-${card}-end`] = summaryCardStops(hexToOklch(start))[1]
  }
  return variables
}

/**
 * 테마 기본 카드 시작 색 — 직접 고르기의 처음 값. 화이트·다크는 카드 색 방식(신규·기존)에 따라,
 * 커스텀은 저장된 4색으로 계산한 템플릿 색
 */
export function defaultCardColors(
  theme: ThemeId,
  { customPalette, cardStyle }: { customPalette: ThemePalette; cardStyle: CardStyle }
): SummaryCardColors {
  let colors: SummaryCardColors
  if (theme === 'custom') {
    const { variables } = buildThemeVariables(customPalette)
    colors = Object.fromEntries(
      SUMMARY_CARDS.map((card) => [card, variables[`--color-card-${card}-start`]])
    ) as SummaryCardColors
  } else if ((theme === 'light' || theme === 'dark') && cardStyle === 'legacy') {
    colors = LEGACY_CARD_COLORS
  } else {
    colors = THEMES[theme].cards
  }
  return Object.fromEntries(
    SUMMARY_CARDS.map((card) => [card, colors[card].toLowerCase()])
  ) as SummaryCardColors
}

export function isSameCardColors(a: SummaryCardColors, b: SummaryCardColors): boolean {
  return SUMMARY_CARDS.every((card) => a[card].toLowerCase() === b[card].toLowerCase())
}

/** [적용]할 때 저장할 색 — 테마 기본 색과 같으면 따로 저장하지 않는다(null: 직접 고른 색을 지운다) */
export function cardColorsToSave(
  draft: SummaryCardColors,
  defaults: SummaryCardColors
): SummaryCardColors | null {
  if (isSameCardColors(draft, defaults)) return null
  return Object.fromEntries(
    SUMMARY_CARDS.map((card) => [card, draft[card].toLowerCase()])
  ) as SummaryCardColors
}

export interface CardColorIssues {
  /** 흰 글자 대비가 CARD_MIN_WHITE_CONTRAST보다 낮은 카드 */
  lowContrast: SummaryCard[]
  /** 시작 색이 CARD_MIN_DISTANCE보다 가까운 카드 짝 */
  similar: Array<[SummaryCard, SummaryCard]>
}

/** 고른 색의 문제 — 편집기가 안내만 하고 적용은 막지 않는다 */
export function cardColorIssues(colors: SummaryCardColors): CardColorIssues {
  const lowContrast = SUMMARY_CARDS.filter(
    (card) => contrastRatio('#ffffff', colors[card]) < CARD_MIN_WHITE_CONTRAST
  )
  const similar: Array<[SummaryCard, SummaryCard]> = []
  SUMMARY_CARDS.forEach((card, i) => {
    for (const other of SUMMARY_CARDS.slice(i + 1)) {
      if (oklabDistance(colors[card], colors[other]) < CARD_MIN_DISTANCE)
        similar.push([card, other])
    }
  })
  return { lowContrast, similar }
}
