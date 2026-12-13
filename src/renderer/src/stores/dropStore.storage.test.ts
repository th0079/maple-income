import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { DropRecord, DropStorageItem, WeeklyIncomeRecord } from '@shared/types'
import { buildWeekDropDetails } from '../utils/dropAnalytics'
import { runUndoableDropChange, useDropStore } from './dropStore'

// 가상 시각 KST 2026-10-18(일) 12:00 → 이번 주차는 2026-10-15
const NOW = '2026-10-18T03:00:00.000Z'
const CURRENT_WEEK = '2026-10-15'
const PAST_WEEK = '2026-10-08'

const ITEMS = [{ id: 'belt', name: '몽환의 벨트', price: 20_0000_0000 }]
const CHARACTERS = [{ id: 'char', name: '캐릭터' }]

async function loadStore(
  options: {
    records?: DropRecord[]
    history?: WeeklyIncomeRecord[]
    storage?: DropStorageItem[]
  } = {}
): Promise<void> {
  stubApi('getDropItems', () => ITEMS)
  stubApi('getDropRecords', () => options.records ?? [])
  stubApi('getIncomeHistory', () => options.history ?? [])
  stubApi('getCharacters', () => CHARACTERS)
  stubApi('getPendingWeeklyResetRecord', () => null)
  stubApi('getDropStorage', () => options.storage ?? [])
  await useDropStore.getState().load()
}

const state = (): ReturnType<typeof useDropStore.getState> => useDropStore.getState()
const weekIncome = (weekKey: string): number =>
  buildWeekDropDetails(
    weekKey,
    state().history.find((record) => record.weekKey === weekKey),
    state().records,
    state().items,
    CHARACTERS as never
  ).reduce((sum, detail) => sum + detail.total, 0)

/** 마지막 저장 호출에 보관함이 같이 실렸는지 (보관함·기록이 한 트랜잭션으로 저장돼야 한다) */
function lastDropStateWrite(): unknown[] | undefined {
  return [...apiCalls].reverse().find((call) => call.method === 'setDropState')?.args
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useDropStore.setState({ items: [], records: [], history: [], storage: [], loaded: false })
})

describe('드롭 보관함', () => {
  it('보관함에 넣으면 드롭 기록에는 획득으로 남고 주간 드롭 수익에는 들어가지 않는다', async () => {
    await loadStore()

    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '보관', '2026-10-17T05:00:00.000Z')

    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      storage: 'acquired',
      snapshotPrice: 0,
      quantity: 1,
      weekKey: CURRENT_WEEK
    })
    expect(state().storage).toHaveLength(1)
    expect(state().storage[0]).toMatchObject({
      dropItemId: 'belt',
      characterId: 'char',
      acquiredAt: '2026-10-17T05:00:00.000Z',
      acquisitionRecordId: state().records[0].id
    })
    expect(weekIncome(CURRENT_WEEK)).toBe(0)
    expect(lastDropStateWrite()?.[3]).toEqual(state().storage)
  })

  it('판매하면 보관함 등록 기록이 판매 기록으로 바뀌어 이번 주 수익에 수수료·파티 분배 뒤 금액이 들어간다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const storageId = state().storage[0].id
    const acquisitionId = state().records[0].id

    await state().sellFromStorage(storageId, {
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      netProceeds: 19_0000_0000,
      partySize: 2,
      memo: '경매장'
    })

    // 보관함 등록 기록이 그대로 판매 기록이 된다 (같은 id, 두 줄이 생기지 않는다)
    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      id: acquisitionId,
      storage: 'sold',
      weekKey: CURRENT_WEEK,
      snapshotPrice: 19_0000_0000,
      partySize: 2,
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      memo: '경매장'
    })
    expect(state().storage).toEqual([])
    // 1인 몫(9.5억)이 이번 주 수익이다
    expect(weekIncome(CURRENT_WEEK)).toBe(9_5000_0000)
  })

  it('지난주에 넣은 아이템을 이번 주에 팔면 수익은 이번 주에 들어간다', async () => {
    const past: DropStorageItem = {
      id: 's1',
      dropItemId: 'belt',
      characterId: 'char',
      acquiredAt: '2026-10-10T05:00:00.000Z',
      weekKey: PAST_WEEK
    }
    await loadStore({ storage: [past] })

    await state().sellFromStorage('s1', { netProceeds: 10_0000_0000, partySize: 1 })

    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      weekKey: CURRENT_WEEK,
      storage: 'pastSale',
      storageLinkedAt: '2026-10-10T05:00:00.000Z'
    })
    expect(weekIncome(CURRENT_WEEK)).toBe(10_0000_0000)
  })

  it('사용하면 획득 기록이 `사용`(사용한 시각 연결)으로 바뀌고 수익 없이 보관함에서 빠진다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '강화용')
    const recordId = state().records[0].id

    await state().consumeFromStorage(state().storage[0].id)

    expect(state().storage).toEqual([])
    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      id: recordId,
      storage: 'used',
      storageLinkedAt: NOW,
      snapshotPrice: 0,
      memo: '강화용'
    })
    expect(weekIncome(CURRENT_WEEK)).toBe(0)
    expect(lastDropStateWrite()?.[3]).toEqual([])
  })

  it('이미 결산한 주에 보관한 아이템을 사용하면 결산 묶음에서 하나를 `사용`으로 나눈다', async () => {
    const settledWeek: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14T15:00:00.000Z',
      crystalIncome: 0,
      dropIncome: 0,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 2,
          totalPrice: 0,
          partySize: 1,
          storage: 'acquired'
        }
      ]
    }
    const entry: DropStorageItem = {
      id: 's1',
      dropItemId: 'belt',
      characterId: 'char',
      acquiredAt: '2026-10-10T05:00:00.000Z',
      weekKey: PAST_WEEK,
      partySize: 1
    }
    await loadStore({ history: [settledWeek], storage: [entry, { ...entry, id: 's2' }] })

    await state().consumeFromStorage('s1')

    const dropItems = state().history.find((record) => record.weekKey === PAST_WEEK)!.dropItems!
    expect(dropItems.find((item) => item.storage === 'acquired')).toMatchObject({ quantity: 1 })
    expect(dropItems.find((item) => item.storage === 'used')).toMatchObject({
      quantity: 1,
      totalPrice: 0,
      storageLinkedAt: NOW
    })
    expect(state().history.find((record) => record.weekKey === PAST_WEEK)!.dropIncome).toBe(0)
    expect(state().storage.map((item) => item.id)).toEqual(['s2'])
  })

  it('`사용` 기록을 지워도 보관함의 다른 아이템은 그대로 둔다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const [first] = state().storage
    await state().consumeFromStorage(first.id)
    const used = state().records.find((record) => record.storage === 'used')!

    await state().removeRecord(used.id)

    expect(state().storage).toHaveLength(1)
    expect(state().records.map((record) => record.storage)).toEqual(['acquired'])
  })

  it('결산 전 획득 기록을 지우면(잘못 등록) 보관함에서도 함께 빠진다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)

    await state().removeRecord(state().records[0].id)

    expect(state().records).toEqual([])
    expect(state().storage).toEqual([])
  })

  it('판매를 취소하면 판매 기록이 보관함 등록 기록으로 돌아가고 아이템이 보관함에 들어온다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 2, '처음 메모')
    const entry = state().storage[0]
    await state().sellFromStorage(entry.id, {
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      netProceeds: 19_0000_0000,
      partySize: 1,
      memo: '판매 메모'
    })
    const saleId = state().records[0].id

    await state().cancelStorageSale(saleId)

    expect(state().records).toHaveLength(1)
    const reverted = state().records[0]
    expect(reverted).toMatchObject({
      id: saleId,
      storage: 'acquired',
      snapshotPrice: 0,
      partySize: 2,
      memo: '처음 메모'
    })
    expect(reverted.salePrice).toBeUndefined()
    expect(reverted.storageItem).toBeUndefined()
    expect(state().storage).toEqual([{ ...entry, acquisitionRecordId: saleId }])
    expect(weekIncome(CURRENT_WEEK)).toBe(0)
  })

  it('판매 기록 자체를 지우면 드롭이 없어진 것이라 보관함으로 되돌리지 않는다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().sellFromStorage(state().storage[0].id, { netProceeds: 1_0000_0000, partySize: 1 })

    await state().removeRecord(state().records[0].id)

    expect(state().records).toEqual([])
    expect(state().storage).toEqual([])
  })

  it('결산 전 판매 기록은 그 자리에서 고친다 (판매 금액·수수료·파티·메모·캐릭터)', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().sellFromStorage(state().storage[0].id, {
      netProceeds: 19_0000_0000,
      partySize: 1
    })
    const saleId = state().records[0].id

    await state().updateStorageSale(saleId, {
      characterId: 'other',
      salePrice: 21_0000_0000,
      feeRate: 0.03,
      netProceeds: 20_3700_0000,
      partySize: 3,
      memo: '수정'
    })

    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      id: saleId,
      storage: 'sold',
      characterId: 'other',
      snapshotPrice: 20_3700_0000,
      salePrice: 21_0000_0000,
      feeRate: 0.03,
      partySize: 3,
      memo: '수정'
    })
    expect(state().records[0].storageItem?.characterId).toBe('other')
    expect(weekIncome(CURRENT_WEEK)).toBe(Math.floor(20_3700_0000 / 3))
  })

  it('지난 결산 주에 넣은 아이템을 팔면 그 주 기록은 개수 그대로 `판매됨`이 되고 수익은 이번 주 판매 기록에 들어간다', async () => {
    const pastHistory: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14T15:00:00.000Z',
      crystalIncome: 0,
      dropIncome: 0,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 2,
          totalPrice: 0,
          partySize: 1,
          storage: 'acquired'
        }
      ]
    }
    const entry: DropStorageItem = {
      id: 's1',
      dropItemId: 'belt',
      characterId: 'char',
      acquiredAt: '2026-10-10T05:00:00.000Z',
      weekKey: PAST_WEEK,
      partySize: 1
    }
    await loadStore({ history: [pastHistory], storage: [entry] })

    await state().sellFromStorage('s1', { netProceeds: 10_0000_0000, partySize: 1 })

    const pastWeek = (): WeeklyIncomeRecord =>
      state().history.find((record) => record.weekKey === PAST_WEEK)!
    // 지난주 목록은 2개 그대로: 보관함 1 + 판매됨 1 (판매일 연결), 결산 수익 0 그대로
    expect(pastWeek().dropItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ storage: 'acquired', quantity: 1 }),
        expect.objectContaining({ storage: 'soldLater', quantity: 1, storageLinkedAt: NOW })
      ])
    )
    expect(pastWeek().dropItems!.reduce((sum, item) => sum + item.quantity, 0)).toBe(2)
    expect(pastWeek().dropIncome).toBe(0)
    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      weekKey: CURRENT_WEEK,
      storage: 'pastSale',
      recordedAt: NOW,
      storageLinkedAt: '2026-10-10T05:00:00.000Z'
    })
    expect(weekIncome(CURRENT_WEEK)).toBe(10_0000_0000)

    // 판매를 취소하면 지난주 `판매됨`이 다시 보관함 획득이 되고 판매 기록은 지워진다
    await state().cancelStorageSale(state().records[0].id)
    expect(pastWeek().dropItems).toEqual([
      expect.objectContaining({ storage: 'acquired', quantity: 2 })
    ])
    expect(state().records).toEqual([])
    expect(state().storage).toEqual([entry])
  })

  it('결산 전 지난 주차 기록이면 그 기록을 `판매됨`으로 바꾸고, 판매를 취소하면 되돌린다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', PAST_WEEK, 1, undefined, '2026-10-10T05:00:00.000Z')
    const acquisitionId = state().records[0].id

    await state().sellFromStorage(state().storage[0].id, {
      netProceeds: 10_0000_0000,
      partySize: 1
    })

    expect(state().records).toHaveLength(2)
    expect(state().records.find((record) => record.id === acquisitionId)).toMatchObject({
      weekKey: PAST_WEEK,
      storage: 'soldLater',
      snapshotPrice: 0,
      storageLinkedAt: NOW
    })
    const sale = state().records.find((record) => record.storage === 'pastSale')!
    expect(sale).toMatchObject({ weekKey: CURRENT_WEEK, snapshotPrice: 10_0000_0000 })
    expect(weekIncome(PAST_WEEK)).toBe(0)
    expect(weekIncome(CURRENT_WEEK)).toBe(10_0000_0000)

    // 지난 주 획득의 판매 기록은 캐릭터를 바꾸지 않는다 (지난주 기록과 이어져 있다)
    await state().updateStorageSale(sale.id, {
      characterId: 'other',
      netProceeds: 12_0000_0000,
      partySize: 1
    })
    expect(state().records.find((record) => record.id === sale.id)).toMatchObject({
      characterId: 'char',
      snapshotPrice: 12_0000_0000
    })

    await state().cancelStorageSale(sale.id)
    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({ id: acquisitionId, storage: 'acquired' })
    expect(state().records[0].storageLinkedAt).toBeUndefined()
    expect(state().storage[0].acquisitionRecordId).toBe(acquisitionId)
  })

  it('결산으로 획득 기록이 기록 목록에서 빠져도, 다른 기록을 지울 때 보관함 아이템을 지우지 않는다', async () => {
    const settledEntry: DropStorageItem = {
      id: 's1',
      dropItemId: 'belt',
      characterId: 'char',
      acquiredAt: '2026-10-10T05:00:00.000Z',
      weekKey: PAST_WEEK,
      acquisitionRecordId: 'settled-record'
    }
    const other: DropRecord = {
      id: 'other',
      characterId: 'char',
      dropItemId: 'belt',
      quantity: 1,
      snapshotPrice: 1_0000_0000,
      recordedAt: '2026-10-16T05:00:00.000Z',
      weekKey: CURRENT_WEEK
    }
    await loadStore({ records: [other], storage: [settledEntry] })

    await state().removeRecord('other')

    expect(state().storage).toEqual([settledEntry])
  })

  it('이미 결산한 주차에 넣으면 결산 기록에 수익 0인 획득으로 남고, 불러와도 지워지지 않는다', async () => {
    const pastHistory: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14T15:00:00.000Z',
      crystalIncome: 0,
      dropIncome: 20_0000_0000,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 1,
          totalPrice: 20_0000_0000,
          partySize: 1
        }
      ]
    }
    await loadStore({ history: [pastHistory] })

    await state().addToStorage('char', 'belt', PAST_WEEK, 1, undefined, '2026-10-10T05:00:00.000Z')

    const pastDropItems = state().history.find((record) => record.weekKey === PAST_WEEK)!.dropItems!
    expect(pastDropItems).toHaveLength(2)
    expect(pastDropItems.find((item) => item.storage === 'acquired')).toMatchObject({
      quantity: 1,
      totalPrice: 0
    })
    expect(state().history.find((record) => record.weekKey === PAST_WEEK)!.dropIncome).toBe(
      20_0000_0000
    )
    expect(state().storage[0].acquisitionRecordId).toBeUndefined()

    // 저장된 결산을 다시 불러와도 수익 0인 획득 기록이 남는다
    const savedHistory = state().history
    const savedStorage = state().storage
    useDropStore.setState({ loaded: false })
    await loadStore({ history: savedHistory, storage: savedStorage })
    expect(
      state()
        .history.find((record) => record.weekKey === PAST_WEEK)!
        .dropItems!.some((item) => item.storage === 'acquired')
    ).toBe(true)
  })

  it('같은 아이템의 일반 드롭을 수정해도 보관함 획득 기록은 그대로 둔다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().addRecord('char', 'belt', 1, 20_0000_0000, CURRENT_WEEK, 1)

    await state().updateWeekEntry(CURRENT_WEEK, 'char', 'belt', 2, 20_0000_0000, 1)

    const acquired = state().records.filter((record) => record.storage === 'acquired')
    const normal = state().records.filter((record) => !record.storage)
    expect(acquired).toHaveLength(1)
    expect(normal).toHaveLength(1)
    expect(normal[0].quantity).toBe(2)
    expect(state().storage[0].acquisitionRecordId).toBe(acquired[0].id)
  })

  it('보관함 기록의 메모는 기록을 다시 만들지 않고 바꾼다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const recordId = state().records[0].id

    await state().updateRecordMemo(recordId, '  강화용  ')

    expect(state().records[0]).toMatchObject({ id: recordId, memo: '강화용', storage: 'acquired' })
    expect(state().storage[0].acquisitionRecordId).toBe(recordId)
  })

  it('보관함 등록 기록의 메모를 바꾸면 보관함 아이템 메모도 함께 바뀐다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '처음 메모')
    const recordId = state().records[0].id

    await state().updateRecordMemo(recordId, '바꾼 메모')
    expect(state().storage[0].memo).toBe('바꾼 메모')
    expect(lastDropStateWrite()?.[3]).toEqual(state().storage)

    // 메모를 지우면 보관함에서도 지운다
    await state().updateRecordMemo(recordId, '   ')
    expect(state().storage[0].memo).toBeUndefined()
  })

  it('메모 없이 보관한 뒤 메모를 넣어도 보관함에 보인다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)

    await state().updateRecordMemo(state().records[0].id, '강화용')

    expect(state().storage[0].memo).toBe('강화용')
  })

  it('`판매됨` 기록의 메모를 바꾸면 판매를 취소해도 바꾼 메모로 돌아온다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', PAST_WEEK, 1, '처음', '2026-10-10T05:00:00.000Z')
    const acquisitionId = state().records[0].id
    await state().sellFromStorage(state().storage[0].id, { netProceeds: 1, partySize: 1 })

    await state().updateRecordMemo(acquisitionId, '바꾼 메모')
    const sale = state().records.find((record) => record.storage === 'pastSale')!
    expect(sale.storageItem?.memo).toBe('바꾼 메모')

    await state().cancelStorageSale(sale.id)
    expect(state().records[0].memo).toBe('바꾼 메모')
    expect(state().storage[0].memo).toBe('바꾼 메모')
  })

  it('판매 기록의 메모는 판매 메모라 보관함 아이템(판매 취소 때 되돌릴 메모)을 바꾸지 않는다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '보관 메모')
    await state().sellFromStorage(state().storage[0].id, { netProceeds: 1, partySize: 1 })
    const saleId = state().records[0].id

    await state().updateRecordMemo(saleId, '판매 메모')

    expect(state().records[0].memo).toBe('판매 메모')
    expect(state().records[0].storageItem?.memo).toBe('보관 메모')
  })

  it('결산한 주의 메모는 묶음 개수·금액을 그대로 두고 메모만 바꾼다', async () => {
    const pastHistory: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14T15:00:00.000Z',
      crystalIncome: 0,
      dropIncome: 40_0000_0000,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 2,
          totalPrice: 40_0000_0000,
          partySize: 1
        }
      ]
    }
    await loadStore({ history: [pastHistory] })

    await state().updateSettledEntryMemo(PAST_WEEK, 'char', 'belt', 1, undefined, '두 개')

    const week = state().history.find((record) => record.weekKey === PAST_WEEK)!
    expect(week.dropItems).toEqual([{ ...pastHistory.dropItems![0], memo: '두 개' }])
    expect(week.dropIncome).toBe(40_0000_0000)
  })

  it('결산한 주에 보관한 아이템의 메모를 바꾸면 보관함 아이템 메모도 바뀐다', async () => {
    await loadStore({
      history: [
        {
          id: PAST_WEEK,
          weekKey: PAST_WEEK,
          weekEnd: '2026-10-14T15:00:00.000Z',
          crystalIncome: 0,
          dropIncome: 0,
          characterIncomes: []
        }
      ]
    })
    await state().addToStorage('char', 'belt', PAST_WEEK, 1, '처음', '2026-10-10T05:00:00.000Z')
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '이번 주')

    await state().updateSettledEntryMemo(PAST_WEEK, 'char', 'belt', 1, 'acquired', '바꾼 메모')

    const group = state()
      .history.find((record) => record.weekKey === PAST_WEEK)!
      .dropItems!.find((item) => item.storage === 'acquired')!
    expect(group).toMatchObject({ quantity: 1, memo: '바꾼 메모' })
    const pastEntry = state().storage.find((entry) => entry.weekKey === PAST_WEEK)!
    const currentEntry = state().storage.find((entry) => entry.weekKey === CURRENT_WEEK)!
    expect(pastEntry.memo).toBe('바꾼 메모')
    expect(currentEntry.memo).toBe('이번 주')
  })

  it('보관함 등록을 취소하면 보관함과 결산 전 획득 기록을 함께 지운다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().addRecord('char', 'belt', 1, 20_0000_0000, CURRENT_WEEK, 1)

    await state().removeFromStorage(state().storage[0].id)

    expect(state().storage).toEqual([])
    expect(state().records.map((record) => record.storage ?? 'normal')).toEqual(['normal'])
    expect(lastDropStateWrite()?.[3]).toEqual([])
  })

  it('결산한 주에 넣은 아이템의 보관함 등록을 취소하면 결산 묶음에서 하나만 뺀다', async () => {
    const settledWeek: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14T15:00:00.000Z',
      crystalIncome: 0,
      dropIncome: 0,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 2,
          totalPrice: 0,
          partySize: 1,
          storage: 'acquired'
        }
      ]
    }
    const entry: DropStorageItem = {
      id: 's1',
      dropItemId: 'belt',
      characterId: 'char',
      acquiredAt: '2026-10-10T05:00:00.000Z',
      weekKey: PAST_WEEK,
      partySize: 1
    }
    await loadStore({ history: [settledWeek], storage: [entry, { ...entry, id: 's2' }] })

    await state().removeFromStorage('s1')

    const dropItems = state().history.find((record) => record.weekKey === PAST_WEEK)!.dropItems!
    expect(dropItems).toHaveLength(1)
    expect(dropItems[0]).toMatchObject({ storage: 'acquired', quantity: 1 })
    expect(state().storage.map((item) => item.id)).toEqual(['s2'])
  })

  it('보관함 메모를 바꾸면 이어진 획득 기록 메모도 바뀐다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '처음')

    await state().updateStorageMemo(state().storage[0].id, '  바꾼 메모 ')

    expect(state().storage[0].memo).toBe('바꾼 메모')
    expect(state().records[0].memo).toBe('바꾼 메모')

    await state().updateStorageMemo(state().storage[0].id, '')
    expect(state().storage[0].memo).toBeUndefined()
    expect(state().records[0].memo).toBeUndefined()
  })

  it('시세 목록에서 아이템을 지우면 보관함의 그 아이템도 지운다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)

    await state().removeItem('belt')

    expect(state().storage).toEqual([])
  })

  it('캐릭터 기록을 지우면 그 캐릭터의 보관함 아이템도 지운다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)

    await state().removeCharacterEntries('char')

    expect(state().storage).toEqual([])
  })

  it('사용 내역에서 되돌리면 같은 기록이 다시 보관함 획득이 된다 (수익은 0 그대로)', async () => {
    await loadStore()
    await state().addToStorage(
      'char',
      'belt',
      CURRENT_WEEK,
      2,
      '강화용',
      '2026-10-17T05:00:00.000Z'
    )
    const [entry] = state().storage
    await state().consumeFromStorage(entry.id)
    const used = state().records.find((record) => record.storage === 'used')!

    await state().restoreFromUsed({
      id: used.id,
      weekKey: CURRENT_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 2,
      memo: '강화용',
      recordedAt: used.recordedAt
    })

    expect(state().records).toHaveLength(1)
    expect(state().records[0]).toMatchObject({
      id: used.id,
      storage: 'acquired',
      snapshotPrice: 0,
      partySize: 2
    })
    expect(state().records[0].storageLinkedAt).toBeUndefined()
    expect(state().storage).toHaveLength(1)
    expect(state().storage[0]).toMatchObject({
      dropItemId: 'belt',
      characterId: 'char',
      weekKey: CURRENT_WEEK,
      partySize: 2,
      memo: '강화용',
      acquisitionRecordId: used.id
    })
    expect(weekIncome(CURRENT_WEEK)).toBe(0)
    expect(lastDropStateWrite()?.[3]).toHaveLength(1)
  })

  it('결산한 주의 사용 내역을 되돌리면 결산 묶음이 보관 획득으로 바뀌고 보관함에 다시 들어간다', async () => {
    const settledWeek: WeeklyIncomeRecord = {
      id: 'h1',
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14',
      crystalIncome: 0,
      dropIncome: 0,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 1,
          totalPrice: 0,
          storage: 'used',
          partySize: 1
        }
      ]
    }
    await loadStore({ history: [settledWeek] })

    await state().restoreFromUsed({
      id: 'used-1',
      weekKey: PAST_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 1
    })

    const dropItems = state().history.find((record) => record.weekKey === PAST_WEEK)!.dropItems!
    expect(dropItems.find((item) => item.storage === 'used')).toBeUndefined()
    expect(dropItems.find((item) => item.storage === 'acquired')).toMatchObject({ quantity: 1 })
    expect(state().storage).toHaveLength(1)
    expect(state().storage[0]).toMatchObject({ dropItemId: 'belt', weekKey: PAST_WEEK })
    expect(state().storage[0].acquisitionRecordId).toBeUndefined()
  })

  it('되돌릴 사용 기록이 없으면 보관함을 늘리지 않는다', async () => {
    await loadStore()

    await state().restoreFromUsed({
      id: 'missing',
      weekKey: PAST_WEEK,
      itemId: 'belt',
      characterId: 'char'
    })

    expect(state().storage).toEqual([])
    expect(state().records).toEqual([])
  })

  it('사용 내역 아이템에 획득 메모와 별도로 사용 기록 메모(usedMemo)를 저장하고, 보관함으로 되돌리면 사용 기록 메모만 비운다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 2, '2인 파티 획득')
    await state().consumeFromStorage(state().storage[0].id)
    const usedId = state().records[0].id

    await state().updateUsedRecordMemo(usedId, '22성 스트레이트 달성')
    expect(state().records[0].memo).toBe('2인 파티 획득')
    expect(state().records[0].usedMemo).toBe('22성 스트레이트 달성')

    await state().restoreFromUsed({
      id: usedId,
      weekKey: CURRENT_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 2,
      memo: state().records[0].memo,
      recordedAt: state().records[0].recordedAt
    })
    expect(state().records[0].memo).toBe('2인 파티 획득')
    expect(state().records[0].usedMemo).toBeUndefined()
  })

  it('결산한 주의 사용 내역 묶음에도 별도 사용 기록 메모(usedMemo)를 저장한다', async () => {
    const settledWeek: WeeklyIncomeRecord = {
      id: 'h1',
      weekKey: PAST_WEEK,
      weekEnd: '2026-10-14',
      crystalIncome: 0,
      dropIncome: 0,
      characterIncomes: [],
      dropItems: [
        {
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          quantity: 1,
          totalPrice: 0,
          storage: 'used',
          partySize: 1,
          memo: '획득 당시 메모'
        }
      ]
    }
    await loadStore({ history: [settledWeek] })

    await state().updateSettledUsedMemo(PAST_WEEK, 'char', 'belt', 1, '강화 중 파괴')
    const item = state().history[0].dropItems![0]
    expect(item.memo).toBe('획득 당시 메모')
    expect(item.usedMemo).toBe('강화 중 파괴')
  })
})

describe('드롭 기록 지우기 되돌리기', () => {
  it('보관함 등록 기록을 지우면 함께 지워진 보관함 아이템까지 되돌린다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, '보관')
    const before = state().captureUndoSnapshot()
    await state().removeRecord(state().records[0].id)
    const after = state().captureUndoSnapshot()
    expect(state().storage).toHaveLength(0)

    expect(await state().restoreUndoSnapshot(before, after)).toBe(true)
    expect(state().records).toEqual(before.records)
    expect(state().storage).toEqual(before.storage)
    expect(lastDropStateWrite()).toEqual([
      before.records,
      before.history,
      undefined,
      before.storage
    ])
  })

  it('보관함에서 지운 아이템을 되돌린다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const before = state().captureUndoSnapshot()
    await state().removeFromStorage(state().storage[0].id)
    const after = state().captureUndoSnapshot()
    expect(state().storage).toHaveLength(0)

    expect(await state().restoreUndoSnapshot(before, after)).toBe(true)
    expect(state().storage).toEqual(before.storage)
    expect(state().records).toEqual(before.records)
  })

  it('아이템을 지우면 아이템 목록까지 함께 되돌려 저장한다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const before = state().captureUndoSnapshot()
    await state().removeItem('belt')
    const after = state().captureUndoSnapshot()
    expect(state().items).toHaveLength(0)

    expect(await state().restoreUndoSnapshot(before, after)).toBe(true)
    expect(state().items).toEqual(before.items)
    expect(state().records).toEqual(before.records)
    expect(state().storage).toEqual(before.storage)
    expect(lastDropStateWrite()).toEqual([
      before.records,
      before.history,
      before.items,
      before.storage
    ])
  })

  it('그 사이 추가한 다른 기록은 두고 지운 기록만 되돌린다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const before = state().captureUndoSnapshot()
    await state().removeRecord(state().records[0].id)
    const after = state().captureUndoSnapshot()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)

    const addedId = state().records[0].id
    expect(await state().restoreUndoSnapshot(before, after)).toBe(true)
    expect(
      state()
        .records.map((record) => record.id)
        .sort()
    ).toEqual([before.records[0].id, addedId].sort())
    expect(state().storage).toHaveLength(2)
  })

  it('되돌릴 기록의 아이템이 그 사이 지워졌으면 되돌리지 않는다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const { undo } = await runUndoableDropChange(() => state().removeRecord(state().records[0].id))
    await state().removeItem('belt')
    expect(await undo?.()).toBe(false)
    expect(state().records).toHaveLength(0)
  })

  it('저장을 기다리는 사이 생긴 다른 변경은 되돌리기에 섞이지 않는다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    const [first, second] = state().storage.map((entry) => entry.id)
    const removingFirst = runUndoableDropChange(() => state().removeFromStorage(first))
    const removingSecond = runUndoableDropChange(() => state().removeFromStorage(second))
    const { undo } = await removingFirst
    await removingSecond
    expect(state().storage).toHaveLength(0)
    expect(await undo?.()).toBe(true)
    expect(state().storage.map((entry) => entry.id)).toEqual([first])
  })

  it('그 사이 캐릭터를 지웠으면 그 캐릭터의 보관함 아이템을 되살리지 않는다', async () => {
    await loadStore()
    await state().addToStorage('gone', 'belt', CURRENT_WEEK, 1)
    const { undo } = await runUndoableDropChange(() =>
      state().removeFromStorage(state().storage[0].id)
    )
    await state().removeCharacterEntries('gone')
    expect(await undo?.()).toBe(false)
    expect(state().storage).toHaveLength(0)
  })

  it('판매를 취소하고 다른 아이템을 보관한 뒤 되돌리면 판매 기록만 돌아온다', async () => {
    await loadStore()
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    await state().sellFromStorage(state().storage[0].id, {
      salePrice: 1_000,
      netProceeds: 950,
      partySize: 1
    })
    const soldId = state().records[0].id
    const { undo } = await runUndoableDropChange(() => state().cancelStorageSale(soldId))
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1)
    expect(state().storage).toHaveLength(2)
    expect(await undo?.()).toBe(true)
    expect(state().records.find((record) => record.id === soldId)?.storage).toBe('sold')
    expect(state().storage).toHaveLength(1)
    expect(state().storage[0].acquisitionRecordId).not.toBe(soldId)
  })

  it('바뀐 것이 없으면 되돌리기를 주지 않는다', async () => {
    await loadStore()
    expect((await runUndoableDropChange(() => state().removeFromStorage('없음'))).undo).toBeNull()
  })
})
