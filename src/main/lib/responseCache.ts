import { app } from 'electron'
import { createHash } from 'crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'fs/promises'
import { join } from 'path'
import { RESPONSE_CACHED_AT_KEY } from '@shared/responseCache'
import { NexonApiError, type NexonErrorCode } from './nexonErrors'
import { containsApiKeyFragment, hashIdentifier } from './nexonResponse'
import { NEXON_RESPONSE_CACHE_DIR, getActiveProfileId } from './profiles'

/**
 * 넥슨 응답 파일 캐시 — 캐시 키는 (API 경로, 캐릭터 식별자, 날짜) (CLAUDE.md 넥슨 API 규칙).
 * userData/nexon-response-cache/<계정>/<키 sha256>.json, 식별자는 원문 대신 대리 값으로 키에 넣는다.
 * - 최신 데이터(착용 장비·캐시·뷰티·안드로이드·펫): 넥슨을 먼저 부르고, 점검·서버 오류·지연·호출량 초과·네트워크
 *   오류면 마지막 응답에 저장 시각(RESPONSE_CACHED_AT_KEY)을 붙여 돌려준다
 * - 지난 날짜 데이터(캐릭터 히스토리): 바뀌지 않으므로 저장본이 있으면 넥슨을 부르지 않는다
 * 넥슨 이용 의무(받아 쌓은 데이터는 30일 안에 갱신)에 맞춰 30일이 지난 저장본은 지우고 쓰지 않는다
 */
export const RESPONSE_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

/** 저장본으로 대신 보여 줄 실패 (데이터가 없다는 응답·키 오류는 넥슨 답을 그대로 따른다) */
const FALLBACK_CODES = new Set<NexonErrorCode>([
  'MAINTENANCE',
  'SERVER_ERROR',
  'TIMEOUT',
  'RATE_LIMIT'
])

export function shouldUseCachedResponse(error: unknown): boolean {
  if (error instanceof NexonApiError) return FALLBACK_CODES.has(error.code)
  // fetch 네트워크 오류 (인터넷 끊김 등)
  return error instanceof Error && error.name === 'TypeError'
}

interface CacheEntry {
  savedAt: string
  data: unknown
}

export interface ResponseCacheKey {
  path: string
  /** 캐릭터 식별자 (원문이든 대리 값이든 같은 키) */
  ocid: string
  date?: string
}

function cacheFilePath(dir: string, key: ResponseCacheKey): string {
  const raw = `${key.path}|${hashIdentifier(key.ocid)}|${key.date ?? ''}`
  return join(dir, `${createHash('sha256').update(raw).digest('hex')}.json`)
}

/** 저장본 (없거나 깨졌거나 30일이 지났으면 null — 지난 것은 지운다) */
export async function readResponseCache(
  dir: string,
  key: ResponseCacheKey,
  now: number = Date.now()
): Promise<CacheEntry | null> {
  const path = cacheFilePath(dir, key)
  let entry: CacheEntry
  try {
    entry = JSON.parse(await readFile(path, 'utf8')) as CacheEntry
  } catch {
    return null
  }
  const savedAt = Date.parse(entry?.savedAt ?? '')
  if (!Number.isFinite(savedAt) || entry.data === undefined || entry.data === null) return null
  if (now - savedAt > RESPONSE_CACHE_MAX_AGE_MS) {
    await rm(path, { force: true }).catch(() => undefined)
    return null
  }
  return entry
}

/** 응답을 저장한다. API 키 조각이 섞였으면 저장하지 않고 false (저장 실패는 조회를 막지 않는다) */
export async function writeResponseCache(
  dir: string,
  key: ResponseCacheKey,
  data: unknown,
  apiKey: string,
  now: number = Date.now()
): Promise<boolean> {
  const text = JSON.stringify({ savedAt: new Date(now).toISOString(), data } satisfies CacheEntry)
  if (containsApiKeyFragment(text, apiKey)) return false
  try {
    await mkdir(dir, { recursive: true })
    const path = cacheFilePath(dir, key)
    const temp = `${path}.tmp`
    await writeFile(temp, text, 'utf8')
    await rename(temp, path)
    return true
  } catch {
    return false
  }
}

/** 저장본 응답에 저장 시각을 붙인다 (객체 응답만, 화면이 `저장된 정보`를 표시한다) */
export function withCachedAt(data: unknown, savedAt: string): unknown {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data
  return { ...(data as Record<string, unknown>), [RESPONSE_CACHED_AT_KEY]: savedAt }
}

/** 지금 계정의 캐시 폴더 */
export function activeResponseCacheDir(): string {
  return join(app.getPath('userData'), NEXON_RESPONSE_CACHE_DIR, getActiveProfileId())
}

/** 최신 데이터: 넥슨 먼저, 성공하면 저장하고, 대신 보여 줄 실패면 저장본(저장 시각 붙임), 없으면 그대로 던진다 */
export async function fetchWithFallback(
  dir: string,
  key: ResponseCacheKey,
  apiKey: string,
  fetcher: () => Promise<unknown>
): Promise<unknown> {
  try {
    const data = await fetcher()
    if (data !== null && data !== undefined) await writeResponseCache(dir, key, data, apiKey)
    return data
  } catch (error) {
    if (!shouldUseCachedResponse(error)) throw error
    const cached = await readResponseCache(dir, key)
    if (!cached) throw error
    return withCachedAt(cached.data, cached.savedAt)
  }
}

/**
 * 지난 날짜 데이터: 저장본이 있으면 그대로, 없으면 넥슨을 불러 데이터가 있을 때만 저장한다.
 * fresh면 저장본을 건너뛰고 넥슨을 부른다 (30일 갱신 의무를 지키는 성장 기록 갱신 — 저장본으로 갱신하면 안 된다)
 */
export async function fetchCacheFirst(
  dir: string,
  key: ResponseCacheKey,
  apiKey: string,
  fetcher: () => Promise<unknown>,
  options: { fresh?: boolean } = {}
): Promise<unknown> {
  const cached = options.fresh ? null : await readResponseCache(dir, key)
  if (cached) return cached.data
  const data = await fetcher()
  if (data !== null && data !== undefined) await writeResponseCache(dir, key, data, apiKey)
  return data
}
