import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Package, Plus, Search, Sparkles } from 'lucide-react'
import type { DropItem } from '@shared/types'
import { getDropImage } from '../../utils/dropItemImage'
import { formatMeso } from '../../utils/incomeCalculator'
import { getQuickRegisterItemNames } from '../../registries/drop'
import { matchItemSearch } from '../../utils/koreanSearch'
import { cx, SELECT_PANEL_CLASS } from '../../design-system'

export interface SelectedDropItemResult {
  id: string
  name: string
  isNew?: boolean
  defaultPrice?: number
}

interface DropItemComboboxProps {
  selectedItemId: string
  items: DropItem[]
  onSelect: (result: SelectedDropItemResult) => void
  className?: string
  placeholder?: string
  /** md는 얼굴이 있는 캐릭터 선택 칸(CharacterSelect sm)과 같은 높이 */
  size?: 'sm' | 'md'
}

export default function DropItemCombobox({
  selectedItemId,
  items,
  onSelect,
  className,
  placeholder = '아이템 검색 (초성/이름)',
  size = 'sm'
}: DropItemComboboxProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [focusedIndex, setFocusedIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // 현재 선택된 아이템 정보 (등록된 아이템 또는 카탈로그/신규 아이템)
  const currentItem = items.find((item) => item.id === selectedItemId)
  const currentCatalogName = selectedItemId.startsWith('catalog__')
    ? selectedItemId.replace(/^catalog__/, '')
    : selectedItemId.startsWith('custom__')
      ? selectedItemId.replace(/^custom__/, '')
      : null

  // 빠른 등록 핵심 아이템 목록 중 아직 items에 등록되지 않은 것들
  const catalogItemNames = useMemo(() => {
    const existingNames = new Set(items.map((i) => i.name.trim()))
    return getQuickRegisterItemNames().filter((name) => !existingNames.has(name.trim()))
  }, [items])

  // 검색 쿼리에 따라 필터링된 결과
  const filteredRegistered = useMemo(() => {
    if (!searchQuery.trim()) return items
    return items.filter((item) => matchItemSearch(item.name, searchQuery))
  }, [items, searchQuery])

  const filteredCatalog = useMemo(() => {
    if (!searchQuery.trim()) return catalogItemNames
    return catalogItemNames.filter((name) => matchItemSearch(name, searchQuery))
  }, [catalogItemNames, searchQuery])

  // 전체 검색 결과 리스트 (키보드 내비게이션용 평탄화)
  const flattenedOptions = useMemo(() => {
    const result: Array<
      | { type: 'registered'; item: DropItem }
      | { type: 'catalog'; name: string }
      | { type: 'custom'; name: string }
    > = []

    for (const item of filteredRegistered) {
      result.push({ type: 'registered', item })
    }

    for (const name of filteredCatalog) {
      result.push({ type: 'catalog', name })
    }

    const queryTrimmed = searchQuery.trim()
    if (
      queryTrimmed &&
      !items.some((i) => i.name.toLowerCase() === queryTrimmed.toLowerCase()) &&
      !catalogItemNames.some((name) => name.toLowerCase() === queryTrimmed.toLowerCase())
    ) {
      result.push({ type: 'custom', name: queryTrimmed })
    }

    return result
  }, [filteredRegistered, filteredCatalog, searchQuery, items, catalogItemNames])

  // 외부 클릭 시 닫기
  useEffect(() => {
    function handleClickOutside(event: MouseEvent): void {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setSearchQuery('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // 포커스 인덱스가 보이지 않는 스크롤 영역에 있을 때 자동 스크롤
  useEffect(() => {
    if (focusedIndex >= 0 && listRef.current) {
      const activeElement = listRef.current.children[focusedIndex] as HTMLElement
      if (activeElement) {
        activeElement.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [focusedIndex])

  function handleSelectOption(option: (typeof flattenedOptions)[number]): void {
    if (option.type === 'registered') {
      onSelect({
        id: option.item.id,
        name: option.item.name,
        defaultPrice: option.item.price,
        isNew: false
      })
    } else if (option.type === 'catalog') {
      onSelect({
        id: `catalog__${option.name}`,
        name: option.name,
        defaultPrice: 0,
        isNew: true
      })
    } else {
      onSelect({
        id: `custom__${option.name}`,
        name: option.name,
        defaultPrice: 0,
        isNew: true
      })
    }
    setIsOpen(false)
    setSearchQuery('')
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'Enter') {
        setIsOpen(true)
        event.preventDefault()
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setFocusedIndex((prev) => (prev + 1 < flattenedOptions.length ? prev + 1 : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setFocusedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : flattenedOptions.length - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (focusedIndex >= 0 && focusedIndex < flattenedOptions.length) {
        handleSelectOption(flattenedOptions[focusedIndex])
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
      setSearchQuery('')
    }
  }

  const displayName = currentItem?.name || currentCatalogName || placeholder
  const selectedImage = currentItem
    ? currentItem.iconUrl || getDropImage(currentItem.name)
    : currentCatalogName
      ? getDropImage(currentCatalogName)
      : null

  return (
    <div ref={containerRef} className={cx('relative', className)}>
      <div
        className={cx(
          'flex w-full cursor-pointer items-center justify-between rounded-xl border border-gray-300 bg-white px-2.5 py-1 transition-colors dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100',
          size === 'md' ? 'h-[42px] text-sm' : 'h-[34px] text-xs',
          isOpen && 'ring-2 ring-blue-400 border-transparent dark:ring-blue-400'
        )}
        data-drop-item-trigger
        onClick={() => {
          setIsOpen((prev) => !prev)
          if (!isOpen) {
            setTimeout(() => inputRef.current?.focus(), 50)
          }
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {selectedImage ? (
            <img
              src={selectedImage}
              alt=""
              className={cx('shrink-0 object-contain', size === 'md' ? 'h-7 w-7' : 'h-5 w-5')}
            />
          ) : (
            <Package size={14} className="shrink-0 text-gray-400" />
          )}
          <span
            className={cx(
              'truncate',
              currentItem || currentCatalogName
                ? 'font-medium text-gray-800 dark:text-gray-100'
                : 'text-gray-400 dark:text-gray-500'
            )}
          >
            {displayName}
          </span>
        </div>
        <ChevronDown size={14} className="shrink-0 text-gray-400 transition-transform" />
      </div>

      {isOpen && (
        <div
          className={cx(
            SELECT_PANEL_CLASS,
            'absolute left-0 top-[calc(100%+4px)] z-50 flex max-h-[340px] w-[320px] flex-col p-2 shadow-xl sm:w-[360px]'
          )}
        >
          {/* 검색 입력창 */}
          <div className="relative mb-2 flex items-center">
            <Search size={14} className="absolute left-2.5 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setFocusedIndex(0)
              }}
              onKeyDown={handleKeyDown}
              placeholder="아이템명 또는 초성 검색 (예: ㅁㄱㅇ, 트왈마)"
              className="w-full rounded-lg border border-gray-200 bg-gray-50 py-1.5 pl-8 pr-2.5 text-xs text-gray-800 placeholder-gray-400 focus:border-blue-400 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-900/60 dark:text-gray-100 dark:placeholder-gray-500"
            />
          </div>

          {/* 항목 리스트 */}
          <div ref={listRef} className="flex-1 overflow-y-auto space-y-1 pr-1">
            {flattenedOptions.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
                일치하는 아이템이 없습니다.
              </div>
            ) : (
              flattenedOptions.map((option, index) => {
                const isFocused = index === focusedIndex

                if (option.type === 'registered') {
                  const isSelected = option.item.id === selectedItemId
                  const imgSrc = option.item.iconUrl || getDropImage(option.item.name)

                  return (
                    <div
                      key={option.item.id}
                      data-drop-item-option={option.item.name}
                      onClick={() => handleSelectOption(option)}
                      onMouseEnter={() => setFocusedIndex(index)}
                      className={cx(
                        'flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors',
                        isFocused || isSelected
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-200'
                          : 'text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-700/50'
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {imgSrc ? (
                          <img src={imgSrc} alt="" className="h-5 w-5 shrink-0 object-contain" />
                        ) : (
                          <Package size={14} className="text-gray-400" />
                        )}
                        <span className="truncate font-medium">{option.item.name}</span>
                        {isSelected && <Check size={13} className="shrink-0 text-blue-600" />}
                      </div>
                      {option.item.price > 0 ? (
                        <span className="shrink-0 pl-2 text-[11px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatMeso(option.item.price)}
                        </span>
                      ) : (
                        <span className="shrink-0 pl-2 text-[10px] text-gray-400 dark:text-gray-500">
                          시세 없음
                        </span>
                      )}
                    </div>
                  )
                }

                if (option.type === 'catalog') {
                  const isSelected = selectedItemId === `catalog__${option.name}`
                  const imgSrc = getDropImage(option.name)

                  return (
                    <div
                      key={`cat__${option.name}`}
                      onClick={() => handleSelectOption(option)}
                      onMouseEnter={() => setFocusedIndex(index)}
                      className={cx(
                        'flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors',
                        isFocused || isSelected
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-200'
                          : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700/50'
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {imgSrc ? (
                          <img src={imgSrc} alt="" className="h-5 w-5 shrink-0 object-contain" />
                        ) : (
                          <Package size={14} className="text-gray-400" />
                        )}
                        <span className="truncate font-medium">{option.name}</span>
                        {isSelected && <Check size={13} className="shrink-0 text-blue-600" />}
                      </div>
                      <span className="shrink-0 pl-2 text-[10px] text-gray-400 dark:text-gray-500">
                        시세 없음
                      </span>
                    </div>
                  )
                }

                // 직접 입력 추가
                return (
                  <div
                    key={`custom__${option.name}`}
                    onClick={() => handleSelectOption(option)}
                    onMouseEnter={() => setFocusedIndex(index)}
                    className={cx(
                      'flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-colors border border-dashed border-blue-300 dark:border-blue-700',
                      isFocused
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-200'
                        : 'text-blue-600 hover:bg-blue-50/50 dark:text-blue-400 dark:hover:bg-blue-950/20'
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Sparkles size={14} className="shrink-0 text-blue-500" />
                      <span className="truncate font-semibold">
                        &apos;{option.name}&apos; 새 아이템으로 추가
                      </span>
                    </div>
                    <Plus size={14} className="shrink-0 text-blue-500" />
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
