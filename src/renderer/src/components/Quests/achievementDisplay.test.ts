import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENT_CATEGORIES,
  collectAchievementStats,
  findAchievement
} from '@shared/achievements'
import {
  CATEGORY_ICONS,
  achievementTier,
  formatGoalValue,
  matchesAchievementFilter,
  matchesAchievementQuery,
  sortAchievements
} from './achievementDisplay'

const SAMPLE_STATS = collectAchievementStats({
  attendanceDays: 10,
  bestStreak: 10,
  questFullDays: 0,
  questCompleted: 0,
  accountLevel: 1,
  characters: [],
  incomeHistory: [],
  dropRecords: [],
  dropItems: [],
  ledgerEntries: [],
  potionSessionEntries: []
})

describe('업적 진행도 문구', () => {
  it('기록 종류에 맞는 단위로 적는다', () => {
    expect(formatGoalValue(findAchievement('streak-30')!, 12)).toBe('12일')
    expect(formatGoalValue(findAchievement('crystal-10000000000')!, 3_2000_0000)).toBe('3.2억')
    expect(formatGoalValue(findAchievement('hunt-time-600')!, 125)).toBe('2시간')
    expect(formatGoalValue(findAchievement('level-290')!, 285)).toBe('Lv.285')
    expect(formatGoalValue(findAchievement('boss-kinds-10')!, 4)).toBe('4종')
    expect(formatGoalValue(findAchievement('collection-pitch-5')!, 2)).toBe('2종')
    expect(formatGoalValue(findAchievement('boss-clears-1000')!, 1234)).toBe('1,234회')
    expect(formatGoalValue(findAchievement('fun-cp-1eok')!, 9500)).toBe('9,500')
    expect(formatGoalValue(findAchievement('fun-cp-1eok')!, 5000_0000)).toBe('5,000만')
    expect(formatGoalValue(findAchievement('fun-cp-3eok')!, 1_2345_6789)).toBe('1.23억')
    expect(formatGoalValue(findAchievement('fun-equip-title-1')!, 0)).toBe('미달성')
    expect(formatGoalValue(findAchievement('fun-equip-title-1')!, 1)).toBe('달성')
  })

  it('모든 업적 분야의 아이콘·색상 스타일이 정의되어 있다', () => {
    for (const category of ACHIEVEMENT_CATEGORIES) {
      expect(CATEGORY_ICONS[category.id]).toBeDefined()
      expect(CATEGORY_ICONS[category.id].tone).toBeTruthy()
    }
  })

  it('업적 등급을 히든 우선·경험치 기준으로 분류한다', () => {
    expect(achievementTier(findAchievement('fun-thu-openrun-1')!)).toBe('secret')
    expect(achievementTier(findAchievement('streak-365')!)).toBe('legendary')
    expect(achievementTier(findAchievement('streak-50')!)).toBe('epic')
    expect(achievementTier(findAchievement('streak-14')!)).toBe('rare')
    expect(achievementTier(findAchievement('attendance-1')!)).toBe('common')
  })
})

describe('업적 검색·필터·정렬', () => {
  const secretOpenRun = findAchievement('fun-thu-openrun-1')!
  const secretLastMin = findAchievement('fun-wed-lastmin-1')!
  const streak14 = findAchievement('streak-14')!
  const streak30 = findAchievement('streak-30')!
  const attendance1 = findAchievement('attendance-1')!
  const unlocks = {
    [secretOpenRun.id]: '2026-10-02T00:00:00.000Z',
    [attendance1.id]: '2026-10-01T00:00:00.000Z'
  }

  it('필터: 전체·달성·미달성·히든을 정확히 가른다', () => {
    expect(matchesAchievementFilter(secretOpenRun, unlocks, 'unlocked')).toBe(true)
    expect(matchesAchievementFilter(secretLastMin, unlocks, 'unlocked')).toBe(false)
    expect(matchesAchievementFilter(secretLastMin, unlocks, 'locked')).toBe(true)
    expect(matchesAchievementFilter(secretOpenRun, unlocks, 'secret')).toBe(true)
    expect(matchesAchievementFilter(secretLastMin, unlocks, 'secret')).toBe(true)
    expect(matchesAchievementFilter(streak14, unlocks, 'secret')).toBe(false)
  })

  it('검색: 미달성 히든은 이름·조건을 숨겨 스포일러를 막고, "히든"은 달성·미달성 모두 찾는다', () => {
    // 미달성 히든은 이름('막차')으로 검색되지 않고 힌트('수요일')·묶음·'히든'으로만 검색된다
    expect(matchesAchievementQuery(secretLastMin, unlocks, '막차')).toBe(false)
    expect(matchesAchievementQuery(secretLastMin, unlocks, '수요일')).toBe(true)
    expect(matchesAchievementQuery(secretLastMin, unlocks, '히든')).toBe(true)

    // 달성한 히든은 이름('오픈런')과 '히든' 모두 검색된다
    expect(matchesAchievementQuery(secretOpenRun, unlocks, '오픈런')).toBe(true)
    expect(matchesAchievementQuery(secretOpenRun, unlocks, '히든')).toBe(true)

    // 일반 업적은 '히든'으로 검색되지 않는다
    expect(matchesAchievementQuery(streak14, unlocks, '히든')).toBe(false)
    expect(matchesAchievementQuery(streak14, unlocks, '2주 개근')).toBe(true)
  })

  it('정렬: 진행률순은 미달성 히든을 진행률 노출 없이 뒤로 보내고, 최근 달성순·경험치순을 지킨다', () => {
    const list = [attendance1, secretLastMin, streak30, streak14, secretOpenRun]

    // 진행률순: 미달성 일반(streak14: 10/14 > streak30: 10/30) → 미달성 히든(-1) → 달성 완료
    const byProgress = sortAchievements(list, SAMPLE_STATS, unlocks, 'progress').map((a) => a.id)
    expect(byProgress.slice(0, 3)).toEqual([streak14.id, streak30.id, secretLastMin.id])
    expect(new Set(byProgress.slice(3))).toEqual(new Set([attendance1.id, secretOpenRun.id]))

    // 최근 달성순: 최신 달성 시각 우선
    const byRecent = sortAchievements(list, SAMPLE_STATS, unlocks, 'recent').map((a) => a.id)
    expect(byRecent.slice(0, 2)).toEqual([secretOpenRun.id, attendance1.id])

    // 경험치순: 높은 XP 우선
    const byXp = sortAchievements(list, SAMPLE_STATS, unlocks, 'xp').map((a) => a.xp)
    expect(byXp).toEqual([...byXp].sort((a, b) => b - a))
  })
})
