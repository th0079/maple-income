import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, TrendingUp, X } from 'lucide-react'
import type { PriceHistoryPoint } from '@shared/types'
import { formatMeso, formatMesoFull } from '../../utils/incomeCalculator'
import { Button, FilterTabs, type FilterTabOption } from '../../design-system'
import { OcrOpenButton } from '../Common/OcrCaptureTrigger'
import { notifySuccess } from '../../stores/noticeStore'
import {
  calcVisiblePriceCardCount,
  DEFAULT_PRICE_CARD_GAP_PX,
  DEFAULT_PRICE_CARD_MIN_WIDTH_PX,
  filterSolErdaPriceHistory,
  summarizeSolErdaPriceHistory,
  type SolErdaPriceRange
} from '../../utils/solErdaPriceHistory'

const RANGE_OPTIONS: Array<FilterTabOption<SolErdaPriceRange>> = [
  { value: '7d', label: '7일' },
  { value: '30d', label: '30일' },
  { value: 'all', label: '전체' }
]

const CHART_WIDTH = 640
const CHART_HEIGHT = 164
const CHART_PAD = { l: 58, r: 16, t: 18, b: 28 }
const CARD_GAP_PX = DEFAULT_PRICE_CARD_GAP_PX
const CARD_MARGIN_LEFT = `${(CHART_PAD.l / CHART_WIDTH) * 100}%`
const CARD_MARGIN_RIGHT = `${(CHART_PAD.r / CHART_WIDTH) * 100}%`
const SLIDE_TRANSITION = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'

const KST_DAY_FORMATTER = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric'
})

const KST_TIME_FORMATTER = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})

const KST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})

interface IndexedPoint extends PriceHistoryPoint {
  origIndex: number
}

function formatKstParts(iso: string): { day: string; time: string; dateTime: string } {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) {
    return { day: '-', time: '', dateTime: '-' }
  }
  const day = KST_DAY_FORMATTER.format(date).replace(/\.$/, '').replace(/\s+/g, '')
  const time = KST_TIME_FORMATTER.format(date)
  const dateTime = KST_DATE_TIME_FORMATTER.format(date)
  return { day, time, dateTime }
}

export default function SolErdaPriceChartCard({
  price,
  history,
  onRemoveHistory,
  onOpenPriceOcr,
  priceInput
}: {
  price: number
  history: readonly PriceHistoryPoint[]
  onRemoveHistory: (index: number) => Promise<void>
  onOpenPriceOcr?: () => void
  /** 시세 입력 칸 · [등록] (접어 둬도 머리에 보인다) */
  priceInput?: React.ReactNode
}): React.JSX.Element {
  const [isExpanded, setIsExpanded] = useState(false)
  const [range, setRange] = useState<SolErdaPriceRange>('all')
  const [selectedOrigIndex, setSelectedOrigIndex] = useState<number | null>(null)
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(null)
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null)
  const [viewportWidth, setViewportWidth] = useState(0)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const prevAnchorRef = useRef<{ range: SolErdaPriceRange; length: number; max: number } | null>(
    null
  )
  const clipPathId = useId()
  const panelId = useId()

  const allWithIndex = useMemo<IndexedPoint[]>(
    () => history.map((point, origIndex) => ({ ...point, origIndex })),
    [history]
  )

  const filtered = useMemo<IndexedPoint[]>(
    () => filterSolErdaPriceHistory(allWithIndex, range),
    [allWithIndex, range]
  )

  const summary = useMemo(() => summarizeSolErdaPriceHistory(filtered), [filtered])

  useLayoutEffect(() => {
    const node = viewportRef.current
    if (!isExpanded || !node) return

    const measure = (): void => {
      const nextWidth = node.clientWidth
      setViewportWidth((prev) => (prev === nextWidth ? prev : nextWidth))
    }

    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(node)
    window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [filtered.length, isExpanded])

  const rowCapacity = calcVisiblePriceCardCount(
    viewportWidth,
    DEFAULT_PRICE_CARD_MIN_WIDTH_PX,
    CARD_GAP_PX
  )
  const visibleCount = filtered.length > 0 ? Math.min(filtered.length, rowCapacity) : rowCapacity
  const maxVisibleStart = Math.max(filtered.length - visibleCount, 0)
  const [visibleStart, setVisibleStart] = useState(maxVisibleStart)
  const clampedVisibleStart = Math.min(visibleStart, maxVisibleStart)

  useEffect(() => {
    if (!isExpanded) return
    const prev = prevAnchorRef.current
    setVisibleStart((curr) => {
      if (!prev || prev.range !== range || prev.length !== filtered.length) {
        return maxVisibleStart
      }
      return curr >= prev.max ? maxVisibleStart : Math.min(curr, maxVisibleStart)
    })
    prevAnchorRef.current = { range, length: filtered.length, max: maxVisibleStart }
  }, [range, filtered.length, maxVisibleStart, isExpanded])

  useEffect(() => {
    setHoveredChartIdx(null)
    setPendingDeleteIndex(null)
  }, [range, filtered.length, isExpanded])

  const trackStepPx =
    viewportWidth > 0 && visibleCount > 0
      ? (viewportWidth - CARD_GAP_PX * (visibleCount - 1)) / visibleCount + CARD_GAP_PX
      : 0
  const canSlidePrev = clampedVisibleStart > 0
  const canSlideNext = clampedVisibleStart < maxVisibleStart
  const slideTransform = `translateX(-${clampedVisibleStart * trackStepPx}px)`
  const hasSavedHistory = history.length > 0
  const displayPrice = summary.latest?.price ?? (price > 0 ? price : 0)

  async function confirmDelete(): Promise<void> {
    if (pendingDeleteIndex === null) return
    const target = history[pendingDeleteIndex]
    const targetIdx = pendingDeleteIndex
    setPendingDeleteIndex(null)
    if (selectedOrigIndex === targetIdx) setSelectedOrigIndex(null)
    await onRemoveHistory(targetIdx)
    if (target) {
      notifySuccess(`시세 이력 삭제 · ${formatMeso(target.price)}`)
    }
  }

  return (
    <div
      className={`bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm ${
        isExpanded ? 'space-y-3' : ''
      }`}
    >
      {/* 헤더 + 요약 뱃지 + 시세 입력 + 접기/펼치기 토글 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <TrendingUp size={15} className="text-income-500 shrink-0" />
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              솔 에르다 조각 시세 추이
            </p>
          </div>

          <span
            title={displayPrice > 0 ? formatMesoFull(displayPrice) : undefined}
            className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-full bg-income-50 text-income-700 border border-income-200 dark:bg-income-950/40 dark:text-income-300 dark:border-income-800/60"
          >
            {displayPrice > 0 ? `현재 ${formatMeso(displayPrice)}` : '시세 미설정'}
          </span>

          {summary.diff !== null && summary.diffPct !== null && (
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                summary.diff > 0
                  ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                  : summary.diff < 0
                    ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                    : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'
              }`}
            >
              직전 대비 {summary.diff > 0 ? '▲' : summary.diff < 0 ? '▼' : '─'}{' '}
              {Math.abs(summary.diffPct).toFixed(1)}%
            </span>
          )}

          {summary.average !== null && filtered.length >= 2 && (
            <span
              title={formatMesoFull(summary.average)}
              className="text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800"
            >
              평균가 {formatMeso(summary.average)}
            </span>
          )}

          {summary.min !== null && summary.max !== null && filtered.length >= 2 && (
            <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
              최저 {formatMeso(summary.min)} · 최고 {formatMeso(summary.max)}
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPriceOcr && (
            <OcrOpenButton
              size="xs"
              label="시세 스샷"
              title="경매장 스샷으로 시세 갱신"
              onClick={onOpenPriceOcr}
            />
          )}
          {priceInput}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-controls={panelId}
            aria-label={
              isExpanded ? '솔 에르다 조각 시세 추이 접기' : '솔 에르다 조각 시세 추이 펼치기'
            }
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition hover:border-gray-300 hover:text-gray-700 cursor-pointer dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:border-gray-600 dark:hover:text-gray-200"
          >
            <ChevronDown
              size={15}
              className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {isExpanded && (
        <div id={panelId} className="space-y-3">
          <div className="flex justify-end">
            <FilterTabs
              options={RANGE_OPTIONS}
              value={range}
              onChange={setRange}
              size="sm"
              aria-label="시세 차트 기간"
            />
          </div>

          {/* 삭제 확인 줄 */}
          {pendingDeleteIndex !== null && history[pendingDeleteIndex] && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs dark:border-red-900/60 dark:bg-red-950/30">
              <span className="text-red-700 dark:text-red-300 font-medium tabular-nums">
                {pendingDeleteIndex === history.length - 1 ? '최신 시세 삭제' : '시세 이력 삭제'} ·{' '}
                {formatMeso(history[pendingDeleteIndex].price)}
              </span>
              <div className="flex items-center gap-1.5">
                <Button type="button" tone="red" size="xs" onClick={() => void confirmDelete()}>
                  삭제
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  weight="normal"
                  onClick={() => setPendingDeleteIndex(null)}
                >
                  취소
                </Button>
              </div>
            </div>
          )}

          {/* 차트 + 단일 행 이력 스트립 또는 빈 상태 */}
          {!hasSavedHistory && price <= 0 ? (
            <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">시세 미설정</p>
          ) : !hasSavedHistory ? (
            <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
              변동 이력 2건부터 차트 표시
            </p>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
              해당 기간 이력 없음
            </p>
          ) : (
            <div className="w-full min-w-0 space-y-2.5 overflow-hidden rounded-xl border border-gray-100 bg-gray-50/70 px-2 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/35">
              {filtered.length < 2 ? (
                <p className="py-4 text-center text-xs text-gray-400 dark:text-gray-500">
                  변동 이력 2건부터 차트 표시
                </p>
              ) : (
                (() => {
                  const chartW = CHART_WIDTH - CHART_PAD.l - CHART_PAD.r
                  const chartH = CHART_HEIGHT - CHART_PAD.t - CHART_PAD.b
                  const prices = filtered.map((p) => p.price)
                  const rawMin = Math.min(...prices)
                  const rawMax = Math.max(...prices)
                  const rawSpan = rawMax - rawMin
                  const pad = rawSpan > 0 ? rawSpan * 0.12 : Math.max(rawMax * 0.05, 1)
                  const minP = Math.max(0, rawMin - pad)
                  const maxP = rawMax + pad
                  const rangeSpan = maxP - minP || 1

                  const columnWidth = chartW / visibleCount
                  const getLocalX = (idx: number): number => CHART_PAD.l + columnWidth * (idx + 0.5)
                  const getTrackX = (idx: number): number =>
                    getLocalX(idx) - clampedVisibleStart * columnWidth
                  const getY = (val: number): number =>
                    CHART_PAD.t + chartH - ((val - minP) / rangeSpan) * chartH

                  const visiblePoints = filtered.slice(
                    clampedVisibleStart,
                    clampedVisibleStart + visibleCount
                  )
                  const trendingUp =
                    visiblePoints.length >= 2
                      ? visiblePoints[visiblePoints.length - 1].price >= visiblePoints[0].price
                      : filtered[filtered.length - 1].price >= filtered[0].price
                  const lineColor = trendingUp ? 'var(--color-emerald-500)' : 'var(--color-red-400)'
                  const avgPrice = summary.average ?? rawMin
                  const avgY = getY(avgPrice)
                  const yTicks = [0, 0.5, 1].map((t) => ({
                    y: CHART_PAD.t + chartH * (1 - t),
                    val: minP + rangeSpan * t
                  }))

                  const pointsAttr = filtered
                    .map((p, i) => `${getLocalX(i)},${getY(p.price)}`)
                    .join(' ')
                  const areaAttr = `${getLocalX(0)},${CHART_PAD.t + chartH} ${pointsAttr} ${getLocalX(filtered.length - 1)},${CHART_PAD.t + chartH}`

                  const visibleDayStrings = visiblePoints.map((p) => formatKstParts(p.date).day)
                  const hasSameDay = new Set(visibleDayStrings).size < visibleDayStrings.length

                  const activeIdx =
                    hoveredChartIdx !== null
                      ? hoveredChartIdx
                      : selectedOrigIndex !== null
                        ? filtered.findIndex((p) => p.origIndex === selectedOrigIndex)
                        : -1
                  const isActiveVisible =
                    activeIdx >= clampedVisibleStart &&
                    activeIdx < clampedVisibleStart + visibleCount
                  const activePoint = isActiveVisible ? filtered[activeIdx] : null

                  const TOOLTIP_W = 112
                  const TOOLTIP_H = 34

                  return (
                    <svg
                      width="100%"
                      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="block w-full max-w-full overflow-hidden"
                    >
                      <defs>
                        <clipPath id={clipPathId}>
                          <rect x={CHART_PAD.l} y={0} width={chartW} height={CHART_HEIGHT} />
                        </clipPath>
                      </defs>

                      {/* 가로 격자 & Y축 눈금 */}
                      {yTicks.map(({ y, val }, idx) => (
                        <g key={idx}>
                          <line
                            x1={CHART_PAD.l}
                            y1={y}
                            x2={CHART_WIDTH - CHART_PAD.r}
                            y2={y}
                            stroke="currentColor"
                            strokeWidth={0.75}
                            strokeDasharray={idx === 0 ? '0' : '3 4'}
                            className="text-gray-200 dark:text-gray-700"
                          />
                          <text
                            x={CHART_PAD.l - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            fontSize={9.5}
                            fill={
                              idx === 2
                                ? trendingUp
                                  ? 'var(--color-emerald-500)'
                                  : 'var(--color-red-400)'
                                : 'var(--color-gray-400)'
                            }
                            fontWeight={idx === 2 ? '600' : '400'}
                          >
                            {formatMeso(Math.round(val))}
                          </text>
                        </g>
                      ))}

                      {/* 평균가 점선 & 범례 */}
                      <line
                        x1={CHART_PAD.l}
                        y1={avgY}
                        x2={CHART_WIDTH - CHART_PAD.r}
                        y2={avgY}
                        stroke="var(--color-amber-500)"
                        strokeWidth={1}
                        strokeDasharray="4 4"
                        opacity={0.75}
                      />
                      <line
                        x1={CHART_WIDTH - CHART_PAD.r - 42}
                        y1={8}
                        x2={CHART_WIDTH - CHART_PAD.r - 28}
                        y2={8}
                        stroke="var(--color-amber-500)"
                        strokeWidth={1}
                        strokeDasharray="3 3"
                        opacity={0.85}
                      />
                      <text
                        x={CHART_WIDTH - CHART_PAD.r - 24}
                        y={11}
                        fontSize={9.5}
                        fill="var(--color-amber-500)"
                        fontWeight="500"
                      >
                        평균가
                      </text>

                      {/* 바닥선 */}
                      <line
                        x1={CHART_PAD.l}
                        y1={CHART_PAD.t + chartH}
                        x2={CHART_WIDTH - CHART_PAD.r}
                        y2={CHART_PAD.t + chartH}
                        stroke="currentColor"
                        strokeWidth={0.75}
                        className="text-gray-300 dark:text-gray-600"
                      />

                      {/* 선택/호버 세로 가이드선 */}
                      {activePoint && (
                        <line
                          x1={getTrackX(activeIdx)}
                          y1={CHART_PAD.t}
                          x2={getTrackX(activeIdx)}
                          y2={CHART_PAD.t + chartH}
                          stroke={lineColor}
                          strokeWidth={0.9}
                          strokeDasharray="2 3"
                          opacity={0.6}
                        />
                      )}

                      {/* 슬라이드 동기화 트랙 (면 · 선 · 점 · X축 날짜) */}
                      <g clipPath={`url(#${clipPathId})`}>
                        <g
                          style={{
                            transform: `translateX(${-clampedVisibleStart * columnWidth}px)`,
                            transition: SLIDE_TRANSITION
                          }}
                        >
                          <polygon
                            points={areaAttr}
                            fill={
                              trendingUp
                                ? 'color-mix(in oklab, var(--color-emerald-500) 10%, transparent)'
                                : 'color-mix(in oklab, var(--color-red-400) 9%, transparent)'
                            }
                          />
                          <polyline
                            points={pointsAttr}
                            fill="none"
                            stroke={lineColor}
                            strokeWidth={2}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />

                          {filtered.map((point, idx) => {
                            const x = getLocalX(idx)
                            const y = getY(point.price)
                            const isLatest = idx === filtered.length - 1
                            const isHighlighted = activeIdx === idx
                            const fill = isLatest
                              ? trendingUp
                                ? 'var(--color-emerald-600)'
                                : 'var(--color-red-500)'
                              : trendingUp
                                ? 'var(--color-emerald-400)'
                                : 'var(--color-red-300)'
                            return (
                              <g key={`${point.origIndex}-${point.date}`}>
                                {isHighlighted && (
                                  <circle cx={x} cy={y} r={9} fill={fill} opacity={0.22} />
                                )}
                                <circle
                                  cx={x}
                                  cy={y}
                                  r={isHighlighted ? 4.5 : isLatest ? 3.5 : 2.75}
                                  fill={fill}
                                  stroke="white"
                                  strokeWidth={isHighlighted ? 1.5 : 1}
                                />
                                <circle
                                  cx={x}
                                  cy={y}
                                  r={12}
                                  fill="transparent"
                                  style={{ cursor: 'pointer' }}
                                  onMouseEnter={() => setHoveredChartIdx(idx)}
                                  onMouseLeave={() => setHoveredChartIdx(null)}
                                  onClick={() =>
                                    setSelectedOrigIndex((prev) =>
                                      prev === point.origIndex ? null : point.origIndex
                                    )
                                  }
                                />
                              </g>
                            )
                          })}

                          {filtered.map((point, idx) => {
                            const { day, time } = formatKstParts(point.date)
                            const x = getLocalX(idx)
                            return (
                              <text
                                key={`${point.origIndex}-label`}
                                x={x}
                                y={CHART_HEIGHT - (hasSameDay ? 12 : 6)}
                                textAnchor="middle"
                                fill="var(--color-gray-400)"
                                fontSize={9}
                              >
                                <tspan x={x}>{day}</tspan>
                                {hasSameDay && time && (
                                  <tspan x={x} dy={9.5} fontSize={8}>
                                    {time}
                                  </tspan>
                                )}
                              </text>
                            )
                          })}
                        </g>
                      </g>

                      {/* 호버/선택 툴팁 */}
                      {activePoint &&
                        (() => {
                          const cx = getTrackX(activeIdx)
                          const cy = getY(activePoint.price)
                          const tx = Math.min(
                            Math.max(cx - TOOLTIP_W / 2, CHART_PAD.l),
                            CHART_WIDTH - CHART_PAD.r - TOOLTIP_W
                          )
                          const rawTy = cy > TOOLTIP_H + 14 ? cy - TOOLTIP_H - 8 : cy + 10
                          const ty = Math.max(2, Math.min(rawTy, CHART_HEIGHT - TOOLTIP_H - 2))
                          const { dateTime } = formatKstParts(activePoint.date)
                          return (
                            <g style={{ pointerEvents: 'none' }}>
                              <rect
                                x={tx}
                                y={ty}
                                width={TOOLTIP_W}
                                height={TOOLTIP_H}
                                rx={6}
                                fill="var(--color-gray-900)"
                                opacity={0.94}
                              />
                              <rect
                                x={tx}
                                y={ty}
                                width={TOOLTIP_W}
                                height={TOOLTIP_H}
                                rx={6}
                                fill="none"
                                stroke={lineColor}
                                strokeWidth={0.75}
                                opacity={0.5}
                              />
                              <text
                                x={tx + TOOLTIP_W / 2}
                                y={ty + 14}
                                textAnchor="middle"
                                fontSize={10.5}
                                fill={
                                  trendingUp ? 'var(--color-emerald-300)' : 'var(--color-red-300)'
                                }
                                fontWeight="bold"
                              >
                                {formatMeso(activePoint.price)}
                              </text>
                              <text
                                x={tx + TOOLTIP_W / 2}
                                y={ty + 26.5}
                                textAnchor="middle"
                                fontSize={8.5}
                                fill="var(--color-gray-400)"
                              >
                                {dateTime}
                              </text>
                            </g>
                          )
                        })()}
                    </svg>
                  )
                })()
              )}

              {/* 단일 행 이력 카드 스트립 (선택 강조 + 삭제/롤백) */}
              <div className="space-y-1.5">
                {filtered.length > visibleCount && (
                  <div className="flex items-center justify-between px-1 text-[11px] text-gray-400 dark:text-gray-500">
                    <span className="tabular-nums">
                      {clampedVisibleStart + 1}-
                      {Math.min(clampedVisibleStart + visibleCount, filtered.length)} /{' '}
                      {filtered.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (!canSlidePrev) return
                          setHoveredChartIdx(null)
                          setVisibleStart(Math.max(clampedVisibleStart - 1, 0))
                        }}
                        disabled={!canSlidePrev}
                        aria-label="이전 이력"
                        className="flex h-6 w-6 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:border-blue-400 hover:text-blue-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300"
                      >
                        <ChevronLeft size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!canSlideNext) return
                          setHoveredChartIdx(null)
                          setVisibleStart(Math.min(clampedVisibleStart + 1, maxVisibleStart))
                        }}
                        disabled={!canSlideNext}
                        aria-label="다음 이력"
                        className="flex h-6 w-6 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition hover:border-blue-400 hover:text-blue-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300"
                      >
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </div>
                )}

                <div
                  className="min-w-0"
                  style={
                    filtered.length >= 2
                      ? { marginLeft: CARD_MARGIN_LEFT, marginRight: CARD_MARGIN_RIGHT }
                      : undefined
                  }
                >
                  <div ref={viewportRef} className="w-full min-w-0 overflow-hidden">
                    <div
                      className="flex flex-nowrap gap-1.5 will-change-transform"
                      style={{
                        transform: slideTransform,
                        transition: SLIDE_TRANSITION
                      }}
                    >
                      {filtered.map((item) => {
                        const isLatest = item.origIndex === history.length - 1
                        const isSelected = selectedOrigIndex === item.origIndex
                        const prevInHistory =
                          item.origIndex > 0 ? history[item.origIndex - 1] : null
                        const stepDiff = prevInHistory ? item.price - prevInHistory.price : null
                        const stepPct =
                          stepDiff !== null && prevInHistory && prevInHistory.price > 0
                            ? ((stepDiff / prevInHistory.price) * 100).toFixed(1)
                            : null
                        const { dateTime } = formatKstParts(item.date)
                        const cardBasis = `calc((100% - ${(visibleCount - 1) * CARD_GAP_PX}px) / ${visibleCount})`

                        return (
                          <div
                            key={`${item.origIndex}-${item.date}`}
                            onClick={() =>
                              setSelectedOrigIndex((prev) =>
                                prev === item.origIndex ? null : item.origIndex
                              )
                            }
                            title={formatMesoFull(item.price)}
                            style={{ flex: `0 0 ${cardBasis}`, maxWidth: cardBasis }}
                            className={`group relative min-w-0 rounded-xl border px-2 py-1.5 text-center transition cursor-pointer ${
                              isSelected
                                ? 'border-blue-400 bg-blue-50/70 ring-2 ring-inset ring-blue-400/50 dark:border-blue-500 dark:bg-blue-900/30'
                                : isLatest
                                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/30'
                                  : 'border-gray-200 bg-white/80 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800/70 dark:hover:border-gray-600'
                            }`}
                          >
                            <button
                              type="button"
                              aria-label="시세 이력 삭제"
                              title={isLatest ? '최신 시세 삭제' : '이력 삭제'}
                              onClick={(event) => {
                                event.stopPropagation()
                                setPendingDeleteIndex(item.origIndex)
                              }}
                              className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500/90 text-white opacity-0 transition-opacity hover:bg-red-600 group-hover:opacity-100"
                            >
                              <X size={10} />
                            </button>
                            <p className="truncate text-[10px] text-gray-400 dark:text-gray-500">
                              {dateTime}
                            </p>
                            <p
                              className={`mt-0.5 truncate text-xs font-bold tabular-nums ${
                                isLatest
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-gray-800 dark:text-gray-100'
                              }`}
                            >
                              {formatMeso(item.price)}
                            </p>
                            {stepPct !== null && (
                              <p
                                className={`truncate text-[10px] font-medium tabular-nums ${
                                  stepDiff! > 0
                                    ? 'text-red-500 dark:text-red-400'
                                    : stepDiff! < 0
                                      ? 'text-blue-500 dark:text-blue-400'
                                      : 'text-gray-400'
                                }`}
                              >
                                {stepDiff! > 0 ? '▲' : stepDiff! < 0 ? '▼' : '─'}
                                {Math.abs(Number(stepPct))}%
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
