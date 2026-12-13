import { describe, expect, it } from 'vitest'
import type { WeeklyIncomeDropItem, WeeklyIncomeRecord } from '@shared/types'
import { MAX_REMINDERS, type ReminderSchedule } from '@shared/desktopPreferences'
import { revertCubePrices } from './cubePrices'
import { revertDropChange, type DropUndoSnapshot } from './dropUndo'
import { restoreRemovedReminderList } from './reminderUndo'
import { revertListChange } from './undoMerge'

interface Row {
  id: string
  value: number
}
const row = (id: string, value = 1): Row => ({ id, value })
const revert = (before: Row[], after: Row[], current: Row[]): string[] | null =>
  revertListChange(before, after, current, (item) => item.id)?.map(
    (item) => `${item.id}${item.value}`
  ) ?? null

describe('바뀐 항목만 되돌리기', () => {
  it('지운 항목을 원래 이웃 옆에 다시 넣고 다른 변경은 둔다', () => {
    const before = [row('a'), row('b'), row('c')]
    const after = [row('a'), row('c')]
    expect(revert(before, after, after)).toEqual(['a1', 'b1', 'c1'])
    expect(revert(before, after, [row('n'), row('a', 5), row('c')])).toEqual([
      'n1',
      'a5',
      'b1',
      'c1'
    ])
    // 앞 이웃이 없어졌으면 뒤 이웃 앞, 이웃이 모두 없으면 끝
    expect(revert(before, after, [row('n'), row('c')])).toEqual(['n1', 'b1', 'c1'])
    expect(revert(before, after, [row('n')])).toEqual(['n1', 'b1'])
  })

  it('이어서 지운 두 항목은 어느 순서로 되돌려도 원래 순서가 된다', () => {
    const start = [row('a'), row('b'), row('c')]
    const first = [row('c'), row('b')].reverse()
    const second = [row('c')]
    const undoFirst = revertListChange(start, first, second, (item) => item.id)!
    expect(revert(first, second, undoFirst)).toEqual(['a1', 'b1', 'c1'])
    const undoSecond = revertListChange(first, second, second, (item) => item.id)!
    expect(revert(start, first, undoSecond)).toEqual(['a1', 'b1', 'c1'])
  })

  it('추가한 항목은 빼고 고친 항목은 그 자리에서 되돌린다', () => {
    expect(revert([row('a')], [row('a', 2), row('b')], [row('n'), row('a', 2), row('b')])).toEqual([
      'n1',
      'a1'
    ])
  })

  it('같은 항목이 또 바뀌었거나 키가 겹치면 되돌리지 않는다', () => {
    const before = [row('a'), row('b')]
    expect(revert(before, [row('a', 2), row('b')], [row('a', 3), row('b')])).toBeNull()
    expect(revert(before, [row('a', 2), row('b')], [row('b')])).toBeNull()
    expect(revert(before, [row('b')], [row('a', 9), row('b')])).toBeNull()
    expect(revert(before, [row('b')], [row('b'), row('b', 2)])).toBeNull()
  })
})

const group = (dropItemId: string, settled: boolean, totalPrice = 10): WeeklyIncomeDropItem => ({
  dropItemId,
  dropItemName: dropItemId,
  characterId: 'char',
  quantity: 1,
  totalPrice,
  partySize: 2,
  distributions: [{ memberName: '파티원', settled }]
})
const week = (dropItems: WeeklyIncomeDropItem[], weekKey = '2026-10-08'): WeeklyIncomeRecord => ({
  id: weekKey,
  weekKey,
  weekEnd: weekKey,
  crystalIncome: 100,
  characterIncomes: [],
  dropItems,
  dropIncome: dropItems.reduce((sum, dropItem) => sum + dropItem.totalPrice, 0)
})
const drops = (overrides: Partial<DropUndoSnapshot>): DropUndoSnapshot => ({
  items: [],
  records: [],
  history: [],
  storage: [],
  ...overrides
})
const settledOf = (snapshot: DropUndoSnapshot | null): (boolean | undefined)[] | undefined =>
  snapshot?.history[0].dropItems?.map((dropItem) => dropItem.distributions?.[0].settled)

describe('드롭 되돌리기', () => {
  it('같은 결산 주의 다른 묶음 정산은 두고 고른 묶음만 되돌린다', () => {
    const before = drops({ history: [week([group('a', false), group('b', false)])] })
    const after = drops({ history: [week([group('a', true), group('b', false)])] })
    const current = drops({ history: [week([group('a', true), group('b', true)])] })
    expect(settledOf(revertDropChange(before, after, current))).toEqual([false, true])
  })

  it('결산한 주에서 지운 묶음을 되돌리면 드롭 수익도 그만큼만 돌아온다', () => {
    const before = drops({ history: [week([group('a', true, 10), group('b', true, 20)])] })
    const after = drops({ history: [week([group('b', true, 20)])] })
    const current = drops({ history: [week([group('b', true, 20), group('c', true, 5)])] })
    const reverted = revertDropChange(before, after, current)
    expect(reverted?.history[0].dropIncome).toBe(35)
    expect(reverted?.history[0].dropItems).toHaveLength(3)
  })

  it('그 사이 주간 결산이 끝났으면 지운 기록을 되살리지 않는다', () => {
    const record = { id: 'r', dropItemId: 'a' } as DropUndoSnapshot['records'][number]
    expect(
      revertDropChange(
        drops({ records: [record] }),
        drops({}),
        drops({ history: [week([], '2026-10-15')] })
      )
    ).toBeNull()
  })

  it('만든 아이템을 그 사이 다른 기록이 쓰면 아이템을 지우지 않는다', () => {
    const item = { id: 'new', name: '새 아이템' } as DropUndoSnapshot['items'][number]
    const record = { id: 'r', dropItemId: 'new' } as DropUndoSnapshot['records'][number]
    const after = drops({ items: [item] })
    expect(revertDropChange(drops({}), after, after)?.items).toEqual([])
    expect(
      revertDropChange(drops({}), after, drops({ items: [item], records: [record] }))
    ).toBeNull()
  })

  const belt = { id: 'belt', name: '몽환의 벨트', price: 1 } as DropUndoSnapshot['items'][number]
  const beltRecord = {
    id: 'r',
    dropItemId: 'belt',
    characterId: 'char'
  } as DropUndoSnapshot['records'][number]

  it('그 사이 지운 캐릭터의 기록은 되살리지 않는다', () => {
    const before = drops({ items: [belt], records: [beltRecord] })
    const after = drops({ items: [belt] })
    expect(revertDropChange(before, after, after)?.records).toEqual([beltRecord])
    expect(revertDropChange(before, after, after, new Set(['char']))).toBeNull()
    expect(revertDropChange(before, after, after, new Set(['other']))).not.toBeNull()
  })

  it('그 사이 아이템 이름을 바꿨거나 같은 이름으로 다시 등록했으면 되돌리지 않는다', () => {
    const before = drops({ items: [belt], records: [beltRecord] })
    expect(
      revertDropChange(
        before,
        drops({ items: [belt] }),
        drops({ items: [{ ...belt, name: '새 이름' }] })
      )
    ).toBeNull()
    // 시세만 바뀐 것은 되돌리기를 막지 않는다
    expect(
      revertDropChange(before, drops({ items: [belt] }), drops({ items: [{ ...belt, price: 2 }] }))
        ?.items[0].price
    ).toBe(2)
    expect(
      revertDropChange(before, drops({}), drops({ items: [{ ...belt, id: 'belt-2' }] }))
    ).toBeNull()
  })

  it('새 아이템에 아이콘만 채워졌으면 등록을 되돌린다', () => {
    const after = drops({ items: [belt], records: [beltRecord] })
    const current = drops({
      items: [{ ...belt, iconUrl: 'icon' }],
      records: [beltRecord]
    })
    expect(revertDropChange(drops({}), after, current)).toEqual(drops({}))
  })

  it('드롭 목록이 없던 옛 결산 주도 다른 변경을 두고 되돌린다', () => {
    const legacy = { ...week([]), dropItems: undefined }
    const before = drops({ items: [belt], history: [legacy] })
    const after = drops({ history: [week([])] })
    const current = drops({ history: [week([group('b', true, 20)])] })
    const reverted = revertDropChange(before, after, current)
    expect(reverted?.items).toEqual([belt])
    expect(reverted?.history[0]).toMatchObject({ dropIncome: 20, dropItems: [{ dropItemId: 'b' }] })
  })
})

describe('알림·큐브 가격 되돌리기', () => {
  const reminder = (id: string): ReminderSchedule =>
    ({ id, updatedAt: 'old' }) as unknown as ReminderSchedule

  it('지운 알림만 되살리고, 새 알림까지 최대 개수를 넘으면 되돌리지 않는다', () => {
    const full = Array.from({ length: MAX_REMINDERS }, (_, index) => reminder(`r${index}`))
    const restore = (before: ReminderSchedule[]): ReminderSchedule[] | null => {
      const after = before.slice(1)
      return restoreRemovedReminderList(before, after, [...after, reminder('new')], 'r0', 'now')
    }
    expect(restore(full)).toBeNull()
    const restored = restore(full.slice(0, 3))
    expect(restored?.map((item) => item.id)).toEqual(['r0', 'r1', 'r2', 'new'])
    expect(restored?.map((item) => item.updatedAt)).toEqual(['now', 'old', 'old', 'old'])
  })

  it('바꾼 큐브 가격만 되돌린다', () => {
    expect(revertCubePrices({ a: 1, b: 2 }, { b: 2 }, { b: 5, c: 3 })).toEqual({ a: 1, b: 5, c: 3 })
    expect(revertCubePrices({ a: 1 }, {}, { a: 9 })).toBeNull()
  })
})
