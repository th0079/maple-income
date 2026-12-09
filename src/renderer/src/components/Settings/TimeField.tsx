import React, { useEffect, useRef, useState } from 'react'
import { Clock } from 'lucide-react'
import { cx } from '../../design-system'

import { readWheelStep, stepWheelValue } from './timeFieldWheel'

const pad = (value: number): string => String(value).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute)

/**
 * 휠 한 칸에 값을 1씩 바꾸는 세로 목록 (시 또는 분). Chromium 기본 시각 선택 창은 휠 한 칸에 여러 줄씩 넘어가
 * 세세하게 고르기 어려워 대신 쓴다. 고른 값은 늘 목록 가운데에 둔다
 */
function WheelColumn({
  values,
  value,
  suffix,
  label,
  onChange
}: {
  values: number[]
  value: number
  suffix: string
  label: string
  onChange: (value: number) => void
}): React.JSX.Element {
  const listRef = useRef<HTMLUListElement>(null)
  // 휠 처리기는 한 번만 붙이고, 지금 값·콜백은 그린 뒤에 옮겨 둔다
  const stateRef = useRef({ value, onChange, accumulated: 0 })
  useEffect(() => {
    stateRef.current.value = value
    stateRef.current.onChange = onChange
  })

  // 바깥 페이지는 건드리지 않고 목록 안에서만 고른 값을 가운데로 옮긴다
  useEffect(() => {
    const list = listRef.current
    const item = list?.querySelector<HTMLElement>(`[data-value="${value}"]`)
    if (!list || !item) return
    list.scrollTop = item.offsetTop - list.clientHeight / 2 + item.offsetHeight / 2
  }, [value])

  // React의 onWheel은 기본 스크롤을 막을 수 없어(passive) 직접 붙인다
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const handleWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const state = stateRef.current
      const { step, accumulated } = readWheelStep(
        state.accumulated,
        event.deltaY,
        event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL
      )
      state.accumulated = accumulated
      if (step !== 0) state.onChange(stepWheelValue(values, state.value, step))
    }
    list.addEventListener('wheel', handleWheel, { passive: false })
    return () => list.removeEventListener('wheel', handleWheel)
  }, [values])

  return (
    <ul
      ref={listRef}
      role="listbox"
      aria-label={label}
      className="relative h-40 w-16 overflow-y-auto py-16 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {values.map((candidate) => (
        <li key={candidate}>
          <button
            type="button"
            role="option"
            aria-selected={candidate === value}
            data-value={candidate}
            onClick={() => onChange(candidate)}
            className={cx(
              'h-8 w-full rounded-lg text-sm transition',
              candidate === value
                ? 'bg-blue-500 font-semibold text-white'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700'
            )}
          >
            {pad(candidate)}
            {suffix}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** 알림 시각 입력 — 직접 입력은 기본 시각 입력란 그대로, 시계 단추는 휠 한 칸에 1씩 움직이는 선택 창 */
export default function TimeField({
  hour,
  minute,
  className,
  onChange
}: {
  hour: number
  minute: number
  className: string
  onChange: (time: { hour: number; minute: number }) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative flex items-center">
      <input
        type="time"
        aria-label="알림 시각"
        value={`${pad(hour)}:${pad(minute)}`}
        onChange={(e) => {
          const [nextHour, nextMinute] = e.target.value.split(':').map(Number)
          if (Number.isInteger(nextHour) && Number.isInteger(nextMinute)) {
            onChange({ hour: nextHour, minute: nextMinute })
          }
        }}
        className={cx(className, 'pr-8 [&::-webkit-calendar-picker-indicator]:hidden')}
      />
      <button
        type="button"
        aria-label="알림 시각 고르기"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="absolute right-1.5 rounded p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
      >
        <Clock size={14} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 flex gap-1 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg dark:border-gray-700 dark:bg-gray-800">
          <WheelColumn
            values={HOURS}
            value={hour}
            suffix="시"
            label="시"
            onChange={(next) => onChange({ hour: next, minute })}
          />
          <WheelColumn
            values={MINUTES}
            value={minute}
            suffix="분"
            label="분"
            onChange={(next) => onChange({ hour, minute: next })}
          />
        </div>
      )}
    </div>
  )
}
