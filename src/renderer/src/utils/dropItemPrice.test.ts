import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = {
  items: [] as Array<{ id: string; name: string; price: number; iconUrl?: string }>,
  addItem: vi.fn(async () => undefined),
  updateItem: vi.fn(async () => undefined)
}

vi.mock('../stores/dropStore', () => ({
  useDropStore: { getState: () => state }
}))
vi.mock('./dropItemImage', () => ({
  getDropImage: (name: string) => (name === '1단계 소울 에테르' ? 'ether-1.png' : undefined)
}))

import { registerDropItemPrice } from './dropItemPrice'

describe('registerDropItemPrice', () => {
  beforeEach(() => {
    state.items = []
    state.addItem.mockClear()
    state.updateItem.mockClear()
  })

  it('없는 아이템은 아이콘과 함께 새로 등록한다', async () => {
    await expect(registerDropItemPrice('1단계 소울 에테르', 300_000_000)).resolves.toBe('added')
    expect(state.addItem).toHaveBeenCalledWith(
      '1단계 소울 에테르',
      300_000_000,
      undefined,
      'ether-1.png'
    )
    expect(state.updateItem).not.toHaveBeenCalled()
  })

  it('같은 이름이 있으면 시세를 고치고, 앱 아이콘이 없으면 기존 아이콘을 지킨다', async () => {
    state.items = [{ id: 'd1', name: '2단계 소울 에테르', price: 1, iconUrl: 'old.png' }]
    await expect(registerDropItemPrice('2단계 소울 에테르', 900_000_000)).resolves.toBe('updated')
    expect(state.updateItem).toHaveBeenCalledWith('d1', { price: 900_000_000, iconUrl: 'old.png' })
    expect(state.addItem).not.toHaveBeenCalled()
  })
})
