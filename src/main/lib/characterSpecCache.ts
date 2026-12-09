import { app } from 'electron'
import { createHash } from 'crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'fs/promises'
import { join } from 'path'
import type { CharacterSpecCacheEntry } from '@shared/types'
import { CHARACTER_SPEC_CACHE_DIR, getActiveProfileId } from './profiles'
import { requireApiKey } from './nexonClient'
import { containsApiKeyFragment } from './nexonResponse'
import { createLogger } from './logger'

const logger = createLogger('characterSpecCache')

/**
 * 캐릭터 스펙 화면의 마지막 조회 결과 (API 점검·네트워크 오류 때 대신 보여 준다).
 * userData/character-spec-cache/<계정>/<캐릭터 id 해시>.json — 파일 이름에 캐릭터 식별자를 그대로 남기지 않는다.
 * 넥슨 이용 의무(받아 쌓은 데이터는 30일 안에 갱신)에 맞춰 30일이 지난 캐시는 지우고 쓰지 않는다.
 * 식별자는 Renderer가 받은 대리 값 그대로 저장되고, 저장 직전에 API 키 조각이 섞였는지 검사한다
 */
export const SPEC_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
/** 한 캐릭터 캐시의 최대 크기 (스킬 목록까지 넣어도 수백 KB) */
const MAX_CACHE_BYTES = 8 * 1024 * 1024
const CHARACTER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

function cacheFilePath(dir: string, characterId: string): string {
  const hash = createHash('sha256').update(characterId).digest('hex')
  return join(dir, `${hash}.json`)
}

function assertCharacterId(characterId: unknown): asserts characterId is string {
  if (typeof characterId !== 'string' || !CHARACTER_ID_PATTERN.test(characterId)) {
    throw new Error('잘못된 캐릭터입니다.')
  }
}

/** 저장된 캐시 (없거나 깨졌거나 30일이 지났으면 null — 지난 것은 지운다) */
export async function readSpecCacheFile(
  dir: string,
  characterId: unknown,
  now: number = Date.now()
): Promise<CharacterSpecCacheEntry | null> {
  assertCharacterId(characterId)
  const path = cacheFilePath(dir, characterId)
  let entry: CharacterSpecCacheEntry
  try {
    entry = JSON.parse(await readFile(path, 'utf8')) as CharacterSpecCacheEntry
  } catch {
    return null
  }
  const savedAt = Date.parse(entry?.savedAt ?? '')
  if (!Number.isFinite(savedAt) || typeof entry.data !== 'object' || entry.data === null) {
    return null
  }
  if (now - savedAt > SPEC_CACHE_MAX_AGE_MS) {
    await rm(path, { force: true }).catch(() => undefined)
    return null
  }
  return entry
}

/** 조회 결과를 저장한다 (임시 파일에 쓰고 바꿔 끼워, 쓰다 끊겨도 앞 캐시가 깨지지 않는다) */
export async function writeSpecCacheFile(
  dir: string,
  characterId: unknown,
  data: unknown,
  apiKey: string,
  now: number = Date.now()
): Promise<boolean> {
  assertCharacterId(characterId)
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Error('잘못된 스펙 데이터입니다.')
  }
  const entry: CharacterSpecCacheEntry = {
    savedAt: new Date(now).toISOString(),
    data: data as Record<string, unknown>
  }
  const text = JSON.stringify(entry)
  if (Buffer.byteLength(text, 'utf8') > MAX_CACHE_BYTES) {
    throw new Error('스펙 데이터가 너무 큽니다.')
  }
  // 저장 직전 검사: API 키 조각이 섞였으면 저장하지 않는다 (강화 기록 캐시와 같은 규칙)
  if (containsApiKeyFragment(text, apiKey)) return false
  await mkdir(dir, { recursive: true })
  const path = cacheFilePath(dir, characterId)
  const temp = `${path}.tmp`
  await writeFile(temp, text, 'utf8')
  await rename(temp, path)
  return true
}

/** 지금 계정의 캐시 폴더 */
function activeCacheDir(): string {
  return join(app.getPath('userData'), CHARACTER_SPEC_CACHE_DIR, getActiveProfileId())
}

export function readCharacterSpecCache(
  characterId: unknown
): Promise<CharacterSpecCacheEntry | null> {
  return readSpecCacheFile(activeCacheDir(), characterId)
}

export async function writeCharacterSpecCache(characterId: unknown, data: unknown): Promise<void> {
  const written = await writeSpecCacheFile(activeCacheDir(), characterId, data, requireApiKey())
  if (!written) logger.warn('character spec cache write skipped: data contains an API key fragment')
}
