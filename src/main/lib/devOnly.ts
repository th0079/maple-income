/**
 * 개발 모드 전용 기능을 배포판(설치본)에서 막는다.
 * 설정의 테스트 옵션(가상 시간 켜기, SQLite 레코드 검색)은 개발 모드(npm run dev)에서만 화면에 보이지만,
 * 화면을 거치지 않고 IPC를 직접 부르는 경우도 막기 위해 Main에서 한 번 더 확인한다.
 * 판정 값은 부르는 쪽이 app.isPackaged로 넘긴다 (이 모듈은 electron을 불러오지 않아 단위 테스트할 수 있다)
 */
export function assertDevOnly(isPackaged: boolean, feature: string): void {
  if (isPackaged) {
    throw new Error(`개발 모드에서만 사용할 수 있는 기능입니다: ${feature}`)
  }
}
