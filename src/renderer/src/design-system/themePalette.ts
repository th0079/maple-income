import { contrastRatio, hexToOklch, oklabDistance, oklchToHex, type Oklch } from './color'
import type { ThemePalette, ThemePreviewColors, ThemeScheme } from './tokens/themes'

/**
 * 커스텀 테마 — 사용자가 고른 4색(바탕·보조 바탕·테두리·강조)으로 Tailwind 팔레트 변수 전체를 만든다.
 * themes.css의 팔레트 테마를 손으로 만든 규칙을 그대로 계산으로 옮겼다 (DESIGN_SYSTEM.md §10).
 *
 * - 바탕이 어두우면(OKLCH L < 0.55) 다크 테마: 바탕 → gray-900, 보조 바탕 → gray-800(카드·사이드바),
 *   테두리 → gray-700. 밝으면 바탕 → canvas(앱 바탕)·gray-50, 보조 바탕 → gray-100(hover·탭·칩), 테두리 → gray-200,
 *   gray-50(카드 안 옅은 바탕)과 canvas는 lightSurfaces로 흰 카드·서로에게서 떼어 놓는다(바탕이 거의 흰색이면 canvas를 짙게).
 *   나머지 단계는 Tailwind gray와 같은 밝기에 고른 색의 색상(hue)을 옅게 입혀 글자 대비를 유지한다.
 * - 강조색 → blue(주 강조색)와 그 짝 sky·indigo. blue-600(채움 버튼)은 흰 글자 대비 4.5(WCAG AA)가
 *   되면 강조색 그대로, 아니면 같은 색상·채도로 대비 4.5가 될 때까지 어둡게 하고 강조색은 밝기가 가장
 *   가까운 밝은 단계에 그대로 둔다.
 * - 나머지 유채색(의미 색)은 톤을 새로 정한다(--tone-<색>-h·-c·-l, themes.css 3번 공통 블록): 강조색과 가까운
 *   색은 강조색 반대쪽으로 밀어 강조색 둘레를 비우고(드롭·가계부·실패 색이 강조색과 섞이지 않게),
 *   채도는 강조색에 비례, 차분한 밝은 팔레트는 조금 깊게.
 * - 성공 색(success, theme.css)은 강조색 스케일 그대로. 강조색이 실패색과 같은 빨강 계열이면 보색 스케일.
 * - 결정·수익 색(income, theme.css)은 강조색이 파랑 계열이면 강조색 스케일 그대로, 아니면(빨강·초록·갈색 강조색,
 *   색 없는 회색 강조색) Tailwind blue 색상의 스케일 — 번 돈이 손실·드롭·가계부 색처럼 보이지 않게.
 */

export const THEME_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const

/** 팔레트에서 만드는 색 스케일 (slate는 gray와 같은 값, success는 blue 또는 그 보색, income은 blue 또는 파랑) */
export const THEME_SCALE_FAMILIES = [
  'gray',
  'slate',
  'sky',
  'blue',
  'indigo',
  'success',
  'income'
] as const

/** 커스텀 테마가 <html>에 직접 다는 변수 이름 전체 (테마를 바꿀 때 지우는 목록) */
/** 의미 색 — 테마마다 색상을 옮기고 채도를 곱해 톤을 맞추는 Tailwind 기본 색 (themes.css 3번 공통 블록) */
export const TONE_FAMILIES = [
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose'
] as const

export type ToneFamily = (typeof TONE_FAMILIES)[number]

/** Tailwind v4 기본 팔레트 500단계의 색상(hue, 도) — 톤 이동 계산과 색 순서 검사에 쓴다 */
export const TAILWIND_TONE_HUE: Record<ToneFamily, number> = {
  red: 25.331,
  orange: 47.604,
  amber: 70.08,
  yellow: 86.047,
  lime: 130.85,
  green: 149.579,
  emerald: 162.48,
  teal: 182.503,
  cyan: 215.221,
  violet: 292.717,
  purple: 303.9,
  fuchsia: 322.15,
  pink: 354.308,
  rose: 16.439
}

/** 대시보드 요약 카드 (theme.css --color-card-*, tokens/colors.ts SUMMARY_CARD_GRADIENT) */
export const SUMMARY_CARDS = ['forecast', 'goal', 'realized', 'point'] as const

/** 그라데이션 끝은 시작 색을 이만큼 깊게(밝기 ↓) 하고 색상을 6° 옮긴다 */
const CARD_DEPTH = 0.08
const CARD_END_HUE_SHIFT = 6

/**
 * 요약 카드 색 템플릿 — 카드 한 장의 시작 색(OKLCH)으로 그라데이션 시작·끝 hex를 만든다.
 * 끝은 같은 색이 깊어지는 쪽(밝기 −0.08, 색상 +6°, 채도 ×0.95)이라 카드마다 한 색으로 읽힌다.
 * 테마의 카드 넷은 밝기·채도를 비슷하게 두고 색상으로 구별한다 (themes.css·DESIGN_SYSTEM.md §10.5)
 */
export function summaryCardStops(tone: Oklch): [string, string] {
  return [
    oklchToHex(tone),
    oklchToHex({
      l: tone.l - CARD_DEPTH,
      c: tone.c * 0.95,
      h: wrapHue(tone.h + CARD_END_HUE_SHIFT)
    })
  ]
}

/** 커스텀 카드 색상: 기준 색상을 가운데 두고 30°씩 벌린 유사색 넷 */
const CUSTOM_CARD_HUE_OFFSET = { forecast: 0, goal: 30, realized: -30, point: -60 } as const
/**
 * 커스텀 카드 밝기 — 이웃한 카드(위아래·좌우)끼리 밝기도 다르게 해 옅은 팔레트에서도 구별된다.
 * 0.5~0.6이라 흰 글자 대비 약 3.9~5.6
 */
const CUSTOM_CARD_L = { forecast: 0.55, goal: 0.6, realized: 0.49, point: 0.56 } as const
/** 커스텀 카드 채도 범위 — 옅은 팔레트도 물빠져 보이지 않게, 선명한 팔레트도 지나치지 않게 */
const CUSTOM_CARD_CHROMA = { min: 0.075, max: 0.16 }
/** 기준 색상이 없으면(무채색 팔레트) 밝기로 구별한다 */
const CUSTOM_CARD_GRAY_L = { forecast: 0.5, goal: 0.42, realized: 0.58, point: 0.35 } as const

/**
 * 커스텀 테마 요약 카드: 강조색(색이 없으면 회색 계열에 입힌 색)의 색상에서 30°씩 벌린 유사색 넷.
 * 채도는 기준 색 채도를 0.075~0.16으로 맞춰 옅은 팔레트는 차분하게·선명한 팔레트는 선명하게,
 * 밝기는 이웃 카드끼리 달리 둔다
 */
function customSummaryCards(accent: Oklch, tint: Oklch): Record<string, string> {
  const base =
    accent.c >= HUELESS_CHROMA.accent ? accent : tint.c >= HUELESS_CHROMA.tint ? tint : null
  const variables: Record<string, string> = {}
  for (const card of SUMMARY_CARDS) {
    const tone: Oklch = base
      ? {
          l: CUSTOM_CARD_L[card],
          c: Math.min(CUSTOM_CARD_CHROMA.max, Math.max(CUSTOM_CARD_CHROMA.min, base.c)),
          h: wrapHue(base.h + CUSTOM_CARD_HUE_OFFSET[card])
        }
      : { l: CUSTOM_CARD_GRAY_L[card], c: 0, h: 0 }
    const [start, end] = summaryCardStops(tone)
    variables[`--color-card-${card}-start`] = start
    variables[`--color-card-${card}-end`] = end
  }
  return variables
}

/**
 * 밝은 테마의 바탕 — 흰 카드, 카드 안 옅은 바탕(gray-50: 카드 안 칸·옅은 상자·hover), 앱 바탕(--color-canvas),
 * 보조 바탕(gray-100: 앱 바탕 위 탭 띠·hover). 카드 안 칸이 앱 바탕과 같은 색이면 카드에 뚫린 구멍처럼 바탕과
 * 이어져 보이므로(대시보드 캐릭터 카드의 사진 칸 등) OKLab 거리로 떼어 놓는다 (themes.css 1번, DESIGN_SYSTEM.md §10.2 1번).
 * - 카드 안 옅은 바탕: 흰색에서 SURFACE_TINT_FROM_WHITE 범위 (바탕이 그 안이면 바탕색 그대로)
 * - 앱 바탕: 카드 안 옅은 바탕에서 SURFACE_CANVAS_FROM_TINT, 보조 바탕에서 SURFACE_CANVAS_FROM_PANEL 이상.
 *   고른 바탕색에서 시작해 모자라면 조금씩 짙게 한다 (화이트·린넨·코랄 민트)
 * 둘 다 고른 바탕색과 같은 색상(hue)에서 흰색과 잇는 선 위에 둔다
 */
export const SURFACE_TINT_FROM_WHITE = { min: 0.01, max: 0.02 }
export const SURFACE_CANVAS_FROM_TINT = 0.018
export const SURFACE_CANVAS_FROM_PANEL = 0.015
/** 앱 바탕을 짙게 하는 한 걸음·한도 (OKLab 거리) */
const CANVAS_STEP = 0.0005
const CANVAS_MAX_DISTANCE = 0.2

export interface LightSurfaces {
  /** 앱 바탕 (--color-canvas) */
  canvas: string
  /** 카드 안 옅은 바탕 (gray-50) */
  tint: string
}

/** 고른 바탕·보조 바탕색 → 밝은 화면의 앱 바탕·카드 안 옅은 바탕 (#rrggbb 소문자) */
export function lightSurfaces(background: string, panel: string): LightSurfaces {
  const white = hexToOklch('#ffffff').l
  const { l, c, h } = hexToOklch(background)
  const distance = Math.hypot(white - l, c)
  // 흰색 → 바탕색 방향 (바탕이 흰색이면 색 없이 어두워지는 쪽)
  const [dl, dc] = distance > 1e-4 ? [(white - l) / distance, c / distance] : [1, 0]
  const at = (d: number): string => oklchToHex({ l: white - dl * d, c: dc * d, h })
  const tint = at(
    Math.min(SURFACE_TINT_FROM_WHITE.max, Math.max(SURFACE_TINT_FROM_WHITE.min, distance))
  )
  // 색 범위 밖에서 채도가 깎이거나 hex로 반올림돼도 실제 색끼리 거리를 채울 때까지 짙게 한다
  let canvasDistance = distance
  let canvas = at(canvasDistance)
  while (
    canvasDistance < CANVAS_MAX_DISTANCE &&
    (oklabDistance(canvas, tint) < SURFACE_CANVAS_FROM_TINT ||
      oklabDistance(canvas, panel) < SURFACE_CANVAS_FROM_PANEL)
  ) {
    canvasDistance += CANVAS_STEP
    canvas = at(canvasDistance)
  }
  return { canvas, tint }
}

export const THEME_VARIABLE_NAMES: readonly string[] = [
  '--color-canvas',
  ...THEME_SCALE_FAMILIES.flatMap((family) =>
    THEME_STEPS.map((step) => `--color-${family}-${step}`)
  ),
  ...TONE_FAMILIES.flatMap((family) => [
    `--tone-${family}-h`,
    `--tone-${family}-c`,
    `--tone-${family}-l`
  ]),
  ...SUMMARY_CARDS.flatMap((card) => [`--color-card-${card}-start`, `--color-card-${card}-end`]),
  '--app-focus-ring',
  '--chart-c',
  '--chart-l',
  '--app-scrollbar-thumb',
  '--app-scrollbar-thumb-hover',
  '--app-scrollbar-thumb-active'
]

/** 바탕 밝기가 이보다 낮으면 다크 테마 */
const DARK_BACKGROUND_L = 0.55
/** 채움 버튼(blue-600)의 흰 글자 최소 대비 (WCAG AA) */
const BUTTON_MIN_CONTRAST = 4.5

// Tailwind v4 기본 팔레트의 단계별 밝기
const GRAY_L = [0.985, 0.967, 0.928, 0.872, 0.707, 0.551, 0.446, 0.373, 0.278, 0.21, 0.13]
const SKY_L = [0.977, 0.951, 0.901, 0.828, 0.746, 0.685, 0.588, 0.5, 0.443, 0.391, 0.293]
const INDIGO_L = [0.962, 0.93, 0.87, 0.785, 0.673, 0.585, 0.511, 0.457, 0.398, 0.359, 0.257]
const BLUE_L = [0.97, 0.932, 0.882, 0.809, 0.707, 0.623, 0.546, 0.488, 0.424, 0.379, 0.282]
/** Tailwind blue의 색상(hue) — 결정·수익 색의 기준 */
const TAILWIND_BLUE_HUE = 262.881
/** 강조색이 파랑에서 이 각도 안이면 결정·수익 색을 강조색 그대로 둔다 */
const INCOME_KEEP_RANGE = 40
/** 가계부 도넛 카테고리 색의 채도 배율: 강조색 채도 ÷ reference를 min~max로 (Tailwind blue-600 수준이면 1) */
const CHART_CHROMA = { reference: 0.2, min: 0.75, max: 1 }
/** 결정·수익 색을 따로 만들 때의 채도 범위 (강조색 채도를 따르되 너무 옅거나 진하지 않게) */
const INCOME_CHROMA = { min: 0.08, max: 0.2 }
/** 강조 스케일 50~500의 밝기 위치 (0 = 50단계 0.972, 1 = 600단계). Tailwind blue 간격 */
const ACCENT_LIGHT_POSITION = [0, 0.09, 0.21, 0.38, 0.57, 0.75]
/** 강조 스케일 700~950이 600보다 어두운 정도 */
const ACCENT_DARK_OFFSET = [0.065, 0.125, 0.175, 0.28]
/** 단계별 채도 (가운데 단계 = 강조색 채도) */
const ACCENT_CHROMA = [0.18, 0.37, 0.6, 0.84, 0.97, 1, 1, 0.95, 0.83, 0.69, 0.49]
/** 회색 계열 단계별 채도 비율 (어두울수록 옅게) */
const NEUTRAL_CHROMA = [1, 1, 1, 1, 1, 0.95, 0.9, 0.85, 0.7, 0.55, 0.4]
/** 회색 계열 채도 상한 — 글자색이 회색으로 읽히도록 */
const NEUTRAL_MAX_CHROMA = 0.03

type Scale = string[]

export interface ThemeVariables {
  scheme: ThemeScheme
  /** --color-* · --tone-* · --app-* → 값 */
  variables: Record<string, string>
  /** 설정 화면 테마 칸 미리보기 색 */
  preview: ThemePreviewColors
}

export function paletteScheme(palette: ThemePalette): ThemeScheme {
  return hexToOklch(palette.background).l < DARK_BACKGROUND_L ? 'dark' : 'light'
}

const wrapHue = (h: number): number => ((h % 360) + 360) % 360
const lower = (hex: string): string => hex.toLowerCase()

/** 밝기가 단계마다 반드시 내려가게 맞춘다 (사용자가 고른 고정 단계는 그대로) */
function descending(levels: number[], fixed: Set<number>, gap = 0.012): number[] {
  const result = [...levels]
  for (let i = 1; i < result.length; i++) {
    if (fixed.has(i)) continue
    result[i] = Math.min(result[i], result[i - 1] - gap)
  }
  return result
}

/** 회색 계열에 입힐 색 — 바탕·보조 바탕·테두리 중 가장 진한 색 */
function neutralTint(palette: ThemePalette): Oklch {
  return [palette.background, palette.panel, palette.border]
    .map(hexToOklch)
    .reduce((most, color) => (color.c > most.c ? color : most))
}

function neutralScale(palette: ThemePalette, scheme: ThemeScheme): Scale {
  const roles = [palette.background, palette.panel, palette.border].map(hexToOklch)
  const tint = neutralTint(palette)
  const chroma = Math.min(tint.c, NEUTRAL_MAX_CHROMA)
  const make = (l: number, i: number): string =>
    oklchToHex({ l, c: chroma * NEUTRAL_CHROMA[i], h: tint.h })

  if (scheme === 'light') {
    const surfaceTint = lightSurfaces(palette.background, palette.panel).tint
    // 50·100·200 = 카드 안 옅은 바탕(바탕을 흰색 쪽으로)·보조 바탕·테두리, 300부터 Tailwind 밝기
    const levels = descending(
      [
        roles[0].l,
        roles[1].l,
        roles[2].l,
        Math.min(GRAY_L[3], roles[2].l - 0.04),
        ...GRAY_L.slice(4)
      ],
      new Set([1, 2])
    )
    return levels.map((l, i) =>
      i < 3 ? lower([surfaceTint, palette.panel, palette.border][i]) : make(l, i)
    )
  }
  // 다크: 700·800·900 = 테두리·보조 바탕·바탕, 그보다 밝은 단계는 글자색
  const [bg, panel, border] = roles
  const levels = [
    ...GRAY_L.slice(0, 5),
    Math.max(GRAY_L[5], border.l + 0.16),
    Math.max(GRAY_L[6], border.l + 0.08),
    border.l,
    panel.l,
    bg.l,
    Math.max(0.04, bg.l - 0.05)
  ]
  // 밝은 쪽부터 내려가며 겹치지 않게 (고정 단계 7~9 제외)
  const ordered = descending(levels, new Set([7, 8, 9]))
  return ordered.map((l, i) => {
    if (i === 7) return lower(palette.border)
    if (i === 8) return lower(palette.panel)
    if (i === 9) return lower(palette.background)
    return make(l, i)
  })
}

/** 흰 글자가 읽히는 버튼 밝기 — 강조색 그대로이거나, 대비 4.5가 될 때까지 0.01씩 어둡게 */
function buttonLightness(accent: Oklch, accentHex: string): number {
  if (contrastRatio('#ffffff', accentHex) >= BUTTON_MIN_CONTRAST) return accent.l
  let l = accent.l
  while (
    l > 0 &&
    contrastRatio('#ffffff', oklchToHex({ l, c: accent.c, h: accent.h })) < BUTTON_MIN_CONTRAST
  ) {
    l -= 0.01
  }
  return Math.max(0, l)
}

function accentScale(accent: Oklch, accentHex: string): Scale {
  const button = buttonLightness(accent, accentHex)
  const levels = [
    ...ACCENT_LIGHT_POSITION.map((p) => 0.972 - (0.972 - button) * p),
    button,
    // 600보다 밝아지지 않게 (아주 어두운 강조색은 700~950이 600과 같다)
    ...ACCENT_DARK_OFFSET.map((offset) => Math.min(button, Math.max(0.1, button - offset)))
  ]
  const scale = levels.map((l, i) => oklchToHex({ l, c: accent.c * ACCENT_CHROMA[i], h: accent.h }))
  // 고른 강조색을 그대로 두는 단계: 버튼에 쓸 수 있으면 600, 아니면 밝기가 가장 가까운 밝은 단계
  let pinned = 6
  if (button !== accent.l) {
    pinned = 0
    for (let i = 1; i < 6; i++) {
      if (Math.abs(levels[i] - accent.l) < Math.abs(levels[pinned] - accent.l)) pinned = i
    }
  }
  scale[pinned] = lower(accentHex)
  return scale
}

function partnerScale(accent: Oklch, levels: number[], hueShift: number, chroma: number): Scale {
  return levels.map((l, i) =>
    oklchToHex({ l, c: accent.c * chroma * ACCENT_CHROMA[i], h: wrapHue(accent.h + hueShift) })
  )
}

/** 이 채도보다 옅으면 색상이 없는 회색으로 보고 기준 색상에서 뺀다 */
const HUELESS_CHROMA = { accent: 0.02, tint: 0.008 }
/**
 * 강조색 둘레를 비우는 폭과 세기(도) — 강조색에서 TONE_REPEL_RANGE 안의 의미 색은 강조색 반대쪽으로 밀린다.
 * 강조색과 같은 색상이면 TONE_MAX_REPEL만큼, 멀수록 적게(폭 끝에서 0). 밀리는 양이 거리에 따라 고르게 줄어
 * 색 순서는 바뀌지 않고, 이웃 색 간격은 최소 (1 − 30/75) = 0.6배까지만 좁아진다
 */
const TONE_REPEL_RANGE = 75
const TONE_MAX_REPEL = 30
/** 강조색이 실패색(rose)에서 이 각도 안이면 성공 색을 보색 스케일로 바꾼다 (빨강·주황·분홍 강조색) */
const SUCCESS_SWAP_RANGE = 50

/** from → to 로 가는 가장 짧은 각도 (-180 ~ 180) */
function hueDelta(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180
}

/** 차분한 강조색(채도 배율 0.75)일 때 의미 색을 깊게 하는 밝기 이동 (배율 1이면 0) */
const TONE_MAX_DEEPEN = 0.06

/**
 * 커스텀 테마의 의미 색 톤 (themes.css 3번 공통 블록의 --tone-<색>-h·-c·-l)
 * - 색상: 강조색 둘레를 비운다 — 강조색과 가까운 색일수록 반대쪽으로 크게(최대 30°, 75° 밖은 그대로).
 *   예전처럼 강조색 쪽으로 당기면 초록 강조색에서 드롭(emerald), 탠 강조색에서 가계부(amber),
 *   코랄 강조색에서 실패(rose)가 강조색과 같은 색이 되었다
 * - 채도: 강조색이 옅을수록 조금 낮춘다 (0.75~1)
 * - 밝기: 밝은 화면에서 차분한 강조색이면 조금 깊게(흙빛 테마처럼). 다크 화면은 글자가 옅은 단계라 그대로
 */
function toneVariables(accent: Oklch, scheme: ThemeScheme): Record<string, string> {
  const accentHue = accent.c >= HUELESS_CHROMA.accent ? accent.h : null
  const chroma = Math.min(1, Math.max(0.75, accent.c / 0.12))
  const deepen = scheme === 'dark' ? 0 : -((1 - chroma) / 0.25) * TONE_MAX_DEEPEN
  const variables: Record<string, string> = {}
  for (const family of TONE_FAMILIES) {
    const distance = accentHue === null ? 180 : hueDelta(accentHue, TAILWIND_TONE_HUE[family])
    const shift =
      Math.abs(distance) < TONE_REPEL_RANGE
        ? (distance < 0 ? -1 : 1) * TONE_MAX_REPEL * (1 - Math.abs(distance) / TONE_REPEL_RANGE)
        : 0
    variables[`--tone-${family}-h`] = String(Math.round(shift) || 0)
    variables[`--tone-${family}-c`] = chroma.toFixed(2)
    variables[`--tone-${family}-l`] = String(Math.round(deepen * 100) / 100 || 0)
  }
  return variables
}

export function buildThemeVariables(palette: ThemePalette): ThemeVariables {
  const scheme = paletteScheme(palette)
  const accent = hexToOklch(palette.accent)
  const scales: Record<(typeof THEME_SCALE_FAMILIES)[number], Scale> = {
    gray: neutralScale(palette, scheme),
    slate: [],
    // blue의 밝은 짝(sky)·진한 짝(indigo)은 같은 계열로 두어 그라데이션이 한 톤으로 이어진다
    sky: partnerScale(accent, SKY_L, -15, 0.85),
    blue: accentScale(accent, palette.accent),
    indigo: partnerScale(accent, INDIGO_L, 12, 1),
    success: [],
    income: []
  }
  scales.slate = scales.gray
  // 성공 색: 강조색 그대로. 강조색이 실패색(rose)과 같은 빨강 계열이면 보색 (코랄 민트 테마의 아쿠아처럼)
  const reddishAccent =
    accent.c >= HUELESS_CHROMA.accent &&
    Math.abs(hueDelta(accent.h, TAILWIND_TONE_HUE.rose)) <= SUCCESS_SWAP_RANGE
  scales.success = reddishAccent ? partnerScale(accent, SKY_L, 180, 0.85) : scales.blue
  // 결정·수익 색: 강조색이 파랑 계열이면 강조색 그대로, 아니면 강조색 채도를 따르는 파랑 (코랄 민트의 페리윙클처럼)
  // 파랑 기운만 있는 회색 강조색(Tailwind gray 등)은 파랑으로 보지 않는다 — 번 돈이 회색이 되지 않게
  const blueishAccent =
    accent.c >= INCOME_CHROMA.min &&
    Math.abs(hueDelta(accent.h, TAILWIND_BLUE_HUE)) <= INCOME_KEEP_RANGE
  const incomeChroma = Math.min(INCOME_CHROMA.max, Math.max(INCOME_CHROMA.min, accent.c))
  scales.income = blueishAccent
    ? scales.blue
    : BLUE_L.map((l, i) =>
        oklchToHex({ l, c: incomeChroma * ACCENT_CHROMA[i], h: TAILWIND_BLUE_HUE })
      )

  const variables: Record<string, string> = {}
  for (const family of THEME_SCALE_FAMILIES) {
    THEME_STEPS.forEach((step, i) => (variables[`--color-${family}-${step}`] = scales[family][i]))
  }
  Object.assign(variables, toneVariables(accent, scheme))
  Object.assign(variables, customSummaryCards(accent, neutralTint(palette)))
  // 가계부 도넛 카테고리 색의 톤: 강조색이 차분하면(채도 낮음) 차트 색도 차분하게 (세이지 0.85·린넨 0.82 수준)
  variables['--chart-c'] = String(
    Math.round(
      Math.min(CHART_CHROMA.max, Math.max(CHART_CHROMA.min, accent.c / CHART_CHROMA.reference)) *
        100
    ) / 100
  )
  variables['--chart-l'] = '0'
  const gray = scales.gray
  const isDark = scheme === 'dark'
  variables['--app-focus-ring'] = scales.blue[isDark ? 4 : 5]
  variables['--app-scrollbar-thumb'] = gray[isDark ? 6 : 3]
  variables['--app-scrollbar-thumb-hover'] = gray[isDark ? 5 : 4]
  variables['--app-scrollbar-thumb-active'] = gray[isDark ? 4 : 5]
  // 앱 바탕: 다크 화면은 고른 바탕색 그대로, 밝은 화면은 카드 안 옅은 바탕(gray-50)과 떨어지게 정한 색
  const canvas = isDark
    ? lower(palette.background)
    : lightSurfaces(palette.background, palette.panel).canvas
  variables['--color-canvas'] = canvas

  const preview: ThemePreviewColors = isDark
    ? { canvas, surface: gray[8], border: gray[7], text: gray[1], accent: scales.blue[6] }
    : {
        canvas,
        surface: '#ffffff',
        border: gray[2],
        text: gray[9],
        accent: scales.blue[6]
      }
  return { scheme, variables, preview }
}
