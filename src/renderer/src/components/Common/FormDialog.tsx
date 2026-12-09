import React, { useEffect } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import { Button, IconButton, cx } from '../../design-system'

/** 입력란 공통 모양 (편집 팝업들이 같이 쓴다) */
export const FORM_FIELD_CLASS =
  'w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400'

/** 입력란 제목과 칸 한 묶음 */
export function FormField({
  label,
  className,
  children
}: {
  label: string
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={cx('flex flex-col gap-1.5 text-xs', className)}>
      <span className="text-gray-500 dark:text-gray-400">{label}</span>
      {children}
    </div>
  )
}

/**
 * 기록을 고치는 팝업 틀 (드롭 보관함 판매 창과 같은 모양): 머리 · 입력 · [취소]/[저장].
 * 바깥을 누르거나 Esc를 누르면 닫는다
 */
export default function FormDialog({
  title,
  description,
  icon: Icon,
  iconClassName,
  saveLabel = '저장',
  widthClassName = 'max-w-md',
  footerLeft,
  closeOnEscape = true,
  canSave,
  saving,
  onSave,
  onClose,
  children
}: {
  title: string
  description?: string
  icon: LucideIcon
  /** 머리 아이콘 칸 색 (예: 'bg-blue-500/15 text-blue-600 dark:text-blue-400') */
  iconClassName: string
  saveLabel?: string
  /** 팝업 폭 (기본 'max-w-md') */
  widthClassName?: string
  /** 푸터 왼쪽 보조 액션 영역 */
  footerLeft?: React.ReactNode
  /** Esc 키로 닫기 허용 여부 (위에 다른 팝업이 열려 있으면 false) */
  closeOnEscape?: boolean
  canSave: boolean
  saving: boolean
  onSave: () => void
  onClose: () => void
  children: React.ReactNode
}): React.JSX.Element {
  useEffect(() => {
    if (!closeOnEscape) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeOnEscape, onClose])

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'w-full overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800',
          widthClassName
        )}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span
              className={cx('flex h-9 w-9 items-center justify-center rounded-xl', iconClassName)}
            >
              <Icon size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">{title}</h2>
              {description && (
                <p className="text-xs text-gray-500 dark:text-gray-400">{description}</p>
              )}
            </div>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (canSave && !saving) onSave()
          }}
        >
          <div className="space-y-3 px-5 py-4">{children}</div>
          <div
            className={cx(
              'flex items-center gap-2 border-t border-gray-200 px-5 py-3 dark:border-gray-700',
              footerLeft ? 'justify-between' : 'justify-end'
            )}
          >
            {footerLeft && <div className="flex items-center gap-2">{footerLeft}</div>}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" tone="neutral" size="lg" onClick={onClose}>
                취소
              </Button>
              <Button type="submit" size="lg" weight="bold" disabled={!canSave || saving}>
                {saveLabel}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
