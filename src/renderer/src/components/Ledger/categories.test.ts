import { describe, expect, it } from 'vitest'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  SOL_ERDA_FRAGMENT_PURCHASE,
  SOL_ERDA_FRAGMENT_SALE,
  isAuctionSaleCategory,
  isQuantityFragmentCategory,
  quantitySaleAmount
} from './categories'
import { createLedgerEntry } from '../../stores/ledgerStore'

describe('카테고리 이름', () => {
  it('수입·지출이라는 말을 붙이지 않고, 기타는 수입·지출 모두 맨 끝의 기타', () => {
    for (const name of [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]) {
      expect(name).not.toMatch(/수입|지출/)
    }
    expect(INCOME_CATEGORIES.at(-1)).toBe('기타')
    expect(EXPENSE_CATEGORIES.at(-1)).toBe('기타')
  })
})

describe('어빌리티 재설정 지출', () => {
  it('지출 분류에서 잠재능력 재설정 바로 뒤에 있고, 수수료를 떼지 않는다', () => {
    const index = EXPENSE_CATEGORIES.indexOf('어빌리티 재설정')
    expect(index).toBe(EXPENSE_CATEGORIES.indexOf('잠재능력 재설정') + 1)
    expect(isAuctionSaleCategory('expense', '어빌리티 재설정')).toBe(false)
  })
})

describe('솔 에르다 조각 판매 (개수 단위)', () => {
  it('수입 분류에 있다', () => {
    expect(INCOME_CATEGORIES).toContain(SOL_ERDA_FRAGMENT_SALE)
  })

  it('금액은 개수 × 개당 가격, 개수·가격 중 하나라도 없거나 0 이하면 NaN', () => {
    expect(quantitySaleAmount(120, 6_500_000)).toBe(780_000_000)
    expect(quantitySaleAmount(2.9, 1_000.7)).toBe(2_000)
    expect(quantitySaleAmount(0, 6_500_000)).toBeNaN()
    expect(quantitySaleAmount(10, 0)).toBeNaN()
    expect(quantitySaleAmount(NaN, 6_500_000)).toBeNaN()
    expect(quantitySaleAmount(10, NaN)).toBeNaN()
  })

  it('가계부 항목에 개수와 개당 가격을 함께 남긴다', () => {
    const entry = createLedgerEntry(
      'income',
      SOL_ERDA_FRAGMENT_SALE,
      780_000_000,
      undefined,
      undefined,
      '2026-11-12T03:00:00.000Z',
      { quantity: 120, unitPrice: 6_500_000 }
    )
    expect(entry).toMatchObject({
      type: 'income',
      category: '솔 에르다 조각 판매',
      amount: 780_000_000,
      quantity: 120,
      unitPrice: 6_500_000
    })
    expect(entry).not.toHaveProperty('salePrice')
  })
})

describe('솔 에르다 조각 구매 (개수 단위)', () => {
  it('지출 분류에서 심볼 업그레이드 바로 뒤에 있고(스킬코어 강화 대체), 수수료를 떼지 않는다', () => {
    const index = EXPENSE_CATEGORIES.indexOf(SOL_ERDA_FRAGMENT_PURCHASE)
    expect(index).toBe(EXPENSE_CATEGORIES.indexOf('심볼 업그레이드') + 1)
    expect(EXPENSE_CATEGORIES).not.toContain('스킬코어 강화')
    expect(isAuctionSaleCategory('expense', SOL_ERDA_FRAGMENT_PURCHASE)).toBe(false)
  })

  it('개수 단위 입력 가능 여부는 수입 조각 판매와 지출 조각 구매에만 참이다', () => {
    expect(isQuantityFragmentCategory('income', SOL_ERDA_FRAGMENT_SALE)).toBe(true)
    expect(isQuantityFragmentCategory('expense', SOL_ERDA_FRAGMENT_PURCHASE)).toBe(true)
    expect(isQuantityFragmentCategory('expense', SOL_ERDA_FRAGMENT_SALE)).toBe(false)
    expect(isQuantityFragmentCategory('income', SOL_ERDA_FRAGMENT_PURCHASE)).toBe(false)
    expect(isQuantityFragmentCategory('expense', '아이템 구매')).toBe(false)
    expect(isQuantityFragmentCategory('income', '아이템 판매')).toBe(false)
  })

  it('가계부 항목에 개수와 개당 가격을 남기되 경매장 수수료 필드는 남기지 않는다', () => {
    const entry = createLedgerEntry(
      'expense',
      SOL_ERDA_FRAGMENT_PURCHASE,
      780_000_000,
      undefined,
      undefined,
      '2026-11-23T03:00:00.000Z',
      { quantity: 120, unitPrice: 6_500_000 }
    )
    expect(entry).toMatchObject({
      type: 'expense',
      category: '솔 에르다 조각 구매',
      amount: 780_000_000,
      quantity: 120,
      unitPrice: 6_500_000
    })
    expect(entry).not.toHaveProperty('salePrice')
    expect(entry).not.toHaveProperty('feeRate')
  })
})

describe('경매장 판매 수수료를 떼는 수입', () => {
  it('아이템 판매와 솔 에르다 조각 판매 수입만 수수료를 뗀다', () => {
    expect(isAuctionSaleCategory('income', '아이템 판매')).toBe(true)
    expect(isAuctionSaleCategory('income', SOL_ERDA_FRAGMENT_SALE)).toBe(true)
    expect(isAuctionSaleCategory('income', '주화 판매')).toBe(false)
    expect(isAuctionSaleCategory('expense', '아이템 판매')).toBe(false)
  })

  it('개수 단위 판매에 수수료를 적용하면 판매 금액·수수료율과 개수·개당 가격을 함께 남긴다', () => {
    const entry = createLedgerEntry(
      'income',
      SOL_ERDA_FRAGMENT_SALE,
      741_000_000,
      undefined,
      undefined,
      '2026-11-12T03:00:00.000Z',
      { quantity: 120, unitPrice: 6_500_000, salePrice: 780_000_000, feeRate: 0.05 }
    )
    expect(entry).toMatchObject({
      amount: 741_000_000,
      quantity: 120,
      unitPrice: 6_500_000,
      salePrice: 780_000_000,
      feeRate: 0.05
    })
  })
})
