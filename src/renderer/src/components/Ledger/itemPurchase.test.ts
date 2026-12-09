import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DropItem } from '@shared/types'
import {
  filterPurchaseItems,
  shouldUpdateItemPrice,
  unitPriceInputOf,
  unregisteredPurchaseNames
} from './itemPurchase'
import { quantitySaleAmount } from './categories'
import ItemPurchaseModal from './ItemPurchaseModal'
import { QUICK_PRICE_ITEM_NAMES } from '../../utils/quickPriceItems'

const item = (name: string, price: number): DropItem => ({ id: name, name, price })

describe('드롭 아이템 구매 빠른 등록', () => {
  it('검색어(띄어쓰기 무시)가 들어간 아이템만 이름 순으로', () => {
    const items = [item('창세의 뱃지', 1), item('경험치 쿠폰', 2), item('마력이 깃든 안대', 3)]
    expect(filterPurchaseItems(items, '').map((candidate) => candidate.name)).toEqual([
      '경험치 쿠폰',
      '마력이 깃든 안대',
      '창세의 뱃지'
    ])
    expect(filterPurchaseItems(items, '창세의뱃').map((candidate) => candidate.name)).toEqual([
      '창세의 뱃지'
    ])
  })

  it('시세 미등록 아이템: 목록에 있는 이름(띄어쓰기 무시)은 빼고, 검색어로 거르고, 이름 순', () => {
    const registered = [item('창세의 뱃지', 1)]
    expect(
      unregisteredPurchaseNames(
        ['미트라의 분노', '창세의뱃지', '거대한 공포', '거대한 공포'],
        registered,
        ''
      )
    ).toEqual(['거대한 공포', '미트라의 분노'])
    expect(unregisteredPurchaseNames(['미트라의 분노', '거대한 공포'], [], '미트라')).toEqual([
      '미트라의 분노'
    ])
  })

  it('아이템을 고르면 시세를 개당 가격으로 (시세가 없으면 빈 칸), 금액은 개수 × 개당 가격', () => {
    expect(unitPriceInputOf(item('a', 12_3456_7890))).toBe('1,234,567,890')
    expect(unitPriceInputOf(item('a', 0))).toBe('')
    expect(unitPriceInputOf(undefined)).toBe('')
    expect(quantitySaleAmount(3, 5000_0000)).toBe(1_5000_0000)
  })

  it('체크했고 가격이 시세와 다를 때만 시세에 반영한다', () => {
    const a = item('a', 1000)
    expect(shouldUpdateItemPrice(a, 1200, true)).toBe(true)
    expect(shouldUpdateItemPrice(a, 1000, true)).toBe(false)
    expect(shouldUpdateItemPrice(a, 1200, false)).toBe(false)
    expect(shouldUpdateItemPrice(a, Number.NaN, true)).toBe(false)
    expect(shouldUpdateItemPrice(undefined, 1200, true)).toBe(false)
  })

  it('팝업: 등록한 아이템이 없어도 시세 빠른 등록 아이템이 시세 미등록으로 보이고, 시세 반영 체크는 기본 켬, 고르기 전에는 등록 못 함', () => {
    const html = renderToStaticMarkup(
      createElement(ItemPurchaseModal, {
        characters: [],
        defaultCharacterId: '',
        onClose: () => {}
      })
    )
    expect(html).toContain('data-purchase-unregistered')
    for (const name of QUICK_PRICE_ITEM_NAMES) {
      expect(html, name).toContain(`data-purchase-item="${name}"`)
    }
    expect(html).toMatch(/data-register-item-price[^>]*checked/)
    expect(html).toMatch(/<button[^>]*disabled[^>]*>등록</)
  })
})
