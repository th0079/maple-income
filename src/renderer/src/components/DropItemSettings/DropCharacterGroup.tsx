import React from 'react'
import { ChevronRight } from 'lucide-react'
import CharacterFace from '../Common/CharacterFace'
import { cx } from '../../design-system'
import Collapsible from '../Common/Collapsible'
import WorldIcon from '../Common/WorldIcon'

/** 캐릭터 그룹을 펼쳤을 때 먼저 보여 줄 행 수 (나머지는 [더 보기]로 연다) */
export const GROUP_PREVIEW_COUNT = 5

interface DropCharacterGroupProps {
  characterName: string
  avatarUrl?: string | null
  worldName?: React.ComponentProps<typeof WorldIcon>['worldName']
  /** 머리 오른쪽에 보여 줄 금액·상태 */
  summary: React.ReactNode
  rowCount: number
  /** 앞에서부터 limit개의 목록 줄(`li`). 펼쳐져 있을 때만 부른다 */
  renderRows: (limit: number) => React.ReactNode
  open: boolean
  onToggle: () => void
  showAll: boolean
  onToggleShowAll: () => void
  /** 바탕색: sunken은 카드보다 어둡게(드롭 목록), card는 카드 바탕 그대로(가계부 날짜별 묶음과 같은 색) */
  surface?: 'sunken' | 'card'
}

/** 드롭 목록의 캐릭터 묶음 한 칸 (수익 내역·획득 내역·정산 내역·가계부 공용) */
export default function DropCharacterGroup({
  characterName,
  avatarUrl,
  worldName,
  summary,
  rowCount,
  renderRows,
  open,
  onToggle,
  showAll,
  onToggleShowAll,
  surface = 'sunken'
}: DropCharacterGroupProps): React.JSX.Element {
  return (
    <section
      className={cx(
        'overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-700',
        surface === 'sunken' && 'bg-white/70 dark:bg-gray-900/30'
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cx(
          'flex w-full items-center justify-between gap-3 bg-gray-50/80 px-3 py-2 text-left transition hover:bg-gray-100/80',
          surface === 'sunken'
            ? 'dark:bg-gray-900/40 dark:hover:bg-gray-900/60'
            : 'dark:bg-gray-700/50 dark:hover:bg-gray-700/70'
        )}
      >
        {/* 얼굴·이름을 아래 아이템 줄의 이미지·이름과 같은 크기와 자리에 맞춘다 */}
        <span className="flex min-w-0 items-center gap-3">
          <CharacterFace avatarUrl={avatarUrl} iconSize={16} className="h-10 w-10 rounded-xl" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-gray-900 dark:text-white">
              {characterName}
            </span>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
              {worldName && (
                <>
                  <WorldIcon worldName={worldName} size={12} />
                  <span>{worldName} ·</span>
                </>
              )}
              <span className="tabular-nums">{rowCount}건</span>
            </span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {summary}
          <ChevronRight
            size={14}
            className={`shrink-0 text-gray-400 transition-transform ${open ? 'rotate-90' : ''}`}
          />
        </span>
      </button>

      <Collapsible open={open}>
        {() => (
          <div>
            <ul className="divide-y divide-gray-100 border-t border-gray-200 dark:divide-gray-700/70 dark:border-gray-700">
              {renderRows(showAll ? rowCount : GROUP_PREVIEW_COUNT)}
            </ul>
            {rowCount > GROUP_PREVIEW_COUNT && (
              <button
                type="button"
                onClick={onToggleShowAll}
                className="w-full border-t border-gray-100 px-3 py-2 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-50/60 dark:border-gray-700/70 dark:text-blue-300 dark:hover:bg-blue-950/20"
              >
                {showAll ? '접기' : `더 보기 (+${rowCount - GROUP_PREVIEW_COUNT})`}
              </button>
            )}
          </div>
        )}
      </Collapsible>
    </section>
  )
}
