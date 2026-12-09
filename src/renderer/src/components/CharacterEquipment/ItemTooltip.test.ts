import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { EquipItem } from './types'
import ItemTooltip from './ItemTooltip'

/* 아이템 상세의 예비 특수 반지 (테스트 환경이 node라 정적 렌더링 문자열을 본다) */

function ring(slot: string, name: string, level: number): EquipItem {
  return {
    item_equipment_slot: slot,
    item_equipment_part: '반지',
    item_name: name,
    item_icon: `https://example.com/${level}.png`,
    special_ring_level: level
  } as EquipItem
}

describe('아이템 상세 예비 특수 반지', () => {
  it('예비 반지를 넘기면 이름·레벨을 함께 보여 준다', () => {
    const html = renderToStaticMarkup(
      createElement(ItemTooltip, {
        item: ring('반지1', '리스트레인트 링', 6),
        reserveRing: ring('예비 특수 반지', '컨티뉴어스 링', 6)
      })
    )
    expect(html).toContain('data-reserve-ring')
    expect(html).toContain('예비 특수 반지')
    expect(html).toContain('컨티뉴어스 링 6레벨')
  })

  it('예비 반지가 없으면 항목을 그리지 않는다', () => {
    const html = renderToStaticMarkup(
      createElement(ItemTooltip, { item: ring('반지1', '리스트레인트 링', 6) })
    )
    expect(html).not.toContain('data-reserve-ring')
  })
})
