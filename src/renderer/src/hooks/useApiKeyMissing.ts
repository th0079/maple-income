import { useSettingsStore } from '../stores/settingsStore'

/** 설정을 불러왔고 API 키가 비어 있는지 (불러오기 전에는 안내를 띄우지 않는다) */
export function isApiKeyMissing(state: { loaded: boolean; hasApiKey: boolean }): boolean {
  return state.loaded && !state.hasApiKey
}

export function useApiKeyMissing(): boolean {
  return useSettingsStore(isApiKeyMissing)
}
