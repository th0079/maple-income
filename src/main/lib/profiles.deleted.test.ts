import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_PROFILES } from '@shared/types'

/* 계정 지우기 → 지운 계정 목록 → 되살리기 (실제 파일을 임시 폴더에서 옮긴다) */

const userData = vi.hoisted(() => ({ dir: '' }))

vi.mock('electron', () => ({
  app: { getPath: () => userData.dir, isPackaged: true }
}))
// 계정 요약(캐릭터 수)은 SQLite를 읽는데 테스트에서는 열지 않는다 — 읽지 못하면 비어 있는 것으로 본다
vi.mock('better-sqlite3', () => ({
  default: class {
    constructor() {
      throw new Error('테스트에서는 SQLite를 열지 않는다')
    }
  }
}))
vi.mock('../repository/sqliteRepository', () => ({
  getDefaultSqliteDatabasePath: () => join(userData.dir, 'app-data.db')
}))
// 가상 시간 모듈은 설정 저장소(electron-store)까지 불러와서 대신한다
vi.mock('./virtualTime', () => ({
  getNow: () => new Date(),
  isVirtualTimeActive: () => false
}))
vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))

type Profiles = typeof import('./profiles')
let profiles: Profiles

const deletedDir = (): string => join(userData.dir, 'backups', 'deleted-profiles')

/** 계정을 만들고 데이터 파일(.db·-wal)을 둔다 */
function createWithFiles(label: string): string {
  const { id } = profiles.createProfileRecord(label)
  const path = profiles.profileDatabasePath(id)
  writeFileSync(path, 'db')
  writeFileSync(`${path}-wal`, 'wal')
  return id
}

beforeEach(async () => {
  userData.dir = mkdtempSync(join(tmpdir(), 'msi-profiles-'))
  // 계정 목록을 모듈 안에 들고 있어서 테스트마다 새로 불러온다
  vi.resetModules()
  profiles = await import('./profiles')
})

afterEach(() => {
  rmSync(userData.dir, { recursive: true, force: true })
})

describe('지운 계정 되살리기', () => {
  it('지운 계정은 이름과 함께 목록에 나오고, 되살리면 파일·이름이 돌아온다', () => {
    const id = createWithFiles('부계')
    profiles.deleteProfileRecord(id)

    expect(existsSync(profiles.profileDatabasePath(id))).toBe(false)
    const [deleted] = profiles.listDeletedProfileRecords()
    expect(deleted).toMatchObject({ profileId: id, label: '부계', characterCount: 0 })
    expect(deleted.backupId.startsWith(`${id}-`)).toBe(true)

    const restored = profiles.restoreDeletedProfileRecord(deleted.backupId)
    expect(restored).toMatchObject({ id, label: '부계' })
    expect(existsSync(profiles.profileDatabasePath(id))).toBe(true)
    expect(existsSync(`${profiles.profileDatabasePath(id)}-wal`)).toBe(true)
    expect(profiles.getProfileRegistry().profiles.map((p) => p.id)).toContain(id)
    // 백업 폴더에는 아무것도 남지 않는다 (이름 .json 포함)
    expect(readdirSync(deletedDir())).toEqual([])
    expect(profiles.listDeletedProfileRecords()).toEqual([])
  })

  it('이름을 남기기 전에 지운 계정이나 이름이 겹치면 "복구 N"', () => {
    const first = createWithFiles('부계')
    profiles.deleteProfileRecord(first)
    rmSync(join(deletedDir(), `${profiles.listDeletedProfileRecords()[0].backupId}.json`))
    expect(profiles.listDeletedProfileRecords()[0].label).toBeNull()
    expect(
      profiles.restoreDeletedProfileRecord(profiles.listDeletedProfileRecords()[0].backupId).label
    ).toBe('복구 1')

    const second = createWithFiles('창고')
    profiles.deleteProfileRecord(second)
    profiles.createProfileRecord('창고')
    expect(
      profiles.restoreDeletedProfileRecord(profiles.listDeletedProfileRecords()[0].backupId).label
    ).toBe('복구 2')
  })

  it('계정 수가 다 찼으면 거부하고 파일은 옮기지 않는다', () => {
    const id = createWithFiles('부계')
    profiles.deleteProfileRecord(id)
    for (let n = profiles.getProfileRegistry().profiles.length; n < MAX_PROFILES; n += 1) {
      profiles.createProfileRecord(`계정 ${n + 1}`)
    }
    const [deleted] = profiles.listDeletedProfileRecords()
    expect(() => profiles.restoreDeletedProfileRecord(deleted.backupId)).toThrow(
      `계정은 최대 ${MAX_PROFILES}개까지`
    )
    expect(existsSync(profiles.profileDatabasePath(id))).toBe(false)
    expect(profiles.listDeletedProfileRecords()).toHaveLength(1)
  })

  it('완전 삭제하면 데이터 파일·이름 .json이 모두 사라지고 다른 지운 계정은 남는다', () => {
    const first = createWithFiles('부계')
    const second = createWithFiles('창고')
    profiles.deleteProfileRecord(first)
    profiles.deleteProfileRecord(second)
    const target = profiles.listDeletedProfileRecords().find((item) => item.profileId === first)!

    // 그 계정의 캐릭터 스펙 캐시도 함께 지운다 (다른 계정 캐시는 남긴다)
    const cacheDir = (id: string): string =>
      join(userData.dir, profiles.CHARACTER_SPEC_CACHE_DIR, id)
    const responseDir = join(userData.dir, profiles.NEXON_RESPONSE_CACHE_DIR, first)
    mkdirSync(cacheDir(first), { recursive: true })
    mkdirSync(cacheDir(second), { recursive: true })
    mkdirSync(responseDir, { recursive: true })
    profiles.purgeDeletedProfileRecord(target.backupId)
    expect(existsSync(cacheDir(first))).toBe(false)
    expect(existsSync(responseDir)).toBe(false)
    expect(existsSync(cacheDir(second))).toBe(true)
    expect(readdirSync(deletedDir()).some((name) => name.startsWith(target.backupId))).toBe(false)
    expect(profiles.listDeletedProfileRecords().map((item) => item.profileId)).toEqual([second])
    expect(() => profiles.purgeDeletedProfileRecord(target.backupId)).toThrow(
      '지운 계정을 찾을 수 없습니다.'
    )
  })

  it('형식이 다르거나 없는 백업 이름은 거부한다 (경로를 넘을 수 없다)', () => {
    expect(() => profiles.purgeDeletedProfileRecord('../app-data')).toThrow(
      '지운 계정을 찾을 수 없습니다.'
    )
    expect(() => profiles.restoreDeletedProfileRecord('../app-data')).toThrow(
      '지운 계정을 찾을 수 없습니다.'
    )
    expect(() =>
      profiles.restoreDeletedProfileRecord('abcdef123456-2026-10-06T18-09-30-784Z')
    ).toThrow('지운 계정을 찾을 수 없습니다.')
    expect(() => profiles.restoreDeletedProfileRecord(42)).toThrow('지운 계정을 찾을 수 없습니다.')
  })
})

describe('계정 목록 요약', () => {
  it('메이플 ID 수는 캐릭터들의 서로 다른 메이플 ID 묶음 키 수 (모르는 캐릭터는 빼고)', () => {
    const summary = profiles.summarizeProfileState({
      characters: [
        { name: '본캐', mapleIdGroup: 'm:main' },
        { name: '부캐', mapleIdGroup: 'm:main' },
        { name: '다른ID', mapleIdGroup: 'm:side' },
        { name: '모름', mapleIdGroup: null },
        { name: '예전 캐릭터' }
      ],
      settings: { apiKey: 'key', mapleIdNames: { 'm:main': '본계정', 'm:bad': 3 } }
    })
    expect(summary).toMatchObject({ characterCount: 5, mapleIdCount: 2, hasApiKey: true })
    // 펼쳐 볼 메이플 ID 캐릭터는 메이플 ID를 아는 캐릭터만 (이름·레벨·월드·묶음 키)
    expect(summary.mapleIdCharacters.map((character) => character.name)).toEqual([
      '본캐',
      '부캐',
      '다른ID'
    ])
    expect(summary.mapleIdNames).toEqual({ 'm:main': '본계정' })
    expect(profiles.summarizeProfileState({ characters: null, settings: null })).toEqual({
      characterCount: 0,
      mapleIdCount: 0,
      mapleIdCharacters: [],
      mapleIdNames: {},
      hasApiKey: false
    })
  })
})
