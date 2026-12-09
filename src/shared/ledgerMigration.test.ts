import { describe, expect, it } from 'vitest'
import type { LedgerEntry } from './types'
import { migrateLedgerCategoryName, migrateLedgerEntries } from './ledgerMigration'

const baseEntry = (overrides: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id: 'entry-1',
  type: 'expense',
  category: '스타포스 강화',
  amount: 100_000_000,
  description: '메모',
  characterId: 'char-1',
  worldName: '스카니아',
  date: '2026-11-01T00:00:00.000Z',
  ...overrides
})

describe('migrateLedgerCategoryName', () => {
  it('스킬코어 강화를 솔 에르다 조각 구매로 변환하고 기존 기타 레거시 이름도 변환한다', () => {
    expect(migrateLedgerCategoryName('스킬코어 강화')).toBe('솔 에르다 조각 구매')
    expect(migrateLedgerCategoryName('스킬코어 강화', 'expense')).toBe('솔 에르다 조각 구매')
    expect(migrateLedgerCategoryName('스킬코어 강화', 'income')).toBe('스킬코어 강화')
    expect(migrateLedgerCategoryName('기타 수입', 'income')).toBe('기타')
    expect(migrateLedgerCategoryName('기타 지출', 'expense')).toBe('기타')
    expect(migrateLedgerCategoryName('사냥', 'income')).toBe('사냥')
    expect(migrateLedgerCategoryName('코인샵', 'expense')).toBe('코인샵')
  })
})

describe('migrateLedgerEntries', () => {
  it('지출 스킬코어 강화 항목만 솔 에르다 조각 구매로 옮기고 나머지 필드를 보존한다', () => {
    const skillCore = baseEntry({
      id: 'old-skill-core',
      type: 'expense',
      category: '스킬코어 강화',
      amount: 65_000_000,
      description: '오리진 29→30'
    })
    const untouched = baseEntry({ id: 'normal-1', type: 'expense', category: '심볼 업그레이드' })
    const incomeSameName = baseEntry({
      id: 'income-edge',
      type: 'income',
      category: '스킬코어 강화'
    })

    const first = migrateLedgerEntries([skillCore, untouched, incomeSameName])

    expect(first.migratedCount).toBe(1)
    expect(first.entries[0]).toEqual({
      ...skillCore,
      category: '솔 에르다 조각 구매'
    })
    expect(first.entries[1]).toBe(untouched)
    expect(first.entries[2]).toBe(incomeSameName)

    const second = migrateLedgerEntries(first.entries)
    expect(second.migratedCount).toBe(0)
    expect(second.entries).toBe(first.entries)
  })

  it('변환할 항목이 없으면 원본 배열 참조를 그대로 반환한다', () => {
    const entries = [baseEntry()]
    const result = migrateLedgerEntries(entries)
    expect(result.migratedCount).toBe(0)
    expect(result.entries).toBe(entries)
  })
})
