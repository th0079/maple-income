import type { LucideIcon } from 'lucide-react'
import { PAGE_TONE_GRADIENT, type PageTone } from '../../design-system'

/** 페이지 tone (디자인 시스템 PageTone, 페이지별 매핑은 PAGE_TONE) */
export type PageHeaderTone = PageTone

/** 제목 영역의 아이콘 타일 + 제목 + 설명 (PageHeader 안. compact는 한 줄 툴바용 작은 크기) */
export function PageTitle({
  icon: Icon,
  title,
  description,
  tone = 'blue',
  compact = false
}: {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  tone?: PageHeaderTone
  compact?: boolean
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br text-white shadow-sm ${PAGE_TONE_GRADIENT[tone]} ${
          compact ? 'h-9 w-9 rounded-xl' : 'h-11 w-11 rounded-2xl'
        }`}
      >
        <Icon size={compact ? 18 : 22} strokeWidth={2.2} />
      </div>
      <div className="min-w-0">
        <h1
          className={`font-extrabold tracking-tight text-gray-900 dark:text-gray-50 ${
            compact ? 'text-base' : 'text-xl'
          }`}
        >
          {title}
        </h1>
        {description && (
          <p
            className={`text-gray-500 dark:text-gray-400 ${compact ? 'text-xs' : 'mt-0.5 text-sm'}`}
          >
            {description}
          </p>
        )}
      </div>
    </div>
  )
}

/** 모든 페이지 공통 제목 헤더. 오른쪽에 페이지별 조작(캐릭터 선택, 조회 버튼 등)을 둘 수 있다 */
export default function PageHeader({
  actions,
  className = '',
  keepActionsInline = false,
  ...titleProps
}: {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  tone?: PageHeaderTone
  actions?: React.ReactNode
  className?: string
  /** true면 좁은 폭에서도 actions를 다음 줄로 내리지 않고 제목·설명이 대신 줄어든다 */
  keepActionsInline?: boolean
}): React.JSX.Element {
  return (
    <header
      className={`flex items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-xs dark:border-gray-700 dark:bg-gray-800 ${
        keepActionsInline ? 'flex-nowrap' : 'flex-wrap'
      } ${className}`}
    >
      <div className={keepActionsInline ? 'min-w-0 flex-1' : 'min-w-0'}>
        <PageTitle {...titleProps} />
      </div>
      {actions && (
        <div
          className={`flex items-center gap-2 ${keepActionsInline ? 'shrink-0 flex-nowrap' : 'flex-wrap'}`}
        >
          {actions}
        </div>
      )}
    </header>
  )
}
