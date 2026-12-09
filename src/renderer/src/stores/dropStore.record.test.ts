import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { WeeklyIncomeRecord } from '@shared/types'
import { useDropStore } from './dropStore'

// 가상 시각 KST 2026-10-02(금) 15:00 → 이번 주차는 2026-10-01
const NOW = '2026-10-02T06:00:00.000Z'
const PAST_WEEK = '2026-09-24'

function pastWeekHistory(recordedAt?: string): WeeklyIncomeRecord {
  return {
    id: PAST_WEEK,
    weekKey: PAST_WEEK,
    weekEnd: '2026-09-30T15:00:00.000Z',
    crystalIncome: 0,
    dropIncome: 1_000,
    characterIncomes: [],
    dropItems: [
      {
        dropItemId: 'item',
        dropItemName: '아이템',
        characterId: 'char',
        quantity: 1,
        totalPrice: 1_000,
        partySize: 1,
        ...(recordedAt && { recordedAt })
      }
    ]
  }
}

async function loadStore(history: WeeklyIncomeRecord[]): Promise<void> {
  stubApi('getDropItems', () => [{ id: 'item', name: '아이템', price: 1_000 }])
  stubApi('getDropRecords', () => [])
  stubApi('getIncomeHistory', () => history)
  stubApi('getCharacters', () => [{ id: 'char', name: '캐릭터' }])
  stubApi('getPendingWeeklyResetRecord', () => null)
  await useDropStore.getState().load()
}

function pastWeekDropItems(): NonNullable<WeeklyIncomeRecord['dropItems']> {
  return (
    useDropStore.getState().history.find((record) => record.weekKey === PAST_WEEK)?.dropItems ?? []
  )
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useDropStore.setState({ items: [], records: [], history: [], loaded: false })
})

describe('드롭 기록 날짜 지정', () => {
  it('이번 주 기록은 고른 시각을 recordedAt으로 남긴다', async () => {
    await loadStore([])
    const chosen = '2026-10-01T06:00:00.000Z'

    await useDropStore.getState().addRecord('char', 'item', 1, 1_000, '2026-10-01', 1, '', chosen)

    expect(useDropStore.getState().records).toHaveLength(1)
    expect(useDropStore.getState().records[0]).toMatchObject({
      weekKey: '2026-10-01',
      recordedAt: chosen
    })
  })

  it('지난 주차 결산에 합칠 때 주차 안에서 가장 늦은 드롭 날짜를 남긴다', async () => {
    await loadStore([pastWeekHistory('2026-09-25T03:00:00.000Z')])

    await useDropStore
      .getState()
      .addRecord('char', 'item', 1, 1_000, PAST_WEEK, 1, '', '2026-09-29T03:00:00.000Z')
    expect(pastWeekDropItems()[0]).toMatchObject({
      quantity: 2,
      recordedAt: '2026-09-29T03:00:00.000Z'
    })

    // 더 이른 날짜를 추가해도 가장 늦은 날짜는 그대로다
    await useDropStore
      .getState()
      .addRecord('char', 'item', 1, 1_000, PAST_WEEK, 1, '', '2026-09-26T03:00:00.000Z')
    expect(pastWeekDropItems()[0]).toMatchObject({
      quantity: 3,
      recordedAt: '2026-09-29T03:00:00.000Z'
    })
  })

  it('날짜가 없던 결산 항목에도 고른 날짜를 남긴다', async () => {
    await loadStore([pastWeekHistory()])

    await useDropStore
      .getState()
      .addRecord('char', 'item', 1, 1_000, PAST_WEEK, 1, '', '2026-09-27T03:00:00.000Z')

    expect(pastWeekDropItems()[0]?.recordedAt).toBe('2026-09-27T03:00:00.000Z')
  })

  it('날짜를 주지 않으면 지난 주차 결산에 recordedAt을 새로 만들지 않는다 (기존 동작)', async () => {
    await loadStore([pastWeekHistory()])

    await useDropStore.getState().addRecord('char', 'item', 1, 1_000, PAST_WEEK, 1)

    expect(pastWeekDropItems()[0]?.recordedAt).toBeUndefined()
  })

  it('판매 금액과 수수료율을 함께 기록하면 레코드에 보존된다', async () => {
    await loadStore([])

    // 판매가 10억, 수수료 5% (5,000만 차감), 실수령액 9.5억
    await useDropStore
      .getState()
      .addRecord(
        'char',
        'item',
        1,
        950_000_000,
        '2026-10-01',
        2,
        '테스트 메모',
        undefined,
        1_000_000_000,
        0.05
      )

    const record = useDropStore.getState().records[0]
    expect(record).toMatchObject({
      snapshotPrice: 950_000_000,
      partySize: 2,
      salePrice: 1_000_000_000,
      feeRate: 0.05
    })
  })
})
