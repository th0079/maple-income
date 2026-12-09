import React, { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, BookmarkPlus, Check, Pencil, Search, X } from 'lucide-react'
import type { BossPreset, CharacterBossEntry } from '@shared/types'
import { getBossImageUrl } from '../../registries/boss'
import { formatMeso } from '../../utils/incomeCalculator'
import type { BossPriceSort } from '../../utils/bossData'
import {
  FIXED_BOSS_PRESETS,
  presetBossesFromEntries,
  presetIncome,
  presetIncomeByCycle,
  type FixedBossPreset,
  type FixedPresetBoss
} from '../../utils/fixedBossPresets'
import InlineDeleteConfirm from '../Common/InlineDeleteConfirm'
import { filterPresetItems } from './bossConfigHelpers'
import {
  BossCycleTag,
  Button,
  DifficultyBadge,
  FilterTabs,
  IconButton,
  cx,
  type FilterTabOption
} from '../../design-system'

type PresetTab = 'simple' | 'mine'

/** 보스 아이콘 + 난이도 + 아래에 인원 (솔플 · N인) */
function PresetBossIcon({ boss }: { boss: FixedPresetBoss }): React.JSX.Element {
  const imageUrl = getBossImageUrl(boss.name)
  const party = boss.partySize > 1 ? `${boss.partySize}인` : '솔플'
  return (
    <div
      className="flex w-12 flex-col items-center gap-1"
      title={`${boss.difficulty} ${boss.name} · ${party}`}
    >
      <div className="relative h-11 w-11 overflow-hidden rounded-lg bg-gray-900 ring-1 ring-black/10 dark:ring-white/10">
        {imageUrl && <img src={imageUrl} alt={boss.name} className="h-full w-full object-cover" />}
        <DifficultyBadge
          difficulty={boss.difficulty}
          size="sm"
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2"
        />
        {(boss.resetType === 'monthly' || boss.resetType === 'seasonal') && (
          <BossCycleTag cycle={boss.resetType} className="absolute top-0.5 right-0.5" />
        )}
      </div>
      <span
        className={
          boss.partySize > 1
            ? 'text-[11px] font-bold text-indigo-700 dark:text-indigo-300'
            : 'text-[11px] font-medium text-slate-500 dark:text-slate-400'
        }
      >
        {party}
      </span>
    </div>
  )
}

/** 보스 아이콘 줄 (없으면 '보스 없음') */
function PresetBossIcons({ bosses }: { bosses: readonly FixedPresetBoss[] }): React.JSX.Element {
  return bosses.length > 0 ? (
    <div className="flex flex-wrap gap-x-1.5 gap-y-2">
      {bosses.map((boss) => (
        <PresetBossIcon key={`${boss.name}-${boss.difficulty}`} boss={boss} />
      ))}
    </div>
  ) : (
    <p className="text-xs text-slate-500 dark:text-slate-400">보스 없음</p>
  )
}

const IncomeDivider = (): React.JSX.Element => (
  <span aria-hidden className="h-3 w-px bg-gray-200 dark:bg-gray-700" />
)

/** 주간 · 월간(월간 보스가 없으면 뺀다) · 한달(주간 4주 + 월간) 1인 수익 */
function PresetIncome({ bosses }: { bosses: readonly FixedPresetBoss[] }): React.JSX.Element {
  const { weekly, monthly, month } = presetIncomeByCycle(bosses)
  return (
    <span className="ml-1 flex shrink-0 flex-wrap items-center gap-2 tabular-nums">
      <IncomeStat cycle="weekly" label="주간" value={weekly} />
      {monthly > 0 && (
        <>
          <IncomeDivider />
          <IncomeStat cycle="monthly" label="월간" value={monthly} />
        </>
      )}
      <IncomeDivider />
      <IncomeStat cycle="month" label="한달" value={month} />
    </span>
  )
}

const INCOME_VALUE_CLASS = {
  weekly: 'text-blue-600 dark:text-blue-400',
  monthly: 'text-violet-600 dark:text-violet-400',
  month: 'text-emerald-600 dark:text-emerald-400'
} as const

function IncomeStat({
  cycle,
  label,
  value
}: {
  cycle: keyof typeof INCOME_VALUE_CLASS
  label: string
  value: number
}): React.JSX.Element {
  return (
    <span data-preset-income={cycle} className="inline-flex items-baseline gap-1">
      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{label}</span>
      <span className={cx('text-xs font-bold', INCOME_VALUE_CLASS[cycle])}>
        {formatMeso(value)}
      </span>
    </span>
  )
}

/** 프리셋 한 장 (간편·내 프리셋 공용): 순서 · 이름(인라인 수정) · 꼬리표 · 1인 수익 · 적용(·삭제 확인) */
function PresetCard({
  order,
  name,
  tag,
  bosses,
  onApply,
  onRename,
  confirmingDelete = false,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  ...rest
}: {
  order: number
  name: string
  tag: React.ReactNode
  bosses: readonly FixedPresetBoss[]
  onApply: () => void
  onRename?: (nextName: string) => void
  confirmingDelete?: boolean
  onRequestDelete?: () => void
  onConfirmDelete?: () => void
  onCancelDelete?: () => void
} & React.DataHTMLAttributes<HTMLLIElement>): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState(name)

  const commitRename = (): void => {
    const trimmed = draftName.trim()
    if (trimmed && trimmed !== name && onRename) {
      onRename(trimmed)
    }
    setEditing(false)
  }

  return (
    <li
      className="rounded-xl border border-gray-200 bg-white p-3.5 transition hover:border-gray-300 dark:border-gray-700/90 dark:bg-gray-800/70 dark:hover:border-gray-600"
      {...rest}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums dark:bg-gray-700 dark:text-slate-200">
            {order}
          </span>
          {editing && onRename ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitRename()
                  else if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    setDraftName(name)
                    setEditing(false)
                  }
                }}
                aria-label="프리셋 이름 수정"
                autoFocus
                className="w-40 rounded-md border border-gray-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-slate-100"
              />
              <IconButton
                icon={Check}
                size="xs"
                iconSize={12}
                aria-label="이름 저장"
                onClick={commitRename}
              />
              <IconButton
                icon={X}
                tone="muted"
                size="xs"
                iconSize={12}
                aria-label="이름 수정 취소"
                onClick={() => {
                  setDraftName(name)
                  setEditing(false)
                }}
              />
            </div>
          ) : (
            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{name}</p>
          )}
          {tag}
          <PresetIncome bosses={bosses} />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {!confirmingDelete && (
            <Button tone="indigo" size="xs" weight="normal" onClick={onApply}>
              적용
            </Button>
          )}
          {onRename && !editing && !confirmingDelete && (
            <IconButton
              icon={Pencil}
              tone="muted"
              size="xs"
              iconSize={12}
              aria-label="프리셋 이름 수정"
              title="이름 수정"
              onClick={() => {
                setDraftName(name)
                setEditing(true)
              }}
            />
          )}
          {!editing && onRequestDelete && onConfirmDelete && onCancelDelete && (
            <InlineDeleteConfirm
              confirming={confirmingDelete}
              onRequestConfirm={onRequestDelete}
              onConfirm={onConfirmDelete}
              onCancel={onCancelDelete}
              label="삭제"
            />
          )}
        </div>
      </div>
      <PresetBossIcons bosses={bosses} />
    </li>
  )
}

const TAG_CLASS = 'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums'

/**
 * 보스 설정의 프리셋 화면 — 간편 프리셋(16단계) · 내 프리셋(저장·이름 변경·삭제 확인·되돌리기) · 검색·정렬
 */
export default function PresetView({
  presets,
  currentEntries,
  onApplyFixed,
  onApplySaved,
  onSave,
  onRename,
  onDelete
}: {
  presets: readonly BossPreset[]
  currentEntries: readonly CharacterBossEntry[]
  onApplyFixed: (preset: FixedBossPreset) => void
  onApplySaved: (preset: BossPreset) => void
  onSave: (name: string) => void
  onRename?: (id: string, name: string) => void
  onDelete: (id: string) => void
}): React.JSX.Element {
  const [tab, setTab] = useState<PresetTab>('simple')
  const [sort, setSort] = useState<BossPriceSort>('asc')
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const currentBosses = useMemo(() => presetBossesFromEntries(currentEntries), [currentEntries])

  const byPrice = <T extends { bosses: readonly FixedPresetBoss[] }>(items: readonly T[]): T[] => {
    const sign = sort === 'desc' ? -1 : 1
    return [...items].sort((a, b) => sign * (presetIncome(a.bosses) - presetIncome(b.bosses)))
  }

  const save = (): void => {
    if (!name.trim() || currentEntries.length === 0) return
    onSave(name.trim())
    setName('')
  }

  const tabs: Array<FilterTabOption<PresetTab>> = [
    { value: 'simple', label: `간편 프리셋 ${FIXED_BOSS_PRESETS.length}` },
    { value: 'mine', label: `내 프리셋 ${presets.length}` }
  ]

  const fixedItems = useMemo(
    () =>
      filterPresetItems(
        FIXED_BOSS_PRESETS.map((preset, index) => ({
          preset,
          order: index + 1,
          name: preset.name,
          cut: preset.cut,
          bosses: preset.bosses
        })),
        query
      ),
    [query]
  )

  const savedItems = useMemo(
    () =>
      filterPresetItems(
        presets.map((preset, index) => ({
          preset,
          order: index + 1,
          name: preset.name,
          bosses: presetBossesFromEntries(preset.bosses)
        })),
        query
      ),
    [presets, query]
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col pb-3">
      {/* 프리셋 탭 · 검색 · 결정 가격 정렬 */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          options={tabs}
          value={tab}
          onChange={(next) => {
            setTab(next)
            setConfirmDeleteId(null)
          }}
          size="sm"
          aria-label="프리셋 종류"
        />

        <div className="relative min-w-40 flex-1">
          <Search
            size={13}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="프리셋·보스·환산 검색..."
            aria-label="프리셋 검색"
            className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-gray-400 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800/80 dark:text-slate-100 dark:focus:border-gray-500"
          />
          {query && (
            <button
              type="button"
              aria-label="검색어 지우기"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer dark:hover:text-slate-200"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <button
          type="button"
          data-preset-price-sort={sort}
          onClick={() => setSort((current) => (current === 'desc' ? 'asc' : 'desc'))}
          title="결정 가격 순으로 정렬"
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-gray-300 hover:bg-gray-50 cursor-pointer dark:border-gray-700 dark:bg-gray-800 dark:text-slate-200 dark:hover:border-gray-600"
        >
          <span>결정 가격</span>
          <span className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400">
            {sort === 'desc' ? <ArrowDown size={11} /> : <ArrowUp size={11} />}
            {sort === 'desc' ? '높은 순' : '낮은 순'}
          </span>
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === 'simple' ? (
          fixedItems.length > 0 ? (
            <ol aria-label="간편 프리셋" className="space-y-2">
              {byPrice(fixedItems).map(({ preset, order }) => (
                <PresetCard
                  key={preset.id}
                  data-fixed-preset={preset.id}
                  order={order}
                  name={preset.name}
                  tag={
                    <span
                      data-preset-cut
                      className={cx(
                        TAG_CLASS,
                        'bg-gray-100 text-amber-800 dark:bg-gray-700 dark:text-amber-300'
                      )}
                    >
                      환산 {preset.cut} 이상
                    </span>
                  }
                  bosses={preset.bosses}
                  onApply={() => onApplyFixed(preset)}
                />
              ))}
            </ol>
          ) : (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              검색 결과가 없습니다.
            </p>
          )
        ) : (
          <section aria-label="내 프리셋">
            {/* 현재 등록한 보스 저장 카드 (중립 고대비) */}
            <div
              data-current-bosses
              className="mb-4 rounded-xl border border-gray-200 bg-gray-50/80 p-3.5 dark:border-gray-700 dark:bg-gray-800/50"
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900 dark:text-white">현재 등록한 보스</p>
                <PresetIncome bosses={currentBosses} />
              </div>
              <PresetBossIcons bosses={currentBosses} />
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="프리셋 이름 입력"
                  aria-label="프리셋 이름"
                  className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-slate-100"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) save()
                  }}
                />
                <Button
                  tone="indigo"
                  weight="normal"
                  icon={BookmarkPlus}
                  disabled={!name.trim() || currentEntries.length === 0}
                  onClick={save}
                >
                  프리셋으로 저장
                </Button>
              </div>
            </div>

            <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-200">
              저장한 프리셋
            </p>
            {savedItems.length > 0 ? (
              <ol aria-label="저장한 프리셋" className="space-y-2">
                {byPrice(savedItems).map(({ preset, order, bosses }) => (
                  <PresetCard
                    key={preset.id}
                    data-saved-preset={preset.id}
                    order={order}
                    name={preset.name}
                    tag={
                      <span
                        className={cx(
                          TAG_CLASS,
                          'bg-gray-100 text-slate-600 dark:bg-gray-700 dark:text-slate-300'
                        )}
                      >
                        {new Date(preset.createdAt).toLocaleDateString('ko-KR')}
                      </span>
                    }
                    bosses={bosses}
                    onApply={() => onApplySaved(preset)}
                    onRename={onRename ? (nextName) => onRename(preset.id, nextName) : undefined}
                    confirmingDelete={confirmDeleteId === preset.id}
                    onRequestDelete={() => setConfirmDeleteId(preset.id)}
                    onConfirmDelete={() => {
                      setConfirmDeleteId(null)
                      onDelete(preset.id)
                    }}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                  />
                ))}
              </ol>
            ) : (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {query.trim() ? '검색 결과가 없습니다.' : '저장된 프리셋이 없습니다.'}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
