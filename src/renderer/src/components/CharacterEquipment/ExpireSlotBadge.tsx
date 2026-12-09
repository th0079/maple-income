import { expireBadge } from './lib/cosmetic'

const POSITION = {
  'bottom-right': '-right-1.5 -bottom-1.5',
  'top-right': '-top-1.5 -right-1.5',
  'top-left': '-top-1.5 -left-1.5'
} as const

/**
 * 칸 모서리에 붙는 남은 기간 뱃지 (`D-30`·`D-day`, 만료는 빨간 `만료`, 영구면 그리지 않는다).
 * 장비 칸은 오른쪽 아래가 별 뱃지 자리라 오른쪽 위, 칭호·캐시 장비는 오른쪽 아래·옵션 기간은 왼쪽 위(보라)
 */
export default function ExpireSlotBadge({
  value,
  position,
  kind = 'item'
}: {
  value: string | null | undefined
  position: keyof typeof POSITION
  /** option이면 옵션 유효 기간 (보라) */
  kind?: 'item' | 'option'
}): React.JSX.Element | null {
  const badge = expireBadge(value)
  if (!badge) return null
  return (
    <span
      data-expire-badge={kind}
      className={`absolute z-10 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap text-white tabular-nums shadow ring-2 ring-white dark:ring-gray-800 ${POSITION[position]} ${
        badge.expired
          ? 'bg-red-600'
          : kind === 'option'
            ? 'bg-violet-600'
            : 'bg-gray-900 dark:bg-black'
      }`}
    >
      {badge.text}
    </span>
  )
}
