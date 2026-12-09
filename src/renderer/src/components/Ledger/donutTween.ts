// 도넛 전환 애니메이션: path 모양을 직접 변형하지 않고 조각 값을 보간한 뒤 매 프레임 path를 다시 그린다.
// 그래야 윗면·바깥 벽·안쪽 벽이 같은 각도로 함께 움직여 찢어지지 않는다.

export interface TweenSlice {
  name: string
  value: number
  color: string
}

export interface TweenFrame {
  data: TweenSlice[]
  total: number
}

/**
 * 이전·다음 조각 순서를 합친다. 다음 순서를 기준으로 하고, 사라지는 조각은 이전 순서에서
 * 앞에 있던 조각 바로 뒤에 끼워 넣어 제자리에서 줄어들게 한다.
 */
export function mergeSliceOrder(previous: string[], next: string[]): string[] {
  const order = [...next]
  previous.forEach((name, index) => {
    if (order.includes(name)) return
    const before = previous
      .slice(0, index)
      .reverse()
      .find((candidate) => order.includes(candidate))
    order.splice(before === undefined ? 0 : order.indexOf(before) + 1, 0, name)
  })
  return order
}

/** from → to 사이 t(0~1) 지점의 조각 값. 한쪽에만 있는 조각은 반대쪽 값을 0으로 본다 */
export function interpolateFrame(from: TweenFrame, to: TweenFrame, t: number): TweenFrame {
  if (t >= 1) return to
  const fromMap = new Map(from.data.map((slice) => [slice.name, slice]))
  const toMap = new Map(to.data.map((slice) => [slice.name, slice]))
  const order = mergeSliceOrder(
    from.data.map((slice) => slice.name),
    to.data.map((slice) => slice.name)
  )
  return {
    data: order.map((name) => {
      const a = fromMap.get(name)
      const b = toMap.get(name)
      return {
        name,
        color: (b ?? a)!.color,
        value: (a?.value ?? 0) + ((b?.value ?? 0) - (a?.value ?? 0)) * t
      }
    }),
    total: from.total + (to.total - from.total) * t
  }
}

export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
