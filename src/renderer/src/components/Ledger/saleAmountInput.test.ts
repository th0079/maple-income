import { describe, expect, it } from 'vitest'
import { adjustAmountForSaleMode } from './saleAmountInput'

describe('가계부 편집 분류 변경과 금액 칸', () => {
  it('아이템 판매(10억, 수수료 5%)를 주화 판매로 바꾸면 실수령액 9.5억을 보여 주고, 돌아오면 판매 금액으로', () => {
    const toCoin = adjustAmountForSaleMode(
      { amount: '1,000,000,000', savedSalePrice: null },
      true,
      false,
      0.05
    )
    expect(toCoin).toEqual({ amount: '950,000,000', savedSalePrice: '1,000,000,000' })

    const back = adjustAmountForSaleMode(toCoin, false, true, 0.05)
    expect(back).toEqual({ amount: '1,000,000,000', savedSalePrice: null })
  })

  it('수수료를 적용하지 않은 판매나 판매가 아닌 분류끼리는 그대로', () => {
    const state = { amount: '1,000', savedSalePrice: null }
    expect(adjustAmountForSaleMode(state, true, false, undefined)).toBe(state)
    expect(adjustAmountForSaleMode(state, false, false, undefined)).toBe(state)
    expect(adjustAmountForSaleMode(state, false, true, 0.05)).toBe(state)
  })
})
