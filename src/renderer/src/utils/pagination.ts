export interface PaginationResult<T> {
  page: number
  totalPages: number
  items: T[]
}

/**
 * 목록을 페이지 단위로 자른다. 현재 페이지가 범위를 벗어나면 1..totalPages 안으로 맞춘다.
 */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number
): PaginationResult<T> {
  const safeSize = Math.max(1, Math.trunc(pageSize))
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize))
  const safePage = Math.min(totalPages, Math.max(1, Math.trunc(page) || 1))
  const start = (safePage - 1) * safeSize
  return {
    page: safePage,
    totalPages,
    items: items.slice(start, start + safeSize)
  }
}

/**
 * 하단 페이지 번호 배열을 만든다 (7쪽 이하는 전부 표시, 넘으면 1 · … · 주변 · … · 끝).
 */
export function buildPageNumbers(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return totalPages === 1 ? [1] : []
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const pages = new Set<number>([1, totalPages])
  for (let p = Math.max(2, currentPage - 1); p <= Math.min(totalPages - 1, currentPage + 1); p++) {
    pages.add(p)
  }

  const sorted = Array.from(pages).sort((a, b) => a - b)
  const result: Array<number | 'ellipsis'> = []
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('ellipsis')
    }
    result.push(sorted[i])
  }
  return result
}

/** 조건에 맞는 항목이 속한 1-based 페이지 번호를 찾는다. 없으면 null */
export function findItemPage<T>(
  items: readonly T[],
  predicate: (item: T) => boolean,
  pageSize: number
): number | null {
  const index = items.findIndex(predicate)
  if (index === -1) return null
  const safeSize = Math.max(1, Math.trunc(pageSize))
  return Math.floor(index / safeSize) + 1
}
