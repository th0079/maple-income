/**
 * 앱 창에서 여는 외부 주소 확인. 화면에서 실행된 스크립트가 file:·다른 프로그램 주소를 열거나 앱 창을 다른 페이지로
 * 옮기지 못하게 한다 (이 모듈은 electron을 불러오지 않아 단위 테스트할 수 있다)
 */

/** 기본 브라우저로 열어도 되는 주소인지 (https만) */
export function isSafeExternalUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * 앱 창이 이 주소로 이동해도 되는지. 개발 중에는 개발 서버(같은 origin)의 새로고침·이동만 허용하고,
 * 설치판(file://로 띄운 화면)에서는 현재 화면 새로고침(같은 주소)만 허용하고 다른 주소로의 이동은 막는다
 */
export function isAllowedInAppNavigation(
  url: string,
  devServerUrl: string | undefined,
  currentUrl?: string
): boolean {
  if (currentUrl && url === currentUrl) return true
  if (!devServerUrl) return false
  try {
    return new URL(url).origin === new URL(devServerUrl).origin
  } catch {
    return false
  }
}
