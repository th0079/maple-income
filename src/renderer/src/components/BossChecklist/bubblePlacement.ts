/** 말풍선과 카드 사이 (꼬리 포함) */
const GAP = 8
/** 화면 가장자리 여백 */
const MARGIN = 6

export interface BubblePlacement {
  top: number
  left: number
  /** 카드 위(꼬리가 아래) / 카드 아래(꼬리가 위) */
  side: 'above' | 'below'
  /** 말풍선 왼쪽에서 꼬리 가운데까지 */
  arrowLeft: number
}

/** 내용 크기의 말풍선을 카드 가운데 위에 둔다 (위가 모자라면 아래). 화면 밖으로 나가지 않게 */
export function placeBubble(
  rect: { top: number; left: number; bottom: number; width: number },
  bubble: { width: number; height: number },
  viewport: { width: number; height: number }
): BubblePlacement {
  const side = rect.top - GAP - bubble.height >= MARGIN ? 'above' : 'below'
  const top =
    side === 'above'
      ? rect.top - GAP - bubble.height
      : Math.max(MARGIN, Math.min(rect.bottom + GAP, viewport.height - bubble.height - MARGIN))
  const cardCenter = rect.left + rect.width / 2
  const left = Math.min(
    Math.max(MARGIN, cardCenter - bubble.width / 2),
    Math.max(MARGIN, viewport.width - bubble.width - MARGIN)
  )
  const arrowLeft = Math.min(Math.max(10, cardCenter - left), bubble.width - 10)
  return { top, left, side, arrowLeft }
}
