import { describe, expect, it } from 'vitest'
import type {
  Character,
  DropPartyDistribution,
  DropStorageItem,
  WeeklyIncomeRecord
} from '@shared/types'
import { buildWeekDropDetails, type DropDetailItem } from './dropAnalytics'
import {
  buildSettlementEntries,
  isSettledInPeriod,
  matchesAcquisitionFilter
} from './dropSettlement'

const CHARACTERS = [{ id: 'char', name: '캐릭터' }] as Character[]

function members(...settledAt: (string | null)[]): DropPartyDistribution[] {
  return settledAt.map((at, index) => ({
    memberName: `파티원${index + 1}`,
    settled: at !== null,
    ...(at && { settledAt: at })
  }))
}

function detail(overrides: Partial<DropDetailItem>): DropDetailItem {
  return {
    id: 'record',
    itemId: 'belt',
    name: '몽환의 벨트',
    characterId: 'char',
    characterName: '캐릭터',
    qty: 1,
    total: 5_0000_0000,
    weekKey: '2026-10-15',
    partySize: 3,
    distributions: members(null, null),
    recordedAt: '2026-10-16T01:00:00.000Z',
    ...overrides
  }
}

function stored(overrides: Partial<DropStorageItem> = {}): DropStorageItem {
  return {
    id: 'storage-1',
    dropItemId: 'belt',
    dropItemName: '몽환의 벨트',
    characterId: 'char',
    acquiredAt: '2026-10-17T01:00:00.000Z',
    weekKey: '2026-10-15',
    partySize: 3,
    distributions: members(null, null),
    ...overrides
  }
}

describe('정산 내역', () => {
  it('판매·사용·보관 중인 정산을 최신순으로 모은다', () => {
    const entries = buildSettlementEntries(
      [
        detail({ id: 'income' }),
        detail({ id: 'used', storage: 'used', total: 0, recordedAt: '2026-10-18T01:00:00.000Z' })
      ],
      [stored()],
      [],
      CHARACTERS
    )
    expect(entries.map((entry) => entry.status)).toEqual(['used', 'stored', 'sold'])
    expect(entries[0].myShare).toBeUndefined()
    expect(entries[1]).toMatchObject({ storageId: 'storage-1', characterName: '캐릭터' })
    expect(entries[2]).toMatchObject({ myShare: 5_0000_0000, pendingCount: 2 })
  })

  it('정산 목록이 없거나 분배 제외·판매됨·보관 획득 기록은 넣지 않는다', () => {
    const entries = buildSettlementEntries(
      [
        detail({ id: 'solo', distributions: undefined }),
        detail({ id: 'excluded', splitExcluded: true }),
        detail({ id: 'later', storage: 'soldLater' }),
        detail({ id: 'acquired', storage: 'acquired' })
      ],
      [stored({ distributions: undefined }), stored({ id: 'storage-2', splitExcluded: true })],
      [],
      CHARACTERS
    )
    expect(entries).toEqual([])
  })

  it('결산 묶음은 개수만큼 나누지 않고 한 줄로 보이고, 파티가 다르면 따로 보인다', () => {
    const bundle = {
      dropItemId: 'belt',
      dropItemName: '몽환의 벨트',
      characterId: 'char',
      quantity: 2,
      totalPrice: 10_0000_0000,
      partySize: 3
    }
    const history = {
      weekKey: '2026-10-08',
      dropItems: [
        { ...bundle, partyId: 'party-1', distributions: members(null, null) },
        { ...bundle, quantity: 1, partyId: 'party-2', distributions: members(null, null) }
      ]
    } as unknown as WeeklyIncomeRecord
    const details = buildWeekDropDetails('2026-10-08', history, [], [], CHARACTERS)
    expect(details).toHaveLength(3)
    const entries = buildSettlementEntries(details, [], [], CHARACTERS)
    expect(entries.map((entry) => entry.qty).sort()).toEqual([1, 2])
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(2)
  })

  it('정산을 마친 주는 마지막 정산 시각으로, 시각이 없으면 드롭 주차로 정한다', () => {
    const weekOf = (distributions: DropPartyDistribution[]): string | undefined =>
      buildSettlementEntries([detail({ distributions })], [], [], CHARACTERS)[0].settledWeekKey
    // 2026-10-22(목) 00:00 KST부터 다음 주
    expect(weekOf(members('2026-10-16T01:00:00.000Z', '2026-10-21T15:00:00.000Z'))).toBe(
      '2026-10-22'
    )
    expect(weekOf(members('2026-10-16T01:00:00.000Z', '2026-10-21T14:59:00.000Z'))).toBe(
      '2026-10-15'
    )
    expect(weekOf([{ memberName: '파티원1', settled: true }])).toBe('2026-10-15')
    expect(weekOf(members('2026-10-16T01:00:00.000Z', null))).toBeUndefined()
  })
})

describe('정산 완료 기간', () => {
  it('주간·월간은 정산을 마친 주로 거르고 전체는 모두 보인다', () => {
    const entry = { settledWeekKey: '2026-10-22' }
    expect(isSettledInPeriod(entry, 'week', '2026-10-22', '2026-10')).toBe(true)
    expect(isSettledInPeriod(entry, 'week', '2026-10-15', '2026-10')).toBe(false)
    expect(isSettledInPeriod(entry, 'month', '2026-10-15', '2026-10')).toBe(true)
    expect(isSettledInPeriod(entry, 'month', '2026-11-05', '2026-11')).toBe(false)
    expect(isSettledInPeriod(entry, 'all', '2026-11-05', '2026-11')).toBe(true)
    expect(isSettledInPeriod({}, 'all', '2026-11-05', '2026-11')).toBe(false)
  })
})

describe('획득 내역 거르기', () => {
  it('보관·사용이 아닌 획득은 모두 판매로 본다', () => {
    const kinds = [undefined, 'sold', 'soldLater', 'acquired', 'used'] as const
    const matched = (filter: Parameters<typeof matchesAcquisitionFilter>[1]): unknown[] =>
      kinds.filter((kind) => matchesAcquisitionFilter(kind, filter))
    expect(matched('all')).toEqual([...kinds])
    expect(matched('stored')).toEqual(['acquired'])
    expect(matched('used')).toEqual(['used'])
    expect(matched('sold')).toEqual([undefined, 'sold', 'soldLater'])
  })
})
