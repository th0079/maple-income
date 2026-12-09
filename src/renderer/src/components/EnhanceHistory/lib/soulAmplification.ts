/**
 * 소울 증폭 기댓값 계산.
 * 공식 게임 정보 [장비] 소울 웨폰(maplestory.nexon.com/Guide/N23GameInformation/Articles/416, 2026-11-29 확인):
 * - 목표 단계마다 기본 성공 확률이 있고, 실패할 때마다 성공 확률이 오른다 (무기 단위, 성공하면 초기화)
 * - 실패마다 증폭 게이지가 차서, 보장 횟수만큼 실패하면 게이지가 가득 차고 다음 증폭은 100% 성공한다
 * - 한 번 증폭에 그 단계 소울 에테르 1개와 메소를 쓴다
 */

export type SoulAmplificationLevel = 1 | 2 | 3 | 4

export interface SoulAmplificationStage {
  /** 목표 증폭 단계 */
  level: SoulAmplificationLevel
  /** 첫 시도 성공 확률 (0~1) */
  baseRate: number
  /** 실패할 때마다 더해지는 성공 확률 (0~1) */
  rateIncrease: number
  /** 게이지가 가득 차는 실패 횟수 — 이만큼 실패하면 다음 시도는 반드시 성공 */
  guaranteeFailures: number
  /** 1회 메소 */
  meso: number
  /** 1회에 쓰는 재료 (드롭 아이템 이름과 같다) */
  etherName: string
}

export const SOUL_AMPLIFICATION_STAGES: readonly SoulAmplificationStage[] = [
  {
    level: 1,
    baseRate: 0.05,
    rateIncrease: 0.01,
    guaranteeFailures: 25,
    meso: 500_000_000,
    etherName: '1단계 소울 에테르'
  },
  {
    level: 2,
    baseRate: 0.03,
    rateIncrease: 0.006,
    guaranteeFailures: 33,
    meso: 1_000_000_000,
    etherName: '2단계 소울 에테르'
  },
  {
    level: 3,
    baseRate: 0.02,
    rateIncrease: 0.004,
    guaranteeFailures: 43,
    meso: 1_750_000_000,
    etherName: '3단계 소울 에테르'
  },
  {
    level: 4,
    baseRate: 0.015,
    rateIncrease: 0.003,
    guaranteeFailures: 50,
    meso: 2_750_000_000,
    etherName: '4단계 소울 에테르'
  }
]

/** 이미 failures번 실패한 상태에서 다음 시도의 성공 확률 (게이지가 가득 찼으면 1) */
export function getAmplificationRate(stage: SoulAmplificationStage, failures: number): number {
  if (failures >= stage.guaranteeFailures) return 1
  // 0.05 + 3 × 0.01 같은 더하기의 부동소수 오차를 줄이려고 만분율로 계산한다
  const rate = Math.round((stage.baseRate + failures * stage.rateIncrease) * 10_000) / 10_000
  return Math.min(1, rate)
}

/** 성공 확률(0~1)을 입력란 표시용 백분율 문자열로 바꾼다 (예: 0.036 → "3.6", 1 → "100") */
export function formatAmplificationRatePercent(rate: number): string {
  return String(Math.round(rate * 10_000) / 100)
}

/**
 * 인게임에 표시되는 현재 성공 확률(%)로 이미 실패한 횟수를 역산한다.
 * - 100% 이상이면 보장 실패 횟수(다음 시도 100%)
 * - 그 외에는 가장 가까운 일반 단계(0 ~ guaranteeFailures - 1)로 맞춘다
 * - 0 이하이거나 숫자가 아니면 null
 */
export function getFailuresFromAmplificationRate(
  stage: SoulAmplificationStage,
  ratePercent: number
): number | null {
  if (!Number.isFinite(ratePercent) || ratePercent <= 0) return null
  const rateBp = Math.round(ratePercent * 100)
  if (rateBp >= 10_000) return stage.guaranteeFailures
  const baseBp = Math.round(stage.baseRate * 10_000)
  const stepBp = Math.round(stage.rateIncrease * 10_000)
  if (stepBp <= 0) return 0
  const failures = Math.round((rateBp - baseBp) / stepBp)
  return Math.max(0, Math.min(failures, stage.guaranteeFailures - 1))
}

/**
 * 이미 startFailures번 실패한 상태에서 성공할 때까지의 기대 시도 횟수와 최대 시도 횟수.
 * 기대 시도 = Σ (그 시도까지 실패가 이어질 확률)
 */
export function getExpectedAmplificationAttempts(
  stage: SoulAmplificationStage,
  startFailures = 0
): { attempts: number; maxAttempts: number } {
  const start = Math.max(0, Math.min(Math.floor(startFailures), stage.guaranteeFailures))
  let reach = 1
  let attempts = 0
  let maxAttempts = 0
  for (let failures = start; failures <= stage.guaranteeFailures; failures += 1) {
    attempts += reach
    maxAttempts += 1
    const rate = getAmplificationRate(stage, failures)
    reach *= 1 - rate
    if (reach <= 0) break
  }
  return { attempts, maxAttempts }
}

export interface SoulAmplificationStageResult {
  level: SoulAmplificationLevel
  /** 이 단계를 시작할 때 이미 실패한 횟수 (첫 단계만 0이 아닐 수 있다) */
  startFailures: number
  /** 첫 시도 성공 확률 (0~1) */
  firstRate: number
  attempts: number
  maxAttempts: number
  /** 기대 메소 (증폭 비용) */
  meso: number
  /** 기대 소울 에테르 개수 (= 기대 시도) */
  ethers: number
  /** 소울 에테르를 시세로 바꾼 메소 (시세를 모르면 0) */
  etherMeso: number
  /** 메소 + 에테르 환산 */
  total: number
  /** 천장까지 갔을 때 (최대 시도) 메소 + 에테르 환산 */
  worstTotal: number
}

export interface SoulAmplificationInput {
  /** 지금 증폭 단계 (0 = 증폭 전) */
  currentLevel: 0 | 1 | 2 | 3
  targetLevel: SoulAmplificationLevel
  /** 지금 단계에서 다음 단계로 가며 이미 실패한 횟수 (증폭 게이지) */
  currentFailures?: number
  /** 단계별 소울 에테르 1개 시세 (모르면 0) */
  etherPrices: Partial<Record<SoulAmplificationLevel, number>>
}

export interface SoulAmplificationResult {
  stages: SoulAmplificationStageResult[]
  attempts: number
  meso: number
  etherMeso: number
  total: number
  worstTotal: number
}

/** 목표 단계가 지금 단계보다 높지 않으면 null */
export function calculateSoulAmplification(
  input: SoulAmplificationInput
): SoulAmplificationResult | null {
  if (input.targetLevel <= input.currentLevel) return null
  const stages: SoulAmplificationStageResult[] = []
  for (const stage of SOUL_AMPLIFICATION_STAGES) {
    if (stage.level <= input.currentLevel || stage.level > input.targetLevel) continue
    const startFailures =
      stage.level === input.currentLevel + 1
        ? Math.max(0, Math.min(Math.floor(input.currentFailures ?? 0), stage.guaranteeFailures))
        : 0
    const { attempts, maxAttempts } = getExpectedAmplificationAttempts(stage, startFailures)
    const etherPrice = Math.max(0, input.etherPrices[stage.level] ?? 0)
    const unit = stage.meso + etherPrice
    stages.push({
      level: stage.level,
      startFailures,
      firstRate: getAmplificationRate(stage, startFailures),
      attempts,
      maxAttempts,
      meso: attempts * stage.meso,
      ethers: attempts,
      etherMeso: attempts * etherPrice,
      total: attempts * unit,
      worstTotal: maxAttempts * unit
    })
  }
  const sum = (pick: (stage: SoulAmplificationStageResult) => number): number =>
    stages.reduce((total, stage) => total + pick(stage), 0)
  return {
    stages,
    attempts: sum((stage) => stage.attempts),
    meso: sum((stage) => stage.meso),
    etherMeso: sum((stage) => stage.etherMeso),
    total: sum((stage) => stage.total),
    worstTotal: sum((stage) => stage.worstTotal)
  }
}
