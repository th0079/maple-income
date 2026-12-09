import { mkdtemp, readdir, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
vi.mock('./profiles', () => ({
  NEXON_RESPONSE_CACHE_DIR: 'nexon-response-cache',
  getActiveProfileId: () => 'profile-a'
}))

import { RESPONSE_CACHED_AT_KEY, responseCachedAt } from '@shared/responseCache'
import { NexonApiError } from './nexonErrors'
import {
  RESPONSE_CACHE_MAX_AGE_MS,
  fetchCacheFirst,
  fetchWithFallback,
  readResponseCache,
  writeResponseCache
} from './responseCache'

const KEY = 'test_0123456789abcdef0123456789abcdef'
const equipment = { path: 'character/item-equipment', ocid: 'ocid-1' }
let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'response-cache-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('넥슨 응답 캐시 — 최신 데이터 (착용 장비 등)', () => {
  it('성공하면 저장하고, 점검·네트워크 오류면 저장본에 저장 시각을 붙여 돌려준다', async () => {
    await fetchWithFallback(dir, equipment, KEY, async () => ({ item_equipment: [1] }))
    const maintenance = await fetchWithFallback(dir, equipment, KEY, async () => {
      throw new NexonApiError('MAINTENANCE')
    })
    expect(maintenance).toMatchObject({ item_equipment: [1] })
    expect(responseCachedAt(maintenance)).toEqual(expect.any(String))
    const offline = await fetchWithFallback(dir, equipment, KEY, async () => {
      throw new TypeError('fetch failed')
    })
    expect(offline).toHaveProperty(RESPONSE_CACHED_AT_KEY)
  })

  it('데이터 없음·키 오류는 넥슨 답을 그대로, 저장본이 없으면 오류를 그대로 던진다', async () => {
    await fetchWithFallback(dir, equipment, KEY, async () => ({ item_equipment: [1] }))
    await expect(
      fetchWithFallback(dir, equipment, KEY, async () => {
        throw new NexonApiError('INVALID_KEY')
      })
    ).rejects.toMatchObject({ code: 'INVALID_KEY' })
    await expect(
      fetchWithFallback(dir, { ...equipment, ocid: 'other' }, KEY, async () => {
        throw new NexonApiError('MAINTENANCE')
      })
    ).rejects.toMatchObject({ code: 'MAINTENANCE' })
  })

  it('파일 이름에 식별자를 남기지 않고, API 키 조각이 섞인 응답은 저장하지 않는다', async () => {
    await writeResponseCache(dir, equipment, { a: 1 }, KEY)
    const [file] = await readdir(dir)
    expect(file).not.toContain('ocid-1')
    expect(
      await writeResponseCache(dir, { ...equipment, ocid: 'x' }, { k: KEY.slice(-32) }, KEY)
    ).toBe(false)
  })

  it('30일이 지난 저장본은 지우고 쓰지 않는다', async () => {
    const now = Date.parse('2026-11-20T00:00:00Z')
    await writeResponseCache(dir, equipment, { a: 1 }, KEY, now)
    expect(await readResponseCache(dir, equipment, now + 1000)).not.toBeNull()
    expect(await readResponseCache(dir, equipment, now + RESPONSE_CACHE_MAX_AGE_MS + 1)).toBeNull()
    expect(await readdir(dir)).toHaveLength(0)
  })
})

describe('넥슨 응답 캐시 — 지난 날짜 (캐릭터 히스토리)', () => {
  it('저장본이 있으면 넥슨을 부르지 않고, 데이터가 없던 날(null)은 저장하지 않는다', async () => {
    const dated = { path: 'character/basic', ocid: 'ocid-1', date: '2026-11-10' }
    const fetcher = vi.fn(async () => ({ character_level: 280 }))
    expect(await fetchCacheFirst(dir, dated, KEY, fetcher)).toEqual({ character_level: 280 })
    expect(await fetchCacheFirst(dir, dated, KEY, fetcher)).toEqual({ character_level: 280 })
    expect(fetcher).toHaveBeenCalledTimes(1)

    const empty = { ...dated, date: '2026-11-11' }
    const none = vi.fn(async () => null)
    expect(await fetchCacheFirst(dir, empty, KEY, none)).toBeNull()
    await fetchCacheFirst(dir, empty, KEY, none)
    expect(none).toHaveBeenCalledTimes(2)
    // fresh(성장 기록 30일 갱신)는 저장본을 건너뛰고 부르고, 받은 응답으로 저장본을 새로 쓴다
    const refreshed = vi.fn(async () => ({ character_level: 281 }))
    expect(await fetchCacheFirst(dir, dated, KEY, refreshed, { fresh: true })).toEqual({
      character_level: 281
    })
    expect(refreshed).toHaveBeenCalledTimes(1)
    expect((await readResponseCache(dir, dated))?.data).toEqual({ character_level: 281 })
    // 날짜가 다르면 다른 키
    expect(await readResponseCache(dir, { ...dated, date: '2026-11-12' })).toBeNull()
  })
})
