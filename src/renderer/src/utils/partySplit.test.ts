import { describe, expect, it } from 'vitest'
import {
  auctionNetProceeds,
  calculatePartySplit,
  equalPartyShare,
  partyShareFromInput,
  tradeReceivedAmount
} from './partySplit'

describe('수수료', () => {
  it('경매장은 수수료를 올림해 뗀 금액을 받는다', () => {
    expect(auctionNetProceeds(1_000_000_000, 0.05)).toBe(950_000_000)
    expect(auctionNetProceeds(1_000_000_000, 0.03)).toBe(970_000_000)
    // 99메소의 5%(4.95)는 5메소로 올림
    expect(auctionNetProceeds(99, 0.05)).toBe(94)
  })

  it('교환은 보낸 메소의 95%를 소수점 올림으로 받는다', () => {
    expect(tradeReceivedAmount(99_999_999)).toBe(95_000_000)
  })
})

describe('실제 수령액', () => {
  it('선택한 경매장 수수료(5%·3%)를 뗀다', () => {
    expect(
      calculatePartySplit({ salePrice: 1_000_000_000, saleFeeRate: 0.05, weights: [1] })
    ).toMatchObject({ saleFee: 50_000_000, netProceeds: 950_000_000 })
    expect(
      calculatePartySplit({ salePrice: 1_000_000_000, saleFeeRate: 0.03, weights: [1] }).netProceeds
    ).toBe(970_000_000)
  })
})

describe('분배', () => {
  it('균등 분배는 교환 수수료까지 나눠 모두가 같은 금액을 받는다', () => {
    const result = calculatePartySplit({
      salePrice: 1_000_000_000,
      saleFeeRate: 0.03,
      weights: [1, 1, 1, 1]
    })
    const received = result.members.map((member) => member.receiveAmount)
    expect(Math.max(...received) - Math.min(...received)).toBeLessThan(5)
    // 보낸 돈 + 판매자 몫 = 실제 수령액
    const sent = result.members.reduce((sum, member) => sum + member.sendAmount, 0)
    expect(sent + result.members[0].receiveAmount).toBe(result.netProceeds)
    expect(result.members[0]).toMatchObject({ sendAmount: 0, tradeFee: 0 })
    expect(result.members[1].receiveAmount).toBe(tradeReceivedAmount(result.members[1].sendAmount))
  })

  it('비율 분배는 최종으로 받는 금액이 비율대로 나뉜다', () => {
    const result = calculatePartySplit({
      salePrice: 1_000_000_000,
      saleFeeRate: 0.03,
      // 판매자(파티장) 2, 딜러 1.5, 나머지 1
      weights: [2, 1.5, 1]
    })
    const [leader, dealer, member] = result.members.map((m) => m.receiveAmount)
    expect(leader / member).toBeCloseTo(2, 4)
    expect(dealer / member).toBeCloseTo(1.5, 4)
    expect(result.members.map((m) => m.ratio)).toEqual([2 / 4.5, 1.5 / 4.5, 1 / 4.5])
  })

  it('비율이 0인 사람은 받지 않고, 전부 0이면 균등 분배로 본다', () => {
    const zero = calculatePartySplit({
      salePrice: 100_000_000,
      saleFeeRate: 0.05,
      weights: [1, 0]
    })
    expect(zero.members[1]).toMatchObject({ sendAmount: 0, receiveAmount: 0 })
    expect(zero.members[0].receiveAmount).toBe(zero.netProceeds)

    const allZero = calculatePartySplit({
      salePrice: 100_000_000,
      saleFeeRate: 0.05,
      weights: [0, 0]
    })
    expect(allZero.members.map((m) => m.ratio)).toEqual([0.5, 0.5])
  })

  it('판매액이 0이면 모두 0', () => {
    const result = calculatePartySplit({ salePrice: 0, saleFeeRate: 0.05, weights: [1, 1] })
    expect(result).toMatchObject({ netProceeds: 0, totalTradeFee: 0 })
    expect(result.members.map((m) => m.receiveAmount)).toEqual([0, 0])
  })
})

describe('드롭 기록의 파티 몫 (equalPartyShare)', () => {
  it('60억·수수료 5%·6인: 교환 수수료를 나눠 부담해 판매자도 파티원과 같은 몫(약 9.1억)을 남긴다', () => {
    const share = equalPartyShare(6_000_000_000, 0.05, 6)
    expect(share.netProceeds).toBe(5_700_000_000)
    expect(share.unitIncome).toBeGreaterThan(910_000_000)
    expect(share.unitIncome).toBeLessThan(915_000_000)
    // 판매자가 5명에게 보내고 남는 금액이 기록한 몫보다 적지 않다
    const sellerKeeps = share.netProceeds - share.sendAmount * 5
    expect(sellerKeeps).toBeGreaterThanOrEqual(share.unitIncome)
    expect(tradeReceivedAmount(share.sendAmount)).toBe(share.unitIncome)
    // 저장소는 recordBase를 인원으로 나눠 몫을 만든다
    expect(Math.floor(share.recordBase / 6)).toBe(share.unitIncome)
  })

  it('혼자면 실수령액 그대로', () => {
    expect(equalPartyShare(1_000_000_000, 0.05, 1)).toEqual({
      netProceeds: 950_000_000,
      unitIncome: 950_000_000,
      sendAmount: 0,
      recordBase: 950_000_000
    })
  })

  it('판매가 없이 결산된 묶음을 고칠 때는 채운 실수령액에서 수수료를 다시 빼지 않는다', () => {
    // 10억 판매(실수령 9.5억)로 결산된 1개를 메모만 고쳐 저장
    expect(partyShareFromInput(950_000_000, 0.05, 1, true).unitIncome).toBe(950_000_000)
    // 금액을 판매가로 새로 입력하면 수수료를 뗀다
    expect(partyShareFromInput(1_000_000_000, 0.05, 1, false).unitIncome).toBe(950_000_000)
  })
})
