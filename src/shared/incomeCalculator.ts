/**
 * 공유 수익 계산 유틸 (Main/Renderer 모두 사용)
 */

/** 월드별 주간 결정 판매 상한 (일간/주간/월간 보스 통합 90개). 같은 월드 캐릭터끼리 나눠 쓴다 */
export const WORLD_CRYSTAL_LIMIT = 90

/** 캐릭터 주간 보스 결정 상한 */
export const CHARACTER_CRYSTAL_LIMIT = 12

/** 단일 결정 수익 = price / partySize (내림) */
export function calcCrystalIncome(price: number, partySize: number): number {
  return Math.floor(price / Math.max(1, partySize))
}
