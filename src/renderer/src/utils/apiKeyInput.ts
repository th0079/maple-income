/** 설정의 API 키 입력란으로 이동하라는 요청 (App이 받아 설정 > 계정을 열고 입력란에 초점을 둔다) */
export const API_KEY_INPUT_REQUEST_EVENT = 'msi:request-api-key-input'

export function requestApiKeyInput(): void {
  window.dispatchEvent(new CustomEvent(API_KEY_INPUT_REQUEST_EVENT))
}
