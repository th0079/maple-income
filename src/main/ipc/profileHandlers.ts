import {
  DEFAULT_PROFILE_ID,
  MAX_PROFILES,
  type ProfileActionResult,
  type ProfileListResult,
  type ProfileSummary,
  type UserProfile
} from '@shared/types'
import { app } from 'electron'
import type { PetPreferencePatch } from '@shared/attendance'
import { QUEST_ACTIONS, type QuestAction } from '@shared/quests'
import { PROGRESS_CHANGED_CHANNEL } from '@shared/storeChanges'
import { ACHIEVEMENTS } from '@shared/achievements'
import { assertDevOnly } from '../lib/devOnly'
import {
  checkInAttendance,
  completeQuestAction,
  createProfileRecord,
  deleteProfileRecord,
  getUserProgress,
  hasProgressTestBackup,
  restoreProgressFromTestBackup,
  setPetPreferenceRecord,
  setPillSkinRecord,
  setProgressLevelForTest,
  setAchievementsForTest,
  setTitleRecord,
  unlockAchievementRecords,
  getProfileRegistry,
  getUserProfile,
  listDeletedProfileRecords,
  purgeDeletedProfileRecord,
  readProfileDataSummary,
  renameProfileRecord,
  restoreDeletedProfileRecord,
  setUserProfileRecord
} from '../lib/profiles'
import type { ProfileRecord } from '../lib/profileRegistry'
import { switchProfile } from '../lib/profileSwitch'
import { createLogger } from '../lib/logger'
import { handleTrusted } from './trustedIpc'
import { notifyStoreChanged } from './storeNotifications'

const logger = createLogger('profileIpc')

function toSummary(record: ProfileRecord): ProfileSummary {
  return {
    id: record.id,
    label: record.label,
    createdAt: record.createdAt,
    isDefault: record.id === DEFAULT_PROFILE_ID,
    ...readProfileDataSummary(record.id)
  }
}

function listProfiles(): ProfileListResult {
  const registry = getProfileRegistry()
  return {
    activeProfileId: registry.activeProfileId,
    profiles: registry.profiles.map(toSummary),
    maxProfiles: MAX_PROFILES
  }
}

/** 목록을 바꾸는 요청 — 오류는 사용자에게 보여 줄 문장으로 돌려준다 */
function runAction(name: string, action: () => ProfileRecord | void): ProfileActionResult {
  try {
    const record = action()
    return record ? { success: true, profile: toSummary(record) } : { success: true }
  } catch (error) {
    logger.warn(`[profileIpc] ${name} failed:`, error)
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function registerProfileHandlers(): void {
  handleTrusted('profiles:list', () => listProfiles())
  handleTrusted('profiles:create', (_event, label: unknown) =>
    runAction('create', () => createProfileRecord(label))
  )
  handleTrusted('profiles:rename', (_event, id: unknown, label: unknown) =>
    runAction('rename', () => renameProfileRecord(id, label))
  )
  handleTrusted('profiles:delete', (_event, id: unknown) =>
    runAction('delete', () => {
      deleteProfileRecord(id)
    })
  )
  // 지운 계정 (데이터 파일은 백업 폴더로 옮겨 두었다가 되살린다)
  handleTrusted('profiles:list-deleted', () => listDeletedProfileRecords())
  handleTrusted('profiles:restore-deleted', (_event, backupId: unknown) =>
    runAction('restore', () => restoreDeletedProfileRecord(backupId))
  )
  handleTrusted('profiles:purge-deleted', (_event, backupId: unknown) =>
    runAction('purge', () => purgeDeletedProfileRecord(backupId))
  )
  handleTrusted('profiles:switch', (_event, id: unknown) => switchProfile(id))
  // 유저 프로필은 계정과 관계없이 하나 (닉네임·이미지)
  handleTrusted('profiles:get-user', () => getUserProfile())
  handleTrusted('profiles:set-user', (_event, patch: unknown) => {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new Error('프로필 저장 요청이 올바르지 않습니다.')
    }
    const { nickname, avatar } = patch as Record<string, unknown>
    const next: Partial<UserProfile> = {}
    if (typeof nickname === 'string') next.nickname = nickname
    if (typeof avatar === 'string') next.avatar = avatar
    return setUserProfileRecord(next)
  })
  // 출석·레벨·펫도 계정과 관계없이 하나
  handleTrusted('profiles:get-progress', () => getUserProgress())
  handleTrusted('profiles:check-in', () => checkInAttendance())
  handleTrusted('profiles:set-pet', (_event, patch: unknown) => {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new Error('펫 설정 요청이 올바르지 않습니다.')
    }
    const { petEnabled, townEnabled, selectedPetId, selectedTownId } = patch as Record<
      string,
      unknown
    >
    const next: PetPreferencePatch = {}
    if (typeof petEnabled === 'boolean') next.petEnabled = petEnabled
    if (typeof townEnabled === 'boolean') next.townEnabled = townEnabled
    if (typeof selectedPetId === 'string') next.selectedPetId = selectedPetId
    if (typeof selectedTownId === 'string') next.selectedTownId = selectedTownId
    return setPetPreferenceRecord(next)
  })
  // 퀘스트·업적·칭호 (경험치를 주는 판정과 중복 방지는 Main이 한다).
  // 바뀌면 다른 창(메인 창 ↔ 사냥 위젯)이 다시 불러오도록 알린다
  handleTrusted('profiles:complete-quest', (event, action: unknown) => {
    if (!QUEST_ACTIONS.includes(action as QuestAction)) {
      throw new Error('퀘스트 요청이 올바르지 않습니다.')
    }
    const result = completeQuestAction(action as QuestAction)
    if (result.ids.length > 0) notifyStoreChanged(PROGRESS_CHANGED_CHANNEL, event.sender)
    return result
  })
  handleTrusted('profiles:unlock-achievements', (event, ids: unknown) => {
    if (
      !Array.isArray(ids) ||
      ids.length > ACHIEVEMENTS.length ||
      !ids.every((id) => typeof id === 'string')
    ) {
      throw new Error('업적 요청이 올바르지 않습니다.')
    }
    const result = unlockAchievementRecords(ids)
    if (result.ids.length > 0) notifyStoreChanged(PROGRESS_CHANGED_CHANNEL, event.sender)
    return result
  })
  handleTrusted('profiles:set-pill-skin', (event, skinId: unknown) => {
    if (typeof skinId !== 'string') throw new Error('배경 요청이 올바르지 않습니다.')
    const progress = setPillSkinRecord(skinId)
    notifyStoreChanged(PROGRESS_CHANGED_CHANNEL, event.sender)
    return progress
  })
  handleTrusted('profiles:set-title', (event, titleId: unknown) => {
    if (typeof titleId !== 'string') throw new Error('칭호 요청이 올바르지 않습니다.')
    const progress = setTitleRecord(titleId)
    notifyStoreChanged(PROGRESS_CHANGED_CHANNEL, event.sender)
    return progress
  })
  // 개발 모드 테스트: 출석 레벨 바꾸기·되돌리기 (배포판에서는 거부)
  handleTrusted('profiles:test-set-level', (_event, level: unknown) => {
    assertDevOnly(app.isPackaged, '출석 레벨 테스트')
    if (typeof level !== 'number' || !Number.isFinite(level)) {
      throw new Error('레벨이 올바르지 않습니다.')
    }
    return setProgressLevelForTest(level)
  })
  handleTrusted('profiles:test-set-achievements', (event, mode: unknown) => {
    assertDevOnly(app.isPackaged, '업적 테스트')
    if (mode !== 'all' && mode !== 'none') throw new Error('업적 테스트 요청이 올바르지 않습니다.')
    const progress = setAchievementsForTest(mode)
    notifyStoreChanged(PROGRESS_CHANGED_CHANNEL, event.sender)
    return progress
  })
  handleTrusted('profiles:test-restore-progress', () => {
    assertDevOnly(app.isPackaged, '출석 레벨 테스트')
    return restoreProgressFromTestBackup()
  })
  handleTrusted('profiles:test-has-progress-backup', () => {
    assertDevOnly(app.isPackaged, '출석 레벨 테스트')
    return hasProgressTestBackup()
  })
}
