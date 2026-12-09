import React, { useState } from 'react'
import { DESKTOP_CONTROL, FONT_SIZE, RADIUS, cx, normalizeHexColor } from '../../design-system'

/**
 * 색 선택기 + hex 입력 (커스텀 테마 4색, 대시보드 카드 색).
 * 입력 중인 글자는 포커스가 있을 때만 따로 들고, 6자리 hex가 되면 바로 반영한다
 */
export default function ColorField({
  id,
  label,
  hint,
  value,
  onChange
}: {
  /** hex 입력란 id (라벨이 가리킨다) */
  id: string
  label: string
  /** 라벨 옆 흐린 설명 (쓰이는 곳) */
  hint?: string
  value: string
  onChange: (hex: string) => void
}): React.JSX.Element {
  const [typing, setTyping] = useState<string | null>(null)
  return (
    <div className="flex items-center gap-2.5">
      <input
        type="color"
        aria-label={`${label} 색 고르기`}
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        className={cx(
          'h-9 w-9 shrink-0 cursor-pointer border border-gray-200 bg-transparent p-0.5 dark:border-gray-600',
          '[&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:p-0',
          RADIUS.control,
          DESKTOP_CONTROL
        )}
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className={cx(FONT_SIZE['12px'], 'block font-semibold')}>
          {label}
          {hint && (
            <span
              className={cx(
                FONT_SIZE['10px'],
                'ml-1.5 font-normal text-gray-400 dark:text-gray-500'
              )}
            >
              {hint}
            </span>
          )}
        </label>
        <input
          id={id}
          value={typing ?? value.toUpperCase()}
          spellCheck={false}
          maxLength={7}
          onFocus={() => setTyping(value.toUpperCase())}
          onBlur={() => setTyping(null)}
          onChange={(event) => {
            setTyping(event.target.value)
            const hex = normalizeHexColor(event.target.value)
            if (hex) onChange(hex)
          }}
          className="mt-0.5 w-full rounded-md border border-gray-200 bg-white px-2 py-1 font-mono text-xs uppercase text-gray-700 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
        />
      </div>
    </div>
  )
}
