// 업적 화면(설정 요약·업적 팝업·업적 카드)이 함께 쓰는 아이콘·등급 스타일·진행도 문구·검색/필터/정렬
import {
  CalendarCheck,
  Coins,
  Crosshair,
  Gem,
  ListChecks,
  Sparkles,
  Star,
  Swords,
  Users,
  type LucideIcon
} from 'lucide-react'
import {
  STAT_UNITS,
  achievementRatio,
  type AchievementCategory,
  type AchievementDefinition,
  type AchievementStats
} from '@shared/achievements'
import { formatMeso } from '../../utils/incomeCalculator'

export interface CategoryVisual {
  icon: LucideIcon
  tone: string
}

/** 업적 분야 아이콘과 절제된 단색 포인트 (설정 요약·업적 팝업 공통) */
export const CATEGORY_ICONS: Record<AchievementCategory, CategoryVisual> = {
  attendance: { icon: CalendarCheck, tone: 'text-emerald-600 dark:text-emerald-400' },
  level: { icon: Star, tone: 'text-amber-600 dark:text-amber-400' },
  quest: { icon: ListChecks, tone: 'text-sky-600 dark:text-sky-400' },
  boss: { icon: Swords, tone: 'text-rose-600 dark:text-rose-400' },
  item: { icon: Gem, tone: 'text-violet-600 dark:text-violet-400' },
  income: { icon: Coins, tone: 'text-amber-600 dark:text-amber-400' },
  hunting: { icon: Crosshair, tone: 'text-orange-600 dark:text-orange-400' },
  record: { icon: Users, tone: 'text-cyan-600 dark:text-cyan-400' },
  fun: { icon: Sparkles, tone: 'text-violet-600 dark:text-violet-400' }
}

export type AchievementTier = 'secret' | 'legendary' | 'epic' | 'rare' | 'common'

export interface TierStyle {
  label: string | null
  /** 달성 카드 왼쪽 얇은 포인트 바 */
  accentBar: string
  /** 달성 카드·칭호 아이콘 색 (중립 타일 위에 단색으로만 표시) */
  iconTone: string
  /** 등급 배지 (중립 바탕 위 읽기 쉬운 포인트 글자) */
  badge: string
  /** 프로필·칭호 배지에 표시되는 업적(칭호) 글자색 */
  titleText: string
}

export const TIER_STYLES: Record<AchievementTier, TierStyle> = {
  secret: {
    label: '히든',
    accentBar: 'bg-fuchsia-500 dark:bg-fuchsia-400',
    iconTone: 'text-fuchsia-600 dark:text-fuchsia-400',
    badge: 'bg-gray-100 text-fuchsia-700 dark:bg-gray-700/80 dark:text-fuchsia-300',
    titleText: 'text-fuchsia-700 dark:text-fuchsia-400'
  },
  legendary: {
    label: '전설',
    accentBar: 'bg-amber-500 dark:bg-amber-400',
    iconTone: 'text-amber-600 dark:text-amber-400',
    badge: 'bg-gray-100 text-amber-800 dark:bg-gray-700/80 dark:text-amber-300',
    titleText: 'text-amber-700 dark:text-amber-400'
  },
  epic: {
    label: '영웅',
    accentBar: 'bg-violet-500 dark:bg-violet-400',
    iconTone: 'text-violet-600 dark:text-violet-400',
    badge: 'bg-gray-100 text-violet-700 dark:bg-gray-700/80 dark:text-violet-300',
    titleText: 'text-violet-700 dark:text-violet-400'
  },
  rare: {
    label: '희귀',
    accentBar: 'bg-sky-500 dark:bg-sky-400',
    iconTone: 'text-sky-600 dark:text-sky-400',
    badge: 'bg-gray-100 text-sky-700 dark:bg-gray-700/80 dark:text-sky-300',
    titleText: 'text-sky-700 dark:text-sky-400'
  },
  common: {
    label: null,
    accentBar: 'bg-slate-400 dark:bg-slate-500',
    iconTone: 'text-slate-600 dark:text-slate-300',
    badge: '',
    titleText: 'text-slate-700 dark:text-slate-200'
  }
}

/** 업적의 시각 등급 (히든 우선, 나머지는 경험치 기준) */
export function achievementTier(achievement: AchievementDefinition): AchievementTier {
  if (achievement.secret) return 'secret'
  if (achievement.xp >= 160) return 'legendary'
  if (achievement.xp >= 80) return 'epic'
  if (achievement.xp >= 40) return 'rare'
  return 'common'
}

export type AchievementFilter = 'all' | 'unlocked' | 'locked' | 'secret'
export type AchievementSortMode = 'default' | 'progress' | 'xp' | 'recent'
type Unlocks = Readonly<Record<string, string>>

export function matchesAchievementFilter(
  achievement: AchievementDefinition,
  unlocks: Unlocks,
  filter: AchievementFilter
): boolean {
  if (filter === 'all') return true
  if (filter === 'secret') return !!achievement.secret
  return filter === 'unlocked' ? !!unlocks[achievement.id] : !unlocks[achievement.id]
}

/**
 * 전체 업적 검색 일치 여부.
 * 미달성 히든 업적은 이름·정확한 조건을 검색 대상에서 빼서 스포일러를 막고,
 * 달성·미달성 히든 업적 모두 "히든" 키워드로 찾을 수 있게 한다
 */
export function matchesAchievementQuery(
  achievement: AchievementDefinition,
  unlocks: Unlocks,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return true
  const unlocked = !!unlocks[achievement.id]
  const secretKeywordMatch = !!achievement.secret && '히든'.includes(normalizedQuery)
  if (achievement.secret && !unlocked) {
    return (
      secretKeywordMatch ||
      achievement.group.toLowerCase().includes(normalizedQuery) ||
      (achievement.hint?.toLowerCase().includes(normalizedQuery) ?? false)
    )
  }
  return (
    secretKeywordMatch ||
    achievement.name.toLowerCase().includes(normalizedQuery) ||
    achievement.description.toLowerCase().includes(normalizedQuery) ||
    achievement.group.toLowerCase().includes(normalizedQuery)
  )
}

export function sortAchievements(
  list: readonly AchievementDefinition[],
  stats: AchievementStats,
  unlocks: Unlocks,
  sort: AchievementSortMode
): AchievementDefinition[] {
  const items = [...list]
  if (sort === 'default') return items
  if (sort === 'xp') {
    return items.sort((a, b) => b.xp - a.xp)
  }
  if (sort === 'recent') {
    return items.sort((a, b) => {
      const aTime = unlocks[a.id] ?? ''
      const bTime = unlocks[b.id] ?? ''
      if (aTime !== bTime) return bTime.localeCompare(aTime)
      return b.xp - a.xp
    })
  }
  // progress: 미달성 중 진행률이 높은 것 우선(미달성 히든은 진행률 스포일러를 막기 위해 -1), 그다음 달성 완료
  return items.sort((a, b) => {
    const aDone = unlocks[a.id] ? 1 : 0
    const bDone = unlocks[b.id] ? 1 : 0
    if (aDone !== bDone) return aDone - bDone
    const aRatio = a.secret && !aDone ? -1 : achievementRatio(a, stats)
    const bRatio = b.secret && !bDone ? -1 : achievementRatio(b, stats)
    return bRatio - aRatio
  })
}

const UNIT_SUFFIX = {
  day: '일',
  week: '주',
  times: '회',
  count: '개',
  kind: '종',
  person: '명',
  world: '곳'
} as const

/** 업적 진행도 숫자를 기록 종류에 맞는 단위로 적는다 */
export function formatGoalValue(achievement: AchievementDefinition, value: number): string {
  const { goal } = achievement
  if (goal.kind === 'collection') return `${value}종`
  if (goal.kind !== 'count') return value > 0 ? '달성' : '미달성'
  const unit = STAT_UNITS[goal.stat]
  if (unit === 'flag') return value > 0 ? '달성' : '미달성'
  if (unit === 'meso' || unit === 'power') return formatMeso(value)
  if (unit === 'minute') return `${Math.floor(value / 60).toLocaleString()}시간`
  if (unit === 'level') return value > 0 ? `Lv.${value}` : '-'
  return `${value.toLocaleString()}${UNIT_SUFFIX[unit]}`
}

export function formatUnlockedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })
}
