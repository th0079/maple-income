/**
 * 어센틱 스펙트럼(프라임 어센틱심볼 전용 강화) 기댓값 — 2026-12-17 패치 공지의 확률로 정확히 계산한다.
 * 강화 1회마다 6가지 스탯의 결과가 각각 정해지므로, 스탯별 레벨 분포를 한 회씩 옮긴 뒤 모두 목표에 닿을 확률을 곱한다
 */

export const SPECTRUM_MAX_LEVEL = 50
/** 10레벨 단위는 한 번 닿으면 내려가지 않는다 — 목표는 이 단위로만 고른다 (사이 레벨은 닿은 뒤 다시 내려갈 수 있다) */
export const SPECTRUM_TARGET_LEVELS = [10, 20, 30, 40, 50] as const
/** 강화 1회 비용 */
export const SPECTRUM_TRY_MESO = 10_000_000
export const SPECTRUM_TRY_CORES = 10

const CHECKPOINT = 10
/** 10레벨 구간별 [성공, 실패] 확률 (나머지 10%는 유지) */
const RATES: readonly (readonly [number, number])[] = [
  [0.35, 0.55],
  [0.33, 0.57],
  [0.3, 0.6],
  [0.27, 0.63],
  [0.25, 0.65]
]
/** 한 번에 오르내리는 레벨 1·2·3의 확률 */
const STEP_RATES: readonly number[] = [0.6, 0.3, 0.1]
/** 남은 확률이 이보다 작아지면 나머지를 등비수열로 더하고 멈춘다 */
const TAIL_LIMIT = 1e-7

export interface SpectrumStatInput {
  level: number
  /** 목표 레벨 (10 단위), 계산에서 빼면 null */
  target: number | null
}

export interface SpectrumExpectation {
  /** 평균 강화 횟수 */
  tries: number
  /** 이 횟수 안에 끝날 확률이 50%·90%가 되는 강화 횟수 */
  medianTries: number
  p90Tries: number
  meso: number
  cores: number
}

function isValidInput({ level, target }: SpectrumStatInput): boolean {
  if (!Number.isInteger(level) || level < 0 || level > SPECTRUM_MAX_LEVEL) return false
  return target === null || (SPECTRUM_TARGET_LEVELS as readonly number[]).includes(target)
}

/** 강화 1회 뒤의 레벨 분포를 `next`에 쓴다 (`target`에 닿은 몫은 그대로 둔다) */
function advance(levels: Float64Array, next: Float64Array, target: number): void {
  next.fill(0)
  next[target] = levels[target]
  for (let level = 0; level < target; level += 1) {
    const chance = levels[level]
    if (chance === 0) continue
    const block = Math.floor(level / CHECKPOINT)
    const floor = block * CHECKPOINT
    const success = chance * RATES[block][0]
    const fail = chance * RATES[block][1]
    next[level] += chance - success - fail
    for (let step = 1; step <= STEP_RATES.length; step += 1) {
      next[Math.min(target, level + step)] += success * STEP_RATES[step - 1]
      next[Math.max(floor, level - step)] += fail * STEP_RATES[step - 1]
    }
  }
}

/** 고른 스탯이 모두 목표에 닿을 때까지의 기댓값. 입력이 잘못됐거나 남은 목표가 없으면 null */
export function calculateSpectrumExpectation(
  stats: readonly SpectrumStatInput[]
): SpectrumExpectation | null {
  if (!stats.every(isValidInput)) return null

  // 레벨·목표가 같은 스탯은 분포도 같아 한 번만 계산한다
  const groups = new Map<
    string,
    { target: number; count: number; levels: Float64Array; next: Float64Array }
  >()
  for (const { level, target } of stats) {
    if (target === null || level >= target) continue
    const key = `${level}:${target}`
    const group = groups.get(key)
    if (group) {
      group.count += 1
      continue
    }
    const levels = new Float64Array(target + 1)
    levels[level] = 1
    groups.set(key, { target, count: 1, levels, next: new Float64Array(target + 1) })
  }
  if (groups.size === 0) return null
  const active = [...groups.values()]

  let tries = 0
  let medianTries = 0
  let p90Tries = 0
  let previousTail = 1
  for (let count = 0; ; count += 1) {
    let done = 1
    for (const { target, count: same, levels } of active) done *= levels[target] ** same
    const tail = 1 - done
    if (medianTries === 0 && done >= 0.5) medianTries = count
    if (p90Tries === 0 && done >= 0.9) p90Tries = count
    if (tail < TAIL_LIMIT) {
      // 끝부분은 회마다 거의 같은 비율로 줄어든다
      tries += tail / (1 - tail / previousTail)
      break
    }
    tries += tail
    previousTail = tail
    for (const group of active) {
      advance(group.levels, group.next, group.target)
      const { levels, next } = group
      group.levels = next
      group.next = levels
    }
  }

  return {
    tries,
    medianTries,
    p90Tries,
    meso: tries * SPECTRUM_TRY_MESO,
    cores: tries * SPECTRUM_TRY_CORES
  }
}
