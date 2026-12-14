import { beforeEach, describe, expect, it } from 'vitest'
import type { DropRecord, DropStorageItem, WeeklyIncomeRecord } from '@shared/types'
import { mergeDistributions } from '@shared/dropDistributions'
import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { buildWeeklySnapshot } from '../../../main/lib/weeklyReset'
import { summarizePartyDrops } from '../utils/partyDrops'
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

  it('결산 전·후 보관함 사용 시 정산 정보를 저장하고 보관함으로 복원하면 정산이 보관함 아이템으로 옮겨 간다', async () => {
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
    expect(state().storage.find((item) => item.weekKey === CURRENT_WEEK)).toMatchObject({
      salePrice: 15_0000_0000,
      feeRate: 0,
      distributions: [{ memberName: '파티원A', settled: true, sendAmount: 7_7000_0000 }]
    })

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
    expect(state().storage.find((item) => item.weekKey === PAST_WEEK)).toMatchObject({
      salePrice: 20_0000_0000,
      feeRate: 0.05,
      distributions: [{ memberName: '파티원A', settled: true }]
    })
  })

  const PARTY = { partyId: 'party-1', partyTitle: '세렌 고정팟' }
  const members = (
    settledNames: string[] = []
  ): { memberName: string; settled: boolean; sendAmount: number }[] =>
    ['파티원A', '파티원B'].map((memberName) => ({
      memberName,
      settled: settledNames.includes(memberName),
      sendAmount: 5_0000_0000
    }))
  const storeWithParty = (weekKey = CURRENT_WEEK, recordedAt = NOW): Promise<void> =>
    state().addToStorage('char', 'belt', weekKey, 3, undefined, recordedAt, {
      ...PARTY,
      salePrice: 15_0000_0000,
      feeRate: 0.05,
      distributions: members()
    })
  const settledOf = (
    source: Pick<DropStorageItem, 'distributions'> | undefined
  ): boolean[] | undefined => source?.distributions?.map((item) => item.settled)
  const sale = {
    ...PARTY,
    salePrice: 20_0000_0000,
    feeRate: 0.05,
    netProceeds: 18_0000_0000,
    partySize: 3
  }
  const pastWeek = (): WeeklyIncomeRecord => ({
    id: PAST_WEEK,
    weekKey: PAST_WEEK,
    weekEnd: '2026-10-14T15:00:00.000Z',
    crystalIncome: 0,
    dropIncome: 0,
    characterIncomes: [],
    dropItems: []
  })

  it('보관 중에도 정산을 체크하고, 같은 주에 팔거나 취소해도 체크가 이어진다 (수익은 0)', async () => {
    await loadStore()
    await storeWithParty()
    const recordId = state().records[0].id
    // 획득 기록에는 금액·정산을 남기지 않는다
    expect(state().records[0]).toMatchObject({ storage: 'acquired', snapshotPrice: 0 })
    expect(state().records[0].salePrice).toBeUndefined()
    expect(state().records[0].distributions).toBeUndefined()
    expect(state().storage[0]).toMatchObject({ salePrice: 15_0000_0000, feeRate: 0.05 })
    const summary = summarizePartyDrops('party-1', state().records, [], state().storage, ITEMS)
    expect(summary).toMatchObject({
      pendingDistributionCount: 2,
      acquisitionCount: 1,
      soldCount: 0,
      totalSaleAmount: 0,
      totalMyShare: 0
    })
    expect(summary.entries).toHaveLength(1)
    expect(summary.entries[0].storageId).toBe(state().storage[0].id)

    await state().toggleStorageDistribution(state().storage[0].id, '파티원A')
    await state().sellFromStorage(state().storage[0].id, { ...sale, distributions: members() })
    expect(settledOf(state().records[0])).toEqual([true, false])

    await state().toggleRecordDistribution(recordId, '파티원B')
    await state().cancelStorageSale(recordId)
    expect(state().records[0].distributions).toBeUndefined()
    expect(state().storage[0].salePrice).toBe(15_0000_0000)
    expect(settledOf(state().storage[0])).toEqual([true, true])

    // 분배 제외로 팔았다가 취소해도 보관할 때의 정산이 돌아온다
    await state().sellFromStorage(state().storage[0].id, { ...sale, splitExcluded: true })
    expect(state().records[0].distributions).toBeUndefined()
    await state().cancelStorageSale(recordId)
    expect(settledOf(state().storage[0])).toEqual([true, true])
    // 획득 기록에도 판매할 때의 분배 제외가 남지 않는다
    expect(state().records[0].splitExcluded).toBeUndefined()
  })

  it('주간 초기화를 거쳐도 같은 아이템의 정산이 섞이지 않고, 팔고 취소해도 다른 아이템은 그대로다', async () => {
    await loadStore({ history: [pastWeek()] })
    await storeWithParty()
    await storeWithParty()
    const [first, second] = state().storage
    await state().setAllStorageDistributions(second.id, true)

    // 실제 주간 결산으로 두 획득 기록을 한 묶음으로 합친다
    const settledWeek = buildWeeklySnapshot({
      weekKey: CURRENT_WEEK,
      nowIso: '2026-10-21T15:00:00.000Z',
      characters: [],
      dropItems: ITEMS,
      dropRecords: state().records,
      ledgerEntries: [],
      timestamps: { lastDailyReset: NOW, lastWeeklyReset: NOW, lastMonthlyReset: NOW },
      bossMap: new Map()
    }).record
    expect(settledWeek.dropIncome).toBe(0)
    expect(settledWeek.dropItems).toHaveLength(1)
    useDropStore.setState({ records: [], history: [settledWeek] })
    setVirtualNow('2026-10-24T03:00:00.000Z')

    expect(settledOf(state().storage[0])).toEqual([false, false])
    expect(settledOf(state().storage[1])).toEqual([true, true])
    const summary = summarizePartyDrops('party-1', [], state().history, state().storage, ITEMS)
    expect(summary).toMatchObject({ pendingDistributionCount: 2, acquisitionCount: 2 })
    expect(summary.entries.map((entry) => entry.storageId).sort()).toEqual(
      [first.id, second.id].sort()
    )

    await state().sellFromStorage(first.id, { ...sale, distributions: members() })
    const sold = state().records[0]
    expect(sold.storage).toBe('pastSale')
    expect(settledOf(sold)).toEqual([false, false])
    await state().toggleStorageDistribution(second.id, '파티원A')
    await state().cancelStorageSale(sold.id)
    expect(settledOf(state().storage.find((item) => item.id === second.id))).toEqual([false, true])
    expect(settledOf(state().storage.find((item) => item.id === first.id))).toEqual([false, false])
  })

  it('보관 중에 정산한 파티원은 사용 기록에서도 정산된 것으로 남고, 파티를 바꾸면 이어 가지 않는다', async () => {
    await loadStore()
    await storeWithParty()
    await storeWithParty()
    const [first, second] = state().storage
    await state().setAllStorageDistributions(first.id, true)
    await state().setAllStorageDistributions(second.id, true)
    const use = { partySize: 3, salePrice: 15_0000_0000, distributions: members() }
    await state().consumeFromStorage(first.id, { ...PARTY, ...use })
    await state().consumeFromStorage(second.id, {
      partyId: 'party-2',
      partyTitle: '다른 파티',
      ...use
    })
    expect(state().records.map(settledOf)).toEqual([
      [true, true],
      [false, false]
    ])
  })

  it('결산 묶음이 합쳐질 때 한 건이라도 미정산이면 정산 완료로 보이지 않는다', async () => {
    await loadStore({ history: [pastWeek()] })
    await storeWithParty(PAST_WEEK, '2026-10-10T10:00:00.000Z')
    await storeWithParty(PAST_WEEK, '2026-10-10T11:00:00.000Z')
    const [first, second] = state().storage
    await state().setAllStorageDistributions(second.id, true)
    const use = { ...PARTY, partySize: 3, salePrice: 15_0000_0000, distributions: members() }
    await state().consumeFromStorage(first.id, use)
    await state().consumeFromStorage(second.id, use)
    const used = state().history[0].dropItems?.find((item) => item.storage === 'used')
    expect(used?.quantity).toBe(2)
    expect(settledOf(used)).toEqual([false, false])
  })

  it('판매 기록의 분배 제외·파티를 바꾼 뒤 취소해도 보관함 정산이 인원과 맞게 남는다', async () => {
    await loadStore()
    await storeWithParty()
    const recordId = state().records[0].id
    await state().setAllStorageDistributions(state().storage[0].id, true)
    const edit = { ...sale, characterId: 'char' }

    await state().sellFromStorage(state().storage[0].id, {
      ...sale,
      distributions: members(['파티원A', '파티원B'])
    })
    await state().updateStorageSale(recordId, {
      ...edit,
      splitExcluded: true,
      distributions: undefined
    })
    await state().updateStorageSale(recordId, {
      ...edit,
      splitExcluded: undefined,
      distributions: members()
    })
    // 화면은 분배 제외를 풀 때 미정산 목록을 새로 만들어 넘긴다 — 정산한 체크는 이어진다
    expect(settledOf(state().records[0])).toEqual([true, true])
    await state().toggleRecordDistribution(recordId, '파티원B')
    await state().cancelStorageSale(recordId)
    expect(settledOf(state().storage[0])).toEqual([true, false])

    // 4인 파티로 바꾼 뒤 취소하면 인원도 정산 목록과 같다
    await state().sellFromStorage(state().storage[0].id, { ...sale, distributions: members() })
    await state().updateStorageSale(recordId, {
      ...edit,
      partyId: 'party-2',
      partyTitle: '4인팟',
      partySize: 4,
      distributions: [...members(), { memberName: '파티원C', settled: true }]
    })
    await state().cancelStorageSale(recordId)
    expect(state().storage[0]).toMatchObject({ partyId: 'party-2', partySize: 4 })
    expect(state().records[0]).toMatchObject({ partyId: 'party-2', partySize: 4 })
    expect(settledOf(state().storage[0])).toEqual([false, false, true])
  })

  it('파티를 바꾸며 켠 분배 제외를 다시 꺼도 취소하면 바꾼 파티의 정산이 남는다', async () => {
    await loadStore()
    await storeWithParty()
    const recordId = state().records[0].id
    await state().sellFromStorage(state().storage[0].id, { ...sale, distributions: members() })
    const edit = {
      ...sale,
      characterId: 'char',
      partyId: 'party-2',
      partyTitle: '4인팟',
      partySize: 4
    }
    await state().updateStorageSale(recordId, {
      ...edit,
      splitExcluded: true,
      distributions: undefined
    })
    await state().updateStorageSale(recordId, {
      ...edit,
      splitExcluded: undefined,
      distributions: [...members(), { memberName: '파티원C', settled: false }]
    })
    expect(state().records[0].splitExcluded).toBeUndefined()
    await state().cancelStorageSale(recordId)
    expect(state().storage[0]).toMatchObject({ partyId: 'party-2', partySize: 4 })
    expect(state().storage[0].splitExcluded).toBeUndefined()
    expect(settledOf(state().storage[0])).toEqual([false, false, false])
  })

  it('결산한 주 획득의 판매에서 파티를 바꾼 뒤 취소하면 `판매됨` 묶음도 바꾼 파티의 보관으로 돌아온다', async () => {
    await loadStore({ history: [pastWeek()] })
    await storeWithParty(PAST_WEEK, '2026-10-10T10:00:00.000Z')
    await state().sellFromStorage(state().storage[0].id, { ...sale, distributions: members() })
    const soldId = state().records[0].id
    await state().updateStorageSale(soldId, {
      ...sale,
      characterId: 'char',
      partyId: 'party-2',
      partyTitle: '다른 파티',
      splitExcluded: undefined,
      distributions: members()
    })
    await state().cancelStorageSale(soldId)
    expect(state().history[0].dropItems).toHaveLength(1)
    expect(state().history[0].dropItems?.[0]).toMatchObject({
      storage: 'acquired',
      quantity: 1,
      totalPrice: 0,
      partyId: 'party-2'
    })
    expect(
      summarizePartyDrops('party-2', [], state().history, state().storage, ITEMS)
    ).toMatchObject({ acquisitionCount: 1, storageCount: 1, pendingDistributionCount: 2 })
  })

  it('혼자 얻었거나 분배 제외·파티 미선택이면 보관함에 정산을 남기지 않는다', async () => {
    await loadStore()
    const settlement = { salePrice: 15_0000_0000, feeRate: 0.05, distributions: members() }
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 1, undefined, NOW, {
      ...PARTY,
      ...settlement
    })
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 3, undefined, NOW, {
      ...PARTY,
      ...settlement,
      splitExcluded: true
    })
    // 파티 없이 사용할 때 만든 임시 목록은 되돌려도 보관함에 남지 않는다
    await state().addToStorage('char', 'belt', CURRENT_WEEK, 3, undefined, NOW)
    await state().consumeFromStorage(state().storage[2].id, {
      partySize: 3,
      salePrice: 15_0000_0000,
      distributions: [{ memberName: '파티원 2', settled: false }]
    })
    const used = state().records.find((record) => record.storage === 'used')!
    await state().restoreFromUsed({
      id: used.id,
      weekKey: CURRENT_WEEK,
      itemId: 'belt',
      characterId: 'char',
      partySize: 3
    })
    expect(state().storage).toHaveLength(3)
    for (const entry of state().storage) {
      expect(entry.distributions).toBeUndefined()
      expect(entry.salePrice).toBeUndefined()
    }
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

describe('분배받은 드롭의 결산 묶음', () => {
  const received = (memberName: string): DropRecord['distributions'] => [
    { memberName, settled: false, sendAmount: 100, shareRatio: 0.5, direction: 'receive' }
  ]
  const record = (id: string, distributions: DropRecord['distributions']): DropRecord => ({
    id,
    characterId: 'char',
    dropItemId: 'belt',
    quantity: 1,
    snapshotPrice: 200,
    partySize: 2,
    partyId: 'party-1',
    recordedAt: '2026-10-09T03:00:00.000Z',
    weekKey: PAST_WEEK,
    distributions
  })
  const RECORDS = [
    record('sent', [{ memberName: '파티원A', settled: false }]),
    record('from-a', received('파티원A')),
    record('from-b', received('파티원B'))
  ]

  it('Main 결산에서 내가 나눠 준 것·분배자가 다른 것을 따로 묶는다', () => {
    const snapshot = buildWeeklySnapshot({
      weekKey: PAST_WEEK,
      nowIso: NOW,
      characters: [],
      dropItems: ITEMS,
      dropRecords: RECORDS,
      ledgerEntries: [],
      timestamps: { lastDailyReset: NOW, lastWeeklyReset: NOW, lastMonthlyReset: NOW },
      bossMap: new Map()
    })
    expect(snapshot.record.dropItems).toHaveLength(3)
    expect(snapshot.record.dropIncome).toBe(300)
  })

  const settledWeek = (dropItems: WeeklyIncomeRecord['dropItems']): WeeklyIncomeRecord =>
    ({
      weekKey: PAST_WEEK,
      bossIncome: 0,
      dropIncome: (dropItems ?? []).reduce((sum, item) => sum + item.totalPrice, 0),
      ledgerNet: 0,
      dropItems
    }) as unknown as WeeklyIncomeRecord
  const group = (
    overrides: Partial<NonNullable<WeeklyIncomeRecord['dropItems']>[number]>
  ): NonNullable<WeeklyIncomeRecord['dropItems']>[number] => ({
    dropItemId: 'belt',
    dropItemName: '몽환의 벨트',
    characterId: 'char',
    quantity: 1,
    totalPrice: 100,
    partySize: 2,
    ...overrides
  })

  it('파티 없는 일반 드롭이 섞여 있어도 분배받은 묶음에 메모를 저장한다', async () => {
    await loadStore({
      history: [
        settledWeek([group({}), group({ partyId: 'party-1', distributions: received('파티원A') })])
      ]
    })
    await state().updateSettledEntryMemo(PAST_WEEK, 'char', 'belt', 2, undefined, '받은 것', {
      partyId: 'party-1',
      receivedFrom: '파티원a'
    })
    expect(state().history[0].dropItems?.map((item) => item.memo)).toEqual([undefined, '받은 것'])
  })

  it('결산한 주에 분배받은 기록을 더하면 내가 판 묶음과 합치지 않는다', async () => {
    await loadStore({
      history: [
        settledWeek([
          group({ partyId: 'party-1', distributions: [{ memberName: '파티원A', settled: true }] })
        ])
      ]
    })
    await state().addRecord(
      'char',
      'belt',
      1,
      200,
      PAST_WEEK,
      2,
      undefined,
      '2026-10-09T03:00:00.000Z',
      300,
      0.05,
      { partyId: 'party-1', distributions: received('파티원A') }
    )
    expect(state().history[0].dropItems).toHaveLength(2)
    expect(state().history[0].dropIncome).toBe(200)
  })

  it('결산 묶음에서 1개만 분배자를 바꾸면 나머지와 금액 합계가 그대로다', async () => {
    await loadStore({
      history: [
        settledWeek([
          group({
            quantity: 2,
            totalPrice: 150,
            partyId: 'party-1',
            distributions: received('파티원A')
          })
        ])
      ]
    })
    await state().moveSettledDropUnit(
      PAST_WEEK,
      {
        characterId: 'char',
        dropItemId: 'belt',
        partySize: 2,
        storage: undefined,
        partyId: 'party-1',
        receivedFrom: '파티원a'
      },
      {
        characterId: 'char',
        dropItemId: 'belt',
        partySize: 2,
        totalPrice: 75,
        partyId: 'party-1',
        distributions: received('파티원B')
      }
    )
    const items = state().history[0].dropItems ?? []
    expect(items.map((item) => [item.distributions?.[0].memberName, item.totalPrice])).toEqual([
      ['파티원A', 75],
      ['파티원B', 75]
    ])
    expect(state().history[0].dropIncome).toBe(150)
  })

  it('이름 대소문자만 다른 분배자는 한 묶음이고, 하나라도 못 받았으면 미수령으로 남는다', () => {
    const merged = mergeDistributions(received('Abc'), [
      { ...received('abc')![0], settled: true, settledAt: NOW }
    ])
    expect(merged?.[0].settled).toBe(false)
  })

  it('결산한 주에서 고른 묶음의 수령만 체크하고, 다시 불러와도 묶음이 합쳐지지 않는다', async () => {
    const groups = RECORDS.map(({ distributions }) => ({
      dropItemId: 'belt',
      dropItemName: '몽환의 벨트',
      characterId: 'char',
      quantity: 1,
      totalPrice: 100,
      partySize: 2,
      partyId: 'party-1',
      distributions
    }))
    await loadStore({
      history: [
        {
          weekKey: PAST_WEEK,
          bossIncome: 0,
          dropIncome: 300,
          ledgerNet: 0,
          dropItems: groups
        } as unknown as WeeklyIncomeRecord
      ]
    })
    await state().toggleSettledDropDistribution(
      PAST_WEEK,
      {
        characterId: 'char',
        dropItemId: 'belt',
        partySize: 2,
        storage: undefined,
        partyId: 'party-1',
        receivedFrom: '파티원b'
      },
      '파티원B'
    )
    const items = state().history[0].dropItems ?? []
    expect(items).toHaveLength(3)
    expect(items.map((item) => item.distributions?.[0].settled)).toEqual([false, false, true])
  })
})
