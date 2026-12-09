import React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { currentStreak, accountLevelInfo } from '@shared/attendance'
import { findAchievement } from '@shared/achievements'
import { useProgressStore } from '../../stores/progressStore'
import { toKstDateStr } from '../../utils/resetTracker'
import { cx } from '../../design-system'
import { TIER_STYLES, achievementTier } from '../Quests/achievementDisplay'

/**
 * 대시보드 프로필 알약 안의 계정 레벨 — 출석 레벨, 다음 레벨까지 경험치 진척도 (모든 계정 공통).
 * 칭호를 골랐으면 '계정 레벨' 대신 칭호를 적는다. 알약이 길어지지 않도록 칭호는 아랫줄 폭 안에서만 쓰고,
 * 연속 출석·퀘스트·업적 단추는 알약 밖(ProgressShortcuts)에 둔다. 이름 오른쪽에 세로 구분선을 두고 붙는다
 */
export default function AccountLevelCard(): React.JSX.Element | null {
  const { progress, loaded } = useProgressStore(
    useShallow((state) => ({ progress: state.progress, loaded: state.loaded }))
  )
  if (!loaded) return null

  const { level, xpIntoLevel, xpForNextLevel } = accountLevelInfo(progress)
  const ratio = xpForNextLevel > 0 ? Math.min(1, xpIntoLevel / xpForNextLevel) : 1
  const today = toKstDateStr()
  const streak = currentStreak(progress, today)
  const xpText = xpForNextLevel > 0 ? `${xpIntoLevel} / ${xpForNextLevel} XP` : '최고 레벨'
  const titleAchievement = progress.selectedTitleId
    ? findAchievement(progress.selectedTitleId)
    : undefined
  const title = titleAchievement?.name
  const titleTier = titleAchievement ? achievementTier(titleAchievement) : undefined

  return (
    // 윗줄: 칭호(없으면 '계정 레벨') — 아랫줄 폭 안에서만 쓰고 넘치면 말줄임(툴팁에 전체)
    // 아랫줄: Lv | 경험치 바·숫자. 알약 폭은 아랫줄로만 정해진다
    <div
      data-pill-divider
      className="grid shrink-0 grid-cols-[auto_auto] items-center gap-x-2.5 gap-y-1 border-l border-gray-200 pl-3 leading-none dark:border-slate-700"
      title={`계정 레벨 Lv.${level} · ${xpText}${streak > 0 ? ` · 연속 출석 ${streak}일` : ''}${
        title
          ? `
칭호: ${title}`
          : ''
      }
하루 한 번 앱을 켜면 출석 경험치를 받습니다`}
    >
      <p
        data-account-title
        data-title-tier={titleTier}
        data-pill-text={titleTier ? `tier-${titleTier}` : 'faint'}
        className={cx(
          'col-span-2 w-0 min-w-full truncate text-[10px]',
          titleTier
            ? cx('font-bold', TIER_STYLES[titleTier].titleText)
            : 'font-medium text-gray-400 dark:text-slate-500'
        )}
      >
        {title ?? '계정 레벨'}
      </p>
      <p
        data-account-level
        data-pill-text="strong"
        className="flex items-center gap-1.5 whitespace-nowrap text-sm font-extrabold tabular-nums text-gray-900 dark:text-slate-100"
      >
        Lv.{level}
      </p>
      {/* 좁은 창(1280px 미만)에서는 경험치 바를 줄여 알약이 한 줄에 들어가게 한다 */}
      <div className="w-20 xl:w-24">
        <div
          data-pill-track
          className="h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700"
          role="progressbar"
          aria-label="다음 레벨까지 경험치"
          aria-valuemin={0}
          aria-valuemax={xpForNextLevel}
          aria-valuenow={xpIntoLevel}
        >
          <div
            data-pill-fill
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500"
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
        <p
          data-pill-text="muted"
          className="mt-1 text-[10px] leading-none whitespace-nowrap text-gray-500 tabular-nums dark:text-slate-400"
        >
          {xpText}
        </p>
      </div>
    </div>
  )
}
