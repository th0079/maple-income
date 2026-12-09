/**
 * 넥슨 API가 실패해(점검 등) Main이 마지막 응답(저장본)을 대신 돌려줄 때 응답에 붙이는 칸 — 값은 저장 시각(ISO).
 * 화면은 이 칸이 있으면 `저장된 정보 · 시각`을 표시한다 (lib/responseCache.ts)
 */
export const RESPONSE_CACHED_AT_KEY = '_cachedAt'

/** 응답이 저장본이면 저장 시각, 아니면 null */
export function responseCachedAt(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null
  const value = (response as Record<string, unknown>)[RESPONSE_CACHED_AT_KEY]
  return typeof value === 'string' ? value : null
}
