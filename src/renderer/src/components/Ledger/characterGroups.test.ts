import { describe, expect, it } from 'vitest'
import type { LedgerEntry } from '@shared/types'
import { findGroupsToReveal, groupLedgerByCharacter } from './characterGroups'

const entry = (
  id: string,
  characterId: string | undefined,
  type: 'income' | 'expense',
  amount: number
): LedgerEntry => ({ id, characterId, type, amount, category: '기타', date: '2026-12-17' })

describe('groupLedgerByCharacter', () => {
  it('항목 순서를 지키며 먼저 나온 캐릭터부터 묶고 순액을 더한다', () => {
    const groups = groupLedgerByCharacter([
      entry('1', 'b', 'income', 100),
      entry('2', 'a', 'expense', 30),
      entry('3', 'b', 'expense', 150)
    ])
    expect(groups.map((g) => [g.characterId, g.entries.map((e) => e.id), g.net])).toEqual([
      ['b', ['1', '3'], -50],
      ['a', ['2'], -30]
    ])
  })

  it('캐릭터가 없는 항목은 한 묶음으로 맨 뒤에 둔다', () => {
    const groups = groupLedgerByCharacter([
      entry('1', undefined, 'income', 10),
      entry('2', 'a', 'income', 20),
      entry('3', '', 'income', 5)
    ])
    expect(groups.map((g) => [g.characterId, g.net])).toEqual([
      ['a', 20],
      ['', 15]
    ])
  })
})

describe('findGroupsToReveal', () => {
  const groups = groupLedgerByCharacter([
    entry('a1', 'a', 'income', 1),
    entry('a2', 'a', 'income', 1),
    entry('a3', 'a', 'income', 1),
    entry('b1', 'b', 'income', 1)
  ])

  it('먼저 보여 주는 줄 안의 항목이면 묶음만 연다', () => {
    expect(findGroupsToReveal(groups, new Set(['a2']), 2)).toEqual({ open: ['a'], full: [] })
  })

  it('더 보기 뒤에 있는 항목이면 전부 펼친다', () => {
    expect(findGroupsToReveal(groups, new Set(['a3', 'b1']), 2)).toEqual({
      open: ['a', 'b'],
      full: ['a']
    })
  })

  it('목록에 없는 항목이면 아무것도 펼치지 않는다', () => {
    expect(findGroupsToReveal(groups, new Set(['x']), 2)).toEqual({ open: [], full: [] })
  })
})
