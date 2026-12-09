import { create } from 'zustand'
import {
  EMPTY_PROGRESS,
  describeLevelChange,
  accountLevelInfo,
  type AttendanceCheckInResult,
  type PetPreferencePatch,
  type ProgressRewardResult,
  type UserProgress
} from '@shared/attendance'
import { findQuest, isQuestActionDone, questsDoneSince, type QuestAction } from '@shared/quests'
import { findAchievement } from '@shared/achievements'
import { pillSkinsUnlockedBetween, unlockedAchievementCount } from '@shared/profileSkins'
import { profileApi } from '../services/bridge'
import { toKstDateStr } from '../utils/resetTracker'
import { useNoticeStore } from './noticeStore'

/**
 * 출석·레벨·펫 (모든 계정이 함께 쓰는 통합 프로필 — Main의 profiles.json이 주인이다).
 * 출석 판정(하루 한 번, KST 자정 기준)은 Main이 해서 여러 창이 동시에 불러도 한 번만 센다.
 */
interface ProgressState {
  progress: UserProgress
  loaded: boolean
  load: () => Promise<void>
  checkIn: () => Promise<AttendanceCheckInResult>
  setPetPreference: (patch: PetPreferencePatch) => Promise<void>
  completeQuest: (action: QuestAction) => Promise<ProgressRewardResult>
  unlockAchievements: (ids: string[]) => Promise<ProgressRewardResult>
  setTitle: (titleId: string) => Promise<void>
  setPillSkin: (skinId: string) => Promise<void>
  /** 개발 모드 테스트: 출석 레벨을 바꾸고, 열리거나 잠긴 펫·마을을 알린다 */
  setLevelForTest: (level: number) => Promise<void>
  /** 개발 모드 테스트: 업적을 모두 달성하거나 모두 지우고, 열리거나 잠긴 프로필 배경을 알린다 */
  setAchievementsForTest: (mode: 'all' | 'none') => Promise<void>
  /** 개발 모드 테스트: 테스트 전 실제 기록으로 되돌린다 */
  restoreForTest: () => Promise<boolean>
}

export const useProgressStore = create<ProgressState>((set, get) => ({
  progress: EMPTY_PROGRESS,
  loaded: false,

  load: async () => {
    const progress = await profileApi.getUserProgress()
    set({ progress, loaded: true })
  },

  checkIn: async () => {
    const result = await profileApi.checkInAttendance()
    set({ progress: result.progress, loaded: true })
    return result
  },

  setPetPreference: async (patch) => {
    const progress = await profileApi.setPetPreference(patch)
    set({ progress })
  },

  completeQuest: async (action) => {
    const result = await profileApi.completeQuest(action)
    set({ progress: result.progress, loaded: true })
    return result
  },

  unlockAchievements: async (ids) => {
    const result = await profileApi.unlockAchievements(ids)
    // 새로 달성한 것이 없으면(가상 시간 등) 그대로 둔다 — 같은 기록을 새 객체로 바꾸면
    // 업적 판정(AchievementTracker)이 다시 돌아 같은 요청을 되풀이한다
    if (result.ids.length > 0) set({ progress: result.progress, loaded: true })
    return result
  },

  setTitle: async (titleId) => {
    const progress = await profileApi.setTitle(titleId)
    set({ progress })
  },

  setPillSkin: async (skinId) => {
    const progress = await profileApi.setPillSkin(skinId)
    set({ progress })
  },

  setLevelForTest: async (level) => {
    const previousLevel = accountLevelInfo(get().progress).level
    const progress = await profileApi.testSetProgressLevel(level)
    set({ progress, loaded: true })
    const message = levelChangeMessage(previousLevel, accountLevelInfo(progress).level)
    if (message) useNoticeStore.getState().pushNotice(`[테스트] ${message}`, 'info')
  },

  setAchievementsForTest: async (mode) => {
    const previousCount = unlockedAchievementCount(get().progress.achievements)
    const progress = await profileApi.testSetAchievements(mode)
    set({ progress, loaded: true })
    const count = unlockedAchievementCount(progress.achievements)
    const skins = pillSkinsUnlockedBetween(
      'achievements',
      Math.min(previousCount, count),
      Math.max(previousCount, count)
    )
    const names = skins.map((skin) => skin.name).join(', ')
    const message =
      mode === 'all'
        ? `[테스트] 업적 ${count}개 모두 달성${names ? ` · 새 프로필 배경 해금: ${names}` : ''}`
        : `[테스트] 업적을 모두 지웠습니다${names ? ` · 다시 잠긴 프로필 배경: ${names}` : ''}`
    useNoticeStore.getState().pushNotice(message, 'info')
  },

  restoreForTest: async () => {
    const { progress, restored } = await profileApi.testRestoreProgress()
    set({ progress, loaded: true })
    return restored
  }
}))

/** 레벨이 바뀐 결과 문구 (같으면 빈 문자열). 오르면 새로 열린, 내리면 다시 잠긴 펫·마을·프로필 배경을 함께 적는다 */
export function levelChangeMessage(previousLevel: number, level: number): string {
  if (level === previousLevel) return ''
  const { pets, towns } = describeLevelChange(previousLevel, level)
  const skins = pillSkinsUnlockedBetween(
    'level',
    Math.min(previousLevel, level),
    Math.max(previousLevel, level)
  )
  const names = (items: { name: string }[]): string => items.map((item) => item.name).join(', ')
  if (level > previousLevel) {
    const petText = pets.length > 0 ? ` · 새 펫 해금: ${names(pets)}` : ''
    const townText = towns.length > 0 ? ` · 새 마을 해금: ${names(towns)}` : ''
    const skinText = skins.length > 0 ? ` · 새 프로필 배경 해금: ${names(skins)}` : ''
    return `레벨 업! Lv.${level}${petText}${townText}${skinText}`
  }
  const petText = pets.length > 0 ? ` · 다시 잠긴 펫: ${names(pets)}` : ''
  const townText = towns.length > 0 ? ` · 다시 잠긴 마을: ${names(towns)}` : ''
  const skinText = skins.length > 0 ? ` · 다시 잠긴 프로필 배경: ${names(skins)}` : ''
  return `레벨 다운 Lv.${level}${petText}${townText}${skinText}`
}

/** 오늘 출석하고, 처음 출석했으면 얻은 경험치·레벨 업·새 펫을 알림으로 보여 준다 */
export async function checkInToday(): Promise<void> {
  const result = await useProgressStore.getState().checkIn()
  if (!result.checkedIn) return
  const { progress, gainedXp, weeklyBonusXp } = result
  const { pushNotice } = useNoticeStore.getState()
  const weeklyText =
    weeklyBonusXp > 0
      ? ` · 이번 주 ${progress.weekAttendanceDays}일 출석 보너스 +${weeklyBonusXp} XP`
      : ''
  pushNotice(`출석 체크! +${gainedXp} XP · 연속 ${progress.streak}일째${weeklyText}`, 'info')
  noticeLevelUp(progress, gainedXp)
}

/** 경험치를 받은 뒤 레벨이 올랐으면 레벨 업 알림을 띄운다 */
function noticeLevelUp(progress: UserProgress, gainedXp: number): void {
  const previousLevel = accountLevelInfo({
    ...progress,
    totalXp: progress.totalXp - gainedXp
  }).level
  const { level } = accountLevelInfo(progress)
  if (level > previousLevel) {
    useNoticeStore.getState().pushNotice(levelChangeMessage(previousLevel, level), 'info')
  }
}

/** 끝낸 퀘스트 알림 문구 (없으면 빈 문자열) */
export function questCompletedMessage(ids: readonly string[], gainedXp: number): string {
  const names = ids.map((id) => findQuest(id)?.name).filter(Boolean)
  if (names.length === 0) return ''
  return `퀘스트 완료! ${names.join(', ')} +${gainedXp} XP`
}

/** 달성한 업적 알림 문구 (없으면 빈 문자열). 한꺼번에 여럿이면 앞의 셋만 이름을 적는다 */
export function achievementUnlockedMessage(ids: readonly string[], gainedXp: number): string {
  const names = ids.map((id) => findAchievement(id)?.name).filter(Boolean)
  if (names.length === 0) return ''
  if (names.length === 1) return `업적 달성! ${names[0]} +${gainedXp} XP`
  const shown = names.slice(0, 3).join(', ')
  const rest = names.length > 3 ? ` 외 ${names.length - 3}개` : ''
  return `업적 ${names.length}개 달성! ${shown}${rest} +${gainedXp} XP`
}

/**
 * 퀘스트를 채우는 행동을 했다고 알린다 (보스 클리어·기록 저장 등 스토어에서 부른다).
 * 출석 정보를 아직 불러오지 않았거나 이 행동으로 채울 퀘스트가 오늘 남아 있지 않으면 Main을 부르지 않는다.
 * 기록 저장을 막지 않도록 기다리지 않고, 실패해도 알리지 않는다
 */
export function reportQuestAction(action: QuestAction): void {
  const { loaded, progress } = useProgressStore.getState()
  if (!loaded || isQuestActionDone(progress.quests, action, toKstDateStr())) return
  void (async () => {
    const {
      ids,
      gainedXp,
      progress: next
    } = await useProgressStore.getState().completeQuest(action)
    const message = questCompletedMessage(ids, gainedXp)
    if (!message) return
    useNoticeStore.getState().pushNotice(message, 'info')
    noticeLevelUp(next, gainedXp)
  })().catch((error) => console.error('[progress] 퀘스트 기록 실패:', error))
}

/**
 * 다른 창(사냥 위젯)이 출석·퀘스트 정보를 바꿨을 때 다시 불러온다. 위젯에는 알림이 없으므로
 * notify면 그 창에서 새로 끝낸 퀘스트와 레벨 업을 이 창에서 알린다
 */
export async function reloadProgressFromOtherWindow(notify: boolean): Promise<void> {
  const { loaded, progress: before } = useProgressStore.getState()
  await useProgressStore.getState().load()
  if (!notify || !loaded) return
  const after = useProgressStore.getState().progress
  const done = questsDoneSince(before.quests, after.quests, toKstDateStr())
  const gainedXp = done.reduce((sum, quest) => sum + quest.xp, 0)
  const message = questCompletedMessage(
    done.map((quest) => quest.id),
    gainedXp
  )
  if (!message) return
  useNoticeStore.getState().pushNotice(message, 'info')
  noticeLevelUp(after, after.totalXp - before.totalXp)
}

/** 기록으로 판정한 업적을 달성으로 남기고, 새로 달성했으면 알린다 */
export async function unlockAchievements(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const {
    ids: unlocked,
    gainedXp,
    progress
  } = await useProgressStore.getState().unlockAchievements(ids)
  const message = achievementUnlockedMessage(unlocked, gainedXp)
  if (!message) return
  useNoticeStore.getState().pushNotice(message, 'success')
  noticeLevelUp(progress, gainedXp)
  // 업적 수가 단계 기준을 넘으면 새 프로필 배경을 알린다
  const count = unlockedAchievementCount(progress.achievements)
  const skins = pillSkinsUnlockedBetween('achievements', count - unlocked.length, count)
  if (skins.length > 0) {
    useNoticeStore
      .getState()
      .pushNotice(`새 프로필 배경 해금: ${skins.map((skin) => skin.name).join(', ')}`, 'success')
  }
}
