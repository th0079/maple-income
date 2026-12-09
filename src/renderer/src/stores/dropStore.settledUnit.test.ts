import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, DropItem, WeeklyIncomeRecord } from '@shared/types'
import { buildWeekDropDetails } from '../utils/dropAnalytics'
import { useDropStore, type SettledDropUnitSource } from './dropStore'

/* 결산한 주의 묶음은 목록에서 1개짜리 줄로 쪼개 보인다 — 한 줄을 고치면 그 1개만 바뀌어야 한다 */

// 가상 시각 KST 2026-10-02(금) 15:00 → 이번 주차는 2026-10-01
const NOW = '2026-10-02T06:00:00.000Z'
const PAST_WEEK = '2026-09-24'
// 지운 캐릭터의 결산 묶음은 불러올 때 이 id로 바뀐다 (dropStore LEGACY_UNKNOWN_CHARACTER_ID)
const UNKNOWN = '__legacy_unknown_character__'

type WeeklyDropItem = NonNullable<WeeklyIncomeRecord['dropItems']>[number]

function settled(dropItems: WeeklyDropItem[]): WeeklyIncomeRecord {
  return {
    id: PAST_WEEK,
    weekKey: PAST_WEEK,
    weekEnd: '2026-09-30T15:00:00.000Z',
    crystalIncome: 0,
    dropIncome: dropItems.reduce((sum, item) => sum + item.totalPrice, 0),
    characterIncomes: [],
    dropItems
  }
}

function group(overrides: Partial<WeeklyDropItem> = {}): WeeklyDropItem {
  return {
    dropItemId: 'item',
    dropItemName: '아이템',
    characterId: 'char',
    quantity: 3,
    totalPrice: 3_000,
    partySize: 1,
    recordedAt: '2026-09-25T03:00:00.000Z',
    ...overrides
  }
}

async function loadStore(history: WeeklyIncomeRecord[], price = 1_000): Promise<void> {
  stubApi('getDropItems', () => [{ id: 'item', name: '아이템', price }])
  stubApi('getDropRecords', () => [])
  stubApi('getIncomeHistory', () => history)
  stubApi('getCharacters', () => [{ id: 'char', name: '캐릭터' }])
  stubApi('getPendingWeeklyResetRecord', () => null)
  await useDropStore.getState().load()
}

function pastWeek(): WeeklyIncomeRecord {
  return useDropStore.getState().history.find((record) => record.weekKey === PAST_WEEK)!
}

const source = (
  overrides: Partial<{ characterId: string; partySize: number }> = {}
): SettledDropUnitSource => ({
  characterId: 'char',
  dropItemId: 'item',
  partySize: 1,
  storage: undefined,
  ...overrides
})

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useDropStore.setState({ items: [], records: [], history: [], loaded: false })
})

describe('결산 묶음 1개 단위 연산', () => {
  it('3개 묶음의 한 줄 메모를 고쳐도 개수·금액은 그대로다', async () => {
    await loadStore([settled([group()])])

    const moved = await useDropStore.getState().moveSettledDropUnit(PAST_WEEK, source(), {
      characterId: 'char',
      dropItemId: 'item',
      partySize: 1,
      totalPrice: 1_000,
      memo: '메모'
    })

    expect(moved).toBe(true)
    expect(pastWeek().dropItems).toEqual([
      expect.objectContaining({ quantity: 3, totalPrice: 3_000, memo: '메모', partySize: 1 })
    ])
    expect(pastWeek().dropIncome).toBe(3_000)
  })

  it('같은 묶음에서 메모를 비우면 묶음 메모도 지워진다', async () => {
    await loadStore([settled([group({ memo: '옛 메모' })])])

    await useDropStore.getState().moveSettledDropUnit(PAST_WEEK, source(), {
      characterId: 'char',
      dropItemId: 'item',
      partySize: 1,
      totalPrice: 1_000,
      memo: ''
    })

    expect(pastWeek().dropItems?.[0].memo).toBeUndefined()
    expect(pastWeek().dropItems?.[0].quantity).toBe(3)
  })

  it('한 줄의 파티 인원을 2로 바꾸면 그 1개만 2인 묶음으로 옮긴다 (중복 없음)', async () => {
    await loadStore([settled([group()])])

    await useDropStore.getState().moveSettledDropUnit(PAST_WEEK, source(), {
      characterId: 'char',
      dropItemId: 'item',
      partySize: 2,
      totalPrice: 500
    })

    const items = pastWeek().dropItems!
    expect(items).toHaveLength(2)
    expect(items.find((item) => item.partySize === 1)).toMatchObject({
      quantity: 2,
      totalPrice: 2_000
    })
    expect(items.find((item) => item.partySize === 2)).toMatchObject({
      quantity: 1,
      totalPrice: 500,
      recordedAt: '2026-09-25T03:00:00.000Z'
    })
    expect(pastWeek().dropIncome).toBe(2_500)
  })

  it('한 줄 삭제는 묶음에서 1개만 뺀다', async () => {
    await loadStore([settled([group()])])

    await useDropStore.getState().moveSettledDropUnit(PAST_WEEK, source(), null)

    expect(pastWeek().dropItems).toEqual([
      expect.objectContaining({ quantity: 2, totalPrice: 2_000 })
    ])
  })

  it('알 수 없는 캐릭터 묶음 3개 중 한 줄을 배정하면 1개만 옮긴다', async () => {
    await loadStore([settled([group({ characterId: UNKNOWN })])])

    await useDropStore.getState().moveSettledDropUnit(PAST_WEEK, source({ characterId: UNKNOWN }), {
      characterId: 'char',
      dropItemId: 'item',
      partySize: 1
    })

    const items = pastWeek().dropItems!
    expect(items.find((item) => item.characterId === UNKNOWN)).toMatchObject({
      quantity: 2,
      totalPrice: 2_000
    })
    expect(items.find((item) => item.characterId === 'char')).toMatchObject({
      quantity: 1,
      totalPrice: 1_000
    })
    expect(pastWeek().dropIncome).toBe(3_000)
  })

  it('묶음을 못 찾으면 아무것도 바꾸지 않고 false', async () => {
    await loadStore([settled([group()])])

    const moved = await useDropStore
      .getState()
      .moveSettledDropUnit(PAST_WEEK, source({ characterId: 'other' }), null)

    expect(moved).toBe(false)
    expect(pastWeek().dropItems).toEqual([expect.objectContaining({ quantity: 3 })])
  })
})

describe('결산 묶음의 파티 인원 (화면 추정 vs 저장값)', () => {
  const characters = [{ id: 'char', name: '캐릭터' }] as Character[]
  const itemsAt = (price: number): DropItem[] => [{ id: 'item', name: '아이템', price } as DropItem]

  it('저장값이 1인이면 시세가 올라도 인원을 추정하지 않는다', () => {
    const history = [settled([group({ quantity: 1, totalPrice: 100_000_000 })])]
    const [detail] = buildWeekDropDetails(
      PAST_WEEK,
      history[0],
      [],
      itemsAt(200_000_000),
      characters
    )
    expect(detail).toMatchObject({ partySize: 1, storedPartySize: 1 })
  })

  it('인원이 없는 옛 결산은 화면에만 추정 인원을 쓰고, 삭제는 저장된 묶음을 지운다', async () => {
    const legacy = group({ quantity: 1, totalPrice: 100_000_000, partySize: undefined })
    const history = [settled([legacy])]
    const [detail] = buildWeekDropDetails(
      PAST_WEEK,
      history[0],
      [],
      itemsAt(200_000_000),
      characters
    )
    expect(detail).toMatchObject({ partySize: 2, storedPartySize: 1 })

    await loadStore(history, 200_000_000)
    const removed = await useDropStore.getState().moveSettledDropUnit(
      PAST_WEEK,
      {
        characterId: detail.characterId,
        dropItemId: detail.itemId,
        partySize: detail.storedPartySize,
        storage: detail.storage
      },
      null
    )

    expect(removed).toBe(true)
    expect(pastWeek().dropItems).toEqual([])
    expect(pastWeek().dropIncome).toBe(0)
  })
})
