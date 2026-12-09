import { describe, expect, it } from 'vitest'
import {
  buildAutoBackupFileName,
  parseAutoBackupFileName,
  selectExpiredAutoBackups
} from './autoBackupPolicy'

const name = (kind: string, iso: string): string => `auto-${kind}-${iso.replace(/[:.]/g, '-')}.json`

describe('autoBackup 파일 이름', () => {
  it('만든 이름을 다시 읽으면 종류와 시각이 그대로다', () => {
    const now = new Date('2026-11-04T12:34:56.789Z')
    const fileName = buildAutoBackupFileName('weekly', now)
    expect(fileName).toBe('auto-weekly-2026-11-04T12-34-56-789Z.json')
    expect(parseAutoBackupFileName(fileName)).toEqual({ fileName, kind: 'weekly', createdAt: now })
  })

  it('자동 백업 이름이 아니거나 경로가 섞이면 받지 않는다', () => {
    expect(parseAutoBackupFileName('../auto-change-2026-11-04T12-34-56-789Z.json')).toBeNull()
    expect(parseAutoBackupFileName('auto-change-2026-11-04T12-34-56-789Z.json/x')).toBeNull()
    expect(parseAutoBackupFileName('auto-other-2026-11-04T12-34-56-789Z.json')).toBeNull()
    expect(parseAutoBackupFileName('maplestory-income-backup.json')).toBeNull()
    expect(parseAutoBackupFileName(42)).toBeNull()
  })
})

describe('selectExpiredAutoBackups', () => {
  it('변경 백업은 최근 3개와 최근 7일의 하루 마지막 것만 남긴다', () => {
    const files: string[] = []
    // 11/1~11/10(KST) 하루에 두 번씩 (KST 09:00·21:00 = UTC 00:00·12:00)
    for (let day = 1; day <= 10; day += 1) {
      const date = `2026-11-${String(day).padStart(2, '0')}`
      files.push(name('change', `${date}T00:00:00.000Z`), name('change', `${date}T12:00:00.000Z`))
    }
    const expired = new Set(selectExpiredAutoBackups(files))
    const kept = files.filter((file) => !expired.has(file))
    expect(kept.sort()).toEqual(
      [
        // 최근 3개
        name('change', '2026-11-10T12:00:00.000Z'),
        name('change', '2026-11-10T00:00:00.000Z'),
        name('change', '2026-11-09T12:00:00.000Z'),
        // 11/4~11/8 하루 마지막 것 (11/9·11/10은 위에 이미 있음)
        name('change', '2026-11-08T12:00:00.000Z'),
        name('change', '2026-11-07T12:00:00.000Z'),
        name('change', '2026-11-06T12:00:00.000Z'),
        name('change', '2026-11-05T12:00:00.000Z'),
        name('change', '2026-11-04T12:00:00.000Z')
      ].sort()
    )
  })

  it('하루 경계는 KST 자정이다', () => {
    // UTC 11/4 15:30 = KST 11/5 00:30 → 11/5의 백업
    const files = [
      name('change', '2026-11-04T14:30:00.000Z'),
      name('change', '2026-11-04T15:30:00.000Z')
    ]
    for (let i = 0; i < 3; i += 1) files.push(name('change', `2026-11-20T0${i}:00:00.000Z`))
    expect(selectExpiredAutoBackups(files)).toEqual([])
  })

  it('주간 결산 8개 · 복원 전 3개 · 보정 전 3개를 종류마다 따로 센다', () => {
    const weekly = Array.from({ length: 10 }, (_, i) =>
      name('weekly', `2026-0${Math.floor(i / 5) + 1}-1${i % 5}T00:00:00.000Z`)
    )
    const restore = Array.from({ length: 4 }, (_, i) =>
      name('restore', `2026-11-0${i + 1}T00:00:00.000Z`)
    )
    const migration = [name('migration', '2026-11-01T00:00:00.000Z')]
    const expired = selectExpiredAutoBackups([...weekly, ...restore, ...migration, 'notes.txt'])
    expect(expired.sort()).toEqual(
      [
        name('weekly', '2026-01-10T00:00:00.000Z'),
        name('weekly', '2026-01-11T00:00:00.000Z'),
        name('restore', '2026-11-01T00:00:00.000Z')
      ].sort()
    )
  })
})
