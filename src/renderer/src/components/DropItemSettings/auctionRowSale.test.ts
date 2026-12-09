import { describe, expect, it } from 'vitest'
import { auctionRowSaleUnits } from './auctionRowSale'

describe('auctionRowSaleUnits', () => {
  it('1개 판 줄은 합계 금액으로 1건', () => {
    expect(auctionRowSaleUnits({ quantity: 1, totalPrice: 30_0000_0000 })).toEqual({
      price: 30_0000_0000,
      quantity: 1
    })
  })

  it('여러 개 판 줄은 개당 가격으로 수량만큼', () => {
    expect(
      auctionRowSaleUnits({ quantity: 5, unitPrice: 1_0000_0000, totalPrice: 5_0000_0000 })
    ).toEqual({ price: 1_0000_0000, quantity: 5 })
  })

  it('개당 가격이 없으면 합계 금액으로 1건 (수익이 빠지지 않게)', () => {
    expect(auctionRowSaleUnits({ quantity: 5, totalPrice: 5_0000_0000 })).toEqual({
      price: 5_0000_0000,
      quantity: 1
    })
  })

  it('금액이 없으면 0', () => {
    expect(auctionRowSaleUnits({ quantity: 1 })).toEqual({ price: 0, quantity: 1 })
  })
})
