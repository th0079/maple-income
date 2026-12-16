import type { LedgerCategory } from '@shared/types'
import type { NewLedgerEntry } from '../../stores/ledgerStore'
import { fromDateWithRegisterTime } from '../../utils/dateInput'
import { isSolErdaFragmentRow, type ParsedAuctionRow } from '../../utils/ocr/parseAuction'
import { auctionNetProceeds } from '../../utils/partySplit'
import {
  SOL_ERDA_FRAGMENT_PURCHASE,
  SOL_ERDA_FRAGMENT_SALE,
  isAuctionSaleCategory,
  quantitySaleAmount,
  type SaleFeeOption
} from './categories'

/** 경매장 정산 한 줄의 가계부 종류·카테고리 (판매 → 수입, 구매 → 지출, 모르면 폼에서 고른 종류) */
export function auctionRowLedgerKind(
  row: ParsedAuctionRow,
  fallbackType: 'income' | 'expense'
): { type: 'income' | 'expense'; category: LedgerCategory } {
  const type =
    row.tradeType === 'sell' ? 'income' : row.tradeType === 'buy' ? 'expense' : fallbackType
  const category: LedgerCategory = isSolErdaFragmentRow(row)
    ? type === 'income'
      ? SOL_ERDA_FRAGMENT_SALE
      : SOL_ERDA_FRAGMENT_PURCHASE
    : type === 'income'
      ? '아이템 판매'
      : '아이템 구매'
  return { type, category }
}

/** 경매장 판매 수수료를 떼는 줄이 있는지 (있으면 스샷 창에서 수수료를 고르게 한다) */
export function hasAuctionSaleRow(
  rows: readonly ParsedAuctionRow[],
  fallbackType: 'income' | 'expense'
): boolean {
  return rows.some((row) => {
    const { type, category } = auctionRowLedgerKind(row, fallbackType)
    return isAuctionSaleCategory(type, category)
  })
}

export interface AuctionRowEntryContext {
  /** 거래 종류를 모를 때 쓰는 종류 (폼에서 고른 수입·지출) */
  fallbackType: 'income' | 'expense'
  /** 경매장 판매 수수료 (폼·스샷 창에서 고른 값) */
  saleFee: SaleFeeOption
  characterId?: string
  /** 줄에 날짜가 없을 때 쓰는 날짜 (폼 날짜, YYYY-MM-DD) */
  fallbackDate: string
  now?: Date
}

/**
 * 경매장 정산 한 줄 → 가계부 새 항목. 스샷 [입력란 채우기]로 폼을 채운 뒤 [추가]한 것과 같은 규칙:
 * 솔 에르다 조각은 개수·개당 가격(있으면), 경매장 판매는 수수료를 뗀 실수령액, 지난 날짜는 그날 23:59.
 * 금액을 모르면 null
 */
export function buildLedgerEntryFromAuctionRow(
  row: ParsedAuctionRow,
  context: AuctionRowEntryContext
): NewLedgerEntry | null {
  const { type, category } = auctionRowLedgerKind(row, context.fallbackType)
  const byQuantity = isSolErdaFragmentRow(row) && row.quantity > 0 && !!row.unitPrice
  const amount = byQuantity
    ? quantitySaleAmount(row.quantity, row.unitPrice!)
    : (row.totalPrice ?? row.unitPrice ?? 0)
  if (!Number.isFinite(amount) || amount <= 0) return null
  const feeRate =
    isAuctionSaleCategory(type, category) && context.saleFee !== 'none'
      ? Number(context.saleFee)
      : undefined
  return {
    type,
    category,
    amount: feeRate === undefined ? amount : auctionNetProceeds(amount, feeRate),
    description: row.quantity > 1 ? `${row.itemName} ${row.quantity}개` : row.itemName,
    ...(context.characterId && { characterId: context.characterId }),
    date: fromDateWithRegisterTime(row.date ?? context.fallbackDate, context.now),
    ...((byQuantity || feeRate !== undefined) && {
      saleFee: {
        ...(byQuantity && { quantity: row.quantity, unitPrice: row.unitPrice }),
        ...(feeRate !== undefined && { salePrice: amount, feeRate })
      }
    })
  }
}
