import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, Swords } from 'lucide-react'
import { SELECT_PANEL_CLASS, cx, selectTriggerClassName } from '../../design-system'
import { getBossImageUrl } from '../../registries/boss'
import type { BossSelectGroup } from '../../utils/bossClearTime'
import { matchItemSearch } from '../../utils/koreanSearch'

export const ALL_BOSSES_ID = '__all_bosses__'

type SelectSize = 'sm' | 'md'

const SIZE = {
  md: { trigger: 'px-2.5 py-1.5', width: 'w-64', thumb: 'h-10 w-10', icon: 16 },
  sm: { trigger: 'px-2 py-1', width: 'w-52', thumb: 'h-8 w-8', icon: 14 }
} as const

export default function BossIconSelect({
  groups,
  selectedBossName,
  onChange,
  allOption,
  countsByBossName,
  size = 'md',
  align = 'left',
  widthClassName,
  isDisabled
}: {
  groups: BossSelectGroup[]
  selectedBossName: string
  onChange: (bossName: string) => void
  allOption?: { label: string }
  countsByBossName?: ReadonlyMap<string, number>
  size?: SelectSize
  align?: 'left' | 'right'
  widthClassName?: string
  /** 고를 수 없는 보스 (흐리게, 누를 수 없음 — 예: 기록이 없는 보스) */
  isDisabled?: (bossName: string) => boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const sizing = SIZE[size]

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return
      setOpen(false)
      setQuery('')
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open])

  useEffect(() => {
    if (open) searchRef.current?.focus()
  }, [open])

  const filteredGroups = useMemo(() => {
    const trimmed = query.trim()
    if (!trimmed) return groups
    return groups.filter((group) => matchItemSearch(group.bossName, trimmed))
  }, [groups, query])

  const totalCount = useMemo(() => {
    if (!countsByBossName) return null
    let sum = 0
    for (const count of countsByBossName.values()) sum += count
    return sum
  }, [countsByBossName])

  const isAllSelected = Boolean(allOption) && selectedBossName === ALL_BOSSES_ID
  const selectedGroup = !isAllSelected
    ? (groups.find((g) => g.bossName === selectedBossName) ?? null)
    : null
  const selectedImage = selectedGroup ? getBossImageUrl(selectedGroup.bossName) : ''
  const triggerCount = countsByBossName
    ? isAllSelected
      ? totalCount
      : selectedGroup
        ? (countsByBossName.get(selectedGroup.bossName) ?? 0)
        : null
    : null

  const choose = (nextBossName: string): void => {
    onChange(nextBossName)
    setOpen(false)
    setQuery('')
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false)
          setQuery('')
        }
      }}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="보스 선택"
        onClick={() => (open ? (setOpen(false), setQuery('')) : setOpen(true))}
        className={cx(
          'flex items-center gap-2.5',
          selectTriggerClassName(open),
          sizing.trigger,
          widthClassName ?? sizing.width
        )}
      >
        <div
          className={`${sizing.thumb} flex shrink-0 items-center justify-center overflow-hidden rounded-lg ${
            isAllSelected
              ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
              : 'bg-gray-100 text-gray-400 dark:bg-gray-700/60'
          }`}
        >
          {isAllSelected ? (
            <Swords size={sizing.icon} />
          ) : selectedImage ? (
            <img
              src={selectedImage}
              alt={selectedGroup?.bossName ?? ''}
              className="h-full w-full object-cover"
            />
          ) : (
            <Swords size={sizing.icon} />
          )}
        </div>

        <div className="min-w-0 flex-1 text-left">
          <p className="truncate text-sm font-semibold">
            {isAllSelected
              ? allOption?.label
              : (selectedGroup?.bossName ?? selectedBossName) || '보스 선택'}
          </p>
        </div>

        {triggerCount !== null && (
          <span className="shrink-0 text-xs font-medium text-gray-400 tabular-nums dark:text-gray-500">
            {triggerCount}건
          </span>
        )}

        <ChevronDown
          size={16}
          className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className={cx(
            'absolute top-full z-30 mt-1.5 w-[330px] sm:w-[376px]',
            SELECT_PANEL_CLASS,
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          <div className="group mb-2 flex items-center gap-1.5 border-b-2 border-gray-100 px-2 pt-0.5 pb-1.5 transition-colors focus-within:border-blue-400 dark:border-gray-700 dark:focus-within:border-blue-500">
            <Search
              size={14}
              className="shrink-0 text-gray-400 transition-colors group-focus-within:text-blue-500 dark:group-focus-within:text-blue-400"
            />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="보스 이름 또는 초성 검색"
              aria-label="보스 검색"
              className="min-w-0 flex-1 bg-transparent py-1 text-sm text-gray-900 placeholder-gray-400 outline-none! dark:text-gray-100 dark:placeholder-gray-500"
            />
          </div>

          {allOption && !query.trim() && (
            <button
              type="button"
              onClick={() => choose(ALL_BOSSES_ID)}
              className={`mb-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold transition ${
                isAllSelected
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                  : 'text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700/60'
              }`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
                <Swords size={14} />
              </span>
              <span className="flex-1">{allOption.label}</span>
              {totalCount !== null && (
                <span className="text-xs text-gray-400 tabular-nums dark:text-gray-500">
                  {totalCount}건
                </span>
              )}
              {isAllSelected && <Check size={14} className="shrink-0" />}
            </button>
          )}

          {filteredGroups.length === 0 ? (
            <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
              검색 결과가 없습니다.
            </p>
          ) : (
            <div
              role="listbox"
              className="grid max-h-72 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5"
            >
              {filteredGroups.map((group) => {
                const active = !isAllSelected && selectedBossName === group.bossName
                const imageUrl = getBossImageUrl(group.bossName)
                const count = countsByBossName?.get(group.bossName) ?? 0
                const disabled = isDisabled?.(group.bossName) ?? false
                return (
                  <button
                    key={group.bossName}
                    type="button"
                    role="option"
                    aria-selected={active}
                    aria-disabled={disabled}
                    disabled={disabled}
                    onClick={() => choose(group.bossName)}
                    className={`relative flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition ${
                      active
                        ? 'border-blue-500 bg-blue-50 text-blue-700 ring-1 ring-blue-500 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-400'
                        : disabled
                          ? 'cursor-not-allowed border-transparent bg-gray-50/70 text-gray-400 opacity-35 grayscale dark:bg-gray-900/40 dark:text-gray-500'
                          : 'border-transparent bg-gray-50/70 text-gray-700 hover:border-gray-200 hover:bg-gray-100 dark:bg-gray-900/40 dark:text-gray-200 dark:hover:border-gray-700 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    {count > 0 && (
                      <span className="absolute top-1 right-1 rounded-full bg-blue-600 px-1 py-px text-[9px] leading-none font-bold text-white tabular-nums">
                        {count}
                      </span>
                    )}
                    <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-800">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={group.bossName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Swords size={16} className="text-gray-400" />
                      )}
                    </div>
                    <span className="w-full truncate text-[11px] font-medium">
                      {group.bossName}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
