// [SOLID 리팩터링] S, D 원칙 적용: CharacterHistoryCharts 컴포넌트는 렌더링만 담당하고 계산 책임은 utils로 분리
import React, { useMemo, useState } from 'react'
import { ChevronUp, TrendingUp } from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps
} from 'recharts'
import {
  buildCharacterHistoryPrediction,
  buildExpHistoryPoints,
  buildHistoryAxis,
  buildHistoryDateTicks,
  formatCombatPowerAxisValue,
  formatCombatPowerCompact,
  historyChange,
  normalizeCharacterHistory,
  pickLevelMarks,
  shouldShowHistoryYear,
  toKstDateKey,
  type CharacterHistoryRecord
} from '../../utils/characterHistory'
import { runningPeak } from '../../utils/peakCombatPower'
import { Button, cx } from '../../design-system'
import type { CharacterPeakCombatPower } from '@shared/types'

interface Props {
  history: CharacterHistoryRecord[]
  /** 역대 최고 전투력 (캐릭터에 저장된 값) */
  peakCombatPower?: CharacterPeakCombatPower | null
}

/** 세로축 폭 — 모든 차트를 같게 두어 날짜 칸이 위아래로 맞는다 */
const HISTORY_AXIS_WIDTH = 76
/** 차트는 감싼 칸(h-[...])을 꽉 채운다 — ResponsiveContainer는 첫 렌더에 크기 -1 경고를 띄운다 */
const CHART_SIZE = { width: '100%', height: '100%' }
const MAX_CHARACTER_LEVEL = 350
const EXP_TICKS = [0, 25, 50, 75, 100]

/** 지표별 색 (경험치는 레벨이 바뀔 때마다 두 색을 번갈아 쓴다) */
const COLORS = {
  exp: ['var(--color-cyan-400)', 'var(--color-indigo-400)'],
  level: 'var(--color-violet-400)',
  combat: 'var(--color-amber-400)',
  combatPeak: 'var(--color-rose-400)',
  union: 'var(--color-emerald-400)',
  artifact: 'var(--color-fuchsia-400)'
} as const

type ChartPoint = ReturnType<
  typeof buildExpHistoryPoints<
    ReturnType<typeof normalizeCharacterHistory<CharacterHistoryRecord>>[number]
  >
>[number] & {
  /** 기간 첫날부터 그날까지의 최고 전투력 (전투력 성장 기록 차트) */
  combatPeak: number | null
}

/** 막대 모양 props (recharts가 그 점의 값을 함께 넘긴다) */
type BarShapeProps = React.ComponentProps<typeof Rectangle> & { level?: number }

/** 가로축 눈금 props (값은 KST 날짜 YYYY-MM-DD) */
interface DateTickProps {
  x?: number | string
  y?: number | string
  payload?: { value?: string }
}

/** 가로축 날짜 눈금: 월/일, yearTicks에 든 눈금은 아래에 연도 */
function createDateTick(color: string, yearTicks: ReadonlySet<string>) {
  return function DateTick({ x, y, payload }: DateTickProps): React.JSX.Element {
    const value = String(payload?.value ?? '')
    const [year = '', month = '', day = ''] = value.split('-')
    const yearShown = yearTicks.has(value)
    return (
      <g transform={`translate(${Number(x)},${Number(y)})`}>
        <text dy={12} textAnchor="middle" fontSize={11} fill={color}>
          {`${Number(month)}/${Number(day)}`}
        </text>
        {yearShown && (
          <text dy={26} textAnchor="middle" fontSize={10} fontWeight={700} fill={color}>
            {year}
          </text>
        )}
      </g>
    )
  }
}

function formatSigned(value: number, format: (value: number) => string): string {
  if (value === 0) return '±0'
  return `${value > 0 ? '+' : '-'}${format(Math.abs(value))}`
}

function HistoryCard({
  title,
  latest,
  change,
  meta,
  children
}: {
  title: string
  /** 기간 중 마지막 값 */
  latest?: string
  /** 기간 중 변화 (부호 포함 문구) */
  change?: { text: string; positive: boolean; zero: boolean }
  /** 제목 아래 작은 글자 */
  meta?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:shadow-[0_18px_40px_rgba(7,12,20,0.22)]">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          {meta && (
            <p className="mt-0.5 text-xs text-gray-500 tabular-nums dark:text-gray-400">{meta}</p>
          )}
        </div>
        {latest && (
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-lg font-bold text-slate-900 dark:text-white">{latest}</span>
            {change && (
              <span
                className={cx(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  change.zero
                    ? 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
                    : change.positive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                )}
              >
                {change.text}
              </span>
            )}
          </div>
        )}
      </div>
      {children}
    </div>
  )
}

/** 툴팁 한 줄 */
interface TooltipRow {
  label: string
  value: string
  color?: string
}

/** 날짜 + 지표 줄들 (지표마다 rows를 만든다) */
function HistoryTooltip({
  active,
  payload,
  rows
}: Pick<TooltipContentProps<number, string>, 'active' | 'payload'> & {
  rows: (point: ChartPoint) => TooltipRow[]
}): React.JSX.Element | null {
  const point = payload?.[0]?.payload as ChartPoint | undefined
  if (!active || !point) return null
  return (
    <div className="min-w-[150px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-gray-900">
      <p className="mb-1 font-semibold text-gray-500 dark:text-gray-400">{point.fullDateLabel}</p>
      {rows(point).map((row) => (
        <p key={row.label} className="flex items-center justify-between gap-4 tabular-nums">
          <span className="flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            {row.color && (
              <span className="h-2 w-2 rounded-full" style={{ background: row.color }} />
            )}
            {row.label}
          </span>
          <span className="font-semibold text-slate-800 dark:text-slate-100">{row.value}</span>
        </p>
      ))}
    </div>
  )
}

export default function CharacterHistoryCharts({
  history,
  peakCombatPower
}: Props): React.JSX.Element {
  const isDarkMode =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  const chartGridColor = isDarkMode ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)'
  const axisColor = isDarkMode ? 'rgba(255,255,255,0.5)' : 'rgba(71,85,105,0.8)'
  const cursorColor = isDarkMode ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)'
  const labelColor = isDarkMode ? 'rgba(255,255,255,0.75)' : 'rgba(51,65,85,0.9)'

  const points = useMemo((): ChartPoint[] => {
    const base = buildExpHistoryPoints(normalizeCharacterHistory(history))
    const peaks = runningPeak(base.map((item) => item.combatPower))
    return base.map((item, index) => ({ ...item, combatPeak: peaks[index] }))
  }, [history])
  const prediction = useMemo(() => buildCharacterHistoryPrediction(points), [points])
  const [showCombatGrowth, setShowCombatGrowth] = useState(false)

  // 레벨은 만렙 350을 넘지 않게, 1·5·10·50·100 단위 눈금
  const levelAxis = useMemo(
    () =>
      buildHistoryAxis(
        points.map((item) => item.level),
        { minStep: 1, fallback: [0, MAX_CHARACTER_LEVEL], ceiling: MAX_CHARACTER_LEVEL }
      ),
    [points]
  )
  const unionValues = useMemo(
    () => points.map((item) => item.unionLevel).filter((value): value is number => value != null),
    [points]
  )
  // 유니온은 10·50·100·500(등급 경계) 단위 눈금
  const unionAxis = useMemo(
    () => buildHistoryAxis(unionValues, { minStep: 10, fallback: [0, 10000] }),
    [unionValues]
  )
  // 아티팩트 레벨은 1·5·10 단위 눈금
  const artifactAxis = useMemo(
    () =>
      buildHistoryAxis(
        points.map((item) => item.artifactLevel).filter((value): value is number => value != null),
        { minStep: 1, fallback: [0, 60] }
      ),
    [points]
  )
  const combatValues = useMemo(
    () =>
      points
        .map((item) => item.combatPower)
        .filter((value): value is number => value != null && value > 0),
    [points]
  )
  // 전투력은 1천만 · 5천만 · 1억 · 5억 … 단위 눈금
  const combatAxis = useMemo(
    () => buildHistoryAxis(combatValues, { minStep: 10_000_000, fallback: [0, 100_000_000] }),
    [combatValues]
  )
  const combatPeakAxis = useMemo(
    () =>
      buildHistoryAxis(
        points.map((item) => item.combatPeak).filter((value): value is number => value != null),
        { minStep: 10_000_000, fallback: [0, 100_000_000] }
      ),
    [points]
  )

  if (points.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-gray-400 dark:bg-gray-800">
        <p className="text-sm">선택한 기간에 표시할 히스토리 데이터가 없습니다.</p>
      </div>
    )
  }

  // 레벨 구간마다 막대 색을 번갈아 쓴다 (기간의 첫 레벨이 첫 색)
  const firstLevel = points[0].level
  const expColor = (level: number): string => COLORS.exp[Math.abs(level - firstLevel) % 2]
  const latestExp = [...points].reverse().find((item) => item.expRate != null)
  const levelChange = historyChange(points.map((item) => item.level))
  const combatChange = historyChange(points.map((item) => item.combatPower))
  const unionChange = historyChange(points.map((item) => item.unionLevel))
  const artifactChange = historyChange(points.map((item) => item.artifactLevel))
  const changeChip = (
    change: number,
    format: (value: number) => string
  ): { text: string; positive: boolean; zero: boolean } => ({
    text: formatSigned(change, format),
    positive: change > 0,
    zero: change === 0
  })

  // 기간에 올해가 아닌 날이 있으면 날짜 아래에 연도를 적는다 (예: 2025)
  const showYear = shouldShowHistoryYear(
    points.map((item) => item.dateKey),
    toKstDateKey(new Date().toISOString())
  )
  const dateKeys = points.map((item) => item.dateKey)
  /** 눈금을 데이터로 정해 둔 가로축 (넓은 경험치 차트는 10칸, 나머지는 6칸까지) */
  const renderXAxis = (maxTicks: number): React.JSX.Element => {
    const { ticks, yearTicks } = buildHistoryDateTicks(dateKeys, maxTicks, showYear)
    return (
      <XAxis
        dataKey="dateKey"
        ticks={ticks}
        interval={0}
        tick={createDateTick(axisColor, yearTicks)}
        axisLine={false}
        tickLine={false}
        height={showYear ? 40 : 28}
      />
    )
  }
  // 레벨이 바뀐 곳에 점선과 레벨 (기간이 길면 글자가 겹치지 않게 일부만)
  const levelMarks = pickLevelMarks(points, Math.max(1, Math.round(points.length / 12)))
  const yAxisStyle = {
    tick: { fill: axisColor, fontSize: 11 },
    axisLine: false,
    tickLine: false,
    width: HISTORY_AXIS_WIDTH,
    interval: 0 as const
  }
  const grid = <CartesianGrid vertical={false} stroke={chartGridColor} />
  // 오른쪽은 마지막 날짜 글자가 잘리지 않게 띄운다
  const chartMargin = { top: 20, right: 20, bottom: 0, left: 0 }

  return (
    <div className="space-y-4">
      <HistoryCard
        title="경험치 히스토리"
        latest={latestExp ? `Lv.${latestExp.level} · ${latestExp.expRate!.toFixed(3)}%` : undefined}
        meta={
          prediction
            ? `하루 평균 +${prediction.avgGain.toFixed(3)}% · 레벨업 예상 ${
                prediction.expectedDate?.toLocaleDateString('ko-KR') ?? '-'
              }`
            : undefined
        }
      >
        <div className="h-[250px]">
          <BarChart responsive style={CHART_SIZE} data={points} margin={chartMargin}>
            {grid}
            {renderXAxis(10)}
            <YAxis
              {...yAxisStyle}
              domain={[0, 100]}
              ticks={EXP_TICKS}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip
              cursor={{ fill: cursorColor }}
              content={(props) => (
                <HistoryTooltip
                  {...props}
                  rows={(point) => [
                    { label: '레벨', value: `Lv.${point.level}`, color: expColor(point.level) },
                    {
                      label: '경험치',
                      value: point.expRate == null ? '-' : `${point.expRate.toFixed(3)}%`
                    },
                    ...(point.expGain != null
                      ? [
                          {
                            label: '전 기록 대비',
                            value: formatSigned(point.expGain, (v) => `${v.toFixed(3)}%`)
                          }
                        ]
                      : [])
                  ]}
                />
              )}
            />
            <Bar
              dataKey="expRate"
              radius={[6, 6, 0, 0]}
              maxBarSize={28}
              shape={(props: BarShapeProps) => (
                <Rectangle {...props} fill={expColor(Number(props.level))} />
              )}
            />
            {levelMarks.map((point) => (
              <ReferenceLine
                key={point.dateKey}
                x={point.dateKey}
                stroke={labelColor}
                strokeOpacity={0.35}
                strokeDasharray="3 3"
                label={{
                  value: `Lv.${point.level}`,
                  position: 'top',
                  fill: labelColor,
                  fontSize: 11,
                  fontWeight: 700
                }}
              />
            ))}
          </BarChart>
        </div>
      </HistoryCard>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <HistoryCard
          title="레벨 히스토리"
          latest={levelChange ? `Lv.${levelChange.latest}` : undefined}
          change={levelChange ? changeChip(levelChange.change, String) : undefined}
        >
          <div className="h-[210px]">
            <LineChart responsive style={CHART_SIZE} data={points} margin={chartMargin}>
              {grid}
              {renderXAxis(6)}
              <YAxis
                {...yAxisStyle}
                allowDecimals={false}
                domain={levelAxis.domain}
                ticks={levelAxis.ticks}
                tickFormatter={(value) => `Lv.${value}`}
              />
              <Tooltip
                cursor={{ stroke: chartGridColor }}
                content={(props) => (
                  <HistoryTooltip
                    {...props}
                    rows={(point) => [
                      { label: '레벨', value: `Lv.${point.level}`, color: COLORS.level }
                    ]}
                  />
                )}
              />
              <Line
                type="stepAfter"
                dataKey="level"
                stroke={COLORS.level}
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </div>
        </HistoryCard>

        <HistoryCard
          title="전투력 히스토리"
          latest={combatChange ? formatCombatPowerCompact(combatChange.latest) : undefined}
          change={
            combatChange ? changeChip(combatChange.change, formatCombatPowerCompact) : undefined
          }
          meta={
            peakCombatPower
              ? `역대 최고 ${formatCombatPowerCompact(peakCombatPower.value)} · ${peakCombatPower.dateKey}`
              : undefined
          }
        >
          <div className="h-[210px]">
            <AreaChart responsive style={CHART_SIZE} data={points} margin={chartMargin}>
              <defs>
                <linearGradient id="history-combat-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS.combat} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={COLORS.combat} stopOpacity={0} />
                </linearGradient>
              </defs>
              {grid}
              {renderXAxis(6)}
              <YAxis
                {...yAxisStyle}
                domain={combatAxis.domain}
                ticks={combatAxis.ticks}
                tickFormatter={(value) => formatCombatPowerAxisValue(Number(value))}
              />
              <Tooltip
                cursor={{ stroke: chartGridColor }}
                content={(props) => (
                  <HistoryTooltip
                    {...props}
                    rows={(point) => [
                      {
                        label: '전투력',
                        value:
                          point.combatPower == null
                            ? '-'
                            : formatCombatPowerCompact(point.combatPower),
                        color: COLORS.combat
                      }
                    ]}
                  />
                )}
              />
              <Area
                type="monotone"
                dataKey="combatPower"
                stroke={COLORS.combat}
                strokeWidth={2.5}
                fill="url(#history-combat-fill)"
                dot={false}
                activeDot={{ r: 5 }}
                connectNulls
              />
            </AreaChart>
          </div>
          <div className="mt-2 flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              icon={showCombatGrowth ? ChevronUp : TrendingUp}
              aria-expanded={showCombatGrowth}
              onClick={() => setShowCombatGrowth((value) => !value)}
            >
              {showCombatGrowth ? '전투력 성장 기록 접기' : '전투력 성장 기록 보기'}
            </Button>
          </div>
          {showCombatGrowth && (
            <div className="mt-2 border-t border-gray-100 pt-3 dark:border-gray-700/60">
              <p className="mb-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                기간 최고 전투력
              </p>
              <div className="h-[210px]">
                <AreaChart responsive style={CHART_SIZE} data={points} margin={chartMargin}>
                  <defs>
                    <linearGradient id="history-combat-peak-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={COLORS.combatPeak} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={COLORS.combatPeak} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  {grid}
                  {renderXAxis(6)}
                  <YAxis
                    {...yAxisStyle}
                    domain={combatPeakAxis.domain}
                    ticks={combatPeakAxis.ticks}
                    tickFormatter={(value) => formatCombatPowerAxisValue(Number(value))}
                  />
                  <Tooltip
                    cursor={{ stroke: chartGridColor }}
                    content={(props) => (
                      <HistoryTooltip
                        {...props}
                        rows={(point) => [
                          {
                            label: '최고 전투력',
                            value:
                              point.combatPeak == null
                                ? '-'
                                : formatCombatPowerCompact(point.combatPeak),
                            color: COLORS.combatPeak
                          },
                          {
                            label: '전투력',
                            value:
                              point.combatPower == null
                                ? '-'
                                : formatCombatPowerCompact(point.combatPower),
                            color: COLORS.combat
                          }
                        ]}
                      />
                    )}
                  />
                  <Area
                    type="stepAfter"
                    dataKey="combatPeak"
                    stroke={COLORS.combatPeak}
                    strokeWidth={2.5}
                    fill="url(#history-combat-peak-fill)"
                    dot={false}
                    activeDot={{ r: 5 }}
                    connectNulls
                  />
                </AreaChart>
              </div>
            </div>
          )}
        </HistoryCard>

        <HistoryCard
          title="유니온 히스토리"
          latest={unionChange ? unionChange.latest.toLocaleString() : undefined}
          change={
            unionChange ? changeChip(unionChange.change, (v) => v.toLocaleString()) : undefined
          }
        >
          <div className="h-[210px]">
            <AreaChart responsive style={CHART_SIZE} data={points} margin={chartMargin}>
              <defs>
                <linearGradient id="history-union-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLORS.union} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={COLORS.union} stopOpacity={0} />
                </linearGradient>
              </defs>
              {grid}
              {renderXAxis(6)}
              <YAxis
                {...yAxisStyle}
                domain={unionAxis.domain}
                ticks={unionAxis.ticks}
                tickFormatter={(value) => Number(value).toLocaleString()}
              />
              <Tooltip
                cursor={{ stroke: chartGridColor }}
                content={(props) => (
                  <HistoryTooltip
                    {...props}
                    rows={(point) => [
                      {
                        label: '유니온',
                        value: point.unionLevel == null ? '-' : point.unionLevel.toLocaleString(),
                        color: COLORS.union
                      }
                    ]}
                  />
                )}
              />
              <Area
                type="monotone"
                dataKey="unionLevel"
                stroke={COLORS.union}
                strokeWidth={2.5}
                fill="url(#history-union-fill)"
                dot={false}
                activeDot={{ r: 5 }}
                connectNulls
              />
            </AreaChart>
          </div>
        </HistoryCard>

        <HistoryCard
          title="아티팩트 히스토리"
          latest={artifactChange ? `Lv.${artifactChange.latest}` : undefined}
          change={artifactChange ? changeChip(artifactChange.change, String) : undefined}
        >
          <div className="h-[210px]">
            <LineChart responsive style={CHART_SIZE} data={points} margin={chartMargin}>
              {grid}
              {renderXAxis(6)}
              <YAxis
                {...yAxisStyle}
                domain={artifactAxis.domain}
                ticks={artifactAxis.ticks}
                tickFormatter={(value) => `Lv.${value}`}
              />
              <Tooltip
                cursor={{ stroke: chartGridColor }}
                content={(props) => (
                  <HistoryTooltip
                    {...props}
                    rows={(point) => [
                      {
                        label: '아티팩트',
                        value: point.artifactLevel == null ? '-' : `Lv.${point.artifactLevel}`,
                        color: COLORS.artifact
                      }
                    ]}
                  />
                )}
              />
              <Line
                type="stepAfter"
                dataKey="artifactLevel"
                stroke={COLORS.artifact}
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 5 }}
                connectNulls
              />
            </LineChart>
          </div>
        </HistoryCard>
      </div>
    </div>
  )
}
