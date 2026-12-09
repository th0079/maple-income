import type { PriceHistoryPoint } from '@shared/types'

export type SolErdaPriceRange = '7d' | '30d' | 'all'

export interface SolErdaPriceSummary {
  latest: PriceHistoryPoint | null
  previous: PriceHistoryPoint | null
  diff: number | null
  diffPct: number | null
  average: number | null
  avgDiff: number | null
  avgDiffPct: number | null
  min: number | null
  max: number | null
}

const DAY_MS = 24 * 60 * 60 * 1000
const SEED_OFFSET_MS = 60 * 1000

export const DEFAULT_VISIBLE_PRICE_CARDS = 6
export const MIN_VISIBLE_PRICE_CARDS = 2
export const MAX_VISIBLE_PRICE_CARDS = 12
export const DEFAULT_PRICE_CARD_MIN_WIDTH_PX = 104
export const DEFAULT_PRICE_CARD_GAP_PX = 6

/**
 * 저장된 솔 에르다 조각 시세 이력에서 잘못된 항목(양수가 아닌 가격·잘못된 시각)을 빼고 시간 오름차순으로 정렬한다.
 */
export function normalizeSolErdaPriceHistory(value: unknown): PriceHistoryPoint[] {
  if (!Array.isArray(value)) return []
  const items: Array<{ point: PriceHistoryPoint; ms: number; order: number }> = []
  value.forEach((raw, order) => {
    if (!raw || typeof raw !== 'object') return
    const record = raw as { price?: unknown; date?: unknown }
    const price = typeof record.price === 'number' ? record.price : Number(record.price)
    if (!Number.isFinite(price) || price <= 0) return
    if (typeof record.date !== 'string') return
    const ms = Date.parse(record.date)
    if (!Number.isFinite(ms)) return
    items.push({
      point: { price: Math.floor(price), date: record.date },
      ms,
      order
    })
  })
  items.sort((a, b) => a.ms - b.ms || a.order - b.order)
  return items.map((item) => item.point)
}

/**
 * 시세가 바뀔 때 변동 이력에 새 점을 덧붙인다.
 * 기존 시세는 있었으나 이력이 비어 있던 사용자는 직전 시세를 1분 앞선 점으로 먼저 남겨 첫 변경부터 추이를 그린다.
 */
export function appendSolErdaPriceHistory(
  history: readonly PriceHistoryPoint[],
  currentPrice: number,
  nextPrice: number,
  nowIso?: string
): PriceHistoryPoint[] {
  const copied = history.map((point) => ({ ...point }))
  if (!Number.isFinite(nextPrice) || nextPrice <= 0) return copied

  const price = Math.floor(nextPrice)
  const date = nowIso ?? new Date().toISOString()
  const parsedNow = Date.parse(date)
  const baseMs = Number.isFinite(parsedNow) ? parsedNow : Date.now()
  const safeIso = Number.isFinite(parsedNow) ? date : new Date(baseMs).toISOString()

  if (copied.length === 0 && Number.isFinite(currentPrice) && currentPrice > 0) {
    const prevPrice = Math.floor(currentPrice)
    if (prevPrice !== price) {
      copied.push({
        price: prevPrice,
        date: new Date(baseMs - SEED_OFFSET_MS).toISOString()
      })
    }
  }

  const last = copied.at(-1)
  if (last && last.price === price) return copied

  copied.push({ price, date: safeIso })
  return copied
}

/**
 * 이력에서 한 항목을 지운다. 최신 항목을 지우면 남은 마지막 시세(없으면 0)로 되돌린다.
 */
export function removeSolErdaPriceHistoryAt(
  history: readonly PriceHistoryPoint[],
  index: number,
  currentPrice: number
): { price: number; history: PriceHistoryPoint[] } {
  const safeCurrent =
    Number.isFinite(currentPrice) && currentPrice > 0 ? Math.floor(currentPrice) : 0
  if (!Number.isInteger(index) || index < 0 || index >= history.length) {
    return { price: safeCurrent, history: history.map((point) => ({ ...point })) }
  }
  const nextHistory = history.filter((_, idx) => idx !== index).map((point) => ({ ...point }))
  const isLatest = index === history.length - 1
  const nextPrice = isLatest ? (nextHistory.at(-1)?.price ?? 0) : safeCurrent
  return { price: nextPrice, history: nextHistory }
}

/** 기간 필터(7일·30일·전체)에 맞는 이력만 남긴다 */
export function filterSolErdaPriceHistory<T extends PriceHistoryPoint>(
  history: readonly T[],
  range: SolErdaPriceRange,
  nowMs: number = Date.now()
): T[] {
  if (range === 'all') return [...history]
  const days = range === '7d' ? 7 : 30
  const cutoff = nowMs - days * DAY_MS
  return history.filter((point) => {
    const ms = Date.parse(point.date)
    return Number.isFinite(ms) && ms >= cutoff
  })
}

/** 표시 구간 시세의 최신·직전 대비·평균·최저·최고치를 계산한다 */
export function summarizeSolErdaPriceHistory(
  history: readonly PriceHistoryPoint[]
): SolErdaPriceSummary {
  if (history.length === 0) {
    return {
      latest: null,
      previous: null,
      diff: null,
      diffPct: null,
      average: null,
      avgDiff: null,
      avgDiffPct: null,
      min: null,
      max: null
    }
  }
  const latest = history[history.length - 1]
  const previous = history.length >= 2 ? history[history.length - 2] : null
  const prices = history.map((point) => point.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const average = Math.round(prices.reduce((sum, price) => sum + price, 0) / prices.length)
  const diff = previous ? latest.price - previous.price : null
  const diffPct =
    diff !== null && previous && previous.price > 0 ? (diff / previous.price) * 100 : null
  const avgDiff = history.length >= 2 ? latest.price - average : null
  const avgDiffPct = avgDiff !== null && average > 0 ? (avgDiff / average) * 100 : null

  return {
    latest,
    previous,
    diff,
    diffPct,
    average,
    avgDiff,
    avgDiffPct,
    min,
    max
  }
}

/**
 * 뷰포트 가로 폭에 맞춰 한 줄에 온전히 들어갈 시세 이력 카드 수를 계산한다.
 */
export function calcVisiblePriceCardCount(
  viewportWidthPx: number,
  minCardWidthPx: number = DEFAULT_PRICE_CARD_MIN_WIDTH_PX,
  gapPx: number = DEFAULT_PRICE_CARD_GAP_PX
): number {
  if (!Number.isFinite(viewportWidthPx) || viewportWidthPx <= 0) {
    return DEFAULT_VISIBLE_PRICE_CARDS
  }
  const safeMinWidth =
    Number.isFinite(minCardWidthPx) && minCardWidthPx > 0
      ? minCardWidthPx
      : DEFAULT_PRICE_CARD_MIN_WIDTH_PX
  const safeGap = Number.isFinite(gapPx) && gapPx >= 0 ? gapPx : DEFAULT_PRICE_CARD_GAP_PX
  const rawCount = Math.floor((viewportWidthPx + safeGap) / (safeMinWidth + safeGap))
  return Math.min(MAX_VISIBLE_PRICE_CARDS, Math.max(MIN_VISIBLE_PRICE_CARDS, rawCount))
}
