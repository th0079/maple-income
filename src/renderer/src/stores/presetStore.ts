import { create } from 'zustand'
import { toPresetBosses } from '../utils/bossEntryEdit'
import { v4 as uuidv4 } from 'uuid'
import type { BossPreset, CharacterBossEntry } from '@shared/types'
import { migratePresetsSeasonBoss } from '@shared/seasonBossMigration'
import { storeApi } from '../services/bridge'
import { assertLoaded } from './storeGuards'
import { useAuthStore } from './authStore'

interface PresetState {
  presets: BossPreset[]
  loaded: boolean
  load: () => Promise<void>
  persist: () => Promise<void>
  savePreset: (name: string, bosses: CharacterBossEntry[]) => void
  deletePreset: (id: string) => void
  renamePreset: (id: string, name: string) => void
  /** 지운 프리셋 되돌리기: 현재 목록이 삭제 직후(after) 그대로일 때만 이전(before)으로 복원한다 */
  restorePresets: (before: BossPreset[], after: BossPreset[]) => Promise<boolean>
}

export const usePresetStore = create<PresetState>((set, get) => ({
  presets: [],
  loaded: false,

  load: async () => {
    const presets = await storeApi.getBossPresets()
    set({ presets: migratePresetsSeasonBoss(presets), loaded: true })
  },

  persist: async () => {
    assertLoaded(get().loaded)
    await storeApi.setBossPresets(get().presets)
    useAuthStore.getState().markDataChanged()
  },

  savePreset: (name, bosses) => {
    const preset: BossPreset = {
      id: uuidv4(),
      name,
      createdAt: new Date().toISOString(),
      // 보스 구성·파티 인원만 남긴다 (처치·잠금·일간 날짜는 캐릭터마다 달라 다른 캐릭터에 옮기지 않는다)
      bosses: toPresetBosses(bosses)
    }
    set((s) => ({ presets: [...s.presets, preset] }))
    get().persist()
  },

  deletePreset: (id) => {
    set((s) => ({ presets: s.presets.filter((p) => p.id !== id) }))
    get().persist()
  },

  renamePreset: (id, name) => {
    const trimmed = name.trim()
    if (!trimmed) return
    set((s) => ({
      presets: s.presets.map((p) => (p.id === id ? { ...p, name: trimmed } : p))
    }))
    get().persist()
  },

  restorePresets: async (before, after) => {
    if (!get().loaded) return false
    if (JSON.stringify(get().presets) !== JSON.stringify(after)) return false
    set({ presets: before })
    try {
      await get().persist()
      return true
    } catch {
      set({ presets: after })
      return false
    }
  }
}))
