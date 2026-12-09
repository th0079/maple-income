/** 마우스 휠 한 칸으로 보는 크기 — 이보다 작은 값(터치패드)은 모아서 한 칸으로 센다 */
export const WHEEL_NOTCH = 100
/** 이 이상이면 마우스 휠 한 칸으로 본다 (Windows 마우스는 한 칸에 100 안팎) */
const NOTCH_MIN_DELTA = 50

/**
 * 휠 이벤트 하나로 움직일 칸 수(-1·0·1)와 다음에 넘길 누적값.
 * 마우스 휠 한 칸(또는 줄·페이지 단위)은 크기와 관계없이 딱 한 칸, 터치패드처럼 작은 값은 WHEEL_NOTCH만큼 모이면 한 칸
 */
export function readWheelStep(
  accumulated: number,
  deltaY: number,
  isLineOrPage: boolean
): { step: -1 | 0 | 1; accumulated: number } {
  if (isLineOrPage || Math.abs(deltaY) >= NOTCH_MIN_DELTA) {
    return { step: deltaY > 0 ? 1 : deltaY < 0 ? -1 : 0, accumulated: 0 }
  }
  const next = accumulated + deltaY
  if (Math.abs(next) < WHEEL_NOTCH) return { step: 0, accumulated: next }
  return { step: next > 0 ? 1 : -1, accumulated: 0 }
}

/** 목록에서 한 칸 옮긴 값 (끝에서 넘기면 처음으로) */
export function stepWheelValue(values: readonly number[], current: number, step: -1 | 1): number {
  const index = Math.max(0, values.indexOf(current))
  return values[(index + step + values.length) % values.length]
}
