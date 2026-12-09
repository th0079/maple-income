import { describe, expect, it } from 'vitest'
import type { DropItem } from '@shared/types'
import type { ParsedAuctionRow } from '../../utils/ocr/parseAuction'
import { resolveAllowedDropItem } from '../../utils/ocr/dictionary'
import {
  initialPriceChecks,
  priceRowItemName,
  reconcilePriceChecksOnCandidateChange,
  resolveCheckedPriceTargets,
  togglePriceCheck
} from './priceOcrSelection'

const items = [
  { id: 'belt', name: '몽환의 벨트', price: 20_0000_0000 },
  { id: 'eye', name: '마력이 깃든 안대', price: 30_0000_0000 }
] as DropItem[]

function row(overrides: Partial<ParsedAuctionRow>): ParsedAuctionRow {
  return {
    itemName: '몽환의 벨트',
    originalItemName: '몽환의 벨트',
    nameCorrected: false,
    quantity: 1,
    totalPrice: 19_0000_0000,
    unitPrice: 19_0000_0000,
    priceCrossChecked: false,
    ...overrides
  }
}

const rows = [
  row({}), // 0 벨트
  row({ totalPrice: 18_0000_0000, unitPrice: 18_0000_0000 }), // 1 벨트 (같은 아이템)
  row({ itemName: '마력이 깃든 안대', originalItemName: '마력이 깃든 안대' }), // 2 안대
  row({ itemName: '부티크 티켓', originalItemName: '부티크 티켓' }), // 3 등록 불가
  row({ totalPrice: undefined, unitPrice: undefined }) // 4 가격 없음
]

describe('시세 스샷 여러 줄 고르기', () => {
  it('반영할 수 있는 줄만 아이템 이름을 준다', () => {
    expect(rows.map((r) => priceRowItemName(r, items))).toEqual([
      '몽환의 벨트',
      '몽환의 벨트',
      '마력이 깃든 안대',
      null,
      null
    ])
  })

  it('처음에는 아이템마다 첫 줄만 체크한다', () => {
    expect(initialPriceChecks(rows, items)).toEqual([true, false, true, false, false])
  })

  it('강화한 장비 줄은 처음에 체크하지 않고 같은 아이템의 노작 줄을 고른다', () => {
    const withEnhanced = [row({ starforce: 17 }), row({})]
    expect(initialPriceChecks(withEnhanced, items)).toEqual([false, true])
  })

  it('같은 아이템의 다른 줄을 고르면 앞서 고른 줄은 풀린다 (같은 아이템은 한 줄만)', () => {
    const start = initialPriceChecks(rows, items)
    const switched = togglePriceCheck(rows, start, 1, items)
    expect(switched).toEqual([false, true, true, false, false])
    // 체크를 끄는 것은 다른 줄에 영향이 없다
    expect(togglePriceCheck(rows, switched, 1, items)).toEqual([false, false, true, false, false])
  })

  it('반영할 수 없는 줄은 체크되지 않는다', () => {
    const start = initialPriceChecks(rows, items)
    expect(togglePriceCheck(rows, start, 3, items)).toEqual(start)
    expect(togglePriceCheck(rows, start, 4, items)).toEqual(start)
  })

  it('같은 이름 반지 두 줄에 서로 다른 레벨 후보를 고르면 둘 다 체크할 수 있고 같은 레벨로 바꾸면 충돌 줄이 풀린다', () => {
    const ringItems = [
      { id: 'r3', name: '리스트레인트 링 Lv3', price: 20_0000_0000 },
      { id: 'r4', name: '리스트레인트 링 Lv4', price: 70_0000_0000 }
    ] as DropItem[]
    const ringRows = [
      row({
        itemName: '리스트레인트 링',
        originalItemName: '리스트레인트 링',
        unitPrice: 22_0000_0000
      }),
      row({
        itemName: '리스트레인트 링',
        originalItemName: '리스트레인트 링',
        unitPrice: 72_0000_0000
      })
    ]

    const start = initialPriceChecks(ringRows, ringItems)
    expect(start).toEqual([true, false])

    const splitCandidates = { 0: '리스트레인트 링 Lv3' }
    expect(priceRowItemName(ringRows[0], ringItems, splitCandidates[0])).toBe('리스트레인트 링 Lv3')
    expect(priceRowItemName(ringRows[1], ringItems, splitCandidates[1])).toBe('리스트레인트 링 Lv4')

    const bothChecked = togglePriceCheck(ringRows, start, 1, ringItems, splitCandidates)
    expect(bothChecked).toEqual([true, true])

    // 1번 줄도 Lv3로 바꾸면 기존 Lv3였던 0번 줄의 체크가 풀린다
    const conflicted = { 0: '리스트레인트 링 Lv3', 1: '리스트레인트 링 Lv3' }
    expect(
      reconcilePriceChecksOnCandidateChange(ringRows, bothChecked, 1, ringItems, conflicted)
    ).toEqual([false, true])

    // 체크되지 않은 줄의 레벨을 바꿔도 다른 줄의 체크는 유지된다
    expect(
      reconcilePriceChecksOnCandidateChange(ringRows, [true, false], 1, ringItems, conflicted)
    ).toEqual([true, false])
  })

  it('일괄 시세 반영 도중 신규 Lv4가 등록되어도 미선택 기본 Lv3 행의 대상이 Lv4로 역전되지 않는다', () => {
    const onlyLv3 = [{ id: 'r3', name: '리스트레인트 링 Lv3', price: 20_0000_0000 }] as DropItem[]
    const ringRows = [
      row({
        itemName: '리스트레인트 링',
        originalItemName: '리스트레인트 링',
        unitPrice: 75_0000_0000
      }),
      row({
        itemName: '리스트레인트 링',
        originalItemName: '리스트레인트 링',
        unitPrice: 22_0000_0000
      })
    ]
    const selectedCandidates = { 0: '리스트레인트 링 Lv4' }
    const checked = [true, true]

    const targets = resolveCheckedPriceTargets(ringRows, checked, onlyLv3, selectedCandidates)
    expect(targets.map((t) => t.targetName)).toEqual(['리스트레인트 링 Lv4', '리스트레인트 링 Lv3'])

    // 0번 줄 반영으로 Lv4가 스토어에 추가된 뒤에도 1번 줄은 확정된 Lv3로 풀린다
    const afterLv4Added = [
      ...onlyLv3,
      { id: 'r4', name: '리스트레인트 링 Lv4', price: 75_0000_0000 }
    ] as DropItem[]
    const secondResolved = resolveAllowedDropItem(
      targets[1].row.baseItemName ?? targets[1].row.itemName,
      afterLv4Added,
      targets[1].targetName
    )
    expect(secondResolved).toMatchObject({
      allowed: true,
      source: 'registered',
      id: 'r3',
      name: '리스트레인트 링 Lv3'
    })
  })
})
