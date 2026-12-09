import React, { useState } from 'react'
import { Award, ChevronRight, Palette, Trophy, X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  findAchievement,
  type AchievementCategory
} from '@shared/achievements'
import { useProgressStore } from '../../stores/progressStore'
import { cx } from '../../design-system'
import { CATEGORY_ICONS, TIER_STYLES, achievementTier } from '../Quests/achievementDisplay'
import AchievementModal, { type AchievementTabId } from '../Quests/AchievementModal'
import PillSkinPicker from '../Quests/PillSkinPicker'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

const SECTION_CLASS =
  'rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 p-5 dark:border-gray-700'

/** 설정 요약 상단의 원형 달성률 링 */
function SummaryRing({ ratio }: { ratio: number }): React.JSX.Element {
  const size = 48
  const stroke = 4
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, ratio))
  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-gray-200 dark:text-gray-700"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          className="text-amber-500 dark:text-amber-400"
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-slate-800 tabular-nums dark:text-slate-100">
        {Math.round(clamped * 100)}%
      </span>
    </div>
  )
}

/** 업적 분야 한 칸 — 중립 아이콘 타일·달성 수·진행 막대, 누르면 그 분야로 업적 팝업을 연다 */
function CategorySummaryButton({
  category,
  name,
  unlocks,
  onOpen
}: {
  category: AchievementCategory
  name: string
  unlocks: Readonly<Record<string, string>>
  onOpen: () => void
}): React.JSX.Element {
  const list = ACHIEVEMENTS.filter((achievement) => achievement.category === category)
  const done = list.filter((achievement) => unlocks[achievement.id]).length
  const ratio = list.length > 0 ? done / list.length : 0
  const complete = list.length > 0 && done === list.length
  const { icon: Icon, tone } = CATEGORY_ICONS[category]
  return (
    <button
      type="button"
      data-achievement-category={category}
      onClick={onOpen}
      className="group flex items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-left transition hover:border-gray-400 hover:bg-gray-50/70 cursor-pointer dark:border-gray-700 dark:bg-gray-900/40 dark:hover:border-gray-500 dark:hover:bg-gray-800/80"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
        <Icon size={15} className={tone} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {name}
          </span>
          <span className="shrink-0 text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {done} / {list.length}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-200/80 dark:bg-gray-700">
          <div
            className={cx(
              'h-full rounded-full',
              complete ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-amber-500 dark:bg-amber-400'
            )}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      </div>
      <ChevronRight
        size={14}
        className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700 dark:group-hover:text-slate-200"
      />
    </button>
  )
}

/**
 * 설정 > 업적 탭: 분야별 업적 요약(누르면 업적 팝업)과 보상 — 칭호 고르기, 프로필 배경 고르기 (모든 계정 공통)
 */
export default function AchievementSettings(): React.JSX.Element {
  const { progress, setTitle } = useProgressStore(
    useShallow((state) => ({ progress: state.progress, setTitle: state.setTitle }))
  )
  const [titleError, setTitleError] = useState('')
  /** 열린 업적 팝업의 처음 탭 (닫혀 있으면 null) */
  const [modalTab, setModalTab] = useState<AchievementTabId | null>(null)
  const unlockedAchievements = ACHIEVEMENTS.filter(
    (achievement) => progress.achievements[achievement.id]
  )
  const earnedXp = unlockedAchievements.reduce((sum, achievement) => sum + achievement.xp, 0)
  const secretList = ACHIEVEMENTS.filter((achievement) => achievement.secret)
  const secretDone = secretList.filter(
    (achievement) => progress.achievements[achievement.id]
  ).length
  const equippedTitle = progress.selectedTitleId
    ? findAchievement(progress.selectedTitleId)
    : undefined
  const equippedTitleTier = equippedTitle ? achievementTier(equippedTitle) : undefined

  const changeTitle = async (titleId: string): Promise<void> => {
    setTitleError('')
    try {
      await setTitle(titleId)
    } catch (err) {
      setTitleError(userErrorMessage(err, '칭호를 바꾸지 못했습니다.'))
    }
  }

  return (
    <div className="space-y-6">
      {/* 업적 */}
      <section className={SECTION_CLASS}>
        <div className="mb-4 flex flex-wrap items-center gap-3.5 rounded-xl border border-gray-200 bg-gray-50/80 px-4 py-3 dark:border-gray-700 dark:bg-gray-900/50">
          <SummaryRing ratio={unlockedAchievements.length / ACHIEVEMENTS.length} />
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
              <Trophy size={15} className="text-amber-500 dark:text-amber-400" />
              <span>업적 도감</span>
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {unlockedAchievements.length} / {ACHIEVEMENTS.length} 달성
              </span>
              <span className="text-gray-300 dark:text-gray-600">·</span>
              <span>+{earnedXp.toLocaleString()} XP</span>
              <span className="text-gray-300 dark:text-gray-600">·</span>
              <span>
                히든 {secretDone} / {secretList.length}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalTab('summary')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
          >
            <Trophy size={13} />
            업적 전체 보기
          </button>
        </div>

        {/* 9개 분야 3×3 격자 */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENT_CATEGORIES.map((category) => (
            <CategorySummaryButton
              key={category.id}
              category={category.id}
              name={category.name}
              unlocks={progress.achievements}
              onOpen={() => setModalTab(category.id)}
            />
          ))}
        </div>
      </section>

      {/* 칭호 */}
      <section className={SECTION_CLASS}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Award size={16} className="text-amber-500 dark:text-amber-400" />
            칭호
          </h3>
          {equippedTitle && equippedTitleTier && (
            <span
              data-title-tier={equippedTitleTier}
              className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold ring-1 ring-gray-200 dark:bg-gray-900 dark:ring-gray-700"
            >
              <Award size={12} className={TIER_STYLES[equippedTitleTier].iconTone} />
              <span className={TIER_STYLES[equippedTitleTier].titleText}>{equippedTitle.name}</span>
              <button
                type="button"
                aria-label="칭호 해제"
                onClick={() => void changeTitle('')}
                className="rounded-full p-0.5 text-slate-500 hover:bg-gray-200 hover:text-slate-800 cursor-pointer dark:text-slate-400 dark:hover:bg-gray-700 dark:hover:text-slate-100"
              >
                <X size={11} />
              </button>
            </span>
          )}
        </div>
        <select
          aria-label="칭호"
          value={progress.selectedTitleId}
          disabled={unlockedAchievements.length === 0}
          onChange={(event) => void changeTitle(event.target.value)}
          className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-slate-100 sm:w-80"
        >
          <option value="">
            {unlockedAchievements.length === 0 ? '달성한 업적 없음' : '칭호 없음'}
          </option>
          {ACHIEVEMENT_CATEGORIES.map((category) => {
            const options = unlockedAchievements.filter((a) => a.category === category.id)
            if (options.length === 0) return null
            return (
              <optgroup key={category.id} label={category.name}>
                {options.map((achievement) => (
                  <option key={achievement.id} value={achievement.id}>
                    {achievement.name}
                  </option>
                ))}
              </optgroup>
            )
          })}
        </select>
        {titleError && (
          <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{titleError}</p>
        )}
      </section>

      {/* 프로필 배경 (업적·계정 레벨 보상) */}
      <section className={SECTION_CLASS}>
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <Palette size={16} className="text-violet-500 dark:text-violet-400" />
          프로필 배경
        </h3>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">업적 수·계정 레벨로 해금</p>
        <PillSkinPicker />
      </section>
      {modalTab && <AchievementModal initialTab={modalTab} onClose={() => setModalTab(null)} />}
    </div>
  )
}
