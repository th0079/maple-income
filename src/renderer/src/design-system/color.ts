/**
 * 색 계산 — hex ↔ OKLCH 변환과 WCAG 대비. 커스텀 테마 팔레트 생성(themePalette.ts)이 쓴다.
 * OKLCH는 Tailwind v4 기본 팔레트가 쓰는 색 공간이다 (L 밝기 0~1, C 채도, H 색상 0~360).
 */

export interface Oklch {
  l: number
  c: number
  h: number
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** #RRGGBB 형식인지 (대소문자 무관) */
export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value)
}

/** 입력란 글자를 #rrggbb로 맞춘다 (# 없어도 됨, 대소문자 무관). 6자리 hex가 아니면 null */
export function normalizeHexColor(input: string): string | null {
  const trimmed = input.trim()
  const hex = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  return isHexColor(hex) ? hex.toLowerCase() : null
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const fromLinear = (c: number): number =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055

function hexToLinearRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as [
    number,
    number,
    number
  ]
}

function linearRgbToHex(rgb: number[]): string {
  return (
    '#' +
    rgb
      .map((c) => {
        const byte = Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255)
        return byte.toString(16).padStart(2, '0')
      })
      .join('')
  )
}

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = hexToLinearRgb(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const h = (Math.atan2(B, A) * 180) / Math.PI
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h }
}

function oklchToLinearRgb(l: number, c: number, h: number): number[] {
  const A = c * Math.cos((h * Math.PI) / 180)
  const B = c * Math.sin((h * Math.PI) / 180)
  const l3 = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m3 = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s3 = (l - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3
  ]
}

/** OKLCH → #rrggbb. sRGB 밖의 색은 밝기·색상을 두고 채도를 줄여 맞춘다 */
export function oklchToHex({ l, c, h }: Oklch): string {
  const lightness = Math.min(1, Math.max(0, l))
  let chroma = Math.max(0, c)
  for (let i = 0; i < 60; i++) {
    const rgb = oklchToLinearRgb(lightness, chroma, h)
    if (rgb.every((v) => v >= -0.0005 && v <= 1.0005)) return linearRgbToHex(rgb)
    chroma *= 0.95
  }
  return linearRgbToHex(oklchToLinearRgb(lightness, 0, h))
}

/** WCAG 상대 휘도 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToLinearRgb(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 대비 (1~21) */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** 두 색의 OKLab 거리 (ΔEok, 0~1). 0.05 아래는 나란히 두어도 거의 같은 색으로 보인다 */
export function oklabDistance(a: string, b: string): number {
  const lab = (hex: string): [number, number, number] => {
    const { l, c, h } = hexToOklch(hex)
    const rad = (h * Math.PI) / 180
    return [l, c * Math.cos(rad), c * Math.sin(rad)]
  }
  const [l1, a1, b1] = lab(a)
  const [l2, a2, b2] = lab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}
