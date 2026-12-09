import type { DropStorageKind } from './types'

/**
 * 드롭 보관함 기록 구분별 규칙 (Main 결산·Renderer 화면 공용).
 * - acquired: 보관함 획득 (보관 중, 예전 버전에서는 사용한 것도). 수익 0, 획득 개수에 셈
 * - sold: 보관함 판매 — 획득한 주에 판매해 등록 기록이 판매 기록이 됨. 판매 수익, 획득 개수에 셈
 * - soldLater: 다음 주 이후에 판매된 보관함 획득 (획득한 주에 남는 기록). 수익 0, 획득 개수에 셈
 * - pastSale: 지난 주에 얻은 보관함 아이템의 판매 (판매한 주의 기록). 판매 수익, 새 획득이 아니라 개수에서 뺌
 * - used: 보관함에서 사용한 아이템의 획득 기록. 수익 0, 획득 개수에 셈
 */

/** 수익에 넣지 않는 보관함 기록 (가격이 남아 있어도 0으로 본다) */
export function isStorageIncomeExcluded(kind: DropStorageKind | undefined): boolean {
  return kind === 'acquired' || kind === 'soldLater' || kind === 'used'
}

/** 보관함 아이템 판매 기록 (판매 금액을 고치거나 판매를 취소할 수 있다) */
export function isStorageSale(kind: DropStorageKind | undefined): boolean {
  return kind === 'sold' || kind === 'pastSale'
}

/**
 * 수익에 넣지 않는 보관함 기록의 금액 자리에 쓰는 글자 (금액 0 대신). 수익이 있는 기록이면 null
 * - acquired: 보관 (보관 중)
 * - soldLater: 판매됨 (판매한 주의 수익에 들어감)
 * - used: 사용 (보관함에서 사용함)
 */
export function storageAmountLabel(kind: DropStorageKind | undefined): string | null {
  if (kind === 'acquired') return '보관'
  if (kind === 'soldLater') return '판매됨'
  if (kind === 'used') return '사용'
  return null
}

/** 획득 개수에 세는 드롭 기록 (지난 주 획득의 판매 기록은 새로 얻은 것이 아니다) */
export function countsAsAcquisition(kind: DropStorageKind | undefined): boolean {
  return kind !== 'pastSale'
}
