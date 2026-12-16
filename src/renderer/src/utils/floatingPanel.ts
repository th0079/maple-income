/** 화면 기준 위치 (getBoundingClientRect 값) */
export interface FloatingTriggerRect {
  left: number
  right: number
  top: number
  bottom: number
}

/** 화면에 고정해 띄우는 목록의 위치. 아래로 펴면 top, 위로 펴면 bottom을 쓴다 */
export interface FloatingPanelPlacement {
  left: number
  top?: number
  bottom?: number
  /** 화면 밖으로 나가지 않는 목록 높이 */
  maxHeight: number
}

/** 누르는 칸과 목록 사이 */
const GAP = 6
/** 화면 가장자리와 목록 사이 */
const EDGE = 8

/**
 * 누르는 칸에 붙여 띄울 목록의 위치를 정한다.
 * 아래 자리가 모자라고 위가 더 넓으면 위로 펴고, 어느 쪽이든 화면 안에 들어오게 높이와 좌우를 맞춘다
 */
export function placeFloatingPanel(
  trigger: FloatingTriggerRect,
  viewport: { width: number; height: number },
  panel: { width: number; height: number },
  align: 'left' | 'right' = 'left'
): FloatingPanelPlacement {
  const below = viewport.height - trigger.bottom - GAP - EDGE
  const above = trigger.top - GAP - EDGE
  const wantedLeft = align === 'right' ? trigger.right - panel.width : trigger.left
  const left = Math.max(EDGE, Math.min(wantedLeft, viewport.width - panel.width - EDGE))
  if (below >= panel.height || below >= above) {
    return {
      left,
      top: trigger.bottom + GAP,
      maxHeight: Math.max(0, Math.min(panel.height, below))
    }
  }
  return {
    left,
    bottom: viewport.height - trigger.top + GAP,
    maxHeight: Math.max(0, Math.min(panel.height, above))
  }
}
