import React, { useLayoutEffect, useRef, useState } from 'react'
import type { DayActivitySummary } from '../../utils/calendarData'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from '../Common/CharacterImage'
import { formatMeso } from '../../utils/incomeCalculator'
import { User } from 'lucide-react'
import {
  DEFAULT_CHARACTER_COLUMNS,
  DEFAULT_CHARACTER_ROWS,
  characterColumnsThatFit,
  characterRowsThatFit,
  visibleCharacterCount
} from './dayCellLayout'

interface DayCellProps {
  day: DayActivitySummary
  isSelected: boolean
  onClick: () => void
}

export const DayCell: React.FC<DayCellProps> = ({ day, isSelected, onClick }) => {
  const isWeekend = day.dayOfWeek === 0 || day.dayOfWeek === 6
  // 캐릭터 영역에 들어가는 줄 수·한 줄의 캐릭터 수 — 창을 세로·가로로 늘려 칸이 커지면 더 많이 그린다
  const areaRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState({
    rows: DEFAULT_CHARACTER_ROWS,
    columns: DEFAULT_CHARACTER_COLUMNS
  })
  const characterCount = day.activeCharacters.length
  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area || characterCount === 0) return
    const measure = (): void => {
      const item = area.querySelector<HTMLElement>('[data-day-character-slot]')
      const grid = item?.parentElement
      if (!item || !grid) return
      const areaStyle = getComputedStyle(area)
      const gridStyle = getComputedStyle(grid)
      const height =
        area.clientHeight - parseFloat(areaStyle.paddingTop) - parseFloat(areaStyle.paddingBottom)
      const width =
        area.clientWidth - parseFloat(areaStyle.paddingLeft) - parseFloat(areaStyle.paddingRight)
      const rows = characterRowsThatFit(
        height,
        item.offsetHeight,
        parseFloat(gridStyle.rowGap) || 0
      )
      const columns = characterColumnsThatFit(
        width,
        item.offsetWidth,
        parseFloat(gridStyle.columnGap) || 0
      )
      setLayout((prev) =>
        prev.rows === rows && prev.columns === columns ? prev : { rows, columns }
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(area)
    return () => observer.disconnect()
  }, [characterCount])
  // 칸보다 많으면 마지막 칸을 `+N`으로 써서 들어가는 칸 안에 맞춘다 (넘치면 칸 밖으로 튀어나온다)
  const visibleCharacters = day.activeCharacters.slice(
    0,
    visibleCharacterCount(characterCount, layout.rows, layout.columns)
  )
  const hiddenCharacters = day.activeCharacters.slice(visibleCharacters.length)

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative h-full w-full min-h-[126px] min-w-[96px] p-2 flex flex-col justify-between text-left transition-all border rounded-2xl group select-none ${
        !day.isCurrentMonth
          ? 'bg-gray-50/25 dark:bg-gray-900/15 text-gray-400 dark:text-gray-600 border-gray-100 dark:border-gray-800/40 opacity-35'
          : 'bg-white dark:bg-gray-800/95 text-gray-800 dark:text-gray-100 border-gray-200/80 dark:border-gray-700/80 hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-md hover:z-10'
      } ${
        isSelected
          ? 'ring-2 ring-blue-500 dark:ring-blue-400 bg-blue-50/30 dark:bg-blue-950/20 border-blue-400 dark:border-blue-500 shadow-sm z-10'
          : ''
      }`}
    >
      {/* ── Top: 날짜 숫자 & 해당 일자(요일) 총 수익 기재 ── */}
      <div className="flex items-center justify-between w-full shrink-0 mb-1 gap-0.5">
        <span
          className={`text-xs font-bold px-1.5 py-0.5 rounded-lg flex items-center justify-center min-w-[20px] leading-tight shrink-0 ${
            day.isToday
              ? 'bg-blue-600 text-white font-black shadow-xs'
              : isWeekend && day.isCurrentMonth
                ? day.dayOfWeek === 0
                  ? 'text-red-500 dark:text-red-400'
                  : 'text-blue-500 dark:text-blue-400'
                : 'text-gray-700 dark:text-gray-200'
          }`}
        >
          {day.day}
        </span>

        {/* 해당 일자의 총 수익 기재 — 말줄임 없이 다 보여 준다 (칸보다 길면 조·억 사이에서 줄바꿈) */}
        {day.totalIncome !== 0 ? (
          <span
            className={`-mr-1 min-w-0 text-right break-keep text-[10px] font-extrabold px-1 py-0.2 rounded-md leading-tight ${
              day.totalIncome > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/60'
            }`}
            title={`일간 총 수익: ${day.totalIncome.toLocaleString()} 메소`}
          >
            {day.totalIncome > 0 ? `+${formatMeso(day.totalIncome)}` : formatMeso(day.totalIncome)}
          </span>
        ) : null}
      </div>

      {/* ── Center: 캐릭터 그리드, 칸 크기에 들어가는 줄·칸만큼 (최소 3칸 × 2줄, 넘치면 마지막 칸 `+N`) ── */}
      <div ref={areaRef} className="flex-1 min-h-0 w-full flex items-center justify-center py-0.5">
        {day.activeCharacters.length > 0 ? (
          <div
            className="grid gap-x-2 gap-y-1.5 justify-items-center items-center w-full"
            style={{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))` }}
          >
            {visibleCharacters.map((c) => (
              <div
                key={c.id}
                data-day-character-slot
                className="flex flex-col items-center group/char shrink-0"
                title={`${c.name} (보스 ${c.bossCount} / 드롭 ${c.dropCount} / 가계부 ${c.ledgerCount})`}
              >
                {/* 캐릭터 얼굴 확대 아바타 */}
                <div className="relative w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-full overflow-hidden bg-gray-100 dark:bg-gray-700 border border-gray-200/90 dark:border-gray-600 shadow-2xs flex items-center justify-center shrink-0">
                  {c.avatarUrl ? (
                    <CharacterImage
                      face
                      src={c.avatarUrl}
                      alt={c.name}
                      className={`${CHARACTER_FACE_CLASS} pointer-events-none`}
                    />
                  ) : (
                    <User size={13} className="text-gray-400" />
                  )}
                </div>

                {/* 활동 인디케이터 도트 (보스: 파랑, 드롭: 초록, 가계부: 주황) */}
                <div className="flex items-center justify-center gap-0.5 mt-1 h-2 shrink-0">
                  {c.bossCount > 0 && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-income-500 shadow-xs"
                      title={`보스 처치 ${c.bossCount}회`}
                    />
                  )}
                  {c.dropCount > 0 && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-xs"
                      title={`드롭 획득 ${c.dropCount}건`}
                    />
                  )}
                  {c.ledgerCount > 0 && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-xs"
                      title={`가계부 ${c.ledgerCount}건`}
                    />
                  )}
                </div>
              </div>
            ))}
            {hiddenCharacters.length > 0 && (
              // 아바타 칸과 같은 크기 + 점 줄 높이만큼 비워 두어 줄이 맞는다
              <div
                data-day-more-characters
                data-day-character-slot
                className="flex flex-col items-center shrink-0"
                title={hiddenCharacters.map((c) => c.name).join(', ')}
              >
                <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 rounded-full bg-gray-200 dark:bg-gray-700 border border-gray-200/90 dark:border-gray-600 text-[10px] font-bold flex items-center justify-center text-gray-600 dark:text-gray-300 shrink-0">
                  +{hiddenCharacters.length}
                </div>
                <div className="mt-1 h-2 shrink-0" />
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* ── Bottom Accent Spacer ── */}
      <div className="h-0.5 shrink-0" />
    </button>
  )
}
