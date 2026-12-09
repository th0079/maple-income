/**
 * L자 틀(제목 표시줄·사이드바)의 실제 색을 #rrggbb로 읽는다 — 메인 창 오른쪽 위 창 버튼 영역을 같은 색으로 칠하는 데 쓴다.
 * 테마 색은 oklch 등 여러 형식이라 캔버스에 칠해 sRGB 화소로 읽는다
 */

export interface TitleBarColors {
  color: string
  symbolColor: string
}

const toHex2 = (value: number): string => value.toString(16).padStart(2, '0')

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${toHex2(r)}${toHex2(g)}${toHex2(b)}`
}

type ColorContext = Pick<
  CanvasRenderingContext2D,
  'clearRect' | 'fillRect' | 'getImageData' | 'fillStyle'
>

let colorContext: ColorContext | null | undefined

function defaultColorContext(): ColorContext | null {
  if (colorContext === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    colorContext = canvas.getContext('2d', { willReadFrequently: true })
  }
  return colorContext
}

/** 이 값이 그대로 남으면 캔버스가 색을 읽지 못한 것이다 */
const UNPARSED = '#010203'

/** CSS 색 → #rrggbb. 읽지 못하거나 완전히 투명하면 null */
export function cssColorToHex(
  color: string,
  context: ColorContext | null = defaultColorContext()
): string | null {
  if (!context) return null
  context.clearRect(0, 0, 1, 1)
  context.fillStyle = UNPARSED
  context.fillStyle = color
  if (context.fillStyle === UNPARSED && color.toLowerCase() !== UNPARSED) return null
  context.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data
  if (a === 0) return null
  return rgbToHex(r, g, b)
}

/** 요소의 바탕색과 글자색 → 창 버튼 영역 바탕색·아이콘 색 */
export function readTitleBarColors(element: HTMLElement): TitleBarColors | null {
  const style = getComputedStyle(element)
  const color = cssColorToHex(style.backgroundColor)
  const symbolColor = cssColorToHex(style.color)
  return color && symbolColor ? { color, symbolColor } : null
}

/** 메인 창 제목 표시줄 높이(px) — 창 버튼 영역이 없는 창(사냥 위젯)이면 0, 전체 화면에서도 띠가 남으므로 그대로다. 화면 좌표로 위치를 잡는 툴팁의 위쪽 한계에 쓴다 */
export function titleBarHeight(): number {
  const overlay = (
    navigator as Navigator & {
      windowControlsOverlay?: { visible: boolean; getTitlebarAreaRect: () => DOMRect }
    }
  ).windowControlsOverlay
  return overlay?.visible ? overlay.getTitlebarAreaRect().height : 0
}
