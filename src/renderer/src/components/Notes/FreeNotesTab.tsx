import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, NotebookPen, Pin, Plus, Search, X } from 'lucide-react'
import { Button, FilterTabs, cx } from '../../design-system'
import { notifyUndoable } from '../../stores/noticeStore'
import { useNotesStore } from '../../stores/notesStore'
import { reportPersistError } from '../../utils/errorReporting'
import { findItemPage, paginateItems } from '../../utils/pagination'
import { formatSavedAt } from '../../utils/savedAtText'
import { toggleMarkdownCheckbox } from '../../utils/simpleMarkdown'
import InlineDeleteConfirm from '../Common/InlineDeleteConfirm'
import MarkdownView from './MarkdownView'
import PaginationBar from './PaginationBar'
import { NOTE_INPUT_CLASS } from './noteStyles'

type EditorMode = 'edit' | 'split' | 'preview'

const NOTES_PER_PAGE = 10

const MODE_OPTIONS: Array<{ value: EditorMode; label: string }> = [
  { value: 'edit', label: '작성' },
  { value: 'split', label: '분할' },
  { value: 'preview', label: '미리보기' }
]

const TOOLBAR_SNIPPETS: Array<{
  label: string
  before: string
  after: string
  placeholder: string
}> = [
  { label: 'H1', before: '# ', after: '', placeholder: '제목' },
  { label: 'H2', before: '## ', after: '', placeholder: '소제목' },
  { label: '굵게', before: '**', after: '**', placeholder: '강조' },
  { label: '기울임', before: '*', after: '*', placeholder: '기울임' },
  { label: '취소선', before: '~~', after: '~~', placeholder: '취소선' },
  { label: '목록', before: '- ', after: '', placeholder: '항목' },
  { label: '체크', before: '- [ ] ', after: '', placeholder: '할 일' },
  { label: '코드', before: '`', after: '`', placeholder: '코드' }
]

function sortNotesForDisplay<T extends { pinned: boolean; updatedAt: string }>(
  list: readonly T[]
): T[] {
  return [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.updatedAt.localeCompare(a.updatedAt)
  })
}

export default function FreeNotesTab(): React.JSX.Element {
  const notes = useNotesStore((state) => state.data.notes)
  const addNote = useNotesStore((state) => state.addNote)
  const updateNote = useNotesStore((state) => state.updateNote)
  const togglePinNote = useNotesStore((state) => state.togglePinNote)
  const removeNote = useNotesStore((state) => state.removeNote)
  const restoreNotesData = useNotesStore((state) => state.restoreNotesData)

  const sortedNotes = useMemo(() => sortNotesForDisplay(notes), [notes])

  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return sortedNotes
    return sortedNotes.filter(
      (note) => note.title.toLowerCase().includes(q) || note.content.toLowerCase().includes(q)
    )
  }, [sortedNotes, search])

  const pagination = useMemo(
    () => paginateItems(filteredNotes, page, NOTES_PER_PAGE),
    [filteredNotes, page]
  )

  // 탭 진입 시 기본값은 노트를 펼치지 않은 목록 상태다
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selectedNote = useMemo(
    () => notes.find((note) => note.id === selectedId) ?? null,
    [notes, selectedId]
  )

  useEffect(() => {
    if (selectedId && !notes.some((note) => note.id === selectedId)) {
      setSelectedId(null)
    }
  }, [notes, selectedId])

  const [mode, setMode] = useState<EditorMode>('preview')
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState(selectedNote?.title ?? '')
  const [draftContent, setDraftContent] = useState(selectedNote?.content ?? '')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  const editorSectionRef = useRef<HTMLElement>(null)
  const editAreaRef = useRef<HTMLDivElement>(null)
  const pointerDownInPreviewRef = useRef(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const draftRef = useRef<{ id: string | null; title: string; content: string; dirty: boolean }>({
    id: selectedId,
    title: draftTitle,
    content: draftContent,
    dirty: false
  })

  const clearPendingSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
  }, [])

  const flushPendingSave = useCallback(async (): Promise<void> => {
    clearPendingSave()
    const snapshot = draftRef.current
    if (!snapshot.id || !snapshot.dirty) return
    draftRef.current = { ...snapshot, dirty: false }
    setDirty(false)
    setSaving(true)
    try {
      await updateNote(snapshot.id, {
        title: snapshot.title.trim() || '제목 없음',
        content: snapshot.content
      })
    } catch (err) {
      if (draftRef.current.id === snapshot.id && !draftRef.current.dirty) {
        draftRef.current = { ...draftRef.current, dirty: true }
        setDirty(true)
      }
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }, [clearPendingSave, updateNote])

  // 선택된 노트가 바뀌거나 외부(다른 창/복원)에서 값이 바뀌면 편집 중이 아닐 때 초안을 동기화한다
  useEffect(() => {
    if (draftRef.current.id !== (selectedNote?.id ?? null) || !draftRef.current.dirty) {
      const nextTitle = selectedNote?.title ?? ''
      const nextContent = selectedNote?.content ?? ''
      setDraftTitle(nextTitle)
      setDraftContent(nextContent)
      setDirty(false)
      setConfirmingDeleteId(null)
      draftRef.current = {
        id: selectedNote?.id ?? null,
        title: nextTitle,
        content: nextContent,
        dirty: false
      }
    }
  }, [selectedNote])

  // 언마운트 시 작성 중이던 내용을 놓치지 않고 즉시 저장한다
  useEffect(() => {
    return () => {
      void flushPendingSave()
    }
  }, [flushPendingSave])

  // 노트를 열거나 목록에서 다른 노트를 누르면 위쪽 본문이 바로 보이도록 맞춘다
  useEffect(() => {
    if (!selectedId) return
    const frameId = requestAnimationFrame(() => {
      editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(frameId)
  }, [selectedId])

  const scheduleAutoSave = useCallback(
    (id: string, title: string, content: string) => {
      draftRef.current = { id, title, content, dirty: true }
      setDirty(true)
      clearPendingSave()
      saveTimerRef.current = setTimeout(() => {
        void flushPendingSave()
      }, 400)
    },
    [clearPendingSave, flushPendingSave]
  )

  const enterEditMode = useCallback(() => {
    setMode('edit')
    requestAnimationFrame(() => textareaRef.current?.focus())
  }, [])

  const finishEditMode = useCallback(async () => {
    await flushPendingSave()
    setMode((prev) => (prev === 'edit' ? 'preview' : prev))
  }, [flushPendingSave])

  const handleModeChange = (nextMode: EditorMode): void => {
    if (nextMode === 'edit') {
      enterEditMode()
      return
    }
    if (nextMode === 'preview') {
      void flushPendingSave()
    }
    setMode(nextMode)
  }

  const handleSelectNote = async (nextId: string): Promise<void> => {
    await flushPendingSave()
    if (nextId === selectedId) {
      setSelectedId(null)
      setMode('preview')
      return
    }
    setMode('preview')
    setSelectedId(nextId)
  }

  const handleCloseNote = async (): Promise<void> => {
    await flushPendingSave()
    setSelectedId(null)
    setMode('preview')
  }

  const handleCreateNote = async (): Promise<void> => {
    await flushPendingSave()
    try {
      const created = await addNote({ title: '새 노트', content: '' })
      setSearch('')
      const nextSorted = sortNotesForDisplay([created, ...notes])
      const targetPage = findItemPage(nextSorted, (item) => item.id === created.id, NOTES_PER_PAGE)
      setPage(targetPage ?? 1)
      setSelectedId(created.id)
      enterEditMode()
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleDeleteNote = async (id: string): Promise<void> => {
    const target = notes.find((note) => note.id === id)
    clearPendingSave()
    draftRef.current = { ...draftRef.current, dirty: false }
    setDirty(false)
    setConfirmingDeleteId(null)
    try {
      const before = useNotesStore.getState().data
      const removing = removeNote(id)
      const after = useNotesStore.getState().data
      await removing
      if (target && after !== before) {
        notifyUndoable(`${target.title} 삭제`, () => restoreNotesData(before, after))
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleToggleCheckbox = async (lineIndex: number): Promise<void> => {
    if (!selectedNote) return
    clearPendingSave()
    const nextContent = toggleMarkdownCheckbox(draftContent, lineIndex)
    setDraftContent(nextContent)
    draftRef.current = {
      id: selectedNote.id,
      title: draftTitle,
      content: nextContent,
      dirty: false
    }
    setDirty(false)
    setSaving(true)
    try {
      await updateNote(selectedNote.id, {
        title: draftTitle.trim() || '제목 없음',
        content: nextContent
      })
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  const insertSnippet = (before: string, after: string, placeholder: string): void => {
    if (!selectedNote) return
    const el = textareaRef.current
    const start = el?.selectionStart ?? draftContent.length
    const end = el?.selectionEnd ?? draftContent.length
    const selectedText = draftContent.slice(start, end) || placeholder
    const nextContent = `${draftContent.slice(0, start)}${before}${selectedText}${after}${draftContent.slice(end)}`
    setDraftContent(nextContent)
    scheduleAutoSave(selectedNote.id, draftTitle, nextContent)
    requestAnimationFrame(() => {
      if (!textareaRef.current) return
      textareaRef.current.focus()
      const cursorStart = start + before.length
      textareaRef.current.setSelectionRange(cursorStart, cursorStart + selectedText.length)
    })
  }

  const searchAndCreateBar = (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[160px] flex-1">
        <Search
          size={14}
          className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-gray-400"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          placeholder="노트 검색"
          aria-label="노트 검색"
          className={cx(NOTE_INPUT_CLASS, 'py-1.5 pl-8 text-xs')}
        />
      </div>
      <Button
        size="sm"
        tone="blue"
        weight="bold"
        onClick={() => void handleCreateNote()}
        className="shrink-0 whitespace-nowrap"
      >
        <Plus size={14} />새 노트
      </Button>
    </div>
  )

  const paginationBar = (
    <PaginationBar
      page={pagination.page}
      totalPages={pagination.totalPages}
      onPageChange={setPage}
      ariaLabel="노트 페이지 이동"
    />
  )

  const renderNoteListCard = (fillViewport: boolean): React.JSX.Element => (
    <div
      className={cx(
        'rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800',
        fillViewport &&
          'flex min-h-[260px] flex-1 flex-col sm:h-[calc(100vh_-_217px_-_var(--title-bar-height))] sm:min-h-[440px]'
      )}
    >
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">{searchAndCreateBar}</div>
        <span className="text-xs text-gray-400 tabular-nums dark:text-gray-500">
          총 {filteredNotes.length}개
        </span>
      </div>

      {pagination.items.length === 0 ? (
        <div
          className={cx(
            'flex min-h-[200px] flex-col items-center justify-center gap-3 text-gray-400 dark:text-gray-500',
            fillViewport && 'flex-1'
          )}
        >
          <NotebookPen size={34} className="opacity-30" />
          <p className="text-sm">
            {notes.length === 0 ? '작성한 노트가 없습니다.' : '검색 결과가 없습니다.'}
          </p>
          {notes.length === 0 && (
            <Button size="sm" tone="blue" weight="bold" onClick={() => void handleCreateNote()}>
              <Plus size={14} />새 노트 작성
            </Button>
          )}
        </div>
      ) : (
        <div
          className={cx(
            'grid gap-2.5 sm:grid-cols-2',
            fillViewport && 'min-h-0 flex-1 auto-rows-[minmax(76px,1fr)] overflow-y-auto'
          )}
        >
          {pagination.items.map((note) => {
            const active = note.id === selectedId
            const preview = fillViewport
              ? note.content.trim()
              : note.content.replace(/\s+/g, ' ').trim()
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => void handleSelectNote(note.id)}
                className={cx(
                  'flex min-w-0 flex-col overflow-hidden rounded-xl border p-3 text-left transition',
                  fillViewport && 'h-full min-h-[76px]',
                  active
                    ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400/70 dark:bg-blue-950/30'
                    : 'border-gray-200 bg-gray-50/70 hover:border-blue-300 hover:bg-blue-50/40 dark:border-gray-700 dark:bg-gray-900/40 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/20'
                )}
              >
                <div className="flex w-full shrink-0 items-center gap-1.5">
                  {note.pinned && (
                    <Pin size={12} className="shrink-0 text-amber-500" fill="currentColor" />
                  )}
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-900 dark:text-white">
                    {note.title || '제목 없음'}
                  </p>
                  <span className="shrink-0 text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                    {formatSavedAt(note.updatedAt)}
                  </span>
                </div>
                <p
                  className={cx(
                    'mt-1.5 w-full break-words text-xs text-gray-500 dark:text-gray-400',
                    fillViewport
                      ? 'min-h-0 flex-1 overflow-hidden leading-relaxed whitespace-pre-wrap'
                      : 'line-clamp-2'
                  )}
                >
                  {preview || '내용 없음'}
                </p>
              </button>
            )
          })}
        </div>
      )}

      {paginationBar}
    </div>
  )

  // 기본 접힌 상태: 노트를 펼치지 않고 목록 카드만 보여 준다
  if (!selectedNote) {
    return renderNoteListCard(true)
  }

  return (
    <div className="space-y-4">
      {/* 위쪽: 선택한 노트 내용·편집기 (창 높이에 맞춰 함께 늘고 줄어든다) */}
      <section
        ref={editorSectionRef}
        className="flex h-[calc(100vh_-_217px_-_var(--title-bar-height))] min-h-[260px] min-w-0 scroll-mt-4 flex-col rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 pb-3 dark:border-gray-700">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => {
              const nextTitle = e.target.value
              setDraftTitle(nextTitle)
              scheduleAutoSave(selectedNote.id, nextTitle, draftContent)
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault()
                void flushPendingSave()
              }
            }}
            placeholder="제목"
            aria-label="노트 제목"
            className="min-w-[160px] flex-1 bg-transparent text-base font-bold text-gray-900 placeholder-gray-400 outline-none dark:text-white dark:placeholder-gray-500"
          />

          <FilterTabs
            size="sm"
            options={MODE_OPTIONS}
            value={mode}
            onChange={handleModeChange}
            aria-label="노트 보기 모드"
          />

          <button
            type="button"
            onClick={() => void togglePinNote(selectedNote.id).catch(reportPersistError)}
            title={selectedNote.pinned ? '고정 해제' : '상단 고정'}
            aria-label={selectedNote.pinned ? '고정 해제' : '상단 고정'}
            className={`rounded-lg border p-1.5 transition ${
              selectedNote.pinned
                ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-400'
                : 'border-gray-200 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:border-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200'
            }`}
          >
            <Pin size={14} fill={selectedNote.pinned ? 'currentColor' : 'none'} />
          </button>

          <InlineDeleteConfirm
            confirming={confirmingDeleteId === selectedNote.id}
            onRequestConfirm={() => setConfirmingDeleteId(selectedNote.id)}
            onConfirm={() => void handleDeleteNote(selectedNote.id)}
            onCancel={() => setConfirmingDeleteId(null)}
          />

          <Button
            size="sm"
            variant="solid"
            tone="slate"
            weight="bold"
            onClick={() => void handleCloseNote()}
            aria-label="노트 닫기"
            className="shrink-0 whitespace-nowrap ring-1 ring-slate-400/40 dark:ring-slate-400/50"
          >
            <X size={14} />
            닫기
          </Button>
        </div>

        <div ref={editAreaRef} className="flex min-h-0 flex-1 flex-col">
          <div className="mb-3 flex min-h-[26px] shrink-0 flex-wrap items-center justify-between gap-2">
            {mode !== 'preview' ? (
              <div className="flex flex-wrap items-center gap-1">
                {TOOLBAR_SNIPPETS.map((snippet) => (
                  <button
                    key={snippet.label}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      insertSnippet(snippet.before, snippet.after, snippet.placeholder)
                    }
                    className="rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    {snippet.label}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500">
              <span className="inline-flex items-center gap-1">
                {!dirty && !saving && <Check size={12} className="text-emerald-500" />}
                {saving ? '저장 중...' : dirty ? '수정됨' : '저장됨'}
              </span>
              <Button
                size="xs"
                variant="outline"
                tone="neutral"
                disabled={!dirty || saving}
                onClick={() => void finishEditMode()}
              >
                저장
              </Button>
            </div>
          </div>

          {mode === 'preview' ? (
            <div
              role="region"
              aria-label="노트 내용"
              tabIndex={0}
              onMouseDown={() => {
                pointerDownInPreviewRef.current = true
              }}
              onMouseUp={() => {
                pointerDownInPreviewRef.current = false
              }}
              onMouseLeave={() => {
                pointerDownInPreviewRef.current = false
              }}
              onFocus={(e) => {
                if (e.target === e.currentTarget && !pointerDownInPreviewRef.current) {
                  enterEditMode()
                }
              }}
              onClick={(e) => {
                pointerDownInPreviewRef.current = false
                const target = e.target as HTMLElement | null
                if (target?.closest('button, a')) return
                if (window.getSelection()?.toString()) return
                enterEditMode()
              }}
              className="min-h-0 flex-1 cursor-text overflow-y-auto rounded-xl border border-gray-200 bg-gray-50/50 p-4 outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50 dark:border-gray-700 dark:bg-gray-900/40"
            >
              <MarkdownView
                content={draftContent}
                onToggleCheckbox={(lineIdx) => void handleToggleCheckbox(lineIdx)}
              />
            </div>
          ) : (
            <div
              className={
                mode === 'split'
                  ? 'grid min-h-0 flex-1 grid-cols-1 grid-rows-2 gap-3 md:grid-cols-2 md:grid-rows-1'
                  : 'flex min-h-0 flex-1 flex-col'
              }
            >
              <textarea
                ref={textareaRef}
                value={draftContent}
                onChange={(e) => {
                  const nextContent = e.target.value
                  setDraftContent(nextContent)
                  scheduleAutoSave(selectedNote.id, draftTitle, nextContent)
                }}
                onBlur={(e) => {
                  if (mode !== 'edit') return
                  if (document.activeElement === textareaRef.current) return
                  if (
                    e.relatedTarget instanceof Node &&
                    editAreaRef.current?.contains(e.relatedTarget)
                  ) {
                    return
                  }
                  void finishEditMode()
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault()
                    void flushPendingSave()
                    return
                  }
                  if (e.key === 'Escape' && mode === 'edit') {
                    e.preventDefault()
                    void finishEditMode()
                  }
                }}
                placeholder="내용 입력 (마크다운 지원)"
                aria-label="노트 본문"
                className={cx(
                  NOTE_INPUT_CLASS,
                  'h-full min-h-0 w-full min-w-0 flex-1 resize-none overflow-y-auto font-mono text-sm leading-relaxed'
                )}
              />

              {mode === 'split' && (
                <div className="h-full min-h-0 min-w-0 overflow-y-auto rounded-xl border border-gray-200 bg-gray-50/50 p-4 dark:border-gray-700 dark:bg-gray-900/40">
                  <MarkdownView
                    content={draftContent}
                    onToggleCheckbox={(lineIdx) => void handleToggleCheckbox(lineIdx)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 아래쪽: 노트 목록 + 페이지 이동 */}
      {renderNoteListCard(false)}
    </div>
  )
}
