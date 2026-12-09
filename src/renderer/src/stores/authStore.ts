import { create } from 'zustand'
import type { AuthSession, AuthUser, SyncResult, SyncStatus } from '@shared/types'
import { authApi, syncApi } from '../services/bridge'
import { getVirtualNowIso } from '../utils/resetTracker'
import { CLOUD_SYNC_ENABLED } from '../config/features'
import { userErrorMessage } from '../utils/ipcErrorMessage'

declare const __IS_DEV_CLOUD__: boolean

function isDevWithoutDedicatedCloud(): boolean {
  const isDev = import.meta.env.DEV
  const hasDevCloud = typeof __IS_DEV_CLOUD__ !== 'undefined' ? __IS_DEV_CLOUD__ : false
  return isDev && !hasDevCloud
}

export function isCloudSyncBlocked(): boolean {
  return Boolean(getVirtualNowIso() || isDevWithoutDedicatedCloud())
}

// 이 기기에서 클라우드에 마지막으로 저장한 시간 (계정별로 기기 로컬에 보관)
const DEVICE_CLOUD_SAVED_AT_KEY_PREFIX = 'msi.cloudLastSavedAt.'

function readDeviceCloudSavedAt(userId: string | undefined): string | null {
  if (!userId) return null
  try {
    return localStorage.getItem(DEVICE_CLOUD_SAVED_AT_KEY_PREFIX + userId)
  } catch {
    return null
  }
}

function writeDeviceCloudSavedAt(userId: string | undefined, savedAt: string): void {
  if (!userId) return
  try {
    localStorage.setItem(DEVICE_CLOUD_SAVED_AT_KEY_PREFIX + userId, savedAt)
  } catch {
    // 저장소 접근 불가 시 메모리 상태만 갱신
  }
}

export async function reloadAllStores(): Promise<void> {
  try {
    const [
      { useCharacterStore },
      { useSettingsStore },
      { useDropStore },
      { useLedgerStore },
      { usePresetStore },
      { useIncomeStore },
      { usePotionSessionStore }
    ] = await Promise.all([
      import('./characterStore'),
      import('./settingsStore'),
      import('./dropStore'),
      import('./ledgerStore'),
      import('./presetStore'),
      import('./incomeStore'),
      import('./potionSessionStore')
    ])

    await Promise.all([
      useCharacterStore.getState().load(),
      useSettingsStore.getState().load(),
      useDropStore.getState().load(),
      useLedgerStore.getState().load(),
      usePresetStore.getState().load(),
      usePotionSessionStore.getState().load()
    ])
    useIncomeStore.getState().recalculate()
  } catch (err) {
    console.error('Failed to reload all stores:', err)
  }
}

interface AuthState {
  user: AuthUser | null
  session: AuthSession | null
  isAuthenticated: boolean
  isConfigured: boolean
  syncStatus: SyncStatus
  /** 이 기기에서 클라우드에 마지막으로 저장한 시간 */
  lastSyncedAt: string | null
  isAuthModalOpen: boolean
  isMigrationModalOpen: boolean
  authModalMode: 'login' | 'signup'
  authError: string | null
  isSubmitting: boolean

  hasUnsavedChanges: boolean
  markDataChanged: () => void
  clearUnsavedChanges: () => void
  initAuth: () => Promise<void>
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  signUp: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  signOut: () => Promise<void>
  syncNow: () => Promise<SyncResult>
  uploadLocalDataToCloud: () => Promise<SyncResult>
  pullCloudDataToLocal: () => Promise<SyncResult>
  openAuthModal: (mode?: 'login' | 'signup') => void
  closeAuthModal: () => void
  openMigrationModal: () => void
  closeMigrationModal: () => void
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  isAuthenticated: false,
  isConfigured: false,
  syncStatus: 'idle',
  lastSyncedAt: null,
  hasUnsavedChanges: false,
  isAuthModalOpen: false,
  isMigrationModalOpen: false,
  authModalMode: 'login',
  authError: null,
  isSubmitting: false,

  markDataChanged: () => {
    set({ hasUnsavedChanges: true })
  },

  clearUnsavedChanges: () => {
    set({ hasUnsavedChanges: false })
  },

  initAuth: async () => {
    // 로컬 전용 모드: 저장된 세션을 복원하지 않아 로그인·클라우드 기능이 모두 꺼진 상태로 시작한다
    if (!CLOUD_SYNC_ENABLED) {
      set({ isConfigured: false, syncStatus: 'offline' })
      return
    }
    try {
      const isConfigured = await authApi.isConfigured()
      set({ isConfigured })

      if (!isConfigured) {
        set({ syncStatus: 'offline' })
        return
      }

      const session = await authApi.getSession()
      if (session && session.user) {
        set({
          user: session.user,
          session,
          isAuthenticated: true,
          syncStatus: 'idle',
          lastSyncedAt: readDeviceCloudSavedAt(session.user.id)
        })
        // 로컬 우선 정책: 앱 시작 시 클라우드 데이터를 자동으로 가져오지 않고 로컬 DB 데이터를 항상 최우선으로 사용합니다.
      } else {
        set({
          user: null,
          session: null,
          isAuthenticated: false,
          syncStatus: 'idle'
        })
      }
    } catch (err) {
      console.error('Failed to init auth store:', err)
      set({ syncStatus: 'error' })
    }
  },

  signIn: async (email: string, password: string) => {
    set({ isSubmitting: true, authError: null })
    try {
      const res = await authApi.signIn(email, password)
      if (res.success && res.session) {
        set({
          user: res.session.user,
          session: res.session,
          isAuthenticated: true,
          isAuthModalOpen: false,
          isSubmitting: false,
          authError: null,
          lastSyncedAt: readDeviceCloudSavedAt(res.session.user.id)
        })

        // 로컬 우선 정책: 자동으로 클라우드 데이터를 덮어쓰지 않고 선택 모달을 띄움
        const cloudHasData = await syncApi.checkCloudHasData()
        const { useCharacterStore } = await import('./characterStore')
        const localCharacters = useCharacterStore.getState().characters

        if (localCharacters.length > 0 || cloudHasData) {
          set({ isMigrationModalOpen: true })
        }

        return { success: true }
      } else {
        const errorMsg = res.error || '로그인에 실패했습니다.'
        set({ authError: errorMsg, isSubmitting: false })
        return { success: false, error: errorMsg }
      }
    } catch (err) {
      const errorMsg = userErrorMessage(err, '로그인하지 못했습니다.')
      set({ authError: errorMsg, isSubmitting: false })
      return { success: false, error: errorMsg }
    }
  },

  signUp: async (email: string, password: string) => {
    set({ isSubmitting: true, authError: null })
    try {
      const res = await authApi.signUp(email, password)
      if (res.success) {
        if (res.session) {
          set({
            user: res.session.user,
            session: res.session,
            isAuthenticated: true,
            isAuthModalOpen: false,
            isSubmitting: false,
            authError: null,
            isMigrationModalOpen: true,
            lastSyncedAt: readDeviceCloudSavedAt(res.session.user.id)
          })
        } else {
          // 이메일 확인이 필요한 경우
          set({
            isSubmitting: false,
            authError: null,
            isAuthModalOpen: false
          })
        }
        return { success: true }
      } else {
        const errorMsg = res.error || '회원가입에 실패했습니다.'
        set({ authError: errorMsg, isSubmitting: false })
        return { success: false, error: errorMsg }
      }
    } catch (err) {
      const errorMsg = userErrorMessage(err, '회원가입하지 못했습니다.')
      set({ authError: errorMsg, isSubmitting: false })
      return { success: false, error: errorMsg }
    }
  },

  signOut: async () => {
    try {
      await authApi.signOut()
      set({
        user: null,
        session: null,
        isAuthenticated: false,
        syncStatus: 'idle',
        lastSyncedAt: null
      })
    } catch (err) {
      console.error('Sign out error:', err)
    }
  },

  syncNow: async () => {
    if (!get().isAuthenticated) return { success: false, error: '로그인이 필요합니다.' }
    if (isCloudSyncBlocked()) {
      console.warn('[authStore] Cloud sync is blocked (Virtual time or dev mode active).')
      return { success: false, error: '가상 시간 또는 개발 모드에서는 클라우드 저장이 차단됩니다.' }
    }
    set({ syncStatus: 'syncing' })
    try {
      // 로컬 데이터를 우선으로 클라우드에 업로드
      const res = await syncApi.uploadLocal()
      if (res.success && !res.skipped) {
        const savedAt = res.syncedAt ?? new Date().toISOString()
        writeDeviceCloudSavedAt(get().user?.id, savedAt)
        set({ syncStatus: 'synced', lastSyncedAt: savedAt, hasUnsavedChanges: false })
      } else {
        set({ syncStatus: res.skipped ? 'idle' : 'error' })
      }
      return res
    } catch (err) {
      set({ syncStatus: 'error' })
      return { success: false, error: userErrorMessage(err, '클라우드에 저장하지 못했습니다.') }
    }
  },

  uploadLocalDataToCloud: async () => {
    // 로그인 직후 팝업용: 저장 로직은 syncNow와 동일하고, 실제로 저장된 경우에만 팝업을 닫는다
    const res = await get().syncNow()
    if (res.success && !res.skipped) set({ isMigrationModalOpen: false })
    return res
  },

  pullCloudDataToLocal: async () => {
    if (isCloudSyncBlocked()) {
      console.warn('[authStore] Cloud sync is blocked (Virtual time or dev mode active).')
      return {
        success: false,
        error: '가상 시간 또는 개발 모드에서는 클라우드 불러오기가 차단됩니다.'
      }
    }
    set({ syncStatus: 'syncing' })
    try {
      const res = await syncApi.pullCloud()
      if (res.success) {
        // lastSyncedAt은 "이 기기에서 저장한 시간"이므로 불러오기로는 갱신하지 않는다
        set({
          syncStatus: 'synced',
          hasUnsavedChanges: false,
          isMigrationModalOpen: false
        })

        // 로컬 UI 스토어 리프레시
        await reloadAllStores()
        return res
      }
      set({ syncStatus: 'error' })
      return res
    } catch (err) {
      set({ syncStatus: 'error' })
      return {
        success: false,
        error: userErrorMessage(err, '클라우드 데이터를 가져오지 못했습니다.')
      }
    }
  },

  openAuthModal: (mode = 'login') => {
    set({ isAuthModalOpen: true, authModalMode: mode, authError: null })
  },

  closeAuthModal: () => {
    set({ isAuthModalOpen: false, authError: null })
  },

  openMigrationModal: () => {
    set({ isMigrationModalOpen: true })
  },

  closeMigrationModal: () => {
    set({ isMigrationModalOpen: false })
  }
}))
