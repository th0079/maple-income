import { describe, expect, it } from 'vitest'
import type { NoticeBoardItem } from '@shared/types'
import {
  cashshopSaleLabel,
  cashshopSaleState,
  formatPostedAt,
  splitCashshopTitle,
  splitNoticeTag,
  visibleCashshopItems
} from './noticeBoards'

const kst = (iso: string): string => new Date(`${iso}+09:00`).toISOString()
const now = Date.parse(kst('2026-11-25T12:00'))

function cashItem(
  id: number,
  sale: { start: string | null; end: string | null; always: boolean }
): NoticeBoardItem {
  return {
    noticeId: id,
    title: `11월 19일 캐시아이템 업데이트 - 상품 ${id}`,
    url: `https://maplestory.nexon.com/News/CashShop/${id}`,
    postedAt: kst('2026-11-19T08:39'),
    thumbnailUrl: null,
    sale
  }
}

describe('제목 나누기', () => {
  it('앞의 [말머리]를 떼어 준다', () => {
    expect(splitNoticeTag('[패치완료] 11/24(화) ver1.2.421 마이너버전(4) 패치')).toEqual({
      tag: '패치완료',
      text: '11/24(화) ver1.2.421 마이너버전(4) 패치'
    })
    expect(splitNoticeTag('11/26(목) 넥슨 정기점검 안내')).toEqual({
      tag: null,
      text: '11/26(목) 넥슨 정기점검 안내'
    })
  })

  it('캐시샵 제목은 " - " 뒤를 상품 이름으로', () => {
    expect(
      splitCashshopTitle('11월 19일 캐시아이템 업데이트 - 블루 아카이브 굿즈 컬렉션 Vol.1')
    ).toEqual({ name: '블루 아카이브 굿즈 컬렉션 Vol.1', prefix: '11월 19일 캐시아이템 업데이트' })
    expect(splitCashshopTitle('로얄스타일')).toEqual({ name: '로얄스타일', prefix: null })
  })

  it('등록 시각은 KST 날짜(요일) 시:분', () => {
    expect(formatPostedAt(kst('2026-11-24T16:13'))).toBe('11/24(화) 16:13')
  })
})

describe('캐시샵 판매 상태', () => {
  const always = cashItem(653, { start: null, end: null, always: true })
  const onSale = cashItem(655, {
    start: kst('2026-11-19T10:00'),
    end: kst('2027-01-20T23:59'),
    always: false
  })
  const upcoming = cashItem(660, {
    start: kst('2026-12-03T10:00'),
    end: kst('2027-01-20T23:59'),
    always: false
  })
  const ended = cashItem(644, {
    start: kst('2026-09-17T10:00'),
    end: kst('2026-11-20T23:59'),
    always: false
  })

  it('상시 · 판매 중 · 예정 · 종료', () => {
    expect([always, onSale, upcoming, ended].map((item) => cashshopSaleState(item, now))).toEqual([
      'always',
      'onSale',
      'upcoming',
      'ended'
    ])
    expect([always, onSale, upcoming, ended].map((item) => cashshopSaleLabel(item, now))).toEqual([
      '상시 판매',
      '~ 1/20(수)',
      '12/3(목) 판매 시작',
      '판매 종료'
    ])
  })

  it('판매가 끝난 글은 목록에서 뺀다', () => {
    expect(visibleCashshopItems([onSale, ended, always], now).map((item) => item.noticeId)).toEqual(
      [655, 653]
    )
  })
})
