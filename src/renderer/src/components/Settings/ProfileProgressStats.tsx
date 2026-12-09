import React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Award, Flame, Sparkles, Trophy, type LucideIcon } from 'lucide-react'
import { accountLevelInfo, currentStreak } from '@shared/attendance'
import { ACHIEVEMENTS, findAchievement } from '@shared/achievements'
import { useProgressStore } from '../../stores/progressStore'
import { toKstDateStr } from '../../utils/resetTracker'
import { cx } from '../../design-system'
import { TIER_STYLES, achievementTier } from '../Quests/achievementDisplay'

/** 칸마다 색 (카드 바탕 · 아이콘 타일 · 진행 막대) */
const TONE = {
  level: {
    card: 'from-emerald-50 to-white dark:from-emerald-950/40 dark:to-gray-800',
    tile: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    bar: 'from-emerald-400 to-teal-500'
  },
  title: {
    card: 'from-amber-50 to-white dark:from-amber-950/40 dark:to-gray-800',
    tile: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    bar: 'from-amber-400 to-orange-500'
  },
  streak: {
    card: 'from-orange-50 to-white dark:from-orange-950/40 dark:to-gray-800',
    tile: 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
    bar: 'from-orange-400 to-rose-500'
  },
  achievements: {
    card: 'from-violet-50 to-white dark:from-violet-950/40 dark:to-gray-800',
    tile: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    bar: 'from-violet-400 to-fuchsia-500'
  }
} as const

type StatTone = keyof typeof TONE

/** 성장 요약 한 칸: 아이콘 타일 · 이름 · 큰 값 · (있으면) 진행 막대 · 작은 설명 */
function Stat({
  tone,
  icon: Icon,
  label,
  value,
  sub,
  progress,
  wrap = false
}: {
  tone: StatTone
  icon: LucideIcon
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  /** 0~1, 없으면 막대를 그리지 않는다 */
  progress?: number
  /** 긴 값(칭호)을 자르지 않고 어절 단위로 줄바꿈한다 */
  wrap?: boolean
}): React.JSX.Element {
  const style = TONE[tone]
  return (
    <div
      data-profile-stat={tone}
      className={cx(
        'flex min-w-0 flex-col rounded-xl border border-gray-200/80 bg-gradient-to-br p-3 dark:border-gray-700/80',
        style.card
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', style.tile)}
        >
          <Icon size={15} />
        </span>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {label}
        </span>
      </div>
      <p
        className={cx(
          'mt-2 text-lg leading-tight font-extrabold tabular-nums text-slate-900 dark:text-slate-50',
          wrap ? 'break-keep' : 'truncate'
        )}
      >
        {value}
      </p>
      {progress !== undefined && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200/80 dark:bg-gray-700">
          <div
            className={cx('h-full rounded-full bg-gradient-to-r', style.bar)}
            style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }}
          />
        </div>
      )}
      {sub && (
        <p className="mt-1.5 truncate text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
          {sub}
        </p>
      )}
    </div>
  )
}

/**
 * 설정 > 계정의 통합 프로필 카드 아래 성장 요약 (모든 계정 공통): 계정 레벨 · 칭호 · 연속 출석 · 달성한 업적.
 * 칸마다 색·아이콘을 두고, 레벨·출석·업적은 진행 막대로 보여 준다
 */
export default function ProfileProgressStats(): React.JSX.Element | null {
  const { progress, loaded } = useProgressStore(
    useShallow((state) => ({ progress: state.progress, loaded: state.loaded }))
  )
  if (!loaded) return null

  const { level, xpIntoLevel, xpForNextLevel } = accountLevelInfo(progress)
  const streak = currentStreak(progress, toKstDateStr())
  const titleAchievement = progress.selectedTitleId
    ? findAchievement(progress.selectedTitleId)
    : undefined
  const titleTier = titleAchievement ? achievementTier(titleAchievement) : undefined
  const achieved = ACHIEVEMENTS.filter(
    (achievement) => progress.achievements[achievement.id]
  ).length
  const achievedPercent = Math.round((achieved / Math.max(1, ACHIEVEMENTS.length)) * 100)

  return (
    <div
      data-profile-progress
      className="grid grid-cols-2 gap-2.5 border-t border-gray-200 px-5 py-4 sm:grid-cols-4 dark:border-gray-700"
    >
      <Stat
        tone="level"
        icon={Sparkles}
        label="계정 레벨"
        value={`Lv.${level}`}
        progress={xpForNextLevel > 0 ? xpIntoLevel / xpForNextLevel : 1}
        sub={xpForNextLevel > 0 ? `${xpIntoLevel} / ${xpForNextLevel} XP` : '최고 레벨'}
      />
      <Stat
        tone="title"
        icon={Award}
        label="칭호"
        wrap
        value={
          titleAchievement && titleTier ? (
            <span data-title-tier={titleTier} className={TIER_STYLES[titleTier].titleText}>
              {titleAchievement.name}
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">없음</span>
          )
        }
      />
      <Stat
        tone="streak"
        icon={Flame}
        label="연속 출석"
        value={`${streak}일`}
        progress={progress.bestStreak > 0 ? streak / progress.bestStreak : 0}
        sub={`최고 ${progress.bestStreak}일 · 누적 ${progress.attendanceDays}일`}
      />
      <Stat
        tone="achievements"
        icon={Trophy}
        label="달성한 업적"
        value={`${achieved}개`}
        progress={achieved / Math.max(1, ACHIEVEMENTS.length)}
        sub={`전체 ${ACHIEVEMENTS.length}개 · ${achievedPercent}%`}
      />
    </div>
  )
}
