import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { cx } from '../../design-system'
import { searchCommands, type CommandEntry } from '../../utils/commandSearch'

/** 창 전체를 덮는 모달 배경 (시작 화면·이 검색창 배경 제외) — 떠 있으면 버튼·Ctrl+K로 열지 않는다 */
const MODAL_BACKDROP =
  "[class~='fixed'][class~='inset-0']:not([data-covers-title-bar]):not([data-command-backdrop])"

/** Ctrl+K (한글 입력 상태에서도 같은 자판 위치) */
function isToggleShortcut(event: KeyboardEvent): boolean {
  return (
    (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === 'KeyK'
  )
}

export interface CommandItem extends CommandEntry {
  icon: React.ComponentType<{ size?: number; className?: string }>
  run: () => void
}

/**
 * 제목 표시줄 가운데 통합 검색 (Ctrl+K). 화면·캐릭터·설정·동작을 찾아 바로 연다.
 * 제목 표시줄은 창 끌기 영역이라 이 부분만 app-no-drag로 클릭을 받는다. 제목 표시줄 높이가 0이면(사냥 위젯·캡처) 보이지 않는다
 */
export default function CommandBar({
  commands,
  enabled
}: {
  commands: readonly CommandItem[]
  /** 앱을 다 불러오기 전(시작 화면)에는 Ctrl+K로도 열지 않는다 */
  enabled: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  /** 열기 전에 포커스가 있던 요소 — 닫으면 돌려준다 (다른 입력란에서 Ctrl+K로 열었다 닫을 때) */
  const returnFocusRef = useRef<HTMLElement | null>(null)
  /** 키보드로 옮겼을 때만 활성 항목이 보이게 스크롤한다 (마우스를 올릴 때는 그대로) */
  const scrollToActiveRef = useRef(false)
  const results = useMemo(
    () => (open ? searchCommands(commands, query) : []),
    [open, commands, query]
  )
  const active = results[Math.min(activeIndex, results.length - 1)] ?? null
  const activeId = active?.id ?? null

  const close = (restoreFocus = true): void => {
    setOpen(false)
    setQuery('')
    setActiveIndex(0)
    const target = returnFocusRef.current
    returnFocusRef.current = null
    if (restoreFocus && target?.isConnected) target.focus()
  }

  const openPalette = (): void => {
    // 다른 모달이 떠 있으면 열지 않는다 (모달 뒤에 가려지거나 모달 뒤에서 화면이 바뀌지 않게)
    if (document.querySelector(MODAL_BACKDROP)) return
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    setQuery('')
    setActiveIndex(0)
    setOpen(true)
  }

  // 닫혀 있을 때만 전역 Ctrl+K로 연다 (열려 있을 때는 대화상자가 받아 닫는다)
  useEffect(() => {
    if (!enabled || open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!isToggleShortcut(event) || event.defaultPrevented || event.repeat) return
      // 다른 모달이 떠 있으면 열지 않는다 — 모달 뒤에서 화면이 바뀌지 않게
      if (document.querySelector(MODAL_BACKDROP)) return
      event.preventDefault()
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      setQuery('')
      setActiveIndex(0)
      setOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled, open])

  // 다른 창으로 옮겨 가면 닫는다
  useEffect(() => {
    if (!open) return
    const onBlur = (): void => {
      returnFocusRef.current = null
      setOpen(false)
      setQuery('')
      setActiveIndex(0)
    }
    window.addEventListener('blur', onBlur)
    return () => window.removeEventListener('blur', onBlur)
  }, [open])

  useEffect(() => {
    if (!scrollToActiveRef.current || !activeId) return
    scrollToActiveRef.current = false
    listRef.current
      ?.querySelector(`[data-command-id="${CSS.escape(activeId)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  const runCommand = (command: CommandItem): void => {
    close(false)
    command.run()
  }

  // 대화상자 안의 키는 여기서 끝낸다 — Esc·Enter가 아래에 깔린 모달의 단축키까지 가지 않게
  const onDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    event.stopPropagation()
    // 한글 조합 중 키(Enter 확정·Esc 취소·화살표)는 입력기에 맡긴다
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' || isToggleShortcut(event.nativeEvent)) {
      event.preventDefault()
      close()
    } else if (event.key === 'Tab') {
      // 입력란 밖(뒤 화면)으로 포커스가 나가지 않게 한다
      event.preventDefault()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (results.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      const current = Math.min(activeIndex, results.length - 1)
      scrollToActiveRef.current = true
      setActiveIndex((current + step + results.length) % results.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (active) runCommand(active)
    }
  }

  return (
    <>
      <div className="app-no-drag fixed left-1/2 top-0 z-40 flex h-[var(--title-bar-height)] -translate-x-1/2 items-center overflow-hidden">
        <button
          type="button"
          onClick={openPalette}
          aria-label="통합 검색"
          aria-keyshortcuts="Control+K"
          // 바탕은 제목 표시줄·사이드바(L자 틀)와 같은 색에 옅은 테두리만 — 평소엔 녹아 있다가 마우스를 올리면 살짝 드러난다
          className="flex h-7 w-[22rem] items-center gap-2 rounded-md border border-gray-100 bg-white px-2.5 text-xs text-gray-400 transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-500 dark:border-gray-700/50 dark:bg-gray-800 dark:text-gray-500 dark:hover:border-gray-600 dark:hover:bg-gray-700/40 dark:hover:text-gray-400"
        >
          <Search size={13} aria-hidden />
          <span className="flex-1 text-left">검색</span>
          <kbd className="rounded border border-gray-100 px-1 font-sans text-[10px] dark:border-gray-700/50">
            Ctrl K
          </kbd>
        </button>
      </div>
      {open && (
        <>
          <div
            aria-hidden
            data-command-backdrop
            className="fixed inset-0 z-[60]"
            onMouseDown={() => close()}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="통합 검색"
            onKeyDown={onDialogKeyDown}
            // 입력란 밖(묶음 이름·여백·항목)을 눌러도 입력란 포커스를 유지한다 (항목 클릭은 그대로 실행)
            onMouseDown={(event) => {
              if (event.target !== inputRef.current) event.preventDefault()
            }}
            className="app-no-drag fixed left-1/2 top-1 z-[61] w-[32rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
          >
            <div className="flex items-center gap-2 border-b border-gray-100 px-3 dark:border-gray-700">
              <Search size={15} aria-hidden className="shrink-0 text-gray-400" />
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value)
                  setActiveIndex(0)
                  scrollToActiveRef.current = true
                }}
                placeholder="화면·캐릭터·설정 검색"
                role="combobox"
                aria-expanded={results.length > 0}
                aria-autocomplete="list"
                aria-controls={results.length > 0 ? 'command-bar-results' : undefined}
                aria-activedescendant={active ? `command-${active.id}` : undefined}
                className="h-10 flex-1 bg-transparent text-sm text-gray-900 outline-none! placeholder:text-gray-400 dark:text-gray-100"
              />
              <kbd className="rounded border border-gray-200 px-1 font-sans text-[10px] text-gray-400 dark:border-gray-700">
                Esc
              </kbd>
            </div>
            {results.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-gray-500 dark:text-gray-400">
                검색 결과가 없습니다
              </p>
            ) : (
              <ul
                ref={listRef}
                id="command-bar-results"
                role="listbox"
                aria-label="검색 결과"
                className="max-h-[min(24rem,60vh)] overflow-y-auto py-1"
              >
                {results.map((command, index) => {
                  const Icon = command.icon
                  const isActive = command.id === active?.id
                  const groupStart = index === 0 || results[index - 1].group !== command.group
                  return (
                    <li key={command.id} role="presentation">
                      {groupStart && (
                        <p
                          aria-hidden
                          className="px-3 pt-2 pb-1 text-[11px] font-semibold text-gray-400 dark:text-gray-500"
                        >
                          {command.group}
                        </p>
                      )}
                      <div
                        id={`command-${command.id}`}
                        data-command-id={command.id}
                        role="option"
                        aria-selected={isActive}
                        onMouseMove={() => {
                          if (!isActive) setActiveIndex(index)
                        }}
                        onClick={() => runCommand(command)}
                        className={cx(
                          'mx-1 flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm',
                          isActive
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                            : 'text-gray-700 dark:text-gray-200'
                        )}
                      >
                        <Icon size={15} className="shrink-0 opacity-70" />
                        <span className="truncate">{command.label}</span>
                        {command.hint && (
                          <span className="ml-auto shrink-0 text-xs text-gray-400 dark:text-gray-500">
                            {command.hint}
                          </span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </>
  )
}
