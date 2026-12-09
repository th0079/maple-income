import { STARFORCE_RATES, applyStarcatch } from './probability'
import { getStarforceBaseCostByLevel } from './starforce'

/**
 * 스타포스 기댓값 계산기 (일반 장비, 2026.03.19 흔적 복구 개편 이후 규칙).
 * - 실패하면 별이 유지되고, 15성 이상에서만 파괴된다. 스타캐치 효과는 항상 적용된다
 * - 파괴되면 같은 장비 1개로 12성 복구하거나, 흔적 복구로 파괴 직전 별(최대 22성)로 되돌린다
 * - 한 번에 한 성씩만 오르므로, 단계별 "다음 별에 처음 닿을 때까지"의 기댓값을 아래 단계부터 차례로 구해 더한다
 */

/** 14성 이하 기본 성공 확률 (%) */
const LOW_STAR_SUCCESS_RATES = [95, 90, 85, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30]

export type MvpGrade = 'bronze' | 'silver' | 'gold' | 'diamond'

export const MVP_DISCOUNT_RATES: Record<MvpGrade, number> = {
  bronze: 0,
  silver: 0.03,
  gold: 0.05,
  diamond: 0.1
}
export const PC_ROOM_DISCOUNT_RATE = 0.05
/** MVP·PC방 할인이 붙는 마지막 강화 전 별 (17성까지 오르는 강화) */
const MEMBERSHIP_DISCOUNT_MAX_STAR = 16

export type StarforceCalcEvent =
  | 'none'
  | 'recoveryDiscount'
  | 'costDiscount'
  | 'destroyDecrease'
  | 'shining'

interface EventEffect {
  costDiscount: number
  destroyDecrease: number
  recoveryDiscount: number
}

const EVENT_EFFECTS: Record<StarforceCalcEvent, EventEffect> = {
  none: { costDiscount: 0, destroyDecrease: 0, recoveryDiscount: 0 },
  recoveryDiscount: { costDiscount: 0, destroyDecrease: 0, recoveryDiscount: 0.2 },
  costDiscount: { costDiscount: 0.3, destroyDecrease: 0, recoveryDiscount: 0 },
  destroyDecrease: { costDiscount: 0, destroyDecrease: 0.3, recoveryDiscount: 0 },
  shining: { costDiscount: 0.3, destroyDecrease: 0.3, recoveryDiscount: 0.2 }
}
/** 파괴 확률 감소 이벤트가 붙는 마지막 강화 전 별 (21성 이하) */
const DESTROY_DECREASE_MAX_STAR = 21

/** 파괴 방지를 걸 수 있는 강화 전 별 (15→16, 16→17, 17→18) */
export const SAFEGUARD_STARS = [15, 16, 17] as const
/** 흔적 복구로 되돌릴 수 있는 별 */
export const RECOVERY_STARS = [15, 16, 17, 18, 19, 20, 21, 22] as const
/** 같은 장비 1개로 복구하는 기본 복구 단계 */
export const BASE_RECOVERY_STAR = 12
/** 23성 이상에서 파괴되면 흔적은 22성으로 남는다 */
const MAX_RECOVERY_STAR = 22

/**
 * 흔적 복구 메소 = 장비 레벨³ × 계수. 나무위키 140·160·200·250제 복구 비용 표를 레벨³으로 나눈 값
 * (네 레벨 모두 같은 계수로 맞고, 130제 계산기 값과도 맞는다)
 */
const RECOVERY_COST_FACTORS: Record<number, number> = {
  15: 54.15,
  16: 130.7,
  17: 220.8,
  18: 501.5,
  19: 831.5,
  20: 1465.2,
  21: 1842,
  22: 3026
}

/** 흔적 복구에 필요한 같은 장비 개수 (공식 가이드) */
export function getRecoverySpareCount(star: number): number {
  if (star <= 18) return 1
  if (star <= 20) return 2
  if (star === 21) return 3
  return 4
}

/** 장비 레벨별 최대 스타포스 (일반 장비) */
export function getStarforceMaxStar(level: number): number {
  if (level < 95) return 5
  if (level < 108) return 8
  if (level < 118) return 10
  if (level < 128) return 15
  if (level < 138) return 20
  return 30
}

export interface StarforceCalcInput {
  level: number
  currentStar: number
  targetStar: number
  /** 노작(같은 장비) 1개 가격 */
  spareCost: number
  mvp: MvpGrade
  pcRoom: boolean
  event: StarforceCalcEvent
  /** 파괴 방지를 거는 강화 전 별 (SAFEGUARD_STARS 중) */
  safeguardStars: readonly number[]
  /** 흔적 복구를 쓰는 흔적 별 (RECOVERY_STARS 중). 나머지는 12성 복구 */
  recoveryStars: readonly number[]
  /** 켜면 단계마다 파괴 방지·복구 방식을 (메소 + 노작 × 가격)이 가장 작은 쪽으로 고른다 */
  optimize: boolean
}

export interface StarforceStagePlan {
  safeguard: boolean
  /** 이 단계에서 파괴되면 흔적 복구 (false면 12성 복구) */
  trace: boolean
}

interface Quantities {
  /** 강화 메소 + 흔적 복구 메소 */
  meso: number
  /** meso 중 흔적 복구에 드는 메소 */
  recoveryMeso: number
  spares: number
  destroys: number
  attempts: number
}

export interface StarforceStageResult extends Quantities {
  /** 강화 전 별 */
  fromStar: number
  /** 메소 + 노작 × 노작 가격 */
  total: number
  plan: StarforceStagePlan
  /** 1회 강화 비용 (할인·파괴 방지 반영) */
  attemptCost: number
  /** 성공·파괴 확률 (0~1) */
  successRate: number
  destroyRate: number
  /** 파괴되면 돌아가는 별 (파괴되지 않는 단계는 null) */
  recoveryStar: number | null
}

export interface StarforceCalcResult extends Quantities {
  /** 지금 별부터 목표 직전까지 */
  stages: StarforceStageResult[]
  /** 파괴 후 다시 오르는 아래 단계까지 포함해, 이 강화에서 실제로 거칠 수 있는 단계 (파괴 방지·복구 표시용) */
  reachableStages: StarforceStageResult[]
  total: number
}

function getAttemptCost(input: StarforceCalcInput, star: number, safeguard: boolean): number {
  const base = getStarforceBaseCostByLevel(input.level, star) ?? 0
  const membership =
    star <= MEMBERSHIP_DISCOUNT_MAX_STAR
      ? MVP_DISCOUNT_RATES[input.mvp] + (input.pcRoom ? PC_ROOM_DISCOUNT_RATE : 0)
      : 0
  const discounted = base * (1 - membership) * (1 - EVENT_EFFECTS[input.event].costDiscount)
  // 파괴 방지 추가 비용(기본 비용의 200%)에는 어떤 할인도 붙지 않는다
  return discounted + (safeguard ? base * 2 : 0)
}

function getAttemptOdds(
  input: StarforceCalcInput,
  star: number,
  safeguard: boolean
): { success: number; destroy: number } {
  const highRate = star >= 15 ? STARFORCE_RATES.find((rate) => rate.fromStar === star) : undefined
  const success = (highRate?.success ?? LOW_STAR_SUCCESS_RATES[star] ?? 0) / 100
  let destroy = (highRate?.destroy ?? 0) / 100
  if (safeguard) destroy = 0
  else if (star <= DESTROY_DECREASE_MAX_STAR) {
    destroy *= 1 - EVENT_EFFECTS[input.event].destroyDecrease
  }
  return applyStarcatch(success, destroy)
}

function getRecoveryOutcome(
  input: StarforceCalcInput,
  star: number,
  trace: boolean
): { toStar: number; meso: number; spares: number } {
  if (!trace) return { toStar: BASE_RECOVERY_STAR, meso: 0, spares: 1 }
  const traceStar = Math.min(star, MAX_RECOVERY_STAR)
  const meso =
    RECOVERY_COST_FACTORS[traceStar] *
    input.level ** 3 *
    (1 - EVENT_EFFECTS[input.event].recoveryDiscount)
  return { toStar: traceStar, meso, spares: getRecoverySpareCount(traceStar) }
}

function getManualPlan(input: StarforceCalcInput, star: number): StarforceStagePlan {
  const safeguard = input.safeguardStars.includes(star) && isSafeguardStar(star)
  return {
    safeguard,
    trace:
      !safeguard && star >= 15 && input.recoveryStars.includes(Math.min(star, MAX_RECOVERY_STAR))
  }
}

function isSafeguardStar(star: number): boolean {
  return (SAFEGUARD_STARS as readonly number[]).includes(star)
}

function getCandidatePlans(star: number): StarforceStagePlan[] {
  if (star < 15) return [{ safeguard: false, trace: false }]
  const plans: StarforceStagePlan[] = [
    { safeguard: false, trace: false },
    { safeguard: false, trace: true }
  ]
  // 파괴 방지를 걸면 파괴되지 않으므로 복구 방식은 상관없다
  if (isSafeguardStar(star)) plans.push({ safeguard: true, trace: false })
  return plans
}

/**
 * 스타포스 기댓값. 단계 k의 기댓값 F[k] = (1회 비용 + 파괴 확률 × (복구 비용 + 복구 별에서 k까지 다시 오르는 기댓값)) ÷ 성공 확률.
 * 입력이 맞지 않으면(레벨·별 범위) null
 */
export function calculateStarforceExpectation(
  input: StarforceCalcInput
): StarforceCalcResult | null {
  const { level, currentStar, targetStar } = input
  if (!Number.isFinite(level) || level < 1) return null
  const maxStar = getStarforceMaxStar(level)
  if (!Number.isInteger(currentStar) || !Number.isInteger(targetStar)) return null
  if (currentStar < 0 || targetStar > maxStar || currentStar >= targetStar) return null

  const spareCost = Math.max(0, input.spareCost)
  // 파괴되면 12성(또는 흔적 별)으로 돌아오므로, 지금 별보다 아래 단계의 기댓값도 필요하다
  const startStar = Math.min(currentStar, BASE_RECOVERY_STAR)
  const stages = new Map<number, StarforceStageResult>()

  for (let star = startStar; star < targetStar; star += 1) {
    const plans = input.optimize ? getCandidatePlans(star) : [getManualPlan(input, star)]
    let best: StarforceStageResult | null = null
    for (const plan of plans) {
      const odds = getAttemptOdds(input, star, plan.safeguard)
      const attemptCost = getAttemptCost(input, star, plan.safeguard)
      const recovery = getRecoveryOutcome(input, star, plan.trace)
      // 복구한 별에서 지금 별까지 다시 올라오는 기댓값
      const climbBack: Quantities = {
        meso: 0,
        recoveryMeso: 0,
        spares: 0,
        destroys: 0,
        attempts: 0
      }
      for (let lower = recovery.toStar; lower < star; lower += 1) {
        const stage = stages.get(lower)
        if (!stage) continue
        climbBack.meso += stage.meso
        climbBack.recoveryMeso += stage.recoveryMeso
        climbBack.spares += stage.spares
        climbBack.destroys += stage.destroys
        climbBack.attempts += stage.attempts
      }
      const destroy = odds.destroy
      const meso = (attemptCost + destroy * (recovery.meso + climbBack.meso)) / odds.success
      const recoveryMeso = (destroy * (recovery.meso + climbBack.recoveryMeso)) / odds.success
      const spares = (destroy * (recovery.spares + climbBack.spares)) / odds.success
      const destroys = (destroy * (1 + climbBack.destroys)) / odds.success
      const attempts = (1 + destroy * climbBack.attempts) / odds.success
      const candidate: StarforceStageResult = {
        fromStar: star,
        meso,
        recoveryMeso,
        spares,
        destroys,
        attempts,
        total: meso + spares * spareCost,
        plan,
        attemptCost,
        successRate: odds.success,
        destroyRate: destroy,
        recoveryStar: destroy > 0 ? recovery.toStar : null
      }
      // 같으면 먼저 본(파괴 방지·흔적 복구를 쓰지 않는) 쪽을 남긴다
      if (!best || candidate.total < best.total * (1 - 1e-9)) best = candidate
    }
    if (best) stages.set(star, best)
  }

  const shown = [...stages.values()].filter((stage) => stage.fromStar >= currentStar)
  // 파괴되면 지금 별보다 아래로 돌아갈 수 있고, 그 아래 단계에서 다시 파괴되면 더 내려간다
  let lowestStar = currentStar
  for (let star = targetStar - 1; star >= lowestStar; star -= 1) {
    const recoveryStar = stages.get(star)?.recoveryStar
    if (recoveryStar != null) lowestStar = Math.min(lowestStar, recoveryStar)
  }
  const sum = (pick: (stage: StarforceStageResult) => number): number =>
    shown.reduce((total, stage) => total + pick(stage), 0)
  return {
    stages: shown,
    reachableStages: [...stages.values()].filter((stage) => stage.fromStar >= lowestStar),
    meso: sum((stage) => stage.meso),
    recoveryMeso: sum((stage) => stage.recoveryMeso),
    spares: sum((stage) => stage.spares),
    destroys: sum((stage) => stage.destroys),
    attempts: sum((stage) => stage.attempts),
    total: sum((stage) => stage.total)
  }
}
