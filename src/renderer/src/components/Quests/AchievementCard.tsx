import React from 'react'
import { Award, Check, HelpCircle, Lock, Sparkles, Trophy } from 'lucide-react'
import {
  STAT_UNITS,
  achievementProgress,
  achievementRatio,
  type AchievementDefinition,
  type AchievementStats
} from '@shared/achievements'
import { cx } from '../../design-system'
import {
  TIER_STYLES,
  achievementTier,
  formatGoalValue,
  formatUnlockedDate
} from './achievementDisplay'

/** 업적 카드 — 중립 고대비 바탕·얇은 등급 포인트 바·히든 마스킹·진행도·원클릭 칭호 장착 */
export function AchievementCard({
  achievement,
  stats,
  unlockedAt,
  isEquippedTitle = false,
  onToggleTitle
}: {
  achievement: AchievementDefinition
  stats: AchievementStats
  unlockedAt: string | undefined
  /** 이 업적 이름을 지금 칭호로 장착 중인지 */
  isEquippedTitle?: boolean
  /** 달성한 업적에서 칭호를 바로 장착/해제 */
  onToggleTitle?: (achievementId: string) => void
}): React.JSX.Element {
  const { current, target } = achievementProgress(achievement, stats)
  const ratio = achievementRatio(achievement, stats)
  const unlocked = !!unlockedAt
  const hiddenSecret = !!achievement.secret && !unlocked
  const tier = achievementTier(achievement)
  const tierStyle = TIER_STYLES[tier]
  const isFlagGoal =
    achievement.goal.kind === 'count' && STAT_UNITS[achievement.goal.stat] === 'flag'
  const showNumbers =
    !hiddenSecret &&
    !isFlagGoal &&
    (achievement.goal.kind === 'count' || achievement.goal.kind === 'collection')
  const percent = Math.round(ratio * 100)

  const displayName = hiddenSecret ? '???' : achievement.name
  const displayDesc = hiddenSecret ? (achievement.hint ?? '숨겨진 조건') : achievement.description

  return (
    <div
      data-achievement-id={achievement.id}
      data-unlocked={unlocked}
      data-achievement-tier={tier}
      data-secret={achievement.secret ? 'true' : undefined}
      className={cx(
        'relative flex flex-col justify-between overflow-hidden rounded-xl border px-3.5 py-3 transition',
        unlocked
          ? 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800/75'
          : hiddenSecret
            ? 'border-dashed border-gray-300 bg-gray-50/70 dark:border-gray-700 dark:bg-gray-900/50'
            : 'border-gray-200 bg-gray-50/40 dark:border-gray-700/80 dark:bg-gray-900/40'
      )}
    >
      {/* 달성 카드 왼쪽 얇은 등급 포인트 바 */}
      {unlocked && (
        <span
          aria-hidden="true"
          className={cx('absolute inset-y-0 left-0 w-[3px]', tierStyle.accentBar)}
        />
      )}

      <div className={cx('flex items-start gap-2.5', unlocked && 'pl-1')}>
        {/* 중립 아이콘 타일 */}
        <span
          aria-hidden="true"
          className={cx(
            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800',
            unlocked
              ? tierStyle.iconTone
              : hiddenSecret
                ? 'text-fuchsia-500 dark:text-fuchsia-400'
                : 'text-gray-400 dark:text-gray-500'
          )}
        >
          {unlocked ? (
            achievement.secret ? (
              <Sparkles size={14} />
            ) : (
              <Trophy size={14} />
            )
          ) : hiddenSecret ? (
            <HelpCircle size={14} />
          ) : (
            <Lock size={13} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <p
                className={cx(
                  'break-keep text-sm font-bold leading-snug',
                  unlocked ? 'text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-200'
                )}
              >
                {displayName}
              </p>
              {tierStyle.label && (
                <span
                  className={cx(
                    'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                    unlocked || hiddenSecret
                      ? tierStyle.badge
                      : 'bg-gray-100 text-slate-600 dark:bg-gray-800 dark:text-slate-400'
                  )}
                >
                  {tierStyle.label}
                </span>
              )}
            </div>
            <span
              className={cx(
                'shrink-0 text-[11px] font-semibold tabular-nums',
                unlocked
                  ? 'text-slate-700 dark:text-slate-200'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              +{achievement.xp} XP
            </span>
          </div>

          <p
            className={cx(
              'mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300',
              hiddenSecret && 'italic'
            )}
          >
            {displayDesc}
          </p>
        </div>
      </div>

      {/* 하단: 달성일 + 원클릭 칭호 장착 또는 진행도 막대 */}
      <div className={cx('mt-3', unlocked && 'pl-1')}>
        {unlocked ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {formatUnlockedDate(unlockedAt)} 달성
            </span>
            {onToggleTitle && (
              <button
                type="button"
                data-equip-title={achievement.id}
                aria-pressed={isEquippedTitle}
                onClick={() => onToggleTitle(achievement.id)}
                className={cx(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer',
                  isEquippedTitle
                    ? 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300'
                    : 'bg-white text-slate-700 ring-1 ring-gray-300 hover:bg-gray-50 dark:bg-gray-800 dark:text-slate-200 dark:ring-gray-600 dark:hover:bg-gray-700'
                )}
              >
                {isEquippedTitle ? <Check size={10} strokeWidth={3} /> : <Award size={11} />}
                {isEquippedTitle ? '장착 중' : '칭호 장착'}
              </button>
            )}
          </div>
        ) : hiddenSecret ? (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Sparkles size={11} className="text-fuchsia-500 dark:text-fuchsia-400" />
            <span>미발견 히든 업적</span>
          </div>
        ) : (
          <div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-gray-200/80 dark:bg-gray-700/80"
              role="progressbar"
              aria-label={`${achievement.name} 진행도`}
              aria-valuemin={0}
              aria-valuemax={target}
              aria-valuenow={current}
            >
              <div
                className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
            {showNumbers && (
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                <span>
                  {formatGoalValue(achievement, current)} / {formatGoalValue(achievement, target)}
                </span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">{percent}%</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
