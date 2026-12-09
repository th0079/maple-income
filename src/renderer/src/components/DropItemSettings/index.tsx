import React, { useState, useCallback } from 'react'
import Collapsible from '../Common/Collapsible'
import type { DropItem } from '@shared/types'
import { useDropStore } from '../../stores/dropStore'
import { useShallow } from 'zustand/react/shallow'
import { useCharacterStore } from '../../stores/characterStore'
import { useBossMap } from '../../hooks/useBossMap'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useIncomeStore } from '../../stores/incomeStore'
import { buildIncomePageSummary, getMonthKey } from '../../utils/incomePage'
import DropManagementPanel from './DropManagementPanel'
import PartySplitModal from './PartySplitModal'
import CustomItemOcrModal from './CustomItemOcrModal'
import {
  initialPriceChecks,
  reconcilePriceChecksOnCandidateChange,
  resolveCheckedPriceTargets,
  togglePriceCheck
} from './priceOcrSelection'
import {
  QUICK_REGISTER_ITEM_NAMES,
  getBossNamesWithDrops,
  getBossesForDropItem,
  getDropItemsForBoss,
  getDropsByDifficultyForBoss
} from '../../registries/drop'
import { getBossImageUrl } from '../../registries/boss'
import { formatMeso } from '../../utils/incomeCalculator'
import { getDropImage } from '../../utils/dropItemImage'
import { RETIRED_BOSS_DROP_NAMES } from '../../utils/bossDropData'
import {
  DARK_ACCESSORY_ITEMS,
  BRIGHT_ACCESSORY_ITEMS,
  WHETSTONE_ITEMS,
  SOUL_ETHER_ITEMS,
  SKILL_RING_ITEMS,
  EXCEPTIONAL_HAMMER_ITEMS,
  ETERNEL_ARMOR_ITEMS
} from '../../utils/quickPriceItems'
import { formatMesoInput, parseMesoInputOrNaN } from '../../utils/koreanNumber'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import {
  Package,
  Plus,
  Trash2,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Gem,
  HelpCircle,
  TrendingUp,
  Hammer,
  Shirt,
  Calculator,
  Camera,
  Users
} from 'lucide-react'
import ringIcon from '../../assets/ring.svg'
import PageHeader from '../Common/PageHeader'
import { HeaderToolbar, HeaderToolButton } from '../Common/HeaderToolbar'
import { OcrCaptureModal, OcrOpenButton, type OcrBannerField } from '../Common/OcrCaptureTrigger'
import ResetInputsButton from '../Common/ResetInputsButton'
import { notifySuccess, notifyUndoable, useNoticeStore } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import {
  buildDropOnlyDictionary,
  resolveAllowedDropItem,
  type DropItemMatchResult
} from '../../utils/ocr/dictionary'
import {
  describeAuctionEnhancement,
  parseAuctionOcr,
  pickAuctionUnitPrice,
  type ParsedAuctionRow
} from '../../utils/ocr/parseAuction'
import { runOcrOnBlob } from '../../utils/ocr/recognizeWithPreprocess'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import { Button, FilterTabs } from '../../design-system'
import RowActions from '../Common/RowActions'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

// ────────────────────────────────────────────────────────────
// 가격 변동 차트 / 이력 패널
// ────────────────────────────────────────────────────────────
const PRICE_HISTORY_CHART_WIDTH = 340
const PRICE_HISTORY_CHART_HEIGHT = 88
const PRICE_HISTORY_CHART_PAD = { l: 30, r: 6, t: 16, b: 22 }
const PRICE_HISTORY_VISIBLE_CARD_COUNT = 5
const PRICE_HISTORY_CARD_GAP_PX = 6
const PRICE_HISTORY_CARD_MARGIN_LEFT = `${(PRICE_HISTORY_CHART_PAD.l / PRICE_HISTORY_CHART_WIDTH) * 100}%`
const PRICE_HISTORY_CARD_MARGIN_RIGHT = `${(PRICE_HISTORY_CHART_PAD.r / PRICE_HISTORY_CHART_WIDTH) * 100}%`

function PriceHistoryChart({
  history,
  visibleStart,
  visibleCount,
  selectedHistoryIndex
}: {
  history: { price: number; date: string }[]
  visibleStart: number
  visibleCount: number
  selectedHistoryIndex?: number | null
}): React.JSX.Element {
  const [tooltip, setTooltip] = React.useState<{
    x: number
    y: number
    price: number
    date: string
  } | null>(null)
  const clipPathId = React.useId()
  const W = PRICE_HISTORY_CHART_WIDTH
  const H = PRICE_HISTORY_CHART_HEIGHT
  const PAD = PRICE_HISTORY_CHART_PAD
  const chartW = W - PAD.l - PAD.r
  const chartH = H - PAD.t - PAD.b
  const prices = history.map((h) => h.price)
  const minP = Math.min(...prices)
  const maxP = Math.max(...prices)
  const range = maxP - minP || Math.max(maxP * 0.1, 1)
  const columnWidth = chartW / visibleCount
  const getY = (p: number): number => PAD.t + chartH - ((p - minP) / range) * chartH
  const visibleHistory = history.slice(visibleStart, visibleStart + visibleCount)
  const visibleLastIndex = visibleStart + visibleHistory.length - 1
  const trackOffsetX = visibleStart * columnWidth
  const getTrackX = (historyIndex: number): number =>
    PAD.l + columnWidth * (historyIndex + 0.5) - trackOffsetX
  const trending =
    visibleHistory.length >= 2
      ? visibleHistory[visibleHistory.length - 1].price >= visibleHistory[0].price
        ? 'up'
        : 'down'
      : 'up'
  const lineColor = trending === 'up' ? 'var(--color-emerald-500)' : 'var(--color-red-400)'
  const dateStrs = visibleHistory.map((h) =>
    new Date(h.date).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
  )
  const hasDups = new Set(dateStrs).size < dateStrs.length
  function fmtLabel(iso: string): { day: string; time: string | null } {
    const d = new Date(iso)
    return {
      day: `${d.getMonth() + 1}/${d.getDate()}`,
      time: hasDups
        ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        : null
    }
  }
  const yTicks = [0, 0.5, 1].map((t) => ({ y: PAD.t + chartH * (1 - t), val: minP + range * t }))
  const avgPrice = prices.reduce((s, p) => s + p, 0) / prices.length
  const avgY = getY(avgPrice)
  const TOOLTIP_W = 76
  const TOOLTIP_H = 28
  return (
    <svg
      width="100%"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      className="block w-full max-w-full overflow-hidden"
    >
      <defs>
        <clipPath id={clipPathId}>
          <rect x={PAD.l} y={0} width={chartW} height={H} rx={0} />
        </clipPath>
      </defs>
      {/* Y축 레이블 (차트 왼쪽 외부, 오른쪽 정렬) */}
      {yTicks.map(({ y, val }, ti) => (
        <g key={ti}>
          <line
            x1={PAD.l}
            y1={y}
            x2={W - PAD.r}
            y2={y}
            stroke="currentColor"
            strokeWidth={0.5}
            strokeDasharray={ti === 0 ? '0' : '2 3'}
            className="text-gray-300 dark:text-gray-600"
          />
          <text
            x={PAD.l - 8}
            y={y + 3}
            textAnchor="end"
            fontSize={6}
            fill={
              ti === 2
                ? trending === 'up'
                  ? 'var(--color-emerald-500)'
                  : 'var(--color-red-400)'
                : 'var(--color-gray-500)'
            }
            fontWeight={ti === 2 ? '600' : '400'}
          >
            {formatMeso(val)}
          </text>
        </g>
      ))}
      {/* 평균가 점선 */}
      {history.length >= 2 && (
        <>
          <line
            x1={PAD.l}
            y1={avgY}
            x2={W - PAD.r}
            y2={avgY}
            stroke="var(--color-amber-500)"
            strokeWidth={0.8}
            strokeDasharray="3 3"
            opacity={0.7}
          />
          {/* 범례: 우측 상단 */}
          <line
            x1={W - PAD.r - 22}
            y1={5}
            x2={W - PAD.r - 14}
            y2={5}
            stroke="var(--color-amber-500)"
            strokeWidth={0.8}
            strokeDasharray="3 3"
            opacity={0.8}
          />
          <text
            x={W - PAD.r - 12}
            y={8}
            textAnchor="start"
            fontSize={6}
            fill="var(--color-amber-500)"
            opacity={0.9}
          >
            평균가
          </text>
        </>
      )}
      {/* 바닥선 */}
      <line
        x1={PAD.l}
        y1={PAD.t + chartH}
        x2={W - PAD.r}
        y2={PAD.t + chartH}
        stroke="currentColor"
        strokeWidth={0.5}
        className="text-gray-300 dark:text-gray-600"
      />
      <g clipPath={`url(#${clipPathId})`}>
        <g
          style={{
            transform: `translateX(${-visibleStart * columnWidth}px)`,
            transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          {history.length > 1 && (
            <polygon
              points={`${PAD.l + columnWidth * 0.5},${PAD.t + chartH} ${history.map((h, i) => `${PAD.l + columnWidth * (i + 0.5)},${getY(h.price)}`).join(' ')} ${PAD.l + columnWidth * (history.length - 0.5)},${PAD.t + chartH}`}
              fill={
                trending === 'up'
                  ? 'color-mix(in oklab, var(--color-emerald-500) 8%, transparent)'
                  : 'color-mix(in oklab, var(--color-red-400) 6%, transparent)'
              }
            />
          )}
          {history.length > 1 && (
            <polyline
              points={history
                .map((h, i) => `${PAD.l + columnWidth * (i + 0.5)},${getY(h.price)}`)
                .join(' ')}
              fill="none"
              stroke={lineColor}
              strokeWidth={1.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {history.map((h, i) => {
            const isHighlighted = selectedHistoryIndex === i
            const isLastVisible = i === visibleLastIndex
            const r = isHighlighted ? 4 : isLastVisible ? 2.5 : 2
            const fill = isLastVisible
              ? trending === 'up'
                ? 'var(--color-emerald-600)'
                : 'var(--color-red-600)'
              : trending === 'up'
                ? 'var(--color-emerald-300)'
                : 'var(--color-red-300)'
            const x = PAD.l + columnWidth * (i + 0.5)
            return (
              <g key={i}>
                {isHighlighted && (
                  <circle cx={x} cy={getY(h.price)} r={8} fill={fill} opacity={0.25} />
                )}
                <circle
                  cx={x}
                  cy={getY(h.price)}
                  r={r}
                  fill={fill}
                  stroke="white"
                  strokeWidth={isHighlighted ? 1.5 : 0.8}
                />
                <circle
                  cx={x}
                  cy={getY(h.price)}
                  r={10}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() =>
                    setTooltip({ x: getTrackX(i), y: getY(h.price), price: h.price, date: h.date })
                  }
                  onMouseLeave={() => setTooltip(null)}
                />
              </g>
            )
          })}
        </g>
        <g
          style={{
            transform: `translateX(${-visibleStart * columnWidth}px)`,
            transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        >
          {history.map((entry, index) => {
            const label = fmtLabel(entry.date)
            const x = PAD.l + columnWidth * (index + 0.5)
            return (
              <text
                key={`${entry.date}-${index}`}
                x={x}
                y={H - (label.time ? 8 : 4)}
                textAnchor="middle"
                fill="var(--color-gray-500)"
              >
                <tspan x={x} fontSize={5.8}>
                  {label.day}
                </tspan>
                {label.time && (
                  <tspan x={x} dy={6.2} fontSize={5.2}>
                    {label.time}
                  </tspan>
                )}
              </text>
            )
          })}
        </g>
      </g>
      {/* 툴팁 */}
      {tooltip &&
        (() => {
          const tx = Math.min(Math.max(tooltip.x - TOOLTIP_W / 2, PAD.l), W - PAD.r - TOOLTIP_W)
          const ty = Math.max(2, tooltip.y - TOOLTIP_H - 6)
          return (
            <g style={{ pointerEvents: 'none' }}>
              <rect
                x={tx}
                y={ty}
                width={TOOLTIP_W}
                height={TOOLTIP_H}
                rx={4}
                fill="var(--color-gray-900)"
                opacity={0.93}
              />
              <rect
                x={tx}
                y={ty}
                width={TOOLTIP_W}
                height={TOOLTIP_H}
                rx={4}
                fill="none"
                stroke={lineColor}
                strokeWidth={0.5}
                opacity={0.4}
              />
              <text
                x={tx + TOOLTIP_W / 2}
                y={ty + 11}
                textAnchor="middle"
                fontSize={8}
                fill={trending === 'up' ? 'var(--color-emerald-300)' : 'var(--color-red-300)'}
                fontWeight="bold"
              >
                {formatMeso(tooltip.price)}
              </text>
              <text
                x={tx + TOOLTIP_W / 2}
                y={ty + 21}
                textAnchor="middle"
                fontSize={6.5}
                fill="var(--color-gray-400)"
              >
                {new Date(tooltip.date).toLocaleString('ko-KR', {
                  month: 'numeric',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </text>
            </g>
          )
        })()}
    </svg>
  )
}

function PriceHistoryPanel({
  item,
  onClose
}: {
  item: DropItem
  onClose: () => void
}): React.JSX.Element {
  const updateItem = useDropStore((state) => state.updateItem)
  const [selectedCardIndex, setSelectedCardIndex] = React.useState<number | null>(null)
  const [pendingDeleteTarget, setPendingDeleteTarget] = React.useState<number | 'latest' | null>(
    null
  )
  const visibleCardCount = PRICE_HISTORY_VISIBLE_CARD_COUNT
  const cardGapPx = PRICE_HISTORY_CARD_GAP_PX
  const allHistory = [
    ...(item.priceHistory ?? []),
    { price: item.price, date: item.updatedAt ?? new Date().toISOString() }
  ].filter((h) => h.price > 0)
  const maxVisibleStart = Math.max(allHistory.length - visibleCardCount, 0)
  const [visibleStart, setVisibleStart] = React.useState(maxVisibleStart)
  const [trackStepPx, setTrackStepPx] = React.useState(0)
  const viewportRef = React.useRef<HTMLDivElement | null>(null)

  React.useEffect(() => {
    setVisibleStart((prev) => Math.min(prev, maxVisibleStart))
  }, [maxVisibleStart])

  React.useLayoutEffect(() => {
    function measure(): void {
      if (!viewportRef.current) return
      const viewportWidth = viewportRef.current.clientWidth
      if (viewportWidth <= 0) return
      setTrackStepPx(
        (viewportWidth - cardGapPx * (visibleCardCount - 1)) / visibleCardCount + cardGapPx
      )
    }

    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  const prev = allHistory.length >= 2 ? allHistory[allHistory.length - 2] : null
  const latest = allHistory.at(-1)
  const diff = latest && prev ? latest.price - prev.price : null
  const diffPct = diff !== null && prev ? ((diff / prev.price) * 100).toFixed(1) : null
  const avgPrice =
    allHistory.length > 0
      ? Math.round(allHistory.reduce((s, h) => s + h.price, 0) / allHistory.length)
      : null
  const avgDiff = latest && avgPrice ? latest.price - avgPrice : null
  const avgDiffPct = avgDiff !== null && avgPrice ? ((avgDiff / avgPrice) * 100).toFixed(1) : null
  const canSlidePrev = visibleStart > 0
  const canSlideNext = visibleStart < maxVisibleStart
  const pendingDeleteLabel =
    pendingDeleteTarget === null
      ? ''
      : pendingDeleteTarget === 'latest'
        ? '현재 최신 시세를 삭제하고 이전 시세로 되돌립니다.'
        : '선택한 가격 이력을 삭제합니다.'

  async function handleDeleteHistory(historyIndex: number | 'latest'): Promise<void> {
    if (historyIndex === 'latest') {
      const history = item.priceHistory ?? []
      if (history.length === 0) {
        // 이력 없음 = 현재가만 남은 유일한 카드 → 가격 초기화
        await updateItem(item.id, { price: 0, priceHistory: [] })
        notifySuccess(`${item.name} 시세 삭제`)
      } else {
        // 이전 가격으로 롤백
        const prevEntry = history[history.length - 1]
        const newHistory = history.slice(0, -1)

        // ✅ 수정됨: 이전 항목의 가격뿐만 아니라 날짜(updatedAt)도 함께 롤백시킵니다.
        await updateItem(item.id, {
          price: prevEntry.price,
          priceHistory: newHistory,
          updatedAt: prevEntry.date
        })
        notifySuccess(`${item.name} 최신 시세 삭제 · ${formatMeso(prevEntry.price)}로 되돌림`)
      }
    } else {
      const newPriceHistory = (item.priceHistory ?? []).filter((_, i) => i !== historyIndex)
      await updateItem(item.id, { priceHistory: newPriceHistory })
      notifySuccess(`${item.name} 가격 이력 삭제`)
    }

    setPendingDeleteTarget(null)
  }

  return (
    <div className="mx-1 mb-1.5 w-full min-w-0 overflow-hidden px-3 py-2.5 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-600">
      {pendingDeleteTarget !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-4 shadow-2xl dark:border-gray-700 dark:bg-gray-800">
            <div className="mb-3 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-red-100 text-red-500 dark:bg-red-900/40 dark:text-red-300">
                <Trash2 size={14} />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                  시세 삭제 확인
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  삭제 전에 한 번 더 확인해 주세요.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[11px] text-red-600 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
              {pendingDeleteLabel}
            </div>
            <div className="mt-4 flex justify-center gap-2">
              <Button
                tone="red"
                size="sm"
                onClick={() =>
                  pendingDeleteTarget !== null && handleDeleteHistory(pendingDeleteTarget)
                }
              >
                삭제
              </Button>
              <Button
                variant="ghost"
                size="sm"
                weight="normal"
                onClick={() => setPendingDeleteTarget(null)}
              >
                취소
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <TrendingUp size={12} className="text-emerald-500" />
          <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
            가격 변동 이력
          </span>
          {diff !== null && diffPct !== null && (
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                diff > 0
                  ? 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'
                  : diff < 0
                    ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                    : 'bg-gray-100 text-gray-500'
              }`}
            >
              직전 대비 {diff > 0 ? '▲' : diff < 0 ? '▼' : '─'} {Math.abs(parseFloat(diffPct))}%
            </span>
          )}
          {avgDiff !== null && avgDiffPct !== null && (
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                avgDiff > 0
                  ? 'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400'
                  : avgDiff < 0
                    ? 'bg-sky-100 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400'
                    : 'bg-gray-100 text-gray-500'
              }`}
            >
              평균 대비 {avgDiff > 0 ? '▲' : avgDiff < 0 ? '▼' : '─'}
              {Math.abs(parseFloat(avgDiffPct))}%
            </span>
          )}
          {avgPrice !== null && allHistory.length >= 2 && (
            <span className="text-[10px] text-amber-500 font-medium px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
              평균가 {formatMeso(avgPrice)}
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition"
        >
          <X size={12} />
        </button>
      </div>
      {allHistory.length < 2 ? (
        <p className="text-[11px] text-gray-400 text-center py-1.5">
          아직 가격 변동 이력이 없습니다.
        </p>
      ) : (
        <div className="mb-2 w-full min-w-0 overflow-hidden">
          <PriceHistoryChart
            history={allHistory}
            visibleStart={visibleStart}
            visibleCount={visibleCardCount}
            selectedHistoryIndex={selectedCardIndex}
          />
        </div>
      )}
      <div className="mt-1 w-full min-w-0">
        {allHistory.length > visibleCardCount && (
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] text-gray-400 dark:text-gray-500">
              {visibleStart + 1}-{Math.min(visibleStart + visibleCardCount, allHistory.length)} /{' '}
              {allHistory.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => canSlidePrev && setVisibleStart((prev) => Math.max(prev - 1, 0))}
                disabled={!canSlidePrev}
                className={`flex h-6 w-6 items-center justify-center rounded-lg border transition ${
                  canSlidePrev
                    ? 'border-gray-300 bg-white text-gray-600 hover:border-blue-400 hover:text-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-blue-500 dark:hover:text-blue-400'
                    : 'border-gray-200 bg-gray-100 text-gray-300 cursor-not-allowed dark:border-gray-700 dark:bg-gray-800 dark:text-gray-600'
                }`}
                title="이전 이력"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() =>
                  canSlideNext && setVisibleStart((prev) => Math.min(prev + 1, maxVisibleStart))
                }
                disabled={!canSlideNext}
                className={`flex h-6 w-6 items-center justify-center rounded-lg border transition ${
                  canSlideNext
                    ? 'border-gray-300 bg-white text-gray-600 hover:border-blue-400 hover:text-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-blue-500 dark:hover:text-blue-400'
                    : 'border-gray-200 bg-gray-100 text-gray-300 cursor-not-allowed dark:border-gray-700 dark:bg-gray-800 dark:text-gray-600'
                }`}
                title="다음 이력"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          </div>
        )}
        <div
          className="min-w-0"
          style={{
            marginLeft: PRICE_HISTORY_CARD_MARGIN_LEFT,
            marginRight: PRICE_HISTORY_CARD_MARGIN_RIGHT
          }}
        >
          <div ref={viewportRef} className="w-full min-w-0 overflow-hidden">
            <div
              className="flex flex-nowrap gap-1.5 will-change-transform"
              style={{
                transform: `translateX(-${visibleStart * trackStepPx}px)`,
                transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {allHistory.map((h, i) => {
                const isLatest = i === allHistory.length - 1
                const historyIdx: number | 'latest' = isLatest ? 'latest' : i
                const cardHistoryIndex = i
                const canDelete = true
                const prevCard = i > 0 ? allHistory[i - 1] : null
                const cardDiff = prevCard ? h.price - prevCard.price : null
                const cardDiffPct =
                  cardDiff !== null && prevCard
                    ? ((cardDiff / prevCard.price) * 100).toFixed(1)
                    : null
                const cardAvgDiff = avgPrice ? h.price - avgPrice : null
                const cardAvgDiffPct =
                  cardAvgDiff !== null && avgPrice
                    ? ((cardAvgDiff / avgPrice) * 100).toFixed(1)
                    : null
                return (
                  <div
                    key={i}
                    onClick={() =>
                      setSelectedCardIndex(
                        selectedCardIndex === cardHistoryIndex ? null : cardHistoryIndex
                      )
                    }
                    className={`relative text-[10px] px-2 py-1 rounded-lg border text-center group cursor-pointer transition-all ${
                      selectedCardIndex === cardHistoryIndex
                        ? isLatest
                          ? 'bg-emerald-200 border-emerald-400 text-emerald-800 dark:bg-emerald-800/60 dark:border-emerald-500 dark:text-emerald-200 font-bold ring-2 ring-emerald-400'
                          : 'bg-blue-100 border-blue-400 text-blue-700 dark:bg-blue-800/50 dark:border-blue-500 dark:text-blue-200 ring-2 ring-blue-400'
                        : isLatest
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-400 font-bold'
                          : 'bg-white border-gray-200 text-gray-500 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-400'
                    }`}
                    style={{
                      flex: '0 0 calc((100% - 24px) / 5)',
                      maxWidth: 'calc((100% - 24px) / 5)'
                    }}
                  >
                    {canDelete && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setPendingDeleteTarget(historyIdx)
                        }}
                        className="absolute top-1 right-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-red-400 text-[9px] text-white opacity-0 transition-opacity hover:bg-red-500 group-hover:opacity-100"
                        title={isLatest ? '이전 가격으로 롤백' : '이력 삭제'}
                      >
                        ×
                      </button>
                    )}
                    <div>
                      {new Date(h.date).toLocaleDateString('ko-KR', {
                        month: 'numeric',
                        day: 'numeric'
                      })}
                    </div>
                    <div className="font-medium">{formatMeso(h.price)}</div>
                    {(cardDiff !== null || cardAvgDiff !== null) && (
                      <div className="flex items-center justify-center gap-1 mt-0.5 flex-wrap">
                        {cardDiff !== null && cardDiffPct !== null && (
                          <span
                            className={`text-[9px] ${
                              cardDiff > 0
                                ? 'text-red-400'
                                : cardDiff < 0
                                  ? 'text-blue-400'
                                  : 'text-gray-400'
                            }`}
                          >
                            직전{cardDiff > 0 ? '▲' : cardDiff < 0 ? '▼' : '─'}
                            {Math.abs(parseFloat(cardDiffPct))}%
                          </span>
                        )}
                        {cardDiff !== null && cardAvgDiff !== null && (
                          <span className="text-[8px] text-gray-300 dark:text-gray-600">|</span>
                        )}
                        {cardAvgDiff !== null && cardAvgDiffPct !== null && (
                          <span
                            className={`text-[9px] ${
                              cardAvgDiff > 0
                                ? 'text-orange-400'
                                : cardAvgDiff < 0
                                  ? 'text-sky-400'
                                  : 'text-gray-400'
                            }`}
                          >
                            평균{cardAvgDiff > 0 ? '▲' : cardAvgDiff < 0 ? '▼' : '─'}
                            {Math.abs(parseFloat(cardAvgDiffPct))}%
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// 칠흑 / 광휘 장신구 정의
// ────────────────────────────────────────────────────────────

/** 아이템 목록 표의 아이콘 (앱 그림·넥슨 아이콘 주소 → 등록할 때 저장한 주소, 못 받으면 기본 아이콘) */
function DropItemListIcon({
  name,
  iconUrl
}: {
  name: string
  iconUrl?: string
}): React.JSX.Element {
  const src = getDropImage(name) ?? iconUrl
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-900">
      {src && failedSrc !== src ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-contain p-0.5"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <Package size={14} className="text-gray-400 dark:text-gray-500" />
      )}
    </span>
  )
}

// ────────────────────────────────────────────────────────────
// 칠흑/광휘 빠른 등록 패널 (세트마다 카드 하나)
// ────────────────────────────────────────────────────────────
const ACCESSORY_SETS = {
  dark: {
    title: '칠흑의 보스 세트',
    items: DARK_ACCESSORY_ITEMS,
    color: 'var(--color-violet-400)',
    iconFilter: 'invert(60%) sepia(60%) saturate(400%) hue-rotate(240deg)'
  },
  bright: {
    title: '광휘의 보스 세트',
    items: BRIGHT_ACCESSORY_ITEMS,
    color: 'var(--color-amber-400)',
    iconFilter: 'invert(70%) sepia(90%) saturate(500%) hue-rotate(5deg)'
  }
} as const

function AccessoryQuickPanel({
  set,
  showToast,
  onPriceOcr
}: {
  set: keyof typeof ACCESSORY_SETS
  showToast: (msg: string) => void
  /** 위쪽 도구 막대와 같은 [시세 스샷] 창 (스크롤하지 않고 카드 옆에서 열기) */
  onPriceOcr: () => void
}): React.JSX.Element {
  const accessorySet = ACCESSORY_SETS[set]
  const { items, addItem, updateItem } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      addItem: state.addItem,
      updateItem: state.updateItem
    }))
  )
  const [inputs, setInputs] = useState<Record<string, string>>({})

  const registeredMap = new Map(items.map((i) => [i.name, i]))
  const [expandedItem, setExpandedItem] = useState<string | null>(null)

  async function handleRegister(
    name: string,
    priceStr: string,
    setInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>
  ): Promise<void> {
    const price = parseMesoInputOrNaN(priceStr)
    if (isNaN(price) || price < 0) return
    const existing = registeredMap.get(name)
    const iconUrl = getDropImage(name) ?? existing?.iconUrl
    if (existing) {
      await updateItem(existing.id, { price, iconUrl })
      showToast(`${name} 시세 수정 완료`)
    } else {
      await addItem(name, price, undefined, iconUrl)
      showToast(`${name} 등록 완료`)
    }
    setInputs((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleBulkRegister(
    itemList: { name: string; slot: string }[],
    inputs: Record<string, string>,
    setInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>
  ): Promise<void> {
    const toRegister = itemList.filter(({ name }) => {
      const val = inputs[name] ?? ''
      const price = parseMesoInputOrNaN(val)
      return val !== '' && !isNaN(price) && price >= 0
    })
    for (const { name } of toRegister) {
      const val = inputs[name]
      await handleRegister(name, val, setInputs)
    }
    if (toRegister.length > 0) showToast(`${toRegister.length}개 일괄 등록 완료`)
  }

  function priceInput(
    item: { name: string; slot: string },
    inputs: Record<string, string>,
    setInputs: React.Dispatch<React.SetStateAction<Record<string, string>>>
  ): React.JSX.Element {
    const { name, slot } = item
    const existing = registeredMap.get(name)
    const val = inputs[name] ?? ''
    const imgUrl = getDropImage(name) ?? existing?.iconUrl
    const price = parseMesoInputOrNaN(val)
    const canSubmit = val !== '' && !isNaN(price) && price >= 0
    const isRegistered = !!existing
    const isEditing = val !== '' && !!existing

    return (
      <React.Fragment key={name}>
        <div
          className={`flex flex-wrap items-center gap-2 pt-1.5 pb-4 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded-lg px-1 transition sm:flex-nowrap ${
            isRegistered ? 'bg-green-50/40 dark:bg-green-900/10' : ''
          }`}
        >
          {imgUrl ? (
            <img src={imgUrl} alt={name} className="w-7 h-7 object-contain flex-shrink-0" />
          ) : (
            <div className="w-7 h-7 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
              <HelpCircle size={14} className="text-gray-400" />
            </div>
          )}
          <div
            className={`flex-1 min-w-0 ${existing ? 'cursor-pointer select-none' : ''}`}
            title={name}
            onClick={() => existing && setExpandedItem(expandedItem === name ? null : name)}
          >
            <p className="text-sm text-gray-800 dark:text-gray-200 truncate flex items-center gap-1.5">
              <span className="truncate">{name}</span>
              {isRegistered && (
                <span className="inline-flex items-center gap-0.5 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 text-[9px] px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                  <Check size={8} />
                  등록
                </span>
              )}
            </p>
            <p className="text-[10px] text-gray-400 dark:text-gray-500">{slot}</p>
          </div>
          {existing && (
            <span
              className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${
                existing.price > 0
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                  : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/50 dark:border-gray-600'
              }`}
            >
              {existing.price > 0 ? formatMeso(existing.price) : '미설정'}
            </span>
          )}
          <div className="relative w-full sm:w-48 sm:flex-none">
            <input
              value={val}
              onChange={(e) => {
                setInputs((prev) => ({ ...prev, [name]: formatMesoInput(e.target.value) }))
              }}
              placeholder={existing?.price ? existing.price.toLocaleString() : '시세 입력'}
              inputMode="numeric"
              className="w-full max-w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-2 pr-9 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:bg-gray-700 dark:text-gray-100"
              onKeyDown={(e) =>
                e.key === 'Enter' && canSubmit && handleRegister(name, val, setInputs)
              }
            />
            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">
              메소
            </span>
            <KoreanAmountHint value={val} />
          </div>
          {isEditing && (
            <button
              onClick={() => setInputs((prev) => ({ ...prev, [name]: '' }))}
              className="p-1.5 rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex-shrink-0"
              title="입력 취소"
            >
              <X size={11} />
            </button>
          )}
          <Button
            onClick={() => handleRegister(name, val, setInputs)}
            disabled={!canSubmit}
            tone={existing ? 'amber' : 'blue'}
            size="sm"
            weight="normal"
            icon={existing ? Check : Plus}
            iconSize={11}
            className="shrink-0"
          >
            {existing ? '수정' : '등록'}
          </Button>
        </div>
        {expandedItem === name && existing && (
          <PriceHistoryPanel item={existing} onClose={() => setExpandedItem(null)} />
        )}
      </React.Fragment>
    )
  }

  const filledCount = accessorySet.items.filter(({ name }) => (inputs[name] ?? '') !== '').length

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <img
            src={ringIcon}
            alt="ring"
            className="w-4 h-4"
            style={{ filter: accessorySet.iconFilter }}
          />
          <span className="text-sm font-bold" style={{ color: accessorySet.color }}>
            {accessorySet.title}
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">빠른 등록</span>
        </div>
        <div className="flex items-center gap-2">
          <OcrOpenButton label="시세 스샷" title="경매장 스샷으로 시세 갱신" onClick={onPriceOcr} />
          <Button
            onClick={() => handleBulkRegister(accessorySet.items, inputs, setInputs)}
            disabled={filledCount === 0}
            tone="blue"
            size="sm"
            weight="normal"
            icon={Check}
            iconSize={11}
          >
            일괄 등록 {filledCount > 0 && `(${filledCount})`}
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="p-4 flex flex-col min-w-0">
          {accessorySet.items.map((item) => priceInput(item, inputs, setInputs))}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// 연마석 빠른 등록 패널
// ────────────────────────────────────────────────────────────

function WhetstonePricePanel({
  showToast,
  onPriceOcr
}: {
  showToast: (msg: string) => void
  /** 위쪽 도구 막대와 같은 [시세 스샷] 창 (스크롤하지 않고 카드 옆에서 열기) */
  onPriceOcr: () => void
}): React.JSX.Element {
  const { items, addItem, updateItem } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      addItem: state.addItem,
      updateItem: state.updateItem
    }))
  )
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const registeredMap = new Map(items.map((i) => [i.name, i]))
  const [expandedItem, setExpandedItem] = useState<string | null>(null)

  async function handleRegister(name: string, priceStr: string): Promise<void> {
    const price = parseMesoInputOrNaN(priceStr)
    if (isNaN(price) || price < 0) return
    const existing = registeredMap.get(name)
    const iconUrl = getDropImage(name) ?? existing?.iconUrl
    if (existing) {
      await updateItem(existing.id, { price, iconUrl })
      showToast(`${name} 시세 수정 완료`)
    } else {
      await addItem(name, price, undefined, iconUrl)
      showToast(`${name} 등록 완료`)
    }
    setInputs((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleBulkRegister(): Promise<void> {
    const toRegister = WHETSTONE_ITEMS.filter(({ name }) => {
      const val = inputs[name] ?? ''
      const price = parseMesoInputOrNaN(val)
      return val !== '' && !isNaN(price) && price >= 0
    })
    for (const { name } of toRegister) {
      await handleRegister(name, inputs[name])
    }
    if (toRegister.length > 0) showToast(`${toRegister.length}개 일괄 등록 완료`)
  }

  const filledCount = WHETSTONE_ITEMS.filter(({ name }) => (inputs[name] ?? '') !== '').length

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Gem size={14} className="text-blue-400" />
          <span className="text-sm font-bold text-blue-600 dark:text-blue-400">연마석</span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">빠른 등록</span>
        </div>
        <div className="flex items-center gap-2">
          <OcrOpenButton label="시세 스샷" title="경매장 스샷으로 시세 갱신" onClick={onPriceOcr} />
          <Button
            onClick={handleBulkRegister}
            disabled={filledCount === 0}
            tone="blue"
            size="sm"
            weight="normal"
            icon={Check}
            iconSize={11}
          >
            일괄 등록 {filledCount > 0 && `(${filledCount})`}
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="p-4 flex flex-col min-w-0">
          {WHETSTONE_ITEMS.map(({ name, desc }) => {
            const existing = registeredMap.get(name)
            const val = inputs[name] ?? ''
            const imgUrl = getDropImage(name) ?? existing?.iconUrl
            const price = parseMesoInputOrNaN(val)
            const canSubmit = val !== '' && !isNaN(price) && price >= 0
            const isEditing = val !== '' && !!existing
            return (
              <React.Fragment key={name}>
                <div
                  className={`flex flex-wrap items-center gap-2 pt-1.5 pb-4 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded-lg px-1 transition sm:flex-nowrap ${existing ? 'bg-green-50/40 dark:bg-green-900/10' : ''}`}
                >
                  {imgUrl ? (
                    <img src={imgUrl} alt={name} className="w-7 h-7 object-contain flex-shrink-0" />
                  ) : (
                    <div className="w-7 h-7 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                      <HelpCircle size={14} className="text-gray-400" />
                    </div>
                  )}
                  <div
                    className={`flex-1 min-w-0 ${existing ? 'cursor-pointer select-none' : ''}`}
                    title={name}
                    onClick={() => existing && setExpandedItem(expandedItem === name ? null : name)}
                  >
                    <p className="text-sm text-gray-800 dark:text-gray-200 truncate flex items-center gap-1.5">
                      <span className="truncate">{name}</span>
                      {existing && (
                        <span className="inline-flex items-center gap-0.5 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 text-[9px] px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                          <Check size={8} />
                          등록
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">{desc}</p>
                  </div>
                  {existing && (
                    <span
                      className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${
                        existing.price > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                          : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/50 dark:border-gray-600'
                      }`}
                    >
                      {existing.price > 0 ? formatMeso(existing.price) : '미설정'}
                    </span>
                  )}
                  <div className="relative w-full sm:w-48 sm:flex-none">
                    <input
                      value={val}
                      onChange={(e) => {
                        setInputs((prev) => ({
                          ...prev,
                          [name]: formatMesoInput(e.target.value)
                        }))
                      }}
                      placeholder={existing?.price ? existing.price.toLocaleString() : '시세 입력'}
                      inputMode="numeric"
                      className="w-full max-w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-2 pr-9 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:bg-gray-700 dark:text-gray-100"
                      onKeyDown={(e) => e.key === 'Enter' && canSubmit && handleRegister(name, val)}
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">
                      메소
                    </span>
                    <KoreanAmountHint value={val} />
                  </div>
                  {isEditing && (
                    <button
                      onClick={() => setInputs((prev) => ({ ...prev, [name]: '' }))}
                      className="p-1.5 rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex-shrink-0"
                      title="입력 취소"
                    >
                      <X size={11} />
                    </button>
                  )}
                  <Button
                    onClick={() => handleRegister(name, val)}
                    disabled={!canSubmit}
                    tone={existing ? 'amber' : 'blue'}
                    size="sm"
                    weight="normal"
                    icon={existing ? Check : Plus}
                    iconSize={11}
                    className="shrink-0"
                  >
                    {existing ? '수정' : '등록'}
                  </Button>
                </div>
                {expandedItem === name && existing && (
                  <PriceHistoryPanel item={existing} onClose={() => setExpandedItem(null)} />
                )}
              </React.Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// 소울 에테르 빠른 등록 패널
// ────────────────────────────────────────────────────────────

function SoulEtherPricePanel({
  showToast,
  onPriceOcr
}: {
  showToast: (msg: string) => void
  /** 위쪽 도구 막대와 같은 [시세 스샷] 창 (스크롤하지 않고 카드 옆에서 열기) */
  onPriceOcr: () => void
}): React.JSX.Element {
  const { items, addItem, updateItem } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      addItem: state.addItem,
      updateItem: state.updateItem
    }))
  )
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const registeredMap = new Map(items.map((i) => [i.name, i]))
  const [expandedItem, setExpandedItem] = useState<string | null>(null)

  async function handleRegister(name: string, priceStr: string): Promise<void> {
    const price = parseMesoInputOrNaN(priceStr)
    if (isNaN(price) || price < 0) return
    const existing = registeredMap.get(name)
    const iconUrl = getDropImage(name) ?? existing?.iconUrl
    if (existing) {
      await updateItem(existing.id, { price, iconUrl })
      showToast(`${name} 시세 수정 완료`)
    } else {
      await addItem(name, price, undefined, iconUrl)
      showToast(`${name} 등록 완료`)
    }
    setInputs((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleBulkRegister(): Promise<void> {
    const toRegister = SOUL_ETHER_ITEMS.filter(({ name }) => {
      const val = inputs[name] ?? ''
      const price = parseMesoInputOrNaN(val)
      return val !== '' && !isNaN(price) && price >= 0
    })
    for (const { name } of toRegister) {
      await handleRegister(name, inputs[name])
    }
    if (toRegister.length > 0) showToast(`${toRegister.length}개 일괄 등록 완료`)
  }

  const filledCount = SOUL_ETHER_ITEMS.filter(({ name }) => (inputs[name] ?? '') !== '').length

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Gem size={14} className="text-blue-400" />
          <span className="text-sm font-bold text-blue-600 dark:text-blue-400">소울 에테르</span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">빠른 등록</span>
        </div>
        <div className="flex items-center gap-2">
          <OcrOpenButton label="시세 스샷" title="경매장 스샷으로 시세 갱신" onClick={onPriceOcr} />
          <Button
            onClick={handleBulkRegister}
            disabled={filledCount === 0}
            tone="blue"
            size="sm"
            weight="normal"
            icon={Check}
            iconSize={11}
          >
            일괄 등록 {filledCount > 0 && `(${filledCount})`}
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="p-4 flex flex-col min-w-0">
          {SOUL_ETHER_ITEMS.map(({ name, desc }) => {
            const existing = registeredMap.get(name)
            const val = inputs[name] ?? ''
            const imgUrl = getDropImage(name) ?? existing?.iconUrl
            const price = parseMesoInputOrNaN(val)
            const canSubmit = val !== '' && !isNaN(price) && price >= 0
            const isEditing = val !== '' && !!existing
            return (
              <React.Fragment key={name}>
                <div
                  className={`flex flex-wrap items-center gap-2 pt-1.5 pb-4 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded-lg px-1 transition sm:flex-nowrap ${existing ? 'bg-green-50/40 dark:bg-green-900/10' : ''}`}
                >
                  {imgUrl ? (
                    <img src={imgUrl} alt={name} className="w-7 h-7 object-contain flex-shrink-0" />
                  ) : (
                    <div className="w-7 h-7 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                      <HelpCircle size={14} className="text-gray-400" />
                    </div>
                  )}
                  <div
                    className={`flex-1 min-w-0 ${existing ? 'cursor-pointer select-none' : ''}`}
                    title={name}
                    onClick={() => existing && setExpandedItem(expandedItem === name ? null : name)}
                  >
                    <p className="text-sm text-gray-800 dark:text-gray-200 truncate flex items-center gap-1.5">
                      <span className="truncate">{name}</span>
                      {existing && (
                        <span className="inline-flex items-center gap-0.5 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 text-[9px] px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                          <Check size={8} />
                          등록
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">{desc}</p>
                  </div>
                  {existing && (
                    <span
                      className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${
                        existing.price > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                          : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/50 dark:border-gray-600'
                      }`}
                    >
                      {existing.price > 0 ? formatMeso(existing.price) : '미설정'}
                    </span>
                  )}
                  <div className="relative w-full sm:w-48 sm:flex-none">
                    <input
                      value={val}
                      onChange={(e) => {
                        setInputs((prev) => ({
                          ...prev,
                          [name]: formatMesoInput(e.target.value)
                        }))
                      }}
                      placeholder={existing?.price ? existing.price.toLocaleString() : '시세 입력'}
                      inputMode="numeric"
                      className="w-full max-w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-2 pr-9 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:bg-gray-700 dark:text-gray-100"
                      onKeyDown={(e) => e.key === 'Enter' && canSubmit && handleRegister(name, val)}
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">
                      메소
                    </span>
                    <KoreanAmountHint value={val} />
                  </div>
                  {isEditing && (
                    <button
                      onClick={() => setInputs((prev) => ({ ...prev, [name]: '' }))}
                      className="p-1.5 rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex-shrink-0"
                      title="입력 취소"
                    >
                      <X size={11} />
                    </button>
                  )}
                  <Button
                    onClick={() => handleRegister(name, val)}
                    disabled={!canSubmit}
                    tone={existing ? 'amber' : 'blue'}
                    size="sm"
                    weight="normal"
                    icon={existing ? Check : Plus}
                    iconSize={11}
                    className="shrink-0"
                  >
                    {existing ? '수정' : '등록'}
                  </Button>
                </div>
                {expandedItem === name && existing && (
                  <PriceHistoryPanel item={existing} onClose={() => setExpandedItem(null)} />
                )}
              </React.Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// 특수 스킬 반지 빠른 등록 패널
// ────────────────────────────────────────────────────────────

function SkillRingPanel({
  showToast,
  onPriceOcr
}: {
  showToast: (msg: string) => void
  /** 위쪽 도구 막대와 같은 [시세 스샷] 창 (스크롤하지 않고 카드 옆에서 열기) */
  onPriceOcr: () => void
}): React.JSX.Element {
  const { items, addItem, updateItem } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      addItem: state.addItem,
      updateItem: state.updateItem
    }))
  )
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const registeredMap = new Map(items.map((i) => [i.name, i]))
  const [expandedItem, setExpandedItem] = useState<string | null>(null)

  async function handleRegister(name: string, priceStr: string): Promise<void> {
    const price = parseMesoInputOrNaN(priceStr)
    if (isNaN(price) || price < 0) return
    const existing = registeredMap.get(name)
    const iconUrl = getDropImage(name) ?? existing?.iconUrl
    if (existing) {
      await updateItem(existing.id, { price, iconUrl })
      showToast(`${name} 시세 수정 완료`)
    } else {
      await addItem(name, price, undefined, iconUrl)
      showToast(`${name} 등록 완료`)
    }
    setInputs((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleBulkRegister(): Promise<void> {
    const toRegister = SKILL_RING_ITEMS.filter(({ name }) => {
      const val = inputs[name] ?? ''
      const price = parseMesoInputOrNaN(val)
      return val !== '' && !isNaN(price) && price >= 0
    })
    for (const { name } of toRegister) {
      await handleRegister(name, inputs[name])
    }
    if (toRegister.length > 0) showToast(`${toRegister.length}개 일괄 등록 완료`)
  }

  const filledCount = SKILL_RING_ITEMS.filter(({ name }) => (inputs[name] ?? '') !== '').length

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <img
            src={ringIcon}
            alt="ring"
            className="w-4 h-4"
            style={{ filter: 'invert(50%) sepia(80%) saturate(400%) hue-rotate(120deg)' }}
          />
          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
            특수 스킬 반지
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">빠른 등록</span>
        </div>
        <div className="flex items-center gap-2">
          <OcrOpenButton label="시세 스샷" title="경매장 스샷으로 시세 갱신" onClick={onPriceOcr} />
          <Button
            onClick={handleBulkRegister}
            disabled={filledCount === 0}
            tone="blue"
            size="sm"
            weight="normal"
            icon={Check}
            iconSize={11}
          >
            일괄 등록 {filledCount > 0 && `(${filledCount})`}
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="p-4 flex flex-col min-w-0">
          {SKILL_RING_ITEMS.map(({ name, desc }) => {
            const existing = registeredMap.get(name)
            const val = inputs[name] ?? ''
            const imgUrl = getDropImage(name) ?? existing?.iconUrl
            const price = parseMesoInputOrNaN(val)
            const canSubmit = val !== '' && !isNaN(price) && price >= 0
            const isEditing = val !== '' && !!existing
            return (
              <React.Fragment key={name}>
                <div
                  className={`flex flex-wrap items-center gap-2 pt-1.5 pb-4 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded-lg px-1 transition sm:flex-nowrap ${existing ? 'bg-green-50/40 dark:bg-green-900/10' : ''}`}
                >
                  {imgUrl ? (
                    <img src={imgUrl} alt={name} className="w-7 h-7 object-contain flex-shrink-0" />
                  ) : (
                    <div className="w-7 h-7 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                      <img src={ringIcon} alt="ring" className="w-4 h-4 opacity-40" />
                    </div>
                  )}
                  <div
                    className={`flex-1 min-w-0 ${existing ? 'cursor-pointer select-none' : ''}`}
                    title={name}
                    onClick={() => existing && setExpandedItem(expandedItem === name ? null : name)}
                  >
                    <p className="text-sm text-gray-800 dark:text-gray-200 truncate flex items-center gap-1.5">
                      <span className="truncate">{name}</span>
                      {existing && (
                        <span className="inline-flex items-center gap-0.5 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 text-[9px] px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                          <Check size={8} />
                          등록
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">{desc}</p>
                  </div>
                  {existing && (
                    <span
                      className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${
                        existing.price > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                          : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/50 dark:border-gray-600'
                      }`}
                    >
                      {existing.price > 0 ? formatMeso(existing.price) : '미설정'}
                    </span>
                  )}
                  <div className="relative w-full sm:w-48 sm:flex-none">
                    <input
                      value={val}
                      onChange={(e) => {
                        setInputs((prev) => ({
                          ...prev,
                          [name]: formatMesoInput(e.target.value)
                        }))
                      }}
                      placeholder={existing?.price ? existing.price.toLocaleString() : '시세 입력'}
                      inputMode="numeric"
                      className="w-full max-w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-2 pr-9 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 dark:bg-gray-700 dark:text-gray-100"
                      onKeyDown={(e) => e.key === 'Enter' && canSubmit && handleRegister(name, val)}
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">
                      메소
                    </span>
                    <KoreanAmountHint value={val} />
                  </div>
                  {isEditing && (
                    <button
                      onClick={() => setInputs((prev) => ({ ...prev, [name]: '' }))}
                      className="p-1.5 rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex-shrink-0"
                      title="입력 취소"
                    >
                      <X size={11} />
                    </button>
                  )}
                  <Button
                    onClick={() => handleRegister(name, val)}
                    disabled={!canSubmit}
                    tone={existing ? 'amber' : 'blue'}
                    size="sm"
                    weight="normal"
                    icon={existing ? Check : Plus}
                    iconSize={11}
                    className="shrink-0"
                  >
                    {existing ? '수정' : '등록'}
                  </Button>
                </div>
                {expandedItem === name && existing && (
                  <PriceHistoryPanel item={existing} onClose={() => setExpandedItem(null)} />
                )}
              </React.Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// 익셉셔널 해머 빠른 등록 패널
// ────────────────────────────────────────────────────────────

function ExceptionalHammerPanel({
  showToast,
  onPriceOcr
}: {
  showToast: (msg: string) => void
  /** 위쪽 도구 막대와 같은 [시세 스샷] 창 (스크롤하지 않고 카드 옆에서 열기) */
  onPriceOcr: () => void
}): React.JSX.Element {
  const { items, addItem, updateItem } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      addItem: state.addItem,
      updateItem: state.updateItem
    }))
  )
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const registeredMap = new Map(items.map((i) => [i.name, i]))
  const [expandedItem, setExpandedItem] = useState<string | null>(null)

  async function handleRegister(name: string, priceStr: string): Promise<void> {
    const price = parseMesoInputOrNaN(priceStr)
    if (isNaN(price) || price < 0) return
    const existing = registeredMap.get(name)
    const iconUrl = getDropImage(name) ?? existing?.iconUrl
    if (existing) {
      await updateItem(existing.id, { price, iconUrl })
      showToast(`${name} 시세 수정 완료`)
    } else {
      await addItem(name, price, undefined, iconUrl)
      showToast(`${name} 등록 완료`)
    }
    setInputs((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleBulkRegister(): Promise<void> {
    const toRegister = EXCEPTIONAL_HAMMER_ITEMS.filter(({ name }) => {
      const val = inputs[name] ?? ''
      const price = parseMesoInputOrNaN(val)
      return val !== '' && !isNaN(price) && price >= 0
    })
    for (const { name } of toRegister) {
      await handleRegister(name, inputs[name])
    }
    if (toRegister.length > 0) showToast(`${toRegister.length}개 일괄 등록 완료`)
  }

  const filledCount = EXCEPTIONAL_HAMMER_ITEMS.filter(
    ({ name }) => (inputs[name] ?? '') !== ''
  ).length

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Hammer size={14} className="text-orange-400" />
          <span className="text-sm font-bold text-orange-600 dark:text-orange-400">
            익셉셔널 해머
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">빠른 등록</span>
        </div>
        <div className="flex items-center gap-2">
          <OcrOpenButton label="시세 스샷" title="경매장 스샷으로 시세 갱신" onClick={onPriceOcr} />
          <Button
            onClick={handleBulkRegister}
            disabled={filledCount === 0}
            tone="blue"
            size="sm"
            weight="normal"
            icon={Check}
            iconSize={11}
          >
            일괄 등록 {filledCount > 0 && `(${filledCount})`}
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="p-4 flex flex-col min-w-0">
          {EXCEPTIONAL_HAMMER_ITEMS.map(({ name, desc }) => {
            const existing = registeredMap.get(name)
            const val = inputs[name] ?? ''
            const imgUrl = getDropImage(name) ?? existing?.iconUrl
            const price = parseMesoInputOrNaN(val)
            const canSubmit = val !== '' && !isNaN(price) && price >= 0
            const isEditing = val !== '' && !!existing
            return (
              <React.Fragment key={name}>
                <div
                  className={`flex flex-wrap items-center gap-2 pt-1.5 pb-4 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded-lg px-1 transition sm:flex-nowrap ${existing ? 'bg-green-50/40 dark:bg-green-900/10' : ''}`}
                >
                  {imgUrl ? (
                    <img src={imgUrl} alt={name} className="w-7 h-7 object-contain flex-shrink-0" />
                  ) : (
                    <div className="w-7 h-7 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                      <HelpCircle size={14} className="text-gray-400" />
                    </div>
                  )}
                  <div
                    className={`flex-1 min-w-0 ${existing ? 'cursor-pointer select-none' : ''}`}
                    title={name}
                    onClick={() => existing && setExpandedItem(expandedItem === name ? null : name)}
                  >
                    <p className="text-sm text-gray-800 dark:text-gray-200 truncate flex items-center gap-1.5">
                      <span className="truncate">{name}</span>
                      {existing && (
                        <span className="inline-flex items-center gap-0.5 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 text-[9px] px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                          <Check size={8} />
                          등록
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">{desc}</p>
                  </div>
                  {existing && (
                    <span
                      className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${
                        existing.price > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                          : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/50 dark:border-gray-600'
                      }`}
                    >
                      {existing.price > 0 ? formatMeso(existing.price) : '미설정'}
                    </span>
                  )}
                  <div className="relative w-full sm:w-48 sm:flex-none">
                    <input
                      value={val}
                      onChange={(e) => {
                        setInputs((prev) => ({
                          ...prev,
                          [name]: formatMesoInput(e.target.value)
                        }))
                      }}
                      placeholder={existing?.price ? existing.price.toLocaleString() : '시세 입력'}
                      inputMode="numeric"
                      className="w-full max-w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-2 pr-9 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:bg-gray-700 dark:text-gray-100"
                      onKeyDown={(e) => e.key === 'Enter' && canSubmit && handleRegister(name, val)}
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">
                      메소
                    </span>
                    <KoreanAmountHint value={val} />
                  </div>
                  {isEditing && (
                    <button
                      onClick={() => setInputs((prev) => ({ ...prev, [name]: '' }))}
                      className="p-1.5 rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex-shrink-0"
                      title="입력 취소"
                    >
                      <X size={11} />
                    </button>
                  )}
                  <Button
                    onClick={() => handleRegister(name, val)}
                    disabled={!canSubmit}
                    tone={existing ? 'amber' : 'blue'}
                    size="sm"
                    weight="normal"
                    icon={existing ? Check : Plus}
                    iconSize={11}
                    className="shrink-0"
                  >
                    {existing ? '수정' : '등록'}
                  </Button>
                </div>
                {expandedItem === name && existing && (
                  <PriceHistoryPanel item={existing} onClose={() => setExpandedItem(null)} />
                )}
              </React.Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// 에테르넬 방어구 빠른 등록 패널
// ────────────────────────────────────────────────────────────

function EternelArmorPanel({
  showToast,
  onPriceOcr
}: {
  showToast: (msg: string) => void
  /** 위쪽 도구 막대와 같은 [시세 스샷] 창 (스크롤하지 않고 카드 옆에서 열기) */
  onPriceOcr: () => void
}): React.JSX.Element {
  const { items, addItem, updateItem } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      addItem: state.addItem,
      updateItem: state.updateItem
    }))
  )
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const registeredMap = new Map(items.map((i) => [i.name, i]))
  const [expandedItem, setExpandedItem] = useState<string | null>(null)

  async function handleRegister(name: string, priceStr: string): Promise<void> {
    const price = parseMesoInputOrNaN(priceStr)
    if (isNaN(price) || price < 0) return
    const existing = registeredMap.get(name)
    const iconUrl = getDropImage(name) ?? existing?.iconUrl
    if (existing) {
      await updateItem(existing.id, { price, iconUrl })
      showToast(`${name} 시세 수정 완료`)
    } else {
      await addItem(name, price, undefined, iconUrl)
      showToast(`${name} 등록 완료`)
    }
    setInputs((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleBulkRegister(): Promise<void> {
    const toRegister = ETERNEL_ARMOR_ITEMS.filter(({ name }) => {
      const val = inputs[name] ?? ''
      const price = parseMesoInputOrNaN(val)
      return val !== '' && !isNaN(price) && price >= 0
    })
    for (const { name } of toRegister) {
      await handleRegister(name, inputs[name])
    }
    if (toRegister.length > 0) showToast(`${toRegister.length}개 일괄 등록 완료`)
  }

  const filledCount = ETERNEL_ARMOR_ITEMS.filter(({ name }) => (inputs[name] ?? '') !== '').length

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Shirt size={14} className="text-teal-400" />
          <span className="text-sm font-bold text-teal-600 dark:text-teal-400">
            에테르넬 방어구
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500 font-normal">빠른 등록</span>
        </div>
        <div className="flex items-center gap-2">
          <OcrOpenButton label="시세 스샷" title="경매장 스샷으로 시세 갱신" onClick={onPriceOcr} />
          <Button
            onClick={handleBulkRegister}
            disabled={filledCount === 0}
            tone="blue"
            size="sm"
            weight="normal"
            icon={Check}
            iconSize={11}
          >
            일괄 등록 {filledCount > 0 && `(${filledCount})`}
          </Button>
        </div>
      </div>
      <div className="min-w-0">
        <div className="p-4 flex flex-col min-w-0">
          {ETERNEL_ARMOR_ITEMS.map(({ name, desc }) => {
            const existing = registeredMap.get(name)
            const val = inputs[name] ?? ''
            const imgUrl = getDropImage(name) ?? existing?.iconUrl
            const price = parseMesoInputOrNaN(val)
            const canSubmit = val !== '' && !isNaN(price) && price >= 0
            const isEditing = val !== '' && !!existing
            return (
              <React.Fragment key={name}>
                <div
                  className={`flex flex-wrap items-center gap-2 pt-1.5 pb-4 border-b border-gray-100 dark:border-gray-700 last:border-0 rounded-lg px-1 transition sm:flex-nowrap ${existing ? 'bg-green-50/40 dark:bg-green-900/10' : ''}`}
                >
                  {imgUrl ? (
                    <img src={imgUrl} alt={name} className="w-7 h-7 object-contain flex-shrink-0" />
                  ) : (
                    <div className="w-7 h-7 rounded bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                      <HelpCircle size={14} className="text-gray-400" />
                    </div>
                  )}
                  <div
                    className={`flex-1 min-w-0 ${existing ? 'cursor-pointer select-none' : ''}`}
                    title={name}
                    onClick={() => existing && setExpandedItem(expandedItem === name ? null : name)}
                  >
                    <p className="text-sm text-gray-800 dark:text-gray-200 truncate flex items-center gap-1.5">
                      <span className="truncate">{name}</span>
                      {existing && (
                        <span className="inline-flex items-center gap-0.5 bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 text-[9px] px-1.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                          <Check size={8} />
                          등록
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-gray-500">{desc}</p>
                  </div>
                  {existing && (
                    <span
                      className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${
                        existing.price > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800'
                          : 'bg-gray-50 text-gray-400 border-gray-200 dark:bg-gray-700/50 dark:border-gray-600'
                      }`}
                    >
                      {existing.price > 0 ? formatMeso(existing.price) : '미설정'}
                    </span>
                  )}
                  <div className="relative w-full sm:w-48 sm:flex-none">
                    <input
                      value={val}
                      onChange={(e) => {
                        setInputs((prev) => ({
                          ...prev,
                          [name]: formatMesoInput(e.target.value)
                        }))
                      }}
                      placeholder={existing?.price ? existing.price.toLocaleString() : '시세 입력'}
                      inputMode="numeric"
                      className="w-full max-w-full border border-gray-300 dark:border-gray-600 rounded-lg pl-2 pr-9 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:bg-gray-700 dark:text-gray-100"
                      onKeyDown={(e) => e.key === 'Enter' && canSubmit && handleRegister(name, val)}
                    />
                    <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none">
                      메소
                    </span>
                    <KoreanAmountHint value={val} />
                  </div>
                  {isEditing && (
                    <button
                      onClick={() => setInputs((prev) => ({ ...prev, [name]: '' }))}
                      className="p-1.5 rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 transition flex-shrink-0"
                      title="입력 취소"
                    >
                      <X size={11} />
                    </button>
                  )}
                  <Button
                    onClick={() => handleRegister(name, val)}
                    disabled={!canSubmit}
                    tone={existing ? 'amber' : 'blue'}
                    size="sm"
                    weight="normal"
                    icon={existing ? Check : Plus}
                    iconSize={11}
                    className="shrink-0"
                  >
                    {existing ? '수정' : '등록'}
                  </Button>
                </div>
                {expandedItem === name && existing && (
                  <PriceHistoryPanel item={existing} onClose={() => setExpandedItem(null)} />
                )}
              </React.Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// EditRow - 아이템 인라인 수정 행
// ────────────────────────────────────────────────────────────
function EditRow({
  id,
  name,
  price,
  description,
  onCancel
}: {
  id: string
  name: string
  price: number
  description?: string
  onCancel: () => void
}): React.JSX.Element {
  const updateItem = useDropStore((state) => state.updateItem)
  const [editName, setEditName] = useState(name)
  const [editPrice, setEditPrice] = useState(price.toLocaleString('ko-KR'))
  const [editDesc, setEditDesc] = useState(description ?? '')

  async function handleSave(): Promise<void> {
    const p = parseMesoInputOrNaN(editPrice)
    if (!editName.trim() || isNaN(p) || p < 0) return
    await updateItem(id, {
      name: editName.trim(),
      price: p,
      description: editDesc.trim() || undefined,
      iconUrl: getDropImage(editName.trim())
    })
    onCancel()
  }

  return (
    <tr className="bg-blue-50 dark:bg-blue-900/20">
      <td className="px-3 py-2">
        <input
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          className="w-full border border-blue-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:border-blue-700 dark:bg-gray-700 dark:text-gray-100"
        />
      </td>
      <td className="px-3 py-2 text-xs text-gray-400">—</td>
      <td className="px-3 pt-2 pb-4">
        <div className="relative w-48">
          <input
            value={editPrice}
            onChange={(e) => setEditPrice(formatMesoInput(e.target.value))}
            type="text"
            inputMode="numeric"
            className="w-full border border-blue-300 rounded pl-2 pr-8 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:border-blue-700 dark:bg-gray-700 dark:text-gray-100"
            placeholder="시세"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">
            메소
          </span>
          <KoreanAmountHint value={editPrice} />
        </div>
      </td>
      <td className="px-3 py-2">
        <input
          value={editDesc}
          onChange={(e) => setEditDesc(e.target.value)}
          className="w-full border border-blue-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 dark:border-blue-700 dark:bg-gray-700 dark:text-gray-100"
          placeholder="메모 (선택)"
        />
      </td>
      <td className="px-3 py-2 whitespace-nowrap">
        <div className="flex gap-1">
          <button
            onClick={handleSave}
            className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition"
          >
            <Check size={14} />
          </button>
          <button
            onClick={onCancel}
            className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700/50 transition"
          >
            <X size={14} />
          </button>
        </div>
      </td>
    </tr>
  )
}

export default function DropItemSettings({
  onOpenBossParty
}: {
  onOpenBossParty?: () => void
} = {}): React.JSX.Element {
  const {
    items,
    records,
    history: incomeHistory,
    addItem,
    updateItem,
    removeItem
  } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      records: state.records,
      history: state.history,
      addItem: state.addItem,
      updateItem: state.updateItem,
      removeItem: state.removeItem
    }))
  )
  const characters = useCharacterStore((state) => state.characters)
  const entries = useLedgerStore((state) => state.entries)
  const income = useIncomeStore((state) => state.income)
  // 시세 등록·수정 완료는 오른쪽 아래 공용 알림으로 보여 준다
  const showToast = useCallback((message: string) => notifySuccess(message), [])
  const [newName, setNewName] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  /** 등록된 아이템 표: 빠른 등록·보스 드롭 목록의 아이템 / 직접 등록한 아이템 */
  const [itemListTab, setItemListTab] = useState<'catalog' | 'custom'>('catalog')
  /** 시세 기록을 펼친 아이템 */
  const [historyItemId, setHistoryItemId] = useState<string | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [selectedBoss, setSelectedBoss] = useState<string | null>(null)
  // 고른 보스의 드롭 아이템을 볼 난이도 ('all' = 모든 난이도)
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all')
  const [bossImportOpen, setBossImportOpen] = useState(true)
  const [isPartySplitOpen, setIsPartySplitOpen] = useState(false)
  /** 아이템 직접 등록의 [스샷 입력] 창 */
  const [customOcrOpen, setCustomOcrOpen] = useState(false)
  const [priceOcrOpen, setPriceOcrOpen] = useState(false)
  const [priceOcrBusy, setPriceOcrBusy] = useState(false)
  const [priceOcrDraft, setPriceOcrDraft] = useState<{
    previewBlob: Blob | null
    rows: ParsedAuctionRow[]
    selectedIndex: number
    /** 한 번에 반영할 줄 (같은 아이템은 한 줄만 — priceOcrSelection) */
    checked?: boolean[]
    /** 이름에 레벨이 없는 특수 스킬 반지 등 여러 후보 중 줄별로 고른 아이템 이름 */
    selectedCandidates?: Record<number, string>
    rawText?: string
    error?: string
  } | null>(null)
  const priceOcrRequest = useLatestRequest()
  const [priceOcrBulkSaving, setPriceOcrBulkSaving] = useState(false)

  // 드롭 기록 카드에 넘길 주차/월 목록 (수익 현황 페이지와 같은 기준으로 만든다)
  const bossMap = useBossMap()
  const { currentWeekKey, allWeeks, allMonthKeys } = buildIncomePageSummary({
    items,
    records,
    incomeHistory,
    characters,
    entries,
    currentCrystalIncome: income?.totalOptimalIncome ?? 0,
    bossMap
  })
  const weekOptions = Array.from(
    new Set([currentWeekKey, ...allWeeks.map((week) => week.weekKey)])
  ).sort((left, right) => right.localeCompare(left))
  const currentMonthKey = getMonthKey(currentWeekKey)
  const [selectedDropWeekKey, setSelectedDropWeekKey] = useState(currentWeekKey)
  const [selectedDropMonthKey, setSelectedDropMonthKey] = useState(currentMonthKey)
  const resolvedDropWeekKey = weekOptions.includes(selectedDropWeekKey)
    ? selectedDropWeekKey
    : currentWeekKey
  const resolvedDropMonthKey = allMonthKeys.includes(selectedDropMonthKey)
    ? selectedDropMonthKey
    : currentMonthKey

  // 직접 등록 입력 상태 (등록 가능 여부와 안내 문구를 화면에서 바로 보여 준다)
  const trimmedNewName = newName.trim()
  const parsedNewPrice = parseMesoInputOrNaN(newPrice)
  const hasValidNewPrice = Number.isFinite(parsedNewPrice) && parsedNewPrice >= 0
  const isDuplicateNewName =
    trimmedNewName.length > 0 && items.some((item) => item.name === trimmedNewName)
  const newItemIconUrl = trimmedNewName ? getDropImage(trimmedNewName) : undefined
  // 빠른 등록(보스별 목록)에 이미 있는 이름이면 그쪽을 쓰도록 알려 준다
  const quickRegisterBosses = trimmedNewName ? getBossesForDropItem(trimmedNewName) : []
  const canAddNewItem = trimmedNewName.length > 0 && hasValidNewPrice && !isDuplicateNewName
  const newItemHint = isDuplicateNewName
    ? '이미 등록된 아이템입니다.'
    : trimmedNewName.length > 0 && !hasValidNewPrice
      ? '시세를 숫자로 입력하세요. (0도 가능)'
      : quickRegisterBosses.length > 0
        ? `'${quickRegisterBosses[0]}' 빠른 등록 목록에 있는 아이템입니다. 위에서 추가하면 이름을 직접 적지 않아도 됩니다.`
        : newItemIconUrl
          ? '아이콘을 찾았습니다. 등록하면 함께 저장됩니다.'
          : ''

  const bossNames = getBossNamesWithDrops()
  const registeredNames = new Set(items.map((i) => i.name))
  const registeredByName = new Map(items.map((i) => [i.name, i]))
  const selectedBossDifficulties = selectedBoss ? getDropsByDifficultyForBoss(selectedBoss) : []
  const selectedBossDrops = selectedBoss
    ? (selectedBossDifficulties.find((d) => d.difficulty === selectedDifficulty)?.items ??
      getDropItemsForBoss(selectedBoss))
    : []
  // 빠른 등록·보스 드롭 목록에 없는 이름은 직접 등록한 아이템
  const isCatalogItem = (name: string): boolean =>
    QUICK_REGISTER_ITEM_NAMES.includes(name) ||
    getBossesForDropItem(name).length > 0 ||
    RETIRED_BOSS_DROP_NAMES.includes(name)
  const catalogItems = items.filter((item) => isCatalogItem(item.name))
  const customItems = items.filter((item) => !isCatalogItem(item.name))
  const listedItems = itemListTab === 'catalog' ? catalogItems : customItems

  async function handleAdd(): Promise<void> {
    if (!canAddNewItem) return
    const name = trimmedNewName
    const priceInput = newPrice
    // 스토어는 목록에 먼저 넣고 저장하므로, 저장하는 동안 입력란 이름이 '이미 등록된 아이템입니다.'로
    // 잠깐 보이지 않게 입력란부터 비운다
    setNewName('')
    setNewPrice('')
    try {
      await addItem(name, parsedNewPrice, undefined, newItemIconUrl)
      showToast(`${name} 등록 완료`)
    } catch (err) {
      // 저장하지 못하면 스토어가 목록에서 다시 빼므로, 그새 새로 입력하지 않았으면 입력한 값을 돌려놓는다
      setNewName((current) => (current === '' ? name : current))
      setNewPrice((current) => (current === '' ? priceInput : current))
      reportPersistError(err)
    }
  }

  async function importItem(name: string): Promise<void> {
    if (registeredNames.has(name)) return
    await addItem(name, 0, undefined, getDropImage(name))
    showToast(`${name} 추가 완료`)
  }

  async function importAllDrops(drops: string[]): Promise<void> {
    const toAdd = drops.filter((name) => !registeredNames.has(name))
    for (const name of toAdd) {
      await addItem(name, 0, undefined, getDropImage(name))
    }
    if (toAdd.length > 0) showToast(`${toAdd.length}개 추가 완료`)
  }

  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  function resetPriceOcr(): void {
    priceOcrRequest.cancel()
    setPriceOcrBusy(false)
    setPriceOcrDraft(null)
  }

  function openPriceOcrModal(): void {
    resetPriceOcr()
    setPriceOcrOpen(true)
  }

  async function handlePriceOcrBlob(blob: Blob): Promise<void> {
    if (priceOcrBusy) return
    const requestId = priceOcrRequest.begin()
    setPriceOcrBusy(true)
    try {
      const ocrRes = await runOcrOnBlob(blob, { preset: 'auction' })
      if (!priceOcrRequest.isLatest(requestId)) return
      if (!ocrRes.ok) {
        setPriceOcrDraft({
          previewBlob: blob,
          rows: [],
          selectedIndex: 0,
          error: ocrRes.message
        })
        return
      }

      const dictionary = buildDropOnlyDictionary(items.map((item) => item.name))
      let rows = parseAuctionOcr(ocrRes.lines, dictionary)
      let rawText = ocrRes.text

      const hasUsableRow = (candidates: readonly ParsedAuctionRow[]): boolean =>
        candidates.some(
          (row) =>
            resolveAllowedDropItem(row.baseItemName ?? row.itemName, items).allowed &&
            pickAuctionUnitPrice(row) !== undefined
        )

      if (!hasUsableRow(rows)) {
        const fallbackRes = await runOcrOnBlob(blob, { preset: 'standard' })
        if (fallbackRes.ok) {
          const fallbackRows = parseAuctionOcr(fallbackRes.lines, dictionary)
          if (hasUsableRow(fallbackRows) || (rows.length === 0 && fallbackRows.length > 0)) {
            rows = fallbackRows
            rawText = fallbackRes.text
          }
        }
      }

      if (!priceOcrRequest.isLatest(requestId)) return
      const firstAllowedIdx = rows.findIndex(
        (row) =>
          resolveAllowedDropItem(row.baseItemName ?? row.itemName, items).allowed &&
          pickAuctionUnitPrice(row) !== undefined
      )
      setPriceOcrDraft({
        previewBlob: blob,
        rows,
        selectedIndex: firstAllowedIdx >= 0 ? firstAllowedIdx : 0,
        checked: initialPriceChecks(rows, items),
        rawText
      })
    } catch (err) {
      if (!priceOcrRequest.isLatest(requestId)) return
      setPriceOcrDraft({
        previewBlob: blob,
        rows: [],
        selectedIndex: 0,
        error: userErrorMessage(err, '이미지를 인식하지 못했습니다.')
      })
    } finally {
      if (priceOcrRequest.isLatest(requestId)) setPriceOcrBusy(false)
    }
  }

  function findMatchedDropItem(
    resolved: DropItemMatchResult,
    sourceItems: readonly DropItem[]
  ): DropItem | undefined {
    if (!resolved.allowed) return undefined
    return sourceItems.find(
      (item) =>
        (resolved.source === 'registered' && item.id === resolved.id) || item.name === resolved.name
    )
  }

  function buildDropPriceOcrFields(
    row: ParsedAuctionRow,
    resolved: DropItemMatchResult,
    existingItem?: DropItem
  ): OcrBannerField[] {
    const unitPrice = pickAuctionUnitPrice(row)
    const fields: OcrBannerField[] = [
      {
        label: '아이템',
        value: resolved.allowed
          ? resolved.name
          : row.itemName + (row.nameCorrected ? ' (사전 보정)' : '')
      }
    ]
    if (resolved.allowed && resolved.mappedFrom) {
      fields.push({ label: '인식 품목', value: row.itemName })
    }
    const enhancement = describeAuctionEnhancement(row)
    if (enhancement) {
      fields.push({ label: '주의', value: `강화됨 (${enhancement})`, tone: 'amber' })
    }
    if (!resolved.allowed) {
      fields.push({ label: '상태', value: '등록 불가', tone: 'amber' })
    } else if (existingItem) {
      fields.push({
        label: '기존 시세',
        value: existingItem.price > 0 ? formatMeso(existingItem.price) : '미설정'
      })
    } else {
      fields.push({ label: '상태', value: '신규 등록' })
    }
    if (unitPrice !== undefined) {
      fields.push({ label: '갱신 시세 (개당)', value: formatMeso(unitPrice), tone: 'amber' })
    }
    if (row.quantity > 1) {
      fields.push({ label: '수량', value: `${row.quantity}개` })
    }
    if (resolved.allowed && row.priceCrossChecked) {
      fields.push({ label: '', value: '✓ 검산 일치', tone: 'emerald' })
    }
    return fields
  }

  const priceOcrCheckedCount = priceOcrDraft?.checked?.filter(Boolean).length ?? 0

  /**
   * 체크한 줄을 한 번에 시세로 반영한다 (같은 아이템은 한 줄만 체크된다). 시세가 같은 아이템은 건너뛰고,
   * 도중에 저장이 실패하면 반영한 것까지 되돌린다. 알림의 [되돌리기]로 한 번에 되돌린다
   */
  async function applyCheckedPriceRows(): Promise<void> {
    if (!priceOcrDraft || priceOcrBulkSaving) return
    const draft = priceOcrDraft
    const initialItems = useDropStore.getState().items
    const targets = resolveCheckedPriceTargets(
      draft.rows,
      draft.checked,
      initialItems,
      draft.selectedCandidates
    )
    if (targets.length === 0) return
    setPriceOcrBulkSaving(true)
    const { captureUndoSnapshot, restoreUndoSnapshot } = useDropStore.getState()
    const before = captureUndoSnapshot()
    let changed = 0
    try {
      for (const { row, unitPrice, targetName } of targets) {
        const latestItems = useDropStore.getState().items
        const resolved = resolveAllowedDropItem(
          row.baseItemName ?? row.itemName,
          latestItems,
          targetName
        )
        if (!resolved.allowed) continue
        const existing = findMatchedDropItem(resolved, latestItems)
        if (existing) {
          if (existing.price === unitPrice) continue
          await updateItem(existing.id, {
            price: unitPrice,
            iconUrl: existing.iconUrl ?? getDropImage(existing.name)
          })
        } else {
          await addItem(resolved.name, unitPrice, undefined, getDropImage(resolved.name))
        }
        changed += 1
      }
    } catch (err) {
      await restoreUndoSnapshot(before, captureUndoSnapshot()).catch(() => false)
      reportPersistError(err)
      setPriceOcrBulkSaving(false)
      return
    }
    const after = captureUndoSnapshot()
    setPriceOcrBulkSaving(false)
    setPriceOcrOpen(false)
    setPriceOcrDraft(null)
    if (changed === 0) {
      showToast('기존 시세와 동일합니다')
      return
    }
    notifyUndoable(`시세 ${changed.toLocaleString()}건 반영`, () =>
      restoreUndoSnapshot(before, after)
    )
  }

  async function applyDropPriceOcrDraft(): Promise<void> {
    if (!priceOcrDraft || priceOcrDraft.rows.length === 0) return
    const activeIndex = priceOcrDraft.rows[priceOcrDraft.selectedIndex]
      ? priceOcrDraft.selectedIndex
      : 0
    const activeRow = priceOcrDraft.rows[activeIndex]
    if (!activeRow) return

    const latestItems = useDropStore.getState().items
    const resolved = resolveAllowedDropItem(
      activeRow.baseItemName ?? activeRow.itemName,
      latestItems,
      priceOcrDraft.selectedCandidates?.[activeIndex]
    )
    const unitPrice = pickAuctionUnitPrice(activeRow)
    if (!resolved.allowed || unitPrice === undefined) return

    const existing = findMatchedDropItem(resolved, latestItems)

    try {
      if (existing) {
        if (existing.price === unitPrice) {
          setPriceOcrOpen(false)
          setPriceOcrDraft(null)
          showToast(`${existing.name} 기존 시세와 동일합니다`)
          return
        }

        const prevPrice = existing.price
        const prevHistory = existing.priceHistory ? [...existing.priceHistory] : []
        const prevUpdatedAt = existing.updatedAt

        await updateItem(existing.id, {
          price: unitPrice,
          iconUrl: existing.iconUrl ?? getDropImage(existing.name)
        })

        const afterUpdatedAt = useDropStore
          .getState()
          .items.find((item) => item.id === existing.id)?.updatedAt

        setPriceOcrOpen(false)
        setPriceOcrDraft(null)

        useNoticeStore
          .getState()
          .pushNotice(`${existing.name} 시세 갱신 · ${formatMeso(unitPrice)}`, 'success', {
            label: '되돌리기',
            run: async () => {
              const store = useDropStore.getState()
              const cur = store.items.find((item) => item.id === existing.id)
              if (!cur || cur.price !== unitPrice || cur.updatedAt !== afterUpdatedAt) {
                useNoticeStore
                  .getState()
                  .pushNotice('이미 다른 변경이 있어 되돌릴 수 없습니다', 'error')
                return
              }
              try {
                await store.updateItem(existing.id, {
                  price: prevPrice,
                  priceHistory: prevHistory,
                  updatedAt: prevUpdatedAt
                })
              } catch (err) {
                reportPersistError(err)
              }
            }
          })
        return
      }

      const beforeIds = new Set(latestItems.map((item) => item.id))
      await addItem(resolved.name, unitPrice, undefined, getDropImage(resolved.name))
      const created = useDropStore
        .getState()
        .items.find((item) => !beforeIds.has(item.id) && item.name === resolved.name)

      setPriceOcrOpen(false)
      setPriceOcrDraft(null)

      if (!created) {
        showToast(`${resolved.name} 시세 등록 · ${formatMeso(unitPrice)}`)
        return
      }

      const createdId = created.id
      const createdUpdatedAt = created.updatedAt
      useNoticeStore
        .getState()
        .pushNotice(`${resolved.name} 시세 등록 · ${formatMeso(unitPrice)}`, 'success', {
          label: '되돌리기',
          run: async () => {
            const store = useDropStore.getState()
            const cur = store.items.find((item) => item.id === createdId)
            const hasRecordRef = store.records.some((record) => record.dropItemId === createdId)
            if (
              !cur ||
              cur.price !== unitPrice ||
              cur.updatedAt !== createdUpdatedAt ||
              hasRecordRef
            ) {
              useNoticeStore
                .getState()
                .pushNotice('이미 다른 변경이 있어 되돌릴 수 없습니다', 'error')
              return
            }
            try {
              await store.removeItem(createdId)
            } catch (err) {
              reportPersistError(err)
            }
          }
        })
    } catch (err) {
      reportPersistError(err)
    }
  }

  return (
    <>
      <div className="p-6 w-full min-w-0">
        {/* 헤더 */}
        <PageHeader
          className="mb-5"
          icon={Package}
          tone="amber"
          title="드롭 아이템"
          description="획득 아이템 정산 및 보관함 관리"
          keepActionsInline
          actions={
            <HeaderToolbar>
              <HeaderToolButton
                icon={Camera}
                iconClassName="text-indigo-500 dark:text-indigo-400"
                title="경매장 스샷으로 시세 갱신"
                onClick={openPriceOcrModal}
              >
                시세 스샷
              </HeaderToolButton>
              {onOpenBossParty && (
                <HeaderToolButton
                  icon={Users}
                  iconClassName="text-blue-500 dark:text-blue-400"
                  onClick={onOpenBossParty}
                >
                  파티 등록
                </HeaderToolButton>
              )}
              <HeaderToolButton
                icon={Calculator}
                iconClassName="text-amber-500 dark:text-amber-400"
                title="경매장 판매 대금을 파티원에게 나눌 금액을 계산합니다"
                onClick={() => setIsPartySplitOpen(true)}
              >
                분배금 계산
              </HeaderToolButton>
            </HeaderToolbar>
          }
        />
        {isPartySplitOpen && <PartySplitModal onClose={() => setIsPartySplitOpen(false)} />}

        {/* ── 드롭 수익 통합 카드 (기록 · 조회) ── */}
        <div className="mb-5">
          <DropManagementPanel
            currentWeekKey={currentWeekKey}
            selectedWeekKey={resolvedDropWeekKey}
            onSelectedWeekKeyChange={setSelectedDropWeekKey}
            selectedMonthKey={resolvedDropMonthKey}
            onSelectedMonthKeyChange={setSelectedDropMonthKey}
            weekOptions={weekOptions}
            monthOptions={allMonthKeys}
            onOpenBossParty={onOpenBossParty}
          />
        </div>

        {/* 시세 빠른 등록 카드들: 넓은 창(2xl, 1536px 이상)에서는 2단으로 나눠 이름과 시세 칸이 멀어지지 않게 */}
        <div className="gap-5 2xl:columns-2 [&>*]:break-inside-avoid">
          {/* ── 칠흑 장신구 빠른 등록 ── */}
          <AccessoryQuickPanel set="dark" showToast={showToast} onPriceOcr={openPriceOcrModal} />

          {/* ── 광휘 장신구 빠른 등록 ── */}
          <AccessoryQuickPanel set="bright" showToast={showToast} onPriceOcr={openPriceOcrModal} />

          {/* ── 연마석 빠른 등록 ── */}
          <WhetstonePricePanel showToast={showToast} onPriceOcr={openPriceOcrModal} />

          {/* ── 소울 에테르 빠른 등록 ── */}
          <SoulEtherPricePanel showToast={showToast} onPriceOcr={openPriceOcrModal} />

          {/* ── 특수 스킬 반지 빠른 등록 ── */}
          <SkillRingPanel showToast={showToast} onPriceOcr={openPriceOcrModal} />

          {/* ── 익셉셔널 해머 빠른 등록 ── */}
          <ExceptionalHammerPanel showToast={showToast} onPriceOcr={openPriceOcrModal} />

          {/* ── 에테르넬 방어구 빠른 등록 ── */}
          <EternelArmorPanel showToast={showToast} onPriceOcr={openPriceOcrModal} />
        </div>

        {/* ── 보스별 아이템 불러오기 ── */}
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm mb-5 dark:bg-gray-800 dark:border-gray-700">
          <button
            onClick={() => setBossImportOpen((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 rounded-2xl transition dark:text-gray-300 dark:hover:bg-gray-700/50"
          >
            <span className="flex items-center gap-1.5">
              <Download size={15} className="text-green-600" />
              보스별 드롭 아이템 불러오기
            </span>
            {bossImportOpen ? (
              <ChevronUp size={16} className="text-gray-400" />
            ) : (
              <ChevronDown size={16} className="text-gray-400" />
            )}
          </button>

          <Collapsible open={bossImportOpen}>
            <div className="px-4 pb-4 border-t border-gray-100 dark:border-gray-700">
              {/* 보스 목록 */}
              <div className="flex flex-wrap gap-2 mt-3 mb-3">
                {bossNames.map((boss) => {
                  const drops = getDropItemsForBoss(boss)
                  const newCount = drops.filter((n) => !registeredNames.has(n)).length
                  const imgUrl = getBossImageUrl(boss)
                  return (
                    <button
                      key={boss}
                      onClick={() => {
                        setSelectedBoss(selectedBoss === boss ? null : boss)
                        setSelectedDifficulty('all')
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border-2 transition ${
                        selectedBoss === boss
                          ? 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-blue-300 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300'
                      }`}
                    >
                      {imgUrl && (
                        <img
                          src={imgUrl}
                          alt={boss}
                          className="w-5 h-5 object-contain flex-shrink-0"
                          onError={(e) => (e.currentTarget.style.display = 'none')}
                        />
                      )}
                      {boss}
                      {newCount > 0 && (
                        <span className="bg-green-100 text-green-700 px-1 rounded-full text-[10px]">
                          +{newCount}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              {/* 선택한 보스의 드롭 아이템 */}
              {selectedBoss && (
                <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 dark:bg-gray-700/50 dark:border-gray-600">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                      {selectedBoss} 드롭 아이템
                    </span>
                    {selectedBossDifficulties.length > 1 && (
                      <FilterTabs
                        size="sm"
                        options={[
                          { value: 'all', label: '전체' },
                          ...selectedBossDifficulties.map(({ difficulty }) => ({
                            value: difficulty,
                            label: difficulty
                          }))
                        ]}
                        value={selectedDifficulty}
                        onChange={setSelectedDifficulty}
                        aria-label={`${selectedBoss} 난이도`}
                      />
                    )}
                    <Button
                      tone="green"
                      size="xs"
                      weight="normal"
                      icon={Plus}
                      iconSize={11}
                      className="ml-auto"
                      onClick={() => importAllDrops(selectedBossDrops)}
                    >
                      미등록 전체 추가
                    </Button>
                  </div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-1.5">
                    {selectedBossDrops.map((itemName) => {
                      const registered = registeredByName.get(itemName)
                      const alreadyIn = registered !== undefined
                      return (
                        <div
                          key={itemName}
                          className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-xs ${
                            alreadyIn
                              ? 'border-gray-200 bg-white text-gray-400 dark:border-gray-600 dark:bg-gray-700/50 dark:text-gray-500'
                              : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-700/50 dark:bg-blue-900/30 dark:text-blue-400'
                          }`}
                        >
                          <DropItemListIcon name={itemName} iconUrl={registered?.iconUrl} />
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate" title={itemName}>
                              {itemName}
                            </span>
                            {registered && registered.price > 0 && (
                              <span className="text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                                {formatMeso(registered.price)}
                              </span>
                            )}
                          </span>
                          {alreadyIn ? (
                            <Check size={13} className="shrink-0 text-gray-400" />
                          ) : (
                            <button
                              onClick={() => importItem(itemName)}
                              className="shrink-0 text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                              title="추가"
                              aria-label={`${itemName} 추가`}
                            >
                              <Plus size={13} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </Collapsible>
        </div>

        {/* ── 직접 등록 ── */}
        <div className="mb-5 rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-700">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Plus size={14} className="text-blue-500" />
              아이템 직접 등록
            </h3>
            <div className="flex items-center gap-3">
              <p className="text-xs text-gray-400 dark:text-gray-500">
                위 빠른 등록 목록에 없는 아이템을 이름과 시세로 직접 추가합니다
              </p>
              <ResetInputsButton
                onClick={() => {
                  setNewName('')
                  setNewPrice('')
                }}
              />
              <OcrOpenButton
                title="경매장 스샷으로 이름·시세 채우기"
                onClick={() => setCustomOcrOpen(true)}
              />
            </div>
          </div>
          <CustomItemOcrModal
            open={customOcrOpen}
            registeredNames={items.map((item) => item.name)}
            onFill={(name, unitPrice) => {
              setNewName(name)
              setNewPrice(formatMesoInput(String(unitPrice)))
            }}
            onClose={() => setCustomOcrOpen(false)}
          />

          <div className="p-4">
            <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_220px_96px]">
              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-gray-500 dark:text-gray-400">
                  아이템 이름
                </span>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="예: 에테르넬 나이트글러브"
                  className={`h-[38px] w-full rounded-lg border px-3 text-sm focus:outline-none focus:ring-2 dark:bg-gray-700 dark:text-gray-100 ${
                    isDuplicateNewName
                      ? 'border-red-300 focus:ring-red-300 dark:border-red-700'
                      : 'border-gray-300 focus:ring-blue-400 dark:border-gray-600'
                  }`}
                  onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block font-semibold text-gray-500 dark:text-gray-400">
                  시세 <span className="font-normal opacity-70">(1개 기준)</span>
                </span>
                <div className="relative">
                  <input
                    value={newPrice}
                    onChange={(e) => setNewPrice(formatMesoInput(e.target.value))}
                    placeholder="0"
                    type="text"
                    inputMode="numeric"
                    className="h-[38px] w-full rounded-lg border border-gray-300 pl-3 pr-9 text-right text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-400 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                    onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                    메소
                  </span>
                  <KoreanAmountHint value={newPrice} />
                </div>
              </label>

              <div className="text-xs">
                <span className="mb-1 block font-semibold text-transparent select-none">등록</span>
                <Button
                  size="lg"
                  fullWidth
                  icon={Plus}
                  iconSize={14}
                  onClick={handleAdd}
                  disabled={!canAddNewItem}
                  className="h-[38px]"
                >
                  등록
                </Button>
              </div>
            </div>

            <p
              className={`mt-2 min-h-[16px] text-[11px] ${
                isDuplicateNewName
                  ? 'font-semibold text-red-500 dark:text-red-400'
                  : quickRegisterBosses.length > 0
                    ? 'font-medium text-amber-600 dark:text-amber-400'
                    : 'text-gray-400 dark:text-gray-500'
              }`}
            >
              {newItemHint}
            </p>
          </div>
        </div>

        {/* ── 아이템 목록 ── */}
        {items.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <Package size={32} className="mx-auto mb-2 opacity-40" />
            <p>등록된 드롭 아이템이 없습니다.</p>
            <p className="text-xs mt-1">위에서 보스를 선택하거나 직접 추가하세요.</p>
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm dark:bg-gray-800 dark:border-gray-700">
            <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-700">
              <FilterTabs
                size="sm"
                options={[
                  { value: 'catalog', label: `등록된 아이템 ${catalogItems.length}` },
                  { value: 'custom', label: `직접 등록한 아이템 ${customItems.length}` }
                ]}
                value={itemListTab}
                onChange={(next) => {
                  setItemListTab(next)
                  setHistoryItemId(null)
                }}
                aria-label="등록된 아이템 종류"
              />
              <span className="text-xs font-semibold text-gray-500 tabular-nums dark:text-gray-400">
                {items.length.toLocaleString()}개
              </span>
            </div>
            {listedItems.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-gray-400 dark:text-gray-500">
                {itemListTab === 'custom'
                  ? '직접 등록한 아이템이 없습니다.'
                  : '빠른 등록·보스별 불러오기로 등록한 아이템이 없습니다.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[580px] text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 bg-gray-50 text-xs text-gray-500 dark:border-gray-700 dark:bg-gray-700/50 dark:text-gray-400">
                      <th className="px-3 py-2.5 text-left font-medium w-[220px]">아이템 이름</th>
                      <th className="px-3 py-2.5 text-left font-medium">드롭 보스</th>
                      <th className="px-3 py-2.5 text-left font-medium w-[180px]">시세</th>
                      <th className="px-3 py-2.5 text-left font-medium">수정일</th>
                      <th className="px-3 py-2.5 text-left font-medium w-[120px]">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {listedItems.map((item) =>
                      editingId === item.id ? (
                        <EditRow key={item.id} {...item} onCancel={() => setEditingId(null)} />
                      ) : (
                        <React.Fragment key={item.id}>
                          <tr className="hover:bg-gray-50 dark:hover:bg-gray-700/30 transition">
                            <td className="px-3 py-2 font-medium whitespace-nowrap">
                              {/* 이름을 누르면 시세 기록 (빠른 등록 패널과 같은 그래프·기록) */}
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryItemId((prev) => (prev === item.id ? null : item.id))
                                }
                                title={`${item.name} 시세 기록`}
                                aria-expanded={historyItemId === item.id}
                                data-drop-item-history={item.id}
                                className="flex cursor-pointer items-center gap-2 text-left hover:text-blue-600 dark:hover:text-blue-400"
                              >
                                <DropItemListIcon name={item.name} iconUrl={item.iconUrl} />
                                {item.name}
                                <TrendingUp
                                  size={12}
                                  className={
                                    historyItemId === item.id
                                      ? 'text-emerald-500'
                                      : 'text-gray-300 dark:text-gray-600'
                                  }
                                />
                              </button>
                            </td>
                            <td className="px-3 py-2 max-w-[180px]">
                              <div className="flex flex-wrap gap-1">
                                {getBossesForDropItem(item.name)
                                  .slice(0, 3)
                                  .map((boss) => (
                                    <span
                                      key={boss}
                                      className="text-[10px] bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 px-1.5 py-0.5 rounded"
                                    >
                                      {boss}
                                    </span>
                                  ))}
                                {getBossesForDropItem(item.name).length > 3 && (
                                  <span className="text-[10px] text-gray-400">
                                    +{getBossesForDropItem(item.name).length - 3}
                                  </span>
                                )}
                                {getBossesForDropItem(item.name).length === 0 && (
                                  <span className="text-[10px] text-gray-300">—</span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              {item.price === 0 ? (
                                <span className="text-gray-400 text-xs">미설정</span>
                              ) : (
                                <span className="text-blue-600 dark:text-blue-400 font-medium">
                                  <span className="font-bold">{formatMeso(item.price)} </span>
                                  <span className="text-xs text-gray-400 dark:text-gray-500">
                                    ({item.price.toLocaleString()})
                                  </span>
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-gray-400 text-xs whitespace-nowrap">
                              {item.updatedAt
                                ? new Date(item.updatedAt).toLocaleDateString('ko-KR', {
                                    month: 'numeric',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })
                                : '—'}
                            </td>
                            <td className="px-3 py-2.5 w-[120px]">
                              <div className="flex items-center flex-nowrap w-[104px]">
                                <RowActions
                                  editLabel={`${item.name} 수정`}
                                  onEdit={() => setEditingId(item.id)}
                                  deleteLabel="아이템 삭제"
                                  confirmingDelete={deleteConfirmId === item.id}
                                  onRequestDelete={() => setDeleteConfirmId(item.id)}
                                  onCancelDelete={() => setDeleteConfirmId(null)}
                                  onConfirmDelete={() => {
                                    setDeleteConfirmId(null)
                                    // 아이템과 그 아이템의 기록·결산·보관함을 통째로 되돌릴 수 있게 지우기 전 상태를 잡아 둔다
                                    const { captureUndoSnapshot, restoreUndoSnapshot } =
                                      useDropStore.getState()
                                    const before = captureUndoSnapshot()
                                    void removeItem(item.id).then(() => {
                                      const after = captureUndoSnapshot()
                                      notifyUndoable(`${item.name} 삭제 완료`, () =>
                                        restoreUndoSnapshot(before, after)
                                      )
                                    })
                                  }}
                                />
                              </div>
                            </td>
                          </tr>
                          {historyItemId === item.id && (
                            <tr>
                              <td colSpan={5} className="px-2 pb-2">
                                <PriceHistoryPanel
                                  item={item}
                                  onClose={() => setHistoryItemId(null)}
                                />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {(() => {
        const activeIndex =
          priceOcrDraft && priceOcrDraft.rows.length > 0
            ? priceOcrDraft.rows[priceOcrDraft.selectedIndex]
              ? priceOcrDraft.selectedIndex
              : 0
            : 0
        const activeRow =
          priceOcrDraft && priceOcrDraft.rows.length > 0 ? priceOcrDraft.rows[activeIndex] : null
        const activeResolved: DropItemMatchResult = activeRow
          ? resolveAllowedDropItem(
              activeRow.baseItemName ?? activeRow.itemName,
              items,
              priceOcrDraft?.selectedCandidates?.[activeIndex]
            )
          : { allowed: false }
        const activeUnitPrice = activeRow ? pickAuctionUnitPrice(activeRow) : undefined
        const existingItem = findMatchedDropItem(activeResolved, items)
        const canApply = activeResolved.allowed && activeUnitPrice !== undefined
        // 강화한 장비 가격은 노작 시세보다 비싸므로 적용은 막지 않되 주의를 띄운다
        const activeEnhancement = activeRow ? describeAuctionEnhancement(activeRow) : null

        return (
          <OcrCaptureModal
            open={priceOcrOpen}
            title="드롭 아이템 시세 스샷 갱신"
            examplePreset="dropPrice"
            busy={priceOcrBusy}
            previewBlob={priceOcrDraft?.previewBlob ?? null}
            statusTone={
              priceOcrDraft?.error
                ? 'error'
                : priceOcrDraft &&
                    (priceOcrDraft.rows.length === 0 || !canApply || activeEnhancement)
                  ? 'warning'
                  : 'info'
            }
            statusMessage={
              priceOcrDraft?.error
                ? priceOcrDraft.error
                : priceOcrDraft && priceOcrDraft.rows.length === 0
                  ? '경매장 거래 내역을 찾지 못했습니다.'
                  : activeRow && !activeResolved.allowed
                    ? '빠른 등록·직접 등록 목록에 없는 아이템입니다.'
                    : activeRow && activeUnitPrice === undefined
                      ? '개당 시세를 찾지 못했습니다.'
                      : activeEnhancement
                        ? '강화된 아이템입니다.'
                        : priceOcrDraft
                          ? '경매장 시세 인식'
                          : undefined
            }
            fields={
              activeRow
                ? buildDropPriceOcrFields(activeRow, activeResolved, existingItem)
                : undefined
            }
            itemChoices={
              activeRow &&
              activeResolved.allowed &&
              activeResolved.candidates &&
              activeResolved.candidates.length > 1
                ? {
                    label: '레벨',
                    options: activeResolved.candidates.map((candidate) => ({
                      id: candidate.id,
                      label: candidate.levelLabel,
                      active: candidate.id === activeResolved.id,
                      onSelect: () =>
                        setPriceOcrDraft((prev) => {
                          if (!prev) return null
                          const nextSelectedCandidates = {
                            ...prev.selectedCandidates,
                            [activeIndex]: candidate.name
                          }
                          return {
                            ...prev,
                            selectedCandidates: nextSelectedCandidates,
                            checked: reconcilePriceChecksOnCandidateChange(
                              prev.rows,
                              prev.checked ?? [],
                              activeIndex,
                              items,
                              nextSelectedCandidates
                            )
                          }
                        })
                    }))
                  }
                : undefined
            }
            choices={
              priceOcrDraft && priceOcrDraft.rows.length > 1
                ? priceOcrDraft.rows.map((row, index) => {
                    const rowResolved = resolveAllowedDropItem(
                      row.baseItemName ?? row.itemName,
                      items,
                      priceOcrDraft.selectedCandidates?.[index]
                    )
                    const rowUnitPrice = pickAuctionUnitPrice(row)
                    const rowEnhancement = describeAuctionEnhancement(row)
                    const displayName =
                      rowResolved.allowed && !rowResolved.mappedFrom && !rowEnhancement
                        ? rowResolved.name
                        : row.itemName
                    return {
                      id: `${row.itemName}-${index}`,
                      label: `${displayName}${rowUnitPrice !== undefined ? ` (개당 ${formatMeso(rowUnitPrice)})` : ''}${rowResolved.allowed ? '' : ' · 미등록'}${rowEnhancement ? ' · 강화됨' : ''}`,
                      active: index === activeIndex,
                      onSelect: () =>
                        setPriceOcrDraft((prev) =>
                          prev ? { ...prev, selectedIndex: index } : null
                        ),
                      checked: Boolean(priceOcrDraft.checked?.[index]),
                      checkDisabled: !rowResolved.allowed || rowUnitPrice === undefined,
                      onToggleCheck: () =>
                        setPriceOcrDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                checked: togglePriceCheck(
                                  prev.rows,
                                  prev.checked ?? [],
                                  index,
                                  items,
                                  prev.selectedCandidates
                                )
                              }
                            : null
                        )
                    }
                  })
                : undefined
            }
            bulkAction={{
              label: `선택한 ${priceOcrCheckedCount}건 시세 반영`,
              disabled: priceOcrCheckedCount === 0 || priceOcrBulkSaving,
              onRun: () => void applyCheckedPriceRows(),
              replacesApply: true
            }}
            rawText={priceOcrDraft?.rawText}
            canApply={canApply}
            applyLabel="시세 반영"
            onImageBlob={handlePriceOcrBlob}
            onReset={resetPriceOcr}
            onApply={() => void applyDropPriceOcrDraft()}
            onClose={() => {
              resetPriceOcr()
              setPriceOcrOpen(false)
            }}
          />
        )
      })()}
    </>
  )
}
