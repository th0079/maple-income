import type React from 'react'
import { cx } from '../../design-system'

/**
 * 페이지 머리(PageHeader actions) 도구 막대: 한 테두리 안에 버튼을 구분선으로 나란히 둔다.
 * 글자는 같은 회색이고 아이콘 색으로만 구분한다 (드롭 아이템·사냥 기록·강화 기록)
 */
export function HeaderToolbar({
  children,
  size = 'default',
  className
}: {
  children: React.ReactNode
  /** sm: 모달 툴바용(높이 32·text-xs), xl: 옆에 놓인 xl 버튼(높이 40·rounded-xl)과 맞춘다 */
  size?: 'sm' | 'default' | 'xl'
  className?: string
}): React.JSX.Element {
  return (
    <div
      data-header-toolbar
      className={cx(
        'flex items-stretch divide-x divide-gray-200 overflow-hidden border border-gray-200 bg-white font-medium text-gray-600 shadow-xs dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300',
        size === 'xl'
          ? 'h-10 rounded-xl text-sm'
          : size === 'sm'
            ? 'h-8 rounded-lg text-xs'
            : 'h-[38px] rounded-lg text-sm',
        className
      )}
    >
      {children}
    </div>
  )
}

/** 도구 막대의 버튼 한 칸 (아이콘 + 글자) */
export function HeaderToolButton({
  icon: Icon,
  iconClassName,
  active = false,
  activeClassName,
  compact = false,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  className?: string
  icon: React.ComponentType<{ size?: number; className?: string }>
  /** 아이콘 색 (예: 'text-indigo-500 dark:text-indigo-400') */
  iconClassName: string
  /** 토글 버튼의 활성화 상태 */
  active?: boolean
  /** active일 때 적용할 바탕·글자 클래스 */
  activeClassName?: string
  /** 모달 툴바 등 좁은 영역용 패딩·아이콘 축소 */
  compact?: boolean
}): React.JSX.Element {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'flex cursor-pointer items-center gap-1.5 whitespace-nowrap transition',
        compact ? 'px-2.5' : 'px-3',
        active && activeClassName
          ? activeClassName
          : 'hover:bg-gray-50 hover:text-gray-900 dark:hover:bg-gray-700/60 dark:hover:text-white',
        className
      )}
    >
      <Icon size={compact ? 14 : 15} className={cx('shrink-0', iconClassName)} />
      {children}
    </button>
  )
}
