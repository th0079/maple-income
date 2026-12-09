import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DropItem } from '@shared/types'
import { useDropStore } from './dropStore'
import {
  getCatalogItemIconUrl,
  loadItemCatalog
} from '../components/EnhanceHistory/lib/itemCatalog'

const NEXON_ICON = 'https://open.api.nexon.com/static/maplestory/item/icon/'

function item(id: string, name: string): DropItem {
  return { id, name, price: 0 }
}

beforeEach(() => {
  resetFakeWindow()
})

describe('아이템 이름으로 넥슨 아이콘 주소 찾기', () => {
  it('같은 이름이 여러 번호면 가장 작은 번호로 만든다, 목록에 없으면 null', async () => {
    await loadItemCatalog()
    // 아스트라 아워글라스: 01723700·01723701·01723702
    expect(getCatalogItemIconUrl('아스트라 아워글라스')).toBe(NEXON_ICON + 'KEIAIAOB')
    expect(getCatalogItemIconUrl('에테르넬 나이트헬름')).toBe(NEXON_ICON + 'KEPCOOGB')
    expect(getCatalogItemIconUrl('없는 아이템')).toBeNull()
  })
})

describe('드롭 아이템 아이콘 채우기', () => {
  it('아이템 목록에 있는 이름은 장비 조회 없이 넥슨 아이콘 주소를 쓰고, 없는 이름만 장비 조회로 찾는다', async () => {
    stubApi('getItemImage', (name) => (name === '직접 추가한 아이템' ? 'https://found/icon' : null))
    useDropStore.setState({
      loaded: true,
      items: [
        item('a', '아스트라 아워글라스'),
        item('b', '직접 추가한 아이템'),
        item('c', '검은 환생의 불꽃')
      ]
    })

    await useDropStore.getState().fetchItemIcons()

    const icons = Object.fromEntries(
      useDropStore.getState().items.map((dropItem) => [dropItem.id, dropItem.iconUrl])
    )
    // 검은 환생의 불꽃은 보스 드롭 아이템 번호로 화면에 아이콘이 나오므로 찾지 않는다
    expect(icons).toEqual({ a: NEXON_ICON + 'KEIAIAOB', b: 'https://found/icon', c: undefined })
    expect(
      apiCalls.filter((call) => call.method === 'getItemImage').map((call) => call.args[0])
    ).toEqual(['직접 추가한 아이템'])
    expect(apiCalls.some((call) => call.method === 'setDropItems')).toBe(true)
  })
})
