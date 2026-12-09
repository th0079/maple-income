import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUpDown,
  Award,
  CheckCircle2,
  ChevronRight,
  Flame,
  LayoutGrid,
  Search,
  Sparkles,
  Trophy,
  X
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  achievementRatio,
  findAchievement,
  type AchievementCategory,
  type AchievementDefinition,
  type AchievementStats
} from '@shared/achievements'
import type { Difficulty } from '@shared/types'
import { nextPillSkin, type PillSkinDefinition } from '@shared/profileSkins'
import { effectiveTotalXp, getLevelInfo, totalXpForLevel } from '@shared/attendance'
import { useProgressStore } from '../../stores/progressStore'
import { useAchievementStats } from '../../hooks/useAchievementStats'
import { getBossImageUrl } from '../../registries/boss'
import {
  DIFFICULTY_FILL,
  DIFFICULTY_TEXT_SHADOW,
  FilterTabs,
  IconButton,
  cx,
  isDifficulty
} from '../../design-system'
import { AchievementCard } from './AchievementCard'
import {
  CATEGORY_ICONS,
  TIER_STYLES,
  achievementTier,
  formatUnlockedDate,
  matchesAchievementFilter,
  matchesAchievementQuery,
  sortAchievements,
  type AchievementFilter,
  type AchievementSortMode
} from './achievementDisplay'
import { pillSkinClassName } from '../Dashboard/pillSkins'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

export type AchievementTabId = 'summary' | AchievementCategory

const FILTER_OPTIONS: { value: AchievementFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'unlocked', label: '달성' },
  { value: 'locked', label: '미달성' },
  { value: 'secret', label: '히든' }
]

const SORT_OPTIONS: { value: AchievementSortMode; label: string }[] = [
  { value: 'default', label: '기본순' },
  { value: 'progress', label: '진행률순' },
  { value: 'xp', label: '경험치순' },
  { value: 'recent', label: '최근 달성순' }
]

const DIFFICULTY_ORDER: readonly Difficulty[] = ['이지', '노멀', '하드', '카오스', '익스트림']

/** 요약 탭의 최근 달성·곧 달성 개수 */
const HIGHLIGHT_COUNT = 4

type Unlocks = Readonly<Record<string, string>>

function countUnlocked(list: readonly AchievementDefinition[], unlocks: Unlocks): number {
  return list.filter((achievement) => unlocks[achievement.id]).length
}

/** 순서를 지키며 묶음별로 나눈다 */
function groupByName(
  list: readonly AchievementDefinition[]
): { group: string; items: AchievementDefinition[] }[] {
  const groups = new Map<string, AchievementDefinition[]>()
  for (const achievement of list) {
    const items = groups.get(achievement.group) ?? []
    items.push(achievement)
    groups.set(achievement.group, items)
  }
  return [...groups].map(([group, items]) => ({ group, items }))
}

/** 원형 달성률 링 */
function CompletionRing({ ratio, size = 50 }: { ratio: number; size?: number }): React.JSX.Element {
  const stroke = 4
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, ratio))
  const offset = circumference * (1 - clamped)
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
          strokeDashoffset={offset}
          className="text-amber-500 dark:text-amber-400"
        />
      </svg>
      <span className="absolute text-xs font-bold text-slate-800 tabular-nums dark:text-slate-100">
        {Math.round(clamped * 100)}%
      </span>
    </div>
  )
}

function ProgressBar({
  ratio,
  label,
  complete = false
}: {
  ratio: number
  label: string
  complete?: boolean
}): React.JSX.Element {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-gray-200/80 dark:bg-gray-700/80"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
    >
      <div
        className={cx(
          'h-full rounded-full',
          complete ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-amber-500 dark:bg-amber-400'
        )}
        style={{ width: `${Math.min(1, ratio) * 100}%` }}
      />
    </div>
  )
}

function AchievementGrid({
  items,
  stats,
  unlocks,
  selectedTitleId,
  onToggleTitle
}: {
  items: readonly AchievementDefinition[]
  stats: AchievementStats
  unlocks: Unlocks
  selectedTitleId: string
  onToggleTitle: (achievementId: string) => void
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 3xl:grid-cols-3">
      {items.map((achievement) => (
        <AchievementCard
          key={achievement.id}
          achievement={achievement}
          stats={stats}
          unlockedAt={unlocks[achievement.id]}
          isEquippedTitle={selectedTitleId === achievement.id}
          onToggleTitle={onToggleTitle}
        />
      ))}
    </div>
  )
}

function GroupHeading({
  title,
  done,
  total,
  icon
}: {
  title: string
  done?: number
  total?: number
  icon?: React.ReactNode
}): React.JSX.Element {
  const showCount = done !== undefined && total !== undefined
  const complete = showCount && total > 0 && done >= total
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
        {icon}
        <span>{title}</span>
      </h4>
      {showCount && (
        <span
          className={cx(
            'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
            complete
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-gray-100 text-slate-600 dark:bg-gray-800 dark:text-slate-300'
          )}
        >
          {done} / {total}
        </span>
      )}
    </div>
  )
}

/** 보스 도감 한 줄 — 보스 그림·이름·진행 막대와 난이도별 처치 칸 */
function BossDexRow({
  name,
  items,
  unlocks
}: {
  name: string
  items: readonly AchievementDefinition[]
  unlocks: Unlocks
}): React.JSX.Element {
  const imageUrl = getBossImageUrl(name)
  const sorted = [...items].sort((a, b) => {
    const order = (achievement: AchievementDefinition): number =>
      DIFFICULTY_ORDER.indexOf(achievement.name.slice(name.length + 1) as Difficulty)
    return order(a) - order(b)
  })
  const done = countUnlocked(items, unlocks)
  const ratio = items.length > 0 ? done / items.length : 0
  const complete = done === items.length
  return (
    <div
      data-boss-dex={name}
      className={cx(
        'flex items-center gap-3 rounded-xl border px-3 py-2.5 transition',
        complete
          ? 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800/70'
          : 'border-gray-200 bg-gray-50/40 dark:border-gray-700/80 dark:bg-gray-900/40'
      )}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className={cx(
            'h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/10',
            done === 0 && 'grayscale opacity-50'
          )}
        />
      ) : (
        <div className="h-10 w-10 shrink-0 rounded-lg bg-gray-100 dark:bg-gray-800" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{name}</p>
          {complete && (
            <CheckCircle2 size={13} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="h-1 w-16 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
            <div
              className={cx(
                'h-full rounded-full',
                complete ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-amber-500 dark:bg-amber-400'
              )}
              style={{ width: `${ratio * 100}%` }}
            />
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
            {done}/{items.length}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-1">
        {sorted.map((achievement) => {
          const difficulty = achievement.name.slice(name.length + 1)
          const unlockedAt = unlocks[achievement.id]
          const tone = isDifficulty(difficulty) ? difficulty : null
          return (
            <span
              key={achievement.id}
              data-achievement-id={achievement.id}
              data-unlocked={!!unlockedAt}
              title={`${achievement.name} · +${achievement.xp} XP · ${
                unlockedAt ? `${formatUnlockedDate(unlockedAt)} 달성` : '미달성'
              }`}
              style={unlockedAt && tone ? { textShadow: DIFFICULTY_TEXT_SHADOW[tone] } : undefined}
              className={cx(
                'rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                unlockedAt && tone
                  ? DIFFICULTY_FILL[tone]
                  : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
              )}
            >
              {difficulty}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/** 다음 프로필 배경 한 줄 — 미리보기·이름·얇은 진행 막대·남은 양 (현재 / 목표는 툴팁) */
function NextSkinRow({
  skin,
  detail,
  remaining,
  ratio
}: {
  skin: PillSkinDefinition
  /** 툴팁에 적을 현재 / 목표 */
  detail: string
  remaining: string
  ratio: number
}): React.JSX.Element {
  return (
    <div
      data-next-skin={skin.id}
      title={`${skin.name} · ${detail} · ${remaining} 남음`}
      className="flex items-center gap-2"
    >
      <span
        aria-hidden="true"
        className={cx('h-3 w-6 shrink-0 rounded-full', pillSkinClassName(skin.id))}
      />
      <span className="w-20 shrink-0 truncate text-[11px] font-medium text-slate-700 dark:text-slate-200">
        {skin.name}
      </span>
      <div
        className="h-1 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
        role="progressbar"
        aria-label={`${skin.name} 배경까지 진행도, ${detail}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
      >
        <div
          className="h-full rounded-full bg-amber-500 dark:bg-amber-400"
          style={{ width: `${Math.min(1, ratio) * 100}%` }}
        />
      </div>
      <span className="w-14 shrink-0 text-right text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-300">
        {remaining}
      </span>
    </div>
  )
}

/** 머리 오른쪽의 다음 프로필 배경 — 업적 보상과 계정 레벨 보상 갈래마다 한 줄씩 */
function NextSkinRewards({
  achievementCount,
  totalXp
}: {
  achievementCount: number
  totalXp: number
}): React.JSX.Element {
  const { level } = getLevelInfo(totalXp)
  const byAchievements = nextPillSkin('achievements', achievementCount)
  const byLevel = nextPillSkin('level', level)
  return (
    <div
      data-next-reward
      className="hidden w-64 shrink-0 space-y-1.5 rounded-xl border border-gray-200 bg-gray-50/70 px-3 py-2 lg:block dark:border-gray-700/80 dark:bg-gray-800/50"
    >
      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        다음 프로필 배경
      </p>
      {byAchievements && (
        <NextSkinRow
          skin={byAchievements}
          detail={`업적 ${achievementCount} / ${byAchievements.requirement.value}개`}
          remaining={`${byAchievements.requirement.value - achievementCount}개`}
          ratio={achievementCount / byAchievements.requirement.value}
        />
      )}
      {byLevel && (
        <NextSkinRow
          skin={byLevel}
          detail={`Lv.${level} / ${byLevel.requirement.value}`}
          remaining={`${(totalXpForLevel(byLevel.requirement.value) - totalXp).toLocaleString()} XP`}
          ratio={totalXp / totalXpForLevel(byLevel.requirement.value)}
        />
      )}
      {!byAchievements && !byLevel && (
        <p className="text-xs text-slate-500 dark:text-slate-400">모든 프로필 배경을 열었습니다</p>
      )}
    </div>
  )
}

/** 요약 탭 — 히든 업적 배너, 곧 달성·최근 달성 하이라이트, 9개 분야별 카드 */
function SummaryView({
  stats,
  unlocks,
  selectedTitleId,
  secretDone,
  secretTotal,
  onSelect,
  onOpenSecrets,
  onToggleTitle
}: {
  stats: AchievementStats
  unlocks: Unlocks
  selectedTitleId: string
  secretDone: number
  secretTotal: number
  onSelect: (tab: AchievementCategory) => void
  onOpenSecrets: () => void
  onToggleTitle: (achievementId: string) => void
}): React.JSX.Element {
  const recent = useMemo(
    () =>
      ACHIEVEMENTS.filter((achievement) => unlocks[achievement.id])
        .sort((a, b) => unlocks[b.id].localeCompare(unlocks[a.id]))
        .slice(0, HIGHLIGHT_COUNT),
    [unlocks]
  )
  // 히든 업적은 발견 전 스포일러를 막기 위해 '곧 달성'에서 제외한다
  const upcoming = useMemo(
    () =>
      ACHIEVEMENTS.filter((achievement) => !unlocks[achievement.id] && !achievement.secret)
        .map((achievement) => ({ achievement, ratio: achievementRatio(achievement, stats) }))
        .filter(({ ratio }) => ratio > 0 && ratio < 1)
        .sort((a, b) => b.ratio - a.ratio)
        .slice(0, HIGHLIGHT_COUNT)
        .map(({ achievement }) => achievement),
    [stats, unlocks]
  )

  return (
    <div className="space-y-6">
      {/* 히든 업적 배너 (중립 고대비 바탕) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50/80 px-4 py-2.5 dark:border-gray-700/80 dark:bg-gray-800/50">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-fuchsia-600 ring-1 ring-gray-200 dark:bg-gray-800 dark:text-fuchsia-400 dark:ring-gray-700">
            <Sparkles size={15} />
          </span>
          <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <span>히든 업적</span>
            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-gray-200 tabular-nums dark:bg-gray-800 dark:text-slate-200 dark:ring-gray-700">
              {secretDone} / {secretTotal} 발견
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSecrets}
          className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-gray-300 transition hover:bg-gray-50 cursor-pointer dark:bg-gray-800 dark:text-slate-200 dark:ring-gray-600 dark:hover:bg-gray-700"
        >
          <span>히든 업적 보기</span>
          <ChevronRight size={13} />
        </button>
      </div>

      {/* 곧 달성 & 최근 달성 2열 하이라이트 */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-gray-200/90 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-gray-800/30">
          <GroupHeading
            title="곧 달성"
            icon={<Flame size={14} className="text-orange-500 dark:text-orange-400" />}
          />
          {upcoming.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
              {upcoming.map((achievement) => (
                <AchievementCard
                  key={achievement.id}
                  achievement={achievement}
                  stats={stats}
                  unlockedAt={unlocks[achievement.id]}
                  isEquippedTitle={selectedTitleId === achievement.id}
                  onToggleTitle={onToggleTitle}
                />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              진행 중인 업적이 없습니다.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-gray-200/90 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-gray-800/30">
          <GroupHeading
            title="최근 달성"
            icon={<Trophy size={14} className="text-amber-500 dark:text-amber-400" />}
          />
          {recent.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-1">
              {recent.map((achievement) => (
                <AchievementCard
                  key={achievement.id}
                  achievement={achievement}
                  stats={stats}
                  unlockedAt={unlocks[achievement.id]}
                  isEquippedTitle={selectedTitleId === achievement.id}
                  onToggleTitle={onToggleTitle}
                />
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              아직 달성한 업적이 없습니다.
            </p>
          )}
        </section>
      </div>

      {/* 9개 분야별 카드 (3×3) */}
      <section>
        <GroupHeading
          title="분야별 현황"
          done={
            ACHIEVEMENT_CATEGORIES.filter((c) => {
              const list = ACHIEVEMENTS.filter((a) => a.category === c.id)
              return list.length > 0 && countUnlocked(list, unlocks) === list.length
            }).length
          }
          total={ACHIEVEMENT_CATEGORIES.length}
        />
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENT_CATEGORIES.map((category) => {
            const list = ACHIEVEMENTS.filter((achievement) => achievement.category === category.id)
            const done = countUnlocked(list, unlocks)
            const ratio = list.length > 0 ? done / list.length : 0
            const complete = list.length > 0 && done === list.length
            const { icon: Icon, tone } = CATEGORY_ICONS[category.id]
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => onSelect(category.id)}
                className="group rounded-xl border border-gray-200 bg-white p-3 text-left transition hover:border-gray-400 hover:bg-gray-50/70 cursor-pointer dark:border-gray-700/90 dark:bg-gray-900/60 dark:hover:border-gray-500 dark:hover:bg-gray-800/70"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
                    <Icon size={15} className={tone} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {category.name}
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                        {Math.round(ratio * 100)}%
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {category.description}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="flex-1">
                    <ProgressBar
                      ratio={ratio}
                      label={`${category.name} 달성률`}
                      complete={complete}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-400">
                    {done}/{list.length}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

/** 분야 탭 — 묶음별(또는 정렬된) 업적 카드. 보스 분야는 아래에 보스·난이도 도감을 둔다 */
function CategoryView({
  category,
  stats,
  unlocks,
  filter,
  sort,
  selectedTitleId,
  onToggleTitle
}: {
  category: AchievementCategory
  stats: AchievementStats
  unlocks: Unlocks
  filter: AchievementFilter
  sort: AchievementSortMode
  selectedTitleId: string
  onToggleTitle: (achievementId: string) => void
}): React.JSX.Element {
  const list = ACHIEVEMENTS.filter((achievement) => achievement.category === category)
  const cards = list.filter((achievement) => achievement.goal.kind !== 'boss')
  const dex = list.filter((achievement) => achievement.goal.kind === 'boss')
  const filteredCards = cards.filter((achievement) =>
    matchesAchievementFilter(achievement, unlocks, filter)
  )
  const groups = groupByName(cards)
    .map(({ group, items }) => ({
      group,
      items,
      shown: items.filter((achievement) => matchesAchievementFilter(achievement, unlocks, filter))
    }))
    .filter(({ shown }) => shown.length > 0)
  const dexRows =
    filter === 'secret'
      ? []
      : groupByName(dex).filter(({ items }) =>
          items.some((achievement) => matchesAchievementFilter(achievement, unlocks, filter))
        )

  if (filteredCards.length === 0 && dexRows.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
        조건에 맞는 업적이 없습니다.
      </p>
    )
  }

  return (
    <div className="space-y-6">
      {filteredCards.length > 0 &&
        (sort === 'default' ? (
          groups.map(({ group, items, shown }) => (
            <section key={group}>
              <GroupHeading
                title={group}
                done={countUnlocked(items, unlocks)}
                total={items.length}
              />
              <AchievementGrid
                items={shown}
                stats={stats}
                unlocks={unlocks}
                selectedTitleId={selectedTitleId}
                onToggleTitle={onToggleTitle}
              />
            </section>
          ))
        ) : (
          <AchievementGrid
            items={sortAchievements(filteredCards, stats, unlocks, sort)}
            stats={stats}
            unlocks={unlocks}
            selectedTitleId={selectedTitleId}
            onToggleTitle={onToggleTitle}
          />
        ))}
      {dexRows.length > 0 && (
        <section>
          <GroupHeading title="보스 도감" done={countUnlocked(dex, unlocks)} total={dex.length} />
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            {dexRows.map(({ group, items }) => (
              <BossDexRow key={group} name={group} items={items} unlocks={unlocks} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/**
 * 업적 팝업 — 원형 달성률 헤더·검색/필터/정렬·왼쪽 분야 탭(미니 진행 막대)·원클릭 칭호 장착.
 * 대시보드 계정 레벨의 업적 단추와 설정 > 업적 탭에서 연다 (모든 계정 공통)
 */
export default function AchievementModal({
  onClose,
  initialTab = 'summary'
}: {
  onClose: () => void
  initialTab?: AchievementTabId
}): React.JSX.Element {
  const stats = useAchievementStats()
  const { unlocks, selectedTitleId, totalXp, setTitle } = useProgressStore(
    useShallow((state) => ({
      unlocks: state.progress.achievements,
      selectedTitleId: state.progress.selectedTitleId,
      totalXp: effectiveTotalXp(state.progress),
      setTitle: state.setTitle
    }))
  )
  const [tab, setTab] = useState<AchievementTabId>(initialTab)
  const [filter, setFilter] = useState<AchievementFilter>('all')
  const [sort, setSort] = useState<AchievementSortMode>('default')
  const [query, setQuery] = useState('')
  const [titleError, setTitleError] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleToggleTitle = useCallback(
    (achievementId: string) => {
      setTitleError('')
      const nextId = selectedTitleId === achievementId ? '' : achievementId
      void setTitle(nextId).catch((err) => {
        setTitleError(userErrorMessage(err, '칭호를 바꾸지 못했습니다.'))
      })
    },
    [selectedTitleId, setTitle]
  )

  const totals = useMemo(() => {
    const unlocked = ACHIEVEMENTS.filter((achievement) => unlocks[achievement.id])
    const secrets = ACHIEVEMENTS.filter((achievement) => achievement.secret)
    return {
      done: unlocked.length,
      xp: unlocked.reduce((sum, achievement) => sum + achievement.xp, 0),
      secretDone: countUnlocked(secrets, unlocks),
      secretTotal: secrets.length
    }
  }, [unlocks])

  const equippedTitle = selectedTitleId ? findAchievement(selectedTitleId) : undefined
  const equippedTitleTier = equippedTitle ? achievementTier(equippedTitle) : undefined
  const activeCategory = ACHIEVEMENT_CATEGORIES.find((category) => category.id === tab)
  const normalizedQuery = query.trim().toLowerCase()
  const isSearching = normalizedQuery.length > 0

  const searchResults = useMemo(() => {
    if (!isSearching) return []
    const matched = ACHIEVEMENTS.filter(
      (achievement) =>
        matchesAchievementFilter(achievement, unlocks, filter) &&
        matchesAchievementQuery(achievement, unlocks, normalizedQuery)
    )
    return sortAchievements(matched, stats, unlocks, sort)
  }, [isSearching, unlocks, filter, normalizedQuery, stats, sort])

  const tabs: {
    id: AchievementTabId
    name: string
    done?: number
    total?: number
    ratio?: number
  }[] = useMemo(
    () => [
      { id: 'summary', name: '요약' },
      ...ACHIEVEMENT_CATEGORIES.map((category) => {
        const list = ACHIEVEMENTS.filter((achievement) => achievement.category === category.id)
        const done = countUnlocked(list, unlocks)
        return {
          id: category.id,
          name: category.name,
          done,
          total: list.length,
          ratio: list.length > 0 ? done / list.length : 0
        }
      })
    ],
    [unlocks]
  )

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="achievement-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="flex h-[86vh] w-full max-w-5xl 3xl:max-w-7xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
      >
        {/* 헤더: 중립 바탕 위 원형 달성률 링·통계·장착 칭호·다음 프로필 배경 */}
        <div className="flex shrink-0 items-center gap-4 border-b border-gray-200 bg-white px-5 py-3.5 dark:border-gray-800 dark:bg-gray-900">
          <CompletionRing ratio={totals.done / ACHIEVEMENTS.length} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h3
                id="achievement-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                업적 도감
              </h3>
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {totals.done} / {ACHIEVEMENTS.length}
                </span>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span>+{totals.xp.toLocaleString()} XP</span>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span>
                  히든 {totals.secretDone} / {totals.secretTotal}
                </span>
              </p>
            </div>
            {equippedTitle && equippedTitleTier && (
              <div className="mt-1.5 flex items-center">
                <span
                  data-title-tier={equippedTitleTier}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold ring-1 ring-gray-200 dark:bg-gray-800 dark:ring-gray-700"
                >
                  <Award size={12} className={TIER_STYLES[equippedTitleTier].iconTone} />
                  <span
                    className={cx('max-w-52 truncate', TIER_STYLES[equippedTitleTier].titleText)}
                  >
                    {equippedTitle.name}
                  </span>
                  <button
                    type="button"
                    aria-label="칭호 해제"
                    onClick={() => handleToggleTitle(equippedTitle.id)}
                    className="rounded-full p-0.5 text-slate-500 hover:bg-gray-200 hover:text-slate-800 cursor-pointer dark:text-slate-400 dark:hover:bg-gray-700 dark:hover:text-slate-100"
                  >
                    <X size={10} />
                  </button>
                </span>
              </div>
            )}
          </div>
          <NextSkinRewards achievementCount={totals.done} totalXp={totalXp} />
          <IconButton
            icon={X}
            size="sm"
            aria-label="닫기"
            onClick={onClose}
            className="self-start"
          />
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* 왼쪽 분야 탭 (미니 진행 막대 포함) */}
          <div
            role="tablist"
            aria-label="업적 분야"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 bg-gray-50/70 p-2 md:w-52 md:flex-col md:overflow-y-auto md:border-r md:border-b-0 dark:border-gray-800 dark:bg-gray-900/90"
          >
            {tabs.map((item) => {
              const visual = item.id === 'summary' ? null : CATEGORY_ICONS[item.id]
              const Icon = visual ? visual.icon : LayoutGrid
              const tone = visual ? visual.tone : 'text-slate-500 dark:text-slate-400'
              const selected = !isSearching && tab === item.id
              const complete = item.total !== undefined && item.done === item.total
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`achievement-tab-${item.id}`}
                  aria-selected={selected}
                  onClick={() => {
                    setQuery('')
                    if (
                      item.id === 'summary' ||
                      (filter === 'secret' &&
                        !ACHIEVEMENTS.some((a) => a.category === item.id && a.secret))
                    ) {
                      setFilter('all')
                    }
                    setTab(item.id)
                  }}
                  className={cx(
                    'flex shrink-0 flex-col gap-1 whitespace-nowrap rounded-xl px-2.5 py-2 text-left transition cursor-pointer',
                    selected
                      ? 'bg-white text-slate-900 shadow-2xs ring-1 ring-gray-300 dark:bg-gray-800 dark:text-white dark:ring-gray-600'
                      : 'text-slate-700 hover:bg-white/80 dark:text-slate-300 dark:hover:bg-gray-800/60'
                  )}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Icon size={15} className={tone} />
                    <span className="flex-1">{item.name}</span>
                    {item.total !== undefined && (
                      <span
                        className={cx(
                          'text-[11px] font-medium tabular-nums',
                          complete
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        )}
                      >
                        {item.done}/{item.total}
                      </span>
                    )}
                  </div>
                  {item.ratio !== undefined && visual && (
                    <div className="hidden h-1 w-full overflow-hidden rounded-full bg-gray-200/80 md:block dark:bg-gray-700/80">
                      <div
                        className={cx(
                          'h-full rounded-full',
                          complete
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-amber-500 dark:bg-amber-400'
                        )}
                        style={{ width: `${item.ratio * 100}%` }}
                      />
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* 오른쪽 본문: 검색·필터 툴바 + 요약/분야/검색 결과 */}
          <div
            role="tabpanel"
            aria-labelledby={`achievement-tab-${tab}`}
            className="flex min-h-0 flex-1 flex-col"
          >
            {/* 검색·필터·정렬 바 */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-gray-200 px-5 py-3 dark:border-gray-800">
              <div className="relative min-w-44 flex-1">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="전체 업적 검색..."
                  aria-label="전체 업적 검색"
                  className="w-full rounded-xl border border-gray-200 bg-gray-50/70 py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-gray-400 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800/80 dark:text-slate-100 dark:focus:border-gray-500"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="검색어 지우기"
                    onClick={() => setQuery('')}
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer dark:hover:text-slate-200"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {(isSearching || activeCategory) && (
                <>
                  <FilterTabs
                    size="sm"
                    options={FILTER_OPTIONS}
                    value={filter}
                    onChange={setFilter}
                    aria-label="달성 여부"
                  />
                  <div className="relative flex items-center">
                    <ArrowUpDown
                      size={12}
                      className="pointer-events-none absolute left-2 text-slate-400"
                    />
                    <select
                      aria-label="정렬 기준"
                      value={sort}
                      onChange={(event) => setSort(event.target.value as AchievementSortMode)}
                      className="rounded-lg border border-gray-200 bg-white py-1 pr-2 pl-6 text-xs font-medium text-slate-700 focus:border-gray-400 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-slate-200"
                    >
                      {SORT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>

            {titleError && (
              <p className="border-b border-rose-200 bg-rose-50 px-5 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                {titleError}
              </p>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {isSearching ? (
                <div>
                  <GroupHeading
                    title={`"${query.trim()}" 검색 결과`}
                    done={countUnlocked(searchResults, unlocks)}
                    total={searchResults.length}
                  />
                  {searchResults.length > 0 ? (
                    <AchievementGrid
                      items={searchResults}
                      stats={stats}
                      unlocks={unlocks}
                      selectedTitleId={selectedTitleId}
                      onToggleTitle={handleToggleTitle}
                    />
                  ) : (
                    <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                      검색 결과가 없습니다.
                    </p>
                  )}
                </div>
              ) : activeCategory ? (
                <>
                  <div className="mb-4 flex items-center gap-2.5">
                    {(() => {
                      const { icon: Icon, tone } = CATEGORY_ICONS[activeCategory.id]
                      return (
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
                          <Icon size={16} className={tone} />
                        </span>
                      )
                    })()}
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {activeCategory.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {activeCategory.description}
                      </p>
                    </div>
                  </div>
                  <CategoryView
                    category={activeCategory.id}
                    stats={stats}
                    unlocks={unlocks}
                    filter={filter}
                    sort={sort}
                    selectedTitleId={selectedTitleId}
                    onToggleTitle={handleToggleTitle}
                  />
                </>
              ) : (
                <SummaryView
                  stats={stats}
                  unlocks={unlocks}
                  selectedTitleId={selectedTitleId}
                  secretDone={totals.secretDone}
                  secretTotal={totals.secretTotal}
                  onSelect={(categoryId) => {
                    setFilter('all')
                    setTab(categoryId)
                  }}
                  onOpenSecrets={() => {
                    setFilter('secret')
                    setTab('fun')
                  }}
                  onToggleTitle={handleToggleTitle}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
