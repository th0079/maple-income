import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import {
  SELECT_PANEL_CLASS,
  cx,
  selectOptionClassName,
  selectTriggerClassName
} from '../../../design-system'
import {
  isFilterSearchable,
  moveActiveIndex,
  resolveSelectedOption,
  searchFilterOptions,
  type HistoryFilterOption
} from '../lib/filterSelect'

/** 강화 기록의 캐릭터·아이템·종류 거르기 (이름 옆에 이미지를 함께 보여 주는 선택 상자) */
export default function HistoryFilterSelect({
  label,
  options,
  value,
  onChange,
  widthClassName
}: {
  /** 화면 낭독기용 이름 */
  label: string
  /** 첫 항목은 '모든 …' */
  options: readonly HistoryFilterOption[]
  value: string
  onChange: (value: string) => void
  /** 폭 (자리가 모자라면 이보다 줄어든다) */
  widthClassName: string
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const searchable = isFilterSearchable(options)
  const visibleOptions = searchFilterOptions(options, query)
  const selected = resolveSelectedOption(options, value)
  // 방향키로 옮긴 자리를 포커스가 있는 칸(검색칸 또는 트리거)이 화면 낭독기에 알린다
  const comboboxProps = {
    role: 'combobox',
    'aria-haspopup': 'listbox',
    'aria-expanded': open,
    'aria-controls': open ? listId : undefined,
    'aria-activedescendant':
      open && visibleOptions[activeIndex] ? `${listId}-${activeIndex}` : undefined
  } as const

  useEffect(() => {
    if (!open) return
    searchRef.current?.focus()
    const handlePointerDown = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open])

  // 가리킨 항목이 목록 밖에 있으면 목록만 스크롤한다 (페이지는 움직이지 않는다)
  useEffect(() => {
    const list = listRef.current
    const item = list?.children[activeIndex] as HTMLElement | undefined
    if (!open || !list || !item) return
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight
    }
  }, [activeIndex, open])

  function openList(): void {
    setQuery('')
    setActiveIndex(options.findIndex((option) => option.value === value))
    setOpen(true)
  }

  function closeList(): void {
    setOpen(false)
    triggerRef.current?.focus()
  }

  function choose(next: string): void {
    onChange(next)
    closeList()
  }

  function handleKeyDown(event: React.KeyboardEvent): void {
    // 한글 조합 중의 키는 입력기가 쓴다
    if (event.nativeEvent.isComposing) return
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : null
    if (!open) {
      if (step !== null) {
        event.preventDefault()
        openList()
      }
      return
    }
    if (step !== null) {
      event.preventDefault()
      setActiveIndex((index) => moveActiveIndex(index, step, visibleOptions.length))
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeList()
    } else if (event.key === 'Tab') {
      setOpen(false)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const option = visibleOptions[activeIndex]
      if (option) choose(option.value)
    }
  }

  return (
    <div ref={rootRef} className={cx('relative min-w-0', widthClassName)} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        {...comboboxProps}
        aria-label={`${label}: ${selected.label}`}
        title={selected.label}
        onClick={() => (open ? setOpen(false) : openList())}
        className={cx(
          'flex w-full items-center gap-1.5 py-1 pr-2 pl-1.5 text-xs',
          selectTriggerClassName(open)
        )}
      >
        <OptionImage>{selected.image}</OptionImage>
        <span className="min-w-0 flex-1 truncate text-left font-semibold">
          {selected.mark}
          {selected.label}
        </span>
        <ChevronDown
          size={14}
          className={cx('shrink-0 text-gray-400 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          className={cx(
            'absolute top-full left-0 z-30 mt-1.5 w-[max(100%,16rem)]',
            SELECT_PANEL_CLASS
          )}
        >
          {searchable && (
            <div className="group mb-1 flex items-center gap-1.5 border-b-2 border-gray-100 px-2 pt-0.5 pb-1.5 transition-colors focus-within:border-blue-400 dark:border-gray-700 dark:focus-within:border-blue-500">
              <Search
                size={14}
                className="shrink-0 text-gray-400 transition-colors group-focus-within:text-blue-500 dark:group-focus-within:text-blue-400"
              />
              <input
                ref={searchRef}
                type="text"
                {...comboboxProps}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setActiveIndex(0)
                }}
                placeholder="이름 또는 초성 검색"
                aria-label={`${label} 검색`}
                className="min-w-0 flex-1 bg-transparent py-1 text-xs text-gray-900 placeholder-gray-400 outline-none! dark:text-gray-100 dark:placeholder-gray-500"
              />
            </div>
          )}
          {visibleOptions.length === 0 && (
            <p role="status" className="py-4 text-center text-xs text-gray-400 dark:text-gray-500">
              검색 결과가 없습니다.
            </p>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            className="relative max-h-72 overflow-y-auto"
          >
            {visibleOptions.map((option, index) => {
              const isSelected = option.value === value
              return (
                <li
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  title={option.label}
                  // 누르는 동안에도 포커스는 검색칸·트리거에 둔다
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option.value)}
                  // 방향키로 스크롤될 때 멈춰 있는 마우스가 자리를 빼앗지 않게 움직일 때만 따라간다
                  onMouseMove={() => setActiveIndex(index)}
                  className={cx(
                    'flex items-center gap-2 text-xs',
                    selectOptionClassName(index === activeIndex, isSelected)
                  )}
                >
                  <OptionImage>{option.image}</OptionImage>
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {option.mark}
                    {option.label}
                  </span>
                  {option.detail && (
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                      {option.detail}
                    </span>
                  )}
                  {isSelected && <Check size={14} className="shrink-0" />}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

function OptionImage({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center text-gray-400 dark:text-gray-500">
      {children}
    </span>
  )
}
