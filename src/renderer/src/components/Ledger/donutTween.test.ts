import { describe, expect, it } from 'vitest'
import { easeInOutCubic, interpolateFrame, mergeSliceOrder } from './donutTween'

const slice = (name: string, value: number): { name: string; value: number; color: string } => ({
  name,
  value,
  color: `#${name}`
})

describe('조각 순서 합치기', () => {
  it('다음 순서를 기준으로, 사라지는 조각은 이전에 앞서던 조각 바로 뒤에 둔다', () => {
    expect(mergeSliceOrder(['A', 'B', 'C'], ['A', 'C', 'D'])).toEqual(['A', 'B', 'C', 'D'])
    expect(mergeSliceOrder(['B', 'A'], ['A'])).toEqual(['B', 'A'])
    expect(mergeSliceOrder([], ['A', 'B'])).toEqual(['A', 'B'])
  })
})

describe('도넛 전환 보간', () => {
  const from = { data: [slice('A', 70), slice('B', 30)], total: 100 }
  const to = { data: [slice('A', 20), slice('C', 60)], total: 80 }

  it('중간 지점은 값과 합계를 선형으로 보간하고, 한쪽에만 있는 조각은 0에서 출발·도착한다', () => {
    const half = interpolateFrame(from, to, 0.5)
    expect(half.total).toBe(90)
    expect(Object.fromEntries(half.data.map((s) => [s.name, s.value]))).toEqual({
      A: 45,
      B: 15,
      C: 30
    })
  })

  it('보간 중 조각 합계는 합계와 같아 도넛이 끊기거나 겹치지 않는다', () => {
    for (const t of [0.1, 0.33, 0.8]) {
      const frame = interpolateFrame(from, to, t)
      const sum = frame.data.reduce((acc, s) => acc + s.value, 0)
      expect(sum).toBeCloseTo(frame.total)
    }
  })

  it('t=0이면 출발 값, t=1이면 도착 프레임 그대로', () => {
    const start = interpolateFrame(from, to, 0)
    expect(start.total).toBe(100)
    expect(start.data.find((s) => s.name === 'C')?.value).toBe(0)
    expect(interpolateFrame(from, to, 1)).toBe(to)
  })

  it('이징은 0에서 시작해 1에서 끝난다', () => {
    expect(easeInOutCubic(0)).toBe(0)
    expect(easeInOutCubic(1)).toBe(1)
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5)
  })
})
