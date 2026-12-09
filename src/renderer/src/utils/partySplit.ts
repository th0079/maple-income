// 파티 분배금 계산: 경매장에 판 대금을 파티원에게 교환으로 나눌 때의 수수료를 반영한다

/** 경매장 판매 수수료: 기본 5%, MVP 실버 이상·PC방 3% (판매 대금을 받을 때 판매자가 낸다) */
export const AUCTION_FEE_RATES = [0.05, 0.03] as const
export type AuctionFeeRate = (typeof AUCTION_FEE_RATES)[number]

/** 1:1 교환 메소 수수료: 5% (받는 사람은 보낸 메소의 95%를 소수점 올림으로 받는다) */
export const TRADE_FEE_RATE = 0.05

/**
 * 금액에 붙는 수수료 (정수 메소). 부동소수 오차로 1메소가 어긋나지 않도록 1만분율 정수로 계산한다.
 * 경매장은 수령액을 버림하므로 수수료를 올림, 교환은 받는 금액을 올림하므로 수수료를 버림한다.
 */
export function feeOf(amount: number, feeRate: number, roundFeeUp: boolean): number {
  const scaled = amount * Math.round(feeRate * 10_000)
  return roundFeeUp ? Math.ceil(scaled / 10_000) : Math.floor(scaled / 10_000)
}

/** 경매장에 판 금액 중 수수료(올림)를 떼고 판매자가 실제로 받는 금액 */
export function auctionNetProceeds(salePrice: number, feeRate: number): number {
  return salePrice - feeOf(salePrice, feeRate, true)
}

/** 교환으로 보낸 금액 중 받는 사람이 실제로 받는 금액 */
export function tradeReceivedAmount(sendAmount: number): number {
  return sendAmount - feeOf(sendAmount, TRADE_FEE_RATE, false)
}

/** 교환으로 target 이상을 받게 하는 가장 작은 보낼 금액 */
export function tradeSendAmountFor(target: number): number {
  if (target <= 0) return 0
  let send = Math.ceil(target / (1 - TRADE_FEE_RATE))
  while (send > 0 && tradeReceivedAmount(send - 1) >= target) send -= 1
  while (tradeReceivedAmount(send) < target) send += 1
  return send
}

export interface PartySplitInput {
  /** 경매장 판매액 */
  salePrice: number
  /** 경매장 판매 수수료 (0, 0.03, 0.05) */
  saleFeeRate: number
  /** 분배 비율. 0번이 판매자, 나머지가 파티원 (균등 분배면 모두 1) */
  weights: number[]
}

export interface MemberShare {
  /** 전체 중 이 사람의 몫 (0~1) */
  ratio: number
  /** 이 사람이 최종으로 받는 금액 (판매자는 남는 금액) */
  receiveAmount: number
  /** 판매자가 교환으로 보낼 금액 (판매자 본인은 0) */
  sendAmount: number
  /** 교환 수수료 (판매자 본인은 0) */
  tradeFee: number
}

export interface PartySplitResult {
  saleFeeRate: number
  saleFee: number
  /** 경매장 수수료를 뺀 실제 수령액 */
  netProceeds: number
  members: MemberShare[]
  /** 교환 수수료 합계 */
  totalTradeFee: number
}

function normalizeWeights(weights: number[]): number[] {
  const cleaned = weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 0))
  return cleaned.some((weight) => weight > 0) ? cleaned : cleaned.map(() => 1)
}

/**
 * 판매 대금을 비율대로 나눈다. 교환 수수료도 비율대로 함께 부담해서, 모두가 최종으로 받는 금액이 비율과 같아진다.
 * 판매자 몫 w₀·K + Σ(wᵢ·K ÷ 0.95) = 실제 수령액 → K = 수령액 ÷ (w₀ + Σ wᵢ ÷ 0.95)
 */
export function calculatePartySplit(input: PartySplitInput): PartySplitResult {
  const salePrice = Math.max(0, Math.floor(input.salePrice))
  const { saleFeeRate } = input
  const saleFee = feeOf(salePrice, saleFeeRate, true)
  const netProceeds = salePrice - saleFee

  const weights = normalizeWeights(input.weights.length > 0 ? input.weights : [1])
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  const [sellerWeight, ...memberWeights] = weights
  const unit =
    netProceeds /
    (sellerWeight + memberWeights.reduce((sum, weight) => sum + weight / (1 - TRADE_FEE_RATE), 0))

  const sends = memberWeights.map((weight) => tradeSendAmountFor(Math.floor(weight * unit)))
  const sellerKeeps = netProceeds - sends.reduce((sum, send) => sum + send, 0)

  const members: MemberShare[] = [
    { ratio: sellerWeight / totalWeight, receiveAmount: sellerKeeps, sendAmount: 0, tradeFee: 0 },
    ...memberWeights.map((weight, index) => {
      const receiveAmount = tradeReceivedAmount(sends[index])
      return {
        ratio: weight / totalWeight,
        receiveAmount,
        sendAmount: sends[index],
        tradeFee: sends[index] - receiveAmount
      }
    })
  ]

  return {
    saleFeeRate,
    saleFee,
    netProceeds,
    members,
    totalTradeFee: members.reduce((sum, member) => sum + member.tradeFee, 0)
  }
}

export interface EqualPartyShare {
  /** 경매장 수수료를 뺀 실제 수령액 */
  netProceeds: number
  /** 한 사람이 받는 몫 (드롭 수익으로 기록하는 금액) */
  unitIncome: number
  /** 판매자가 파티원 한 명에게 교환으로 보낼 금액 (혼자면 0) */
  sendAmount: number
  /** 드롭 기록에 넘길 금액 — 저장소가 파티 인원으로 나눠 unitIncome이 되게 한다 */
  recordBase: number
}

/**
 * 판매 대금을 파티원이 똑같이 나눌 때의 몫. 교환 수수료도 모두 함께 부담한다(calculatePartySplit 균등 분배).
 * 판매자가 수령액÷인원을 그대로 보내면 교환 수수료를 판매자 혼자 떠안아 판매자 몫이 크게 줄어든다
 */
export function equalPartyShare(
  salePrice: number,
  feeRate: number,
  partySize: number
): EqualPartyShare {
  const members = Math.max(1, Math.floor(partySize))
  const netProceeds = auctionNetProceeds(Math.max(0, Math.floor(salePrice)), feeRate)
  if (members === 1) {
    return { netProceeds, unitIncome: netProceeds, sendAmount: 0, recordBase: netProceeds }
  }
  const split = calculatePartySplit({
    salePrice,
    saleFeeRate: feeRate as AuctionFeeRate,
    weights: Array.from({ length: members }, () => 1)
  })
  // 파티원이 받는 몫으로 기록한다 (판매자는 나눗셈 나머지만큼 몇 메소 더 남는다)
  const member = split.members[1]
  return {
    netProceeds: split.netProceeds,
    unitIncome: member.receiveAmount,
    sendAmount: member.sendAmount,
    recordBase: member.receiveAmount * members
  }
}

/**
 * 입력한 금액으로 한 사람 몫을 낸다. amountIsNet이면 금액이 이미 실수령액(판매가 없이 결산된 묶음을 고칠 때
 * 채운 값)이라 경매장 수수료를 다시 빼지 않고, 기록된 몫 × 인원을 그대로 나눈다
 */
export function partyShareFromInput(
  amount: number,
  feeRate: number,
  partySize: number,
  amountIsNet: boolean
): EqualPartyShare {
  if (!amountIsNet) return equalPartyShare(amount, feeRate, partySize)
  const members = Math.max(1, Math.floor(partySize))
  const netProceeds = Math.max(0, Math.floor(amount))
  const unitIncome = Math.floor(netProceeds / members)
  return {
    netProceeds,
    unitIncome,
    sendAmount: members >= 2 ? tradeSendAmountFor(unitIncome) : 0,
    recordBase: netProceeds
  }
}
