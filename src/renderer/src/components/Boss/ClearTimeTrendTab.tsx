import React, { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import type { Difficulty } from '@shared/types'
import {
  DIFFICULTY_FILL,
  DIFFICULTY_FILL_BORDER,
  DIFFICULTY_TEXT_SHADOW,
  FilterTabs,
  cx
} from '../../design-system'
import { useCharacterStore } from '../../stores/characterStore'
import { useNotesStore } from '../../stores/notesStore'
import { formatClearTime, getBossSelectGroups } from '../../utils/bossClearTime'
import { formatCharacterLabel } from '../../utils/characterMeta'
import {
  buildClearTimeSeries,
  clearTimeBossOptions,
  clearTimeCountsByBossName,
  clearTimeScopeOptions,
  resolveClearTimeScope,
  resolveClearTimeSelection,
  type ClearTimeScopeOption
} from '../../utils/bossPage'
import BossIconSelect from '../Notes/BossIconSelect'

/** 차트는 감싼 칸을 꽉 채운다 */
const CHART_SIZE = { width: '100%', height: '100%' }
const LINE_COLORS = [
  'var(--color-violet-400)',
  'var(--color-sky-400)',
  'var(--color-emerald-400)',
  'var(--color-amber-400)',
  'var(--color-rose-400)',
  'var(--color-cyan-400)'
]

/** 세로축 '22:37' (분:초) */
function axisClearTime(value: number): string {
  const total = Math.max(0, Math.round(value))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** '2026-11-27' → '11/27' */
function shortDate(date: string): string {
  const [, month, day] = date.split('-')
  return `${Number(month)}/${Number(day)}`
}

function formatPartySize(size: number): string {
  return size === 1 ? '솔격' : `${size}인`
}

/** 클리어 타임 추이 — 보스·인원(또는 보스 파티)을 고르면 캐릭터마다 날짜별 클리어 시간 선 그래프 */
export default function ClearTimeTrendTab({
  onOpenClearTimes
}: {
  onOpenClearTimes: () => void
}): React.JSX.Element {
  const records = useNotesStore((state) => state.data.bossClearTimes)
  const bossParties = useNotesStore((state) => state.data.bossParties)
  const registeredCharacters = useCharacterStore((state) => state.characters)
  const options = useMemo(() => clearTimeBossOptions(records), [records])
  const countsByBossName = useMemo(() => clearTimeCountsByBossName(options), [options])
  const bossGroups = useMemo(() => getBossSelectGroups(), [])
  const [pickedBossName, setPickedBossName] = useState<string | null>(null)
  const [pickedDifficulty, setPickedDifficulty] = useState<Difficulty | null>(null)
  /** 고른 인원·파티 (`size:<n>`·`party:<id>`). 다른 보스에 없으면 그 보스에서 기록이 많은 것 */
  const [pickedScope, setPickedScope] = useState<string | null>(null)
  const selected = resolveClearTimeSelection(options, pickedBossName, pickedDifficulty)
  const scopeOptions = useMemo(
    () => (selected ? clearTimeScopeOptions(records, selected.bossKey) : []),
    [records, selected]
  )
  const scope = resolveClearTimeScope(scopeOptions, pickedScope)
  const series = useMemo(
    () => (selected ? buildClearTimeSeries(records, selected.bossKey, scope) : null),
    [records, selected, scope]
  )
  const partyTitleById = useMemo(
    () => new Map(bossParties.map((party) => [party.id, party.title])),
    [bossParties]
  )
  /** 인원 탭 글자: 파티는 지금 파티 이름(지웠으면 기록에 남은 이름)과 인원 */
  const scopeLabel = (option: ClearTimeScopeOption): string =>
    option.partyId
      ? `${partyTitleById.get(option.partyId) ?? option.partyTitle ?? '삭제된 파티'} · ${formatPartySize(option.partySize)}`
      : formatPartySize(option.partySize)
  const selectedGroup = bossGroups.find((group) => group.bossName === selected?.bossName)
  const recordedKeys = useMemo(() => new Set(options.map((option) => option.bossKey)), [options])
  /** 선 이름 `월드 │ 이름` — 기록에 월드가 없으면 캐릭터의 지금 월드 */
  const characterLabel = (id: unknown): string => {
    const character = series?.characters.find((item) => item.id === id)
    if (!character) return String(id)
    return formatCharacterLabel(
      character.name,
      character.worldName ?? registeredCharacters.find((item) => item.id === id)?.worldName
    )
  }

  if (!series || !selected) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-sm text-gray-500 dark:text-gray-400">
        클리어 타임 기록이 없습니다
        <button
          type="button"
          onClick={onOpenClearTimes}
          className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-500"
        >
          클리어 타임 기록하기
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex w-full shrink-0 flex-col gap-1.5 sm:w-52">
          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">보스</span>
          <BossIconSelect
            groups={bossGroups}
            selectedBossName={selected.bossName}
            onChange={(bossName) => {
              setPickedBossName(bossName)
              setPickedDifficulty(null)
            }}
            countsByBossName={countsByBossName}
            isDisabled={(bossName) => !countsByBossName.has(bossName)}
            size="md"
            align="left"
            widthClassName="w-full"
          />
        </div>
        {selectedGroup && (
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
              난이도
            </span>
            <div className="flex min-h-[54px] flex-wrap items-center gap-1.5 px-[3px]">
              {selectedGroup.difficulties.map((option) => {
                const active = option.bossKey === selected.bossKey
                const recorded = recordedKeys.has(option.bossKey)
                return (
                  <button
                    key={option.bossKey}
                    type="button"
                    disabled={!recorded}
                    onClick={() => {
                      setPickedBossName(selected.bossName)
                      setPickedDifficulty(option.difficulty)
                    }}
                    style={{ textShadow: DIFFICULTY_TEXT_SHADOW[option.difficulty] }}
                    className={cx(
                      'inline-flex items-center justify-center rounded-lg border-2 px-2.5 py-1.5 text-xs leading-none font-bold transition',
                      DIFFICULTY_FILL[option.difficulty],
                      DIFFICULTY_FILL_BORDER[option.difficulty],
                      active
                        ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-gray-800'
                        : recorded
                          ? 'cursor-pointer opacity-45 hover:opacity-85'
                          : 'cursor-not-allowed opacity-15 grayscale'
                    )}
                  >
                    {option.difficulty}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {scope && scopeOptions.length > 0 && (
        <div className="flex flex-col gap-1.5" data-clear-time-scope>
          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">인원</span>
          <FilterTabs
            size="sm"
            options={scopeOptions.map((option) => ({
              value: option.scope,
              label: (
                <>
                  {scopeLabel(option)}
                  <span className="ml-1 text-[10px] font-medium opacity-60 tabular-nums">
                    {option.count}
                  </span>
                </>
              )
            }))}
            value={scope}
            onChange={setPickedScope}
            aria-label="클리어 타임 인원"
          />
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="h-[320px]">
          <LineChart
            responsive
            style={CHART_SIZE}
            data={series.points}
            margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
          >
            <CartesianGrid stroke="var(--color-gray-500)" strokeOpacity={0.15} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={shortDate}
              padding={{ left: 28, right: 28 }}
              tick={{ fontSize: 11, fill: 'var(--color-gray-400)' }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              width={48}
              reversed
              allowDecimals={false}
              tickFormatter={axisClearTime}
              tick={{ fontSize: 11, fill: 'var(--color-gray-400)' }}
              tickLine={false}
              axisLine={false}
              domain={['dataMin - 10', 'dataMax + 10']}
            />
            <Tooltip
              formatter={(value, name) => [
                typeof value === 'number' ? formatClearTime(value) : String(value),
                characterLabel(name)
              ]}
              labelFormatter={(label) => String(label)}
              contentStyle={{
                borderRadius: 12,
                fontSize: 12,
                backgroundColor: '#111827',
                border: '1px solid #374151',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)'
              }}
              labelStyle={{ color: '#d1d5db', marginBottom: 4 }}
            />
            {series.characters.length > 1 && (
              <Legend formatter={characterLabel} wrapperStyle={{ fontSize: 12 }} />
            )}
            {series.characters.map((character, index) => (
              <Line
                key={character.id}
                type="monotone"
                dataKey={character.id}
                stroke={LINE_COLORS[index % LINE_COLORS.length]}
                strokeWidth={2.5}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
            ))}
          </LineChart>
        </div>
      </div>
    </div>
  )
}
