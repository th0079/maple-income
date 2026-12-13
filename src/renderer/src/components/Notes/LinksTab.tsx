import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Plus, Search } from 'lucide-react'
import ResetInputsButton from '../Common/ResetInputsButton'
import type { NoteLink } from '@shared/types'
import { Button, cx } from '../../design-system'
import { useNotesStore } from '../../stores/notesStore'
import { appApi } from '../../services/bridge'
import { notifySuccess, notifyUndoable } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import {
  MAX_LINK_CATEGORY_LENGTH,
  MAX_LINK_MEMO_LENGTH,
  MAX_LINK_TITLE_LENGTH,
  displayLinkUrl,
  groupNoteLinks,
  noteLinkCategories,
  normalizeLinkUrl
} from '../../utils/noteLinks'
import RowActions from '../Common/RowActions'
import { NOTE_INPUT_CLASS } from './noteStyles'

/** 링크 첫 글자 칸 색 (주소마다 같은 색) */
const TILE_COLORS = [
  'bg-sky-500/15 text-sky-600 dark:text-sky-300',
  'bg-violet-500/15 text-violet-600 dark:text-violet-300',
  'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
  'bg-amber-500/15 text-amber-600 dark:text-amber-300',
  'bg-rose-500/15 text-rose-600 dark:text-rose-300',
  'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
]

function tileColor(url: string): string {
  let hash = 0
  for (const char of displayLinkUrl(url)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return TILE_COLORS[hash % TILE_COLORS.length]
}

/** 사이트 아이콘 — 받기 전·못 받으면 첫 글자 칸 */
function LinkIcon({ link }: { link: NoteLink }): React.JSX.Element {
  const [icon, setIcon] = useState<string | null>(null)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    let alive = true
    setIcon(null)
    setBroken(false)
    appApi
      .getLinkFavicon(link.url)
      .then((dataUrl) => {
        if (alive) setIcon(dataUrl)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [link.url])

  if (icon && !broken) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-700/60">
        <img
          src={icon}
          alt=""
          draggable={false}
          onError={() => setBroken(true)}
          className="h-5 w-5 object-contain"
        />
      </span>
    )
  }
  return (
    <span
      className={cx(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-extrabold',
        tileColor(link.url)
      )}
    >
      {link.title.slice(0, 1).toUpperCase()}
    </span>
  )
}

const LABEL_CLASS = 'text-[11px] font-semibold text-gray-500 dark:text-gray-400'

/** 노트 > 링크 모음 — 자주 여는 사이트를 묶음별로 저장하고 누르면 기본 브라우저로 연다 */
export default function LinksTab(): React.JSX.Element {
  const links = useNotesStore((state) => state.data.links)
  const addLink = useNotesStore((state) => state.addLink)
  const updateLink = useNotesStore((state) => state.updateLink)
  const removeLink = useNotesStore((state) => state.removeLink)
  const restoreNotesData = useNotesStore((state) => state.restoreNotesData)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [category, setCategory] = useState('')
  const [memo, setMemo] = useState('')
  const [urlError, setUrlError] = useState(false)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  const groups = useMemo(() => groupNoteLinks(links, query), [links, query])
  const categories = useMemo(() => noteLinkCategories(links), [links])

  const resetForm = (): void => {
    setEditingId(null)
    setTitle('')
    setUrl('')
    setCategory('')
    setMemo('')
    setUrlError(false)
  }

  const startEdit = (link: NoteLink): void => {
    setEditingId(link.id)
    setTitle(link.title)
    setUrl(link.url)
    setCategory(link.category ?? '')
    setMemo(link.memo ?? '')
    setUrlError(false)
    // 고칠 내용이 위쪽 입력 폼에 들어가므로 페이지 맨 위로 올린다
    formRef.current?.closest('main')?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!normalizeLinkUrl(url)) {
      setUrlError(true)
      return
    }
    setSaving(true)
    try {
      const input = { title, url, category, memo }
      if (editingId) {
        if (await updateLink(editingId, input)) notifySuccess('링크 수정')
      } else if (await addLink(input)) {
        notifySuccess('링크 추가')
      }
      resetForm()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (link: NoteLink): Promise<void> => {
    setDeletingId(null)
    if (editingId === link.id) resetForm()
    try {
      const before = useNotesStore.getState().data
      const removing = removeLink(link.id)
      const after = useNotesStore.getState().data
      await removing
      if (after !== before) {
        notifyUndoable(`${link.title} 삭제`, () => restoreNotesData(before, after))
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  return (
    <div className="space-y-4">
      <form
        ref={formRef}
        onSubmit={(event) => void handleSubmit(event)}
        className="relative rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        {/* 저장 버튼과 떨어진 오른쪽 위 모서리에 띄운다 (줄을 따로 만들지 않아 폼 높이는 그대로) */}
        {!editingId && (
          <div className="absolute top-2.5 right-3">
            <ResetInputsButton size="xs" onClick={resetForm} />
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-12">
          <label className="flex flex-col gap-1.5 md:col-span-3">
            <span className={LABEL_CLASS}>
              이름 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              value={title}
              maxLength={MAX_LINK_TITLE_LENGTH}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="공식 홈페이지"
              className={NOTE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-5">
            <span className={LABEL_CLASS}>주소</span>
            <input
              value={url}
              onChange={(event) => {
                setUrl(event.target.value)
                setUrlError(false)
              }}
              placeholder="maplestory.nexon.com"
              aria-invalid={urlError}
              className={cx(
                NOTE_INPUT_CLASS,
                urlError && 'border-rose-400 focus:ring-rose-400 dark:border-rose-500'
              )}
            />
            {urlError && (
              <span className="text-[11px] font-medium text-rose-500">주소를 확인해 주세요</span>
            )}
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-4">
            <span className={LABEL_CLASS}>
              묶음 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              value={category}
              maxLength={MAX_LINK_CATEGORY_LENGTH}
              list="note-link-categories"
              onChange={(event) => setCategory(event.target.value)}
              placeholder="공식, 계산기, 커뮤니티"
              className={NOTE_INPUT_CLASS}
            />
            <datalist id="note-link-categories">
              {categories.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1.5 md:col-span-8">
            <span className={LABEL_CLASS}>
              메모 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              value={memo}
              maxLength={MAX_LINK_MEMO_LENGTH}
              onChange={(event) => setMemo(event.target.value)}
              className={NOTE_INPUT_CLASS}
            />
          </label>
          <div className="flex items-end justify-end gap-2 md:col-span-4">
            {editingId && (
              <Button type="button" variant="ghost" size="lg" weight="normal" onClick={resetForm}>
                취소
              </Button>
            )}
            <Button type="submit" size="lg" disabled={saving || !url.trim()}>
              <Plus size={14} />
              {editingId ? '수정 저장' : '추가'}
            </Button>
          </div>
        </div>
      </form>

      {links.length > 0 && (
        <label className="relative block">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
          />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="이름·주소·묶음 검색"
            aria-label="링크 검색"
            className={cx(NOTE_INPUT_CLASS, 'h-9 pl-8')}
          />
        </label>
      )}

      {links.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
          저장한 링크가 없습니다
        </p>
      ) : groups.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
          찾는 링크가 없습니다
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.category} data-link-group={group.category} className="space-y-2">
            <h3 className="flex items-center gap-1.5 px-1 text-sm font-bold text-gray-700 dark:text-gray-200">
              {group.category}
              <span className="rounded-full bg-black/5 px-1.5 py-0.5 text-[11px] font-medium text-gray-500 tabular-nums dark:bg-white/10 dark:text-gray-400">
                {group.links.length}
              </span>
            </h3>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {group.links.map((link) => (
                <div
                  key={link.id}
                  data-note-link={link.id}
                  className={cx(
                    'group flex items-center gap-2 rounded-xl border bg-white p-2.5 transition-colors dark:bg-gray-800',
                    editingId === link.id
                      ? 'border-blue-400 dark:border-blue-500'
                      : 'border-gray-200 hover:border-blue-400 dark:border-gray-700 dark:hover:border-blue-500'
                  )}
                >
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    title={link.url}
                    className="flex min-w-0 flex-1 items-center gap-2.5"
                  >
                    <LinkIcon link={link} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1">
                        <span className="truncate text-sm font-semibold text-gray-800 group-hover:text-blue-600 dark:text-gray-100 dark:group-hover:text-blue-400">
                          {link.title}
                        </span>
                        <ExternalLink size={11} className="shrink-0 text-gray-400" aria-hidden />
                      </span>
                      <span className="block truncate text-[11px] text-gray-400 dark:text-gray-500">
                        {displayLinkUrl(link.url)}
                      </span>
                      {link.memo && (
                        <span className="block truncate text-[11px] text-gray-500 dark:text-gray-400">
                          {link.memo}
                        </span>
                      )}
                    </span>
                  </a>
                  <RowActions
                    editLabel="링크 수정"
                    onEdit={() => startEdit(link)}
                    deleteLabel="링크 삭제"
                    confirmingDelete={deletingId === link.id}
                    onRequestDelete={() => setDeletingId(link.id)}
                    onConfirmDelete={() => void handleDelete(link)}
                    onCancelDelete={() => setDeletingId(null)}
                  />
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
