import { create } from 'zustand'
import {
  MAX_PROFILES,
  type DeletedProfileSummary,
  type ProfileActionResult,
  type ProfileSummary
} from '@shared/types'
import { profileApi } from '../services/bridge'
import { userErrorMessage } from '../utils/ipcErrorMessage'

/**
 * 계정 전환 — 계정마다 데이터(캐릭터·보스·가계부·드롭·수익 기록·설정·API 키)가 따로 있다.
 * 목록은 Main(profiles.json)이 들고 있고, 계정을 바꾸면 Main이 모든 창을 다시 불러온다.
 * 바꾸는 동안(switchingTo)에는 계정 메뉴의 바꾸기·만들기 단추를 막는다 (따로 안내 팝업은 띄우지 않는다).
 */
interface ProfileState {
  profiles: ProfileSummary[]
  activeProfileId: string
  maxProfiles: number
  loaded: boolean
  /** 바꾸는 중인 계정 id (창이 다시 불러와질 때까지) */
  switchingTo: string | null
  /** 지운 계정 (계정 설정을 열 때·지우거나 되살린 뒤 다시 읽는다) */
  deletedProfiles: DeletedProfileSummary[]
  load: () => Promise<void>
  loadDeleted: () => Promise<void>
  createProfile: (label: string) => Promise<ProfileActionResult>
  renameProfile: (id: string, label: string) => Promise<ProfileActionResult>
  deleteProfile: (id: string) => Promise<ProfileActionResult>
  restoreDeletedProfile: (backupId: string) => Promise<ProfileActionResult>
  purgeDeletedProfile: (backupId: string) => Promise<ProfileActionResult>
  switchProfile: (id: string) => Promise<ProfileActionResult>
}

const failed = (error: unknown): ProfileActionResult => ({
  success: false,
  error: userErrorMessage(error, '계정 작업을 마치지 못했습니다.')
})

export const useProfileStore = create<ProfileState>((set, get) => ({
  profiles: [],
  activeProfileId: '',
  maxProfiles: MAX_PROFILES,
  loaded: false,
  switchingTo: null,
  deletedProfiles: [],

  loadDeleted: async () => {
    set({ deletedProfiles: await profileApi.listDeletedProfiles() })
  },

  load: async () => {
    const result = await profileApi.listProfiles()
    set({
      profiles: result.profiles,
      activeProfileId: result.activeProfileId,
      maxProfiles: result.maxProfiles,
      loaded: true
    })
  },

  createProfile: async (label) => {
    try {
      const result = await profileApi.createProfile(label)
      if (result.success) await get().load()
      return result
    } catch (error) {
      return failed(error)
    }
  },

  renameProfile: async (id, label) => {
    try {
      const result = await profileApi.renameProfile(id, label)
      if (result.success) await get().load()
      return result
    } catch (error) {
      return failed(error)
    }
  },

  deleteProfile: async (id) => {
    try {
      const result = await profileApi.deleteProfile(id)
      if (result.success) await Promise.all([get().load(), get().loadDeleted()])
      return result
    } catch (error) {
      return failed(error)
    }
  },

  restoreDeletedProfile: async (backupId) => {
    try {
      const result = await profileApi.restoreDeletedProfile(backupId)
      if (result.success) await Promise.all([get().load(), get().loadDeleted()])
      return result
    } catch (error) {
      return failed(error)
    }
  },

  purgeDeletedProfile: async (backupId) => {
    try {
      const result = await profileApi.purgeDeletedProfile(backupId)
      if (result.success) await get().loadDeleted()
      return result
    } catch (error) {
      return failed(error)
    }
  },

  switchProfile: async (id) => {
    if (get().switchingTo || id === get().activeProfileId) return { success: true }
    set({ switchingTo: id })
    try {
      const result = await profileApi.switchProfile(id)
      // 성공하면 Main이 곧 이 창을 다시 불러온다 — 그때까지 바꾸는 중 상태를 유지한다
      if (!result.success) set({ switchingTo: null })
      return result
    } catch (error) {
      set({ switchingTo: null })
      return failed(error)
    }
  }
}))

/** 새 계정 이름 기본값 — 쓰지 않은 가장 작은 "계정 N" */
export function nextProfileLabel(profiles: Pick<ProfileSummary, 'label'>[]): string {
  const used = new Set(profiles.map((profile) => profile.label.toLowerCase()))
  for (let n = 1; ; n += 1) {
    const label = `계정 ${n}`
    if (!used.has(label.toLowerCase())) return label
  }
}

/**
 * 원 안에 쓸 글자 — 계정 이름의 첫 글자. 기본 이름("계정 2")은 모두 "계"가 되어 구별되지 않으므로 번호를 쓴다
 */
export function accountInitial(label: string): string {
  const trimmed = label.trim()
  const defaultName = trimmed.match(/^계정\s*(\d{1,2})$/)
  if (defaultName) return defaultName[1]
  return [...trimmed][0] ?? '?'
}

/** 지금 쓰는 계정 (목록을 아직 불러오지 않았으면 undefined) */
export function selectActiveProfile(state: ProfileState): ProfileSummary | undefined {
  return state.profiles.find((profile) => profile.id === state.activeProfileId)
}
