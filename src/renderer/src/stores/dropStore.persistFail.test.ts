import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import { useDropStore } from './dropStore'

const NOW = '2026-10-02T06:00:00.000Z'

async function loadStore(): Promise<void> {
  stubApi('getDropItems', () => [{ id: 'item', name: '아이템', price: 1_000 }])
  stubApi('getDropRecords', () => [])
  stubApi('getIncomeHistory', () => [])
  stubApi('getCharacters', () => [{ id: 'char', name: '캐릭터' }])
  stubApi('getPendingWeeklyResetRecord', () => null)
  await useDropStore.getState().load()
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useDropStore.setState({ items: [], records: [], history: [], storage: [], loaded: false })
})

describe('저장하지 못하면 화면도 되돌린다', () => {
  it('아이템 등록 저장이 실패하면 목록에서 빠지고 오류를 넘긴다', async () => {
    await loadStore()
    stubApi('setDropItems', () => {
      throw new Error('disk full')
    })

    await expect(useDropStore.getState().addItem('새 아이템', 500)).rejects.toThrow('disk full')
    expect(useDropStore.getState().items.map((item) => item.name)).toEqual(['아이템'])
  })

  it('아이템 삭제 저장이 실패하면 아이템이 다시 보인다', async () => {
    await loadStore()
    stubApi('setDropState', () => {
      throw new Error('disk full')
    })

    await expect(useDropStore.getState().removeItem('item')).rejects.toThrow('disk full')
    expect(useDropStore.getState().items.map((item) => item.id)).toEqual(['item'])
  })

  it('드롭 기록 저장이 실패하면 기록이 남지 않는다', async () => {
    await loadStore()
    stubApi('setDropRecords', () => {
      throw new Error('disk full')
    })

    await expect(
      useDropStore.getState().addRecord('char', 'item', 1, 1_000, '2026-10-02', 1)
    ).rejects.toThrow('disk full')
    expect(useDropStore.getState().records).toEqual([])
  })

  it('저장하는 사이 다른 등록이 같은 목록을 바꿨으면 되돌리지 않는다', async () => {
    await loadStore()
    let failFirst: (error: Error) => void = () => {}
    let calls = 0
    stubApi('setDropItems', () => {
      calls += 1
      if (calls === 1) return new Promise<void>((_, reject) => (failFirst = reject))
      return undefined
    })

    const first = useDropStore.getState().addItem('첫째', 100)
    // 두 번째 등록의 저장에는 첫째도 함께 실려 저장된다
    await useDropStore.getState().addItem('둘째', 200)
    failFirst(new Error('disk full'))

    await expect(first).rejects.toThrow('disk full')
    expect(useDropStore.getState().items.map((item) => item.name)).toEqual([
      '아이템',
      '첫째',
      '둘째'
    ])
  })
})
