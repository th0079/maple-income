import { beforeEach, describe, expect, it } from 'vitest'
import type { DropRecord, DropStorageItem, WeeklyIncomeRecord } from '@shared/types'
import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { useDropStore } from './dropStore'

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

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useDropStore.setState({ items: [], records: [], history: [], storage: [], loaded: false })
})

describe('dropStore 파티 연동 및 분배 정산', () => {
  it('addRecord에 파티·정산 목록을 저장하고 개별/일괄 정산 상태를 토글한다', async () => {
    await loadStore()

    await state().addRecord(
      'char',
      'belt',
      1,
      19_0000_0000,
      CURRENT_WEEK,
      3,
      '세렌팟',
      NOW,
      20_0000_0000,
      0.05,
      {
        partyId: 'party-1',
        partyTitle: '세렌 고정팟',
        distributions: [
          { memberName: '파티원A', settled: false },
          { memberName: '파티원B', settled: false }
        ]
      }
    )

    expect(state().records).toHaveLength(1)
    const savedId = state().records[0].id
    expect(state().records[0]).toMatchObject({
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      distributions: [
        { memberName: '파티원A', settled: false },
        { memberName: '파티원B', settled: false }
      ]
    })

    await state().toggleRecordDistribution(savedId, '파티원A')
    expect(state().records[0].distributions?.[0].settled).toBe(true)
    expect(state().records[0].distributions?.[0].settledAt).toBeTruthy()
    expect(state().records[0].distributions?.[1].settled).toBe(false)

    await state().setAllRecordDistributions(savedId, true)
    expect(state().records[0].distributions?.every((d) => d.settled)).toBe(true)

    await state().setAllRecordDistributions(savedId, false)
    expect(state().records[0].distributions?.every((d) => !d.settled)).toBe(true)
  })

  it('보관함 획득→판매 시 파티 정보를 승계하고 판매 취소 시 정산 목록만 비운다', async () => {
    await loadStore()

    await state().addToStorage('char', 'belt', CURRENT_WEEK, 2, '세렌팟', NOW, {
      partyId: 'party-1',
      partyTitle: '세렌 고정팟'
    })

    expect(state().storage[0]).toMatchObject({
      partyId: 'party-1',
      partyTitle: '세렌 고정팟'
    })

    await state().sellFromStorage(state().storage[0].id, {
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      netProceeds: 19_0000_0000,
      partySize: 2,
      distributions: [{ memberName: '파티원A', settled: false }]
    })

    expect(state().storage).toHaveLength(0)
    expect(state().records[0]).toMatchObject({
      storage: 'sold',
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      distributions: [{ memberName: '파티원A', settled: false }]
    })

    await state().cancelStorageSale(state().records[0].id)
    expect(state().records[0].storage).toBe('acquired')
    expect(state().records[0].partyId).toBe('party-1')
    expect(state().records[0].partyTitle).toBe('세렌 고정팟')
    expect(state().records[0].distributions).toBeUndefined()
    expect(state().storage[0]).toMatchObject({
      partyId: 'party-1',
      partyTitle: '세렌 고정팟'
    })
  })

  it('결산된 주차의 파티 드롭 정산 상태를 개별 토글·일괄 설정한다', async () => {
    await loadStore({
      history: [
        {
          id: PAST_WEEK,
          weekKey: PAST_WEEK,
          weekEnd: '2026-10-14T15:00:00.000Z',
          crystalIncome: 0,
          dropIncome: 9_5000_0000,
          characterIncomes: [],
          dropItems: [
            {
              dropItemId: 'belt',
              dropItemName: '몽환의 벨트',
              characterId: 'char',
              quantity: 1,
              totalPrice: 9_5000_0000,
              salePrice: 20_0000_0000,
              feeRate: 0.05,
              partySize: 2,
              partyId: 'party-1',
              partyTitle: '세렌 고정팟',
              distributions: [{ memberName: '파티원A', settled: false }]
            }
          ]
        }
      ]
    })

    const source = {
      characterId: 'char',
      dropItemId: 'belt',
      partySize: 2,
      storage: undefined,
      partyId: 'party-1'
    }

    await state().toggleSettledDropDistribution(PAST_WEEK, source, '파티원A')
    expect(state().history[0].dropItems?.[0].distributions?.[0].settled).toBe(true)

    await state().setAllSettledDropDistributions(PAST_WEEK, source, false)
    expect(state().history[0].dropItems?.[0].distributions?.[0].settled).toBe(false)
  })

  it('결산 전·후 보관함 사용 시 정산 정보를 저장하고 보관함으로 복원 시 정산 필드를 정리한다', async () => {
    await loadStore({
      history: [
        {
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
              quantity: 1,
              totalPrice: 0,
              partySize: 1,
              storage: 'acquired'
            }
          ]
        }
      ],
      storage: [
        {
          id: 'settled-s1',
          dropItemId: 'belt',
          dropItemName: '몽환의 벨트',
          characterId: 'char',
          acquiredAt: '2026-10-10T10:00:00.000Z',
          weekKey: PAST_WEEK,
          partySize: 1
        }
      ]
    })

    // 1. 미결산 보관함 획득 → 다인 파티 내 구매 사용 + 정산 체크 + 복원
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 2, '메모', NOW, {
      partyId: 'party-1',
      partyTitle: '세렌 고정팟'
    })
    const liveStorageItem = state().storage.find((item) => item.weekKey === CURRENT_WEEK)!
    await state().consumeFromStorage(liveStorageItem.id, {
      salePrice: 15_0000_0000,
      feeRate: 0,
      partySize: 2,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      distributions: [{ memberName: '파티원A', settled: false, sendAmount: 7_7000_0000 }],
      usedMemo: '직접 착용'
    })

    const liveUsed = state().records.find((r) => r.weekKey === CURRENT_WEEK)!
    expect(liveUsed.storage).toBe('used')
    expect(liveUsed.snapshotPrice).toBe(0)
    expect(liveUsed.salePrice).toBe(15_0000_0000)
    expect(liveUsed.feeRate).toBe(0)
    expect(liveUsed.usedMemo).toBe('직접 착용')
    expect(liveUsed.distributions).toEqual([
      { memberName: '파티원A', settled: false, sendAmount: 7_7000_0000 }
    ])

    await state().toggleRecordDistribution(liveUsed.id, '파티원A')
    expect(state().records.find((r) => r.id === liveUsed.id)?.distributions?.[0].settled).toBe(true)

    await state().restoreFromUsed({
      id: liveUsed.id,
      weekKey: CURRENT_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 2,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      recordedAt: liveUsed.recordedAt
    })
    const restoredLive = state().records.find((r) => r.id === liveUsed.id)!
    expect(restoredLive.storage).toBe('acquired')
    expect(restoredLive.salePrice).toBeUndefined()
    expect(restoredLive.feeRate).toBeUndefined()
    expect(restoredLive.distributions).toBeUndefined()
    expect(restoredLive.partyId).toBe('party-1')

    // 2. 결산된 주차 보관함 획득 → 파티 내 구매 사용 + 정산 체크 + 복원
    await state().consumeFromStorage('settled-s1', {
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      partySize: 2,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      distributions: [{ memberName: '파티원A', settled: false }],
      usedMemo: '파티구매'
    })

    expect(state().history[0].dropIncome).toBe(0)
    expect(state().history[0].dropItems).toHaveLength(1)
    const settledUsed = (state().history[0].dropItems ?? [])[0]
    expect(settledUsed.storage).toBe('used')
    expect(settledUsed.totalPrice).toBe(0)
    expect(settledUsed.salePrice).toBe(20_0000_0000)
    expect(settledUsed.feeRate).toBe(0.05)
    expect(settledUsed.partyId).toBe('party-1')
    expect(settledUsed.usedMemo).toBe('파티구매')
    expect(settledUsed.distributions).toEqual([{ memberName: '파티원A', settled: false }])

    const settledSource = {
      characterId: 'char',
      dropItemId: 'belt',
      partySize: 2,
      storage: 'used' as const,
      partyId: 'party-1'
    }
    await state().toggleSettledDropDistribution(PAST_WEEK, settledSource, '파티원A')
    expect(state().history[0].dropItems?.[0].distributions?.[0].settled).toBe(true)

    await state().restoreFromUsed({
      id: 'history__settled-used',
      weekKey: PAST_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 2,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟'
    })
    expect(state().history[0].dropItems).toHaveLength(1)
    const restoredSettled = (state().history[0].dropItems ?? [])[0]
    expect(restoredSettled.storage).toBe('acquired')
    expect(restoredSettled.salePrice).toBeUndefined()
    expect(restoredSettled.feeRate).toBeUndefined()
    expect(restoredSettled.distributions).toBeUndefined()
    expect(restoredSettled.usedMemo).toBeUndefined()
    expect(state().storage.some((item) => item.weekKey === PAST_WEEK)).toBe(true)
  })

  it('분배 제외 기록의 수익 등록·보관함 판매·보관함 사용 및 복원을 처리한다', async () => {
    await loadStore()

    // 1. 일반 등록 분배 제외: 3인 파티여도 distributions 없이 splitExcluded만 저장
    await state().addRecord(
      'char',
      'belt',
      1,
      19_0000_0000 * 3,
      CURRENT_WEEK,
      3,
      '주사위 독식',
      NOW,
      20_0000_0000,
      0.05,
      {
        partyId: 'party-1',
        partyTitle: '세렌 고정팟',
        splitExcluded: true,
        distributions: [{ memberName: '무시됨', settled: false }]
      }
    )
    expect(state().records[0]).toMatchObject({
      partyId: 'party-1',
      partySize: 3,
      splitExcluded: true
    })
    expect(state().records[0].distributions).toBeUndefined()

    // 2. 보관함 등록 → 분배 제외 사용 → 보관함으로 복원
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 3, '독식예정', NOW, {
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      splitExcluded: true
    })
    expect(state().storage[0].splitExcluded).toBe(true)

    await state().consumeFromStorage(state().storage[0].id, {
      partySize: 3,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      splitExcluded: true,
      salePrice: 20_0000_0000,
      distributions: [{ memberName: '무시됨', settled: false }],
      usedMemo: '주사위 획득 착용'
    })
    const usedRec = state().records.find((r) => r.storage === 'used')!
    expect(usedRec.splitExcluded).toBe(true)
    expect(usedRec.salePrice).toBeUndefined()
    expect(usedRec.distributions).toBeUndefined()

    await state().restoreFromUsed({
      id: usedRec.id,
      weekKey: CURRENT_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 3,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      splitExcluded: true,
      recordedAt: usedRec.recordedAt
    })
    expect(state().storage[0].splitExcluded).toBe(true)

    // 3. 보관함 판매 분배 제외: 전액 수령 및 distributions 미생성
    await state().sellFromStorage(state().storage[0].id, {
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      netProceeds: 19_0000_0000 * 3,
      partySize: 3,
      partyId: 'party-1',
      partyTitle: '세렌 고정팟',
      splitExcluded: true
    })
    const soldRec = state().records.find((r) => r.storage === 'sold')!
    expect(soldRec.splitExcluded).toBe(true)
    expect(soldRec.snapshotPrice).toBe(19_0000_0000 * 3)
    expect(soldRec.distributions).toBeUndefined()
  })
})
