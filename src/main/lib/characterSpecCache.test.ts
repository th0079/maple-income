import { mkdtemp, readdir, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() } }))
vi.mock('./nexonClient', () => ({ requireApiKey: () => KEY }))
vi.mock('./logger', () => ({
  createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() })
}))
vi.mock('./profiles', () => ({
  CHARACTER_SPEC_CACHE_DIR: 'character-spec-cache',
  getActiveProfileId: () => 'profile-a'
}))

import { SPEC_CACHE_MAX_AGE_MS, readSpecCacheFile, writeSpecCacheFile } from './characterSpecCache'

const KEY = 'test_0123456789abcdef0123456789abcdef'
let dir: string
const NOW = Date.parse('2026-11-19T12:00:00Z')

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'spec-cache-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('캐릭터 스펙 캐시', () => {
  it('저장한 조회 결과를 저장 시각과 함께 읽는다, 파일 이름에 캐릭터 id를 남기지 않는다', async () => {
    await writeSpecCacheFile(dir, 'char-1', { stat: { a: 1 }, basic: null }, KEY, NOW)
    const entry = await readSpecCacheFile(dir, 'char-1', NOW + 1000)
    expect(entry).toEqual({
      savedAt: new Date(NOW).toISOString(),
      data: { stat: { a: 1 }, basic: null }
    })
    const files = await readdir(dir)
    expect(files).toHaveLength(1)
    expect(files[0]).not.toContain('char-1')
    expect(await readSpecCacheFile(dir, 'char-2', NOW)).toBeNull()
  })

  it('30일이 지난 캐시는 지우고 쓰지 않는다', async () => {
    await writeSpecCacheFile(dir, 'char-1', { stat: {} }, KEY, NOW)
    expect(await readSpecCacheFile(dir, 'char-1', NOW + SPEC_CACHE_MAX_AGE_MS + 1)).toBeNull()
    expect(await readdir(dir)).toHaveLength(0)
  })

  it('잘못된 캐릭터 id·데이터는 거부한다', async () => {
    await expect(writeSpecCacheFile(dir, '../x', { stat: {} }, KEY)).rejects.toThrow()
    await expect(writeSpecCacheFile(dir, 'char-1', null, KEY)).rejects.toThrow()
    await expect(writeSpecCacheFile(dir, 'char-1', [1], KEY)).rejects.toThrow()
    await expect(readSpecCacheFile(dir, 42)).rejects.toThrow()
  })
  it('API 키 조각이 섞인 데이터는 저장하지 않는다', async () => {
    const written = await writeSpecCacheFile(
      dir,
      'char-1',
      { stat: { note: `x${KEY.slice(-32)}x` } },
      KEY,
      NOW
    )
    expect(written).toBe(false)
    expect(await readdir(dir).catch(() => [])).toHaveLength(0)
  })
})
