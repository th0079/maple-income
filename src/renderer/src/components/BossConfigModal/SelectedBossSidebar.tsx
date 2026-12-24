import React from 'react'
import { CheckCircle2, RotateCcw, X } from 'lucide-react'
import type { ResetType } from '@shared/types'
import { isSeasonBossOver } from '@shared/bossRegistry'
import { toKstDateStr } from '@shared/kstTime'
import { getBossImageUrl } from '../../registries/boss'
import { formatMeso } from '../../utils/incomeCalculator'
import { getNow } from '../../utils/resetTracker'
import { DifficultyBadge, cx } from '../../design-system'
import { DIFFICULTY_ACCENT_BAR, type SelectedBossSummary } from './bossConfigHelpers'

/**
 * 보스 설정 오른쪽 패널 — 선택한 보스 목록(원클릭 해제·주기 바로가기·전체 해제).
 * 선택 수·예상 수익은 팝업 툴바 오른쪽 요약이 보여 준다.
 * E2E 시나리오(bossConfig.cjs)가 보스 목록만 `ul > li`로 읽으므로 div 구조를 유지한다.
 */
export default function SelectedBossSidebar({
  summary,
  activeTab,
  isAutoMode,
  onSelectCycle,
  onRemove,
  onClearAll
}: {
  summary: SelectedBossSummary
  activeTab: ResetType
  isAutoMode: boolean
  onSelectCycle: (cycle: ResetType) => void
  onRemove: (bossKey: string, bossName: string) => void
  onClearAll: () => void
}): React.JSX.Element {
  const today = toKstDateStr(getNow())
  return (
    <aside
      aria-label="선택한 보스 요약"
      data-selected-boss-sidebar
      className="hidden w-[280px] shrink-0 flex-col border-l border-gray-200 bg-gray-50/70 lg:flex dark:border-gray-800 dark:bg-gray-900/60"
    >
      {/* 본문: 선택한 보스 목록 */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between px-4 py-2.5">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
            <span>선택한 보스</span>
            <span className="rounded-full bg-gray-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 tabular-nums dark:bg-gray-800 dark:text-slate-300">
              {summary.totalCount}
            </span>
          </p>
          {!isAutoMode && summary.totalCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition hover:bg-gray-200/70 hover:text-slate-800 cursor-pointer dark:text-slate-400 dark:hover:bg-gray-800 dark:hover:text-slate-200"
            >
              <RotateCcw size={11} />
              전체 해제
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {summary.groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CheckCircle2 size={22} className="mb-2 text-gray-300 dark:text-gray-700" />
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                선택한 보스가 없습니다
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {summary.groups.map((group) => (
                <div key={group.cycle} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onSelectCycle(group.cycle)}
                    className={cx(
                      'flex w-full items-center justify-between rounded-lg px-1.5 py-1 text-[11px] font-semibold transition cursor-pointer',
                      activeTab === group.cycle
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    )}
                  >
                    <span>
                      {group.label} {group.items.length}
                    </span>
                    <span className="tabular-nums text-slate-600 dark:text-slate-300">
                      {formatMeso(group.income)}
                    </span>
                  </button>
                  <div className="space-y-1">
                    {group.items.map(({ entry, boss, income }) => {
                      const imageUrl = getBossImageUrl(boss.name)
                      const partySize = entry.partySize ?? 1
                      return (
                        <div
                          key={entry.bossKey}
                          data-selected-boss-item={entry.bossKey}
                          className="group relative flex items-center gap-2 overflow-hidden rounded-lg border border-gray-200/90 bg-white py-1.5 pr-2 pl-2.5 dark:border-gray-700/80 dark:bg-gray-800/70"
                        >
                          <span
                            aria-hidden="true"
                            className={cx(
                              'absolute inset-y-0 left-0 w-[3px]',
                              DIFFICULTY_ACCENT_BAR[boss.difficulty]
                            )}
                          />
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-gray-900">
                            {imageUrl ? (
                              <img
                                src={imageUrl}
                                alt={boss.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-[9px] font-bold text-gray-400">?</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <span
                                className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100"
                                title={boss.name}
                              >
                                {boss.name}
                              </span>
                              <DifficultyBadge difficulty={boss.difficulty} size="sm" />
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums">
                              {isSeasonBossOver(boss.name, today) ? (
                                <span className="text-slate-500 dark:text-slate-400">
                                  지난 시즌
                                </span>
                              ) : (
                                <span className="font-semibold text-emerald-600 dark:text-emerald-300">
                                  {formatMeso(income)}
                                </span>
                              )}
                              {partySize > 1 && (
                                <span className="text-slate-500 dark:text-slate-400">
                                  · {partySize}인
                                </span>
                              )}
                            </div>
                          </div>
                          {!isAutoMode && (
                            <button
                              type="button"
                              aria-label={`${boss.name} ${boss.difficulty} 선택 해제`}
                              onClick={() => onRemove(entry.bossKey, boss.name)}
                              className="rounded-md p-1 text-slate-400 transition hover:bg-gray-100 hover:text-slate-700 cursor-pointer dark:text-slate-500 dark:hover:bg-gray-700 dark:hover:text-slate-200"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
