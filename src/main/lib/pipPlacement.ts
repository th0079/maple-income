/** 사냥 위젯을 처음 열 때의 위치 계산 (순수 로직, huntingPipWindow가 쓴다) */

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** 앱 창과 위젯 사이 간격 */
export const PIP_GAP = 8
/** 앱 창을 모를 때·창 안에 겹칠 때 화면(창) 가장자리와의 간격 */
export const PIP_EDGE_MARGIN = 24

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/**
 * 위젯 위치와 크기. 앱 창(parent) 오른쪽에 자리가 있으면 오른쪽, 없으면 왼쪽에 붙이고 위쪽 끝을 앱 창과 맞춘다.
 * 양쪽 다 자리가 없으면(최대화 등) 앱 창 안 오른쪽 위에 겹친다. 앱 창을 모르면 화면 오른쪽 위.
 * 높이는 화면(workArea)보다 크지 않게 줄이고, 어느 경우든 화면 밖으로 나가지 않게 맞춘다
 */
export function computePipBounds(
  parent: Rect | null,
  workArea: Rect,
  size: { width: number; height: number }
): Rect {
  const width = Math.min(size.width, workArea.width)
  const height = Math.min(size.height, workArea.height)
  const maxX = workArea.x + workArea.width - width
  const maxY = workArea.y + workArea.height - height

  if (!parent) {
    return {
      x: clamp(workArea.x + workArea.width - width - PIP_EDGE_MARGIN, workArea.x, maxX),
      y: clamp(workArea.y + PIP_EDGE_MARGIN, workArea.y, maxY),
      width,
      height
    }
  }

  const y = clamp(parent.y, workArea.y, maxY)
  const rightX = parent.x + parent.width + PIP_GAP
  if (rightX + width <= workArea.x + workArea.width) return { x: rightX, y, width, height }
  const leftX = parent.x - PIP_GAP - width
  if (leftX >= workArea.x) return { x: leftX, y, width, height }

  // 옆에 자리가 없으면 앱 창 안 오른쪽 위에 겹친다
  return {
    x: clamp(parent.x + parent.width - width - PIP_EDGE_MARGIN, workArea.x, maxX),
    y: clamp(parent.y + PIP_EDGE_MARGIN, workArea.y, maxY),
    width,
    height
  }
}
