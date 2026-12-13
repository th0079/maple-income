import { describe, expect, it } from 'vitest'
import {
  buildCharacterDropDetailGroups,
  buildItemSummaries,
  buildStorageOverview,
  findLaterSaleAmount,
  sortDropDetails,
  summarizeDropPeriod,
  buildDropPartySummaryFromDetails,
  type DropDetailItem
} from './dropAnalytics'

function detail(overrides: Partial<DropDetailItem>): DropDetailItem {
  return {
    id: overrides.id ?? Math.random().toString(),
    itemId: 'belt',
    name: '몽환의 벨트',
    characterId: 'char',
    characterName: '캐릭터',
    qty: 1,
    total: 19_0000_0000,
    weekKey: '2026-10-15',
    partySize: 1,
    ...overrides
  }
}

describe('아이템별 드롭 요약 (수익 현황)', () => {
  it('보관함 보관·판매됨 기록은 같은 아이템의 수익 드롭과 섞지 않고 구분을 남긴다', () => {
    const summary = buildDropPartySummaryFromDetails([
      detail({ id: 'a' }),
      detail({ id: 'b', total: 19_0000_0000, storage: 'sold' }),
      detail({ id: 'c', total: 0, storage: 'acquired' }),
      detail({ id: 'd', total: 0, storage: 'acquired' }),
      detail({ id: 'e', total: 0, storage: 'soldLater' })
    ])

    const income = summary.find((item) => !item.storage)
    expect(income).toMatchObject({ qty: 2, total: 38_0000_0000 })
    expect(summary.find((item) => item.storage === 'acquired')).toMatchObject({
      qty: 2,
      total: 0
    })
    expect(summary.find((item) => item.storage === 'soldLater')).toMatchObject({
      qty: 1,
      total: 0
    })
    expect(new Set(summary.map((item) => item.id)).size).toBe(summary.length)
  })
})

describe('드롭 목록 정렬', () => {
  const details = [
    detail({ id: 'old-cheap', total: 1_0000_0000, recordedAt: '2026-10-15T01:00:00.000Z' }),
    detail({ id: 'new-mid', total: 5_0000_0000, recordedAt: '2026-10-17T01:00:00.000Z' }),
    detail({ id: 'mid-rich', total: 9_0000_0000, recordedAt: '2026-10-16T01:00:00.000Z' }),
    // 옛 결산처럼 등록 시각이 없으면 주차 시작으로 본다
    detail({ id: 'legacy', total: 0, weekKey: '2026-10-08' })
  ]
  const ids = (sort: Parameters<typeof buildCharacterDropDetailGroups>[1]): string[] =>
    buildCharacterDropDetailGroups(details, sort)[0].details.map((item) => item.id)

  it('기본은 높은 금액순', () => {
    expect(ids(undefined)).toEqual(['mid-rich', 'new-mid', 'old-cheap', 'legacy'])
  })

  it('최신순은 등록 시각이 늦은 것부터', () => {
    expect(ids('recent')).toEqual(['new-mid', 'mid-rich', 'old-cheap', 'legacy'])
  })

  it('낮은 금액순, 금액이 같으면 최근 것부터', () => {
    const tied = detail({
      id: 'tied-new',
      total: 1_0000_0000,
      recordedAt: '2026-10-18T01:00:00.000Z'
    })
    const groups = buildCharacterDropDetailGroups([...details, tied], 'priceAsc')
    expect(groups[0].details.map((item) => item.id)).toEqual([
      'legacy',
      'tied-new',
      'old-cheap',
      'new-mid',
      'mid-rich'
    ])
  })

  it('최신순이면 캐릭터 묶음도 가장 최근 기록이 있는 캐릭터부터', () => {
    const groups = buildCharacterDropDetailGroups(
      [
        detail({
          characterId: 'rich',
          total: 50_0000_0000,
          recordedAt: '2026-10-15T01:00:00.000Z'
        }),
        detail({ characterId: 'recent', total: 1, recordedAt: '2026-10-18T01:00:00.000Z' })
      ],
      'recent'
    )
    expect(groups.map((group) => group.characterId)).toEqual(['recent', 'rich'])
    expect(
      buildCharacterDropDetailGroups(
        groups.flatMap((group) => group.details),
        'priceDesc'
      ).map((group) => group.characterId)
    ).toEqual(['rich', 'recent'])
  })
})

describe('아이템 요약 (드롭 아이템 화면)', () => {
  it('아이템 종류마다 한 줄로 묶어 개수·합계·보관 개수·최근 획득을 센다', () => {
    const summaries = buildItemSummaries([
      detail({ itemId: 'eye', name: '안대', total: 40, recordedAt: '2026-10-15T01:00:00.000Z' }),
      detail({ itemId: 'eye', name: '안대', total: 40, recordedAt: '2026-10-17T01:00:00.000Z' }),
      detail({
        itemId: 'belt',
        name: '벨트',
        total: 0,
        storage: 'acquired',
        recordedAt: '2026-10-18T01:00:00.000Z'
      }),
      detail({ itemId: 'belt', name: '벨트', total: 19, recordedAt: '2026-10-16T01:00:00.000Z' }),
      // 지난 주 획득의 판매는 수익에는 더하지만 새로 얻은 개수·최근 획득에는 넣지 않는다
      detail({
        itemId: 'belt',
        name: '벨트',
        total: 20,
        storage: 'pastSale',
        recordedAt: '2026-10-19T01:00:00.000Z'
      })
    ])

    expect(summaries).toEqual([
      {
        itemId: 'eye',
        name: '안대',
        qty: 2,
        total: 80,
        storedQty: 0,
        lastAcquiredAt: '2026-10-17T01:00:00.000Z'
      },
      {
        itemId: 'belt',
        name: '벨트',
        qty: 2,
        total: 39,
        storedQty: 1,
        lastAcquiredAt: '2026-10-18T01:00:00.000Z'
      }
    ])
  })

  it('합계가 같으면 개수가 많은 순, 그다음 최근 획득 순', () => {
    const summaries = buildItemSummaries([
      detail({
        itemId: 'a',
        name: 'A',
        total: 0,
        storage: 'acquired',
        recordedAt: '2026-10-15T01:00:00.000Z'
      }),
      detail({
        itemId: 'b',
        name: 'B',
        total: 0,
        storage: 'acquired',
        recordedAt: '2026-10-16T01:00:00.000Z'
      }),
      detail({ itemId: 'c', name: 'C', total: 0, storage: 'acquired' }),
      detail({ itemId: 'c', name: 'C', total: 0, storage: 'acquired' })
    ])
    expect(summaries.map((summary) => summary.itemId)).toEqual(['c', 'b', 'a'])
    // 등록 시각이 없는 옛 결산은 최근 획득을 비운다
    expect(summaries[0].lastAcquiredAt).toBeUndefined()
  })
})

describe('보관함 띠 요약', () => {
  const items = [
    { id: 'belt', name: '몽환의 벨트', price: 20_0000_0000 },
    { id: 'ring', name: '거대한 공포', price: 60_0000_0000 }
  ]
  // KST 2026-10-19(월) 10:00
  const now = new Date('2026-10-19T01:00:00.000Z')

  it('개수·지금 시세 합·가장 오래 보관한 날 수(KST 날짜 기준)·최근에 넣은 순', () => {
    const overview = buildStorageOverview(
      [
        {
          id: 's1',
          dropItemId: 'belt',
          characterId: 'c',
          acquiredAt: '2026-10-19T00:30:00.000Z',
          weekKey: '2026-10-15'
        },
        // KST 10/5 23:30 → 14일째
        {
          id: 's2',
          dropItemId: 'ring',
          characterId: 'c',
          acquiredAt: '2026-10-05T14:30:00.000Z',
          weekKey: '2026-10-01'
        },
        // 시세 목록에서 빠진 아이템은 저장된 이름, 시세 0
        {
          id: 's3',
          dropItemId: 'gone',
          dropItemName: '옛 아이템',
          characterId: 'c',
          acquiredAt: '2026-10-10T00:00:00.000Z',
          weekKey: '2026-10-08'
        }
      ],
      items as never,
      now
    )
    expect(overview).toEqual({
      count: 3,
      marketValue: 80_0000_0000,
      oldestDays: 14,
      entries: [
        { id: 's1', itemId: 'belt', name: '몽환의 벨트' },
        { id: 's3', itemId: 'gone', name: '옛 아이템' },
        { id: 's2', itemId: 'ring', name: '거대한 공포' }
      ]
    })
  })

  it('오늘 넣은 것만 있으면 0일, 비어 있으면 null', () => {
    expect(
      buildStorageOverview(
        [
          {
            id: 's1',
            dropItemId: 'belt',
            characterId: 'c',
            acquiredAt: '2026-10-18T15:00:00.000Z',
            weekKey: '2026-10-15'
          }
        ],
        items as never,
        now
      ).oldestDays
    ).toBe(0)
    expect(buildStorageOverview([], items as never, now)).toMatchObject({
      count: 0,
      oldestDays: null
    })
  })
})

describe('기간 통계 카드 (실수령액·수익 등록 건수)', () => {
  it('실수령액은 수익이 들어간 기록만 더하고, 보관·판매됨·사용은 빼고 센다', () => {
    const summary = summarizeDropPeriod([
      // 45억 판매, 수수료 5% → 실수령 42.75억
      detail({ total: 42_7500_0000, salePrice: 45_0000_0000, feeRate: 0.05 }),
      // 3인 분배, 판매 금액 없음
      detail({ total: 3_8000_0000, partySize: 3 }),
      // 보관함 판매 (2인)
      detail({
        total: 9_5000_0000,
        salePrice: 20_0000_0000,
        feeRate: 0.05,
        partySize: 2,
        storage: 'pastSale'
      }),
      detail({ total: 0, storage: 'acquired' }),
      detail({ total: 0, storage: 'used' }),
      detail({ total: 0, storage: 'soldLater', salePrice: 30_0000_0000 })
    ])
    expect(summary).toEqual({
      net: 42_7500_0000 + 3_8000_0000 + 9_5000_0000,
      incomeCount: 3,
      newDropCount: 2,
      storageSaleCount: 1
    })
  })

  it('건별 나열은 캐릭터와 상관없이 한 줄로 정렬한다', () => {
    const sorted = sortDropDetails(
      [
        detail({ id: 'a', characterId: 'x', total: 1, recordedAt: '2026-10-16T00:00:00.000Z' }),
        detail({ id: 'b', characterId: 'y', total: 5, recordedAt: '2026-10-15T00:00:00.000Z' }),
        detail({ id: 'c', characterId: 'x', total: 3, recordedAt: '2026-10-17T00:00:00.000Z' })
      ],
      'priceDesc'
    )
    expect(sorted.map((item) => item.id)).toEqual(['b', 'c', 'a'])
  })
})

describe('나중에 판 보관함 아이템의 판매 수익 (획득 내역)', () => {
  const soldAt = '2026-10-16T05:00:00.000Z'
  const acquisition = detail({
    id: 'acq',
    itemId: 'belt',
    characterId: 'char',
    total: 0,
    storage: 'soldLater',
    storageLinkedAt: soldAt,
    weekKey: '2026-10-08'
  })

  it('같은 아이템·캐릭터에 판매 시각이 같은 판매 기록의 1인 몫 수익', () => {
    const sale = detail({
      itemId: 'belt',
      characterId: 'char',
      total: 9_5000_0000,
      storage: 'pastSale',
      recordedAt: soldAt
    })
    const otherCharacter = detail({
      itemId: 'belt',
      characterId: 'other',
      total: 1,
      storage: 'pastSale',
      recordedAt: soldAt
    })
    const otherTime = detail({
      itemId: 'belt',
      characterId: 'char',
      total: 2,
      storage: 'pastSale',
      recordedAt: '2026-10-17T05:00:00.000Z'
    })
    expect(findLaterSaleAmount(acquisition, [otherCharacter, otherTime, sale])).toBe(9_5000_0000)
  })

  it('짝이 없거나 나중에 판 기록이 아니면 null', () => {
    expect(findLaterSaleAmount(acquisition, [])).toBeNull()
    expect(findLaterSaleAmount(detail({ storage: 'acquired' }), [])).toBeNull()
    expect(findLaterSaleAmount({ ...acquisition, storageLinkedAt: undefined }, [])).toBeNull()
  })
})
