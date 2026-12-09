import type { NexonApiErrorNotice, NexonApiErrorNoticeKind } from '@shared/types'

export type NexonErrorTone = 'amber' | 'red' | 'slate'

export interface NexonErrorPopupContent {
  title: string
  message: string
  tone: NexonErrorTone
  /** API 키 입력으로 가는 단추를 보일지 */
  apiKeyAction: boolean
}

/** 넥슨 API 오류 종류 → 팝업 문구 (넥슨 원문 설명은 쓰지 않는다) */
const CONTENT: Record<NexonApiErrorNoticeKind, NexonErrorPopupContent> = {
  MAINTENANCE: {
    title: '넥슨 API 점검 중',
    message: '점검이 끝난 뒤 다시 조회해 주세요.',
    tone: 'amber',
    apiKeyAction: false
  },
  INVALID_KEY: {
    title: 'API 키 오류',
    message: 'API 키가 올바르지 않습니다.',
    tone: 'red',
    apiKeyAction: true
  },
  FORBIDDEN: {
    title: 'API 사용 권한 없음',
    message: '이 API를 사용할 권한이 없는 키입니다.',
    tone: 'red',
    apiKeyAction: true
  },
  RATE_LIMIT: {
    title: 'API 호출 한도 초과',
    message: '잠시 후 다시 시도해 주세요.',
    tone: 'amber',
    apiKeyAction: false
  },
  SERVER_ERROR: {
    title: '넥슨 API 오류',
    message: '넥슨 API가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.',
    tone: 'slate',
    apiKeyAction: false
  },
  TIMEOUT: {
    title: '넥슨 API 응답 지연',
    message: '잠시 후 다시 시도해 주세요.',
    tone: 'slate',
    apiKeyAction: false
  },
  NETWORK: {
    title: '인터넷 연결 오류',
    message: '인터넷 연결을 확인해 주세요.',
    tone: 'slate',
    apiKeyAction: false
  }
}

export function nexonErrorPopupContent(kind: NexonApiErrorNoticeKind): NexonErrorPopupContent {
  return CONTENT[kind]
}

/** 팝업 아래에 적는 코드: 넥슨 오류 이름(OPENAPI000xx), 없으면 HTTP 상태, 둘 다 없으면 null */
export function nexonErrorCodeText(notice: NexonApiErrorNotice): string | null {
  if (notice.errorName) return notice.errorName
  if (notice.status !== undefined) return `HTTP ${notice.status}`
  return null
}
