import { Star } from 'lucide-react'
import type { StarforceSummaryItem } from '../types'
import { formatMeso as formatKoreanMeso, formatMesoFull } from '../../../utils/incomeCalculator'
import { formatCharacterLabel } from '../../../utils/characterMeta'
import CharacterWorldTag from '../../Common/CharacterWorldTag'
import { ItemIconImage, SummaryStarIcon } from './common'

export default function StarforceSummaryCard({
  item,
  onSelect
}: {
  item: StarforceSummaryItem
  /** 누르면 이 캐릭터·아이템의 목록으로 */
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onSelect}
      title={`${item.itemName}\n${formatCharacterLabel(item.characterName, item.worldName)}`}
      className="flex h-full w-full cursor-pointer flex-col rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-slate-700 dark:bg-[#2a2d35] dark:hover:border-blue-500/60"
      data-starforce-summary-card
    >
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-2xl font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-700 dark:text-white">
        <ItemIconImage
          src={item.itemIcon}
          alt={item.itemName}
          className="h-12 w-12 object-contain"
          fallback={<Star size={22} className="text-gray-400 dark:text-gray-500" />}
        />
      </div>

      <p className="mt-3 truncate px-1 text-base font-bold text-slate-900 dark:text-white">
        {item.itemName}
      </p>
      <p className="mt-0.5 flex min-w-0 justify-center px-1">
        <CharacterWorldTag name={item.characterName} worldName={item.worldName} />
      </p>

      <p className="mt-1 flex items-center justify-center gap-1 text-base font-semibold text-slate-900 dark:text-white">
        <SummaryStarIcon className="h-4 w-4" />
        <span>{item.startStar}</span>
        <span className="text-slate-400">→</span>
        {item.finalDestroyed ? (
          <>
            <Star
              size={16}
              className="fill-slate-400 text-slate-400 dark:fill-slate-500 dark:text-slate-500"
            />
            <span>파괴</span>
          </>
        ) : (
          <>
            <SummaryStarIcon className="h-4 w-4" />
            <span>{item.finalStar}</span>
          </>
        )}
      </p>

      <div className="mt-1">
        <p className="text-lg font-bold text-slate-900 dark:text-white">
          {formatKoreanMeso(item.totalCost)}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {formatMesoFull(item.totalCost)}
        </p>
      </div>

      <div className="mt-auto pt-3 text-sm text-slate-500 dark:text-slate-400">
        <div className="space-y-1">
          <p>
            강화 <strong className="text-slate-900 dark:text-white">{item.attemptCount}</strong>번
            파괴 <strong className="text-slate-900 dark:text-white">{item.destroyCount}</strong>번
            {item.scrollUseCount > 0 && (
              <span className="text-violet-500 dark:text-violet-300">
                {' '}
                · 강화권 {item.scrollUseCount}번
              </span>
            )}
            {item.pulseEnhancerUseCount > 0 && (
              <span className="text-cyan-600 dark:text-cyan-300">
                {' '}
                · 펄스 인핸서 {item.pulseEnhancerUseCount}번
              </span>
            )}
          </p>
          <p className="flex flex-wrap items-center justify-center gap-x-1">
            <SummaryStarIcon className="h-3.5 w-3.5" />
            <strong className="text-slate-900 dark:text-white">{item.focusedStar}도전</strong>
            {item.focusedSuccessCount > 0 && (
              <span className="text-success-500 dark:text-success-400">
                {' '}
                {item.focusedSuccessCount}성공
              </span>
            )}
            {item.focusedFailCount > 0 && (
              <span className="text-rose-500 dark:text-rose-400"> {item.focusedFailCount}실패</span>
            )}
            {item.focusedDestroyCount > 0 && (
              <span className="text-slate-900 dark:text-white">
                {' '}
                {item.focusedDestroyCount}파괴
              </span>
            )}
          </p>
          {item.longestFailStreak > 0 && item.longestFailStar != null && (
            <p className="text-amber-500 dark:text-amber-400">
              {item.longestFailStar - 1}성에서 {item.longestFailStreak}번 연속 실패
            </p>
          )}
          <p className="text-xs">
            {item.startDate.slice(0, 10)} ~ {item.endDate.slice(0, 10)}
          </p>
        </div>
      </div>
    </button>
  )
}
