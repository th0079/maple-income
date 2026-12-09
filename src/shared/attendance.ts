import { addDaysToDateStr, getWeekKeyFromIso } from './kstTime'
import {
  EMPTY_QUEST_STATE,
  applyQuestAction,
  parseQuestState,
  type QuestAction,
  type QuestState
} from './quests'
import {
  applyAchievementUnlocks,
  canSelectTitle,
  migrateAchievementId,
  parseAchievementUnlocks
} from './achievements'
import { isPillSkinUnlocked, unlockedAchievementCount, type PillSkinProgress } from './profileSkins'

/**
 * 출석 · 레벨 · 펫 (모든 계정이 함께 쓰는 통합 프로필, userData/profiles.json의 progress).
 * - 하루(KST 자정 기준) 처음 앱을 켜면 출석. 기본 40 XP + 연속 출석 보너스(연속 2일째부터 하루 +8, 최대 +80)
 * - 하루라도 빠지면 연속 일수는 1일부터 다시 센다
 * - 주간 출석 보너스: 한 주(목요일 00:00 KST 초기화)에 3일째·5일째 출석하면 +80 XP씩 더 준다
 *   (주말마다 연속이 끊기는 평일 사용자도 꾸준히 오르게)
 * - 퀘스트(@shared/quests)·업적(@shared/achievements)으로도 경험치를 받는다
 * - 누적 경험치로 레벨을 정하고, 레벨에 따라 펫이 해금된다
 * Main(저장)과 Renderer(표시)가 같은 계산을 쓰도록 순수 함수만 둔다.
 */

export interface UserProgress {
  /** 누적 경험치 */
  totalXp: number
  /** 지금 연속 출석 일수 (마지막 출석일까지) */
  streak: number
  /** 가장 길었던 연속 출석 일수 */
  bestStreak: number
  /** 누적 출석 일수 */
  attendanceDays: number
  /** 마지막 출석 날짜 (KST YYYY-MM-DD), 아직 없으면 '' */
  lastAttendanceDate: string
  /** 마지막 출석이 속한 주 (그 주 목요일 KST YYYY-MM-DD), 아직 없으면 '' */
  attendanceWeekKey: string
  /** 그 주에 출석한 일수 */
  weekAttendanceDays: number
  /** 대시보드에 펫을 보여 줄지 */
  petEnabled: boolean
  /** 대시보드 그래프를 마을로 그릴지 (끄면 원래 흰색 그래프) */
  townEnabled: boolean
  /** 고른 펫 id ('' 이거나 아직 해금하지 않았으면 해금한 펫 중 가장 높은 레벨 펫) */
  selectedPetId: string
  /** 고른 마을 id ('' 이거나 아직 해금하지 않았으면 해금한 마을 중 가장 높은 레벨 마을) */
  selectedTownId: string
  /** 일일·주간 퀘스트 (@shared/quests) */
  quests: QuestState
  /** 달성한 업적 id → 달성 시각 ISO (@shared/achievements) */
  achievements: Record<string, string>
  /** 칭호로 고른 업적 id ('' 이면 칭호 없음) */
  selectedTitleId: string
  /** 고른 프로필 배경 id ('' 이거나 잠겨 있으면 열린 배경 중 가장 높은 단계, @shared/profileSkins) */
  selectedPillSkinId: string
  /**
   * 관리자 등급. 켜는 화면 없이 profiles.json에서만 바꾸고 화면에도 등급을 따로 표시하지 않는다.
   * 켜면 계정 레벨을 최고 레벨로 보고 펫·마을·배경을 모두 연다 (쌓인 경험치 기록은 그대로)
   */
  admin: boolean
}

export interface AttendanceCheckInResult {
  progress: UserProgress
  /** 이번 요청으로 오늘 출석했는지 (이미 출석했거나 가상 시간이면 false) */
  checkedIn: boolean
  /** 이번 출석으로 얻은 경험치 (주간 출석 보너스 포함) */
  gainedXp: number
  /** 그중 주간 출석 보너스 (없으면 0) */
  weeklyBonusXp: number
}

/** 퀘스트를 끝내거나 업적을 달성해 경험치를 받은 결과 */
export interface ProgressRewardResult {
  progress: UserProgress
  /** 이번에 끝낸 퀘스트 또는 새로 달성한 업적 id (없으면 빈 배열이고 progress도 그대로) */
  ids: string[]
  gainedXp: number
}

/** 펫·마을 표시 여부, 고른 펫·마을 */
export type PetPreferencePatch = Partial<
  Pick<UserProgress, 'petEnabled' | 'townEnabled' | 'selectedPetId' | 'selectedTownId'>
>

export const ATTENDANCE_BASE_XP = 40
export const STREAK_BONUS_PER_DAY = 8
export const STREAK_BONUS_MAX = 80
export const MAX_LEVEL = 99
/** 한 주에 이 일수째 출석하면 주는 보너스 경험치 */
export const WEEKLY_ATTENDANCE_BONUS: readonly { days: number; xp: number }[] = [
  { days: 3, xp: 80 },
  { days: 5, xp: 80 }
]

export const EMPTY_PROGRESS: UserProgress = {
  totalXp: 0,
  streak: 0,
  bestStreak: 0,
  attendanceDays: 0,
  lastAttendanceDate: '',
  attendanceWeekKey: '',
  weekAttendanceDays: 0,
  petEnabled: true,
  townEnabled: true,
  selectedPetId: '',
  selectedTownId: '',
  quests: EMPTY_QUEST_STATE,
  achievements: {},
  selectedTitleId: '',
  selectedPillSkinId: '',
  admin: false
}

/** 연속 streak일째 출석에서 얻는 경험치 */
export function attendanceXp(streak: number): number {
  const bonus = Math.min(Math.max(0, streak - 1) * STREAK_BONUS_PER_DAY, STREAK_BONUS_MAX)
  return ATTENDANCE_BASE_XP + bonus
}

/**
 * 오늘(KST YYYY-MM-DD) 출석을 반영한다. 이미 오늘 출석했거나 마지막 출석일보다 이른 날짜(시계를 되돌린 경우)면 그대로 둔다
 */
export function applyAttendance(progress: UserProgress, today: string): AttendanceCheckInResult {
  const last = progress.lastAttendanceDate
  if (!isDateKey(today) || (last && today <= last)) {
    return { progress, checkedIn: false, gainedXp: 0, weeklyBonusXp: 0 }
  }
  const continues = last !== '' && addDaysToDateStr(last, 1) === today
  const streak = continues ? progress.streak + 1 : 1
  const weekKey = getWeekKeyFromIso(today)
  const weekAttendanceDays =
    progress.attendanceWeekKey === weekKey ? progress.weekAttendanceDays + 1 : 1
  const weeklyBonusXp =
    WEEKLY_ATTENDANCE_BONUS.find((bonus) => bonus.days === weekAttendanceDays)?.xp ?? 0
  const gainedXp = attendanceXp(streak) + weeklyBonusXp
  return {
    progress: {
      ...progress,
      totalXp: progress.totalXp + gainedXp,
      streak,
      bestStreak: Math.max(progress.bestStreak, streak),
      attendanceDays: progress.attendanceDays + 1,
      lastAttendanceDate: today,
      attendanceWeekKey: weekKey,
      weekAttendanceDays
    },
    checkedIn: true,
    gainedXp,
    weeklyBonusXp
  }
}

/**
 * 오늘(KST YYYY-MM-DD) 한 행동으로 끝낸 퀘스트를 반영하고 경험치를 더한다.
 * 끝낸 퀘스트가 없어도 그 날 처음 한 행동이면 주간 일수가 바뀌므로 새 progress를 돌려준다
 */
export function applyQuestActionToProgress(
  progress: UserProgress,
  action: QuestAction,
  today: string
): ProgressRewardResult {
  const result = applyQuestAction(progress.quests, action, today)
  if (result.state === progress.quests) return { progress, ids: [], gainedXp: 0 }
  return {
    progress: {
      ...progress,
      totalXp: progress.totalXp + result.gainedXp,
      quests: result.state
    },
    ids: result.completed.map((quest) => quest.id),
    gainedXp: result.gainedXp
  }
}

/** 업적을 달성으로 기록하고 경험치를 더한다 (없거나 이미 달성한 업적은 건너뛴다) */
export function applyAchievementsToProgress(
  progress: UserProgress,
  ids: readonly string[],
  nowIso: string
): ProgressRewardResult {
  const result = applyAchievementUnlocks(progress.achievements, ids, nowIso)
  if (result.unlocked.length === 0) return { progress, ids: [], gainedXp: 0 }
  return {
    progress: {
      ...progress,
      totalXp: progress.totalXp + result.gainedXp,
      achievements: result.unlocks
    },
    ids: result.unlocked.map((achievement) => achievement.id),
    gainedXp: result.gainedXp
  }
}

/** 칭호를 고른다 ('' 이면 칭호를 뗀다). 달성하지 않은 업적은 고를 수 없다 */
export function applyTitleSelection(progress: UserProgress, titleId: string): UserProgress {
  if (!canSelectTitle(progress.achievements, titleId)) {
    throw new Error('아직 달성하지 않은 업적입니다.')
  }
  return { ...progress, selectedTitleId: titleId }
}

/** 프로필 배경 해금 판정에 쓰는 기록 (달성한 업적 수, 계정 레벨) */
export function pillSkinProgressOf(
  progress: Pick<UserProgress, 'achievements' | 'totalXp' | 'admin'>
): PillSkinProgress {
  return {
    achievements: unlockedAchievementCount(progress.achievements),
    level: accountLevelInfo(progress).level
  }
}

/** 프로필 배경을 고른다 ('' 이면 열린 배경 중 가장 높은 등급을 자동으로). 잠긴 배경은 고를 수 없다 */
export function applyPillSkinSelection(progress: UserProgress, skinId: string): UserProgress {
  if (skinId !== '' && !isPillSkinUnlocked(skinId, pillSkinProgressOf(progress))) {
    throw new Error('아직 열지 않은 배경입니다.')
  }
  return { ...progress, selectedPillSkinId: skinId }
}

/** 오늘이 속한 주에 출석한 일수 (마지막 출석이 지난주 이전이면 0) */
export function currentWeekAttendance(progress: UserProgress, today: string): number {
  if (!isDateKey(today) || !progress.attendanceWeekKey) return 0
  return progress.attendanceWeekKey === getWeekKeyFromIso(today) ? progress.weekAttendanceDays : 0
}

/** 이번 주에 아직 받지 않은 다음 주간 출석 보너스 (다 받았으면 null) */
export function nextWeeklyBonus(weekDays: number): { days: number; xp: number } | null {
  return WEEKLY_ATTENDANCE_BONUS.find((bonus) => bonus.days > weekDays) ?? null
}

/**
 * 오늘 기준으로 보이는 연속 출석 일수. 마지막 출석이 어제보다 오래됐으면 이미 끊긴 것이라 0
 */
export function currentStreak(progress: UserProgress, today: string): number {
  const last = progress.lastAttendanceDate
  if (!last) return 0
  if (last === today || addDaysToDateStr(last, 1) === today) return progress.streak
  return 0
}

/** level에서 다음 레벨로 오르는 데 필요한 경험치 (Lv1→2: 50, 한 레벨마다 +25) */
export function xpToNextLevel(level: number): number {
  return 50 + (level - 1) * 25
}

export interface LevelInfo {
  level: number
  /** 지금 레벨에서 쌓은 경험치 */
  xpIntoLevel: number
  /** 다음 레벨까지 필요한 전체 경험치 (최고 레벨이면 0) */
  xpForNextLevel: number
}

/** level이 막 된 순간의 누적 경험치 (Lv1은 0). 1~MAX_LEVEL로 맞춘다 */
export function totalXpForLevel(level: number): number {
  const target = Math.min(Math.max(1, Math.floor(level)), MAX_LEVEL)
  let total = 0
  for (let current = 1; current < target; current += 1) total += xpToNextLevel(current)
  return total
}

export function getLevelInfo(totalXp: number): LevelInfo {
  let level = 1
  let remaining = Math.max(0, Math.floor(totalXp))
  while (level < MAX_LEVEL && remaining >= xpToNextLevel(level)) {
    remaining -= xpToNextLevel(level)
    level += 1
  }
  if (level >= MAX_LEVEL) return { level: MAX_LEVEL, xpIntoLevel: 0, xpForNextLevel: 0 }
  return { level, xpIntoLevel: remaining, xpForNextLevel: xpToNextLevel(level) }
}

/** 계정 레벨을 정하는 경험치. 관리자 등급이면 최고 레벨 경험치보다 적지 않게 본다 */
export function effectiveTotalXp(progress: Pick<UserProgress, 'totalXp' | 'admin'>): number {
  return progress.admin ? Math.max(progress.totalXp, totalXpForLevel(MAX_LEVEL)) : progress.totalXp
}

/** 계정 레벨 (관리자 등급 반영). 레벨·해금 판정은 getLevelInfo(totalXp) 대신 이것을 쓴다 */
export function accountLevelInfo(progress: Pick<UserProgress, 'totalXp' | 'admin'>): LevelInfo {
  return getLevelInfo(effectiveTotalXp(progress))
}

// ─── 펫 ──────────────────────────────────────────────

export interface PetDefinition {
  id: string
  name: string
  /** 이 레벨이 되면 해금 */
  unlockLevel: number
}

/** 메이플스토리 대표 몬스터. 해금 레벨 순서 (그림은 Renderer의 components/Pet/petArt.tsx) */
/*
 * 해금 레벨 설계 (펫·마을 공통 — 출석·퀘스트·업적 경험치로 레벨이 오른다):
 * - 처음 1주(Lv1~6)는 거의 레벨마다 새 펫·마을을 줘 출석 습관을 붙이고, 뒤로 갈수록 간격을 넓힌다
 *   (매일 출석만 하면 Lv20 약 6주 · Lv35 약 4개월 · Lv50 약 7개월 반, 퀘스트까지 하면 그보다 2배쯤 빠르다)
 * - 마을이 먼저 열리고, 그 마을 몬스터가 다음 레벨들에 이어서 열린다 (새 펫이 제 고향 마을에서 뛰어놀게)
 *   헤네시스(1) 달팽이·슬라임·주황버섯·리본돼지 → 페리온(4) 스텀프 → 커닝시티(7) → 엘리니아(9) 이블아이
 *   → 와일드보어(11, 페리온) → 엘나스(12) 페페·예티 → 스티지(15, 커닝시티)
 *   → 아리안트(16) 모래토끼·카투스 → 루디브리엄(20) 팬더테니·로보토이 → 핑크빈(25)
 *   → 루디브리엄 상위 지역: 아쿠아리움(28) 스쿠버 페페·버블피쉬·피아누스 → 리프레(35) 레드 와이번·블루 켄타우로스·혼테일
 *   → 무릉(43) 도라지·판다(50)
 * - Lv50 뒤(매일 출석만 하면 Lv99 약 2년 반)는 5~10레벨마다 하나씩: 오르비스(55) 루나 픽시 → 마가티아(65) 호문쿨루
 *   → 시간의 신전(75) 추억의 사제 → 주니어 발록(88) → 자쿰(99, 최고 레벨 마지막 보상)
 * - 한 레벨에는 하나씩만 열어 알림·기대감을 나눈다 (Lv1 시작 마을·펫만 예외)
 */
export const PETS: readonly PetDefinition[] = [
  { id: 'snail', name: '달팽이', unlockLevel: 1 },
  { id: 'slime', name: '슬라임', unlockLevel: 2 },
  { id: 'orange-mushroom', name: '주황버섯', unlockLevel: 3 },
  { id: 'ribbon-pig', name: '리본돼지', unlockLevel: 5 },
  { id: 'stump', name: '스텀프', unlockLevel: 6 },
  { id: 'evil-eye', name: '이블아이', unlockLevel: 10 },
  { id: 'wild-boar', name: '와일드보어', unlockLevel: 11 },
  { id: 'pepe', name: '페페', unlockLevel: 13 },
  { id: 'yeti', name: '예티', unlockLevel: 14 },
  { id: 'stirge', name: '스티지', unlockLevel: 15 },
  { id: 'sand-rabbit', name: '모래토끼', unlockLevel: 17 },
  { id: 'cactus', name: '카투스', unlockLevel: 18 },
  { id: 'panda-teddy', name: '팬더테니', unlockLevel: 21 },
  { id: 'robo-toy', name: '로보토이', unlockLevel: 22 },
  { id: 'pink-bean', name: '핑크빈', unlockLevel: 25 },
  { id: 'scuba-pepe', name: '스쿠버 페페', unlockLevel: 29 },
  { id: 'bubble-fish', name: '버블피쉬', unlockLevel: 30 },
  { id: 'pianus', name: '피아누스', unlockLevel: 32 },
  { id: 'red-wyvern', name: '레드 와이번', unlockLevel: 36 },
  { id: 'blue-centaur', name: '블루 켄타우로스', unlockLevel: 38 },
  { id: 'horntail', name: '혼테일', unlockLevel: 40 },
  { id: 'doraji', name: '도라지', unlockLevel: 45 },
  { id: 'panda', name: '판다', unlockLevel: 50 },
  { id: 'lunar-pixie', name: '루나 픽시', unlockLevel: 58 },
  { id: 'homunculus', name: '호문쿨루', unlockLevel: 70 },
  { id: 'memory-monk', name: '추억의 사제', unlockLevel: 80 },
  { id: 'jr-balrog', name: '주니어 발록', unlockLevel: 88 },
  { id: 'zakum', name: '자쿰', unlockLevel: 99 }
]

export function findPet(id: string): PetDefinition | undefined {
  return PETS.find((pet) => pet.id === id)
}

export function isPetUnlocked(id: string, level: number): boolean {
  const pet = findPet(id)
  return !!pet && level >= pet.unlockLevel
}

/** oldLevel보다 높고 newLevel 이하에서 새로 해금된 펫 */
export function petsUnlockedBetween(oldLevel: number, newLevel: number): PetDefinition[] {
  return PETS.filter((pet) => pet.unlockLevel > oldLevel && pet.unlockLevel <= newLevel)
}

/** 대시보드에 보여 줄 펫. 고른 펫이 없거나 잠겨 있으면 해금한 펫 중 가장 높은 레벨 펫 */
export function resolveActivePet(progress: UserProgress): PetDefinition {
  const { level } = accountLevelInfo(progress)
  if (isPetUnlocked(progress.selectedPetId, level)) return findPet(progress.selectedPetId)!
  const unlocked = PETS.filter((pet) => pet.unlockLevel <= level)
  return unlocked[unlocked.length - 1] ?? PETS[0]
}

// ─── 마을 ─────────────────────────────────────────────

/** 펫이 뛰어다니는 그래프 지면의 모습(메이플월드 마을). 레벨이 오르면 바뀐다 (그림은 Renderer의 components/Pet/petTowns.tsx) */
export interface TownDefinition {
  id:
    | 'henesys'
    | 'perion'
    | 'kerning-city'
    | 'ellinia'
    | 'el-nath'
    | 'ariant'
    | 'ludibrium'
    | 'aquarium'
    | 'leafre'
    | 'mu-lung'
    | 'orbis'
    | 'magatia'
    | 'temple-of-time'
  name: string
  /** 이 레벨이 되면 이 마을로 바뀐다 */
  unlockLevel: number
}

export const TOWNS: readonly TownDefinition[] = [
  { id: 'henesys', name: '헤네시스', unlockLevel: 1 },
  { id: 'perion', name: '페리온', unlockLevel: 4 },
  { id: 'kerning-city', name: '커닝시티', unlockLevel: 7 },
  { id: 'ellinia', name: '엘리니아', unlockLevel: 9 },
  { id: 'el-nath', name: '엘나스', unlockLevel: 12 },
  { id: 'ariant', name: '아리안트', unlockLevel: 16 },
  { id: 'ludibrium', name: '루디브리엄', unlockLevel: 20 },
  { id: 'aquarium', name: '아쿠아리움', unlockLevel: 28 },
  { id: 'leafre', name: '리프레', unlockLevel: 35 },
  { id: 'mu-lung', name: '무릉', unlockLevel: 43 },
  { id: 'orbis', name: '오르비스', unlockLevel: 55 },
  { id: 'magatia', name: '마가티아', unlockLevel: 65 },
  { id: 'temple-of-time', name: '시간의 신전', unlockLevel: 75 }
]

/** 지금 레벨의 마을 (해금한 마을 중 가장 높은 레벨) */
export function resolveTown(level: number): TownDefinition {
  const unlocked = TOWNS.filter((town) => town.unlockLevel <= level)
  return unlocked[unlocked.length - 1] ?? TOWNS[0]
}

export function findTown(id: string): TownDefinition | undefined {
  return TOWNS.find((town) => town.id === id)
}

export function isTownUnlocked(id: string, level: number): boolean {
  const town = findTown(id)
  return !!town && level >= town.unlockLevel
}

/** 대시보드에 보여 줄 마을. 고른 마을이 없거나 잠겨 있으면 해금한 마을 중 가장 높은 레벨 마을 */
export function resolveActiveTown(progress: UserProgress): TownDefinition {
  const { level } = accountLevelInfo(progress)
  if (isTownUnlocked(progress.selectedTownId, level)) return findTown(progress.selectedTownId)!
  return resolveTown(level)
}

/** oldLevel보다 높고 newLevel 이하에서 새로 열린 마을 */
export function townsUnlockedBetween(oldLevel: number, newLevel: number): TownDefinition[] {
  return TOWNS.filter((town) => town.unlockLevel > oldLevel && town.unlockLevel <= newLevel)
}

// ─── 레벨 변화 ─────────────────────────────────────────

/**
 * 레벨이 바뀌어 새로 열리거나(오름) 다시 잠긴(내림) 펫·마을. 같은 레벨이면 둘 다 빈 배열
 */
export function describeLevelChange(
  oldLevel: number,
  newLevel: number
): { pets: PetDefinition[]; towns: TownDefinition[] } {
  const low = Math.min(oldLevel, newLevel)
  const high = Math.max(oldLevel, newLevel)
  return { pets: petsUnlockedBetween(low, high), towns: townsUnlockedBetween(low, high) }
}

// ─── 저장 값 검사 ─────────────────────────────────────

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_PATTERN.test(value)
}

function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

/** 파일에서 읽은 값을 저장할 수 있는 모양으로 맞춘다 (잘못된 항목은 기본값) */
export function parseUserProgress(value: unknown): UserProgress {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const streak = nonNegativeInt(record.streak)
  const totalXp = nonNegativeInt(record.totalXp)
  const achievements = parseAchievementUnlocks(record.achievements)
  const admin = record.admin === true
  const selectedTitleId =
    typeof record.selectedTitleId === 'string' ? migrateAchievementId(record.selectedTitleId) : ''
  return {
    totalXp,
    streak,
    bestStreak: Math.max(streak, nonNegativeInt(record.bestStreak)),
    attendanceDays: nonNegativeInt(record.attendanceDays),
    lastAttendanceDate: isDateKey(record.lastAttendanceDate) ? record.lastAttendanceDate : '',
    attendanceWeekKey: isDateKey(record.attendanceWeekKey) ? record.attendanceWeekKey : '',
    weekAttendanceDays: Math.min(7, nonNegativeInt(record.weekAttendanceDays)),
    petEnabled: typeof record.petEnabled === 'boolean' ? record.petEnabled : true,
    townEnabled: typeof record.townEnabled === 'boolean' ? record.townEnabled : true,
    selectedPetId:
      typeof record.selectedPetId === 'string' && findPet(record.selectedPetId)
        ? record.selectedPetId
        : '',
    selectedTownId:
      typeof record.selectedTownId === 'string' && findTown(record.selectedTownId)
        ? record.selectedTownId
        : '',
    quests: parseQuestState(record.quests),
    achievements,
    selectedTitleId: canSelectTitle(achievements, selectedTitleId) ? selectedTitleId : '',
    selectedPillSkinId:
      typeof record.selectedPillSkinId === 'string' &&
      isPillSkinUnlocked(
        record.selectedPillSkinId,
        pillSkinProgressOf({ achievements, totalXp, admin })
      )
        ? record.selectedPillSkinId
        : '',
    admin
  }
}

/** 펫·마을 설정을 바꾼다. 없거나 아직 해금하지 않은 펫·마을은 고를 수 없다 */
export function applyPetPreference(
  progress: UserProgress,
  patch: PetPreferencePatch
): UserProgress {
  const next = { ...progress }
  if (typeof patch.petEnabled === 'boolean') next.petEnabled = patch.petEnabled
  if (typeof patch.townEnabled === 'boolean') next.townEnabled = patch.townEnabled
  if (patch.selectedPetId !== undefined) {
    const { level } = accountLevelInfo(progress)
    if (!isPetUnlocked(patch.selectedPetId, level)) {
      throw new Error('아직 해금하지 않은 펫입니다.')
    }
    next.selectedPetId = patch.selectedPetId
  }
  if (patch.selectedTownId !== undefined) {
    const { level } = accountLevelInfo(progress)
    if (!isTownUnlocked(patch.selectedTownId, level)) {
      throw new Error('아직 해금하지 않은 마을입니다.')
    }
    next.selectedTownId = patch.selectedTownId
  }
  return next
}
