import React from 'react'
import { ExternalLink } from 'lucide-react'
import { cx } from '../../design-system'
import { eventDdayLabel, formatEventPeriod, type EventRow } from '../../utils/eventNotices'
import EventThumbnail from './EventThumbnail'

function DdayBadge({ row }: { row: EventRow }): React.JSX.Element {
  return (
    <span
      className={cx(
        'rounded-lg px-2 py-0.5 text-xs font-bold shadow-sm',
        row.phase === 'upcoming'
          ? 'bg-sky-500 text-white'
          : row.endingSoon
            ? 'bg-rose-500 text-white'
            : 'bg-gray-900/70 text-white'
      )}
    >
      {eventDdayLabel(row)}
    </span>
  )
}

/** 이벤트 카드 — 카드 전체가 공지 링크 */
export function EventCard({ row }: { row: EventRow }): React.JSX.Element {
  const { notice } = row
  return (
    <a
      href={notice.url}
      target="_blank"
      rel="noreferrer"
      data-event-notice={notice.noticeId}
      className={cx(
        'group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition-colors hover:border-blue-400 dark:bg-gray-800 dark:hover:border-blue-500',
        row.sundayMaple
          ? 'border-amber-300 ring-2 ring-amber-200 dark:border-amber-500/60 dark:ring-amber-500/30'
          : 'border-gray-200 dark:border-gray-700'
      )}
    >
      {/* 홈페이지 공식 썸네일 비율(285:120) — 잘리지 않게 그대로 담는다 */}
      <div className="relative aspect-[285/120] overflow-hidden bg-gray-100 dark:bg-gray-700/60">
        <EventThumbnail noticeId={notice.noticeId} sundayMaple={row.sundayMaple} />
        <span className="absolute top-2 left-2">
          <DdayBadge row={row} />
        </span>
        {row.isNew && (
          <span className="absolute top-2 right-2 rounded-lg bg-violet-600 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
            NEW
          </span>
        )}
      </div>
      <div className="flex flex-1 items-start justify-between gap-2 p-3.5">
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-bold text-gray-900 group-hover:text-blue-600 dark:text-gray-100 dark:group-hover:text-blue-400">
            {notice.title}
          </h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            {formatEventPeriod(notice)}
          </p>
        </div>
        <ExternalLink
          size={14}
          className="mt-1 shrink-0 text-gray-400 group-hover:text-blue-500"
          aria-hidden
        />
      </div>
    </a>
  )
}
