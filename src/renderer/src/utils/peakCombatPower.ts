import type { CharacterPeakCombatPower } from '@shared/types'

/**
 * 새로 본 전투력들 중 지금 최고보다 높은 것이 있으면 새 최고를 돌려준다 (없으면 null — 저장할 필요 없음).
 * 0·음수·숫자가 아닌 값은 버린다. 같은 값이면 먼저 기록한 날짜를 남긴다
 */
export function findNewPeakCombatPower(
  current: CharacterPeakCombatPower | null | undefined,
  candidates: readonly { value: number | null | undefined; dateKey: string }[]
): CharacterPeakCombatPower | null {
  let best = current ?? null
  let changed = false
  for (const { value, dateKey } of candidates) {
    if (value == null || !Number.isFinite(value) || value <= 0) continue
    if (!best || value > best.value || (value === best.value && dateKey < best.dateKey)) {
      best = { value, dateKey }
      changed = true
    }
  }
  return changed ? best : null
}

/** 각 점까지의 최고 전투력 (값이 아직 없으면 null) — 차트의 최고 점선 */
export function runningPeak(values: readonly (number | null | undefined)[]): (number | null)[] {
  let peak: number | null = null
  return values.map((value) => {
    if (value != null && Number.isFinite(value) && value > 0 && (peak == null || value > peak)) {
      peak = value
    }
    return peak
  })
}
