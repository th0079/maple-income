import React from 'react'
import { ExternalLink } from 'lucide-react'
import type { NoticeBoardItem } from '@shared/types'
import { cx } from '../../design-system'
import { formatPostedAt, splitNoticeTag } from '../../utils/noticeBoards'

/** 말머리 색 — 점검 주황, 패치 파랑, 그 밖 회색 */
function tagClassName(tag: string): string {
  if (tag.includes('점검')) {
    return 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
  }
  if (tag.includes('패치'))
    return 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
  return 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
}

/** 공지 · 업데이트 탭 목록 — 줄 전체가 공지 링크 (업데이트는 맨 위 글에 '최신') */
export default function NoticeBoardList({
  items,
  baseline,
  markLatest
}: {
  items: readonly NoticeBoardItem[]
  /** 이 탭을 열 때 마지막으로 본 공지 id (이보다 크면 NEW) */
  baseline: number | null
  markLatest: boolean
}): React.JSX.Element {
  return (
    <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:divide-gray-700/70 dark:border-gray-700 dark:bg-gray-800">
      {items.map((item, index) => {
        const { tag, text } = splitNoticeTag(item.title)
        const isNew = baseline !== null && item.noticeId > baseline
        return (
          <li key={item.noticeId}>
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              data-notice-board-item={item.noticeId}
              className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50 dark:hover:bg-gray-700/40"
            >
              {tag && (
                <span
                  className={cx(
                    'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold',
                    tagClassName(tag)
                  )}
                >
                  {tag}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800 group-hover:text-blue-600 dark:text-gray-100 dark:group-hover:text-blue-400">
                {text}
              </span>
              {markLatest && index === 0 && (
                <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  최신
                </span>
              )}
              {isNew && (
                <span className="shrink-0 rounded-md bg-violet-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                  NEW
                </span>
              )}
              <span className="shrink-0 text-xs text-gray-400 tabular-nums dark:text-gray-500">
                {formatPostedAt(item.postedAt)}
              </span>
              <ExternalLink
                size={13}
                className="shrink-0 text-gray-300 group-hover:text-blue-500 dark:text-gray-600"
                aria-hidden
              />
            </a>
          </li>
        )
      })}
    </ul>
  )
}
