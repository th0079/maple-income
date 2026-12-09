import React, { useState } from 'react'
import { CheckCircle2, Flame, ListChecks, Trophy } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { currentStreak } from '@shared/attendance'
import { currentQuestState, dailyQuestsOn } from '@shared/quests'
import { ACHIEVEMENTS } from '@shared/achievements'
import { useProgressStore } from '../../stores/progressStore'
import { toKstDateStr } from '../../utils/resetTracker'
import { cx } from '../../design-system'
import AchievementModal from '../Quests/AchievementModal'

const SHORTCUT_CLASS =
  'flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold tabular-nums shadow-2xs transition-colors'

/**
 * 프로필 알약 옆 연속 출석·오늘의 퀘스트·업적 단추 (모든 계정 공통). 알약이 길어지지 않도록 알약 밖에 두고,
 * 좁은 창(1280px 미만)에서는 '퀘스트'·'업적' 글자를 숨겨 아이콘과 숫자만 보인다.
 * 연속 출석은 이어지는 중(1일 이상)일 때만 보인다
 */
export default function ProgressShortcuts({
  onOpenQuests,
  onOpenAttendance
}: {
  /** 설정의 퀘스트 탭(퀘스트·업적)으로 이동 */
  onOpenQuests?: () => void
  /** 설정의 출석·펫 탭으로 이동 */
  onOpenAttendance?: () => void
}): React.JSX.Element | null {
  const { progress, loaded } = useProgressStore(
    useShallow((state) => ({ progress: state.progress, loaded: state.loaded }))
  )
  const [achievementsOpen, setAchievementsOpen] = useState(false)
  if (!loaded) return null

  const today = toKstDateStr()
  const streak = currentStreak(progress, today)
  const { dailyDone } = currentQuestState(progress.quests, today)
  const dailyQuests = dailyQuestsOn(today)
  const dailyDoneCount = dailyQuests.filter((quest) => dailyDone.includes(quest.id)).length
  const allDailyDone = dailyDoneCount === dailyQuests.length
  const achievementCount = ACHIEVEMENTS.filter((a) => progress.achievements[a.id]).length

  return (
    <div data-progress-shortcuts className="flex shrink-0 items-center gap-1.5">
      {streak > 0 && (
        <button
          type="button"
          onClick={onOpenAttendance}
          disabled={!onOpenAttendance}
          title={`연속 출석 ${streak}일 · 최고 ${progress.bestStreak}일\n눌러서 출석·펫 보기`}
          aria-label={`연속 출석 ${streak}일, 출석·펫 보기`}
          className={cx(
            SHORTCUT_CLASS,
            'border-orange-200 bg-orange-50 text-orange-600 hover:bg-orange-100 disabled:cursor-default dark:border-orange-800/60 dark:bg-orange-950/30 dark:text-orange-400 dark:hover:bg-orange-900/40'
          )}
        >
          <Flame size={13} />
          <span data-shortcut-count>{streak}일</span>
        </button>
      )}
      {onOpenQuests && (
        <button
          type="button"
          onClick={onOpenQuests}
          title={`오늘의 퀘스트 ${dailyDoneCount} / ${dailyQuests.length} 완료\n눌러서 퀘스트·업적 보기`}
          aria-label={`오늘의 퀘스트 ${dailyDoneCount} / ${dailyQuests.length} 완료, 퀘스트·업적 보기`}
          className={cx(
            SHORTCUT_CLASS,
            allDailyDone
              ? 'border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-400 dark:hover:bg-emerald-900/40'
              : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-gray-700'
          )}
        >
          {allDailyDone ? <CheckCircle2 size={13} /> : <ListChecks size={13} />}
          <span className="hidden font-semibold xl:inline">퀘스트</span>
          <span data-shortcut-count>
            {dailyDoneCount}/{dailyQuests.length}
          </span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setAchievementsOpen(true)}
        title={`업적 ${achievementCount} / ${ACHIEVEMENTS.length} 달성\n눌러서 업적 보기`}
        aria-label={`업적 ${achievementCount} / ${ACHIEVEMENTS.length} 달성, 업적 보기`}
        className={cx(
          SHORTCUT_CLASS,
          'border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-400 dark:hover:bg-amber-900/40'
        )}
      >
        <Trophy size={13} />
        <span className="hidden font-semibold xl:inline">업적</span>
        <span data-shortcut-count>{achievementCount}</span>
      </button>
      {achievementsOpen && <AchievementModal onClose={() => setAchievementsOpen(false)} />}
    </div>
  )
}
