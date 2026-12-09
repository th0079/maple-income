import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { stubMainPotionState } from '../test/fakeMainPotionState'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, DropRecord, DropStorageItem } from '@shared/types'
import { useCharacterStore } from './characterStore'
import { useDropStore } from './dropStore'
import { useLedgerStore } from './ledgerStore'
import { usePotionSessionStore } from './potionSessionStore'
import { useSettingsStore } from './settingsStore'

// 가상 시각 KST 2026-10-18(일) 12:00 → 이번 주차는 2026-10-15
const NOW = '2026-10-18T03:00:00.000Z'
const CURRENT_WEEK = '2026-10-15'
const PAST_WEEK = '2026-10-08'

function character(id: string, worldName: string | null): Character {
  return {
    id,
    name: id,
    ocid: null,
    worldName,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses: []
  }
}

/** 캐릭터 목록을 바꾼다 (월드 표는 characterStore 구독으로 따라 바뀐다) */
function setCharacters(characters: Character[]): void {
  useCharacterStore.setState({ characters })
}

async function loadDropStore(
  options: { records?: DropRecord[]; storage?: DropStorageItem[] } = {}
): Promise<void> {
  stubApi('getDropItems', () => [{ id: 'belt', name: '몽환의 벨트', price: 20_0000_0000 }])
  stubApi('getDropRecords', () => options.records ?? [])
  stubApi('getIncomeHistory', () => [])
  stubApi('getCharacters', () => [])
  stubApi('getPendingWeeklyResetRecord', () => null)
  stubApi('getDropStorage', () => options.storage ?? [])
  await useDropStore.getState().load()
}

const drop = (): ReturnType<typeof useDropStore.getState> => useDropStore.getState()

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  setCharacters([character('aurora', '오로라'), character('elysium', '엘리시움 ')])
  useSettingsStore.setState({ solErdaFragmentPrice: 0 })
  useLedgerStore.setState({ entries: [], loaded: true })
  usePotionSessionStore.setState({ entries: [], loaded: true })
  stubMainPotionState()
  useDropStore.setState({ items: [], records: [], history: [], storage: [], loaded: false })
})

describe('가계부·사냥 기록에 기록 당시 월드를 남긴다', () => {
  it('가계부 항목에 캐릭터의 월드를 남기고, 캐릭터가 없으면 월드도 없다', async () => {
    const withCharacter = await useLedgerStore
      .getState()
      .addEntry('expense', '스타포스 강화', 1_000, undefined, 'elysium')
    const withoutCharacter = await useLedgerStore.getState().addEntry('income', '기타 수입', 1_000)

    expect(withCharacter.worldName).toBe('엘리시움')
    expect('worldName' in withoutCharacter).toBe(false)
  })

  it('리프한 뒤 고쳐도 같은 캐릭터면 기록 당시 월드를 두고, 캐릭터를 바꾸면 그 캐릭터 월드로 맞춘다', async () => {
    const entry = await useLedgerStore
      .getState()
      .addEntry('expense', '스타포스 강화', 1_000, undefined, 'aurora')
    setCharacters([character('aurora', '엘리시움'), character('elysium', '엘리시움')])

    await useLedgerStore.getState().updateEntry(entry.id, { description: '메모' })
    expect(useLedgerStore.getState().entries[0].worldName).toBe('오로라')

    await useLedgerStore.getState().updateEntry(entry.id, { characterId: 'elysium' })
    expect(useLedgerStore.getState().entries[0].worldName).toBe('엘리시움')

    await useLedgerStore.getState().updateEntry(entry.id, { characterId: undefined })
    expect('worldName' in useLedgerStore.getState().entries[0]).toBe(false)
  })

  it('사냥 기록과 연동 가계부 항목 모두에 월드를 남긴다', async () => {
    await usePotionSessionStore.getState().addEntry(60, 5_000_000, 0, 'aurora')

    expect(usePotionSessionStore.getState().entries[0].worldName).toBe('오로라')
    expect(useLedgerStore.getState().entries[0].worldName).toBe('오로라')
  })
})

describe('드롭 기록에 기록 당시 월드를 남긴다', () => {
  it('바로 등록한 드롭과 보관함 획득·보관함 아이템에 캐릭터의 월드를 남긴다', async () => {
    await loadDropStore()

    await drop().addRecord('elysium', 'belt', 1)
    await drop().addToStorage('aurora', 'belt', CURRENT_WEEK)

    const [direct, acquired] = drop().records
    expect(direct.worldName).toBe('엘리시움')
    expect(acquired).toMatchObject({ storage: 'acquired', worldName: '오로라' })
    expect(drop().storage[0].worldName).toBe('오로라')
  })

  it('지난 주에 얻은 아이템을 리프한 뒤 팔면 판매 기록은 획득한 월드로 남는다', async () => {
    const acquired: DropRecord = {
      id: 'acq',
      characterId: 'aurora',
      worldName: '오로라',
      dropItemId: 'belt',
      quantity: 1,
      snapshotPrice: 0,
      recordedAt: '2026-10-09T03:00:00.000Z',
      weekKey: PAST_WEEK,
      storage: 'acquired'
    }
    const stored: DropStorageItem = {
      id: 'stored',
      dropItemId: 'belt',
      characterId: 'aurora',
      worldName: '오로라',
      acquiredAt: acquired.recordedAt,
      weekKey: PAST_WEEK,
      acquisitionRecordId: 'acq'
    }
    await loadDropStore({ records: [acquired], storage: [stored] })
    setCharacters([character('aurora', '엘리시움')])

    await drop().sellFromStorage('stored', {
      salePrice: 100,
      netProceeds: 95,
      feeRate: 0.05,
      partySize: 1
    })

    const sale = drop().records.find((record) => record.storage === 'pastSale')
    expect(sale?.worldName).toBe('오로라')
  })

  it('수정으로 기록을 다시 만들어도 기록 당시 월드를 둔다', async () => {
    await loadDropStore()
    await drop().addRecord('aurora', 'belt', 1, undefined, CURRENT_WEEK)
    setCharacters([character('aurora', '엘리시움')])

    await drop().updateWeekEntry(CURRENT_WEEK, 'aurora', 'belt', 2)

    expect(drop().records).toHaveLength(1)
    expect(drop().records[0]).toMatchObject({ quantity: 2, worldName: '오로라' })
  })

  it('사용한 아이템을 보관함으로 되돌리면 사용 기록의 월드를 그대로 둔다', async () => {
    await loadDropStore()
    await drop().addToStorage('aurora', 'belt', CURRENT_WEEK)
    await drop().consumeFromStorage(drop().storage[0].id)
    setCharacters([character('aurora', '엘리시움')])
    const used = drop().records[0]

    await drop().restoreFromUsed({
      id: used.id,
      weekKey: used.weekKey,
      itemId: used.dropItemId,
      characterId: used.characterId
    })

    expect(drop().storage[0].worldName).toBe('오로라')
  })
})

describe('사냥 기록 편집', () => {
  it('고치면 이어진 가계부 항목(금액·메모·캐릭터·날짜)도 함께 바뀌고 한 번에 저장한다', async () => {
    await usePotionSessionStore.getState().addEntry(60, 5_000_000, 3, 'aurora', '첫 메모')
    const session = usePotionSessionStore.getState().entries[0]

    await usePotionSessionStore.getState().updateEntry(session.id, {
      durationMinutes: 90,
      mesoEarned: 7_000_000,
      solErdaFragmentCount: 5,
      characterId: 'aurora',
      memo: '',
      date: '2026-10-17T05:00:00.000Z'
    })

    const updated = usePotionSessionStore.getState().entries[0]
    const ledger = useLedgerStore.getState().entries.find((e) => e.id === session.ledgerEntryId)
    expect(updated).toMatchObject({
      durationMinutes: 90,
      mesoEarned: 7_000_000,
      worldName: '오로라'
    })
    expect(updated.memo).toBeUndefined()
    expect(ledger).toMatchObject({
      amount: 7_000_000,
      description: '사냥 기록 (1시간 30분)',
      characterId: 'aurora',
      date: '2026-10-17T05:00:00.000Z',
      worldName: '오로라'
    })
    expect(useLedgerStore.getState().entries).toHaveLength(1)
  })

  it('리프한 뒤 같은 캐릭터로 고치면 기록 당시 월드를 두고, 다른 캐릭터로 바꾸면 그 캐릭터 월드로 맞춘다', async () => {
    await usePotionSessionStore.getState().addEntry(60, 5_000_000, 0, 'aurora')
    const session = usePotionSessionStore.getState().entries[0]
    setCharacters([character('aurora', '엘리시움'), character('elysium', '엘리시움')])
    const patch = {
      durationMinutes: 60,
      mesoEarned: 5_000_000,
      solErdaFragmentCount: 0,
      date: session.date
    }

    await usePotionSessionStore
      .getState()
      .updateEntry(session.id, { ...patch, characterId: 'aurora' })
    expect(usePotionSessionStore.getState().entries[0].worldName).toBe('오로라')

    await usePotionSessionStore
      .getState()
      .updateEntry(session.id, { ...patch, characterId: 'elysium' })
    expect(usePotionSessionStore.getState().entries[0].worldName).toBe('엘리시움')
    expect(useLedgerStore.getState().entries[0].worldName).toBe('엘리시움')
  })
})
