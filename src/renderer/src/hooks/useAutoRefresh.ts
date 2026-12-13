import { useEffect } from 'react'
import { createAutoRefresher } from '../services/autoRefresher'

const CHECK_INTERVAL_MS = 60_000

/**
 * 자동 갱신 (설정 > 알림 > 자동 갱신). 앱을 켜 둔 동안(트레이 포함) 정한 주기마다, 그리고 창으로 돌아오거나
 * 절전에서 깨어났을 때 마지막 갱신에서 5분이 지났으면 새로고침 버튼과 같은 갱신(캐릭터 정보 + 자동 모드 스케줄러)을 한다.
 * 받아 오려 한 것이 모두 실패하면 다음 간격을 두 배씩 늘린다(utils/autoRefresh). API 키나 캐릭터가 없으면 하지 않는다.
 * 주기는 앱 시작 갱신(App)·새로고침 버튼이 남긴 마지막 갱신 시각(lastRefreshedAt)부터 잰다. enabled는 스토어를 다 불러온 뒤 true
 *
 * 앱을 보지 않아도 잡은 보스가 그날 처치로 남게, 그 사이에는 보스가 남은 자동 모드 캐릭터의 스케줄러만
 * 정한 간격(설정 > 알림 > 보스 처치 확인, 기본 5분)마다 확인하고, 일간 초기화 직전에는 자동 모드 캐릭터를 모두 한 번 동기화한다 (services/autoRefresher)
 */
export function useAutoRefresh(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const check = createAutoRefresher()
    const timer = setInterval(() => void check('tick'), CHECK_INTERVAL_MS)
    const onFocus = (): void => void check('focus')
    window.addEventListener('focus', onFocus)
    const offResumed = window.appApi?.onResumed?.(onFocus)
    const offBeforeReset = window.appApi?.onBeforeDailyReset?.(() => void check('beforeReset'))
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      offResumed?.()
      offBeforeReset?.()
    }
  }, [enabled])
}
