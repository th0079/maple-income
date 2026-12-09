import { describe, expect, it } from 'vitest'
import type { CharacterBossEntry } from './types'
import {
  isManualMonthlyLock,
  migrateLegacyLock,
  migrateLegacyLocks,
  stripLockSuffix
} from './bossLock'

describe('isManualMonthlyLock', () => {
  it('그 달 1일 00:00 KST에 #locked가 붙은 값만 수동 잠금으로 본다', () => {
    expect(isManualMonthlyLock('2026-09-30T15:00:00.000Z#locked')).toBe(true) // 10월
    expect(isManualMonthlyLock('2026-10-31T15:00:00.000Z#locked')).toBe(true) // 11월
  })

  it('실제 클리어 시각에 붙은 자동 잠금, 접미사 없는 값, 잘못된 값은 수동 잠금이 아니다', () => {
    expect(isManualMonthlyLock('2026-10-03T12:00:00.000Z#locked')).toBe(false)
    expect(isManualMonthlyLock('2026-09-30T15:00:00.000Z')).toBe(false)
    expect(isManualMonthlyLock('not-a-date#locked')).toBe(false)
  })
})

describe('stripLockSuffix', () => {
  it('#locked를 뗀 시각을 돌려준다', () => {
    expect(stripLockSuffix('2026-10-03T12:00:00.000Z#locked')).toBe('2026-10-03T12:00:00.000Z')
    expect(stripLockSuffix('2026-10-03T12:00:00.000Z')).toBe('2026-10-03T12:00:00.000Z')
  })
})

describe('migrateLegacyLock', () => {
  const base = {
    bossKey: '검은 마법사__하드',
    partySize: 1,
    isCleared: true,
    pendingWeeklySnapshotClearedAt: null,
    clearState: 'locked' as const
  }

  it('수동 잠금 값은 manualLockMonth로 옮기고 clearedAt을 비운다', () => {
    expect(migrateLegacyLock({ ...base, clearedAt: '2026-09-30T15:00:00.000Z#locked' })).toEqual({
      ...base,
      clearedAt: null,
      manualLockMonth: '2026-10'
    })
  })

  it('자동 잠금은 접미사만 떼고, pending의 지난 달 수동 잠금은 지운다', () => {
    const migrated: CharacterBossEntry = migrateLegacyLock({
      ...base,
      clearedAt: '2026-10-03T12:00:00.000Z#locked',
      pendingWeeklySnapshotClearedAt: '2026-08-31T15:00:00.000Z#locked'
    })
    expect(migrated.clearedAt).toBe('2026-10-03T12:00:00.000Z')
    expect(migrated.pendingWeeklySnapshotClearedAt).toBeNull()
    expect(migrated.manualLockMonth).toBeUndefined()
  })

  it('바꿀 것이 없으면 같은 객체·배열을 돌려준다', () => {
    const entry = { ...base, clearedAt: '2026-10-03T12:00:00.000Z' }
    expect(migrateLegacyLock(entry)).toBe(entry)
    const entries = [entry]
    expect(migrateLegacyLocks(entries)).toBe(entries)
  })
})
