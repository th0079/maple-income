import type { ParsedAuctionRow } from '../../utils/ocr/parseAuction'

/**
 * 경매장 스샷 한 줄을 드롭 수익으로 등록할 단가와 기록 수.
 * 여러 개를 판 줄(소비·기타 아이템)은 개당 가격으로 수량만큼, 개당 가격이 없으면 합계 금액으로 1건
 */
export function auctionRowSaleUnits(
  row: Pick<ParsedAuctionRow, 'quantity' | 'unitPrice' | 'totalPrice'>
): { price: number; quantity: number } {
  if (row.quantity > 1 && row.unitPrice) {
    return { price: row.unitPrice, quantity: Math.floor(row.quantity) }
  }
  return { price: row.totalPrice ?? row.unitPrice ?? 0, quantity: 1 }
}
