import { describe, expect, it } from 'vitest'
import { placeFloatingPanel } from './floatingPanel'

const viewport = { width: 960, height: 600 }
const panel = { width: 256, height: 330 }

describe('placeFloatingPanel', () => {
  it('아래 자리가 넉넉하면 누르는 칸 아래에 편다', () => {
    expect(
      placeFloatingPanel({ left: 100, right: 300, top: 100, bottom: 142 }, viewport, panel)
    ).toEqual({ left: 100, top: 148, maxHeight: 330 })
  })

  it('아래가 모자라고 위가 더 넓으면 위로 편다', () => {
    expect(
      placeFloatingPanel({ left: 100, right: 300, top: 500, bottom: 542 }, viewport, panel)
    ).toEqual({ left: 100, bottom: 106, maxHeight: 330 })
  })

  it('위아래 모두 모자라면 넓은 쪽에 맞춰 높이를 줄인다', () => {
    expect(
      placeFloatingPanel({ left: 100, right: 300, top: 250, bottom: 292 }, viewport, panel)
    ).toEqual({ left: 100, top: 298, maxHeight: 294 })
    expect(
      placeFloatingPanel({ left: 100, right: 300, top: 320, bottom: 362 }, viewport, panel)
    ).toEqual({ left: 100, bottom: 286, maxHeight: 306 })
  })

  it('좌우로 화면을 벗어나지 않는다', () => {
    const top = { top: 100, bottom: 142 }
    expect(placeFloatingPanel({ left: 900, right: 950, ...top }, viewport, panel).left).toBe(696)
    expect(placeFloatingPanel({ left: 2, right: 100, ...top }, viewport, panel).left).toBe(8)
    expect(
      placeFloatingPanel({ left: 500, right: 700, ...top }, viewport, panel, 'right').left
    ).toBe(444)
  })
})
