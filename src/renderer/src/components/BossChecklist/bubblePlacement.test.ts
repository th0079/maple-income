import { describe, expect, it } from 'vitest'
import { placeBubble } from './bubblePlacement'

type Rect = Parameters<typeof placeBubble>[0]

const card = (top: number, left: number): Rect => ({ top, left, bottom: top + 128, width: 160 })
const bubble = { width: 120, height: 70 }
const viewport = { width: 1000, height: 800 }

describe('placeBubble', () => {
  it('카드 가운데 위에 두고 꼬리는 카드 가운데를 가리킨다', () => {
    expect(placeBubble(card(300, 200), bubble, viewport)).toEqual({
      top: 300 - 8 - 70,
      left: 220,
      side: 'above',
      arrowLeft: 60
    })
  })

  it('위가 모자라면 카드 아래에 두고 화면 아래로 나가지 않는다', () => {
    const placed = placeBubble(card(20, 200), bubble, viewport)
    expect(placed.side).toBe('below')
    expect(placed.top).toBe(20 + 128 + 8)
    const short = placeBubble(card(20, 200), bubble, { width: 1000, height: 200 })
    expect(short.top + bubble.height).toBeLessThanOrEqual(200 - 6)
  })

  it('화면 끝 카드는 말풍선을 화면 안으로 밀고 꼬리는 카드 가운데 쪽에 둔다', () => {
    const placed = placeBubble(card(300, 900), bubble, viewport)
    expect(placed.left).toBe(1000 - 120 - 6)
    expect(placed.arrowLeft).toBe(900 + 80 - (1000 - 120 - 6))
  })
})
