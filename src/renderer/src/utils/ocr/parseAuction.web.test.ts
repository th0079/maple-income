import { describe, expect, it } from 'vitest'
import type { OcrLine } from '@shared/ocr'
import { buildDropItemDictionary } from './dictionary'
import { parseAuctionOcr, type ParsedAuctionRow } from './parseAuction'
import {
  w1A,
  w1S,
  w2A,
  w2S,
  w3A,
  w3S,
  w4A,
  w4S,
  w5A,
  w5S,
  w6A,
  w6S,
  w7A,
  w7S,
  w8A,
  w8S
} from './webAuctionFixtures'

/* 웹 경매장(홈페이지) 스크린샷: 가격 앞 동전 아이콘·잠재 등급 배지·별 개수 칸이 게임 화면과 다르다 */

const dictionary = buildDropItemDictionary(['고통의 근원'])

function parseOne(lines: OcrLine[]): ParsedAuctionRow {
  const rows = parseAuctionOcr(lines, dictionary)
  expect(rows).toHaveLength(1)
  return rows[0]
}

describe.each([
  ['auction', { w1: w1A, w2: w2A, w3: w3A, w4: w4A, w5: w5A, w6: w6A, w7: w7A, w8: w8A }],
  ['standard', { w1: w1S, w2: w2S, w3: w3S, w4: w4S, w5: w5S, w6: w6S, w7: w7S, w8: w8S }]
] as const)('웹 경매장 실제 OCR (전처리 %s)', (_preset, f) => {
  it('동전 아이콘 글자(J·ㆍ·0·다)를 이름으로 쓰지 않고 위 줄의 아이템 이름을 쓴다', () => {
    expect(parseOne(f.w1)).toMatchObject({ itemName: '고통의 근원', totalPrice: 4_300_000_000 })
    expect(parseOne(f.w7)).toMatchObject({
      itemName: '에테르넬 나이트아머',
      totalPrice: 8_999_999,
      tradeType: 'sell'
    })
  })

  it('잠재 등급 배지(레어·유니크·에픽)를 이름에서 뺀다', () => {
    expect(parseOne(f.w2)).toMatchObject({ itemName: '고통의 근원', totalPrice: 4_278_000_000 })
    expect(parseOne(f.w3)).toMatchObject({ itemName: '고통의 근원', totalPrice: 4_278_000_000 })
  })

  it('이름 옆 별 개수 칸을 스타포스로 읽는다', () => {
    expect(parseOne(f.w4)).toMatchObject({
      itemName: '고통의 근원 (+6) 18성',
      baseItemName: '고통의 근원',
      scrollUpgrade: 6,
      starforce: 18,
      totalPrice: 7_400_000_000
    })
  })

  it('솔 에르다 조각 개수·개당·합계를 읽는다', () => {
    expect(parseOne(f.w5)).toMatchObject({
      itemName: '솔 에르다 조각',
      quantity: 12,
      unitPrice: 6_333_330,
      totalPrice: 75_999_960
    })
    expect(parseOne(f.w6)).toMatchObject({
      itemName: '솔 에르다 조각',
      quantity: 3,
      unitPrice: 6_477_777,
      totalPrice: 19_433_331,
      tradeType: 'buy'
    })
    expect(parseOne(f.w8)).toMatchObject({
      itemName: '솔 에르다 조각',
      quantity: 3,
      unitPrice: 6_499_999,
      totalPrice: 19_499_997,
      tradeType: 'sell'
    })
  })
})

describe('웹 경매장 거래 날짜 (전처리 auction)', () => {
  it('구매·판매 완료 날짜를 읽는다', () => {
    expect(parseOne(w6A).date).toBe('2026-11-27')
    expect(parseOne(w7A).date).toBe('2026-11-27')
    expect(parseOne(w8A).date).toBe('2026-11-27')
  })
})
