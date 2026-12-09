import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw } from 'lucide-react'
import type { CharacterStatResponse } from '@shared/types'
import { BOSS_MAP } from '@shared/bossRegistry'
import { cx } from '../../design-system'
import { useCharacterStore } from '../../stores/characterStore'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { nexonApi } from '../../services/bridge'
import { loadCachedSpecData } from '../../services/characterSpecService'
import {
  type BossForcePhase,
  type BossForceRequirement,
  type BossForceSortKey,
  type ForceType,
  type SortDirection,
  LEVEL_MAX_DAMAGE_PERCENT,
  combinedDamagePercent,
  forceDamagePercent,
  forceMaxDamagePercent,
  getBossForceRows,
  levelDamagePercent,
  nextForceTier,
  parseForceFromStat,
  sortBossForceRows
} from '../../utils/bossForce'
import CharacterSelect from '../Common/CharacterSelect'
import NexonAttribution from '../Common/NexonAttribution'
import BossLabel from './BossLabel'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

type InputKey = 'level' | ForceType
type InputValues = Record<InputKey, string>

const EMPTY_INPUTS: InputValues = { level: '', arcane: '', authentic: '' }

const INPUT_LABEL: Record<InputKey, string> = {
  level: '레벨',
  arcane: '아케인포스',
  authentic: '어센틱포스'
}

const INPUT_COLOR: Record<InputKey, string> = {
  level: 'text-gray-500 dark:text-gray-400',
  arcane: 'text-violet-600 dark:text-violet-400',
  authentic: 'text-amber-600 dark:text-amber-400'
}

const CELL = 'px-3 py-2 text-right tabular-nums'

function toInputValue(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function readNumberInput(raw: string): number | null {
  if (raw.trim() === '') return null
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : null
}

function percentClassName(percent: number, max: number): string {
  if (percent >= max) {
    return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
  }
  if (percent >= 100) return 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
  return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
}

/** 최대 배율이면 초록, 100% 이상이면 회색, 100% 미만이면 빨강 */
function PercentBadge({
  percent,
  max
}: {
  percent: number | null
  max: number
}): React.JSX.Element {
  if (percent === null) return <span className="text-gray-400">-</span>
  return (
    <span
      className={cx(
        'rounded-md px-1.5 py-0.5 text-xs font-bold tabular-nums',
        percentClassName(percent, max)
      )}
    >
      {percent}%
    </span>
  )
}

function forceGapText(type: ForceType, owned: number, required: number): string {
  if (type === 'arcane') return `${Math.floor((owned * 100) / required)}%`
  const diff = owned - required
  return diff > 0 ? `+${diff}` : String(diff)
}

function PhaseRow({
  type,
  phase,
  owned,
  characterLevel
}: {
  type: ForceType
  phase: BossForcePhase
  owned: number | null
  characterLevel: number | null
}): React.JSX.Element {
  const forcePercent = owned === null ? null : forceDamagePercent(type, owned, phase.required)
  const levelPercent =
    characterLevel === null ? null : levelDamagePercent(characterLevel, phase.level)
  const finalPercent =
    forcePercent === null || levelPercent === null
      ? null
      : combinedDamagePercent(forcePercent, levelPercent)
  const next = owned === null ? null : nextForceTier(type, owned, phase.required)
  const forceMax = forceMaxDamagePercent(type)

  return (
    <>
      <td className="px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
        {phase.label}
      </td>
      <td className={cx(CELL, 'text-gray-800 dark:text-gray-100')}>{phase.level}</td>
      <td className={cx(CELL, 'text-gray-800 dark:text-gray-100')}>{phase.required}</td>
      <td className={cx(CELL, 'text-gray-500 dark:text-gray-400')}>
        {owned === null ? '-' : forceGapText(type, owned, phase.required)}
      </td>
      <td className={CELL}>
        <PercentBadge percent={forcePercent} max={forceMax} />
      </td>
      <td className={CELL}>
        <PercentBadge percent={levelPercent} max={LEVEL_MAX_DAMAGE_PERCENT} />
      </td>
      <td className={CELL}>
        <PercentBadge
          percent={finalPercent}
          max={combinedDamagePercent(forceMax, LEVEL_MAX_DAMAGE_PERCENT)}
        />
      </td>
      <td className={cx(CELL, 'text-xs text-gray-500 dark:text-gray-400')}>
        {owned === null ? '-' : next ? `+${next.needed} → ${next.damage}%` : '최대'}
      </td>
    </>
  )
}

/** 보스 한 난이도 — 페이즈마다 한 줄, 보스 칸은 페이즈 줄을 묶는다 */
function ForceRows({
  row,
  owned,
  characterLevel
}: {
  row: BossForceRequirement
  owned: number | null
  characterLevel: number | null
}): React.JSX.Element {
  const lastIndex = row.phases.length - 1
  return (
    <>
      {row.phases.map((phase, index) => (
        <tr
          key={phase.label ?? 'all'}
          data-boss-force-row={`${row.name}__${row.difficulty}`}
          className={
            index === lastIndex
              ? 'border-b border-gray-100 last:border-0 dark:border-gray-700/70'
              : undefined
          }
        >
          {index === 0 && (
            <td rowSpan={row.phases.length} className="px-4 py-2 align-middle">
              <BossLabel name={row.name} difficulty={row.difficulty} />
            </td>
          )}
          <PhaseRow type={row.type} phase={phase} owned={owned} characterLevel={characterLevel} />
        </tr>
      ))}
    </>
  )
}

type SortState = { key: BossForceSortKey; direction: SortDirection } | null

/** 누를 때마다 오름차순 → 내림차순 → 원래 순서 */
function nextSort(current: SortState, key: BossForceSortKey): SortState {
  if (current?.key !== key) return { key, direction: 'asc' }
  return current.direction === 'asc' ? { key, direction: 'desc' } : null
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort
}: {
  label: string
  sortKey: BossForceSortKey
  sort: SortState
  onSort: (key: BossForceSortKey) => void
}): React.JSX.Element {
  const active = sort?.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown
  return (
    <th
      className="px-3 py-3 text-right font-semibold"
      aria-sort={!active ? 'none' : sort.direction === 'asc' ? 'ascending' : 'descending'}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cx(
          'inline-flex items-center gap-1 transition hover:text-gray-800 dark:hover:text-gray-200',
          active && 'text-violet-600 dark:text-violet-400'
        )}
      >
        {label}
        <Icon size={12} className={active ? undefined : 'opacity-40'} />
      </button>
    </th>
  )
}

function ForceTable({
  type,
  rows,
  owned,
  characterLevel,
  sort,
  onSort
}: {
  type: ForceType
  rows: BossForceRequirement[]
  owned: number | null
  characterLevel: number | null
  sort: SortState
  onSort: (key: BossForceSortKey) => void
}): React.JSX.Element | null {
  const sortedRows = useMemo(
    () => sortBossForceRows(rows, sort, owned, characterLevel),
    [rows, sort, owned, characterLevel]
  )
  if (rows.length === 0) return null
  const header = (label: string, sortKey: BossForceSortKey): React.JSX.Element => (
    <SortHeader label={label} sortKey={sortKey} sort={sort} onSort={onSort} />
  )
  return (
    <section data-boss-force-table={type}>
      <h3 className={cx('mb-2 text-sm font-bold', INPUT_COLOR[type])}>{INPUT_LABEL[type]}</h3>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <table className="w-full whitespace-nowrap text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
              <th className="px-4 py-3 text-left font-semibold">보스</th>
              <th className="px-3 py-3 text-left font-semibold">페이즈</th>
              {header('보스 레벨', 'level')}
              {header('요구 포스', 'required')}
              <th className="px-3 py-3 text-right font-semibold">
                {type === 'arcane' ? '비율' : '차이'}
              </th>
              {header('포스 배율', 'force')}
              {header('레벨 배율', 'levelRate')}
              {header('최종 피해', 'final')}
              <th className="px-3 py-3 text-right font-semibold">다음 포스 단계</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => (
              <ForceRows
                key={`${row.name}__${row.difficulty}`}
                row={row}
                owned={owned}
                characterLevel={characterLevel}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/**
 * 보스 요구 포스 — 고른 캐릭터의 레벨·아케인포스·어센틱포스로
 * 보스별 포스 배율 × 레벨 배율 = 최종 피해(%)와 다음 포스 단계까지 필요한 포스
 */
export default function BossForceTab(): React.JSX.Element {
  const allCharacters = useCharacterStore((state) => state.characters)
  const characters = useMemo(() => allCharacters.filter((c) => !!c.ocid), [allCharacters])
  const apiKeyMissing = useApiKeyMissing()
  const [selectedId, setSelectedId] = useState('')
  const [inputs, setInputs] = useState<InputValues>(EMPTY_INPUTS)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 캐릭터를 바꾼 뒤 늦게 온 응답이 화면을 덮지 않게 한다
  const requestIdRef = useRef(0)

  const selected = characters.find((c) => c.id === selectedId) ?? characters[0] ?? null

  const applyStat = useCallback((stat: CharacterStatResponse | null | undefined): boolean => {
    const parsed = parseForceFromStat(stat)
    if (parsed.arcane === null && parsed.authentic === null) return false
    setInputs((prev) => ({
      ...prev,
      arcane: toInputValue(parsed.arcane),
      authentic: toInputValue(parsed.authentic)
    }))
    return true
  }, [])

  const fetchForce = useCallback(async () => {
    if (!selected?.ocid || apiKeyMissing) return
    const requestId = ++requestIdRef.current
    setLoading(true)
    setError(null)
    try {
      const stat = (await nexonApi.getCharacterStat(selected.ocid)) as CharacterStatResponse
      if (requestId !== requestIdRef.current) return
      if (!applyStat(stat)) setError('포스 정보를 받지 못했습니다')
    } catch (errorValue: unknown) {
      if (requestId !== requestIdRef.current) return
      setError(userErrorMessage(errorValue, '포스 정보를 불러오지 못했습니다.'))
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [selected, apiKeyMissing, applyStat])

  // 캐릭터를 고르면 레벨은 등록 정보에서, 포스는 마지막 스펙 조회 결과(캐시)부터 보여 주고 없으면 한 번 조회한다
  const selectedKey = selected?.id ?? null
  useEffect(() => {
    if (!selected) return
    const requestId = ++requestIdRef.current
    setInputs({ ...EMPTY_INPUTS, level: toInputValue(selected.level) })
    setError(null)
    setLoading(false)
    void loadCachedSpecData(selected).then((cached) => {
      if (requestId !== requestIdRef.current) return
      if (!applyStat(cached?.specData.stat)) void fetchForce()
    })
    // 캐릭터가 바뀔 때만 다시 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey])

  const rowsByType = useMemo(() => {
    const rows = getBossForceRows(new Set(BOSS_MAP.keys()))
    return {
      arcane: rows.filter((row) => row.type === 'arcane'),
      authentic: rows.filter((row) => row.type === 'authentic')
    }
  }, [])
  // 두 표가 같은 정렬을 쓴다
  const [sort, setSort] = useState<SortState>(null)
  const handleSort = useCallback((key: BossForceSortKey) => {
    setSort((current) => nextSort(current, key))
  }, [])
  const characterLevel = readNumberInput(inputs.level)
  const arcane = readNumberInput(inputs.arcane)
  const authentic = readNumberInput(inputs.authentic)

  if (characters.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
        등록된 캐릭터가 없습니다
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <CharacterSelect
          characters={characters}
          selectedId={selected?.id ?? ''}
          onChange={setSelectedId}
          align="left"
        />
        {(['level', 'arcane', 'authentic'] as const).map((key) => (
          <label key={key} className="flex flex-col gap-1">
            <span className={cx('text-[11px] font-semibold', INPUT_COLOR[key])}>
              {INPUT_LABEL[key]}
            </span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              value={inputs[key]}
              onChange={(event) => setInputs((prev) => ({ ...prev, [key]: event.target.value }))}
              aria-label={INPUT_LABEL[key]}
              className={cx(
                'h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-sm font-semibold tabular-nums text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100',
                key === 'level' ? 'w-20' : 'w-28'
              )}
            />
          </label>
        ))}
        <button
          type="button"
          onClick={() => void fetchForce()}
          disabled={loading || apiKeyMissing || !selected?.ocid}
          title={apiKeyMissing ? 'API 키 없음' : '넥슨에서 포스 다시 조회'}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-gray-100 px-3 text-xs font-semibold text-gray-600 transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
          새로고침
        </button>
        {error && <p className="w-full text-xs text-red-500 dark:text-red-400">{error}</p>}
      </div>

      {(['arcane', 'authentic'] as const).map((type) => (
        <ForceTable
          key={type}
          type={type}
          rows={rowsByType[type]}
          owned={type === 'arcane' ? arcane : authentic}
          characterLevel={characterLevel}
          sort={sort}
          onSort={handleSort}
        />
      ))}

      <NexonAttribution />
    </div>
  )
}
