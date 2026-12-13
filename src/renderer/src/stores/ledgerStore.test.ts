import { apiCalls, resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { LedgerEntry, PotionSessionEntry } from '@shared/types'
import { useLedgerStore } from './ledgerStore'
import { usePotionSessionStore } from './potionSessionStore'

const manualEntry: LedgerEntry = {
  id: 'ledger-manual',
  type: 'expense',
  category: '스타포스 강화',
  amount: 1_000_000,
  description: '22성 도전',
  date: '2026-10-01T00:00:00.000Z'
}

const linkedEntry: LedgerEntry = {
  id: 'ledger-linked',
  type: 'income',
  category: '사냥',
  amount: 5_000_000,
  description: '사냥 1시간',
  date: '2026-10-02T00:00:00.000Z'
}

const potionEntry: PotionSessionEntry = {
  id: 'potion-1',
  durationMinutes: 60,
  mesoEarned: 5_000_000,
  solErdaFragmentCount: 0,
  date: '2026-10-02T00:00:00.000Z',
  ledgerEntryId: linkedEntry.id
}

beforeEach(() => {
  resetFakeWindow()
  useLedgerStore.setState({ entries: [manualEntry, linkedEntry], loaded: true })
  usePotionSessionStore.setState({ entries: [potionEntry], loaded: true })
})

describe('가계부 메모 수정', () => {
  it('메모만 바꾸고 나머지 값은 그대로 저장한다', async () => {
    await useLedgerStore.getState().updateEntry(manualEntry.id, { description: '23성 도전' })

    const saves = apiCalls.filter((call) => call.method === 'setLedgerEntries')
    expect(saves).toHaveLength(1)
    const [saved] = saves[0].args as [LedgerEntry[]]
    expect(saved[0]).toEqual({ ...manualEntry, description: '23성 도전' })
    expect(saved[1]).toEqual(linkedEntry)
    expect(useLedgerStore.getState().entries).toEqual(saved)
  })

  it('메모를 비우면 메모 없이 저장한다', async () => {
    await useLedgerStore.getState().updateEntry(manualEntry.id, { description: undefined })

    expect(useLedgerStore.getState().entries[0].description).toBeUndefined()
  })

  it('사냥 기록과 연동된 항목은 바꾸지 않는다', async () => {
    await useLedgerStore.getState().updateEntry(linkedEntry.id, { description: '바뀜' })

    expect(apiCalls.some((call) => call.method === 'setLedgerEntries')).toBe(false)
    expect(useLedgerStore.getState().entries[1]).toEqual(linkedEntry)
  })
})

describe('아이템 판매 경매장 수수료', () => {
  it('판매 금액과 수수료율을 실수령액과 함께 저장한다', async () => {
    const entry = await useLedgerStore
      .getState()
      .addEntry('income', '아이템 판매', 950_000_000, undefined, undefined, undefined, {
        salePrice: 1_000_000_000,
        feeRate: 0.05
      })

    expect(entry).toMatchObject({ amount: 950_000_000, salePrice: 1_000_000_000, feeRate: 0.05 })
    const saves = apiCalls.filter((call) => call.method === 'setLedgerEntries')
    const [saved] = saves[0].args as [LedgerEntry[]]
    expect(saved[0]).toEqual(entry)
  })

  it('수수료를 적용하지 않으면 판매 정보 없이 저장한다', async () => {
    const entry = await useLedgerStore.getState().addEntry('income', '아이템 판매', 1_000)

    expect('salePrice' in entry).toBe(false)
    expect('feeRate' in entry).toBe(false)
  })
})

describe('여러 항목 한 번에 등록 (강화 기록 빠른 등록)', () => {
  it('항목마다 새 id로 맨 앞에 넣고 저장은 한 번만 한다', async () => {
    const added = await useLedgerStore.getState().addEntries([
      {
        type: 'expense',
        category: '스타포스 강화',
        amount: 300_000_000,
        description: '아케인셰이드 투핸드소드 17→18성 · 3회',
        date: '2026-10-31T12:00:00.000Z'
      },
      {
        type: 'expense',
        category: '잠재능력 재설정',
        amount: 80_000_000,
        description: '에테르넬 숄더 블랙 큐브 2회',
        date: '2026-10-31T13:00:00.000Z'
      }
    ])

    expect(added).toHaveLength(2)
    expect(new Set(added.map((entry) => entry.id)).size).toBe(2)
    const saves = apiCalls.filter((call) => call.method === 'setLedgerEntries')
    expect(saves).toHaveLength(1)
    const [saved] = saves[0].args as [LedgerEntry[]]
    expect(saved).toEqual([...added, manualEntry, linkedEntry])
  })

  it('스샷 여러 줄 한 번에 추가: 판매 금액·수수료·개수·개당 가격도 남긴다', async () => {
    const [sale, fragment] = await useLedgerStore.getState().addEntries([
      {
        type: 'income',
        category: '아이템 판매',
        amount: 8_549_999,
        date: '2026-11-27T14:59:00.000Z',
        saleFee: { salePrice: 8_999_999, feeRate: 0.05 }
      },
      {
        type: 'expense',
        category: '솔 에르다 조각 구매',
        amount: 19_433_331,
        date: '2026-11-27T14:59:00.000Z',
        saleFee: { quantity: 3, unitPrice: 6_477_777 }
      }
    ])
    expect(sale).toMatchObject({ salePrice: 8_999_999, feeRate: 0.05 })
    expect(fragment).toMatchObject({ quantity: 3, unitPrice: 6_477_777 })
    expect('saleFee' in sale).toBe(false)
  })

  it('넣을 항목이 없으면 저장하지 않는다', async () => {
    expect(await useLedgerStore.getState().addEntries([])).toEqual([])
    expect(apiCalls.some((call) => call.method === 'setLedgerEntries')).toBe(false)
  })
})

describe('가계부 지우기 되돌리기', () => {
  it('지운 뒤 다른 변경이 없으면 원래 자리로 되돌린다', async () => {
    const before = useLedgerStore.getState().entries
    await useLedgerStore.getState().removeEntry(manualEntry.id)
    const after = useLedgerStore.getState().entries

    expect(await useLedgerStore.getState().restoreEntries(before, after)).toBe(true)
    expect(useLedgerStore.getState().entries).toEqual([manualEntry, linkedEntry])
    const saves = apiCalls.filter((call) => call.method === 'setLedgerEntries')
    expect(saves.at(-1)?.args[0]).toEqual([manualEntry, linkedEntry])
  })

  it('그 사이 다른 항목이 바뀌었으면 그 변경은 두고 지운 항목만 되돌린다', async () => {
    const before = useLedgerStore.getState().entries
    await useLedgerStore.getState().removeEntry(manualEntry.id)
    const after = useLedgerStore.getState().entries
    await useLedgerStore.getState().addEntry('income', '기타', 1_000)

    const added = useLedgerStore.getState().entries.find((e) => e.amount === 1_000)
    expect(await useLedgerStore.getState().restoreEntries(before, after)).toBe(true)
    expect(useLedgerStore.getState().entries).toHaveLength(3)
    expect(useLedgerStore.getState().entries).toEqual(
      expect.arrayContaining([manualEntry, linkedEntry, added])
    )
  })
})

describe('가계부 카테고리 이름', () => {
  it("불러올 때 '기타 수입'·'기타 지출'은 '기타'로, '스킬코어 강화'는 '솔 에르다 조각 구매'로 바꾸고 저장은 하지 않는다", async () => {
    stubApi('getLedgerEntries', () => [
      { ...manualEntry, id: 'old-income', type: 'income', category: '기타 수입' },
      { ...manualEntry, id: 'old-expense', category: '기타 지출' },
      { ...manualEntry, id: 'old-skill-core', category: '스킬코어 강화' },
      manualEntry
    ])
    useLedgerStore.setState({ entries: [], loaded: false })
    await useLedgerStore.getState().load()
    expect(useLedgerStore.getState().entries.map((entry) => entry.category)).toEqual([
      '기타',
      '기타',
      '솔 에르다 조각 구매',
      '스타포스 강화'
    ])
    expect(apiCalls.some((call) => call.method === 'setLedgerEntries')).toBe(false)
  })

  it('카테고리를 한꺼번에 바꾸면 그 종류의 그 카테고리만 바꾸고 한 번 저장한다', async () => {
    const custom: LedgerEntry[] = [
      { ...manualEntry, id: 'c1', category: '코인샵' },
      { ...manualEntry, id: 'c2', category: '코인샵' },
      { ...manualEntry, id: 'c3', type: 'income', category: '코인샵' }
    ]
    useLedgerStore.setState({ entries: [...custom, manualEntry], loaded: true })
    const moved = await useLedgerStore.getState().replaceCategory('expense', '코인샵', '기타')
    expect(moved).toBe(2)
    expect(useLedgerStore.getState().entries.map((entry) => entry.category)).toEqual([
      '기타',
      '기타',
      '코인샵',
      '스타포스 강화'
    ])
    expect(apiCalls.filter((call) => call.method === 'setLedgerEntries')).toHaveLength(1)
  })

  it('바꿀 항목이 없으면 저장하지 않는다', async () => {
    expect(
      await useLedgerStore.getState().replaceCategory('expense', '없는 카테고리', '기타')
    ).toBe(0)
    expect(apiCalls.some((call) => call.method === 'setLedgerEntries')).toBe(false)
  })
})
