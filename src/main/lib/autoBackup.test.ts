import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/* 자동 백업 쓰기·건너뛰기·폴더 바꾸기·복원 파일 읽기 (실제 파일을 임시 폴더에 쓴다) */

const state = vi.hoisted(() => ({ userData: '', data: { ledger: 1 } as unknown, virtual: false }))

vi.mock('electron', () => ({ app: { getPath: () => state.userData } }))
vi.mock('../repository/snapshotData', () => ({
  buildSnapshotFile: (exportedAt: string) => ({ app: 'test', exportedAt, data: state.data })
}))
vi.mock('./profiles', () => ({ getActiveProfileId: () => 'profile-a' }))
vi.mock('./virtualTime', () => ({ isVirtualTimeActive: () => state.virtual }))
vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))

type AutoBackup = typeof import('./autoBackup')
let autoBackup: AutoBackup

const defaultDir = (): string => join(state.userData, 'backups', 'auto', 'profile-a')

beforeEach(async () => {
  state.userData = mkdtempSync(join(tmpdir(), 'auto-backup-'))
  state.data = { ledger: 1 }
  state.virtual = false
  vi.resetModules()
  vi.useFakeTimers()
  autoBackup = await import('./autoBackup')
})

afterEach(() => {
  vi.useRealTimers()
  rmSync(state.userData, { recursive: true, force: true })
})

describe('autoBackup', () => {
  it('바뀐 뒤 10분이 지나면 한 번 남기고, 내용이 같으면 다시 남기지 않는다', () => {
    autoBackup.scheduleChangeBackup()
    autoBackup.scheduleChangeBackup()
    vi.advanceTimersByTime(autoBackup.CHANGE_BACKUP_DELAY_MS - 1)
    expect(autoBackup.getAutoBackupStatus().files).toHaveLength(0)
    vi.advanceTimersByTime(1)
    expect(autoBackup.getAutoBackupStatus().files).toHaveLength(1)

    autoBackup.backupBeforeQuit()
    expect(autoBackup.getAutoBackupStatus().files).toHaveLength(1)

    state.data = { ledger: 2 }
    vi.setSystemTime(Date.now() + 1000)
    autoBackup.backupBeforeQuit()
    expect(autoBackup.getAutoBackupStatus().files.map((file) => file.kind)).toEqual([
      'change',
      'change'
    ])
  })

  it('주간 결산 직전 백업은 직전 변경 백업과 내용이 같아도 남긴다', () => {
    autoBackup.backupBeforeQuit()
    vi.setSystemTime(Date.now() + 1000)
    autoBackup.runAutoBackup('weekly')
    expect(
      autoBackup
        .getAutoBackupStatus()
        .files.map((file) => file.kind)
        .sort()
    ).toEqual(['change', 'weekly'])
  })

  it('끄거나 가상 시간 중이면 변경 백업을 남기지 않지만 복원 전 백업은 남긴다', () => {
    autoBackup.setAutoBackupEnabled(false)
    autoBackup.backupBeforeQuit()
    autoBackup.runAutoBackup('weekly')
    expect(autoBackup.getAutoBackupStatus().files).toHaveLength(0)

    autoBackup.setAutoBackupEnabled(true)
    state.virtual = true
    autoBackup.backupBeforeQuit()
    expect(autoBackup.getAutoBackupStatus().files).toHaveLength(0)

    autoBackup.writeAutoBackup('restore')
    expect(autoBackup.getAutoBackupStatus().files.map((file) => file.kind)).toEqual(['restore'])
  })

  it('고른 폴더 아래 계정별 폴더에 남긴다', () => {
    const chosen = join(state.userData, 'cloud-drive')
    autoBackup.setAutoBackupDirectory(chosen)
    autoBackup.writeAutoBackup('restore')
    const status = autoBackup.getAutoBackupStatus()
    expect(status.isCustomDirectory).toBe(true)
    expect(status.directory).toBe(join(chosen, 'Maple Income 자동 백업'))
    expect(readdirSync(join(status.directory, 'profile-a'))).toHaveLength(1)

    autoBackup.setAutoBackupDirectory(null)
    expect(autoBackup.getAutoBackupStatus()).toMatchObject({ isCustomDirectory: false, files: [] })
  })

  it('고른 폴더에 쓰지 못하면 기본 폴더에 남기고 알린다', () => {
    const chosen = join(state.userData, 'removable')
    autoBackup.setAutoBackupDirectory(chosen)
    // 고른 폴더 자리에 파일을 두어 하위 폴더를 만들 수 없게 한다
    rmSync(chosen, { recursive: true, force: true })
    writeFileSync(chosen, '')
    autoBackup.writeAutoBackup('restore')
    expect(readdirSync(defaultDir())).toHaveLength(1)
    expect(autoBackup.getAutoBackupStatus().lastError).toBe(
      '백업 폴더에 저장하지 못해 기본 폴더에 저장했습니다.'
    )
  })

  it('복원은 지금 계정 폴더의 자동 백업 이름만 읽는다', () => {
    autoBackup.writeAutoBackup('restore')
    const [file] = autoBackup.getAutoBackupStatus().files
    expect(autoBackup.readAutoBackupFile(file.fileName)).toMatchObject({ data: { ledger: 1 } })
    expect(() => autoBackup.readAutoBackupFile(`../${file.fileName}`)).toThrow(
      '자동 백업 파일이 아닙니다.'
    )
    expect(() =>
      autoBackup.readAutoBackupFile('auto-change-2020-01-01T00-00-00-000Z.json')
    ).toThrow('백업 파일을 찾을 수 없습니다.')
  })
})
