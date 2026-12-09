import { describe, expect, it } from 'vitest'
import { drawDevBadge } from './devBadge'

const pixel = (bitmap: Buffer, width: number, x: number, y: number): number[] => {
  const offset = (y * width + x) * 4
  return [...bitmap.subarray(offset, offset + 4)]
}

describe('drawDevBadge', () => {
  it('오른쪽 아래에 흰 테두리 주황 점을 찍고 나머지와 원본은 그대로 둔다', () => {
    const size = 32
    const source = Buffer.alloc(size * size * 4, 0x10)
    const badged = drawDevBadge(source, size, size)

    // 점 가운데는 주황(BGRA), 왼쪽 위 구석은 원본 그대로
    expect(pixel(badged, size, 24, 24)).toEqual([0x16, 0x73, 0xf9, 0xff])
    expect(pixel(badged, size, 2, 2)).toEqual([0x10, 0x10, 0x10, 0x10])
    // 점 둘레에 흰 테두리가 있다
    const row = 24
    const columns = Array.from({ length: size }, (_, x) => pixel(badged, size, x, row)[0])
    expect(columns).toContain(0xff)
    // 원본 버퍼는 바꾸지 않는다
    expect(pixel(source, size, 24, 24)).toEqual([0x10, 0x10, 0x10, 0x10])
  })
})
