import { describe, expect, it } from 'vitest'
import type {
  Character,
  DropPartyDistribution,
  DropStorageItem,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  buildCharacterDropDetailGroups,
  buildWeekDropDetails,
  type DropDetailItem
} from './dropAnalytics'
import {
  buildAcquisitionIncomes,
  buildSettlementEntries,
  buildSettlementGroups,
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

describe('캐릭터별 묶기', () => {
  it('정산은 캐릭터마다 미정산과 미수령을 따로 세고, 최근 줄이 있는 캐릭터가 먼저다', () => {
    const entries = buildSettlementEntries(
      [
        detail({ id: 'a1' }),
        detail({
          id: 'a2',
          distributions: [{ memberName: '분배자', settled: false, direction: 'receive' }]
        }),
        detail({ id: 'a3', distributions: members('2026-10-16T01:00:00.000Z') }),
        detail({
          id: 'b1',
          characterId: 'other',
          characterName: '다른 캐릭터',
          recordedAt: '2026-10-18T01:00:00.000Z'
        })
      ],
      [],
      [],
      CHARACTERS
    )
    expect(
      buildSettlementGroups(entries).map((group) => [
        group.characterName,
        group.entries.length,
        group.pendingSendCount,
        group.pendingReceiveCount
      ])
    ).toEqual([
      ['다른 캐릭터', 1, 1, 0],
      ['캐릭터', 3, 1, 1]
    ])
  })

  describe('획득 내역의 수익', () => {
    const soldAt = '2026-10-23T01:00:00.000Z'
    const later = { total: 0, storage: 'soldLater', storageLinkedAt: soldAt } as const
    const normal = detail({ id: 'a1', total: 3_0000_0000, recordedAt: '2026-10-18T01:00:00.000Z' })
    const used = detail({ id: 'a2', total: 0, storage: 'used' })
    const sold = detail({ id: 'a3', ...later })
    const other = detail({ id: 'b1', characterId: 'other', total: 5_0000_0000 })
    const sale = detail({ id: 'sale', total: 9_0000_0000, storage: 'pastSale', recordedAt: soldAt })
    const acquired = [normal, used, sold, other]
    const incomes = buildAcquisitionIncomes(acquired, [...acquired, sale])
    const groupsOf = (sort: 'recent' | 'priceDesc' | 'priceAsc'): unknown[] =>
      buildCharacterDropDetailGroups(acquired, sort, (entry) => incomes.get(entry) ?? 0).map(
        (group) => [group.characterId, group.total, group.details.map(({ id }) => id)]
      )

    it('나중에 판 아이템은 판매 수익을, 보관·사용이나 짝 없는 판매는 null을 준다', () => {
      expect(acquired.map((entry) => incomes.get(entry))).toEqual([
        3_0000_0000,
        null,
        9_0000_0000,
        5_0000_0000
      ])
      const stored = detail({ id: 's', total: 0, storage: 'acquired' })
      const unmatched = buildAcquisitionIncomes([sold, stored], [sold, stored])
      expect([unmatched.get(sold), unmatched.get(stored)]).toEqual([null, null])
      const zeroSale = buildAcquisitionIncomes([sold], [{ ...sale, total: 0 }])
      expect(zeroSale.get(sold)).toBeNull()
      const free = detail({ id: 'free', total: 0 })
      expect(buildAcquisitionIncomes([free], []).get(free)).toBe(0)
    })

    it('묶음 합계와 줄 순서가 같은 수익을 쓴다', () => {
      expect(groupsOf('priceDesc')).toEqual([
        ['char', 12_0000_0000, ['a3', 'a1', 'a2']],
        ['other', 5_0000_0000, ['b1']]
      ])
      expect(groupsOf('priceAsc')).toEqual([
        ['char', 12_0000_0000, ['a2', 'a1', 'a3']],
        ['other', 5_0000_0000, ['b1']]
      ])
      // 최신순: 시각이 같으면 수익이 큰 것 먼저
      expect(groupsOf('recent')).toEqual([
        ['char', 12_0000_0000, ['a1', 'a3', 'a2']],
        ['other', 5_0000_0000, ['b1']]
      ])
    })
  })
})
