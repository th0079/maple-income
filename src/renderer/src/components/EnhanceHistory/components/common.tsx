import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cx } from '../../../design-system'
import { formatMeso } from '../lib/format'

/** 조회가 이보다 오래 걸릴 때만 진행 표시를 띄운다 (캐시만 읽는 짧은 조회에서 번쩍이지 않게) */
export const LOAD_PROGRESS_DELAY_MS = 300

export function SummaryStarIcon({
  filled = true,
  className = ''
}: {
  filled?: boolean
  className?: string
}): React.JSX.Element {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      className={className}
      style={{ flexShrink: 0 }}
      aria-hidden="true"
    >
      <polygon
        points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
        fill={filled ? '#ffdd44' : '#2e2c50'}
        stroke={filled ? '#ffdd44' : '#2e2c50'}
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function MesoAmount({
  value,
  className = 'text-sm font-semibold text-gray-900 dark:text-white'
}: {
  value: number | null
  className?: string
}): React.JSX.Element {
  return <p className={className}>{formatMeso(value)}</p>
}

export function StatCard({
  label,
  value,
  sub,
  tone = 'default',
  wrapValue = false,
  image
}: {
  label: string
  value: string
  sub?: React.ReactNode
  tone?: 'default' | 'blue' | 'rose' | 'emerald'
  /** 아이템·큐브 이름처럼 긴 텍스트 값은 자르지 않고 줄바꿈해서 모두 보여준다 */
  wrapValue?: boolean
  /** 값 왼쪽에 보여 줄 이미지 */
  image?: React.ReactNode
}): React.JSX.Element {
  const valueClass = {
    default: 'text-gray-900 dark:text-white',
    blue: 'text-blue-600 dark:text-blue-300',
    rose: 'text-rose-600 dark:text-rose-300',
    emerald: 'text-emerald-600 dark:text-emerald-300'
  }[tone]
  return (
    <div className="min-w-0 rounded-2xl border border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800">
      <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</p>
      <div className={cx('mt-1', Boolean(image) && 'flex items-center gap-2')}>
        {image}
        <p
          className={`min-w-0 font-extrabold tracking-tight ${valueClass} ${
            wrapValue ? 'break-keep text-base leading-snug' : 'truncate text-xl'
          }`}
          title={value}
        >
          {value}
        </p>
      </div>
      {sub && (
        <div className="mt-0.5 break-keep text-xs leading-snug text-gray-500 dark:text-gray-400">
          {sub}
        </div>
      )}
    </div>
  )
}

/**
 * 날짜별 조회 진행 상황 — 헤더의 새로고침 버튼 옆 한 줄에 둔다(목록 위에 두면 나타났다 사라질 때 목록이 밀린다).
 * 불러오는 중에는 `N / M일 조회 중`과 진행 막대(LOAD_PROGRESS_DELAY_MS가 지나도 안 끝났을 때만),
 * 끝난 뒤 실패한 날짜가 있으면 다시 시도
 */
export function LoadProgress({
  doneDays,
  totalDays,
  cachedDays,
  failedDays,
  loading,
  onRetry
}: {
  doneDays: number
  totalDays: number
  cachedDays: number
  failedDays: number
  loading: boolean
  onRetry: () => void
}): React.JSX.Element | null {
  const [delayPassed, setDelayPassed] = useState(false)
  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setDelayPassed(true), LOAD_PROGRESS_DELAY_MS)
    return () => {
      clearTimeout(timer)
      setDelayPassed(false)
    }
  }, [loading])

  if (!loading && failedDays === 0) return null
  if (loading && !delayPassed) return null
  const percent = totalDays > 0 ? Math.round((doneDays / totalDays) * 100) : 0

  if (!loading) {
    return (
      <span className="flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-300">
        {failedDays.toLocaleString()}일을 불러오지 못했습니다
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-rose-50 px-2 py-0.5 hover:bg-rose-100 cursor-pointer dark:bg-rose-900/30"
        >
          다시 시도
        </button>
      </span>
    )
  }
  return (
    <span
      className="flex items-center gap-2 text-xs font-semibold text-gray-600 tabular-nums dark:text-gray-300"
      title={cachedDays > 0 ? `저장된 기록 ${cachedDays.toLocaleString()}일` : undefined}
    >
      <LoaderCircle size={13} className="animate-spin text-blue-500" />
      {doneDays.toLocaleString()} / {totalDays.toLocaleString()}일 조회 중
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-blue-100 dark:bg-blue-950/50">
        <span
          className="block h-full rounded-full bg-blue-500 transition-[width] duration-300 dark:bg-blue-400"
          style={{ width: `${percent}%` }}
        />
      </span>
    </span>
  )
}

/**
 * 아이템 아이콘. 넥슨 아이콘 주소는 인터넷이 있어야 받으므로, 주소가 없거나 받지 못하면 대신할 아이콘을 보여 준다
 */
export function ItemIconImage({
  src,
  alt,
  className,
  fallback
}: {
  src: string | null | undefined
  alt: string
  className: string
  fallback: React.ReactNode
}): React.JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) return <>{fallback}</>
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => setFailedSrc(src)}
    />
  )
}

export function EmptyState({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
      <p className="text-lg">{label}</p>
    </div>
  )
}
