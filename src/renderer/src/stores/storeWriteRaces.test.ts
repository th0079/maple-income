import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  Character,
  DropItem,
  DropRecord,
  DropStorageItem,
  LedgerEntry,
  PotionSessionEntry,
  PotionSessionStatePatch
} from '@shared/types'
import { bossKey } from '@shared/bossRegistry'
import { applyPotionSessionPatch } from '@shared/potionSessionPatch'
import { useDropStore } from './dropStore'
import { useCharacterStore } from './characterStore'
import { useLedgerStore } from './ledgerStore'
import { usePotionSessionStore } from './potionSessionStore'

/* 응답을 기다리는 동안 다른 동작이 끼어도, 끝난 뒤 최신 변경이 남아 있어야 한다 (OPUS-4) */

const NOW = '2026-10-06T03:00:00.000Z' // 10/6(화) 12:00 KST, 이번 주차 2026-10-01
const WEEK = '2026-10-01'

/** 붙잡아 둔 응답 — resolve를 부르기 전까지 await가 끝나지 않는다 */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((done) => (resolve = done))
  return { promise, resolve }
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

function dropItem(id: string, name: string, extra: Partial<DropItem> = {}): DropItem {
  return { id, name, price: 1_000, ...extra }
}

function dropRecord(id: string, dropItemId: string, extra: Partial<DropRecord> = {}): DropRecord {
  return {
    id,
    characterId: 'char',
    dropItemId,
    quantity: 1,
    snapshotPrice: 1_000,
    partySize: 1,
    recordedAt: NOW,
    weekKey: WEEK,
    ...extra
  }
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useDropStore.setState({ items: [], records: [], history: [], storage: [], loaded: false })
  useCharacterStore.setState({ characters: [], loaded: false })
  useLedgerStore.setState({ entries: [], loaded: false })
  usePotionSessionStore.setState({ entries: [], loaded: false })
})

describe('1. 아이콘 채우기 중 아이템 추가', () => {
  it('조회를 기다리는 동안 추가한 아이템이 아이콘 저장으로 사라지지 않는다', async () => {
    const icon = deferred<string | null>()
    stubApi('getItemImage', () => icon.promise)
    useDropStore.setState({ loaded: true, items: [dropItem('a', '직접 추가한 아이템')] })

    const fetching = useDropStore.getState().fetchItemIcons()
    await flush()
    await useDropStore.getState().addItem('새 아이템', 2_000, undefined, undefined)
    icon.resolve('https://found/icon')
    await fetching

    const items = useDropStore.getState().items
    expect(items.map((item) => item.name)).toEqual(['직접 추가한 아이템', '새 아이템'])
    expect(items[0].iconUrl).toBe('https://found/icon')
    const lastSave = apiCalls.filter((call) => call.method === 'setDropItems').at(-1)
    expect((lastSave?.args[0] as DropItem[]).map((item) => item.name)).toContain('새 아이템')
  })
})

describe('2. 이름 합치기와 보관함', () => {
  it('같은 이름으로 합치면 보관함 아이템과 판매 기록의 판매 전 보관함 아이템도 새 id를 가리킨다', async () => {
    const storageItem: DropStorageItem = {
      id: 'storage',
      dropItemId: 'old',
      characterId: 'char',
      weekKey: WEEK,
      recordedAt: NOW
    } as unknown as DropStorageItem
    useDropStore.setState({
      loaded: true,
      items: [dropItem('old', '옛 이름'), dropItem('target', '합칠 이름')],
      records: [dropRecord('sold', 'old', { storage: 'sold', storageItem })],
      storage: [{ ...storageItem, id: 'kept' }]
    })

    await useDropStore.getState().updateItem('old', { name: '합칠 이름' })

    const state = useDropStore.getState()
    expect(state.items.map((item) => item.id)).toEqual(['target'])
    expect(state.storage[0]).toMatchObject({ dropItemId: 'target', dropItemName: '합칠 이름' })
    expect(state.records[0].dropItemId).toBe('target')
    expect(state.records[0].storageItem?.dropItemId).toBe('target')
    const save = apiCalls.filter((call) => call.method === 'setDropState').at(-1)
    expect((save?.args[3] as DropStorageItem[])[0].dropItemId).toBe('target')
  })
})

describe('3. 스케줄러 동기화 중 사용자 변경', () => {
  const BOSS = bossKey('카링', '익스트림')
  function character(mode: 'auto' | 'manual'): Character {
    return {
      id: 'c',
      name: 'c',
      ocid: 'ocid',
      worldName: null,
      className: null,
      level: null,
      avatarUrl: null,
      guildName: null,
      bossMode: mode,
      bosses: [
        {
          bossKey: BOSS,
          partySize: 1,
          isCleared: false,
          clearedAt: null,
          pendingWeeklySnapshotClearedAt: null,
          clearState: 'pending',
          weeklyDailyClearedDates: []
        }
      ]
    }
  }
  const schedulerResponse = {
    boss_contents: [
      {
        content_name: '카링',
        difficulty: 'extreme',
        registration_flag: 'true',
        complete_flag: 'true',
        cycle: 'bossWeekly',
        list_order_no: 1
      }
    ]
  }

  it('기다리는 동안 바꾼 파티 인원이 동기화 결과로 되돌아가지 않는다', async () => {
    const response = deferred<unknown>()
    stubApi('getSchedulerCharacterState', () => response.promise)
    stubApi('setCharacters', () => ({ applied: true }))
    useCharacterStore.setState({ characters: [character('auto')], loaded: true })

    const syncing = useCharacterStore.getState().syncCharacterScheduler('c')
    await flush()
    useCharacterStore.getState().setPartySize('c', BOSS, 3)
    response.resolve(schedulerResponse)
    expect(await syncing).toEqual({ success: true })

    const [entry] = useCharacterStore.getState().characters[0].bosses
    expect(entry.partySize).toBe(3)
    expect(entry.isCleared).toBe(true)
  })

  it('기다리는 동안 수동 모드로 바꾸면 동기화 결과를 버린다', async () => {
    const response = deferred<unknown>()
    stubApi('getSchedulerCharacterState', () => response.promise)
    stubApi('setCharacters', () => ({ applied: true }))
    useCharacterStore.setState({ characters: [character('auto')], loaded: true })

    const syncing = useCharacterStore.getState().syncCharacterScheduler('c')
    await flush()
    useCharacterStore.setState({
      characters: [{ ...useCharacterStore.getState().characters[0], bossMode: 'manual' }]
    })
    response.resolve(schedulerResponse)
    const result = await syncing

    expect(result.success).toBe(false)
    const [entry] = useCharacterStore.getState().characters[0].bosses
    expect(entry.isCleared).toBe(false)
  })
})

describe('4. 사냥 위젯 저장과 가계부', () => {
  function ledger(id: string): LedgerEntry {
    return { id, type: 'income', category: '기타', amount: 1, date: NOW } as LedgerEntry
  }

  it('사냥 기록 추가가 다른 창이 방금 추가한 가계부 항목을 지우지 않는다', async () => {
    // Main 저장소: 메인 창이 방금 'main-added'를 추가했지만 사냥 위젯 창의 가계부 스토어는 아직 모른다
    const main = {
      potionSessionEntries: [] as PotionSessionEntry[],
      ledgerEntries: [ledger('main-added'), ledger('old')]
    }
    stubApi('patchPotionSessionState', (patch) => {
      const next = applyPotionSessionPatch(main, patch as PotionSessionStatePatch)
      Object.assign(main, next)
      return next
    })
    useLedgerStore.setState({ entries: [ledger('old')], loaded: true })
    usePotionSessionStore.setState({ entries: [], loaded: true })

    await usePotionSessionStore.getState().addEntry(60, 1_000_000, 0, undefined, undefined, NOW)

    expect(main.ledgerEntries.map((entry) => entry.id)).toContain('main-added')
    expect(main.ledgerEntries).toHaveLength(3)
    expect(main.potionSessionEntries).toHaveLength(1)
    expect(useLedgerStore.getState().entries.map((entry) => entry.id)).toContain('main-added')
  })

  it('가계부 불러오기 중 추가한 항목이 늦게 도착한 옛 목록으로 사라지지 않는다', async () => {
    const saved: LedgerEntry[] = []
    stubApi('setLedgerEntries', (entries) => {
      saved.splice(0, saved.length, ...(entries as LedgerEntry[]))
    })
    useLedgerStore.setState({ entries: [], loaded: true })
    const firstRead = deferred<LedgerEntry[]>()
    let reads = 0
    stubApi('getLedgerEntries', () => (++reads === 1 ? firstRead.promise : [...saved]))

    const loading = useLedgerStore.getState().load()
    await flush()
    await useLedgerStore.getState().addEntry('income', '기타', 5_000)
    firstRead.resolve([]) // 추가 전 상태
    await loading

    expect(useLedgerStore.getState().entries).toHaveLength(1)
    expect(reads).toBe(2)
  })
})

describe('5. 드롭 불러오기 중 기록 추가', () => {
  it('늦게 도착한 옛 기록 목록이 방금 추가한 기록을 지우지 않는다', async () => {
    const items = [dropItem('item', '아이템')]
    let savedRecords: DropRecord[] = []
    stubApi('getDropItems', () => items)
    stubApi('getIncomeHistory', () => [])
    stubApi('getCharacters', () => [{ id: 'char', name: '캐릭터' }])
    stubApi('getPendingWeeklyResetRecord', () => null)
    stubApi('getDropStorage', () => [])
    stubApi('setDropRecords', (records) => {
      savedRecords = records as DropRecord[]
    })
    stubApi('getDropRecords', () => savedRecords)
    await useDropStore.getState().load()

    const firstRead = deferred<DropRecord[]>()
    let reads = 0
    stubApi('getDropRecords', () => (++reads === 1 ? firstRead.promise : savedRecords))
    const reloading = useDropStore.getState().load()
    await flush()
    await useDropStore.getState().addRecord('char', 'item', 1, 1_000, WEEK)
    firstRead.resolve([]) // 추가 전 상태
    await reloading

    expect(useDropStore.getState().records).toHaveLength(1)
    expect(savedRecords).toHaveLength(1)
  })
})
