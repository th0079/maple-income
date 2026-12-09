import { useEffect } from 'react'
import { appApi } from '../services/bridge'
import { useCharacterStore } from '../stores/characterStore'
import { useSettingsStore } from '../stores/settingsStore'
import { isRefreshFailed, shouldAutoRefresh } from '../utils/autoRefresh'

const CHECK_INTERVAL_MS = 60_000

/**
 * 자동 갱신 (설정 > 알림 > 자동 갱신). 앱을 켜 둔 동안(트레이 포함) 정한 주기마다, 그리고 창으로 돌아오거나
 * 절전에서 깨어났을 때 마지막 갱신에서 5분이 지났으면 새로고침 버튼과 같은 갱신(캐릭터 정보 + 자동 모드 스케줄러)을 한다.
 * 받아 오려 한 것이 모두 실패하면 다음 간격을 두 배씩 늘린다(utils/autoRefresh). API 키나 캐릭터가 없으면 하지 않는다.
 * 주기는 앱 시작 갱신(App)·새로고침 버튼이 남긴 마지막 갱신 시각(lastRefreshedAt)부터 잰다. enabled는 스토어를 다 불러온 뒤 true
 */
export function useAutoRefresh(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    let consecutiveFailures = 0
    let running = false

    const check = async (reason: 'tick' | 'focus'): Promise<void> => {
      if (running) return
      const store = useCharacterStore.getState()
      if (!store.loaded || store.isRefreshingCharacters || store.characters.length === 0) return
      if (!useSettingsStore.getState().hasApiKey) return
      running = true
      try {
        const { autoRefreshMinutes } = await appApi.getDesktopPreferences()
        const due = shouldAutoRefresh({
          now: Date.now(),
          lastRefreshedAt: useCharacterStore.getState().lastRefreshedAt,
          minutes: autoRefreshMinutes,
          consecutiveFailures,
          reason
        })
        if (!due) return
        const result = await useCharacterStore.getState().refreshCharacters()
        consecutiveFailures = isRefreshFailed(result) ? consecutiveFailures + 1 : 0
      } catch (error) {
        consecutiveFailures += 1
        console.warn('[autoRefresh] 자동 갱신하지 못했습니다:', error)
      } finally {
        running = false
      }
    }

    const timer = setInterval(() => void check('tick'), CHECK_INTERVAL_MS)
    const onFocus = (): void => void check('focus')
    window.addEventListener('focus', onFocus)
    const offResumed = window.appApi?.onResumed?.(onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      offResumed?.()
    }
  }, [enabled])
}
