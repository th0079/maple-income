import { describe, expect, it } from 'vitest'
import { cssColorToHex, rgbToHex } from './titleBarColors'

/** 칠한 색(fillStyle)을 정해 둔 화소로 돌려주는 가짜 캔버스 */
function fakeContext(
  pixels: Record<string, [number, number, number, number]>
): Parameters<typeof cssColorToHex>[1] {
  let painted: [number, number, number, number] = [0, 0, 0, 0]
  let fill: string = '#000000'
  const context = {
    // 실제 캔버스처럼 읽지 못하는 색(pixels에 없는 색)은 받지 않고 이전 값을 남긴다
    get fillStyle(): string {
      return fill
    },
    set fillStyle(value: string | CanvasGradient | CanvasPattern) {
      if (String(value) === '#010203' || String(value) in pixels) fill = String(value)
    },
    clearRect: () => {
      painted = [0, 0, 0, 0]
    },
    fillRect: () => {
      painted = pixels[fill] ?? [0, 0, 0, 255]
    },
    getImageData: () => ({ data: Uint8ClampedArray.from(painted) }) as ImageData
  }
  return context
}

describe('rgbToHex', () => {
  it('두 자리 소문자 16진수로 맞춘다', () => {
    expect(rgbToHex(255, 255, 255)).toBe('#ffffff')
    expect(rgbToHex(13, 17, 23)).toBe('#0d1117')
    expect(rgbToHex(0, 0, 0)).toBe('#000000')
  })
})

describe('cssColorToHex', () => {
  it('캔버스에 칠해 읽은 화소를 #rrggbb로 돌려준다', () => {
    const context = fakeContext({ 'oklch(0.21 0.034 264.665)': [30, 41, 57, 255] })
    expect(cssColorToHex('oklch(0.21 0.034 264.665)', context)).toBe('#1e2939')
  })

  it('완전히 투명하거나 캔버스가 없으면 null', () => {
    expect(cssColorToHex('transparent', fakeContext({ transparent: [0, 0, 0, 0] }))).toBeNull()
    expect(cssColorToHex('#ffffff', null)).toBeNull()
  })

  it('캔버스가 읽지 못하는 색이면 검정으로 칠하지 않고 null', () => {
    expect(cssColorToHex('not-a-color', fakeContext({}))).toBeNull()
  })
})
