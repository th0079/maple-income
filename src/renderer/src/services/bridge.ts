// [SOLID 리팩터링] I, D 원칙 적용: preload 브리지를 도메인별 서비스 진입점으로 감싸서 UI가 저수준 전역 객체에 직접 의존하지 않게 정리
type WindowWithApi = Window & { api?: unknown }

const getWindowApi = <T>(getter: (win: Window) => T | undefined): T => {
  if (typeof window === 'undefined') return {} as T
  return getter(window) ?? ((window as unknown as WindowWithApi).api as T)
}

export const storeApi = getWindowApi((w) => w.storeApi)
export const nexonApi = getWindowApi((w) => w.nexonApi)
export const updaterApi = getWindowApi((w) => w.updaterApi)
export const devApi = getWindowApi((w) => w.devApi)
export const authApi = getWindowApi((w) => w.authApi)
export const syncApi = getWindowApi((w) => w.syncApi)
export const backupApi = getWindowApi((w) => w.backupApi)
export const pipApi = getWindowApi((w) => w.pipApi)
export const appApi = getWindowApi((w) => w.appApi)
export const profileApi = getWindowApi((w) => w.profileApi)
export const ocrApi = getWindowApi((w) => w.ocrApi)
