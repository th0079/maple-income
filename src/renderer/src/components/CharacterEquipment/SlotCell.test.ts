import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SlotCell, TitleCell } from './index'
import TitleTooltip from './TitleTooltip'
import { equippedTitle, formatExpire } from './lib/equipment'
import type { EquipItem, EquipmentResponse, EquipTitle } from './types'

const item = (starforce: string, scroll = '0'): EquipItem =>
  ({
    item_name: '아케인셰이드 모자',
    item_icon: '',
    item_equipment_slot: '모자',
    starforce,
    starforce_scroll_flag: scroll,
    potential_option_grade: null
  }) as unknown as EquipItem

const render = (it: EquipItem | undefined): string =>
  renderToStaticMarkup(
    createElement(SlotCell, {
      slotName: '모자',
      item: it,
      selected: false,
      loading: false,
      onClick: () => {}
    })
  )

describe('착용 장비 칸 스타포스 표시', () => {
  it('별이 있으면 칸에 별 수 뱃지를 달고, 놀장 별은 파란 별', () => {
    const html = render(item('22'))
    expect(html).toContain('data-starforce-badge')
    expect(html).toMatch(/fill-amber-400[^>]*>.*?<\/svg>22<\/span>/)
    expect(html).toContain('title="아케인셰이드 모자 · 22성"')
    expect(render(item('12', '1'))).toContain('fill-sky-400')
  })

  it('별이 없거나 빈 칸이면 뱃지가 없다', () => {
    expect(render(item('0'))).not.toContain('data-starforce-badge')
    expect(render(undefined)).not.toContain('data-starforce-badge')
  })
})

describe('칭호 칸', () => {
  const title = (extra: Partial<EquipTitle> = {}): EquipTitle => ({
    title_name: '판단이 느리다!',
    title_icon: 'icon.png',
    title_description: '판단이 느리다!\n\n공격력/마력 +10\n보스 몬스터 데미지 +10%',
    date_expire: null,
    date_option_expire: null,
    ...extra
  })
  const response = (t: EquipTitle | null | undefined): EquipmentResponse =>
    ({ item_equipment: [], title: t }) as unknown as EquipmentResponse

  it('착용 칭호가 있으면 아이콘 칸, 이름이 비었거나 없으면 빈 칸', () => {
    expect(equippedTitle(response(title()))?.title_name).toBe('판단이 느리다!')
    expect(equippedTitle(response(title({ title_name: null })))).toBeNull()
    expect(equippedTitle(response(undefined))).toBeNull()
    expect(equippedTitle(null)).toBeNull()
    const filled = renderToStaticMarkup(
      createElement(TitleCell, {
        title: title(),
        selected: false,
        loading: false,
        onClick: () => {}
      })
    )
    expect(filled).toContain('src="icon.png"')
    expect(filled).toContain('title="판단이 느리다!"')
    const empty = renderToStaticMarkup(
      createElement(TitleCell, { title: null, selected: false, loading: false, onClick: () => {} })
    )
    expect(empty).toContain('disabled')
    expect(empty).toContain('칭호')
  })

  it('상세: 설명·옵션을 받은 줄바꿈 그대로, 유효 기간은 만료·날짜·무제한(표시 없음)', () => {
    expect(formatExpire(null)).toBeNull()
    expect(formatExpire('expired')).toBe('만료')
    expect(formatExpire('2026-12-31T23:59+09:00')).toBe('2026-12-31 23:59')
    const html = renderToStaticMarkup(createElement(TitleTooltip, { title: title() }))
    expect(html).toContain('whitespace-pre-line')
    expect(html).toContain('보스 몬스터 데미지 +10%')
    expect(html).not.toContain('유효 기간')
    const limited = renderToStaticMarkup(
      createElement(TitleTooltip, {
        title: title({ date_expire: '2026-12-31T23:59+09:00', date_option_expire: 'expired' })
      })
    )
    expect(limited).toContain('유효 기간 : 2026-12-31 23:59까지')
    expect(limited).toContain('옵션 유효 기간 만료')
  })
})

describe('장비 탭 유효기간 뱃지', () => {
  it('기간제 장비는 오른쪽 위에 남은 기간, 별 뱃지와 같이 달린다 (영구면 없음)', () => {
    const ring = { ...item('0'), date_expire: 'expired' } as EquipItem
    expect(render(ring)).toMatch(/data-expire-badge="item"[^>]*-top-1\.5 -right-1\.5[^>]*>만료</)
    const both = { ...item('17'), date_expire: '2099-01-01T00:00+09:00' } as EquipItem
    const html = render(both)
    expect(html).toContain('data-starforce-badge')
    expect(html).toMatch(/data-expire-badge="item"[^>]*>D-\d+</)
    expect(render(item('17'))).not.toContain('data-expire-badge')
  })

  it('칭호는 칭호 기간(오른쪽 아래)·옵션 기간(왼쪽 위, 옵션)', () => {
    const html = renderToStaticMarkup(
      createElement(TitleCell, {
        title: {
          title_name: '기간 칭호',
          title_icon: 'i.png',
          title_description: null,
          date_expire: '2099-01-01T00:00+09:00',
          date_option_expire: 'expired'
        },
        selected: false,
        loading: false,
        onClick: () => {}
      })
    )
    expect(html).toMatch(/data-expire-badge="item"[^>]*-right-1\.5 -bottom-1\.5[^>]*>D-\d+</)
    expect(html).toMatch(/data-expire-badge="option"[^>]*-top-1\.5 -left-1\.5[^>]*>만료</)
  })
})
