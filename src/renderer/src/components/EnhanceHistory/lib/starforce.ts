import type { StarforceEventInfo, StarforceHistoryItem } from '@shared/types'
import type { ItemMetadata, StarforceSummaryItem } from '../types'
import { getLocalItemImageUrl } from './itemImages'
import { getCatalogItemLevel } from './itemCatalog'
import { isPulseEnhancerName } from './format'

function inferSuperiorItemLevelByName(itemName: string | undefined): number | null {
  const normalized = itemName?.trim() ?? ''
  if (!normalized) return null
  if (normalized.startsWith('타일런트')) return 150
  if (normalized.startsWith('노바')) return 110
  if (normalized.startsWith('헬리시움 정예')) return 80
  return null
}

export function getResolvedItemLevel(
  item: StarforceHistoryItem,
  metadata?: ItemMetadata
): number | null {
  if (typeof item.item_level === 'number' && Number.isFinite(item.item_level)) {
    return item.item_level
  }

  if (typeof metadata?.level === 'number' && Number.isFinite(metadata.level)) {
    return metadata.level
  }

  // API·메타데이터에 없으면 아이템 목록의 착용 레벨을 쓴다
  const catalogLevel = getCatalogItemLevel(item.target_item)
  if (typeof catalogLevel === 'number' && catalogLevel > 0) {
    return catalogLevel
  }

  if (isAppliedFlag(item.superior_item_flag)) {
    return inferSuperiorItemLevelByName(item.target_item)
  }

  return catalogLevel
}

export function parseDiscountRate(raw: string | undefined): number {
  if (!raw) return 0
  const normalized = raw.trim().replace('%', '')
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) return 0
  return parsed > 1 ? parsed / 100 : parsed
}

function parseEventNumber(raw: string | undefined): number {
  if (!raw) return 0
  const parsed = Number(raw.trim().replace('%', ''))
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * 이벤트 적용 구간 문자열을 해석한다. 예: "10~21", "~21", "15~", "5,10,15", "21성 이하", "15"
 * 해석할 수 없거나 비어 있으면 모든 구간에 적용되는 것으로 본다.
 */
function isStarInEventRange(rawRange: string | undefined, star: number): boolean {
  const text = (rawRange ?? '').replace(/\s+/g, '')
  const numbers = (text.match(/\d+/g) ?? []).map(Number)
  if (numbers.length === 0) return true

  if (text.includes(',')) return numbers.includes(star)
  if (numbers.length >= 2 && /[~-]/.test(text)) {
    const [low, high] = [Math.min(numbers[0], numbers[1]), Math.max(numbers[0], numbers[1])]
    return star >= low && star <= high
  }
  if (text.includes('이하') || /^[~-]/.test(text)) return star <= numbers[0]
  if (text.includes('이상') || /[~-]$/.test(text)) return star >= numbers[0]
  return star === numbers[0]
}

/** 강화 시점(시작 별)의 구간에 실제로 해당하는 이벤트만 반환한다 (슈페리얼 장비는 이벤트 미적용) */
export function getAppliedStarforceEvents(item: StarforceHistoryItem): StarforceEventInfo[] {
  if (isAppliedFlag(item.superior_item_flag)) return []
  return (item.starforce_event_list ?? []).filter((event) =>
    isStarInEventRange(event.starforce_event_range, item.before_starforce_count)
  )
}

function maxEventValue(
  events: StarforceEventInfo[],
  pick: (event: StarforceEventInfo) => string | undefined
): number {
  return Math.max(0, ...events.map((event) => parseEventNumber(pick(event))))
}

export function getStarforceEventDiscountRate(item: StarforceHistoryItem): number {
  return Math.max(
    0,
    ...getAppliedStarforceEvents(item).map((event) => parseDiscountRate(event.cost_discount_rate))
  )
}

/** 1+1 등 성공 시 추가로 오르는 별 수 */
function getStarforceEventPlusValue(item: StarforceHistoryItem): number {
  return maxEventValue(getAppliedStarforceEvents(item), (event) => event.plus_value)
}

function toPercentLabel(value: number): number {
  return Math.round(value > 1 ? value : value * 100)
}

export interface StarforceEventBadge {
  label: string
  /** 묶음 이벤트일 때 이 강화에 실제로 적용된 효과들 (마우스를 올리면 보이는 목록) */
  effects?: string[]
  /** 샤이닝 스타포스처럼 이름이 있는 묶음 이벤트 */
  highlighted?: boolean
}

/**
 * 샤이닝 스타포스 구성: 비용 30% 할인 + 파괴 확률 30% 감소 (+ 복구 비용 20% 할인, 없는 경우도 있음)
 */
const SHINING_STARFORCE = { discount: 30, destroyDecrease: 30, recoveryDiscount: 20 } as const

/**
 * 샤이닝 스타포스 기간에 한 강화인지. 강화 시점에 진행 중인 이벤트 목록 전체(별 구간과 무관)에
 * 비용 30% 할인과 파괴 확률 30% 감소가 함께 있으면 샤이닝 스타포스로 본다
 */
export function isShiningStarforceAttempt(item: StarforceHistoryItem): boolean {
  if (isAppliedFlag(item.superior_item_flag)) return false
  const allEvents = item.starforce_event_list ?? []
  return (
    toPercentLabel(maxEventValue(allEvents, (event) => event.cost_discount_rate)) ===
      SHINING_STARFORCE.discount &&
    toPercentLabel(maxEventValue(allEvents, (event) => event.destroy_decrease_rate)) ===
      SHINING_STARFORCE.destroyDecrease
  )
}

/**
 * 적용된 이벤트를 효과별 뱃지로 만든다.
 * 강화 시점에 진행 중인 이벤트 목록 전체에 비용 30% 할인 + 파괴 확률 30% 감소가 있으면
 * "샤이닝 스타포스" 뱃지 하나로 묶는다. 파괴 확률 감소처럼 일부 효과는 특정 별 구간(예: 15성 이상)에만
 * 적용되므로, 판정은 구간과 무관하게 전체 목록으로 하고 툴팁에는 이 강화에 실제로 적용된 효과만 보여준다.
 * 복구 비용 20% 할인도 샤이닝 스타포스에 포함하며, 그 외 효과는 따로 표시한다.
 */
export function getStarforceEventBadges(item: StarforceHistoryItem): StarforceEventBadge[] {
  if (isAppliedFlag(item.superior_item_flag)) return []
  const events = getAppliedStarforceEvents(item)
  if (events.length === 0) {
    return isOnePlusOneEventSuccess(item) ? [{ label: '1+1 강화 (+2성)' }] : []
  }

  const discount = toPercentLabel(maxEventValue(events, (event) => event.cost_discount_rate))
  const destroyDecrease = toPercentLabel(
    maxEventValue(events, (event) => event.destroy_decrease_rate)
  )
  const successRate = toPercentLabel(maxEventValue(events, (event) => event.success_rate))
  const plusValue = maxEventValue(events, (event) => event.plus_value)
  const recoveryDiscount = toPercentLabel(
    maxEventValue(events, (event) => event.recovery_cost_discount_rate)
  )

  const effects = {
    discount: discount > 0 ? `비용 ${discount}% 할인` : null,
    destroyDecrease: destroyDecrease > 0 ? `파괴 확률 ${destroyDecrease}% 감소` : null,
    recoveryDiscount: recoveryDiscount > 0 ? `복구 비용 ${recoveryDiscount}% 할인` : null
  }
  const isShining = isShiningStarforceAttempt(item)
  const recoveryIncludedInShining =
    isShining && recoveryDiscount === SHINING_STARFORCE.recoveryDiscount

  const badges: StarforceEventBadge[] = []
  if (isShining) {
    badges.push({
      label: '샤이닝 스타포스',
      // 이 강화에 실제로 적용된 샤이닝 스타포스 효과
      effects: [
        effects.discount,
        recoveryIncludedInShining ? effects.recoveryDiscount : null,
        effects.destroyDecrease
      ].filter((effect): effect is string => !!effect),
      highlighted: true
    })
    if (effects.recoveryDiscount && !recoveryIncludedInShining) {
      badges.push({ label: effects.recoveryDiscount })
    }
  } else {
    for (const label of Object.values(effects)) {
      if (label) badges.push({ label })
    }
  }
  if (successRate > 0) badges.push({ label: `성공 확률 ${successRate}%` })
  if (plusValue > 0) badges.push({ label: `성공 시 +${plusValue}성` })
  else if (isOnePlusOneEventSuccess(item)) badges.push({ label: '1+1 강화 (+2성)' })
  return badges
}

export function getCalculatedStarforceBaseCost(
  item: StarforceHistoryItem,
  metadata?: ItemMetadata
): number | null {
  const resolvedLevel = getResolvedItemLevel(item, metadata)
  if (typeof resolvedLevel !== 'number' || !Number.isFinite(resolvedLevel)) {
    return null
  }

  const level = resolvedLevel
  const star = item.before_starforce_count
  const superior = isAppliedFlag(item.superior_item_flag)

  if (star < 0 || star > 29) return null
  if (superior) {
    const superiorCostByLevel: Record<number, number> = {
      150: 55_382_200,
      110: 18_507_900,
      80: 5_956_000
    }

    return superiorCostByLevel[level] ?? null
  }

  return getStarforceBaseCostByLevel(level, star)
}

/** 일반 장비 1회 강화 기본 비용 (할인 전, 100메소 단위). star는 강화 전 별 (0~29) */
export function getStarforceBaseCostByLevel(level: number, star: number): number | null {
  if (!Number.isFinite(level) || level <= 0 || star < 0 || star > 29) return null
  const cubicLevel = level ** 3
  const starFactor = star + 1

  // 공식 비용: 1000 + 레벨³ × (별+1)^2.7 ÷ 나눗수 (10성부터, 9성까지는 레벨³ × (별+1) ÷ 36)를 100메소 단위로 반올림.
  // 1000은 나누기 밖에서 더한다 (예: 200제 20→21성 1000 + 148,611,386.87 → 148,612,400 메소, 2026-11-01 게임 값과 대조)
  const baseCost =
    star <= 9
      ? 1000 + (cubicLevel * starFactor) / 36
      : (() => {
          const divisorByStar: Record<number, number> = {
            10: 571,
            11: 314,
            12: 214,
            13: 157,
            14: 107,
            15: 200,
            16: 200,
            17: 150,
            18: 70,
            19: 45,
            20: 200,
            21: 125,
            22: 200,
            23: 200,
            24: 200,
            25: 200,
            26: 200,
            27: 200,
            28: 200,
            29: 200
          }

          const divisor = divisorByStar[star]
          if (!divisor) return NaN
          return 1000 + (cubicLevel * starFactor ** 2.7) / divisor
        })()

  if (!Number.isFinite(baseCost)) return null

  return Math.round(baseCost / 100) * 100
}

export function isAppliedFlag(value: string | null | undefined): boolean {
  if (!value) return false

  const normalized = value.trim().toLowerCase()
  if (!normalized) return false

  if (['y', 'yes', 'true', '1', '성공', '적용', '해당', '슈페리얼 장비'].includes(normalized)) {
    return true
  }
  if (
    normalized.includes('미적용') ||
    normalized.includes('해제') ||
    normalized.includes('실패') ||
    normalized.includes('소멸되지 않음') ||
    normalized.includes('미해당') ||
    normalized.includes('없음') ||
    normalized === 'n' ||
    normalized === 'false' ||
    normalized === '0'
  ) {
    return false
  }

  return (
    normalized.includes('적용') ||
    normalized.includes('사용') ||
    normalized.includes('해당') ||
    normalized.includes('슈페리얼 장비')
  )
}

export function isSuperiorStarforceItem(item: StarforceHistoryItem): boolean {
  return isAppliedFlag(item.superior_item_flag)
}

export function isStarforceSafeguardApplied(
  item: StarforceHistoryItem,
  metadata?: ItemMetadata
): boolean {
  void metadata
  if (isSuperiorStarforceItem(item)) return false
  return isAppliedFlag(item.destroy_defence)
}

const STARFORCE_SCROLL_NAME_PATTERN = /강화권|주문서/
/**
 * 펄스 인핸서로 강화한 기록인지 판별한다.
 * 메소 대신 펄스 인핸서를 소모하므로 메소 비용·메소 강화 통계에서 제외한다.
 */
export function isStarforcePulseEnhancerUse(item: StarforceHistoryItem): boolean {
  return isPulseEnhancerName(item.upgrade_item)
}

/** 메소를 소모하지 않는 강화(강화권·펄스 인핸서)인지 판별한다 */
export function isStarforceNonMesoUse(item: StarforceHistoryItem): boolean {
  return isStarforceScrollUse(item) || isStarforcePulseEnhancerUse(item)
}

/** 1+1 이벤트(성공 시 1성 추가)가 적용되는 최대 시작 별 (10성 이하에서 강화 시 2성씩 상승) */
const ONE_PLUS_ONE_EVENT_MAX_STAR = 10

/**
 * 10성 이하에서 한 번에 2성 오른 성공은 1+1 이벤트 강화로 본다.
 * 이벤트 목록에 추가 별(plus_value)이 기록되지 않은 경우에도 강화권으로 오인하지 않도록 한다.
 */
function isOnePlusOneEventSuccess(item: StarforceHistoryItem): boolean {
  if (isAppliedFlag(item.superior_item_flag)) return false
  return (
    item.before_starforce_count <= ONE_PLUS_ONE_EVENT_MAX_STAR &&
    item.after_starforce_count - item.before_starforce_count === 2
  )
}

/**
 * 스타포스 강화권(예: 18성 강화권) 사용 기록인지 판별한다.
 * 메소 강화는 한 번에 1성(1+1 이벤트 적용 시 1+추가 별)만 오르므로 그보다 많이 오른 기록,
 * 또는 사용 아이템명이 강화권인 기록. 단, 10성 이하 2성 상승은 1+1 이벤트로 보고 제외한다.
 */
export function isStarforceScrollUse(item: StarforceHistoryItem): boolean {
  // 펄스 인핸서는 한 번에 여러 성이 올라도 강화권이 아니다
  if (isStarforcePulseEnhancerUse(item)) return false
  if (STARFORCE_SCROLL_NAME_PATTERN.test(item.upgrade_item ?? '')) return true
  if (isOnePlusOneEventSuccess(item)) return false
  const maxNormalGain = 1 + getStarforceEventPlusValue(item)
  return item.after_starforce_count - item.before_starforce_count > maxNormalGain
}

export function getStarforceScrollLabel(item: StarforceHistoryItem): string {
  const itemName = item.upgrade_item?.trim()
  if (itemName && STARFORCE_SCROLL_NAME_PATTERN.test(itemName)) return itemName
  return `${item.after_starforce_count}성 강화권`
}

export function getStarforceCostInfo(
  item: StarforceHistoryItem,
  metadata?: ItemMetadata
): { originalCost: number | null; finalCost: number | null; changed: boolean } {
  // 강화권·펄스 인핸서 사용은 메소를 소모하지 않는다
  if (isStarforceNonMesoUse(item)) return { originalCost: 0, finalCost: 0, changed: false }

  const roundedBaseCost = getCalculatedStarforceBaseCost(item, metadata)
  if (roundedBaseCost === null) {
    return { originalCost: null, finalCost: null, changed: false }
  }

  // 슈페리얼 장비는 스타포스 단계·이벤트와 무관하게 고정 강화 비용을 사용한다
  if (isAppliedFlag(item.superior_item_flag)) {
    return { originalCost: roundedBaseCost, finalCost: roundedBaseCost, changed: false }
  }

  const eventDiscountRate = getStarforceEventDiscountRate(item)
  const discountedBaseCost = Math.round((roundedBaseCost * (1 - eventDiscountRate)) / 10) * 10
  const safeguardApplied = isStarforceSafeguardApplied(item, metadata)
  const safeguardExtraCost = safeguardApplied ? roundedBaseCost * 2 : 0
  const originalCost = roundedBaseCost + safeguardExtraCost
  const finalCost = discountedBaseCost + safeguardExtraCost

  return {
    originalCost,
    finalCost,
    changed: finalCost !== originalCost
  }
}

export function getStarforceCost(
  item: StarforceHistoryItem,
  metadata?: ItemMetadata
): number | null {
  return getStarforceCostInfo(item, metadata).finalCost
}

export function getStarforceResultLabel(item: StarforceHistoryItem): string {
  if (isStarforceScrollUse(item)) return '강화권 사용'
  const resultLabel = getStarforceUpgradeResultLabel(item)
  return isStarforcePulseEnhancerUse(item) ? `펄스 인핸서 · ${resultLabel}` : resultLabel
}

function getStarforceUpgradeResultLabel(item: StarforceHistoryItem): string {
  if (item.item_upgrade_result === '파괴') return '파괴'
  if (item.after_starforce_count > item.before_starforce_count) return '성공'
  if (item.item_upgrade_result === '실패') return '실패(유지)'
  return item.item_upgrade_result
}

export function buildStarforceSummary(
  items: StarforceHistoryItem[],
  itemMetadataMap: Record<string, ItemMetadata>
): StarforceSummaryItem[] {
  const grouped = new Map<string, StarforceHistoryItem[]>()
  for (const item of items) {
    const key = `${item.character_name}::${item.target_item}`
    const list = grouped.get(key)
    if (list) list.push(item)
    else grouped.set(key, [item])
  }

  return Array.from(grouped.entries())
    .map(([key, list]) => {
      const sorted = [...list].sort(
        (a, b) => new Date(a.date_create).getTime() - new Date(b.date_create).getTime()
      )
      let longestFailStreak = 0
      let longestFailStar: number | null = null
      let totalCost = 0
      let destroyCount = 0
      let eventDiscountAttemptCount = 0
      let maxEventDiscountRate = 0
      let scrollUseCount = 0
      let pulseEnhancerUseCount = 0
      const stageStats = new Map<
        number,
        {
          attemptCount: number
          successCount: number
          failCount: number
          destroyCount: number
          currentFailStreak: number
          longestFailStreak: number
        }
      >()

      for (const item of sorted) {
        // 강화권·펄스 인핸서 사용은 별 범위에만 반영하고 비용·도전·연속 실패 통계에서는 제외한다
        if (isStarforceScrollUse(item)) {
          scrollUseCount += 1
          continue
        }
        if (isStarforcePulseEnhancerUse(item)) {
          pulseEnhancerUseCount += 1
          continue
        }

        const metadata = itemMetadataMap[item.target_item]
        const cost = getStarforceCost(item, metadata)
        const eventDiscountRate = getStarforceEventDiscountRate(item)
        if (cost !== null) totalCost += cost
        if (eventDiscountRate > 0) {
          eventDiscountAttemptCount += 1
          maxEventDiscountRate = Math.max(maxEventDiscountRate, eventDiscountRate)
        }
        const challengeStar = item.before_starforce_count + 1
        const stageStat = stageStats.get(challengeStar) ?? {
          attemptCount: 0,
          successCount: 0,
          failCount: 0,
          destroyCount: 0,
          currentFailStreak: 0,
          longestFailStreak: 0
        }
        stageStat.attemptCount += 1
        if (item.item_upgrade_result === '파괴') {
          destroyCount += 1
          stageStat.destroyCount += 1
          stageStat.currentFailStreak = 0
        } else if (item.after_starforce_count > item.before_starforce_count) {
          stageStat.successCount += 1
          stageStat.currentFailStreak = 0
        } else {
          stageStat.failCount += 1
          stageStat.currentFailStreak += 1
          stageStat.longestFailStreak = Math.max(
            stageStat.longestFailStreak,
            stageStat.currentFailStreak
          )
        }
        stageStats.set(challengeStar, stageStat)
        if (
          stageStat.longestFailStreak > longestFailStreak ||
          (stageStat.longestFailStreak === longestFailStreak &&
            stageStat.longestFailStreak > 0 &&
            (longestFailStar === null || challengeStar > longestFailStar))
        ) {
          longestFailStreak = stageStat.longestFailStreak
          longestFailStar = stageStat.longestFailStreak > 0 ? challengeStar : longestFailStar
        }
      }

      const latest = sorted[sorted.length - 1]
      const earliest = sorted[0]
      // 마지막 기록이 강화권·펄스 인핸서로 별이 오른 기록이면 오른 다음 단계가 현재 도전 단계
      const latestChallengeStar =
        isStarforceNonMesoUse(latest) &&
        latest.after_starforce_count > latest.before_starforce_count
          ? latest.after_starforce_count + 1
          : latest.before_starforce_count + 1
      const highestChallengeStar = Math.max(...Array.from(stageStats.keys()), latestChallengeStar)
      const focusedStage = [
        highestChallengeStar,
        stageStats.get(highestChallengeStar) ?? {
          attemptCount: 0,
          successCount: 0,
          failCount: 0,
          destroyCount: 0,
          currentFailStreak: 0,
          longestFailStreak: 0
        }
      ] as const
      return {
        id: key,
        itemName: latest.target_item,
        characterName: latest.character_name,
        worldName: latest.world_name,
        itemIcon:
          getLocalItemImageUrl(latest.target_item, latest.character_name) ??
          itemMetadataMap[latest.target_item]?.iconUrl ??
          latest.item_icon ??
          null,
        itemLevel: getResolvedItemLevel(latest, itemMetadataMap[latest.target_item]),
        totalCost,
        attemptCount: sorted.length - scrollUseCount - pulseEnhancerUseCount,
        scrollUseCount,
        pulseEnhancerUseCount,
        destroyCount,
        focusedStar: focusedStage[0],
        focusedAttemptCount: focusedStage[1].attemptCount,
        focusedSuccessCount: focusedStage[1].successCount,
        focusedFailCount: focusedStage[1].failCount,
        focusedDestroyCount: focusedStage[1].destroyCount,
        // 기간 첫 강화 직전 별 → 마지막 강화 결과 별 (파괴면 파괴 후 복구된 별)
        startStar: earliest.before_starforce_count,
        finalStar: latest.after_starforce_count,
        finalDestroyed: latest.item_upgrade_result === '파괴',
        longestFailStreak,
        longestFailStar,
        eventDiscountAttemptCount,
        maxEventDiscountRate,
        startDate: earliest.date_create,
        endDate: latest.date_create
      }
    })
    .sort((a, b) => b.totalCost - a.totalCost || b.attemptCount - a.attemptCount)
}
