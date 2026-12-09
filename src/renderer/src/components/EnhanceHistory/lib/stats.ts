import type { StarforceHistoryItem } from '@shared/types'
import type { ItemMetadata, PotentialLikeHistoryItem } from '../types'
import { getStarforceCost, isStarforcePulseEnhancerUse, isStarforceScrollUse } from './starforce'

export interface StarforceStats {
  totalCost: number
  /** 메소 강화 시도 횟수 (강화권·펄스 인핸서 사용 제외) */
  attemptCount: number
  scrollUseCount: number
  pulseEnhancerUseCount: number
  /** 메소를 가장 많이 쓴 장비 (캐릭터·아이템별 합계, 아이템별 보기와 같은 묶음) */
  topCostItem: { itemName: string; characterName: string; cost: number } | null
}

export interface PotentialStats {
  totalCost: number
  count: number
  /** 등급 상승 보장(천장)으로 등급이 오른 횟수 */
  guaranteeCount: number
}

export function buildStarforceStats(
  items: StarforceHistoryItem[],
  itemMetadataMap: Record<string, ItemMetadata>
): StarforceStats {
  const stats: StarforceStats = {
    totalCost: 0,
    attemptCount: 0,
    scrollUseCount: 0,
    pulseEnhancerUseCount: 0,
    topCostItem: null
  }
  const costByItem = new Map<string, { itemName: string; characterName: string; cost: number }>()
  for (const item of items) {
    // 강화권·펄스 인핸서 사용은 메소 강화가 아니므로 별도로 센다
    if (isStarforceScrollUse(item)) {
      stats.scrollUseCount += 1
      continue
    }
    if (isStarforcePulseEnhancerUse(item)) {
      stats.pulseEnhancerUseCount += 1
      continue
    }
    stats.attemptCount += 1
    const cost = getStarforceCost(item, itemMetadataMap[item.target_item]) ?? 0
    stats.totalCost += cost
    const key = `${item.character_name}::${item.target_item}`
    const entry = costByItem.get(key) ?? {
      itemName: item.target_item,
      characterName: item.character_name,
      cost: 0
    }
    entry.cost += cost
    costByItem.set(key, entry)
  }
  for (const entry of costByItem.values()) {
    if (entry.cost > 0 && (!stats.topCostItem || entry.cost > stats.topCostItem.cost)) {
      stats.topCostItem = entry
    }
  }
  return stats
}

export function buildPotentialStats<T extends PotentialLikeHistoryItem>(
  items: T[],
  getCost: (item: T) => number | null
): PotentialStats {
  let totalCost = 0
  let guaranteeCount = 0
  for (const item of items) {
    totalCost += getCost(item) ?? 0
    if (item.upgrade_guarantee) guaranteeCount += 1
  }
  return { totalCost, count: items.length, guaranteeCount }
}
