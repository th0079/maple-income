import React, { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cx } from '../../design-system'
import { buildPageNumbers } from '../../utils/pagination'

export default function PaginationBar({
  page,
  totalPages,
  onPageChange,
  ariaLabel,
  className
}: {
  page: number
  totalPages: number
  onPageChange: (nextPage: number) => void
  ariaLabel: string
  className?: string
}): React.JSX.Element | null {
  const pageNumbers = useMemo(() => buildPageNumbers(page, totalPages), [page, totalPages])

  if (totalPages <= 1) return null

  return (
    <nav
      aria-label={ariaLabel}
      className={cx(
        'mt-3 flex shrink-0 items-center justify-center gap-1 border-t border-gray-100 pt-3 dark:border-gray-700/70',
        className
      )}
    >
      <button
        type="button"
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        aria-label="이전 페이지"
        className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-35 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-700"
      >
        <ChevronLeft size={14} />
      </button>

      {pageNumbers.map((item, idx) =>
        item === 'ellipsis' ? (
          <span
            key={`ellipsis-${idx}`}
            className="px-1 text-xs text-gray-400 select-none dark:text-gray-500"
          >
            …
          </span>
        ) : (
          <button
            key={item}
            type="button"
            onClick={() => onPageChange(item)}
            aria-current={item === page ? 'page' : undefined}
            className={`h-7 min-w-7 rounded-lg px-2 text-xs font-semibold tabular-nums transition ${
              item === page
                ? 'bg-blue-600 text-white shadow-xs'
                : 'border border-gray-200 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700'
            }`}
          >
            {item}
          </button>
        )
      )}

      <button
        type="button"
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        aria-label="다음 페이지"
        className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-35 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-700"
      >
        <ChevronRight size={14} />
      </button>
    </nav>
  )
}
