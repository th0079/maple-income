import {
  NEXON_POPUP_ERROR_CODES,
  readNexonErrorCode,
  type NexonErrorCode
} from '@shared/nexonErrorCode'

/**
 * 오류를 화면에 보여 줄 문구로 바꾼다 (오류 문구 규칙 — CLAUDE.md `오류 문구·표시 규칙`).
 * - Electron이 붙이는 `Error invoking remote method '…': `와 오류 이름(`NexonApiError[…]: ` 등)은 화면에 쓰지 않는다
 * - 넥슨 오류는 종류로 문구를 고른다: 대상 없음은 화면이 정한 문구, 앱 전체 팝업으로 알리는 종류(점검·키·호출량 등)는
 *   화면 문구(fallback)만, 데이터 준비 중은 Main 문구
 * - 그 밖의 오류는 앱이 만든 한국어 문구만 그대로 쓰고, 영어 원문·개발용 글자면 fallback
 */
const IPC_PREFIX = /^Error invoking remote method '[^']*': /
const ERROR_NAME_PREFIX = /^([A-Za-z]*Error(?:\[[A-Z_]+\])?): /
/** 화면에 내보내면 안 되는 개발용 글자 (오류 이름·넥슨 오류 코드·스택·IPC 채널) */
const DEVELOPER_TEXT = /[A-Za-z]+Error\b|OPENAPI\d{5}|\bat \S+ \(|\b(api|store|ocr|app):[a-z-]+/
const HANGUL = /[가-힣]/

export interface ParsedError {
  /** 머리말·오류 이름을 뗀 문구 */
  message: string
  /** 오류 이름 (예: `NexonApiError[NOT_FOUND]`, `TypeError`) */
  errorName?: string
  nexonCode?: NexonErrorCode
}

/** 오류에서 머리말·오류 이름을 떼고 넥슨 오류 종류를 읽는다. Error가 아니거나 문구가 없으면 null */
export function parseError(error: unknown): ParsedError | null {
  if (!(error instanceof Error) || !error.message) return null
  let message = error.message.replace(IPC_PREFIX, '').trim()
  // IPC를 건넌 오류는 이름이 문구 앞에 붙어 오고, 화면에서 만든 오류는 error.name에 있다
  const nameMatch = message.match(ERROR_NAME_PREFIX)
  const errorName = nameMatch?.[1] ?? (error.name !== 'Error' ? error.name : undefined)
  if (nameMatch) message = message.slice(nameMatch[0].length).trim()
  return { message, errorName, nexonCode: readNexonErrorCode(errorName) }
}

/** 사용자에게 그대로 보여 줘도 되는 문구인지 (한국어이고 개발용 글자가 없다) */
export function isUserFacingText(text: string): boolean {
  return HANGUL.test(text) && !DEVELOPER_TEXT.test(text)
}

export interface UserErrorMessageOptions {
  /** 넥슨이 대상을 찾지 못했을 때 (예: 캐릭터 검색 → `캐릭터를 찾을 수 없습니다.`). 없으면 fallback */
  notFound?: string
}

/**
 * 화면에 보여 줄 오류 문구. fallback은 `무엇을 + 어떻게 됐다` 한 문장
 * (예: `장비 정보를 불러오지 못했습니다.`, `저장하지 못했습니다. 잠시 후 다시 시도해 주세요.`)
 */
export function userErrorMessage(
  error: unknown,
  fallback: string,
  options: UserErrorMessageOptions = {}
): string {
  const parsed = parseError(error)
  if (!parsed) return fallback
  const { nexonCode, message } = parsed
  if (nexonCode) {
    if (nexonCode === 'NOT_FOUND' || nexonCode === 'BAD_REQUEST')
      return options.notFound ?? fallback
    // 이유는 넥슨 오류 팝업이 알린다 — 화면에는 무엇을 못 했는지만
    if (NEXON_POPUP_ERROR_CODES.has(nexonCode) || nexonCode === 'UNKNOWN') return fallback
    return isUserFacingText(message) ? message : fallback
  }
  return isUserFacingText(message) ? message : fallback
}

/**
 * 여러 정보를 한꺼번에 불러올 때 일부만 실패한 문구. 빠진 부분 이름만 쓴다
 * (예: `일부 정보를 불러오지 못했습니다: 기타 능력치, 심볼`). 실패가 없으면 null
 */
export function partialFailureMessage(failedLabels: readonly string[], limit = 4): string | null {
  const labels = [...new Set(failedLabels.map((label) => label.trim()).filter(Boolean))]
  if (labels.length === 0) return null
  const shown = labels.slice(0, limit).join(', ')
  const rest = labels.length - limit
  return `일부 정보를 불러오지 못했습니다: ${shown}${rest > 0 ? ` 외 ${rest}개` : ''}`
}
