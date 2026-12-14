import { Star } from 'lucide-react'
import type { StarforceHistoryItem } from '@shared/types'
import type { ItemMetadata } from '../types'
import { formatDateTime } from '../lib/dates'
import { formatMeso } from '../lib/format'
import { getCubeImageUrl, getLocalItemImageUrl } from '../lib/itemImages'
import {
  getResolvedItemLevel,
  getStarforceCostInfo,
  getStarforceEventBadges,
  getStarforceResultLabel,
  getStarforceScrollLabel,
  isAppliedFlag,
  isStarforceNonMesoUse,
  isStarforcePulseEnhancerUse,
  isStarforceScrollUse,
  isStarforceSafeguardApplied,
  isSuperiorStarforceItem
} from '../lib/starforce'
import { ItemIconImage, MesoAmount } from './common'
import HistoryCharacterFace from './HistoryCharacterFace'
import { EnhanceChip } from '../../../design-system'

export default function StarforceHistoryCard({
  item,
  metadata
}: {
  item: StarforceHistoryItem
  metadata?: ItemMetadata
}): React.JSX.Element {
  const resultLabel = getStarforceResultLabel(item)
  // 메소를 쓰지 않는 강화에는 비용 할인 등 메소 강화 이벤트 뱃지를 표시하지 않는다
  const eventBadges = isStarforceNonMesoUse(item) ? [] : getStarforceEventBadges(item)
  const costInfo = getStarforceCostInfo(item, metadata)
  const cost = costInfo.finalCost
  const itemLevel = getResolvedItemLevel(item, metadata)
  const iconUrl =
    getLocalItemImageUrl(item.target_item, item.character_name) ?? metadata?.iconUrl ?? null
  const hasSafeguard = isStarforceSafeguardApplied(item, metadata)
  const isSuperior = isSuperiorStarforceItem(item)
  const isScrollUse = isStarforceScrollUse(item)
  const isPulseEnhancerUse = isStarforcePulseEnhancerUse(item)
  const pulseEnhancerIconUrl = isPulseEnhancerUse ? getCubeImageUrl(item.upgrade_item) : null
  const isDestroyed = !isScrollUse && item.item_upgrade_result === '파괴'
  const isSuccess = item.after_starforce_count > item.before_starforce_count
  const isHighStarSuccess = isSuccess && item.after_starforce_count >= 22
  const toneClass = isScrollUse
    ? 'border-violet-300 bg-violet-50 dark:border-violet-800/60 dark:bg-violet-950/30'
    : isDestroyed
      ? // 파괴는 검은 카드 — 테마의 가장 어두운 회색(다크 화면은 바탕보다 어둡게)이라 팔레트 색을 띤다
        'border-gray-700 bg-gray-900 dark:border-gray-600 dark:bg-gray-950'
      : isHighStarSuccess
        ? 'border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-100 dark:border-amber-700/60 dark:bg-gradient-to-br dark:from-amber-950/45 dark:via-orange-950/35 dark:to-yellow-900/30'
        : isSuccess
          ? 'border-success-300 bg-success-50 dark:border-success-900/50 dark:bg-success-950/30'
          : 'border-rose-300 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/20'
  const primaryTextClass = isDestroyed
    ? 'text-slate-100 dark:text-white'
    : 'text-slate-900 dark:text-white'
  const secondaryTextClass = isDestroyed
    ? 'text-slate-300 dark:text-slate-300'
    : 'text-slate-600 dark:text-slate-300'
  const mutedTextClass = isDestroyed
    ? 'text-slate-400 dark:text-slate-400'
    : 'text-slate-500 dark:text-slate-400'
  const capsuleClass = isDestroyed
    ? 'bg-white/10 text-slate-100 dark:bg-slate-800 dark:text-slate-200'
    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'

  return (
    <div
      className={`grid gap-3 rounded-2xl border px-4 py-3 ${toneClass} md:grid-cols-[140px_1fr_180px]`}
    >
      <div>
        <p
          className={`text-sm font-semibold ${isDestroyed ? 'text-slate-200 dark:text-white' : 'text-slate-800 dark:text-white'}`}
        >
          {resultLabel}
        </p>
        <p className={`mt-1 text-2xl font-bold tracking-tight ${primaryTextClass}`}>
          {item.before_starforce_count} → {item.after_starforce_count}
        </p>
      </div>

      <div>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            <ItemIconImage
              src={iconUrl}
              alt={item.target_item}
              className="h-9 w-9 object-contain"
              fallback={<Star size={18} className="text-gray-400 dark:text-gray-500" />}
            />
          </div>
          <div>
            <p className={`text-xl font-bold ${primaryTextClass}`}>{item.target_item}</p>
            <p className={`text-xs ${mutedTextClass}`}>
              {itemLevel ? `${itemLevel}제 장비` : '레벨 정보 없음'}
            </p>
          </div>
        </div>
        <div className={`mt-2 flex flex-wrap items-center gap-2 text-sm ${secondaryTextClass}`}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1 text-xs font-semibold ${capsuleClass}`}
          >
            <HistoryCharacterFace
              characterName={item.character_name}
              className="h-5 w-5 rounded-full"
            />
            {item.character_name}
          </span>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${capsuleClass}`}>
            {item.world_name}
          </span>
          {isSuperior && (
            <EnhanceChip kind="superior" size="md">
              슈페리얼
            </EnhanceChip>
          )}
          {isScrollUse && (
            <EnhanceChip kind="scroll" size="md">
              {getStarforceScrollLabel(item)}
            </EnhanceChip>
          )}
          {isPulseEnhancerUse && (
            <EnhanceChip
              kind="pulseEnhancer"
              size="md"
              leading={
                pulseEnhancerIconUrl && (
                  <img src={pulseEnhancerIconUrl} alt="" className="h-4 w-4 object-contain" />
                )
              }
            >
              {item.upgrade_item.trim()}
            </EnhanceChip>
          )}
          {eventBadges.map((badge) =>
            badge.effects && badge.effects.length > 0 ? (
              // 묶음 이벤트(샤이닝 스타포스): 마우스를 올리면 이 강화에 적용된 효과 목록을 띄운다
              <span
                key={badge.label}
                tabIndex={0}
                aria-label={`${badge.label}: ${badge.effects.join(', ')}`}
                className="group/event relative inline-flex cursor-help outline-none"
              >
                <EnhanceChip kind={badge.highlighted ? 'shining' : 'event'}>
                  {badge.label}
                </EnhanceChip>
                <span
                  role="tooltip"
                  data-event-effects
                  className="pointer-events-none invisible absolute top-full left-0 z-20 mt-1.5 w-max min-w-full rounded-lg border border-amber-300/60 bg-white px-3 py-2 opacity-0 shadow-lg transition-opacity duration-150 group-hover/event:visible group-hover/event:opacity-100 group-focus-visible/event:visible group-focus-visible/event:opacity-100 dark:border-amber-500/40 dark:bg-gray-900"
                >
                  <span className="mb-1 block text-[11px] font-bold text-amber-600 dark:text-amber-300">
                    적용 중인 효과
                  </span>
                  {badge.effects.map((effect) => (
                    <span
                      key={effect}
                      className="block text-xs leading-relaxed font-semibold whitespace-nowrap text-gray-800 dark:text-gray-100"
                    >
                      {effect}
                    </span>
                  ))}
                </span>
              </span>
            ) : (
              <EnhanceChip key={badge.label} kind={badge.highlighted ? 'shining' : 'event'}>
                {badge.label}
              </EnhanceChip>
            )
          )}
          {hasSafeguard && (
            <EnhanceChip kind="safeguard" size="md">
              파괴방지
            </EnhanceChip>
          )}
          {isAppliedFlag(item.chance_time) && (
            <EnhanceChip kind="chanceTime" size="md">
              찬스타임
            </EnhanceChip>
          )}
          {isAppliedFlag(item.starcatch_result) && (
            <EnhanceChip kind="starCatch" size="md">
              스타캐치
            </EnhanceChip>
          )}
        </div>
      </div>

      <div
        className={`flex w-full flex-col items-end justify-between text-right text-sm md:w-auto ${secondaryTextClass}`}
      >
        <p>{formatDateTime(item.date_create)}</p>
        <div className="w-full text-right md:w-auto">
          <p className={`text-[11px] ${mutedTextClass}`}>강화 비용</p>
          {costInfo.changed && costInfo.originalCost !== null && (
            <p
              className={`text-xs line-through ${isDestroyed ? 'text-slate-500 dark:text-slate-500' : 'text-slate-400 dark:text-slate-500'}`}
            >
              {formatMeso(costInfo.originalCost)}
            </p>
          )}
          <MesoAmount
            value={cost}
            className={`text-sm font-semibold ${isDestroyed ? 'text-slate-100 dark:text-slate-200' : 'text-slate-700 dark:text-slate-200'}`}
          />
        </div>
      </div>
    </div>
  )
}
