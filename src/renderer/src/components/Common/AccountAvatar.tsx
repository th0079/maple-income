import React from 'react'
import { cx } from '../../design-system'
import { accountInitial } from '../../stores/profileStore'

/** 계정 순서별 색 (최대 5개) — 사이드바 계정 단추·계정 목록에서 계정을 한눈에 구별한다 */
const ACCOUNT_TONES = [
  'bg-blue-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-500 text-white',
  'bg-violet-600 text-white',
  'bg-rose-600 text-white'
] as const

const SIZE = {
  sm: 'h-6 w-6 text-[11px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-9 w-9 text-sm'
} as const

/** 계정 이름의 첫 글자를 계정 순서 색 원 안에 그린다 */
export default function AccountAvatar({
  label,
  index,
  size = 'md',
  className
}: {
  label: string
  /** 계정 목록에서의 순서 (색을 고른다) */
  index: number
  size?: keyof typeof SIZE
  className?: string
}): React.JSX.Element {
  const initial = accountInitial(label)
  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-extrabold leading-none',
        ACCOUNT_TONES[
          ((index % ACCOUNT_TONES.length) + ACCOUNT_TONES.length) % ACCOUNT_TONES.length
        ],
        SIZE[size],
        className
      )}
    >
      {initial}
    </span>
  )
}
