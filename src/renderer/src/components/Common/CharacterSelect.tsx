import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Loader2, Search, User, Users } from 'lucide-react'
import type { Character, ZeroLook } from '@shared/types'
import {
  SELECT_PANEL_CLASS,
  cx,
  selectOptionClassName,
  selectTriggerClassName
} from '../../design-system'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from './CharacterImage'
import { formatCharacterMeta } from '../../utils/characterMeta'
import { placeFloatingPanel, type FloatingPanelPlacement } from '../../utils/floatingPanel'
import WorldIcon from './WorldIcon'

/** allOption 사용 시 "전체 캐릭터"를 나타내는 선택 값 */
export const ALL_CHARACTERS_ID = 'all'
/** 캐릭터를 지정하지 않고 남긴 기록을 나타내는 선택 값 */
export const UNASSIGNED_CHARACTER_ID = '__unassigned__'

type SelectSize = 'sm' | 'md'

const SIZE = {
  md: {
    trigger: 'px-2.5 py-1.5',
    width: 'w-64',
    avatar: 'h-10 w-10',
    optionAvatar: 'h-9 w-9',
    icon: 16
  },
  sm: { trigger: 'px-2 py-1', width: 'w-56', avatar: 'h-8 w-8', optionAvatar: 'h-8 w-8', icon: 14 }
} as const

function Avatar({
  avatarUrl,
  look,
  className,
  all = false,
  iconSize
}: {
  avatarUrl: string | null
  look?: ZeroLook | null
  className: string
  all?: boolean
  iconSize: number
}): React.JSX.Element {
  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-lg ${
        all
          ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
          : 'bg-gray-100 text-gray-400 dark:bg-gray-700/60'
      }`}
    >
      {all ? (
        <Users size={iconSize} />
      ) : avatarUrl ? (
        <CharacterImage face src={avatarUrl} look={look} className={CHARACTER_FACE_CLASS} />
      ) : (
        <User size={iconSize} />
      )}
    </div>
  )
}

function OptionText({
  title,
  meta,
  worldName
}: {
  title: string
  meta?: string
  /** 캐릭터 이름 앞에 붙이는 월드 아이콘 */
  worldName?: string | null
}): React.JSX.Element {
  return (
    <div className="min-w-0 flex-1 text-left">
      <p className="truncate text-sm font-semibold">
        {worldName && (
          <WorldIcon worldName={worldName} size={13} className="mr-1 inline-block align-[-2px]" />
        )}
        {title}
      </p>
      {meta && <p className="truncate text-[11px] text-gray-400 dark:text-gray-500">{meta}</p>}
    </div>
  )
}

interface SelectOption {
  id: string
  title: string
  meta?: string
  avatarUrl: string | null
  look?: ZeroLook | null
  all?: boolean
  worldName?: string | null
  /** 목록 묶음 — lookup이면 '검색' 묶음 머리 아래에 둔다 */
  group?: 'lookup'
  /** 넥슨에서 이름으로 찾는 항목 (선택 값이 아니다) */
  action?: boolean
}

/** 목록 칸 크기: 폭 w-64, 높이 max-h-80 + 안쪽 여백·테두리 */
const PANEL_WIDTH = 256
const LIST_MAX_HEIGHT = 320
const PANEL_FRAME = 10
/** 한 항목이 차지하는 높이 (조금 넉넉하게) */
const OPTION_HEIGHT = 52

/** 이름으로 찾기 항목의 값 (캐릭터 id와 겹치지 않게) */
const LOOKUP_ACTION_ID = '__lookup-action__'

function toCharacterOption(character: Character, group?: 'lookup'): SelectOption {
  return {
    id: character.id,
    title: character.name,
    meta: formatCharacterMeta(character) || undefined,
    avatarUrl: character.avatarUrl,
    look: character.zeroLook,
    worldName: character.worldName,
    ...(group && { group })
  }
}

/**
 * 앱 공통 캐릭터 선택 드롭다운 (아바타 · 월드 · 직업 · 레벨)
 * - 바깥 클릭/Esc로 닫고 방향키·Enter로 선택
 * - allOption을 주면 맨 위에 "전체 캐릭터" 항목(ALL_CHARACTERS_ID)을 추가한다
 * - lookup을 주면 목록 맨 위에 검색칸을 두어 등록 캐릭터를 거르고, 목록에 없는 이름은 `'이름' 검색` 항목으로
 *   넥슨에서 찾는다(글자를 칠 때마다 부르지 않는다). 찾은 캐릭터는 '검색' 묶음에 둔다
 */
export default function CharacterSelect({
  characters,
  selectedId,
  onChange,
  allOption,
  extraOptions,
  lookup,
  size = 'md',
  align = 'right',
  widthClassName,
  floating = false
}: {
  characters: readonly Character[]
  selectedId: string
  onChange: (id: string) => void
  allOption?: { label: string; description?: string }
  /** 캐릭터 목록 뒤에 덧붙일 항목 (예: 캐릭터 미지정) */
  extraOptions?: { id: string; label: string; description?: string }[]
  /** 이름 검색 (스펙·장비 화면) */
  lookup?: {
    /** 검색으로 찾은 등록하지 않은 캐릭터 */
    characters: Character[]
    /** 넥슨에서 이름으로 찾는다. 찾았으면 null(목록을 닫는다), 못 찾았으면 검색칸 아래에 보여 줄 문구 */
    onLookup: (name: string) => Promise<string | null>
    disabled?: boolean
  }
  size?: SelectSize
  /** 목록을 트리거의 어느 쪽 끝에 맞출지 (헤더 오른쪽에 둘 때는 right) */
  align?: 'left' | 'right'
  /** 트리거 폭을 직접 지정 (좁은 헤더에서 한 줄 유지용, 미지정 시 size 기본값) */
  widthClassName?: string
  /** 팝업 안에서 쓸 때: 목록을 화면에 고정해 띄워 팝업에 잘리지 않게 하고, 아래가 좁으면 위로 편다 (lookup과는 같이 쓰지 않는다) */
  floating?: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<FloatingPanelPlacement | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [query, setQuery] = useState('')
  const [lookingUp, setLookingUp] = useState(false)
  /** 검색 실패 문구 (오류 표시 규칙 ③ — 입력 문제는 입력란 근처에) */
  const [lookupError, setLookupError] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const sizing = SIZE[size]

  const trimmedQuery = lookup ? query.trim() : ''
  const normalizedQuery = trimmedQuery.toLowerCase()
  const matches = (character: Character): boolean =>
    !normalizedQuery || character.name.toLowerCase().includes(normalizedQuery)
  const lookupCharacters = lookup?.characters ?? []
  const hasExactMatch = [...characters, ...lookupCharacters].some(
    (character) => character.name.toLowerCase() === normalizedQuery
  )

  const allOptions: SelectOption[] = [
    ...(allOption
      ? [
          {
            id: ALL_CHARACTERS_ID,
            title: allOption.label,
            meta: allOption.description,
            avatarUrl: null,
            all: true
          }
        ]
      : []),
    ...characters.map((character) => toCharacterOption(character)),
    ...(extraOptions ?? []).map((option) => ({
      id: option.id,
      title: option.label,
      meta: option.description,
      avatarUrl: null
    })),
    ...lookupCharacters.map((character) => toCharacterOption(character, 'lookup'))
  ]
  const selected = allOptions.find((option) => option.id === selectedId) ?? null

  // 검색어가 있으면 이름이 맞는 캐릭터만, 등록 캐릭터에 없는 이름이면 맨 아래에 넥슨에서 찾기 항목
  const options: SelectOption[] = normalizedQuery
    ? [
        ...characters.filter(matches).map((character) => toCharacterOption(character)),
        ...lookupCharacters
          .filter(matches)
          .map((character) => toCharacterOption(character, 'lookup')),
        ...(!hasExactMatch
          ? [
              {
                id: LOOKUP_ACTION_ID,
                title: `'${trimmedQuery}' 검색`,
                avatarUrl: null,
                group: 'lookup' as const,
                action: true
              }
            ]
          : [])
      ]
    : allOptions

  function closeList(): void {
    setOpen(false)
    setQuery('')
    setLookupError(null)
  }

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent): void => {
      if (rootRef.current?.contains(event.target as Node)) return
      // 팝업 바깥을 눌러도 목록만 닫고, 입력하던 팝업은 그대로 둔다
      if (floating) event.stopPropagation()
      setOpen(false)
      setQuery('')
      setLookupError(null)
    }
    document.addEventListener('mousedown', handlePointerDown, floating)
    return () => document.removeEventListener('mousedown', handlePointerDown, floating)
  }, [open, floating])

  // 고른 항목이 목록 아래쪽에 있으면 열 때 보이는 자리까지 목록만 스크롤한다
  useEffect(() => {
    const list = listRef.current
    const item = open ? list?.querySelector<HTMLElement>('[aria-selected="true"]') : null
    if (!list || !item) return
    const overflow = item.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom
    if (overflow > 0) list.scrollTop += overflow
  }, [open])

  // 띄운 목록은 누르는 칸을 따라가지 않으므로, 바깥이 스크롤되거나 창 크기가 바뀌면 닫는다
  useEffect(() => {
    if (!open || !floating) return
    const handleScroll = (event: Event): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleResize = (): void => setOpen(false)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
    }
  }, [open, floating])

  // 검색칸이 있으면 목록을 열 때 바로 입력할 수 있게 한다
  useEffect(() => {
    if (open && lookup) searchRef.current?.focus()
  }, [open, lookup])

  function openList(): void {
    if (floating && rootRef.current) {
      setPlacement(
        placeFloatingPanel(
          rootRef.current.getBoundingClientRect(),
          { width: window.innerWidth, height: window.innerHeight },
          {
            width: PANEL_WIDTH,
            height:
              Math.min(LIST_MAX_HEIGHT, Math.max(1, options.length) * OPTION_HEIGHT) + PANEL_FRAME
          },
          align
        )
      )
    }
    setActiveIndex(
      Math.max(
        0,
        options.findIndex((option) => option.id === selectedId)
      )
    )
    setOpen(true)
  }

  function choose(id: string): void {
    onChange(id)
    closeList()
  }

  async function runLookup(): Promise<void> {
    if (!lookup || !trimmedQuery || lookingUp || lookup.disabled) return
    setLookingUp(true)
    setLookupError(null)
    try {
      const failure = await lookup.onLookup(trimmedQuery)
      if (failure === null) closeList()
      else setLookupError(failure)
    } finally {
      setLookingUp(false)
    }
  }

  function chooseOption(option: SelectOption): void {
    if (option.action) void runLookup()
    else choose(option.id)
  }

  function handleQueryChange(value: string): void {
    setQuery(value)
    setActiveIndex(0)
    setLookupError(null)
  }

  function handleKeyDown(event: React.KeyboardEvent): void {
    if (event.key === 'Escape') {
      // 팝업 안에서 목록만 닫고 팝업은 그대로 둔다
      if (open && floating) event.stopPropagation()
      closeList()
      return
    }
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault()
        openList()
      }
      return
    }
    if (options.length === 0) return
    // 검색칸에서 띄어쓰기는 글자로 둔다
    const typing = event.target === searchRef.current
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActiveIndex((index) => (index + step + options.length) % options.length)
    } else if (event.key === 'Enter' || (event.key === ' ' && !typing)) {
      event.preventDefault()
      const option = options[activeIndex]
      if (option) chooseOption(option)
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={handleKeyDown}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? closeList() : openList())}
        className={cx(
          'flex items-center gap-2.5',
          selectTriggerClassName(open),
          sizing.trigger,
          widthClassName ?? sizing.width
        )}
      >
        <Avatar
          avatarUrl={selected?.avatarUrl ?? null}
          look={selected?.look}
          all={selected?.all}
          className={sizing.avatar}
          iconSize={sizing.icon}
        />
        {selected ? (
          <OptionText
            title={selected.title}
            meta={size === 'md' ? selected.meta : undefined}
            worldName={selected.worldName}
          />
        ) : (
          <span className="flex-1 text-left text-sm text-gray-400">캐릭터 선택</span>
        )}
        <ChevronDown
          size={16}
          className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className={cx(
            'z-30 w-64',
            floating ? 'fixed' : 'absolute top-full mt-1.5',
            SELECT_PANEL_CLASS,
            !floating && (align === 'right' ? 'right-0' : 'left-0')
          )}
          // 목록을 눌러도 포커스는 누르는 칸에 남겨 Esc·Enter가 팝업으로 가지 않게 한다
          onMouseDown={floating ? (event) => event.preventDefault() : undefined}
          style={
            floating && placement
              ? { left: placement.left, top: placement.top, bottom: placement.bottom }
              : undefined
          }
        >
          {lookup && (
            <div className="group mb-1 flex items-center gap-1.5 border-b-2 border-gray-100 px-2 pb-1.5 pt-0.5 transition-colors focus-within:border-blue-400 dark:border-gray-700 dark:focus-within:border-blue-500">
              {/* 포커스는 파란 직사각형(전역 :focus-visible) 대신 밑줄과 돋보기 색으로 보인다 */}
              <Search
                size={14}
                className="shrink-0 text-gray-400 transition-colors group-focus-within:text-blue-500 dark:group-focus-within:text-blue-400"
              />
              <input
                ref={searchRef}
                data-character-select-search
                type="text"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                placeholder="캐릭터 이름"
                aria-label="캐릭터 이름"
                className="min-w-0 flex-1 bg-transparent py-1 text-sm text-gray-900 placeholder-gray-400 outline-none! dark:text-gray-100 dark:placeholder-gray-500"
              />
            </div>
          )}
          {lookup && lookupError && (
            <p
              data-lookup-error
              className="px-2 pb-1 text-xs font-medium text-amber-600 dark:text-amber-400"
            >
              {lookupError}
            </p>
          )}
          <ul
            ref={listRef}
            role="listbox"
            className="max-h-80 overflow-y-auto"
            style={
              floating && placement ? { maxHeight: placement.maxHeight - PANEL_FRAME } : undefined
            }
          >
            {options.length === 0 && (
              <li className="px-3 py-2 text-xs text-gray-400">등록된 캐릭터가 없습니다.</li>
            )}
            {options.map((option, index) => {
              const isSelected = !option.action && option.id === selectedId
              const startsLookupGroup =
                option.group === 'lookup' && options[index - 1]?.group !== 'lookup'
              return (
                <li
                  key={option.id}
                  role="option"
                  aria-selected={isSelected}
                  className={
                    option.all ? 'mb-1 border-b border-gray-100 pb-1 dark:border-gray-700' : ''
                  }
                >
                  {startsLookupGroup && (
                    <p className="mt-1 border-t border-gray-100 px-2 pb-0.5 pt-1.5 text-[11px] font-semibold text-gray-400 dark:border-gray-700 dark:text-gray-500">
                      검색
                    </p>
                  )}
                  <button
                    type="button"
                    data-character-option={option.id}
                    onClick={() => chooseOption(option)}
                    onMouseEnter={() => setActiveIndex(index)}
                    disabled={option.action && (lookingUp || lookup?.disabled)}
                    className={cx(
                      'flex w-full items-center gap-2.5 disabled:opacity-50',
                      selectOptionClassName(index === activeIndex, isSelected)
                    )}
                  >
                    {option.action ? (
                      <span
                        className={cx(
                          sizing.optionAvatar,
                          'flex shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-500 dark:bg-blue-950/50 dark:text-blue-400'
                        )}
                      >
                        {lookingUp ? (
                          <Loader2 size={sizing.icon} className="animate-spin" />
                        ) : (
                          <Search size={sizing.icon} />
                        )}
                      </span>
                    ) : (
                      <Avatar
                        avatarUrl={option.avatarUrl}
                        look={option.look}
                        all={option.all}
                        className={sizing.optionAvatar}
                        iconSize={sizing.icon}
                      />
                    )}
                    <OptionText
                      title={option.title}
                      meta={option.meta}
                      worldName={option.worldName}
                    />
                    {isSelected && <Check size={15} className="shrink-0" />}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
