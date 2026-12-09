import React, { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { BossPartyDay } from '@shared/types'
import { cx } from '../../design-system'
import { BOSS_PARTY_DAYS, normalizePartyDays } from '../../utils/bossParty'
import { NOTE_INPUT_CLASS } from './noteStyles'

/** 보스 파티 정기 요일 고르기 (여러 개, 주간 순서 목~수). 칸을 누르면 요일 단추가 펼쳐진다 */
export default function PartyDayPicker({
  value,
  onChange
}: {
  value: readonly BossPartyDay[]
  onChange: (days: BossPartyDay[]) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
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

  const selected = new Set(value)
  const toggle = (day: BossPartyDay): void => {
    const next = new Set(selected)
    if (next.has(day)) next.delete(day)
    else next.add(day)
    onChange(normalizePartyDays([...next]))
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="정기 요일"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={cx(
          NOTE_INPUT_CLASS,
          'flex h-10 items-center justify-between gap-1 py-0 text-xs'
        )}
      >
        <span className={cx('truncate', value.length === 0 && 'text-gray-400')}>
          {value.length === 0 ? '미정' : value.length === 7 ? '매일' : value.join('·')}
        </span>
        <ChevronDown size={14} className="shrink-0 text-gray-400" />
      </button>
      {open && (
        <div
          data-party-day-picker
          className="absolute top-full left-0 z-30 mt-1 flex gap-1 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg dark:border-gray-600 dark:bg-gray-800"
        >
          {BOSS_PARTY_DAYS.map((day) => {
            const active = selected.has(day)
            return (
              <button
                key={day}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(day)}
                className={cx(
                  'h-8 w-8 rounded-lg text-xs font-bold transition',
                  active
                    ? 'bg-violet-600 text-white'
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
                )}
              >
                {day}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
