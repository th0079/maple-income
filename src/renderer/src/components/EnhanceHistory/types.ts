import type { CubeHistoryItem, PotentialHistoryItem } from '@shared/types'

export type TabKey = 'starforce' | 'potential' | 'soul' | 'cube'
export type StarforceView = 'history' | 'summary' | 'probability' | 'calculator'
export type PotentialView = 'history' | 'summary' | 'probability' | 'calculator'
export type PotentialLikeHistoryItem = PotentialHistoryItem | CubeHistoryItem

/** 잠재능력 탭 목록에 함께 표시하기 위해 잠재능력 기록 형태로 바꾼 소울 잠재능력 재설정 기록 */
export interface SoulPotentialListItem extends PotentialHistoryItem {
  /** 소울 증폭 단계 */
  soulAmplifiedGrade: number | null
}

export type { DateRange, RangePreset } from '../../utils/kstDate'

export interface StarforceSummaryItem {
  id: string
  itemName: string
  characterName: string
  worldName: string
  itemIcon: string | null
  itemLevel: number | null
  totalCost: number
  attemptCount: number
  /** 강화권 사용 횟수 (attemptCount에는 포함하지 않음) */
  scrollUseCount: number
  /** 펄스 인핸서 사용 횟수 (attemptCount에는 포함하지 않음) */
  pulseEnhancerUseCount: number
  destroyCount: number
  focusedStar: number
  focusedAttemptCount: number
  focusedSuccessCount: number
  focusedFailCount: number
  focusedDestroyCount: number
  /** 기간 첫 강화 직전의 스타포스 */
  startStar: number
  /** 마지막 강화 후의 스타포스 (현재 상태) */
  finalStar: number
  /** 마지막 강화가 파괴였는지 (카드에 최종 별 대신 '파괴'로 표시) */
  finalDestroyed: boolean
  longestFailStreak: number
  longestFailStar: number | null
  eventDiscountAttemptCount: number
  maxEventDiscountRate: number
  startDate: string
  endDate: string
}

export interface ItemMetadata {
  iconUrl: string | null
  level: number | null
}
