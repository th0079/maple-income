import { createHash } from 'node:crypto'

/**
 * 넥슨 Open API 응답·식별자를 다룰 때 지킬 것 (넥슨 Open API AI 에이전트 가이드 「식별자는 비밀로 취급합니다」·
 * 「HTTP 200이 성공을 뜻하지 않는 경우」)
 */

const HASHED_PREFIX = 'h:'

/** 이미 hashIdentifier로 바꾼 값인지 (넥슨 식별자는 16진수라 'h:'로 시작하지 않는다) */
export function isHashedIdentifier(value: string): boolean {
  return value.startsWith(HASHED_PREFIX)
}

/**
 * 캐시 키·Renderer에 식별자(ocid·ouid) 원문을 넣지 않도록 바꾼 값 ('h:' + SHA-256 앞 32자).
 * 이미 바꾼 값은 그대로 돌려준다 (Renderer가 보낸 대리 값으로 캐시를 찾아도 같은 키)
 */
export function hashIdentifier(identifier: string): string {
  if (isHashedIdentifier(identifier)) return identifier
  return HASHED_PREFIX + createHash('sha256').update(identifier).digest('hex').slice(0, 32)
}

/**
 * 저장하려는 글에 API 키 조각이 섞였는지. 64자 식별자는 뒤 32자가 API 키 뒤 32자와 같은 경우가 있어,
 * 응답을 저장하기 직전에 키의 뒤 32자가 들어 있으면 저장하지 않는다 (키가 32자보다 짧으면 키 전체로 본다)
 */
export function containsApiKeyFragment(text: string, apiKey: string): boolean {
  const fragment = apiKeyFragment(apiKey)
  return !!fragment && text.includes(fragment)
}

/** 검사에 쓰는 API 키 조각 (뒤 32자, 키가 32자 이하면 키 전체). 키가 없으면 null */
function apiKeyFragment(apiKey: string | null | undefined): string | null {
  const key = (apiKey ?? '').trim()
  if (!key) return null
  return key.length > 32 ? key.slice(-32) : key
}

/**
 * 식별자에서 가릴 API 키 조각 (뒤 32자). 64자 식별자의 뒤 32자가 키 뒤 32자와 같은 경우만 막으면 되므로,
 * 키가 32자 이하면 식별자와 겹칠 수 없어 가리지 않는다(null)
 */
function redactableKeyFragment(apiKey: string | null | undefined): string | null {
  const key = (apiKey ?? '').trim()
  return key.length > 32 ? key.slice(-32) : null
}

/** 값이 식별자 하나인 칸 */
const IDENTIFIER_KEYS = new Set(['ocid', 'ouid'])
/** 값이 식별자 목록인 칸 */
const IDENTIFIER_LIST_KEYS = new Set(['previousOcids'])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** 식별자 칸(ocid·ouid·previousOcids)의 문자열만 바꾼 사본 (바뀐 곳이 없으면 같은 객체) */
export function mapIdentifierFields(
  value: unknown,
  convert: (identifier: string) => string
): unknown {
  if (Array.isArray(value)) {
    let changed = false
    const next = value.map((item) => {
      const converted = mapIdentifierFields(item, convert)
      if (converted !== item) changed = true
      return converted
    })
    return changed ? next : value
  }
  if (!isPlainObject(value)) return value

  let next: Record<string, unknown> | null = null
  for (const [key, item] of Object.entries(value)) {
    let converted = item
    if (IDENTIFIER_KEYS.has(key)) {
      if (typeof item === 'string' && item) converted = convert(item)
    } else if (IDENTIFIER_LIST_KEYS.has(key)) {
      if (Array.isArray(item)) {
        const list = item.map((entry) =>
          typeof entry === 'string' && entry ? convert(entry) : entry
        )
        if (list.some((entry, index) => entry !== item[index])) converted = list
      }
    } else {
      converted = mapIdentifierFields(item, convert)
    }
    if (converted !== item) {
      next ??= { ...value }
      next[key] = converted
    }
  }
  return next ?? value
}

/** 앱 밖으로 나가는 데이터(백업 파일·클라우드)에서 API 키 조각 자리에 넣는 표시 */
export const API_KEY_FRAGMENT_PLACEHOLDER = '{{NXOPEN_KEY_TAIL}}'

/**
 * 앱 밖으로 내보낼 데이터에서 식별자 칸의 API 키 조각을 표시로 바꾼 사본. 64자 식별자는 뒤 32자가 API 키 뒤 32자와
 * 같은 경우가 있어, 그대로 내보내면 키의 절반이 백업 파일·클라우드에 남는다. 식별자 칸만 바꾸므로 다른 글
 * (메모·JSON 문법 문자)은 키가 짧아도 깨지지 않는다. 바뀐 곳이 없으면 같은 객체를 돌려준다
 */
export function redactApiKeyFragment<T>(value: T, apiKey: string | null | undefined): T {
  const fragment = redactableKeyFragment(apiKey)
  if (!fragment) return value
  return mapIdentifierFields(value, (identifier) =>
    identifier.includes(fragment)
      ? identifier.split(fragment).join(API_KEY_FRAGMENT_PLACEHOLDER)
      : identifier
  ) as T
}

/** redactApiKeyFragment로 가린 식별자를 지금 API 키로 되돌린 사본. 표시가 없거나 키가 없으면 같은 객체 */
export function restoreApiKeyFragment<T>(value: T, apiKey: string | null | undefined): T {
  if (!redactableKeyFragment(apiKey)) return value
  return mapIdentifierFields(value, (identifier) =>
    restoreIdentifierKeyFragment(identifier, apiKey)
  ) as T
}

/** 식별자 하나에 남은 표시를 지금 API 키 조각으로 (키 없이 백업을 불러온 뒤 키를 넣은 경우) */
export function restoreIdentifierKeyFragment(
  identifier: string,
  apiKey: string | null | undefined
): string {
  const fragment = redactableKeyFragment(apiKey)
  if (!fragment || !identifier.includes(API_KEY_FRAGMENT_PLACEHOLDER)) return identifier
  return identifier.split(API_KEY_FRAGMENT_PLACEHOLDER).join(fragment)
}

/**
 * date를 넣어 부른 캐릭터 조회가 200이지만 '그날 데이터 없음'인지 — 요청한 날짜(date) 말고 모든 칸이 null이다
 * (서비스 시작 전 날짜 등). date 필드로 판정하지 않는다 (date를 생략한 정상 응답도 date가 null)
 */
export function isEmptyDatedResponse(body: unknown): boolean {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false
  const values = Object.entries(body as Record<string, unknown>).filter(([key]) => key !== 'date')
  return values.length > 0 && values.every(([, value]) => value === null)
}
