/**
 * 공유 이미지(canvas) 그리기 공용 도형 헬퍼
 */

/** 둥근 사각형 경로를 만든다 (fill/stroke는 호출한 쪽에서 한다) */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const safeRadius = Math.max(0, Math.min(radius, Math.min(width, height) / 2))
  ctx.beginPath()
  ctx.moveTo(x + safeRadius, y)
  ctx.arcTo(x + width, y, x + width, y + height, safeRadius)
  ctx.arcTo(x + width, y + height, x, y + height, safeRadius)
  ctx.arcTo(x, y + height, x, y, safeRadius)
  ctx.arcTo(x, y, x + width, y, safeRadius)
  ctx.closePath()
}

/** 주어진 폭을 넘으면 말줄임표로 잘라 준다 (font는 미리 지정해 둘 것) */
export function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let sliced = text
  while (sliced.length > 1 && ctx.measureText(`${sliced}…`).width > maxWidth) {
    sliced = sliced.slice(0, -1)
  }
  return `${sliced}…`
}
