import { expect } from 'vitest'
import tailwindCss from 'tailwindcss/index.css?raw'
import {
  SURFACE_CANVAS_FROM_PANEL,
  SURFACE_CANVAS_FROM_TINT,
  SURFACE_TINT_FROM_WHITE,
  TAILWIND_TONE_HUE,
  TONE_FAMILIES,
  contrastRatio,
  hexToOklch,
  oklabDistance,
  oklchToHex,
  relativeLuminance,
  type Oklch,
  type ToneFamily
} from '../design-system'

/*
 * 테마 색 테스트 도우미 (designSystem.themes.test.ts, designSystem.themePalette.test.ts 전용).
 * 의미 색은 CSS 상대 색 문법으로 실행 중에 계산되므로, 같은 식을 여기서 Tailwind 기본값으로 다시 계산한다.
 */

/**
 * 테마 톤(--tone-<색>-h)으로 의미 색의 색상을 옮긴 뒤에도 14색이 Tailwind 색상 순서를 지키고
 * 이웃 색과 minGap° 이상 떨어져 있는지 확인한다 (월간 보라·주간 파랑, 위험 빨강·경고 앰버 같은 구분 유지)
 */
export function expectToneOrder(shiftOf: (family: ToneFamily) => number, minGap: number): void {
  const ordered = [...TONE_FAMILIES].sort((a, b) => TAILWIND_TONE_HUE[a] - TAILWIND_TONE_HUE[b])
  const hues = ordered.map((family) => TAILWIND_TONE_HUE[family] + shiftOf(family))
  ordered.forEach((family, i) => {
    const next = (i + 1) % ordered.length
    const gap = (((hues[next] - hues[i]) % 360) + 360) % 360
    // 순서가 뒤집히면 간격이 360°에 가깝게 나온다
    expect(gap, `${family} → ${ordered[next]}`).toBeGreaterThanOrEqual(minGap)
    expect(gap, `${family} → ${ordered[next]}`).toBeLessThan(180)
  })
}

const TAILWIND_DEFAULTS = new Map(
  [...tailwindCss.matchAll(/--color-([a-z]+-\d+): oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)/g)].map(
    (match) => [
      match[1],
      { l: Number(match[2]) / 100, c: Number(match[3]), h: Number(match[4]) } as Oklch
    ]
  )
)

export interface Tone {
  h: number
  c: number
  l: number
}

/** themes.css 3번 공통 블록과 같은 식으로 의미 색 한 단계를 계산한다 */
export function tonedHex(family: ToneFamily, step: number, tone: Tone): string {
  const base = TAILWIND_DEFAULTS.get(`${family}-${step}`)
  if (!base) throw new Error(`Tailwind 기본값 없음: ${family}-${step}`)
  return oklchToHex({
    l: base.l + tone.l * Math.min(1, (1 - base.l) * 3),
    c: base.c * tone.c,
    h: base.h + tone.h
  })
}

const isToneFamily = (family: string): family is ToneFamily =>
  (TONE_FAMILIES as readonly string[]).includes(family)

/**
 * var(--color-<색>-<단계>)를 실제 색으로 푼다. 팔레트 스케일(gray·sky·blue·indigo)은 테마 값,
 * 의미 색은 테마 톤으로 계산한 값
 */
export function resolveColorReference(
  reference: string,
  read: (variable: string) => string
): string {
  // 템플릿 색(hex)은 그대로, var(--color-…) 참조는 풀어서
  if (reference.startsWith('#')) return reference.toLowerCase()
  const match = reference.match(/^var\(--color-([a-z]+)-(\d+)\)$/)
  if (!match) throw new Error(`색 변수 참조가 아님: ${reference}`)
  const [, family, step] = match
  if (isToneFamily(family)) {
    const tone = (key: 'h' | 'c' | 'l'): number => Number(read(`--tone-${family}-${key}`))
    return tonedHex(family, Number(step), { h: tone('h'), c: tone('c'), l: tone('l') })
  }
  const value = read(`--color-${family}-${step}`)
  if (value.startsWith('var(')) return resolveColorReference(value, read)
  return value
}

/** 요약 카드처럼 흰 글자를 올리는 색의 대비 */
export function whiteTextContrast(hex: string): number {
  return contrastRatio('#ffffff', hex)
}

/** Tailwind 기본 팔레트 색 (화이트·다크 테마에서 var(--color-blue-600) 등을 풀 때) */
export function tailwindHex(variable: string): string {
  const match = variable.match(/^--color-([a-z]+-\d+)$/)
  const base = match && TAILWIND_DEFAULTS.get(match[1])
  if (!base) throw new Error(`Tailwind 기본값 없음: ${variable}`)
  return oklchToHex(base)
}

/** 이 채도보다 옅은 카드는 무채색(회색)으로 본다 */
const NEUTRAL_CHROMA = 0.03

/**
 * 요약 카드 넷의 색 템플릿 규칙 (2026-10-02 요청):
 * 1) 서로 구별된다 — 시작 색끼리 OKLab 거리 minDistance 이상
 * 2) 한 장만 다른 계열이 아니다 — 무채색은 넷 모두일 때만, 유채색 카드는 다른 카드와 50° 안에 하나 이상
 * 3) 테마와 어울린다 — 유채색 카드의 색상이 테마 기준 색상(anchors) 중 하나와 75° 안
 */
export function expectHarmoniousCards(
  starts: string[],
  anchors: number[],
  minDistance = 0.06
): void {
  for (let i = 0; i < starts.length; i++) {
    for (let j = i + 1; j < starts.length; j++) {
      expect(
        oklabDistance(starts[i], starts[j]),
        `${starts[i]} ↔ ${starts[j]}`
      ).toBeGreaterThanOrEqual(minDistance)
    }
  }
  const colors = starts.map(hexToOklch)
  const neutral = colors.filter((color) => color.c < NEUTRAL_CHROMA).length
  expect(neutral === 0 || neutral === colors.length, '무채색 카드가 일부만 섞임').toBe(true)
  if (neutral === colors.length) return
  const gap = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180)
  colors.forEach((color, i) => {
    const nearest = Math.min(
      ...colors.filter((_, j) => j !== i).map((other) => gap(color.h, other.h))
    )
    expect(nearest, `${starts[i]}: 가장 가까운 카드와 색상 차이`).toBeLessThanOrEqual(50)
    const fit = Math.min(...anchors.map((anchor) => gap(color.h, anchor)))
    expect(fit, `${starts[i]}: 테마 기준 색상과 색상 차이`).toBeLessThanOrEqual(75)
  })
}

/** 테마 기준 색상 — 색이 있는(채도 0.02 이상) 대표 색들의 색상 */
export function anchorHues(colors: readonly string[]): number[] {
  return colors
    .map(hexToOklch)
    .filter((color) => color.c >= 0.02)
    .map((color) => color.h)
}

/**
 * 밝은 화면의 바탕이 서로 구별된다 (themePalette.ts lightSurfaces) — 카드 안 옅은 바탕(gray-50)은 흰 카드에 가깝되
 * 흰색과 다르고, 앱 바탕은 카드 안 옅은 바탕·보조 바탕(gray-100)과 떨어져 있고 카드 안 옅은 바탕보다 짙다.
 * 카드 안 옅은 바탕은 hex 반올림 여유 0.0015를 둔다 (앱 바탕은 실제 hex로 거리를 채울 때까지 짙게 해서 여유가 없다)
 */
export function expectSeparatedSurfaces(canvas: string, tint: string, panel: string): void {
  const white = '#ffffff'
  expect(oklabDistance(tint, white)).toBeGreaterThanOrEqual(SURFACE_TINT_FROM_WHITE.min - 0.0015)
  expect(oklabDistance(tint, white)).toBeLessThanOrEqual(SURFACE_TINT_FROM_WHITE.max + 0.0015)
  expect(oklabDistance(canvas, tint)).toBeGreaterThanOrEqual(SURFACE_CANVAS_FROM_TINT)
  expect(oklabDistance(canvas, panel)).toBeGreaterThanOrEqual(SURFACE_CANVAS_FROM_PANEL)
  expect(relativeLuminance(canvas)).toBeLessThan(relativeLuminance(tint))
}
