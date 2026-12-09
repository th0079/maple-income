import React, { useEffect, useState } from 'react'
import { Check, Plus, Tag, X } from 'lucide-react'
import { useSettingsStore } from '../../stores/settingsStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { notifySuccess } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import {
  LEDGER_CATEGORY_NAME_MAX_LENGTH,
  LEDGER_CUSTOM_CATEGORY_MAX,
  OTHER_CATEGORY,
  canAddLedgerCategory,
  ledgerCategoryNameError,
  type LedgerType
} from '../../utils/ledgerCategories'
import { Button, IconButton } from '../../design-system'
import RowActions from '../Common/RowActions'

const SECTIONS: ReadonlyArray<{ type: LedgerType; label: string; tone: string }> = [
  { type: 'income', label: '수입', tone: 'text-emerald-600 dark:text-emerald-400' },
  { type: 'expense', label: '지출', tone: 'text-rose-600 dark:text-rose-400' }
]

interface Target {
  type: LedgerType
  name: string
}

/**
 * 가계부 카테고리 관리 창 (새 항목 추가 카드 머리 [카테고리 관리]): 수입·지출별로 만들기,
 * 이름 바꾸기(그 카테고리 기록도 함께)·지우기(그 카테고리 기록은 '기타'로).
 * 누르는 즉시 저장하고, 바뀐 카테고리를 onChanged로 알린다 (to가 null이면 지움)
 */
export default function LedgerCategoryManager({
  onClose,
  onChanged
}: {
  onClose: () => void
  onChanged: (type: LedgerType, from: string, to: string | null) => void
}): React.JSX.Element {
  const lists = useSettingsStore((state) => state.ledgerCategories)
  const addLedgerCategory = useSettingsStore((state) => state.addLedgerCategory)
  const renameLedgerCategory = useSettingsStore((state) => state.renameLedgerCategory)
  const removeLedgerCategory = useSettingsStore((state) => state.removeLedgerCategory)
  const entries = useLedgerStore((state) => state.entries)
  const replaceCategory = useLedgerStore((state) => state.replaceCategory)
  const [editing, setEditing] = useState<Target | null>(null)
  const [draft, setDraft] = useState('')
  const [deleting, setDeleting] = useState<Target | null>(null)
  const [busy, setBusy] = useState(false)
  const [newNames, setNewNames] = useState<Record<LedgerType, string>>({
    income: '',
    expense: ''
  })

  // Esc: 고치던 이름·지우기 확인을 먼저 닫고, 없으면 창을 닫는다
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      if (editing || deleting) {
        setEditing(null)
        setDeleting(null)
      } else onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editing, deleting, onClose])

  const countOf = (type: LedgerType, name: string): number =>
    entries.filter((entry) => entry.type === type && entry.category === name).length

  const draftError = editing
    ? ledgerCategoryNameError(draft, editing.type, lists, editing.name)
    : null

  /** 새로 만들 이름이 쓸 수 없으면 그 이유 */
  const newNameError = (type: LedgerType): string | null =>
    ledgerCategoryNameError(newNames[type], type, lists)

  async function addCategory(type: LedgerType): Promise<void> {
    const name = newNames[type].trim()
    if (busy || !name || !canAddLedgerCategory(type, lists) || newNameError(type) !== null) return
    setBusy(true)
    try {
      if (await addLedgerCategory(type, name)) notifySuccess(`카테고리 추가 · ${name}`)
      setNewNames((prev) => ({ ...prev, [type]: '' }))
    } catch (err) {
      reportPersistError(err)
    } finally {
      setBusy(false)
    }
  }

  function startEdit(target: Target): void {
    setDeleting(null)
    setEditing(target)
    setDraft(target.name)
  }

  async function saveRename(): Promise<void> {
    if (!editing || draftError !== null || busy) return
    const { type, name: from } = editing
    const to = draft.trim()
    if (to === from) {
      setEditing(null)
      return
    }
    setBusy(true)
    try {
      await renameLedgerCategory(type, from, to)
      await replaceCategory(type, from, to)
      onChanged(type, from, to)
      notifySuccess(`카테고리 이름 변경 · ${to}`)
      setEditing(null)
    } catch (err) {
      reportPersistError(err)
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove(): Promise<void> {
    if (!deleting || busy) return
    const { type, name } = deleting
    setBusy(true)
    try {
      // 기록을 먼저 '기타'로 옮긴다 (목록에서 빼기가 실패해도 기록이 사라진 카테고리에 남지 않게)
      const moved = await replaceCategory(type, name, OTHER_CATEGORY)
      await removeLedgerCategory(type, name)
      onChanged(type, name, null)
      notifySuccess(
        moved > 0
          ? `카테고리 삭제 · ${name} · ${moved.toLocaleString()}건 → ${OTHER_CATEGORY}`
          : `카테고리 삭제 · ${name}`
      )
      setDeleting(null)
    } catch (err) {
      reportPersistError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="카테고리 관리"
        data-ledger-category-manager
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Tag size={18} />
            </span>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">카테고리 관리</h2>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {SECTIONS.map((section) => (
            <section key={section.type} data-ledger-category-section={section.type}>
              <p
                className={`mb-1.5 flex items-center justify-between text-xs font-bold ${section.tone}`}
              >
                {section.label}
                <span
                  className="text-[11px] font-medium text-gray-400 tabular-nums"
                  data-ledger-category-count={section.type}
                >
                  {lists[section.type].length} / {LEDGER_CUSTOM_CATEGORY_MAX}
                </span>
              </p>
              {lists[section.type].length === 0 ? (
                <p className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-400 dark:bg-gray-900/40 dark:text-gray-500">
                  만든 카테고리 없음
                </p>
              ) : (
                <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-gray-700 dark:border-gray-700">
                  {lists[section.type].map((name) => {
                    const target = { type: section.type, name }
                    const count = countOf(section.type, name)
                    const isEditing = editing?.type === section.type && editing.name === name
                    const isDeleting = deleting?.type === section.type && deleting.name === name
                    return (
                      <li
                        key={name}
                        data-ledger-category-row={name}
                        className="relative flex min-h-11 items-center gap-2 px-3 py-1.5"
                      >
                        {isEditing ? (
                          <>
                            <input
                              autoFocus
                              value={draft}
                              maxLength={LEDGER_CATEGORY_NAME_MAX_LENGTH}
                              onChange={(event) => setDraft(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault()
                                  void saveRename()
                                }
                              }}
                              aria-label={`${name} 새 이름`}
                              className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                            />
                            <IconButton
                              icon={Check}
                              tone="neutral"
                              aria-label="이름 저장"
                              title="저장"
                              disabled={draftError !== null || busy}
                              onClick={() => void saveRename()}
                            />
                            <IconButton
                              icon={X}
                              tone="muted"
                              aria-label="이름 바꾸기 취소"
                              title="취소"
                              onClick={() => setEditing(null)}
                            />
                            {draftError && (
                              <span className="absolute -bottom-0.5 left-3 text-[10px] text-rose-500">
                                {draftError}
                              </span>
                            )}
                          </>
                        ) : isDeleting ? (
                          <>
                            <span className="min-w-0 flex-1 truncate text-sm text-gray-700 dark:text-gray-200">
                              {count > 0
                                ? `${name} · 기록 ${count.toLocaleString()}건 → ${OTHER_CATEGORY}`
                                : name}
                            </span>
                            <Button
                              size="xs"
                              variant="soft"
                              tone="rose"
                              weight="bold"
                              disabled={busy}
                              onClick={() => void confirmRemove()}
                              data-ledger-category-confirm-delete
                            >
                              삭제
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              tone="neutral"
                              onClick={() => setDeleting(null)}
                            >
                              취소
                            </Button>
                          </>
                        ) : (
                          <>
                            <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                              {name}
                            </span>
                            <span className="shrink-0 text-[11px] tabular-nums text-gray-400">
                              {count.toLocaleString()}건
                            </span>
                            {/* 이름 바꾸기·삭제 (삭제 확인은 이 줄이 확인 줄로 바뀐다) */}
                            <RowActions
                              editLabel={`${name} 이름 바꾸기`}
                              editTitle="이름 바꾸기"
                              onEdit={() => startEdit(target)}
                              deleteLabel={`${name} 삭제`}
                              onRequestDelete={() => {
                                setEditing(null)
                                setDeleting(target)
                              }}
                            />
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              {/* 새 카테고리 (그 쪽 목록 끝에 붙는다) */}
              <div className="relative mt-2 flex items-center gap-1.5 pb-3">
                <input
                  value={newNames[section.type]}
                  maxLength={LEDGER_CATEGORY_NAME_MAX_LENGTH}
                  onChange={(event) =>
                    setNewNames((prev) => ({ ...prev, [section.type]: event.target.value }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      void addCategory(section.type)
                    }
                  }}
                  disabled={!canAddLedgerCategory(section.type, lists)}
                  placeholder={
                    canAddLedgerCategory(section.type, lists)
                      ? `새 ${section.label} 카테고리`
                      : `최대 ${LEDGER_CUSTOM_CATEGORY_MAX}개`
                  }
                  aria-label={`새 ${section.label} 카테고리 이름`}
                  data-ledger-category-new={section.type}
                  className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm disabled:opacity-60 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                />
                <Button
                  size="sm"
                  weight="bold"
                  icon={Plus}
                  disabled={
                    busy ||
                    !canAddLedgerCategory(section.type, lists) ||
                    newNameError(section.type) !== null ||
                    !newNames[section.type].trim()
                  }
                  onClick={() => void addCategory(section.type)}
                  data-ledger-category-add={section.type}
                >
                  추가
                </Button>
                {newNames[section.type].trim() && newNameError(section.type) && (
                  <span className="absolute bottom-0 left-1 text-[10px] text-rose-500">
                    {newNameError(section.type)}
                  </span>
                )}
              </div>
            </section>
          ))}
        </div>

        <div className="flex justify-end border-t border-gray-200 px-5 py-3 dark:border-gray-700">
          <Button variant="ghost" tone="neutral" size="lg" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </div>
  )
}
