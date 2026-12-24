import React, { useEffect, useMemo, useRef, useState } from 'react'
import type {
  Character,
  DropItem,
  DropRecord,
  WeeklyIncomeCharacterIncome,
  WeeklyIncomeDropItem,
  WeeklyIncomeRecord
} from '@shared/types'
import { isStorageIncomeExcluded, storageAmountLabel } from '@shared/dropStorage'
import { useShallow } from 'zustand/react/shallow'
import { useDropStore } from '../../stores/dropStore'
import { useCharacterStore } from '../../stores/characterStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { backupApi } from '../../services/bridge'
import { createIncomeShareImage } from '../../utils/incomeShareImage'
import { getDropImage } from '../../utils/dropItemImage'
import { formatMeso } from '../../utils/incomeCalculator'
import { buildIncomeChartAxis } from '../../utils/incomeChartAxis'
import { useElementWidth } from '../../hooks/useElementWidth'
import { resolveDisplayName } from '../../utils/nickname'
import { getCurrentWeekKey } from '../../utils/resetTracker'
import { useBossMap } from '../../hooks/useBossMap'
import { useWorldIncome, useWorldScope } from '../../hooks/useWorldScope'
import {
  collectScopedWeekClears,
  latestWorldByCharacter,
  scopeCharacters,
  scopeIncomeHistory,
  scopeRecords,
  summarizeScopedWeek
} from '../../utils/worldScope'
import {
  buildDropPartySummaryFromDetails,
  buildWeekDropDetails,
  type DropDetailItem
} from '../../utils/dropAnalytics'
import {
  buildIncomePageSummary,
  getMonthKey,
  getWeekKeyFromDate,
  monthLabelFull,
  monthListLabel,
  monthRangeLabel,
  weekDateSpanLabel,
  weekLabel,
  weekMonthNthLabel,
  weekRangeLabel,
  yearChangeMark,
  type BarData
} from '../../utils/incomePage'
import {
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ImageDown,
  Eye,
  EyeOff,
  Trophy
} from 'lucide-react'
import WeeklyScoreboard from '../WeeklyScoreboard'
import { toWeeklyCharacterIncomes } from '@shared/crystalIncome'
import PageHeader from '../Common/PageHeader'
import SharePreviewModal from '../Common/SharePreviewModal'
import Collapsible from '../Common/Collapsible'
import WorldIcon from '../Common/WorldIcon'
import { formatCharacterLabel } from '../../utils/characterMeta'
import { reportQuestAction } from '../../stores/progressStore'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

// 숫자 풀값 병기: "1.2억 (123,456,789)"
function fmtFull(v: number): React.JSX.Element {
  const short = formatMeso(v)
  if (v === 0) return <span>0</span>
  return (
    <span>
      {short}
      <span className="ml-1 text-[0.65em] font-normal opacity-60">({v.toLocaleString()})</span>
    </span>
  )
}

function shortDateLabel(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`
}

function getMonthWeekSpanLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number)
  if (!year || !month || Number.isNaN(year) || Number.isNaN(month)) {
    return ''
  }
  const firstDay = new Date(year, month - 1, 1)
  const lastDay = new Date(year, month, 0)
  if (Number.isNaN(firstDay.getTime()) || Number.isNaN(lastDay.getTime())) {
    return ''
  }

  const firstThursday = new Date(firstDay)
  let count = 0
  while (firstThursday.getDay() !== 4 && count < 7) {
    firstThursday.setDate(firstThursday.getDate() + 1)
    count++
  }

  const lastThursday = new Date(lastDay)
  count = 0
  while (lastThursday.getDay() !== 4 && count < 7) {
    lastThursday.setDate(lastThursday.getDate() - 1)
    count++
  }

  const lastWeekEnd = new Date(lastThursday)
  lastWeekEnd.setDate(lastWeekEnd.getDate() + 6)

  return `${shortDateLabel(firstThursday)} ~ ${shortDateLabel(lastWeekEnd)}`
}

/** 한 달에 속한 주차들의 드롭 상세를 모두 모은다 */
function buildDropDetailsFromMonth(
  monthWeekKeys: string[],
  incomeHistory: WeeklyIncomeRecord[],
  records: DropRecord[],
  items: DropItem[],
  characters: Character[]
): DropDetailItem[] {
  return monthWeekKeys.flatMap((weekKey) =>
    buildWeekDropDetails(
      weekKey,
      incomeHistory.find((record) => record.weekKey === weekKey),
      records,
      items,
      characters
    )
  )
}

function getWeekRangeMs(weekKey: string): { startMs: number; endMs: number } {
  const start = new Date(weekKey + 'T00:00:00+09:00')
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000)
  return { startMs: start.getTime(), endMs: end.getTime() }
}

function buildBarSegmentPath(
  x: number,
  y: number,
  width: number,
  height: number,
  options?: { roundTop?: boolean; roundBottom?: boolean; radius?: number }
): string {
  void options

  if (height <= 0 || width <= 0) return ''

  const bottom = y + height

  return `M ${x} ${y} L ${x + width} ${y} L ${x + width} ${bottom} L ${x} ${bottom} Z`
}

// function getMonthRangeMs(monthKey: string): { startMs: number; endMs: number } {
//   const [year, month] = monthKey.split('-').map(Number)
//   const start = new Date(year, month - 1, 1)
//   const end = new Date(year, month, 1)
//   return { startMs: start.getTime(), endMs: end.getTime() }
// }

// ────────────────────────────────────────────
// 간단 SVG 막대 차트
// ────────────────────────────────────────────
const CHART_PAGER_BUTTON =
  'w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-600 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition'

/**
 * 추이 차트 이동 버튼: « 2칸 · ‹ 1칸 · › 1칸 · » 2칸.
 * offset은 최신에서 얼마나 과거로 갔는지 (0 = 최신, 클수록 과거)이고 0 ~ maxOffset으로 제한한다.
 */
function ChartPager({
  unit,
  offset,
  maxOffset,
  onChange
}: {
  /** 이동 단위 이름 (주, 개월) */
  unit: string
  offset: number
  maxOffset: number
  onChange: (offset: number) => void
}): React.JSX.Element {
  const move = (delta: number): void => onChange(Math.min(Math.max(offset + delta, 0), maxOffset))
  const buttons = [
    { delta: 2, label: `이전 2${unit} 보기`, Icon: ChevronsLeft },
    { delta: 1, label: `이전 1${unit} 보기`, Icon: ChevronLeft },
    { delta: -1, label: `다음 1${unit} 보기`, Icon: ChevronRight },
    { delta: -2, label: `다음 2${unit} 보기`, Icon: ChevronsRight }
  ]
  return (
    <div className="flex items-center justify-between mb-3">
      <span className="text-xs text-gray-500 dark:text-gray-400">
        1{unit}·2{unit}씩 이동 · {offset + 1} / {maxOffset + 1}
      </span>
      <div className="flex min-w-0 items-center gap-1.5">
        {offset > 0 && (
          <button
            type="button"
            onClick={() => onChange(0)}
            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 transition shadow-2xs whitespace-nowrap active:scale-95 mr-1"
            title={unit === '주' ? '이번 주로 이동' : '이번 달로 이동'}
          >
            {unit === '주' ? '이번 주로' : '이번 달로'}
          </button>
        )}
        {buttons.map(({ delta, label, Icon }) => (
          <button
            key={delta}
            onClick={() => move(delta)}
            disabled={delta > 0 ? offset >= maxOffset : offset <= 0}
            className={CHART_PAGER_BUTTON}
            aria-label={label}
            title={label}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
    </div>
  )
}

/** Y축 눈금 글자 오른쪽 끝과 축 사이 간격. 축 단절 표시가 글자에 닿지 않을 만큼 띄운다 */
const TICK_LABEL_GAP = 9

/** 추이 차트 막대 칸 사이 최소 간격 (주간 날짜 라벨이 겹치지 않는 폭) */
const MIN_BAR_PITCH = 52

function IncomeBarChart({
  data,
  visibleOffset = 0,
  windowSize,
  onSelectBar
}: {
  data: BarData[]
  visibleOffset?: number
  windowSize?: number
  /** 막대(칸)를 누르면 data 인덱스로 호출한다 */
  onSelectBar?: (index: number) => void
}): React.JSX.Element {
  // 한 화면에 보여 줄 막대 칸 수. 데이터가 더 적어도 칸 크기는 그대로 둔다
  const slots = Math.max(windowSize ?? data.length, 1)
  const visibleCount = Math.min(slots, data.length)
  const visibleStart = Math.max(data.length - visibleCount - visibleOffset, 0)
  const { ref: chartRef, width: containerW, resizing } = useElementWidth<HTMLDivElement>()
  const yAxisW = 78 // Y축 레이블 공간 넉넉하게
  const padTop = 18
  const labelH = 66
  const leftPad = 12
  // 앱 화면(차트 컨테이너) 폭에 맞춰 칸 간격을 정한다. 라벨이 겹치지 않는 최소 간격 아래로는 줄이지 않고 가로 스크롤한다
  const pitch = Math.max((containerW - yAxisW - leftPad) / slots, MIN_BAR_PITCH)
  const barW = Math.min(Math.max(Math.round(pitch * 0.74), 28), 110)
  const barAreaW = leftPad + slots * pitch
  const totalW = yAxisW + barAreaW
  const baseOffsetX = yAxisW + leftPad
  const stripTranslateX = -visibleStart * pitch
  // 구간을 넘기면 막대 줄이 옆으로 미끄러진다. 창 크기를 조절하는 동안에는 칸 간격과 이동 값이 어긋나 보이지 않게 끈다
  const stripStyle: React.CSSProperties = {
    transform: `translateX(${stripTranslateX}px)`,
    transition: resizing ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)'
  }
  const chartH = 300
  // 축은 전체 기간으로 한 번만 정한다. 구간을 넘겨도 축이 바뀌지 않아 막대는 옆으로 이동만 하고,
  // 유난히 큰 주는 축 단절(물결 절단선) 위 띠에 그려 일반 막대가 눌리지 않게 한다
  const axis = useMemo(() => buildIncomeChartAxis(data, chartH), [data])

  if (data.length === 0)
    return (
      <div className="flex items-center justify-center h-32 text-gray-400 text-sm">
        아직 수익 기록이 없습니다
      </div>
    )

  // 한 차트 안에서 라벨 높이가 막대마다 달라지지 않게, 보조 줄이 하나라도 있으면 모두 위로 올린다
  const hasSubLabel = data.some((d) => d.subLabel)
  const zeroY = padTop + Math.round(axis.topH) // 0 기준선 Y좌표
  const plotBottomY = padTop + chartH
  /** 값 → 0 기준선에서의 픽셀 길이 (음수는 음수) */
  const toH = (value: number): number => Math.round(axis.toLength(value))
  /** 막대가 축 단절을 지나는지 (지나면 값 라벨을 끊긴 부분이 아닌 막대 끝 쪽에 둔다) */
  const crossesBreak = (length: number): boolean =>
    axis.breaks.some((b) =>
      b.center > 0 ? length > b.center - b.height / 2 : length < b.center + b.height / 2
    )
  const allTicks = axis.ticks.map((value) => ({
    value,
    y: zeroY - toH(value),
    isNeg: value < 0,
    isZero: value === 0
  }))
  // 축 단절 표시: 그래프 영역은 그대로 두고 Y축 세로선 위에만 배경색으로 끊고 물결선 두 줄을 긋는다
  const wave = (y: number, fromX: number, toX: number): string => {
    const amp = 2
    const len = 8
    let d = `M ${fromX} ${y}`
    for (let x = fromX; x < toX; x += len) {
      d += ` Q ${x + len / 4} ${y - amp} ${x + len / 2} ${y} T ${Math.min(x + len, toX)} ${y}`
    }
    return d
  }
  const breakShapes = axis.breaks.map((b) => {
    const centerY = zeroY - b.center
    const topY = centerY - 3
    const bottomY = centerY + 3
    // 눈금 글자(yAxisW - TICK_LABEL_GAP에서 끝남)와 3px 띄워 겹치지 않게 한다
    const fromX = yAxisW - TICK_LABEL_GAP + 3
    const toX = yAxisW + 8
    return {
      key: `break-${b.center}`,
      gap: { x: fromX, y: topY, width: toX - fromX, height: bottomY - topY },
      topWave: wave(topY, fromX, toX),
      bottomWave: wave(bottomY, fromX, toX)
    }
  })

  return (
    <div ref={chartRef} className="overflow-x-auto">
      <div className="flex min-w-full justify-center">
        <svg width={totalW} height={chartH + padTop + labelH} className="select-none">
          <defs>
            <linearGradient id="incomeCrystalBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-income-400)" />
              <stop offset="100%" stopColor="var(--color-income-600)" />
            </linearGradient>
            <linearGradient id="incomeCrystalBarCurrent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-income-300)" />
              <stop offset="100%" stopColor="var(--color-income-500)" />
            </linearGradient>
            <linearGradient id="incomeDropBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-emerald-400)" />
              <stop offset="100%" stopColor="var(--color-emerald-600)" />
            </linearGradient>
            <linearGradient id="incomeDropBarCurrent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-emerald-300)" />
              <stop offset="100%" stopColor="var(--color-emerald-500)" />
            </linearGradient>
            <linearGradient id="incomeLedgerBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-amber-400)" />
              <stop offset="100%" stopColor="var(--color-amber-600)" />
            </linearGradient>
            <linearGradient id="incomeLedgerBarCurrent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-amber-200)" />
              <stop offset="100%" stopColor="var(--color-amber-500)" />
            </linearGradient>
            <linearGradient id="incomeNegativeBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-red-900)" />
              <stop offset="100%" stopColor="var(--color-red-950)" />
            </linearGradient>
            <linearGradient id="incomeNegativeBarCurrent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-red-800)" />
              <stop offset="100%" stopColor="var(--color-red-900)" />
            </linearGradient>
            {/* 음수 막대용 사선 해치 패턴 (손실 강조) */}
            <pattern
              id="negHatch"
              patternUnits="userSpaceOnUse"
              width={6}
              height={6}
              patternTransform="rotate(45)"
            >
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke="var(--color-red-500)"
                strokeWidth={1.4}
                strokeOpacity={0.32}
              />
            </pattern>
            <pattern
              id="negHatchCurrent"
              patternUnits="userSpaceOnUse"
              width={6}
              height={6}
              patternTransform="rotate(45)"
            >
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={6}
                stroke="var(--color-red-300)"
                strokeWidth={1.4}
                strokeOpacity={0.32}
              />
            </pattern>
            <filter id="incomeBarShadow" x="-35%" y="-20%" width="170%" height="170%">
              <feDropShadow
                dx="0"
                dy="3"
                stdDeviation="3"
                floodColor="#020617"
                floodOpacity="0.28"
              />
            </filter>
            <clipPath id="incomeChartBarsClip">
              {/* 창 밖 막대(그림자 포함)가 가장자리에 비치지 않게 마지막 칸의 막대 사이 간격 가운데에서 자른다 */}
              <rect
                x={yAxisW + 1}
                y={0}
                width={barAreaW - (pitch - barW) / 2 - 1}
                height={chartH + padTop + labelH}
                rx={0}
              />
            </clipPath>
          </defs>

          {/* 음수 배경 영역 (연한 붉은 배경으로 손실 구역 표시) */}
          {axis.bottomH > 0 && (
            <rect
              x={yAxisW}
              y={zeroY}
              width={totalW - yAxisW}
              height={Math.max(plotBottomY - zeroY, 0)}
              fill="var(--color-red-500)"
              fillOpacity={0.04}
            />
          )}

          {/* Y축 grid & ticks */}
          {allTicks.map(({ value, y, isNeg, isZero }) => (
            <g key={`tick-${value}`}>
              {/* grid line */}
              <line
                x1={yAxisW}
                y1={y}
                x2={totalW}
                y2={y}
                className={
                  isZero
                    ? 'stroke-red-400'
                    : isNeg
                      ? 'stroke-red-500/20'
                      : 'stroke-gray-200 dark:stroke-white/10'
                }
                strokeWidth={isZero ? 1.5 : 1}
                strokeDasharray={isNeg ? '4 3' : undefined}
              />
              {/* tick mark */}
              <line
                x1={yAxisW - 4}
                y1={y}
                x2={yAxisW}
                y2={y}
                className={isZero ? 'stroke-red-400' : isNeg ? 'stroke-red-500' : 'stroke-gray-500'}
                strokeWidth={1}
              />
              {/* label */}
              <text
                x={yAxisW - TICK_LABEL_GAP}
                y={y + 4}
                textAnchor="end"
                className={
                  isNeg ? 'fill-red-500 dark:fill-red-400' : 'fill-gray-500 dark:fill-gray-400'
                }
                fontSize={11}
                fontWeight={isNeg ? 'bold' : 'normal'}
              >
                {formatMeso(Math.round(value))}
              </text>
            </g>
          ))}

          {/* Y축 세로선 */}
          <line
            x1={yAxisW}
            y1={padTop}
            x2={yAxisW}
            y2={plotBottomY}
            className="stroke-gray-300 dark:stroke-gray-600"
            strokeWidth={1}
          />
          {/* 축 단절 표시 (Y축에만) */}
          {breakShapes.map(({ key, gap, topWave, bottomWave }) => (
            <g key={key} aria-hidden="true">
              <rect {...gap} className="fill-white dark:fill-gray-800" />
              <path d={topWave} fill="none" stroke="var(--color-gray-400)" strokeWidth={1.2} />
              <path d={bottomWave} fill="none" stroke="var(--color-gray-400)" strokeWidth={1.2} />
            </g>
          ))}

          {/* Bars */}
          <g clipPath="url(#incomeChartBarsClip)">
            <g style={stripStyle}>
              <g>
                {data.map((d, i) => {
                  const posLedger = Math.max(d.ledgerNet, 0)
                  const negLedger = Math.min(d.ledgerNet, 0)
                  const stackTotal = d.crystalIncome + d.dropIncome + posLedger
                  const expectedTotal = d.expectedIncome ?? 0
                  // 축이 끊겨 구간마다 비율이 다르므로 누적 경계 높이로 나눠 세그먼트 합이 막대 높이와 같게 한다
                  const crystalH = toH(d.crystalIncome)
                  const dropH = toH(d.crystalIncome + d.dropIncome) - crystalH
                  const totalH = toH(stackTotal)
                  const ledgerH = totalH - crystalH - dropH
                  const expectedH = expectedTotal > 0 ? toH(expectedTotal) : 0
                  const negH = -toH(negLedger)
                  const x = baseOffsetX + i * pitch
                  const barTop = zeroY - totalH
                  const remainingH = expectedH > totalH ? expectedH - totalH : 0
                  const hasPositiveStack = totalH > 0
                  const topSegment =
                    ledgerH > 0 ? 'ledger' : dropH > 0 ? 'drop' : crystalH > 0 ? 'crystal' : null
                  const bottomSegment =
                    crystalH > 0 ? 'crystal' : dropH > 0 ? 'drop' : ledgerH > 0 ? 'ledger' : null

                  return (
                    <g key={`bar-${i}`}>
                      {negH > 0 && (
                        <g>
                          <path
                            d={buildBarSegmentPath(x, zeroY, barW, negH, {
                              roundTop: false,
                              roundBottom: true
                            })}
                            fill={
                              d.isCurrent
                                ? 'url(#incomeNegativeBarCurrent)'
                                : 'url(#incomeNegativeBar)'
                            }
                            filter="url(#incomeBarShadow)"
                          />
                          <path
                            d={buildBarSegmentPath(x, zeroY, barW, negH, {
                              roundTop: false,
                              roundBottom: true
                            })}
                            fill={d.isCurrent ? 'url(#negHatchCurrent)' : 'url(#negHatch)'}
                          />
                        </g>
                      )}
                      {hasPositiveStack && (
                        <g filter="url(#incomeBarShadow)">
                          {dropH > 0 && (
                            <path
                              d={buildBarSegmentPath(x, barTop + ledgerH, barW, dropH, {
                                roundTop: topSegment === 'drop',
                                roundBottom: bottomSegment === 'drop' && hasPositiveStack
                              })}
                              fill={
                                d.isCurrent ? 'url(#incomeDropBarCurrent)' : 'url(#incomeDropBar)'
                              }
                            />
                          )}
                          {crystalH > 0 && (
                            <path
                              d={buildBarSegmentPath(x, barTop + ledgerH + dropH, barW, crystalH, {
                                roundTop: topSegment === 'crystal',
                                roundBottom: bottomSegment === 'crystal' && hasPositiveStack
                              })}
                              fill={
                                d.isCurrent
                                  ? 'url(#incomeCrystalBarCurrent)'
                                  : 'url(#incomeCrystalBar)'
                              }
                            />
                          )}
                          {ledgerH > 0 && (
                            <path
                              d={buildBarSegmentPath(x, barTop, barW, ledgerH, {
                                roundTop: topSegment === 'ledger',
                                roundBottom: bottomSegment === 'ledger' && hasPositiveStack
                              })}
                              fill={
                                d.isCurrent
                                  ? 'url(#incomeLedgerBarCurrent)'
                                  : 'url(#incomeLedgerBar)'
                              }
                            />
                          )}
                        </g>
                      )}
                      {remainingH > 0 && (
                        <rect
                          x={x}
                          y={barTop - remainingH}
                          width={barW}
                          height={remainingH}
                          fill="var(--color-income-100)"
                          fillOpacity={0.18}
                          stroke="var(--color-income-300)"
                          strokeWidth={1}
                          strokeDasharray="3 2"
                          rx={0}
                        />
                      )}
                    </g>
                  )
                })}
              </g>
            </g>
          </g>
          <g clipPath="url(#incomeChartBarsClip)">
            <g style={stripStyle}>
              {data.map((d, i) => {
                const posLedger = Math.max(d.ledgerNet, 0)
                const negLedger = Math.min(d.ledgerNet, 0)
                const total = d.crystalIncome + d.dropIncome + d.ledgerNet
                const stackTotal = d.crystalIncome + d.dropIncome + posLedger
                const totalH = toH(stackTotal)
                const negH = -toH(negLedger)
                const x = baseOffsetX + i * pitch
                const barTop = zeroY - totalH
                // 축 단절을 지나는 막대는 값 라벨을 끊긴 자리 대신 막대 끝 쪽에 둔다
                const totalLabelY = crossesBreak(totalH) ? barTop + 16 : barTop + totalH / 2 + 4
                const negLabelY = crossesBreak(-negH) ? zeroY + negH - 8 : zeroY + negH / 2 + 4

                return (
                  <g key={`label-${i}`}>
                    {negH >= 12 && (
                      <text
                        x={x + barW / 2}
                        y={negLabelY}
                        textAnchor="middle"
                        fill="var(--color-red-300)"
                        fontSize={10}
                        fontWeight="bold"
                      >
                        {formatMeso(negLedger)}
                      </text>
                    )}
                    {totalH >= 20 && (
                      <text
                        x={x + barW / 2}
                        y={totalLabelY}
                        textAnchor="middle"
                        fill="white"
                        fontSize={11}
                        fontWeight="bold"
                      >
                        {formatMeso(stackTotal)}
                      </text>
                    )}
                    {stackTotal > 0 && totalH < 20 && (
                      <text
                        x={x + barW / 2}
                        y={barTop - 8}
                        textAnchor="middle"
                        className={
                          d.isCurrent
                            ? 'fill-blue-600 dark:fill-blue-300'
                            : 'fill-gray-500 dark:fill-gray-400'
                        }
                        fontSize={11}
                        fontWeight="bold"
                      >
                        {formatMeso(stackTotal)}
                      </text>
                    )}
                    {total !== stackTotal && (
                      <text
                        x={x + barW / 2}
                        y={zeroY + negH + 18}
                        textAnchor="middle"
                        className={
                          total > 0
                            ? 'fill-emerald-600 dark:fill-emerald-400'
                            : 'fill-red-600 dark:fill-red-400'
                        }
                        fontSize={11}
                        fontWeight="bold"
                      >
                        {formatMeso(total)}
                      </text>
                    )}
                    <text
                      x={x + barW / 2}
                      y={plotBottomY + (hasSubLabel ? 20 : 30)}
                      textAnchor="middle"
                      className={d.isCurrent ? 'fill-blue-600 dark:fill-blue-400' : 'fill-gray-500'}
                      fontSize={11}
                      fontWeight={d.isCurrent ? 'bold' : 'normal'}
                    >
                      {d.label}
                    </text>
                    {d.subLabel && (
                      <text
                        x={x + barW / 2}
                        y={plotBottomY + 36}
                        textAnchor="middle"
                        className="fill-gray-500 dark:fill-gray-400"
                        fontSize={10}
                        fontWeight="normal"
                      >
                        {d.subLabel}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          </g>
          <line
            x1={yAxisW}
            y1={zeroY}
            x2={totalW}
            y2={zeroY}
            stroke="var(--color-red-400)"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          {/* 누를 수 있는 칸 (막대·라벨을 덮는 투명 영역, 화면에 보이는 칸만) */}
          {onSelectBar && (
            <g clipPath="url(#incomeChartBarsClip)">
              <g style={stripStyle}>
                {data.slice(visibleStart, visibleStart + slots).map((d, offset) => {
                  const i = visibleStart + offset
                  const select = (): void => onSelectBar(i)
                  return (
                    <rect
                      key={`hit-${i}`}
                      x={baseOffsetX + i * pitch - (pitch - barW) / 2}
                      y={padTop}
                      width={pitch}
                      height={chartH + labelH - 8}
                      rx={8}
                      fill="transparent"
                      role="button"
                      tabIndex={0}
                      aria-label={`${d.label} 수익 자세히 보기`}
                      className="cursor-pointer fill-transparent outline-none transition-colors hover:fill-gray-400/10 focus-visible:fill-gray-400/15"
                      onClick={select}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          select()
                        }
                      }}
                    >
                      <title>{`${d.label} 수익 자세히 보기`}</title>
                    </rect>
                  )
                })}
              </g>
            </g>
          )}
        </svg>
      </div>

      {/* 범례 */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-3">
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-income-500 inline-block" />
          <span className="text-xs text-gray-500 dark:text-gray-400">결정</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-emerald-500 inline-block" />
          <span className="text-xs text-gray-500 dark:text-gray-400">드롭</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-amber-500 inline-block" />
          <span className="text-xs text-gray-500 dark:text-gray-400">가계부 순이익</span>
        </div>
        <div className="flex items-center gap-1.5">
          {/* 음수 해치 범례 */}
          <svg width={16} height={16}>
            <rect x={0} y={0} width={16} height={16} fill="var(--color-red-950)" rx={2} />
            <rect x={0} y={0} width={16} height={16} fill="url(#negHatch)" rx={2} />
          </svg>
          <span className="text-xs text-red-400">가계부 손실</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-income-200 inline-block" />
          <span className="text-xs text-income-400 font-medium">이번 주 (진행 중)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <svg width={24} height={12}>
            <rect
              x={0}
              y={1}
              width={24}
              height={10}
              fill="none"
              stroke="var(--color-income-300)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              rx={2}
            />
          </svg>
          <span className="text-xs text-income-400">예상 수익</span>
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────
// 메인 수익 페이지
// ────────────────────────────────────────────
/** 결정 카드의 캐릭터별 기여 한 줄 */
interface CharacterContribution {
  id: string
  name: string
  /** 가장 최근 기록의 월드 (모르면 캐릭터의 지금 월드를 쓴다) */
  worldName?: string
  amount: number
}

/** 캐릭터별 기여의 이름 `[월드 아이콘] 이름` — 월드명은 툴팁으로만 */
function ContributionName({
  name,
  worldName
}: {
  name: string
  worldName: string
}): React.JSX.Element {
  return (
    <span
      title={formatCharacterLabel(name, worldName)}
      className="inline-flex max-w-[60%] min-w-0 items-center gap-1 text-[10px] font-medium text-income-700 dark:text-income-300"
    >
      {worldName && <WorldIcon worldName={worldName} size={11} />}
      <span className="truncate">{name}</span>
    </span>
  )
}

export default function IncomePage(): React.JSX.Element {
  // 수익 현황을 열어 보면 일일 퀘스트 '수익 현황 확인'을 채운다 (하루에 한 번만 경험치)
  useEffect(() => reportQuestAction('income'), [])
  // 월드 보기: 고른 월드의 캐릭터·기록만 넘겨 아래 계산을 그대로 쓴다 (캐릭터 이름 찾기는 모든 캐릭터로)
  const { world, resolve, includeShare, isFiltered } = useWorldScope()
  const income = useWorldIncome(world)
  const {
    items,
    records: allRecords,
    history: allIncomeHistory
  } = useDropStore(
    useShallow((state) => ({ items: state.items, records: state.records, history: state.history }))
  )
  const allCharacters = useCharacterStore((state) => state.characters)
  const allEntries = useLedgerStore((state) => state.entries)
  const characters = useMemo(() => scopeCharacters(allCharacters, world), [allCharacters, world])
  const records = useMemo(
    () => scopeRecords(allRecords, world, resolve),
    [allRecords, world, resolve]
  )
  const entries = useMemo(
    () => scopeRecords(allEntries, world, resolve),
    [allEntries, world, resolve]
  )
  const incomeHistory = useMemo(
    () => scopeIncomeHistory(allIncomeHistory, world, resolve, entries),
    [allIncomeHistory, world, resolve, entries]
  )
  const { userNickname, userAvatar, font } = useSettingsStore(
    useShallow((state) => ({
      userNickname: state.userNickname,
      userAvatar: state.userAvatar,
      font: state.font
    }))
  )

  // 과거 주차 스냅샷 — 캐릭터 id 변경 후에도 차트 복원용

  const currentCrystalIncome = income?.totalOptimalIncome ?? 0
  // 시즌 보스 가격을 반영한 보스 맵
  const bossMap = useBossMap()
  const { currentWeekKey, expectedIncome, allWeeks, monthlyMap, allMonthKeys } =
    buildIncomePageSummary({
      items,
      records,
      incomeHistory,
      characters,
      poolCharacters: isFiltered ? allCharacters : undefined,
      includeShare,
      entries,
      currentCrystalIncome,
      bossMap
    })
  const topAnchorRef = useRef<HTMLDivElement | null>(null)
  const [weekNavIdx, setWeekNavIdx] = useState(0)
  const sw = allWeeks[weekNavIdx] ?? allWeeks[0]
  const swCrystal = sw.crystalIncome
  const swDrop = sw.dropIncome
  const swLedger = sw.ledgerNet
  const swTotal = swCrystal + swDrop + swLedger
  const swIsCurrent = sw.weekKey === currentWeekKey
  const { startMs: curWeekStartMs } = getWeekRangeMs(currentWeekKey)
  const { startMs: swStartMs } = getWeekRangeMs(sw.weekKey)
  const weekMs = 7 * 24 * 60 * 60 * 1000
  const swWeekDiff = Math.max(0, Math.round((curWeekStartMs - swStartMs) / weekMs))
  const swStatusLabel = swIsCurrent
    ? '이번 주 · 진행 중'
    : swWeekDiff === 1
      ? '지난 주'
      : `${swWeekDiff}주 전`
  const currentMonthKey = getMonthKey(currentWeekKey)

  const [calendarMonth, setCalendarMonth] = useState(currentMonthKey)
  const calMonthIdx = allMonthKeys.indexOf(calendarMonth)
  const calWeeks = allWeeks
    .filter((rec) => getMonthKey(rec.weekKey) === calendarMonth)
    .map((rec) => ({
      ...rec,
      ledgerNet: rec.ledgerNet
    }))
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey))

  // 월별 수익 상세는 '이 달 주차끼리 비교'를 담당한다 (월 합계는 위쪽 월간 요약 카드가 보여 준다)
  const calWeekTotals = calWeeks.map((weekRecord) => ({
    weekKey: weekRecord.weekKey,
    total: weekRecord.crystalIncome + weekRecord.dropIncome + weekRecord.ledgerNet
  }))
  const calWeeksTotalSum = calWeekTotals.reduce((sum, week) => sum + week.total, 0)
  const calWeekStats =
    calWeekTotals.length > 0
      ? {
          count: calWeekTotals.length,
          average: Math.round(calWeeksTotalSum / calWeekTotals.length),
          best: calWeekTotals.reduce((best, week) => (week.total > best.total ? week : best)),
          worst: calWeekTotals.reduce((worst, week) => (week.total < worst.total ? week : worst))
        }
      : null

  // 주차 카드용: 바로 앞 기록 주차 대비 증감 (주간 요약 카드의 '전주 대비'와 같은 기준)
  const weekTotalDiffMap = new Map<string, { diff: number; label: string }>()
  allWeeks.forEach((weekRecord, index) => {
    const previous = allWeeks[index + 1]
    if (!previous) return
    const previousTotal = previous.crystalIncome + previous.dropIncome + previous.ledgerNet
    if (previousTotal === 0) return
    const total = weekRecord.crystalIncome + weekRecord.dropIncome + weekRecord.ledgerNet
    const diffWeeks = Math.round(
      (getWeekRangeMs(weekRecord.weekKey).startMs - getWeekRangeMs(previous.weekKey).startMs) /
        weekMs
    )
    weekTotalDiffMap.set(weekRecord.weekKey, {
      diff: total - previousTotal,
      label: diffWeeks === 1 ? '전주 대비' : `${diffWeeks}주 전 대비`
    })
  })
  const weeklyCardsScrollRef = useRef<HTMLDivElement | null>(null)
  /** 값이 늘어날 때마다 페이지 맨 위로 스크롤한다 */
  const [scrollToTopRequest, setScrollToTopRequest] = useState(0)

  useEffect(() => {
    const container = weeklyCardsScrollRef.current
    if (!container) return

    const handleWheel = (event: WheelEvent): void => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        if (container.scrollWidth > container.clientWidth) {
          event.preventDefault()
          container.scrollLeft += event.deltaY
        }
      }
    }

    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => {
      container.removeEventListener('wheel', handleWheel)
    }
  }, [calWeeks.length, calendarMonth])

  useEffect(() => {
    if (scrollToTopRequest === 0) return
    topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [scrollToTopRequest])

  const [summaryTab, setSummaryTab] = useState<'week' | 'month'>('week')
  const [summaryMonth, setSummaryMonth] = useState(currentMonthKey)
  // 결산 스코어보드 모달 상태
  const [selectedScoreboardRecord, setSelectedScoreboardRecord] =
    useState<WeeklyIncomeRecord | null>(null)
  // 차트 탭 상태
  const [chartTab, setChartTab] = useState<'week' | 'month'>('week')
  const [weekChartOffset, setWeekChartOffset] = useState(0)
  const [monthChartOffset, setMonthChartOffset] = useState(0)
  // 세부 분해 패널 (3개 카드 동시 토글)
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  // 결산 이미지 내보내기 상태
  const [shareBusy, setShareBusy] = useState(false)
  const [shareSaving, setShareSaving] = useState(false)
  const [shareMessage, setShareMessage] = useState('')
  /** 이미지에서 캐릭터명을 가릴지 여부 */
  const [maskCharacterNames, setMaskCharacterNames] = useState(false)
  /** 값이 있으면 이미지 미리보기 모달을 띄운다 */
  const [sharePreview, setSharePreview] = useState<{ dataUrl: string; fileName: string } | null>(
    null
  )
  const crystalBreakdownOpen = breakdownOpen
  const dropBreakdownOpen = breakdownOpen
  const ledgerBreakdownOpen = breakdownOpen
  const weekChartWindowSize = 8
  const weekChartMaxOffset = Math.max(allWeeks.length - weekChartWindowSize, 0)
  const safeWeekChartOffset = Math.min(weekChartOffset, weekChartMaxOffset)
  // 주간 추이 차트는 칸이 좁아, 연도가 바뀌는 막대에만 날짜 아래 줄에 연도를 쓴다
  const allWeekChartData = [...allWeeks].reverse().map((weekRecord, index, chartWeeks) => ({
    label: weekRangeLabel(weekRecord.weekKey),
    subLabel: yearChangeMark(weekRecord.weekKey, chartWeeks[index - 1]?.weekKey) || undefined,
    crystalIncome: weekRecord.crystalIncome,
    dropIncome: weekRecord.dropIncome,
    ledgerNet: weekRecord.ledgerNet,
    expectedIncome: weekRecord.isCurrent ? expectedIncome : undefined,
    isCurrent: weekRecord.isCurrent
  }))
  const chartMonthKeys = Array.from(monthlyMap.keys()).sort((a, b) => b.localeCompare(a))
  const monthChartWindowSize = 6
  const monthChartMaxOffset = Math.max(chartMonthKeys.length - monthChartWindowSize, 0)
  const safeMonthChartOffset = Math.min(monthChartOffset, monthChartMaxOffset)
  const allMonthChartData = [...chartMonthKeys].reverse().map((monthKey, index, chartMonths) => {
    const monthData = monthlyMap.get(monthKey) ?? { crystalIncome: 0, dropIncome: 0, ledgerNet: 0 }
    return {
      label: monthListLabel(monthKey, chartMonths[index - 1]),
      subLabel: monthRangeLabel(monthKey),
      crystalIncome: monthData.crystalIncome,
      dropIncome: monthData.dropIncome,
      ledgerNet: monthData.ledgerNet,
      isCurrent: monthKey === currentMonthKey,
      expectedIncome: monthKey === currentMonthKey ? expectedIncome : undefined
    }
  })
  const summaryMonthIdx = allMonthKeys.indexOf(summaryMonth)
  const summaryMonthData = monthlyMap.get(summaryMonth) ?? {
    crystalIncome: 0,
    dropIncome: 0,
    ledgerNet: 0
  }
  const summaryMonthDropDetails = buildDropDetailsFromMonth(
    allWeeks
      .filter((weekRecord) => getMonthKey(weekRecord.weekKey) === summaryMonth)
      .map((weekRecord) => weekRecord.weekKey),
    incomeHistory,
    records,
    items,
    allCharacters
  )
  // 수익은 없지만 보관함에 넣은 아이템 (아이템별 목록에 `보관`으로 보여 준다)
  const summaryMonthStoredCount = summaryMonthDropDetails.filter((detail) =>
    storageAmountLabel(detail.storage)
  ).length

  function jumpToWeek(
    weekKey: string,
    options?: { scrollToTop?: boolean; keepChartPosition?: boolean }
  ): void {
    const shouldScrollToTop = options?.scrollToTop ?? true
    const targetIndex = allWeeks.findIndex((week) => week.weekKey === weekKey)
    if (targetIndex >= 0) {
      setWeekNavIdx(targetIndex)
    }
    // 추이 차트에서 누른 경우에는 보던 차트 구간을 그대로 둔다
    if (!options?.keepChartPosition) {
      setChartTab('week')
      setWeekChartOffset(0)
    }
    const monthKey = getMonthKey(weekKey)
    setSummaryMonth(monthKey)
    setCalendarMonth(monthKey)
    setSummaryTab('week')
    if (shouldScrollToTop) {
      // 주차 상태가 반영된 뒤에 스크롤하도록 이펙트에 맡긴다
      setScrollToTopRequest((request) => request + 1)
    }
  }
  /** 월 요약 카드로 이동해 해당 월을 보여 준다 */
  function jumpToMonth(monthKey: string): void {
    setSummaryMonth(monthKey)
    setCalendarMonth(monthKey)
    setSummaryTab('month')
    setScrollToTopRequest((request) => request + 1)
  }

  /** 추이 차트 막대를 누르면 그 주(월) 수익 요약으로 이동한다. 차트 데이터는 과거→최근 순이다 */
  function handleChartBarSelect(index: number): void {
    if (chartTab === 'week') {
      const week = allWeeks[allWeeks.length - 1 - index]
      if (week) jumpToWeek(week.weekKey, { keepChartPosition: true })
      return
    }
    const monthKey = chartMonthKeys[chartMonthKeys.length - 1 - index]
    if (monthKey) jumpToMonth(monthKey)
  }
  const summaryMonthTotal =
    summaryMonthData.crystalIncome + summaryMonthData.dropIncome + summaryMonthData.ledgerNet
  const summaryMonthIsCurrent = summaryMonth === currentMonthKey
  const currentMonthDate = new Date(`${currentMonthKey}-01T00:00:00+09:00`)
  const summaryMonthDate = new Date(`${summaryMonth}-01T00:00:00+09:00`)
  const summaryMonthDiff =
    (currentMonthDate.getFullYear() - summaryMonthDate.getFullYear()) * 12 +
    (currentMonthDate.getMonth() - summaryMonthDate.getMonth())
  const summaryMonthStatus = summaryMonthIsCurrent
    ? '이번 달 · 진행 중'
    : summaryMonthDiff === 1
      ? '지난달'
      : `${summaryMonthDiff}개월 전`
  const summaryMonthAppliedWeeks = getMonthWeekSpanLabel(summaryMonth)
  // 카드 퍼센트: 가계부 이득 있을 로넣 총 수익 기준으로 산출
  const summaryIncomeBase = summaryMonthData.crystalIncome + summaryMonthData.dropIncome
  const summaryCardBase =
    summaryMonthData.ledgerNet > 0
      ? summaryIncomeBase + summaryMonthData.ledgerNet
      : summaryIncomeBase
  const summaryCrystalPct =
    summaryCardBase > 0 ? Math.round((summaryMonthData.crystalIncome / summaryCardBase) * 100) : 0
  const summaryDropPct =
    summaryCardBase > 0 ? Math.round((summaryMonthData.dropIncome / summaryCardBase) * 100) : 0
  const summaryLedgerPct =
    summaryCardBase > 0 ? Math.round((summaryMonthData.ledgerNet / summaryCardBase) * 100) : 0

  // ── 캐릭터별 결정(보스) 수익 계산 (결산과 같은 공용 규칙: @shared/crystalIncome) ──
  // 주간: sw.weekKey 기준
  const weekCharCrystalMap = new Map<string, number>(
    toWeeklyCharacterIncomes(summarizeScopedWeek(allCharacters, world, bossMap, sw.weekKey)).map(
      (income) => [income.characterId, income.crystalIncome] as const
    )
  )
  // 이번 주 처치에 남은 캐릭터의 월드 — 리프한 주에는 지금 월드와 다를 수 있다
  const currentWeekWorlds = latestWorldByCharacter(
    collectScopedWeekClears(allCharacters, world, bossMap, currentWeekKey)
  )

  // 현재 주가 아닐 때: clearedAt이 리셋으로 초기화됐으므로 incomeHistory.characterIncomes를 fallback으로 사용
  const historyRecord: WeeklyIncomeRecord | undefined = incomeHistory.find(
    (r) => r.weekKey === sw.weekKey
  )
  const swDropDetails = buildWeekDropDetails(
    sw.weekKey,
    swIsCurrent ? undefined : historyRecord,
    records,
    items,
    allCharacters
  )
  // 수익은 없지만 보관함에 넣은 아이템 (아이템별 목록에 `보관`으로 보여 준다)
  const swStoredCount = swDropDetails.filter((detail) => storageAmountLabel(detail.storage)).length
  const historyCharacterIncomes = historyRecord?.characterIncomes as
    | WeeklyIncomeCharacterIncome[]
    | undefined
  // 결산 기록에 남은 캐릭터의 월드 (예전 기록에는 없다)
  const historyWorlds = latestWorldByCharacter(historyRecord?.bossIncomes)
  const weekCharCrystalList: CharacterContribution[] = (() => {
    if (swIsCurrent) {
      return allCharacters
        .filter((c) => weekCharCrystalMap.has(c.id))
        .map((c) => ({
          id: c.id,
          name: c.name,
          worldName: currentWeekWorlds.get(c.id),
          amount: weekCharCrystalMap.get(c.id)!
        }))
        .sort((a, b) => b.amount - a.amount)
    }
    if (historyCharacterIncomes && historyCharacterIncomes.length > 0) {
      // 이름 기준 dedup 합산 (characterId 중복 및 이름 동일 캐릭터 방어)
      const fallbackMap = new Map<string, CharacterContribution>()
      for (const ci of historyCharacterIncomes) {
        if (ci.crystalIncome <= 0) continue
        const key = ci.characterName
        const prev = fallbackMap.get(key)
        fallbackMap.set(key, {
          id: ci.characterId,
          name: ci.characterName,
          worldName: historyWorlds.get(ci.characterId),
          amount: (prev?.amount ?? 0) + ci.crystalIncome
        })
      }
      return Array.from(fallbackMap.values()).sort((a, b) => b.amount - a.amount)
    }
    if (weekCharCrystalMap.size > 0) {
      return allCharacters
        .filter((c) => weekCharCrystalMap.has(c.id))
        .map((c) => ({ id: c.id, name: c.name, amount: weekCharCrystalMap.get(c.id)! }))
        .sort((a, b) => b.amount - a.amount)
    }
    return []
  })()

  // 월간: summaryMonth 기준. 캐릭터 기록에서는 이번 주만 센다 (지난 주차는 아래 결산 기록에서 더하므로
  // 이번 달 지난 주에 잡은 월간 보스를 여기서도 세면 두 번 더해진다)
  const monthCharCrystalMap = new Map<string, number>(
    getMonthKey(currentWeekKey) === summaryMonth
      ? toWeeklyCharacterIncomes(
          summarizeScopedWeek(allCharacters, world, bossMap, currentWeekKey)
        ).map((income) => [income.characterId, income.crystalIncome] as const)
      : []
  )
  // 월간 캐릭터별 기여: live(현재 주 clearedAt) + history(리셋된 과거 주차) 캐릭터 ID 기준 합산
  // incomeHistory에 동일 weekKey 중복 저장 방지: weekKey 기준 dedup 후 처리
  const monthCharCrystalList: CharacterContribution[] = (() => {
    const mergedMap = new Map<string, Omit<CharacterContribution, 'id'>>()
    // 1) live: 현재 월인 경우에만 현재 주차의 clearedAt 기반 반영
    if (summaryMonth === currentMonthKey) {
      for (const [id, amount] of monthCharCrystalMap.entries()) {
        const char = allCharacters.find((c) => c.id === id)
        if (!char) continue
        mergedMap.set(id, {
          name: char.name,
          worldName: currentWeekWorlds.get(id) ?? char.worldName ?? undefined,
          amount
        })
      }
    }
    // 2) history: 해당 월의 과거 주차들 — weekKey 기준 dedup 후 characterIncomes 합산
    const currentWKForMonth = getCurrentWeekKey()
    const seenWeekKeys = new Set<string>()
    const historyForMonth = incomeHistory.filter((r) => {
      if (r.weekKey === currentWKForMonth) return false
      if (seenWeekKeys.has(r.weekKey)) return false // 중복 weekKey 제거
      seenWeekKeys.add(r.weekKey)
      return getMonthKey(r.weekKey) === summaryMonth
    })
    for (const rec of historyForMonth) {
      if (rec.bossIncomes && rec.bossIncomes.length > 0) {
        const recordedWorlds = latestWorldByCharacter(rec.bossIncomes)
        for (const bossIncome of rec.bossIncomes) {
          const bossMonth = getMonthKey(rec.weekKey)
          if (bossMonth !== summaryMonth || bossIncome.income <= 0) continue
          const prev = mergedMap.get(bossIncome.characterId)
          mergedMap.set(bossIncome.characterId, {
            name: bossIncome.characterName,
            worldName: prev?.worldName ?? recordedWorlds.get(bossIncome.characterId),
            amount: (prev?.amount ?? 0) + bossIncome.income
          })
        }
        continue
      }
      if (!rec.characterIncomes) continue
      for (const ci of rec.characterIncomes as {
        characterId: string
        characterName: string
        crystalIncome: number
      }[]) {
        if (ci.crystalIncome <= 0) continue
        const prev = mergedMap.get(ci.characterId)
        mergedMap.set(ci.characterId, {
          name: ci.characterName,
          worldName: prev?.worldName,
          amount: (prev?.amount ?? 0) + ci.crystalIncome
        })
      }
    }
    // 최종 dedup: 이름 기준으로 한번 더 합산 (characterId가 달라도 같은 캐릭터일 경우 방어)
    const nameDeduped = new Map<string, CharacterContribution>()
    for (const [id, { name, worldName, amount }] of mergedMap.entries()) {
      const prev = nameDeduped.get(name)
      if (prev) {
        nameDeduped.set(name, { ...prev, amount: prev.amount + amount })
      } else {
        nameDeduped.set(name, { id, name, worldName, amount })
      }
    }
    return Array.from(nameDeduped.values())
      .filter(({ amount }) => amount > 0)
      .sort((a, b) => b.amount - a.amount)
  })()
  // 닉네임이 없으면 기본 표시명을 쓴다
  const shareDisplayName = resolveDisplayName(userNickname)

  /** 지금 보고 있는 주차/월의 요약을 이미지로 만들어 미리보기 모달에 띄운다 */
  async function handleExportSummaryImage(options?: { mask?: boolean }): Promise<void> {
    if (shareBusy) return
    setShareBusy(true)
    setShareMessage('')
    try {
      const isWeek = summaryTab === 'week'
      const mask = options?.mask ?? maskCharacterNames
      const dropDetails = isWeek
        ? buildWeekDropDetails(
            sw.weekKey,
            swIsCurrent ? undefined : historyRecord,
            records,
            items,
            allCharacters
          )
        : buildDropDetailsFromMonth(
            allWeeks
              .filter((weekRecord) => getMonthKey(weekRecord.weekKey) === summaryMonth)
              .map((weekRecord) => weekRecord.weekKey),
            incomeHistory,
            records,
            items,
            allCharacters
          )
      // 같은 아이템이라도 파티 인원이 다르면 따로 적고 인원 수를 남겨 둔다
      // 수익 이미지에는 수익이 있는 드롭만 넣는다 (보관함 보관·판매됨 기록은 금액이 0)
      const dropSummary = buildDropPartySummaryFromDetails(
        dropDetails.filter((detail) => !isStorageIncomeExcluded(detail.storage))
      )
      const dataUrl = await createIncomeShareImage({
        displayName: shareDisplayName,
        avatarDataUrl: userAvatar,
        fontFamily: font,
        scope: isWeek ? 'week' : 'month',
        periodLabel: isWeek ? weekLabel(sw.weekKey) : monthRangeLabel(summaryMonth),
        periodChipLabel: isWeek ? weekMonthNthLabel(sw.weekKey) : monthLabelFull(summaryMonth),
        crystalIncome: isWeek ? swCrystal : summaryMonthData.crystalIncome,
        dropIncome: isWeek ? swDrop : summaryMonthData.dropIncome,
        ledgerNet: isWeek ? swLedger : summaryMonthData.ledgerNet,
        // 가리기를 켜면 이름 대신 수익 순서대로 캐릭터1, 캐릭터2 … 로 표기한다
        characterContributions: (isWeek ? weekCharCrystalList : monthCharCrystalList).map(
          (contribution, index) => ({
            name: mask ? `캐릭터${index + 1}` : contribution.name,
            amount: contribution.amount,
            imageUrl: mask
              ? null
              : (
                  allCharacters.find((character) => character.id === contribution.id) ??
                  allCharacters.find((character) => character.name === contribution.name)
                )?.avatarUrl
          })
        ),
        dropItems: dropSummary.map((item) => ({
          name: item.name,
          detail: `${item.partySize}인${item.qty > 1 ? ` ×${item.qty}` : ''}`,
          amount: item.total,
          imageUrl:
            getDropImage(item.name) ??
            items.find((candidate) => candidate.name === item.name)?.iconUrl
        }))
      })

      setSharePreview({
        dataUrl,
        fileName: isWeek
          ? `maple-income-week-${sw.weekKey}.png`
          : `maple-income-month-${summaryMonth}.png`
      })
    } catch (error) {
      setShareMessage(userErrorMessage(error, '이미지를 만들지 못했습니다.'))
    } finally {
      setShareBusy(false)
    }
  }

  /** 미리보기에서 [저장하기]를 눌렀을 때 파일로 저장한다 */
  async function handleSaveSharePreview(): Promise<void> {
    if (!sharePreview) return
    setShareSaving(true)
    try {
      const result = await backupApi.saveImage(sharePreview.dataUrl, sharePreview.fileName)
      if (result.success) {
        // 성공 시에는 별도 안내 없이 모달만 닫는다
        setSharePreview(null)
      } else if (!result.canceled) {
        setShareMessage(result.error ?? '이미지 저장에 실패했습니다.')
      }
    } catch (error) {
      setShareMessage(userErrorMessage(error, '이미지를 저장하지 못했습니다.'))
    } finally {
      setShareSaving(false)
    }
  }

  const goSummaryMonthPrev = (): void => {
    if (summaryMonthIdx > 0) setSummaryMonth(allMonthKeys[summaryMonthIdx - 1])
  }
  const goSummaryMonthNext = (): void => {
    if (summaryMonthIdx < allMonthKeys.length - 1)
      setSummaryMonth(allMonthKeys[summaryMonthIdx + 1])
  }

  // 캘린더 월 이동
  const goCalPrev = (): void => {
    if (calMonthIdx > 0) {
      setCalendarMonth(allMonthKeys[calMonthIdx - 1])
    }
  }
  const goCalNext = (): void => {
    if (calMonthIdx < allMonthKeys.length - 1) {
      setCalendarMonth(allMonthKeys[calMonthIdx + 1])
    }
  }

  return (
    <div className="p-6 space-y-5">
      {/* 헤더 */}
      <div ref={topAnchorRef}>
        <style>
          {`
            @keyframes income-chart-slide-left {
              from {
                opacity: 0;
                transform: translateX(22px);
              }
              to {
                opacity: 1;
                transform: translateX(0);
              }
            }

            @keyframes income-chart-slide-right {
              from {
                opacity: 0;
                transform: translateX(-22px);
              }
              to {
                opacity: 1;
                transform: translateX(0);
              }
            }
          `}
        </style>
        <PageHeader
          icon={TrendingUp}
          tone="emerald"
          title="수익 현황"
          description="주간 및 월간 보스, 드롭, 가계부 수익 통계를 한눈에 확인하세요."
          actions={
            <>
              {shareMessage && (
                <span className="text-[11px] font-semibold text-red-500 dark:text-red-400">
                  {shareMessage}
                </span>
              )}
              <button
                type="button"
                onClick={() => void handleExportSummaryImage()}
                disabled={shareBusy}
                title={`${summaryTab === 'week' ? '선택한 주차' : '선택한 달'}의 수익을 이미지로 저장`}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-500 transition cursor-pointer hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 dark:border-gray-600 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              >
                <ImageDown size={14} />
                <span>
                  {shareBusy
                    ? '만드는 중...'
                    : summaryTab === 'week'
                      ? '주간 이미지 저장'
                      : '월간 이미지 저장'}
                </span>
              </button>
            </>
          }
        />
      </div>

      {/* ── 요약 카드 (탭: 이번 주 / 이번 달) ── */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow dark:bg-gray-800 dark:border-gray-600 overflow-hidden">
        {/* 탭 헤더 */}
        <div className="flex gap-1.5 p-2 border-b border-gray-200 dark:border-gray-600 bg-gray-100/70 dark:bg-gray-900/40">
          <button
            onClick={() => {
              setSummaryTab('week')
            }}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
              summaryTab === 'week'
                ? 'bg-white dark:bg-gray-700 text-blue-400 shadow-sm'
                : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
            }`}
          >
            주간
          </button>
          <button
            onClick={() => {
              setSummaryTab('month')
            }}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
              summaryTab === 'month'
                ? 'bg-white dark:bg-gray-700 text-orange-400 shadow-sm'
                : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
            }`}
          >
            월간
          </button>
        </div>

        {summaryTab === 'week' ? (
          <div className="p-5">
            {/* 주 네비게이션 */}
            <div className="relative flex items-center justify-between mb-4 min-h-[56px]">
              <button
                type="button"
                onClick={() => setWeekNavIdx((i) => i + 1)}
                disabled={weekNavIdx >= allWeeks.length - 1}
                className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition text-gray-500 shrink-0"
                title="이전 주"
              >
                <ChevronLeft size={18} />
              </button>

              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                <p
                  className={`text-[11px] font-semibold mb-0.5 ${
                    swIsCurrent ? 'text-blue-500' : 'text-gray-400'
                  }`}
                >
                  {swStatusLabel}
                </p>
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
                  {weekMonthNthLabel(sw.weekKey)}
                </p>
                <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">
                  {weekDateSpanLabel(sw.weekKey)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!swIsCurrent && (
                  <button
                    type="button"
                    onClick={() => setWeekNavIdx(0)}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 transition shadow-2xs whitespace-nowrap active:scale-95"
                    title="이번 주로 이동"
                  >
                    이번 주로
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWeekNavIdx((i) => i - 1)}
                  disabled={weekNavIdx <= 0}
                  className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition text-gray-500"
                  title="다음 주"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            {/* 총 수익 강조 */}
            <div className="relative flex items-start justify-center mb-4 pb-4 border-b border-gray-100 dark:border-gray-700">
              {/* 이전 주차일 때 결산 보기 버튼 (좌측 절대 위치 배치로 카드 높이 불변) */}
              {!swIsCurrent && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2">
                  <button
                    type="button"
                    onClick={() => {
                      const historyRecord = incomeHistory.find((r) => r.weekKey === sw.weekKey)

                      // 결산 기록이 없거나 비어 있으면 현재 캐릭터 기록에서 결산과 같은 규칙으로 계산한다
                      const computedBossIncomes = collectScopedWeekClears(
                        allCharacters,
                        world,
                        bossMap,
                        sw.weekKey
                      )
                      const computedCharacterIncomes: WeeklyIncomeCharacterIncome[] =
                        toWeeklyCharacterIncomes(
                          summarizeScopedWeek(allCharacters, world, bossMap, sw.weekKey)
                        )

                      const targetWeekDropRecords = records.filter(
                        (dr) => dr.weekKey === sw.weekKey
                      )
                      const dropItemMap = new Map<string, WeeklyIncomeDropItem>()
                      for (const dr of targetWeekDropRecords) {
                        const item = items.find((i) => i.id === dr.dropItemId)
                        // 보관함에 넣은 획득 기록은 판매·사용 전이라 수익이 아니다
                        const price = isStorageIncomeExcluded(dr.storage)
                          ? 0
                          : dr.snapshotPrice !== undefined
                            ? Math.floor(dr.snapshotPrice / Math.max(1, dr.partySize ?? 1))
                            : (item?.price ?? 0)
                        const name = dr.dropItemName?.trim() || item?.name?.trim() || '알 수 없음'
                        const partySize = Math.max(1, dr.partySize ?? 1)
                        const key = `${dr.dropItemId}__${dr.characterId}__${partySize}__${dr.storage ?? ''}`
                        const prev = dropItemMap.get(key) ?? {
                          dropItemId: dr.dropItemId,
                          dropItemName: name,
                          characterId: dr.characterId,
                          quantity: 0,
                          totalPrice: 0,
                          partySize,
                          memo: dr.memo
                        }
                        dropItemMap.set(key, {
                          dropItemId: dr.dropItemId,
                          dropItemName: prev.dropItemName || name,
                          characterId: dr.characterId,
                          quantity: prev.quantity + dr.quantity,
                          totalPrice: prev.totalPrice + price * dr.quantity,
                          partySize,
                          memo: prev.memo || dr.memo,
                          ...(dr.storage && { storage: dr.storage })
                        })
                      }
                      const computedDropItems = Array.from(dropItemMap.values())

                      let recToView: WeeklyIncomeRecord
                      if (historyRecord) {
                        recToView = {
                          ...historyRecord,
                          ledgerNet:
                            historyRecord.ledgerNet !== undefined && historyRecord.ledgerNet !== 0
                              ? historyRecord.ledgerNet
                              : swLedger,
                          characterIncomes:
                            historyRecord.characterIncomes &&
                            historyRecord.characterIncomes.length > 0
                              ? historyRecord.characterIncomes
                              : computedCharacterIncomes,
                          bossIncomes:
                            historyRecord.bossIncomes && historyRecord.bossIncomes.length > 0
                              ? historyRecord.bossIncomes
                              : computedBossIncomes,
                          dropItems:
                            historyRecord.dropItems && historyRecord.dropItems.length > 0
                              ? historyRecord.dropItems
                              : computedDropItems
                        }
                      } else {
                        recToView = {
                          id: sw.weekKey,
                          weekKey: sw.weekKey,
                          weekEnd: new Date(
                            new Date(sw.weekKey + 'T00:00:00+09:00').getTime() + 6 * 86400000
                          ).toISOString(),
                          crystalIncome: swCrystal,
                          dropIncome: swDrop,
                          ledgerNet: swLedger,
                          weeklyBossIncome: sw.crystalIncome - (sw.monthlyBossIncome ?? 0),
                          monthlyBossIncome: sw.monthlyBossIncome ?? 0,
                          characterIncomes: computedCharacterIncomes,
                          bossIncomes: computedBossIncomes,
                          dropItems: computedDropItems
                        }
                      }

                      setSelectedScoreboardRecord(recToView)
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/20 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-xs"
                    title="결산 스코어보드 보기"
                  >
                    <Trophy size={14} className="text-amber-500 shrink-0" />
                    <span>결산 보기</span>
                  </button>
                </div>
              )}

              <div className="text-center">
                <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1">
                  총 수익
                </p>
                <p className="text-3xl font-extrabold text-income-600 dark:text-white leading-none tracking-tight">
                  {formatMeso(swTotal)}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5 tabular-nums">
                  {swTotal.toLocaleString()} 메소
                </p>
              </div>
              {swIsCurrent && expectedIncome > 0 && (
                <div className="absolute right-0 top-0 text-right bg-income-50 dark:bg-income-900/20 px-3 py-2 rounded-xl">
                  <p className="text-[10px] text-income-400 mb-0.5 font-medium">예상 수익</p>
                  <p className="text-sm font-bold text-income-500">{formatMeso(expectedIncome)}</p>
                </div>
              )}
              {!swIsCurrent &&
                weekNavIdx < allWeeks.length - 1 &&
                (() => {
                  const compareWeek = allWeeks[weekNavIdx + 1]
                  const compareTotal =
                    compareWeek.crystalIncome + compareWeek.dropIncome + compareWeek.ledgerNet
                  const diff = swTotal - compareTotal
                  if (compareTotal === 0) return null
                  const { startMs: compareStartMs } = getWeekRangeMs(compareWeek.weekKey)
                  const compareDiffWeeks = Math.round((swStartMs - compareStartMs) / weekMs)
                  const compareLabel =
                    compareDiffWeeks === 1 ? '전주 대비' : `${compareDiffWeeks}주 전 대비`
                  return (
                    <div
                      className={`absolute right-0 top-0 text-right px-3 py-2 rounded-xl ${diff >= 0 ? 'bg-income-50 dark:bg-income-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}
                    >
                      <p className="text-[10px] text-gray-400 mb-0.5 font-medium">{compareLabel}</p>
                      <p
                        className={`text-sm font-bold ${diff >= 0 ? 'text-income-500' : 'text-red-400'}`}
                      >
                        {diff >= 0 ? '▲' : '▼'} {formatMeso(Math.abs(diff))}
                      </p>
                    </div>
                  )
                })()}
            </div>
            {/* 수익 발생 / 손실 발생 바 */}
            {swCrystal + swDrop > 0 &&
              (() => {
                const hasLoss = swLedger < 0
                const ledgerAbs = Math.abs(swLedger)
                const incomeBase = swCrystal + swDrop

                if (!hasLoss) {
                  // swCardBase 기준(카드 퍼센트와 일치)
                  const swCardBase = swLedger > 0 ? incomeBase + swLedger : incomeBase
                  // 표시용 퍼센트는 반올림하되, 바 폭은 반올림하지 않은 비율을 쓴다
                  // (조각마다 반올림하면 합이 100%에 못 미쳐 바가 덜 차는 문제가 생긴다)
                  const crystalRatio = (swCrystal / swCardBase) * 100
                  const dropRatio = (swDrop / swCardBase) * 100
                  const ledgerRatio = swLedger > 0 ? (swLedger / swCardBase) * 100 : 0
                  // 마지막 조각이 남은 폭을 모두 채워 오차를 흡수한다
                  const dropBarWidth = ledgerRatio > 0 ? dropRatio : Math.max(0, 100 - crystalRatio)
                  const ledgerBarWidth = Math.max(0, 100 - crystalRatio - dropRatio)
                  const crystalW = Math.round(crystalRatio)
                  const dropW = Math.round(dropRatio)
                  const ledgerPct = Math.round(ledgerRatio)
                  return (
                    <div className="mb-4">
                      <div className="flex justify-between items-center mb-1.5">
                        <p className="text-[11px] text-gray-500 dark:text-gray-300 font-medium">
                          수익 발생
                        </p>
                      </div>
                      <div className="relative h-5 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700">
                        <div
                          className="absolute top-0 left-0 h-full flex items-center justify-center transition-[width,left]"
                          style={{
                            width: `${crystalRatio}%`,
                            background:
                              'linear-gradient(90deg, var(--color-income-700), var(--color-income-400))'
                          }}
                        >
                          {crystalW >= 10 && (
                            <span
                              className="text-[9px] text-white font-bold"
                              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                            >
                              {crystalW}%
                            </span>
                          )}
                        </div>
                        <div
                          className="absolute top-0 h-full flex items-center justify-center transition-[width,left]"
                          style={{
                            left: `${crystalRatio}%`,
                            width: `${dropBarWidth}%`,
                            background:
                              'linear-gradient(90deg, var(--color-emerald-600), var(--color-emerald-500))'
                          }}
                        >
                          {dropW >= 6 && (
                            <span
                              className="text-[9px] text-white font-bold"
                              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                            >
                              {dropW}%
                            </span>
                          )}
                        </div>
                        {ledgerRatio > 0 && (
                          <div
                            className="absolute top-0 h-full flex items-center justify-center transition-[width,left]"
                            style={{
                              left: `${crystalRatio + dropRatio}%`,
                              width: `${ledgerBarWidth}%`,
                              background:
                                'linear-gradient(90deg, var(--color-amber-600), var(--color-amber-400))'
                            }}
                          >
                            {ledgerPct >= 6 && (
                              <span
                                className="text-[9px] text-white font-bold"
                                style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                              >
                                {ledgerPct}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex gap-3 mt-1">
                        <span className="text-[10px] text-income-400 font-medium">
                          결정 {crystalW}%
                        </span>
                        {dropW > 0 && (
                          <span className="text-[10px] text-emerald-400 font-medium">
                            드롭 {dropW}%
                          </span>
                        )}
                        {ledgerPct > 0 && (
                          <span className="text-[10px] text-amber-400 font-medium">
                            가계부 +{ledgerPct}%
                          </span>
                        )}
                      </div>
                    </div>
                  )
                }

                // 양방향: 좌=수익 / 우=손실 (카드와 동일한 incomeBase 기준)
                const grandTotal = incomeBase + ledgerAbs
                const incomeSideW = grandTotal > 0 ? (incomeBase / grandTotal) * 100 : 0
                const lossSideW = grandTotal > 0 ? (ledgerAbs / grandTotal) * 100 : 0
                const crystalBarW = incomeBase > 0 ? (swCrystal / incomeBase) * incomeSideW : 0
                const dropBarW = incomeBase > 0 ? (swDrop / incomeBase) * incomeSideW : 0
                // 카드 기준 퍼센트 (incomeBase 대비)
                const crystalPct = Math.round((swCrystal / incomeBase) * 100)
                const dropPct = Math.round((swDrop / incomeBase) * 100)
                const lossPct = Math.round((ledgerAbs / incomeBase) * 100)

                return (
                  <div className="mb-4">
                    <div className="flex justify-between items-center mb-1.5">
                      <p className="text-[11px] text-gray-500 dark:text-gray-300 font-medium">
                        수익 발생
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-300 font-medium">
                        손실 발생
                      </p>
                    </div>
                    <div className="relative h-5 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700">
                      <div
                        className="absolute top-0 left-0 h-full flex items-center justify-center transition-[width,left]"
                        style={{
                          width: `${crystalBarW}%`,
                          background:
                            'linear-gradient(90deg, var(--color-income-700), var(--color-income-400))'
                        }}
                      >
                        {crystalBarW >= 8 && (
                          <span
                            className="text-[9px] text-white font-bold"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                          >
                            {crystalPct}%
                          </span>
                        )}
                      </div>
                      <div
                        className="absolute top-0 h-full flex items-center justify-center transition-[width,left]"
                        style={{
                          left: `${crystalBarW}%`,
                          width: `${dropBarW}%`,
                          background:
                            'linear-gradient(90deg, var(--color-emerald-600), var(--color-emerald-500))'
                        }}
                      >
                        {dropBarW >= 6 && (
                          <span
                            className="text-[9px] text-white font-bold"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                          >
                            {dropPct}%
                          </span>
                        )}
                      </div>
                      <div
                        className="absolute top-0 right-0 h-full flex items-center justify-center transition-[width,left]"
                        style={{
                          width: `${lossSideW}%`,
                          background:
                            'linear-gradient(90deg, var(--color-red-300), var(--color-red-500))'
                        }}
                      >
                        {lossSideW >= 6 && (
                          <span
                            className="text-[9px] text-white font-bold"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                          >
                            -{lossPct}%
                          </span>
                        )}
                      </div>
                      <div
                        className="absolute top-0 h-full z-10"
                        style={{
                          left: `${incomeSideW}%`,
                          width: '2px',
                          background: 'color-mix(in oklab, var(--color-gray-400) 80%, transparent)',
                          transform: 'translateX(-1px)'
                        }}
                      />
                    </div>
                    <div className="flex justify-between mt-1">
                      <div className="flex gap-3">
                        <span className="text-[10px] text-income-400 font-medium">
                          결정 {crystalPct}%
                        </span>
                        {dropPct > 0 && (
                          <span className="text-[10px] text-emerald-400 font-medium">
                            드롭 {dropPct}%
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-red-400 font-medium">손실 -{lossPct}%</span>
                    </div>
                  </div>
                )
              })()}
            {/* 세부 항목 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div
                className="bg-income-50 dark:bg-income-900/30 rounded-xl p-3.5 border border-income-100 dark:border-income-800/50 cursor-pointer select-none transition-colors hover:border-income-300 dark:hover:border-income-600"
                onClick={() => setBreakdownOpen((v) => !v)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-income-600 dark:text-income-400 flex items-center gap-1">
                    결정
                    {weekCharCrystalList.length > 0 && (
                      <span className="text-[9px] opacity-50">
                        {crystalBreakdownOpen ? '▲' : '▼'}
                      </span>
                    )}
                  </p>
                  {swCrystal + swDrop > 0 && (
                    <span className="text-[10px] text-income-500 dark:text-income-400 font-semibold">
                      {Math.round(
                        (swCrystal /
                          (swLedger > 0 ? swCrystal + swDrop + swLedger : swCrystal + swDrop)) *
                          100
                      )}
                      %
                    </span>
                  )}
                </div>
                <p className="text-xl font-extrabold text-income-700 dark:text-income-300 leading-none">
                  {formatMeso(swCrystal)}
                </p>
                <p className="text-[10px] text-income-500/70 dark:text-income-400/70 mt-1 tabular-nums">
                  {swCrystal.toLocaleString()} 메소
                </p>
                <Collapsible open={crystalBreakdownOpen && weekCharCrystalList.length > 0}>
                  <div
                    className="mt-3 pt-3 border-t border-income-200 dark:border-income-700 space-y-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-[10px] font-semibold text-income-500 dark:text-income-400 mb-1.5">
                      캐릭터별 기여
                    </p>
                    {weekCharCrystalList.map((c) => {
                      const pct = swCrystal > 0 ? Math.round((c.amount / swCrystal) * 100) : 0
                      return (
                        <div key={c.id}>
                          <div className="flex items-center justify-between mb-0.5">
                            <ContributionName
                              name={c.name}
                              worldName={resolve(c.id, c.worldName)}
                            />
                            <span className="text-[10px] text-income-500 dark:text-income-400 font-semibold shrink-0">
                              {formatMeso(c.amount)} <span className="opacity-60">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden bg-income-100 dark:bg-income-800/50">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${pct}%`,
                                background:
                                  'linear-gradient(90deg, var(--color-income-700), var(--color-income-400))'
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Collapsible>
                <Collapsible open={crystalBreakdownOpen && weekCharCrystalList.length === 0}>
                  <p className="mt-2 text-[10px] text-income-400/70 dark:text-income-500">
                    이 주차에 보스 클리어 기록이 없습니다
                  </p>
                </Collapsible>
              </div>
              <div
                className="bg-emerald-50 dark:bg-emerald-900/30 rounded-xl p-3.5 border border-emerald-100 dark:border-emerald-800/50 cursor-pointer select-none transition-colors hover:border-emerald-300 dark:hover:border-emerald-600"
                onClick={() => setBreakdownOpen((v) => !v)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    드롭 아이템
                    {(swDrop > 0 || swStoredCount > 0) && (
                      <span className="text-[9px] opacity-50">{dropBreakdownOpen ? '▲' : '▼'}</span>
                    )}
                  </p>
                  {swCrystal + swDrop > 0 && (
                    <span className="text-[10px] text-emerald-500 dark:text-emerald-400 font-semibold">
                      {Math.round(
                        (swDrop /
                          (swLedger > 0 ? swCrystal + swDrop + swLedger : swCrystal + swDrop)) *
                          100
                      )}
                      %
                    </span>
                  )}
                </div>
                {swDrop > 0 ? (
                  <>
                    <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 leading-none">
                      {formatMeso(swDrop)}
                    </p>
                    <p className="text-[10px] text-emerald-600/60 dark:text-emerald-400/70 mt-1 tabular-nums">
                      {swDrop.toLocaleString()} 메소
                    </p>
                  </>
                ) : (
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1.5">
                    {swStoredCount > 0
                      ? `수익 없음 · 보관함 기록 ${swStoredCount}개`
                      : '최근 획득한 주요 아이템 없음'}
                  </p>
                )}
                <Collapsible open={dropBreakdownOpen && (swDrop > 0 || swStoredCount > 0)}>
                  {() => {
                    // 같은 아이템도 파티 인원이 다르면 따로 보여 준다 (1인당 수익이 달라진다)
                    const itemList = buildDropPartySummaryFromDetails(swDropDetails)
                    return (
                      <div
                        className="mt-3 pt-3 border-t border-emerald-200 dark:border-emerald-700"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {itemList.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 mb-1.5">
                              아이템별
                            </p>
                            <div className="space-y-1">
                              {itemList.map((it) => (
                                <div
                                  key={it.id}
                                  className="flex items-center justify-between text-[10px]"
                                >
                                  <span className="flex min-w-0 max-w-[70%] items-center gap-1">
                                    <span className="truncate text-emerald-700 dark:text-emerald-300">
                                      {it.name}
                                    </span>
                                    <span className="shrink-0 text-emerald-600/60 dark:text-emerald-400/60">
                                      {it.partySize}인{it.qty > 1 ? ` ×${it.qty}` : ''}
                                    </span>
                                  </span>
                                  {storageAmountLabel(it.storage) ? (
                                    <span className="text-slate-500 dark:text-slate-400 font-semibold shrink-0">
                                      {storageAmountLabel(it.storage)}
                                    </span>
                                  ) : (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                                      {formatMeso(it.total)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  }}
                </Collapsible>
              </div>
              <div
                className="bg-amber-50 dark:bg-amber-900/30 rounded-xl p-3.5 border border-amber-100 dark:border-amber-800/50 cursor-pointer select-none transition-colors hover:border-amber-300 dark:hover:border-amber-600"
                onClick={() => setBreakdownOpen((v) => !v)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-300 flex items-center gap-1">
                    가계부 순이익
                    {swLedger !== 0 && (
                      <span className="text-[9px] opacity-50">
                        {ledgerBreakdownOpen ? '▲' : '▼'}
                      </span>
                    )}
                  </p>
                  {swCrystal + swDrop > 0 && (
                    <span
                      className={`text-[10px] font-semibold ${swLedger >= 0 ? 'text-amber-500 dark:text-amber-300' : 'text-red-400 dark:text-red-400'}`}
                    >
                      {swLedger >= 0 ? '+' : ''}
                      {Math.round(
                        (swLedger /
                          (swLedger > 0 ? swCrystal + swDrop + swLedger : swCrystal + swDrop)) *
                          100
                      )}
                      %
                    </span>
                  )}
                </div>
                <p
                  className={`text-xl font-extrabold leading-none ${swLedger >= 0 ? 'text-amber-700 dark:text-amber-200' : 'text-red-500 dark:text-red-300'}`}
                >
                  {formatMeso(swLedger)}
                </p>
                <p className="text-[10px] text-amber-700/70 dark:text-amber-200/70 mt-1 tabular-nums">
                  {swLedger.toLocaleString()} 메소
                </p>
                <Collapsible open={ledgerBreakdownOpen && swLedger !== 0}>
                  {() => {
                    const { startMs, endMs } = getWeekRangeMs(sw.weekKey)
                    const swEntries = entries.filter((e) => {
                      const t = new Date(e.date).getTime()
                      return t >= startMs && t < endMs
                    })
                    const incomeByCategory = new Map<string, number>()
                    const expenseByCategory = new Map<string, number>()
                    for (const e of swEntries) {
                      if (e.type === 'income') {
                        incomeByCategory.set(
                          e.category,
                          (incomeByCategory.get(e.category) ?? 0) + e.amount
                        )
                      } else {
                        expenseByCategory.set(
                          e.category,
                          (expenseByCategory.get(e.category) ?? 0) + e.amount
                        )
                      }
                    }
                    const incList = Array.from(incomeByCategory.entries()).sort(
                      (a, b) => b[1] - a[1]
                    )
                    const expList = Array.from(expenseByCategory.entries()).sort(
                      (a, b) => b[1] - a[1]
                    )
                    const totalInc = incList.reduce((s, [, v]) => s + v, 0)
                    const totalExp = expList.reduce((s, [, v]) => s + v, 0)
                    return (
                      <div
                        className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-700 space-y-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {incList.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 mb-1.5">
                              수입
                            </p>
                            <div className="space-y-1">
                              {incList.map(([cat, amt]) => (
                                <div
                                  key={cat}
                                  className="flex items-center justify-between text-[10px]"
                                >
                                  <span className="text-gray-600 dark:text-gray-300 truncate max-w-[55%]">
                                    {cat}
                                  </span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                                    +{formatMeso(amt)}{' '}
                                    <span className="opacity-50">
                                      ({totalInc > 0 ? Math.round((amt / totalInc) * 100) : 0}%)
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {expList.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-red-400 dark:text-red-400 mb-1.5">
                              지출
                            </p>
                            <div className="space-y-1">
                              {expList.map(([cat, amt]) => (
                                <div
                                  key={cat}
                                  className="flex items-center justify-between text-[10px]"
                                >
                                  <span className="text-gray-600 dark:text-gray-300 truncate max-w-[55%]">
                                    {cat}
                                  </span>
                                  <span className="text-red-500 dark:text-red-400 font-semibold shrink-0">
                                    -{formatMeso(amt)}{' '}
                                    <span className="opacity-50">
                                      ({totalExp > 0 ? Math.round((amt / totalExp) * 100) : 0}%)
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {incList.length === 0 && expList.length === 0 && (
                          <p className="text-[10px] text-amber-400/70">
                            이 주차에 가계부 기록이 없습니다
                          </p>
                        )}
                      </div>
                    )
                  }}
                </Collapsible>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5">
            <div className="relative flex items-center justify-between mb-4 min-h-[56px]">
              <button
                type="button"
                onClick={goSummaryMonthPrev}
                disabled={summaryMonthIdx <= 0}
                className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition text-gray-500 shrink-0"
                title="이전 달"
              >
                <ChevronLeft size={18} />
              </button>

              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                <p
                  className={`text-[11px] font-semibold mb-0.5 ${
                    summaryMonthIsCurrent ? 'text-orange-500' : 'text-gray-400'
                  }`}
                >
                  {summaryMonthStatus}
                </p>
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
                  {monthLabelFull(summaryMonth)}
                </p>
                {summaryMonthAppliedWeeks && (
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1">
                    {summaryMonthAppliedWeeks}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!summaryMonthIsCurrent && (
                  <button
                    type="button"
                    onClick={() => setSummaryMonth(currentMonthKey)}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-orange-50 hover:bg-orange-100 dark:bg-orange-900/30 dark:hover:bg-orange-900/50 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-500/30 transition shadow-2xs whitespace-nowrap active:scale-95"
                    title="이번 달로 이동"
                  >
                    이번 달로
                  </button>
                )}
                <button
                  type="button"
                  onClick={goSummaryMonthNext}
                  disabled={summaryMonthIdx >= allMonthKeys.length - 1}
                  className="w-9 h-9 flex items-center justify-center rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition text-gray-500"
                  title="다음 달"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
            {/* 총 수익 강조 */}
            <div className="relative flex items-start justify-center mb-4 pb-4 border-b border-gray-100 dark:border-gray-700">
              <div className="text-center">
                <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1">
                  총 수익
                </p>
                <p className="text-3xl font-extrabold text-income-600 dark:text-white leading-none tracking-tight">
                  {formatMeso(summaryMonthTotal)}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5 tabular-nums">
                  {summaryMonthTotal.toLocaleString()} 메소
                </p>
              </div>
            </div>
            {/* 수입 구성 / 손실 양방향 바 */}
            {summaryIncomeBase > 0 &&
              (() => {
                const hasLoss = summaryMonthData.ledgerNet < 0
                const ledgerAbs = Math.abs(summaryMonthData.ledgerNet)

                if (!hasLoss) {
                  // 단방향: summaryCardBase 기준(카드 퍼센트와 일치)
                  // 표시용 퍼센트는 반올림하되, 바 폭은 반올림하지 않은 비율을 쓴다
                  // (조각마다 반올림하면 합이 100%에 못 미쳐 바가 덜 차는 문제가 생긴다)
                  const crystalRatio = (summaryMonthData.crystalIncome / summaryCardBase) * 100
                  const dropRatio = (summaryMonthData.dropIncome / summaryCardBase) * 100
                  const ledgerRatio =
                    summaryMonthData.ledgerNet > 0
                      ? (summaryMonthData.ledgerNet / summaryCardBase) * 100
                      : 0
                  // 마지막 조각이 남은 폭을 모두 채워 오차를 흡수한다
                  const dropBarWidth = ledgerRatio > 0 ? dropRatio : Math.max(0, 100 - crystalRatio)
                  const ledgerBarWidth = Math.max(0, 100 - crystalRatio - dropRatio)
                  const crystalW = Math.round(crystalRatio)
                  const dropW = Math.round(dropRatio)
                  const ledgerPct = Math.round(ledgerRatio)

                  return (
                    <div className="mb-4">
                      <div className="flex justify-between items-center mb-1.5">
                        <p className="text-[11px] text-gray-500 dark:text-gray-300 font-medium">
                          수익 발생
                        </p>
                      </div>
                      <div className="relative h-5 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700">
                        <div
                          className="absolute top-0 left-0 h-full flex items-center justify-center transition-[width,left]"
                          style={{
                            width: `${crystalRatio}%`,
                            background:
                              'linear-gradient(90deg, var(--color-income-700), var(--color-income-400))'
                          }}
                        >
                          {crystalW >= 10 && (
                            <span
                              className="text-[9px] text-white font-bold"
                              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                            >
                              {crystalW}%
                            </span>
                          )}
                        </div>
                        <div
                          className="absolute top-0 h-full flex items-center justify-center transition-[width,left]"
                          style={{
                            left: `${crystalRatio}%`,
                            width: `${dropBarWidth}%`,
                            background:
                              'linear-gradient(90deg, var(--color-emerald-600), var(--color-emerald-500))'
                          }}
                        >
                          {dropW >= 6 && (
                            <span
                              className="text-[9px] text-white font-bold"
                              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                            >
                              {dropW}%
                            </span>
                          )}
                        </div>
                        {ledgerRatio > 0 && (
                          <div
                            className="absolute top-0 h-full flex items-center justify-center transition-[width,left]"
                            style={{
                              left: `${crystalRatio + dropRatio}%`,
                              width: `${ledgerBarWidth}%`,
                              background:
                                'linear-gradient(90deg, var(--color-amber-600), var(--color-amber-400))'
                            }}
                          >
                            {ledgerPct >= 6 && (
                              <span
                                className="text-[9px] text-white font-bold"
                                style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                              >
                                {ledgerPct}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex gap-3 mt-1">
                        <span className="text-[10px] text-income-400 font-medium">
                          결정 {crystalW}%
                        </span>
                        {dropW > 0 && (
                          <span className="text-[10px] text-emerald-400 font-medium">
                            드롭 {dropW}%
                          </span>
                        )}
                        {ledgerPct > 0 && (
                          <span className="text-[10px] text-amber-400 font-medium">
                            가계부 +{ledgerPct}%
                          </span>
                        )}
                      </div>
                    </div>
                  )
                }

                // ── 양방향: 좌=수익 / 우=손실 (카드와 동일한 incomeBase 기준) ──
                const incomeTotal = summaryMonthData.crystalIncome + summaryMonthData.dropIncome
                const grandTotal = incomeTotal + ledgerAbs
                const incomeSideW = grandTotal > 0 ? (incomeTotal / grandTotal) * 100 : 0
                const lossSideW = grandTotal > 0 ? (ledgerAbs / grandTotal) * 100 : 0
                const crystalBarW =
                  incomeTotal > 0 ? (summaryMonthData.crystalIncome / incomeTotal) * incomeSideW : 0
                const dropBarW =
                  incomeTotal > 0 ? (summaryMonthData.dropIncome / incomeTotal) * incomeSideW : 0
                const crystalPct = Math.round((summaryMonthData.crystalIncome / incomeTotal) * 100)
                const dropPct = Math.round((summaryMonthData.dropIncome / incomeTotal) * 100)
                const lossPct = Math.round((ledgerAbs / incomeTotal) * 100)

                return (
                  <div className="mb-4">
                    <div className="flex justify-between items-center mb-1.5">
                      <p className="text-[11px] text-gray-500 dark:text-gray-300 font-medium">
                        수익 발생
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-gray-300 font-medium">
                        손실 발생
                      </p>
                    </div>
                    <div className="relative h-5 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700">
                      <div
                        className="absolute top-0 left-0 h-full flex items-center justify-center transition-[width,left]"
                        style={{
                          width: `${crystalBarW}%`,
                          background:
                            'linear-gradient(90deg, var(--color-income-700), var(--color-income-400))'
                        }}
                      >
                        {crystalBarW >= 8 && (
                          <span
                            className="text-[9px] text-white font-bold"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                          >
                            {crystalPct}%
                          </span>
                        )}
                      </div>
                      <div
                        className="absolute top-0 h-full flex items-center justify-center transition-[width,left]"
                        style={{
                          left: `${crystalBarW}%`,
                          width: `${dropBarW}%`,
                          background:
                            'linear-gradient(90deg, var(--color-emerald-600), var(--color-emerald-500))'
                        }}
                      >
                        {dropBarW >= 6 && (
                          <span
                            className="text-[9px] text-white font-bold"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                          >
                            {dropPct}%
                          </span>
                        )}
                      </div>
                      <div
                        className="absolute top-0 right-0 h-full flex items-center justify-center transition-[width,left]"
                        style={{
                          width: `${lossSideW}%`,
                          background:
                            'linear-gradient(90deg, var(--color-red-300), var(--color-red-500))'
                        }}
                      >
                        {lossSideW >= 6 && (
                          <span
                            className="text-[9px] text-white font-bold"
                            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                          >
                            -{lossPct}%
                          </span>
                        )}
                      </div>
                      <div
                        className="absolute top-0 h-full z-10"
                        style={{
                          left: `${incomeSideW}%`,
                          width: '2px',
                          background: 'color-mix(in oklab, var(--color-gray-400) 80%, transparent)',
                          transform: 'translateX(-1px)'
                        }}
                      />
                    </div>
                    <div className="flex justify-between mt-1">
                      <div className="flex gap-3">
                        <span className="text-[10px] text-income-400 font-medium">
                          결정 {crystalPct}%
                        </span>
                        {dropPct > 0 && (
                          <span className="text-[10px] text-emerald-400 font-medium">
                            드롭 {dropPct}%
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-red-400 font-medium">손실 -{lossPct}%</span>
                    </div>
                  </div>
                )
              })()}
            {/* 세부 항목 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div
                className="bg-income-50 dark:bg-income-900/30 rounded-xl p-3.5 border border-income-100 dark:border-income-800/50 cursor-pointer select-none transition-colors hover:border-income-300 dark:hover:border-income-600"
                onClick={() => setBreakdownOpen((v) => !v)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-income-600 dark:text-income-400 flex items-center gap-1">
                    결정
                    {monthCharCrystalList.length > 0 && (
                      <span className="text-[9px] opacity-50">
                        {crystalBreakdownOpen ? '▲' : '▼'}
                      </span>
                    )}
                  </p>
                  {summaryIncomeBase > 0 && (
                    <span className="text-[10px] text-income-500 dark:text-income-400 font-semibold">
                      {summaryCrystalPct}%
                    </span>
                  )}
                </div>
                <p className="text-xl font-extrabold text-income-700 dark:text-income-300 leading-none">
                  {formatMeso(summaryMonthData.crystalIncome)}
                </p>
                <p className="text-[10px] text-income-500/70 dark:text-income-400/70 mt-1 tabular-nums">
                  {summaryMonthData.crystalIncome.toLocaleString()} 메소
                </p>
                <Collapsible open={crystalBreakdownOpen && monthCharCrystalList.length > 0}>
                  <div
                    className="mt-3 pt-3 border-t border-income-200 dark:border-income-700 space-y-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-[10px] font-semibold text-income-500 dark:text-income-400 mb-1.5">
                      캐릭터별 기여
                    </p>
                    {monthCharCrystalList.map((c) => {
                      const total = summaryMonthData.crystalIncome
                      const pct = total > 0 ? Math.round((c.amount / total) * 100) : 0
                      return (
                        <div key={c.id}>
                          <div className="flex items-center justify-between mb-0.5">
                            <ContributionName
                              name={c.name}
                              worldName={resolve(c.id, c.worldName)}
                            />
                            <span className="text-[10px] text-income-500 dark:text-income-400 font-semibold shrink-0">
                              {formatMeso(c.amount)} <span className="opacity-60">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full overflow-hidden bg-income-100 dark:bg-income-800/50">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${pct}%`,
                                background:
                                  'linear-gradient(90deg, var(--color-income-700), var(--color-income-400))'
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Collapsible>
                <Collapsible open={crystalBreakdownOpen && monthCharCrystalList.length === 0}>
                  <p className="mt-2 text-[10px] text-income-400/70 dark:text-income-500">
                    이 달에 보스 클리어 기록이 없습니다
                  </p>
                </Collapsible>
              </div>
              <div
                className="bg-emerald-50 dark:bg-emerald-900/30 rounded-xl p-3.5 border border-emerald-100 dark:border-emerald-800/50 cursor-pointer select-none transition-colors hover:border-emerald-300 dark:hover:border-emerald-600"
                onClick={() => setBreakdownOpen((v) => !v)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    드롭 아이템
                    {(summaryMonthData.dropIncome > 0 || summaryMonthStoredCount > 0) && (
                      <span className="text-[9px] opacity-50">{dropBreakdownOpen ? '▲' : '▼'}</span>
                    )}
                  </p>
                  {summaryIncomeBase > 0 && (
                    <span className="text-[10px] text-emerald-500 dark:text-emerald-400 font-semibold">
                      {summaryDropPct}%
                    </span>
                  )}
                </div>
                {summaryMonthData.dropIncome > 0 ? (
                  <>
                    <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-200 leading-none">
                      {formatMeso(summaryMonthData.dropIncome)}
                    </p>
                    <p className="text-[10px] text-emerald-600/60 dark:text-emerald-400/70 mt-1 tabular-nums">
                      {summaryMonthData.dropIncome.toLocaleString()} 메소
                    </p>
                  </>
                ) : (
                  <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1.5">
                    {summaryMonthStoredCount > 0
                      ? `수익 없음 · 보관함 기록 ${summaryMonthStoredCount}개`
                      : '최근 획득한 주요 아이템 없음'}
                  </p>
                )}
                <Collapsible
                  open={
                    dropBreakdownOpen &&
                    (summaryMonthData.dropIncome > 0 || summaryMonthStoredCount > 0)
                  }
                >
                  {() => {
                    // 같은 아이템도 파티 인원이 다르면 따로 보여 준다 (1인당 수익이 달라진다)
                    const itemList = buildDropPartySummaryFromDetails(summaryMonthDropDetails)
                    return (
                      <div
                        className="mt-3 pt-3 border-t border-emerald-200 dark:border-emerald-700"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {itemList.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 mb-1.5">
                              아이템별
                            </p>
                            <div className="space-y-1">
                              {itemList.map((it) => (
                                <div
                                  key={it.id}
                                  className="flex items-center justify-between text-[10px]"
                                >
                                  <span className="flex min-w-0 max-w-[70%] items-center gap-1">
                                    <span className="truncate text-emerald-700 dark:text-emerald-300">
                                      {it.name}
                                    </span>
                                    <span className="shrink-0 text-emerald-600/60 dark:text-emerald-400/60">
                                      {it.partySize}인{it.qty > 1 ? ` ×${it.qty}` : ''}
                                    </span>
                                  </span>
                                  {storageAmountLabel(it.storage) ? (
                                    <span className="text-slate-500 dark:text-slate-400 font-semibold shrink-0">
                                      {storageAmountLabel(it.storage)}
                                    </span>
                                  ) : (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                                      {formatMeso(it.total)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  }}
                </Collapsible>
              </div>
              <div
                className="bg-amber-50 dark:bg-amber-900/30 rounded-xl p-3.5 border border-amber-100 dark:border-amber-800/50 cursor-pointer select-none transition-colors hover:border-amber-300 dark:hover:border-amber-600"
                onClick={() => setBreakdownOpen((v) => !v)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                    가계부 순이익
                    {summaryMonthData.ledgerNet !== 0 && (
                      <span className="text-[9px] opacity-50">
                        {ledgerBreakdownOpen ? '▲' : '▼'}
                      </span>
                    )}
                  </p>
                  {summaryIncomeBase > 0 && (
                    <span
                      className={`text-[10px] font-semibold ${summaryMonthData.ledgerNet >= 0 ? 'text-amber-500 dark:text-amber-300' : 'text-red-400 dark:text-red-400'}`}
                    >
                      {summaryMonthData.ledgerNet >= 0 ? '+' : ''}
                      {summaryLedgerPct}%
                    </span>
                  )}
                </div>
                <p
                  className={`text-xl font-extrabold leading-none ${summaryMonthData.ledgerNet >= 0 ? 'text-amber-700 dark:text-amber-100' : 'text-red-500 dark:text-red-300'}`}
                >
                  {formatMeso(summaryMonthData.ledgerNet)}
                </p>
                <p className="text-[10px] text-amber-700/70 dark:text-amber-200/70 mt-1 tabular-nums">
                  {summaryMonthData.ledgerNet.toLocaleString()} 메소
                </p>
                <Collapsible open={ledgerBreakdownOpen && summaryMonthData.ledgerNet !== 0}>
                  {() => {
                    const monthEntries = entries.filter((e) => {
                      const weekKey = getWeekKeyFromDate(e.date)
                      return getMonthKey(weekKey) === summaryMonth
                    })
                    const incomeByCategory = new Map<string, number>()
                    const expenseByCategory = new Map<string, number>()
                    for (const e of monthEntries) {
                      if (e.type === 'income')
                        incomeByCategory.set(
                          e.category,
                          (incomeByCategory.get(e.category) ?? 0) + e.amount
                        )
                      else
                        expenseByCategory.set(
                          e.category,
                          (expenseByCategory.get(e.category) ?? 0) + e.amount
                        )
                    }
                    const incList = Array.from(incomeByCategory.entries()).sort(
                      (a, b) => b[1] - a[1]
                    )
                    const expList = Array.from(expenseByCategory.entries()).sort(
                      (a, b) => b[1] - a[1]
                    )
                    const totalInc = incList.reduce((s, [, v]) => s + v, 0)
                    const totalExp = expList.reduce((s, [, v]) => s + v, 0)
                    return (
                      <div
                        className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-700 space-y-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {incList.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 mb-1.5">
                              수입
                            </p>
                            <div className="space-y-1">
                              {incList.map(([cat, amt]) => (
                                <div
                                  key={cat}
                                  className="flex items-center justify-between text-[10px]"
                                >
                                  <span className="text-gray-600 dark:text-gray-300 truncate max-w-[55%]">
                                    {cat}
                                  </span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">
                                    +{formatMeso(amt)}{' '}
                                    <span className="opacity-50">
                                      ({totalInc > 0 ? Math.round((amt / totalInc) * 100) : 0}%)
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {expList.length > 0 && (
                          <div>
                            <p className="text-[10px] font-semibold text-red-400 dark:text-red-400 mb-1.5">
                              지출
                            </p>
                            <div className="space-y-1">
                              {expList.map(([cat, amt]) => (
                                <div
                                  key={cat}
                                  className="flex items-center justify-between text-[10px]"
                                >
                                  <span className="text-gray-600 dark:text-gray-300 truncate max-w-[55%]">
                                    {cat}
                                  </span>
                                  <span className="text-red-500 dark:text-red-400 font-semibold shrink-0">
                                    -{formatMeso(amt)}{' '}
                                    <span className="opacity-50">
                                      ({totalExp > 0 ? Math.round((amt / totalExp) * 100) : 0}%)
                                    </span>
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {incList.length === 0 && expList.length === 0 && (
                          <p className="text-[10px] text-amber-400/70">
                            이 달에 가계부 기록이 없습니다
                          </p>
                        )}
                      </div>
                    )
                  }}
                </Collapsible>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 수익 추이 차트 (탭: 주간 / 월간) ── */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow dark:bg-gray-800 dark:border-gray-600 overflow-hidden">
        <div className="flex gap-1.5 p-2 border-b border-gray-200 dark:border-gray-600 bg-gray-100/70 dark:bg-gray-900/40">
          <button
            onClick={() => {
              setChartTab('week')
              setWeekChartOffset(0)
            }}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
              chartTab === 'week'
                ? 'bg-white dark:bg-gray-700 text-blue-400 shadow-sm'
                : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
            }`}
          >
            주간 추이 <span className="text-xs font-normal opacity-60">최근 8주</span>
          </button>
          <button
            onClick={() => {
              setChartTab('month')
              setMonthChartOffset(0)
            }}
            className={`flex-1 py-2 text-sm font-semibold rounded-lg transition ${
              chartTab === 'month'
                ? 'bg-white dark:bg-gray-700 text-orange-400 shadow-sm'
                : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
            }`}
          >
            월간 추이 <span className="text-xs font-normal opacity-60">최근 6개월</span>
          </button>
        </div>
        <div className="p-4">
          {chartTab === 'week' && weekChartMaxOffset > 0 && (
            <ChartPager
              unit="주"
              offset={safeWeekChartOffset}
              maxOffset={weekChartMaxOffset}
              onChange={setWeekChartOffset}
            />
          )}
          {chartTab === 'month' && monthChartMaxOffset > 0 && (
            <ChartPager
              unit="개월"
              offset={safeMonthChartOffset}
              maxOffset={monthChartMaxOffset}
              onChange={setMonthChartOffset}
            />
          )}
          <IncomeBarChart
            // 주간/월간 탭을 바꾸면 이동하지 않고 새 차트로 다시 그린다 (막대가 0 기준선에서 자라남)
            key={chartTab}
            onSelectBar={handleChartBarSelect}
            data={chartTab === 'week' ? allWeekChartData : allMonthChartData}
            visibleOffset={chartTab === 'week' ? safeWeekChartOffset : safeMonthChartOffset}
            windowSize={chartTab === 'week' ? weekChartWindowSize : monthChartWindowSize}
          />
        </div>
      </div>

      {/* ── 캘린더 월별 뷰 ── */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow dark:bg-gray-800 dark:border-gray-600">
        {/* 헤더 & 월 네비게이션 (화살표만, 탭으로 월 선택 제거) */}
        <div className="flex items-center justify-between mb-4">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm">월별 수익 상세</h3>
            <p className="text-[11px] text-gray-400 dark:text-gray-500">
              이 달 주차끼리 비교 · 카드를 누르면 위 요약 카드에서 자세히 봅니다
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {calendarMonth !== currentMonthKey && (
              <button
                type="button"
                onClick={() => setCalendarMonth(currentMonthKey)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 transition shadow-2xs whitespace-nowrap active:scale-95"
                title="이번 달로 이동"
              >
                이번 달로
              </button>
            )}
            <button
              type="button"
              onClick={goCalPrev}
              disabled={calMonthIdx <= 0}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition shrink-0"
              title="이전 달"
            >
              ‹
            </button>
            <span className="text-sm font-semibold w-[100px] text-center tabular-nums select-none shrink-0">
              {monthLabelFull(calendarMonth)}
            </span>
            <button
              type="button"
              onClick={goCalNext}
              disabled={calMonthIdx >= allMonthKeys.length - 1}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed transition shrink-0"
              title="다음 달"
            >
              ›
            </button>
          </div>
        </div>

        {/* 이 달 주차 비교 요약 (월 합계는 위쪽 월간 요약 카드에서 본다) */}
        {calWeekStats && (
          <div className="mb-4 rounded-xl border border-gray-200 dark:border-gray-600 overflow-hidden">
            <div className="grid grid-cols-1 gap-x-4 gap-y-2 bg-gray-100/80 px-4 py-3 sm:grid-cols-3 dark:bg-gray-700/70">
              <div className="text-center">
                <p className="text-[10px] font-medium text-gray-600 dark:text-gray-200">
                  주 평균 <span className="opacity-60">({calWeekStats.count}주 기록)</span>
                </p>
                <p className="text-sm font-bold text-gray-900 dark:text-white">
                  {fmtFull(calWeekStats.average)}
                </p>
              </div>
              {calWeekStats.count > 1 && (
                <>
                  <div className="text-center">
                    <p className="text-[10px] font-medium text-gray-600 dark:text-gray-200">
                      최고 주차{' '}
                      <span className="opacity-60">
                        {weekRangeLabel(calWeekStats.best.weekKey)}
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-income-700 dark:text-income-300">
                      {formatMeso(calWeekStats.best.total)}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-medium text-gray-600 dark:text-gray-200">
                      최저 주차{' '}
                      <span className="opacity-60">
                        {weekRangeLabel(calWeekStats.worst.weekKey)}
                      </span>
                    </p>
                    <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">
                      {formatMeso(calWeekStats.worst.total)}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* 주간 상세 목록 (4개 기준 고정 크기 및 가로 스크롤) */}
        {calWeeks.length === 0 ? (
          <p className="text-xs text-gray-400 py-4 text-center">이 달의 수익 기록이 없습니다</p>
        ) : (
          (() => {
            return (
              <div
                ref={weeklyCardsScrollRef}
                className="flex gap-2.5 sm:gap-3 w-full overflow-x-auto py-1 px-0.5"
              >
                {calWeeks.map((rec) => {
                  const total = rec.crystalIncome + rec.dropIncome + rec.ledgerNet
                  const isCur = !!rec.isCurrent
                  // 이 달 주차 합계에서 차지하는 비중 · 앞 주차 대비 증감
                  const sharePercent =
                    calWeeksTotalSum > 0 ? Math.round((total / calWeeksTotalSum) * 100) : null
                  const weekDiff = weekTotalDiffMap.get(rec.weekKey)
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => {
                        jumpToWeek(rec.weekKey)
                      }}
                      title="이 주차를 위 요약 카드에서 자세히 보기"
                      className={`shrink-0 w-[calc((100%-30px)/4)] sm:w-[calc((100%-36px)/4)] min-w-[160px] rounded-xl text-sm text-left overflow-hidden flex flex-col justify-between cursor-pointer transition hover:shadow-md ${
                        isCur
                          ? 'bg-blue-50 border border-blue-200 hover:border-blue-400 dark:bg-blue-900/30 dark:border-blue-800 dark:hover:border-blue-600'
                          : 'bg-gray-50 border border-gray-100 hover:border-gray-300 dark:bg-gray-700/40 dark:border-gray-600 dark:hover:border-gray-400'
                      }`}
                    >
                      <div className="p-2.5 sm:p-3 space-y-2">
                        {/* 주차 라벨 & 진행 상태 */}
                        <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-gray-200/60 dark:border-gray-600/60">
                          <p
                            className={`font-medium text-xs truncate ${isCur ? 'text-blue-700 dark:text-blue-400 font-bold' : 'text-gray-600 dark:text-gray-300'}`}
                          >
                            {weekRangeLabel(rec.weekKey)}
                          </p>
                          {isCur && (
                            <span className="text-[9px] bg-blue-600 text-white px-1.5 py-0.5 rounded-full font-medium shrink-0">
                              진행 중
                            </span>
                          )}
                        </div>

                        {/* 총 수익 · 이 달 비중 · 앞 주차 대비 증감 */}
                        <div className="text-center py-1">
                          <p className="text-[10px] font-medium text-gray-600 dark:text-gray-200">
                            총 수익
                          </p>
                          <p className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white mt-0.5 truncate">
                            {fmtFull(total)}
                          </p>
                          {(sharePercent !== null || weekDiff) && (
                            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
                              {sharePercent !== null && (
                                <span
                                  title="이 달 주차 합계 대비 비중"
                                  className="rounded-full bg-gray-200/80 px-1.5 py-0.5 text-[9px] font-semibold text-gray-600 dark:bg-gray-600/60 dark:text-gray-200"
                                >
                                  비중 {sharePercent}%
                                </span>
                              )}
                              {weekDiff && (
                                <span
                                  title={`${weekDiff.label} ${weekDiff.diff >= 0 ? '증가' : '감소'}`}
                                  className={`text-[9px] font-semibold ${
                                    weekDiff.diff >= 0
                                      ? 'text-income-600 dark:text-income-300'
                                      : 'text-red-500 dark:text-red-300'
                                  }`}
                                >
                                  {weekDiff.diff >= 0 ? '▲' : '▼'}{' '}
                                  {formatMeso(Math.abs(weekDiff.diff))}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 결정 / 드롭 / 가계부 */}
                        <div className="space-y-1.5 pt-1.5 border-t border-gray-200/60 dark:border-gray-600/60 text-xs">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-medium text-gray-600 dark:text-gray-200 shrink-0">
                              결정
                            </span>
                            <span className="text-[11px] sm:text-xs font-semibold text-income-700 dark:text-income-300 truncate">
                              {formatMeso(rec.crystalIncome)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-medium text-gray-600 dark:text-gray-200 shrink-0">
                              드롭
                            </span>
                            {rec.dropIncome > 0 ? (
                              <span className="text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-200 truncate">
                                {formatMeso(rec.dropIncome)}
                              </span>
                            ) : (
                              <span className="text-[11px] sm:text-xs font-semibold text-gray-400 dark:text-gray-500">
                                —
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-medium text-gray-600 dark:text-gray-200 shrink-0">
                              가계부
                            </span>
                            <span
                              className={`text-[11px] sm:text-xs font-semibold truncate ${rec.ledgerNet >= 0 ? 'text-amber-700 dark:text-amber-200' : 'text-red-500 dark:text-red-300'}`}
                            >
                              {formatMeso(rec.ledgerNet)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )
          })()
        )}
      </div>

      {/* 캐릭터별 수익 패널은 기획에 따라 비활성화 */}

      {/* ── 주간 결산 스코어보드 모달 ── */}
      {selectedScoreboardRecord && (
        <WeeklyScoreboard
          record={selectedScoreboardRecord}
          isScoped
          onClose={() => setSelectedScoreboardRecord(null)}
        />
      )}

      {/* ── 결산 이미지 미리보기 모달 ── */}
      {sharePreview && (
        <SharePreviewModal
          imageDataUrl={sharePreview.dataUrl}
          saving={shareSaving}
          title={summaryTab === 'week' ? '주간 수익 이미지' : '월간 수익 이미지'}
          extraControls={
            <button
              type="button"
              onClick={() => {
                const next = !maskCharacterNames
                setMaskCharacterNames(next)
                void handleExportSummaryImage({ mask: next })
              }}
              disabled={shareBusy || shareSaving}
              title="이미지 속 캐릭터명을 가립니다"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                maskCharacterNames
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {maskCharacterNames ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{shareBusy ? '다시 만드는 중...' : '캐릭터명 가리기'}</span>
            </button>
          }
          onSave={handleSaveSharePreview}
          onClose={() => {
            setSharePreview(null)
            setShareMessage('')
          }}
        />
      )}
    </div>
  )
}
