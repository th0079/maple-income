import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Plus, Target } from 'lucide-react'
import ResetInputsButton from '../Common/ResetInputsButton'
import type { Character, SpecGoalItem, SpecGoalPriority } from '@shared/types'
import { Button, FilterTabs, IconButton, cx } from '../../design-system'
import { useCharacterStore } from '../../stores/characterStore'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess, notifyUndoable } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import { formatMeso, formatMesoFull } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import { paginateItems } from '../../utils/pagination'
import {
  ACCOUNT_GOAL_CHARACTER_ID,
  ACCOUNT_GOAL_CHARACTER_NAME,
  SPEC_GOAL_CATEGORIES,
  SPEC_GOAL_PRIORITY_LABEL,
  canRegisterDashboardGoal,
  getDashboardSpecGoals,
  sortSpecGoals,
  summarizeSpecGoals
} from '../../utils/specGoals'
import CharacterSelect, { ALL_CHARACTERS_ID } from '../Common/CharacterSelect'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import RowActions from '../Common/RowActions'
import WorldIcon from '../Common/WorldIcon'
import PaginationBar from './PaginationBar'
import { NOTE_INPUT_CLASS } from './noteStyles'

type GoalStatusFilter = 'all' | 'pending' | 'completed'

const PAGE_SIZE = 10

const ACCOUNT_EXTRA_OPTIONS = [
  { id: ACCOUNT_GOAL_CHARACTER_ID, label: ACCOUNT_GOAL_CHARACTER_NAME }
]

const PRIORITY_OPTIONS: Array<{ value: SpecGoalPriority; label: string }> = [
  { value: 'high', label: '높음' },
  { value: 'normal', label: '보통' },
  { value: 'low', label: '낮음' }
]

const STATUS_FILTER_OPTIONS: Array<{ value: GoalStatusFilter; label: string }> = [
  { value: 'all', label: '전체' },
  { value: 'pending', label: '진행 중' },
  { value: 'completed', label: '완료' }
]

const PRIORITY_BADGE_CLASS: Record<SpecGoalPriority, string> = {
  high: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  normal: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  low: 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-300'
}

/** 목표 줄의 내용 — 캐릭터(월드)·우선순위·분류·목표·메모 (목록과 대시보드 목표 순서가 같이 쓴다) */
function SpecGoalInfo({
  goal,
  worldName,
  isAccount
}: {
  goal: SpecGoalItem
  worldName?: string
  isAccount: boolean
}): React.JSX.Element {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 dark:border-gray-600 dark:bg-gray-700/60 dark:text-gray-200">
          {!isAccount && worldName && (
            <WorldIcon worldName={worldName} size={11} className="shrink-0" />
          )}
          {goal.characterName}
        </span>
        <span
          className={cx(
            'rounded px-1.5 py-0.5 text-[10px] font-bold',
            PRIORITY_BADGE_CLASS[goal.priority]
          )}
        >
          {SPEC_GOAL_PRIORITY_LABEL[goal.priority]}
        </span>
        {goal.category && (
          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-300">
            {goal.category}
          </span>
        )}
        <span
          className={cx(
            'font-semibold',
            goal.completed
              ? 'text-gray-400 line-through dark:text-gray-500'
              : 'text-gray-900 dark:text-white'
          )}
        >
          {goal.title}
        </span>
      </div>
      {goal.memo && (
        <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{goal.memo}</p>
      )}
    </div>
  )
}

/** 목표 줄의 예상 비용 (완료면 줄 긋기) */
function SpecGoalCost({ goal }: { goal: SpecGoalItem }): React.JSX.Element | null {
  if (goal.estimatedCost === undefined) return null
  return (
    <span
      title={formatMesoFull(goal.estimatedCost)}
      className={cx(
        'text-sm font-bold tabular-nums',
        goal.completed
          ? 'text-gray-400 line-through dark:text-gray-500'
          : 'text-amber-600 dark:text-amber-400'
      )}
    >
      {formatMeso(goal.estimatedCost)}
    </span>
  )
}

/** 대시보드 목표 해제 확인 — 해제하면 모은 수익 기록이 초기화된다. 바깥을 누르거나 Esc를 누르면 취소 */
function UnregisterDashboardGoalDialog({
  goal,
  onConfirm,
  onCancel
}: {
  goal: SpecGoalItem
  onConfirm: () => void
  onCancel: () => void
}): React.JSX.Element {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onCancel])

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs"
      onClick={(event) => {
        event.stopPropagation()
        onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unregister-dashboard-goal-title"
        data-unregister-dashboard-goal
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-gray-800"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <Target size={18} />
          </span>
          <div className="min-w-0">
            <h3
              id="unregister-dashboard-goal-title"
              className="text-base font-bold text-gray-900 dark:text-gray-100"
            >
              대시보드 목표 해제
            </h3>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">{goal.title}</p>
          </div>
        </div>
        <p className="mb-4 rounded-xl bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-900/50 dark:text-gray-300">
          모은 수익 기록이 초기화됩니다.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="lg" weight="normal" onClick={onCancel}>
            취소
          </Button>
          <Button tone="red" size="lg" weight="medium" onClick={onConfirm}>
            해제
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default function SpecGoalTab(): React.JSX.Element {
  const characters = useCharacterStore((state) => state.characters)
  const goals = useNotesStore((state) => state.data.specGoals)
  const addSpecGoal = useNotesStore((state) => state.addSpecGoal)
  const updateSpecGoal = useNotesStore((state) => state.updateSpecGoal)
  const toggleSpecGoalComplete = useNotesStore((state) => state.toggleSpecGoalComplete)
  const setSpecGoalDashboard = useNotesStore((state) => state.setSpecGoalDashboard)
  const moveSpecGoalDashboard = useNotesStore((state) => state.moveSpecGoalDashboard)
  const removeSpecGoal = useNotesStore((state) => state.removeSpecGoal)
  const restoreNotesData = useNotesStore((state) => state.restoreNotesData)

  const allCharactersForOptions = useMemo<Character[]>(() => {
    const known = new Set(characters.map((c) => c.id))
    const historical: Character[] = []
    for (const g of goals) {
      if (g.characterId === ACCOUNT_GOAL_CHARACTER_ID || known.has(g.characterId)) continue
      known.add(g.characterId)
      historical.push({
        id: g.characterId,
        name: g.characterName,
        ocid: null,
        worldName: g.worldName ?? null,
        className: null,
        level: null,
        avatarUrl: null,
        guildName: null,
        bosses: []
      })
    }
    return [...characters, ...historical]
  }, [characters, goals])

  const characterById = useMemo(
    () => new Map(allCharactersForOptions.map((c) => [c.id, c])),
    [allCharactersForOptions]
  )

  const [formCharId, setFormCharId] = useState(characters[0]?.id ?? ACCOUNT_GOAL_CHARACTER_ID)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<string>(SPEC_GOAL_CATEGORIES[0])
  const [costText, setCostText] = useState('')
  const [priority, setPriority] = useState<SpecGoalPriority>('normal')
  const [memo, setMemo] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [filterCharId, setFilterCharId] = useState<string>(ALL_CHARACTERS_ID)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<GoalStatusFilter>('all')
  const [page, setPage] = useState(1)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  /** 대시보드 목표 해제 확인 팝업 (해제하면 모은 수익 기록이 처음부터 다시 쌓인다) */
  const [unregisterTarget, setUnregisterTarget] = useState<SpecGoalItem | null>(null)

  useEffect(() => {
    if (
      formCharId === ACCOUNT_GOAL_CHARACTER_ID ||
      (formCharId && allCharactersForOptions.some((c) => c.id === formCharId))
    ) {
      return
    }
    setFormCharId(characters[0]?.id ?? ACCOUNT_GOAL_CHARACTER_ID)
  }, [characters, allCharactersForOptions, formCharId])

  const resetForm = (): void => {
    setEditingId(null)
    setTitle('')
    setCategory(SPEC_GOAL_CATEGORIES[0])
    setCostText('')
    setPriority('normal')
    setMemo('')
    setFormError(null)
  }

  /** 입력란을 처음 값으로 (캐릭터 선택까지) */
  const resetInputs = (): void => {
    resetForm()
    setFormCharId(characters[0]?.id ?? ACCOUNT_GOAL_CHARACTER_ID)
  }

  const startEdit = (goal: SpecGoalItem): void => {
    setEditingId(goal.id)
    setFormCharId(goal.characterId)
    setTitle(goal.title)
    setCategory(goal.category ?? SPEC_GOAL_CATEGORIES[0])
    setCostText(goal.estimatedCost ? formatMesoInput(String(goal.estimatedCost)) : '')
    setPriority(goal.priority)
    setMemo(goal.memo ?? '')
    setFormError(null)
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setFormError('목표를 입력하세요.')
      return
    }

    const isAccount = formCharId === ACCOUNT_GOAL_CHARACTER_ID
    const targetChar = isAccount
      ? undefined
      : allCharactersForOptions.find((c) => c.id === formCharId)
    if (!isAccount && !targetChar) {
      setFormError('캐릭터를 선택하세요.')
      return
    }

    const parsedCost = costText.trim() ? parseMesoInput(costText) : 0
    setFormError(null)
    setSaving(true)
    try {
      const payload = {
        characterId: isAccount ? ACCOUNT_GOAL_CHARACTER_ID : targetChar!.id,
        characterName: isAccount ? ACCOUNT_GOAL_CHARACTER_NAME : targetChar!.name,
        ...(targetChar?.worldName ? { worldName: targetChar.worldName } : {}),
        title: trimmedTitle,
        category,
        estimatedCost: parsedCost,
        priority,
        memo
      }
      if (editingId) {
        await updateSpecGoal(editingId, {
          ...payload,
          worldName: targetChar?.worldName ?? ''
        })
        notifySuccess(`목표 수정 · ${trimmedTitle}`)
      } else {
        await addSpecGoal(payload)
        notifySuccess(`목표 추가 · ${trimmedTitle}`)
      }
      resetForm()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleComplete = async (id: string): Promise<void> => {
    try {
      await toggleSpecGoalComplete(id)
    } catch (err) {
      reportPersistError(err)
    }
  }

  const dashboardGoals = useMemo(() => getDashboardSpecGoals(goals), [goals])

  const handleMoveDashboardGoal = async (id: string, direction: -1 | 1): Promise<void> => {
    try {
      await moveSpecGoalDashboard(id, direction)
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleDashboardGoal = async (goal: SpecGoalItem, registered: boolean): Promise<void> => {
    try {
      await setSpecGoalDashboard(goal.id, registered)
      notifySuccess(
        registered ? `대시보드 목표 등록 · ${goal.title}` : `대시보드 목표 해제 · ${goal.title}`
      )
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleDelete = async (id: string): Promise<void> => {
    const target = goals.find((goal) => goal.id === id)
    setDeletingId(null)
    if (editingId === id) resetForm()
    try {
      const before = useNotesStore.getState().data
      const removing = removeSpecGoal(id)
      const after = useNotesStore.getState().data
      await removing
      if (target && after !== before) {
        notifyUndoable(`${target.title} 삭제`, () => restoreNotesData(before, after))
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  const filteredByCharAndQuery = useMemo(() => {
    const q = query.trim().toLowerCase()
    return goals.filter((goal) => {
      if (filterCharId !== ALL_CHARACTERS_ID && goal.characterId !== filterCharId) return false
      if (
        q &&
        !`${goal.title} ${goal.category ?? ''} ${goal.memo ?? ''} ${goal.characterName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false
      }
      return true
    })
  }, [goals, filterCharId, query])

  const summary = useMemo(
    () => summarizeSpecGoals(filteredByCharAndQuery),
    [filteredByCharAndQuery]
  )

  const sortedFiltered = useMemo(() => {
    const byStatus = filteredByCharAndQuery.filter((goal) => {
      if (statusFilter === 'pending') return !goal.completed
      if (statusFilter === 'completed') return goal.completed
      return true
    })
    return sortSpecGoals(byStatus)
  }, [filteredByCharAndQuery, statusFilter])

  const pagination = useMemo(
    () => paginateItems(sortedFiltered, page, PAGE_SIZE),
    [sortedFiltered, page]
  )

  return (
    <div className="space-y-4">
      {unregisterTarget && (
        <UnregisterDashboardGoalDialog
          goal={unregisterTarget}
          onCancel={() => setUnregisterTarget(null)}
          onConfirm={() => {
            const target = unregisterTarget
            setUnregisterTarget(null)
            void handleDashboardGoal(target, false)
          }}
        />
      )}
      {/* 입력 폼 */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="relative rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        {/* 저장 버튼과 떨어진 오른쪽 위 모서리에 띄운다 (줄을 따로 만들지 않아 폼 높이는 그대로) */}
        {!editingId && (
          <div className="absolute top-2.5 right-3">
            <ResetInputsButton size="xs" onClick={resetInputs} />
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-12">
          <div className="flex flex-col gap-1.5 md:col-span-4">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              캐릭터
            </span>
            <CharacterSelect
              characters={allCharactersForOptions}
              selectedId={formCharId}
              onChange={setFormCharId}
              extraOptions={ACCOUNT_EXTRA_OPTIONS}
              size="md"
              align="left"
              widthClassName="w-full"
            />
          </div>

          <div className="flex flex-col gap-1.5 md:col-span-5">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">목표</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="에테르넬 상의 22성, 칠흑 4셋 등"
              aria-label="스펙업 목표"
              className={cx(NOTE_INPUT_CLASS, 'h-[54px] rounded-xl')}
            />
          </div>

          <div className="flex flex-col gap-1.5 md:col-span-3">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              예상 비용 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <div className="relative h-[54px]">
              <input
                type="text"
                inputMode="numeric"
                value={costText}
                onChange={(e) => setCostText(formatMesoInput(e.target.value))}
                placeholder="0"
                aria-label="예상 비용"
                className={cx(
                  NOTE_INPUT_CLASS,
                  'h-full rounded-xl pr-10 text-right text-base font-semibold tabular-nums'
                )}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
                메소
              </span>
              <KoreanAmountHint value={costText} />
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-2.5 border-t border-gray-100 pt-3 dark:border-gray-700/70">
          <div className="flex w-28 flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">분류</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="목표 분류"
              className={cx(NOTE_INPUT_CLASS, 'h-9 py-0 text-xs')}
            >
              {SPEC_GOAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              우선순위
            </span>
            <FilterTabs
              size="sm"
              options={PRIORITY_OPTIONS}
              value={priority}
              onChange={setPriority}
              aria-label="우선순위"
            />
          </div>

          <div className="flex min-w-[180px] flex-1 flex-col gap-1">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              메모 <span className="font-normal text-gray-400 dark:text-gray-500">(선택)</span>
            </span>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="직작 / 경매장, 목표 옵션 등"
              aria-label="목표 메모"
              className={cx(NOTE_INPUT_CLASS, 'h-9')}
            />
          </div>

          <div className="flex items-center gap-1.5">
            {editingId && (
              <Button type="button" size="lg" variant="ghost" tone="neutral" onClick={resetForm}>
                취소
              </Button>
            )}
            <Button type="submit" size="lg" tone="blue" weight="bold" disabled={saving}>
              <Plus size={15} />
              {editingId ? '수정 저장' : '목표 추가'}
            </Button>
          </div>
        </div>

        {formError && (
          <p className="mt-2 text-xs font-medium text-red-500 dark:text-red-400">{formError}</p>
        )}
      </form>

      {dashboardGoals.length > 1 && (
        <div
          data-dashboard-goal-order
          className="rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
        >
          <p className="flex items-center gap-1.5 border-b border-gray-100 px-4 py-2.5 text-xs font-semibold text-gray-500 dark:border-gray-700/70 dark:text-gray-400">
            <Target size={13} className="text-violet-500" />
            대시보드 목표 순서
          </p>
          {/* 줄 모양은 아래 목록과 같다 (완료 표시 자리에 순번, 버튼 자리에 ↑↓) */}
          <ol className="divide-y divide-gray-100 dark:divide-gray-700/70">
            {dashboardGoals.map((goal, index) => (
              <li
                key={goal.id}
                data-dashboard-goal-order-item={goal.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-violet-500/15 text-[11px] font-bold text-violet-600 tabular-nums dark:text-violet-400">
                    {index + 1}
                  </span>
                  <SpecGoalInfo
                    goal={goal}
                    worldName={
                      goal.worldName ?? characterById.get(goal.characterId)?.worldName ?? undefined
                    }
                    isAccount={goal.characterId === ACCOUNT_GOAL_CHARACTER_ID}
                  />
                </div>
                <span className="flex shrink-0 items-center gap-3">
                  <SpecGoalCost goal={goal} />
                  <span className="flex gap-0.5">
                    <IconButton
                      icon={ChevronUp}
                      size="sm"
                      aria-label="앞으로"
                      disabled={index === 0}
                      onClick={() => void handleMoveDashboardGoal(goal.id, -1)}
                    />
                    <IconButton
                      icon={ChevronDown}
                      size="sm"
                      aria-label="뒤로"
                      disabled={index === dashboardGoals.length - 1}
                      onClick={() => void handleMoveDashboardGoal(goal.id, 1)}
                    />
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* 필터 & 요약 바 */}
      <div className="space-y-2.5 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <CharacterSelect
              characters={allCharactersForOptions}
              selectedId={filterCharId}
              onChange={(id) => {
                setFilterCharId(id)
                setPage(1)
              }}
              allOption={{ label: '전체 캐릭터' }}
              extraOptions={ACCOUNT_EXTRA_OPTIONS}
              size="sm"
              align="left"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="목표·분류·메모 검색"
              aria-label="스펙업 목표 검색"
              className={cx(NOTE_INPUT_CLASS, 'h-10 w-48 text-xs')}
            />
            {(filterCharId !== ALL_CHARACTERS_ID || query !== '' || statusFilter !== 'all') && (
              <ResetInputsButton
                label="필터 초기화"
                onClick={() => {
                  setFilterCharId(ALL_CHARACTERS_ID)
                  setQuery('')
                  setStatusFilter('all')
                  setPage(1)
                }}
              />
            )}
          </div>

          <FilterTabs
            size="sm"
            options={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onChange={(next) => {
              setStatusFilter(next)
              setPage(1)
            }}
            aria-label="목표 상태 필터"
          />
        </div>

        {summary.totalCount > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-100 pt-2 text-xs text-gray-500 dark:border-gray-700/70 dark:text-gray-400">
            <span>
              진행{' '}
              <strong className="text-gray-800 tabular-nums dark:text-gray-200">
                {summary.pendingCount}건
              </strong>
            </span>
            <span>
              완료{' '}
              <strong className="text-emerald-600 tabular-nums dark:text-emerald-400">
                {summary.completedCount}건
              </strong>
            </span>
            {summary.pendingCost > 0 && (
              <span>
                남은 예산{' '}
                <strong
                  title={formatMesoFull(summary.pendingCost)}
                  className="text-amber-600 tabular-nums dark:text-amber-400"
                >
                  {formatMeso(summary.pendingCost)}
                </strong>
              </span>
            )}
            {summary.completedCost > 0 && (
              <span>
                완료{' '}
                <strong
                  title={formatMesoFull(summary.completedCost)}
                  className="text-gray-700 tabular-nums dark:text-gray-300"
                >
                  {formatMeso(summary.completedCost)}
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* 목록 */}
      {sortedFiltered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500">
          <Target size={34} className="mb-3 opacity-30" />
          <p className="text-sm">
            {goals.length === 0 ? '등록된 스펙업 목표가 없습니다.' : '조건에 맞는 목표가 없습니다.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
          <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
            {pagination.items.map((goal) => {
              const liveChar = characterById.get(goal.characterId)
              const worldName = goal.worldName ?? liveChar?.worldName ?? undefined
              const isAccount = goal.characterId === ACCOUNT_GOAL_CHARACTER_ID
              return (
                <div
                  key={goal.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleComplete(goal.id)}
                      aria-label={goal.completed ? '완료 해제' : '완료 표시'}
                      className={`mt-0.5 shrink-0 transition ${
                        goal.completed
                          ? 'text-emerald-500 hover:text-emerald-600'
                          : 'text-gray-300 hover:text-blue-500 dark:text-gray-600 dark:hover:text-blue-400'
                      }`}
                    >
                      {goal.completed ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                    </button>

                    <SpecGoalInfo goal={goal} worldName={worldName} isAccount={isAccount} />
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <SpecGoalCost goal={goal} />
                    {canRegisterDashboardGoal(goal) &&
                      (goal.dashboardGoalAt ? (
                        <Button
                          size="sm"
                          variant="soft"
                          tone="violet"
                          icon={Target}
                          data-spec-goal-dashboard="registered"
                          title="대시보드 목표 해제"
                          onClick={() => setUnregisterTarget(goal)}
                        >
                          목표 등록됨
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          tone="neutral"
                          icon={Target}
                          data-spec-goal-dashboard="register"
                          onClick={() => void handleDashboardGoal(goal, true)}
                        >
                          목표로 등록
                        </Button>
                      ))}
                    <RowActions
                      editLabel="목표 수정"
                      onEdit={() => startEdit(goal)}
                      deleteLabel="목표 삭제"
                      confirmingDelete={deletingId === goal.id}
                      onRequestDelete={() => setDeletingId(goal.id)}
                      onConfirmDelete={() => void handleDelete(goal.id)}
                      onCancelDelete={() => setDeletingId(null)}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <PaginationBar
            page={pagination.page}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
            ariaLabel="스펙업 목표 페이지"
            className="px-4 pb-3"
          />
        </div>
      )}
    </div>
  )
}
