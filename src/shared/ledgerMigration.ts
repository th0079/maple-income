import type { LedgerCategory, LedgerEntry } from './types'

/**
 * 영구 이름 변경·통합 대상 레거시 가계부 카테고리 매핑
 * - '기타 수입'·'기타 지출' → '기타'
 * - '스킬코어 강화' → '솔 에르다 조각 구매'
 */
export const RENAMED_LEDGER_CATEGORIES: Readonly<Record<string, LedgerCategory>> = {
  '기타 수입': '기타',
  '기타 지출': '기타',
  '스킬코어 강화': '솔 에르다 조각 구매'
}

/**
 * 레거시 가계부 카테고리 이름을 현재 카테고리로 변환한다.
 * `'스킬코어 강화'`가 수입 타입으로 남아 있는 예외 데이터는 건드리지 않는다.
 */
export function migrateLedgerCategoryName(
  category: LedgerCategory,
  type?: 'income' | 'expense'
): LedgerCategory {
  if (category === '스킬코어 강화' && type === 'income') {
    return category
  }
  return RENAMED_LEDGER_CATEGORIES[category] ?? category
}

/**
 * 가계부 항목 배열의 레거시 카테고리를 통합 카테고리로 마이그레이션한다.
 * 바뀐 항목이 없으면 원본 배열 참조를 그대로 반환한다.
 */
export function migrateLedgerEntries(entries: LedgerEntry[]): {
  entries: LedgerEntry[]
  migratedCount: number
} {
  let migratedCount = 0
  const next = entries.map((entry) => {
    const category = migrateLedgerCategoryName(entry.category, entry.type)
    if (category === entry.category) return entry
    migratedCount += 1
    return { ...entry, category }
  })
  return {
    entries: migratedCount > 0 ? next : entries,
    migratedCount
  }
}
