import { describe, expect, it } from 'vitest'
import type { ParsedAuctionRow } from '../../utils/ocr/parseAuction'
import { fromDateWithRegisterTime } from '../../utils/dateInput'
import { auctionNetProceeds } from '../../utils/partySplit'
import {
  auctionRowLedgerKind,
  buildLedgerEntryFromAuctionRow,
  hasAuctionSaleRow
} from './auctionRowEntry'

function row(overrides: Partial<ParsedAuctionRow>): ParsedAuctionRow {
  return {
    itemName: '고통의 근원',
    originalItemName: '고통의 근원',
    nameCorrected: false,
    quantity: 1,
    priceCrossChecked: false,
    ...overrides
  }
}

const context = {
  fallbackType: 'expense' as const,
  saleFee: '0.05' as const,
  characterId: 'c1',
  fallbackDate: '2026-11-29',
  now: new Date(2026, 10, 29, 0, 10)
}

describe('경매장 정산 한 줄 → 가계부 항목 (스샷 여러 줄 한 번에 추가)', () => {
  it('판매는 수입·수수료를 뗀 실수령액, 판매 금액·수수료를 남긴다', () => {
    const entry = buildLedgerEntryFromAuctionRow(
      row({ tradeType: 'sell', totalPrice: 8_999_999, date: '2026-11-27' }),
      context
    )
    expect(entry).toEqual({
      type: 'income',
      category: '아이템 판매',
      amount: auctionNetProceeds(8_999_999, 0.05),
      description: '고통의 근원',
      characterId: 'c1',
      // 지난 날짜는 그날 23:59
      date: fromDateWithRegisterTime('2026-11-27', context.now),
      saleFee: { salePrice: 8_999_999, feeRate: 0.05 }
    })
  })

  it('구매는 지출·수수료 없음, 날짜가 없으면 폼 날짜', () => {
    const entry = buildLedgerEntryFromAuctionRow(
      row({ tradeType: 'buy', totalPrice: 4_278_000_000 }),
      context
    )
    expect(entry).toMatchObject({
      type: 'expense',
      category: '아이템 구매',
      amount: 4_278_000_000,
      date: fromDateWithRegisterTime('2026-11-29', context.now)
    })
    expect(entry).not.toHaveProperty('saleFee')
  })

  it('솔 에르다 조각은 개수·개당 가격으로, 수수료 없음이면 판매 금액 그대로', () => {
    const fragment = row({
      itemName: '솔 에르다 조각',
      baseItemName: '솔 에르다 조각',
      tradeType: 'sell',
      quantity: 3,
      unitPrice: 6_499_999,
      totalPrice: 19_499_997
    })
    expect(auctionRowLedgerKind(fragment, 'expense')).toEqual({
      type: 'income',
      category: '솔 에르다 조각 판매'
    })
    expect(buildLedgerEntryFromAuctionRow(fragment, { ...context, saleFee: 'none' })).toMatchObject(
      {
        category: '솔 에르다 조각 판매',
        amount: 19_499_997,
        description: '솔 에르다 조각 3개',
        saleFee: { quantity: 3, unitPrice: 6_499_999 }
      }
    )
  })

  it('거래 종류를 모르면 폼 종류, 금액을 모르면 만들지 않는다', () => {
    expect(auctionRowLedgerKind(row({}), 'income').category).toBe('아이템 판매')
    expect(buildLedgerEntryFromAuctionRow(row({ tradeType: 'buy' }), context)).toBeNull()
  })
})

describe('스샷 창 수수료 선택 표시 (hasAuctionSaleRow)', () => {
  const sell = row({ tradeType: 'sell', totalPrice: 100 })
  const buy = row({ tradeType: 'buy', totalPrice: 100 })
  const unknown = row({ totalPrice: 100 })

  it('판매 줄이 하나라도 있으면 고를 수 있다 (솔 에르다 조각 포함)', () => {
    expect(hasAuctionSaleRow([buy, sell], 'expense')).toBe(true)
    expect(hasAuctionSaleRow([row({ ...sell, itemName: '솔 에르다 조각' })], 'expense')).toBe(true)
  })

  it('구매 줄만 있으면 고르지 않는다', () => {
    expect(hasAuctionSaleRow([buy], 'income')).toBe(false)
    expect(hasAuctionSaleRow([], 'income')).toBe(false)
  })

  it('거래 종류를 모르는 줄은 폼의 수입·지출을 따른다', () => {
    expect(hasAuctionSaleRow([unknown], 'income')).toBe(true)
    expect(hasAuctionSaleRow([unknown], 'expense')).toBe(false)
  })
})
