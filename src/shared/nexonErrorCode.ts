/**
 * 넥슨 Open API 오류 종류 (Main 분류 → Renderer 문구 선택이 같이 쓴다).
 * IPC를 건너면 오류는 `오류이름: 문구` 문자열만 남으므로, Main은 오류 이름에 종류를 실어 보낸다
 * (`NexonApiError[NOT_FOUND]`). Renderer는 이 이름을 읽어 상황에 맞는 문구를 고른다 (utils/ipcErrorMessage)
 */
export type NexonErrorCode =
  | 'NOT_FOUND'
  | 'BAD_REQUEST'
  | 'INVALID_KEY'
  | 'FORBIDDEN'
  | 'RATE_LIMIT'
  | 'DATA_NOT_READY'
  | 'MAINTENANCE'
  | 'SERVER_ERROR'
  | 'TIMEOUT'
  | 'UNKNOWN'

export const NEXON_ERROR_CODES: readonly NexonErrorCode[] = [
  'NOT_FOUND',
  'BAD_REQUEST',
  'INVALID_KEY',
  'FORBIDDEN',
  'RATE_LIMIT',
  'DATA_NOT_READY',
  'MAINTENANCE',
  'SERVER_ERROR',
  'TIMEOUT',
  'UNKNOWN'
]

/**
 * 앱 전체 팝업(넥슨 오류 팝업)으로 알리는 종류 — 화면 배너는 같은 이유를 또 쓰지 않고 "불러오지 못했습니다"만 쓴다
 */
export const NEXON_POPUP_ERROR_CODES: ReadonlySet<NexonErrorCode> = new Set([
  'MAINTENANCE',
  'INVALID_KEY',
  'FORBIDDEN',
  'RATE_LIMIT',
  'SERVER_ERROR',
  'TIMEOUT'
])

/** Main이 던지는 넥슨 오류의 이름 (종류를 싣는다) */
export function nexonErrorName(code: NexonErrorCode): string {
  return `NexonApiError[${code}]`
}

/** 오류 이름에서 넥슨 오류 종류를 읽는다. 넥슨 오류가 아니거나 모르는 종류면 undefined */
export function readNexonErrorCode(errorName: string | undefined): NexonErrorCode | undefined {
  const match = errorName?.match(/^NexonApiError\[([A-Z_]+)\]$/)
  const code = match?.[1] as NexonErrorCode | undefined
  return code && NEXON_ERROR_CODES.includes(code) ? code : undefined
}
