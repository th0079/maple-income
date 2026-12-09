import type { ExpenseCategory, IncomeCategory } from '@shared/types'

// 가계부 새 항목 입력과 항목 편집 팝업이 같이 쓰는 분류·수수료 목록
// (카테고리 목록·만든 카테고리는 utils/ledgerCategories — 스토어도 쓴다)
export { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../../utils/ledgerCategories'

/** 개수 단위로 팔 수 있는 수입 분류 (개수 × 개당 가격) */
export const SOL_ERDA_FRAGMENT_SALE: IncomeCategory = '솔 에르다 조각 판매'

/** 개수 단위로 살 수 있는 지출 분류 (개수 × 개당 가격) */
export const SOL_ERDA_FRAGMENT_PURCHASE: ExpenseCategory = '솔 에르다 조각 구매'

/** 개수 × 개당 가격으로 입력할 수 있는 분류 (솔 에르다 조각 판매·구매) */
export function isQuantityFragmentCategory(type: 'income' | 'expense', category: string): boolean {
  return (
    (type === 'income' && category === SOL_ERDA_FRAGMENT_SALE) ||
    (type === 'expense' && category === SOL_ERDA_FRAGMENT_PURCHASE)
  )
}

/** 경매장에서 팔아 판매 수수료를 떼는 수입 분류 (아이템 판매·솔 에르다 조각 판매) — 입력 금액은 판매 금액 */
export function isAuctionSaleCategory(type: 'income' | 'expense', category: string): boolean {
  return type === 'income' && (category === '아이템 판매' || category === SOL_ERDA_FRAGMENT_SALE)
}

/** 개수 단위 판매 금액 (개수·개당 가격이 둘 다 양수일 때만, 아니면 NaN) */
export function quantitySaleAmount(quantity: number, unitPrice: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return NaN
  if (quantity <= 0 || unitPrice <= 0) return NaN
  return Math.floor(quantity) * Math.floor(unitPrice)
}

// ── 아이템 판매 경매장 수수료 (기본 5%, MVP 실버 이상·PC방 3%) ──
export type SaleFeeOption = '0.05' | '0.03' | 'none'

export const SALE_FEE_OPTIONS: { value: SaleFeeOption; label: string }[] = [
  { value: '0.05', label: '5%' },
  { value: '0.03', label: '3% (PC방/MVP)' },
  { value: 'none', label: '적용 안 함' }
]
