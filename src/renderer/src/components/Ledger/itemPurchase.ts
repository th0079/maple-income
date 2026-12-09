import type { DropItem, ExpenseCategory } from '@shared/types'
import { formatMesoInput } from '../../utils/koreanNumber'

/** 드롭 아이템 구매 빠른 등록이 기록하는 지출 분류 */
export const ITEM_PURCHASE: ExpenseCategory = '아이템 구매'

const normalize = (value: string): string => value.replace(/\s/g, '').toLowerCase()

/** 팝업에 보일 드롭 아이템 — 이름에 검색어(띄어쓰기 무시)가 들어간 것만, 이름 순 */
export function filterPurchaseItems(items: readonly DropItem[], query: string): DropItem[] {
  const needle = normalize(query)
  return items
    .filter((item) => !needle || normalize(item.name).includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

/**
 * 시세 빠른 등록에 있지만 아직 드롭 아이템 목록에 없는(시세를 넣지 않은) 아이템 이름 (검색어로 거르고 이름 순).
 * 목록에 같은 이름(띄어쓰기 무시)이 있으면 빼서 한 아이템이 두 번 보이지 않게 한다
 */
export function unregisteredPurchaseNames(
  names: readonly string[],
  items: readonly DropItem[],
  query: string
): string[] {
  const registered = new Set(items.map((item) => normalize(item.name)))
  const needle = normalize(query)
  return [...new Set(names)]
    .filter((name) => !registered.has(normalize(name)))
    .filter((name) => !needle || normalize(name).includes(needle))
    .sort((a, b) => a.localeCompare(b, 'ko'))
}

/** 아이템을 고르면 채울 개당 가격 입력값 — 드롭 아이템 시세, 없으면 빈 칸 */
export function unitPriceInputOf(item: DropItem | undefined): string {
  return item && item.price > 0 ? formatMesoInput(String(item.price)) : ''
}

/** 산 개당 가격을 드롭 아이템 시세로 바꿀지 (체크했고, 가격이 있고, 지금 시세와 다를 때만) */
export function shouldUpdateItemPrice(
  item: DropItem | undefined,
  unitPrice: number,
  checked: boolean
): item is DropItem {
  return (
    checked && !!item && Number.isFinite(unitPrice) && unitPrice > 0 && unitPrice !== item.price
  )
}
