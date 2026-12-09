import type { DesktopPreferences } from '@shared/desktopPreferences'

/** 설정 > 알림에서 이 PC 설정을 저장했을 때 다른 화면(보스 파티 알림)이 다시 읽도록 알린다 */
const DESKTOP_PREFERENCES_CHANGED_EVENT = 'msi:desktop-preferences-changed'

export function announceDesktopPreferences(preferences: DesktopPreferences): void {
  window.dispatchEvent(
    new CustomEvent<DesktopPreferences>(DESKTOP_PREFERENCES_CHANGED_EVENT, { detail: preferences })
  )
}

export function onDesktopPreferencesChanged(
  listener: (preferences: DesktopPreferences) => void
): () => void {
  const handle = (event: Event): void => listener((event as CustomEvent<DesktopPreferences>).detail)
  window.addEventListener(DESKTOP_PREFERENCES_CHANGED_EVENT, handle)
  return () => window.removeEventListener(DESKTOP_PREFERENCES_CHANGED_EVENT, handle)
}
