import { describe, expect, it } from 'vitest'
import {
  countsAsAcquisition,
  isStorageIncomeExcluded,
  isStorageSale,
  storageAmountLabel
} from './dropStorage'

describe('드롭 보관함 구분 규칙', () => {
  it('보관(acquired)과 판매됨(soldLater)은 수익에서 빼고 금액 대신 글자로 보여 준다', () => {
    expect(isStorageIncomeExcluded('acquired')).toBe(true)
    expect(isStorageIncomeExcluded('soldLater')).toBe(true)
    expect(storageAmountLabel('acquired')).toBe('보관')
    expect(storageAmountLabel('soldLater')).toBe('판매됨')
  })

  it('사용(used)은 수익에서 빼고 `사용`으로 보여 주며, 획득 개수에는 센다', () => {
    expect(isStorageIncomeExcluded('used')).toBe(true)
    expect(storageAmountLabel('used')).toBe('사용')
    expect(countsAsAcquisition('used')).toBe(true)
    expect(isStorageSale('used')).toBe(false)
  })

  it('판매 기록과 일반 드롭은 금액을 그대로 보여 준다', () => {
    for (const kind of ['sold', 'pastSale', undefined] as const) {
      expect(isStorageIncomeExcluded(kind)).toBe(false)
      expect(storageAmountLabel(kind)).toBeNull()
    }
  })

  it('판매 기록은 sold·pastSale, 획득 개수에서는 pastSale만 뺀다', () => {
    expect(isStorageSale('sold')).toBe(true)
    expect(isStorageSale('pastSale')).toBe(true)
    expect(isStorageSale('acquired')).toBe(false)
    expect(countsAsAcquisition('pastSale')).toBe(false)
    expect(countsAsAcquisition('soldLater')).toBe(true)
    expect(countsAsAcquisition(undefined)).toBe(true)
  })
})
