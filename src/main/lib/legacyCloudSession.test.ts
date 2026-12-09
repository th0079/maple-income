import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ userData: '' }))

vi.mock('electron', () => ({ app: { getPath: () => state.userData } }))
vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))

const { removeLegacyCloudSession, LEGACY_CLOUD_SESSION_FILES } =
  await import('./legacyCloudSession')

describe('예전 클라우드 로그인 세션 파일 정리', () => {
  beforeEach(() => {
    state.userData = mkdtempSync(join(tmpdir(), 'legacy-cloud-session-'))
  })

  afterEach(() => {
    rmSync(state.userData, { recursive: true, force: true })
  })

  it('남아 있는 세션 파일을 모두 지운다', () => {
    for (const name of LEGACY_CLOUD_SESSION_FILES) {
      writeFileSync(join(state.userData, name), '{}')
    }
    removeLegacyCloudSession()
    for (const name of LEGACY_CLOUD_SESSION_FILES) {
      expect(existsSync(join(state.userData, name))).toBe(false)
    }
  })

  it('다른 파일은 건드리지 않고, 세션 파일이 없어도 오류 없이 끝난다', () => {
    const other = join(state.userData, 'config.json')
    writeFileSync(other, '{}')
    expect(() => removeLegacyCloudSession()).not.toThrow()
    expect(existsSync(other)).toBe(true)
  })
})
