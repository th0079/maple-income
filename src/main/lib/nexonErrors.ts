/**
 * 넥슨 Open API 오류 분류. 응답 본문의 error.name(OPENAPI000xx)으로 원인을 나누고,
 * 사용자에게는 원인별 한국어 문구를 보여 준다. 호출부는 문구가 아니라 code로 분기한다.
 * 코드 표는 넥슨 Open API 문서 기준이며, 모르는 코드는 HTTP 상태로 판단한다.
 */

import { nexonErrorName, type NexonErrorCode } from '@shared/nexonErrorCode'

export type { NexonErrorCode }

const ERROR_NAME_CODES: Record<string, NexonErrorCode> = {
  OPENAPI00001: 'SERVER_ERROR', // 서버 내부 오류
  OPENAPI00002: 'FORBIDDEN', // 권한이 없는 경우
  OPENAPI00003: 'NOT_FOUND', // 유효하지 않은 식별자
  OPENAPI00004: 'BAD_REQUEST', // 파라미터 누락 또는 유효하지 않음
  OPENAPI00005: 'INVALID_KEY', // 유효하지 않은 API KEY
  OPENAPI00006: 'BAD_REQUEST', // 유효하지 않은 게임 또는 API PATH
  OPENAPI00007: 'RATE_LIMIT', // API 호출량 초과
  OPENAPI00009: 'DATA_NOT_READY', // 데이터 준비 중
  OPENAPI00010: 'MAINTENANCE', // 게임 점검 중
  OPENAPI00011: 'MAINTENANCE' // API 점검 중
}

const USER_MESSAGES: Record<NexonErrorCode, string> = {
  NOT_FOUND: '캐릭터를 찾을 수 없습니다.',
  // OPENAPI00004는 파라미터 오류뿐 아니라 '대상 없음'에도 온다 (가이드: 공식 설명을 그대로 쓰지 않는다)
  BAD_REQUEST: '조회할 정보를 찾을 수 없습니다.',
  INVALID_KEY: 'API 키가 올바르지 않습니다.',
  // OPENAPI00002는 키가 틀렸을 때가 아니라 그 API를 쓸 권한이 없을 때 온다
  FORBIDDEN: 'API 사용 권한이 없습니다.',
  RATE_LIMIT: 'API 호출 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.',
  DATA_NOT_READY: '넥슨 API 데이터를 준비 중입니다. 잠시 후 다시 시도해 주세요.',
  MAINTENANCE: '넥슨 API 점검 중입니다. 점검이 끝난 뒤 다시 시도해 주세요.',
  SERVER_ERROR: 'Nexon API가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.',
  TIMEOUT: 'Nexon API 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.',
  UNKNOWN: '알 수 없는 API 오류가 발생했습니다.'
}

export class NexonApiError extends Error {
  constructor(
    readonly code: NexonErrorCode,
    message: string = USER_MESSAGES[code],
    readonly status?: number,
    readonly errorName?: string
  ) {
    super(message)
    // IPC를 건너도 종류가 남도록 이름에 싣는다 (화면은 이 종류로 문구를 고른다)
    this.name = nexonErrorName(code)
  }
}

/** 응답 본문({ error: { name, message } })에서 넥슨 오류 이름을 읽는다. 없거나 JSON이 아니면 undefined */
export function readNexonErrorName(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) return undefined
  const error = (body as { error?: unknown }).error
  if (typeof error !== 'object' || error === null) return undefined
  const name = (error as { name?: unknown }).name
  return typeof name === 'string' ? name : undefined
}

/** HTTP 상태와 넥슨 오류 이름으로 원인을 정한다 */
export function classifyNexonError(status: number, errorName?: string): NexonErrorCode {
  const byName = errorName ? ERROR_NAME_CODES[errorName] : undefined
  if (byName) return byName
  // 오류 이름이 없는 400은 예전처럼 캐릭터 없음으로 본다
  if (status === 400) return 'NOT_FOUND'
  if (status === 403) return 'FORBIDDEN'
  if (status === 429) return 'RATE_LIMIT'
  if (status >= 500) return 'SERVER_ERROR'
  return 'UNKNOWN'
}

export function createNexonError(status: number, errorName?: string): NexonApiError {
  const code = classifyNexonError(status, errorName)
  const message = code === 'UNKNOWN' ? `API 오류 (${status})` : USER_MESSAGES[code]
  return new NexonApiError(code, message, status, errorName)
}

/**
 * 날짜별 조회에서 "그날 데이터 없음"으로 볼 오류인지 (호출부는 null로 바꾼다).
 * 예전에는 모든 400을 이렇게 봤다. API 키 오류는 사용자가 고쳐야 하므로 제외한다.
 */
export function isMissingDataError(error: unknown): boolean {
  return (
    error instanceof NexonApiError &&
    (error.code === 'NOT_FOUND' || error.code === 'BAD_REQUEST' || error.code === 'DATA_NOT_READY')
  )
}

/**
 * 다시 보내도 되는 응답인지 (넥슨 Open API AI 에이전트 가이드의 에러 처리 표).
 * 재시도: OPENAPI00001(서버 오류) · 00007(호출량 초과) · 00009(데이터 준비 중 — 한 번까지) · 00010(게임 점검) · 00011(API 점검).
 * 00002·00003·00004·00005·00006은 다시 보내도 결과가 같아 허용량만 쓴다.
 * 오류 이름이 없으면 HTTP 상태로 판단한다 (429·5xx와 408·425만)
 */
export function shouldRetryNexonError(
  status: number,
  errorName: string | undefined,
  attempt: number
): boolean {
  if (errorName && errorName in ERROR_NAME_CODES) {
    switch (ERROR_NAME_CODES[errorName]) {
      case 'SERVER_ERROR':
      case 'RATE_LIMIT':
      case 'MAINTENANCE':
        return true
      case 'DATA_NOT_READY':
        return attempt === 0
      default:
        return false
    }
  }
  return status === 408 || status === 425 || status === 429 || status >= 500
}

/**
 * 재시도 대기 시간: 지수 백오프(기본 × 2^시도)에 지터(0~기본 사이 무작위)를 더해 여러 요청이 한꺼번에 몰리지 않게 한다.
 * Retry-After 헤더가 있으면 그 값을 따른다
 */
export function nexonRetryDelayMs(
  attempt: number,
  retryAfterHeader?: string | null,
  baseMs = 700,
  random: () => number = Math.random
): number {
  const retryAfterSeconds = retryAfterHeader == null ? NaN : Number(retryAfterHeader)
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds >= 0) return retryAfterSeconds * 1000
  return baseMs * 2 ** attempt + Math.floor(random() * baseMs)
}
