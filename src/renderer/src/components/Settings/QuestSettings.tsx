import React from 'react'
import { CalendarRange, CheckCircle2, Circle, ListChecks } from 'lucide-react'
import {
  currentQuestState,
  dailyQuestsOn,
  weeklyQuestProgress,
  weeklyQuestsOn,
  type QuestDefinition
} from '@shared/quests'
import { useProgressStore } from '../../stores/progressStore'
import { useCharacterStore } from '../../stores/characterStore'
import { weeklyBossProgress } from '../../utils/questTriggers'
import { toKstDateStr } from '../../utils/resetTracker'
import { cx } from '../../design-system'

const SECTION_CLASS =
  'rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 p-5 dark:border-gray-700'

/** 퀘스트 한 줄 — 끝냈는지, 이름·조건, 경험치 */
function QuestRow({
  quest,
  done,
  progressText
}: {
  quest: QuestDefinition
  done: boolean
  /** 여러 번 채워야 하는 퀘스트의 진행도 (예: 2 / 3일) */
  progressText?: string
}): React.JSX.Element {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-gray-200 px-3 py-2.5 dark:border-gray-700">
      {done ? (
        <CheckCircle2 size={18} className="shrink-0 text-emerald-500" aria-label="완료" />
      ) : (
        <Circle
          size={18}
          className="shrink-0 text-gray-300 dark:text-gray-600"
          aria-label="진행 전"
        />
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cx(
            'text-sm font-semibold',
            done
              ? 'text-gray-400 line-through dark:text-gray-500'
              : 'text-slate-800 dark:text-slate-100'
          )}
        >
          {quest.name}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-gray-500 dark:text-gray-400">
          {quest.description}
        </p>
      </div>
      {progressText && (
        <span className="shrink-0 text-[11px] font-semibold text-violet-600 tabular-nums dark:text-violet-400">
          {progressText}
        </span>
      )}
      <span
        className={cx(
          'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums',
          done
            ? 'bg-gray-100 text-gray-400 dark:bg-gray-700 dark:text-gray-500'
            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
        )}
      >
        +{quest.xp} XP
      </span>
    </li>
  )
}

/** 설정 > 퀘스트 탭: 오늘·이번 주 퀘스트 (모든 계정 공통). 업적·칭호·프로필 배경은 업적 탭(AchievementSettings) */
export default function QuestSettings(): React.JSX.Element {
  const progress = useProgressStore((state) => state.progress)
  const characters = useCharacterStore((state) => state.characters)
  /** 주간 보스를 가장 많이 클리어한 캐릭터의 진행 (주간 보스 전부 클리어 퀘스트) */
  const bestWeekly = characters
    .map((character) => weeklyBossProgress(character))
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.cleared / b.total - a.cleared / a.total || a.total - b.total)[0]
  const today = toKstDateStr()
  const quests = currentQuestState(progress.quests, today)
  const dailyQuests = dailyQuestsOn(today)
  const dailyDoneCount = dailyQuests.filter((quest) => quests.dailyDone.includes(quest.id)).length

  return (
    <div className="space-y-6">
      {/* 오늘의 퀘스트 */}
      <section className={SECTION_CLASS}>
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <ListChecks size={16} className="text-emerald-500" />
            오늘의 퀘스트
          </h3>
          <span className="text-[11px] font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            {dailyDoneCount} / {dailyQuests.length} 완료
          </span>
        </div>
        <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
          매일 자정에 새 퀘스트로 바뀝니다.
        </p>
        <ul className="space-y-2">
          {dailyQuests.map((quest) => (
            <QuestRow key={quest.id} quest={quest} done={quests.dailyDone.includes(quest.id)} />
          ))}
        </ul>
      </section>

      {/* 이번 주 퀘스트 */}
      <section className={SECTION_CLASS}>
        <div className="mb-1 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <CalendarRange size={16} className="text-violet-500" />
            이번 주 퀘스트
          </h3>
          <span className="text-[11px] text-gray-400 dark:text-gray-500">목요일에 새 퀘스트</span>
        </div>
        <p className="mb-4 text-xs text-gray-500 dark:text-gray-400">
          주간 출석 보너스와 따로 받습니다.
        </p>
        <ul className="space-y-2">
          {weeklyQuestsOn(today).map((quest) => {
            const done = quests.weeklyDone.includes(quest.id)
            const days = done ? null : weeklyQuestProgress(quests, quest, today)
            const progressText = days
              ? `${days.current} / ${days.target}일`
              : !done && quest.id === 'weekly-boss-all' && bestWeekly
                ? `최고 ${bestWeekly.cleared} / ${bestWeekly.total}`
                : undefined
            return <QuestRow key={quest.id} quest={quest} done={done} progressText={progressText} />
          })}
        </ul>
      </section>
    </div>
  )
}
