import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import { auctionNetProceeds } from '../../utils/partySplit'

export interface SaleAmountInputState {
  /** 금액 입력란 값 (쉼표 형식) */
  amount: string
  /** 아이템 판매에서 다른 분류로 바꿀 때 기억해 둔 판매 금액 (돌아오면 되돌린다) */
  savedSalePrice: string | null
}

/**
 * 가계부 편집에서 분류를 바꿀 때 금액 칸을 맞춘다. 수수료를 적용한 아이템 판매는 금액 칸이 판매 금액이라,
 * 다른 분류로 바꾸면 그대로 저장할 때 수수료 빼기 전 금액이 기록된다 — 실수령액으로 바꿔 보여 주고,
 * 다시 아이템 판매로 돌아오면 기억해 둔 판매 금액으로 되돌린다
 * @param saleFeeRate 지금 아이템 판매에 적용 중인 수수료율 (아이템 판매가 아니거나 적용 안 함이면 undefined)
 */
export function adjustAmountForSaleMode(
  state: SaleAmountInputState,
  wasItemSale: boolean,
  isItemSale: boolean,
  saleFeeRate: number | undefined
): SaleAmountInputState {
  if (wasItemSale === isItemSale) return state
  if (wasItemSale && saleFeeRate !== undefined) {
    const net = auctionNetProceeds(parseMesoInput(state.amount), saleFeeRate)
    return { amount: formatMesoInput(String(net)), savedSalePrice: state.amount }
  }
  if (isItemSale && state.savedSalePrice !== null) {
    return { amount: state.savedSalePrice, savedSalePrice: null }
  }
  return state
}
