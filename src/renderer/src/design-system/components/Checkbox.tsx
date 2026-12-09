import React from 'react'
import { Check } from 'lucide-react'
import { cx } from '../cx'

export interface CheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: React.ReactNode
  disabled?: boolean
  size?: 'sm' | 'md'
  className?: string
  id?: string
}

/**
 * 디자인 시스템 체크박스 컴포넌트
 */
export function Checkbox({
  checked,
  onChange,
  label,
  disabled = false,
  size = 'sm',
  className,
  id
}: CheckboxProps): React.JSX.Element {
  const boxSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'
  const iconSize = size === 'sm' ? 10 : 12
  const textSize = size === 'sm' ? 'text-[11px]' : 'text-xs'

  return (
    <label
      htmlFor={id}
      className={cx(
        'inline-flex items-center gap-1.5 select-none transition-colors',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
        className
      )}
    >
      <div className="relative flex items-center justify-center">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <div
          className={cx(
            boxSize,
            'flex items-center justify-center rounded transition-all duration-150',
            'border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
            checked
              ? 'border-blue-600 bg-blue-600 text-white shadow-xs dark:border-blue-500 dark:bg-blue-500'
              : 'border-gray-300 bg-white hover:border-blue-400 dark:border-gray-600 dark:bg-gray-800 dark:hover:border-blue-400'
          )}
        >
          {checked && <Check size={iconSize} strokeWidth={3} className="shrink-0" />}
        </div>
      </div>
      {label && (
        <span
          className={cx(
            textSize,
            'font-medium transition-colors',
            checked
              ? 'text-gray-800 dark:text-gray-200'
              : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300'
          )}
        >
          {label}
        </span>
      )}
    </label>
  )
}
