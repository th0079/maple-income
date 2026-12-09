import type { NoticeBoardItem } from '@shared/types'
import { KST_OFFSET_MS } from '@shared/kstTime'
import { formatKstMonthDay } from './eventNotices'

/** 제목 앞 [말머리] 떼기 — '[패치완료] 11/24(화) …' → { tag: '패치완료', text: '11/24(화) …' } */
export function splitNoticeTag(title: string): { tag: string | null; text: string } {
  const match = /^\s*\[([^\]]{1,12})\]\s*(.+)$/.exec(title)
  return match ? { tag: match[1].trim(), text: match[2].trim() } : { tag: null, text: title.trim() }
}

/** 캐시샵 제목 — '11월 19일 캐시아이템 업데이트 - 블루 아카이브 …' → 상품 이름과 앞부분 */
export function splitCashshopTitle(title: string): { name: string; prefix: string | null } {
  const index = title.indexOf(' - ')
  if (index <= 0) return { name: title.trim(), prefix: null }
  return { name: title.slice(index + 3).trim(), prefix: title.slice(0, index).trim() }
}

/** '11/24(화) 16:13' (KST) */
export function formatPostedAt(iso: string): string {
  const kst = new Date(Date.parse(iso) + KST_OFFSET_MS)
  const hh = String(kst.getUTCHours()).padStart(2, '0')
  const mm = String(kst.getUTCMinutes()).padStart(2, '0')
  return `${formatKstMonthDay(iso)} ${hh}:${mm}`
}

export type CashshopSaleState = 'always' | 'upcoming' | 'onSale' | 'ended'

/** 캐시샵 판매 상태 — 상시 판매 · 판매 예정 · 판매 중 · 판매 종료 (기간이 없으면 판매 중) */
export function cashshopSaleState(item: NoticeBoardItem, nowMs: number): CashshopSaleState {
  const sale = item.sale
  if (!sale || sale.always) return 'always'
  if (sale.start && Date.parse(sale.start) > nowMs) return 'upcoming'
  if (sale.end && Date.parse(sale.end) <= nowMs) return 'ended'
  return 'onSale'
}

/** 판매 기간 표시 — '상시 판매' · '12/3(목) 판매 시작' · '~ 1/20(수)' · '판매 종료' */
export function cashshopSaleLabel(item: NoticeBoardItem, nowMs: number): string {
  const state = cashshopSaleState(item, nowMs)
  if (state === 'always') return '상시 판매'
  if (state === 'ended') return '판매 종료'
  if (state === 'upcoming' && item.sale?.start) {
    return `${formatKstMonthDay(item.sale.start)} 판매 시작`
  }
  return item.sale?.end ? `~ ${formatKstMonthDay(item.sale.end)}` : '판매 중'
}

/** 캐시샵 탭 목록 — 판매가 끝난 글은 빼고 등록 순서(최신 먼저) 그대로 */
export function visibleCashshopItems(
  items: readonly NoticeBoardItem[],
  nowMs: number
): NoticeBoardItem[] {
  return items.filter((item) => cashshopSaleState(item, nowMs) !== 'ended')
}
