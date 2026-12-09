/**
 * 개발 모드(npm run dev) 아이콘 표시 — 비트맵 오른쪽 아래에 흰 테두리를 두른 주황 점을 찍는다 (순수 로직, ./appIcon이 쓴다).
 * 비트맵은 Windows nativeImage.toBitmap() 형식(BGRA, 한 줄씩)이다
 */

const BADGE_BGRA = [0x16, 0x73, 0xf9, 0xff] // #F97316
const BORDER_BGRA = [0xff, 0xff, 0xff, 0xff]

/** 원본은 그대로 두고 점을 찍은 새 비트맵을 돌려준다 */
export function drawDevBadge(bitmap: Buffer, width: number, height: number): Buffer {
  const output = Buffer.from(bitmap)
  const radius = Math.max(2, Math.round(Math.min(width, height) * 0.22))
  const border = Math.max(1, Math.round(radius * 0.25))
  const outer = radius + border
  const centerX = width - outer - 0.5
  const centerY = height - outer - 0.5
  for (let y = Math.max(0, Math.floor(centerY - outer)); y < height; y += 1) {
    for (let x = Math.max(0, Math.floor(centerX - outer)); x < width; x += 1) {
      const distance = Math.hypot(x - centerX, y - centerY)
      if (distance > outer) continue
      const color = distance <= radius ? BADGE_BGRA : BORDER_BGRA
      const offset = (y * width + x) * 4
      for (let channel = 0; channel < 4; channel += 1) output[offset + channel] = color[channel]
    }
  }
  return output
}
