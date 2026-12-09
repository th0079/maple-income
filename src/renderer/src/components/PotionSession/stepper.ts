/** 위아래 화살표로 1씩 바꾸는 범위 (시간·분·소재) */
export interface StepperRange {
  min: number
  max?: number
}

/** 화살표·방향키로 바꾼 값 — 비어 있으면 0에서 시작하고 범위를 넘지 않는다 */
export function steppedValue(value: string, delta: number, range: StepperRange): string {
  const current = parseInt(value || '0', 10) || 0
  const next = Math.max(range.min, Math.min(range.max ?? Number.MAX_SAFE_INTEGER, current + delta))
  return String(next)
}
