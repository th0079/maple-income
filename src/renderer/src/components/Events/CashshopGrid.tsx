import React, { useState } from 'react'
import { ExternalLink, ShoppingBag } from 'lucide-react'
import type { NoticeBoardItem } from '@shared/types'
import { cx } from '../../design-system'
import {
  cashshopSaleLabel,
  cashshopSaleState,
  splitCashshopTitle,
  type CashshopSaleState
} from '../../utils/noticeBoards'

const SALE_BADGE: Record<
  Exclude<CashshopSaleState, 'ended'>,
  { label: string; className: string }
> = {
  always: { label: '상시', className: 'bg-gray-900/70 text-white' },
  onSale: { label: '판매 중', className: 'bg-emerald-500 text-white' },
  upcoming: { label: '판매 예정', className: 'bg-sky-500 text-white' }
}

/** 캐시샵 썸네일 (공식 이미지, 잘리지 않게) — 못 받으면 기본 그림 */
function CashshopThumbnail({ src }: { src: string | null }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-100 to-violet-100 text-pink-400 dark:from-pink-950/50 dark:to-violet-950/50 dark:text-pink-300/70">
        <ShoppingBag size={32} strokeWidth={1.6} />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className="h-full w-full object-contain"
    />
  )
}

/** 캐시샵 탭 — 카드 전체가 공지 링크, 판매 기간 표시 */
export default function CashshopGrid({
  items,
  nowMs,
  baseline
}: {
  items: readonly NoticeBoardItem[]
  nowMs: number
  baseline: number | null
}): React.JSX.Element {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => {
        const { name, prefix } = splitCashshopTitle(item.title)
        const state = cashshopSaleState(item, nowMs)
        const badge = state === 'ended' ? null : SALE_BADGE[state]
        const isNew = baseline !== null && item.noticeId > baseline
        return (
          <a
            key={item.noticeId}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            data-cashshop-notice={item.noticeId}
            className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition-colors hover:border-blue-400 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-blue-500"
          >
            {/* 캐시샵 공식 썸네일 비율(443:130) — 잘리지 않게 그대로 담는다 */}
            <div className="relative aspect-[443/130] overflow-hidden bg-white dark:bg-gray-900/40">
              <CashshopThumbnail src={item.thumbnailUrl} />
              {badge && (
                <span
                  className={cx(
                    'absolute top-2 left-2 rounded-lg px-2 py-0.5 text-xs font-bold shadow-sm',
                    badge.className
                  )}
                >
                  {badge.label}
                </span>
              )}
              {isNew && (
                <span className="absolute top-2 right-2 rounded-lg bg-violet-600 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
                  NEW
                </span>
              )}
            </div>
            <div className="flex flex-1 items-start justify-between gap-2 p-3.5">
              <div className="min-w-0">
                <h3 className="line-clamp-2 font-bold text-gray-900 group-hover:text-blue-600 dark:text-gray-100 dark:group-hover:text-blue-400">
                  {name}
                </h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {cashshopSaleLabel(item, nowMs)}
                  {prefix && <span className="text-gray-400 dark:text-gray-500"> · {prefix}</span>}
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
      })}
    </div>
  )
}
