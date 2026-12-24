import { describe, expect, it } from 'vitest'
import type {
  BossTemplate,
  Character,
  CharacterBossEntry,
  DropRecord,
  LedgerEntry
} from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import { calcAccountIncome } from '../../renderer/src/utils/crystalOptimizer'
import { buildWeeklySnapshot, getWeeksToSettle, isEmptyWeeklyRecord } from './weeklyReset'

// 2026-10-01(목) 주차: 10/1 00:00 ~ 10/8 00:00 KST
const WEEK_KEY = '2026-10-01'
const IN_WEEK = '2026-10-03T12:00:00.000Z' // 10/3(토) 21:00 KST
const PREV_WEEK = '2026-09-26T12:00:00.000Z' // 9/26(토) 21:00 KST
const MID_WEEK_NOW = new Date('2026-10-06T03:00:00.000Z') // 10/6(화) 12:00 KST
const RESET_AT = '2026-10-07T15:00:00.000Z' // 10/8(목) 00:00 KST
// 예전 버전의 10월 수동 잠금 값 (10/1 00:00 KST + #locked). 결산은 예전 데이터도 바르게 읽어야 한다
const MANUAL_LOCK = '2026-09-30T15:00:00.000Z#locked'

const BLACK_MAGE_HARD = bossKey('검은 마법사', '하드')
const JIN_HILLA_HARD = bossKey('진 힐라', '하드')
const CYGNUS_NORMAL = bossKey('시그너스', '노멀') // 일간
const SEASON_HARD = bossKey('힐데', '하드')

const WEEKLY_KEYS_BY_PRICE = [...BOSS_MAP.entries()]
  .filter(([, template]) => template.resetType === 'weekly')
  .sort(([, a], [, b]) => b.price - a.price)
  .map(([key]) => key)
const TOP_12_WEEKLY = WEEKLY_KEYS_BY_PRICE.slice(0, 12)

function priceOf(key: string): number {
  return BOSS_MAP.get(key)!.price
}

function sumPrices(keys: string[]): number {
  return keys.reduce((sum, key) => sum + priceOf(key), 0)
}

function bossEntry(
  key: string,
  clearedAt: string | null,
  overrides: Partial<CharacterBossEntry> = {}
): CharacterBossEntry {
  return {
    bossKey: key,
    partySize: 1,
    isCleared: clearedAt !== null,
    clearedAt,
    pendingWeeklySnapshotClearedAt: null,
    clearState: clearedAt !== null ? 'cleared' : 'pending',
    weeklyDailyClearedDates: [],
    ...overrides
  }
}

function makeCharacter(id: string, bosses: CharacterBossEntry[]): Character {
  return {
    id,
    name: id,
    ocid: null,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses
  }
}

function runSnapshot(
  characters: Character[],
  options: {
    bossMap?: Map<string, BossTemplate>
    dropRecords?: DropRecord[]
    ledgerEntries?: LedgerEntry[]
  } = {}
): ReturnType<typeof buildWeeklySnapshot> {
  return buildWeeklySnapshot({
    weekKey: WEEK_KEY,
    nowIso: RESET_AT,
    characters,
    dropItems: [],
    dropRecords: options.dropRecords ?? [],
    ledgerEntries: options.ledgerEntries ?? [],
    timestamps: {
      lastDailyReset: PREV_WEEK,
      lastWeeklyReset: PREV_WEEK,
      lastMonthlyReset: PREV_WEEK
    },
    bossMap: options.bossMap ?? BOSS_MAP
  })
}

// 8명 × 주간 보스 12개 = 96개로 계정 90개 한도를 넘는 계정
function charactersOverAccountLimit(): Character[] {
  return Array.from({ length: 8 }, (_, index) =>
    makeCharacter(
      `char-${index}`,
      TOP_12_WEEKLY.map((key) => bossEntry(key, IN_WEEK))
    )
  )
}

describe('buildWeeklySnapshot: 보스 결정 수익', () => {
  it('주간 보스는 캐릭터당 가격 상위 12개만 합산하고, 처치 기록은 모두 남긴다', () => {
    const keys = WEEKLY_KEYS_BY_PRICE.slice(0, 13)
    const { record } = runSnapshot([
      makeCharacter(
        'a',
        keys.map((key) => bossEntry(key, IN_WEEK))
      )
    ])

    const expected = sumPrices(keys.slice(0, 12))
    expect(record.weeklyBossIncome).toBe(expected)
    expect(record.crystalIncome).toBe(expected)
    expect(record.characterIncomes[0].crystalIncome).toBe(expected)
    expect(record.bossIncomes).toHaveLength(13)
  })

  it('계정 전체는 가격 상위 90개만 합산한다', () => {
    const { record } = runSnapshot(charactersOverAccountLimit())

    // 96개 중 가장 싼 결정 6개가 빠진다
    const cheapest = priceOf(TOP_12_WEEKLY[11])
    expect(record.crystalIncome).toBe(8 * sumPrices(TOP_12_WEEKLY) - 6 * cheapest)
  })

  it('시즌 보스는 90개 한도와 무관하게 전액 더한다', () => {
    const seasonPrice = 300_000_000
    const bossMap = new Map(BOSS_MAP)
    bossMap.set(SEASON_HARD, { ...BOSS_MAP.get(SEASON_HARD)!, price: seasonPrice })
    const characters = charactersOverAccountLimit()
    characters[0].bosses.push(bossEntry(SEASON_HARD, IN_WEEK))

    const { record } = runSnapshot(characters, { bossMap })

    const cheapest = priceOf(TOP_12_WEEKLY[11])
    expect(record.crystalIncome).toBe(8 * sumPrices(TOP_12_WEEKLY) - 6 * cheapest + seasonPrice)
  })

  it('일간 보스는 해당 주차에 속한 날짜만 센다', () => {
    const { record } = runSnapshot([
      makeCharacter('a', [
        bossEntry(CYGNUS_NORMAL, null, {
          // 9/30(수)은 지난 주차
          weeklyDailyClearedDates: ['2026-09-30', '2026-10-01', '2026-10-07']
        })
      ])
    ])

    expect(record.crystalIncome).toBe(2 * priceOf(CYGNUS_NORMAL))
    // Main 결산은 일간 수익을 주간 보스 수익에 합친다
    expect(record.weeklyBossIncome).toBe(2 * priceOf(CYGNUS_NORMAL))
  })

  it('파티 인원으로 나눈 금액을 내림한다', () => {
    const { record } = runSnapshot([
      makeCharacter('a', [bossEntry(JIN_HILLA_HARD, IN_WEEK, { partySize: 3 })])
    ])

    expect(record.crystalIncome).toBe(Math.floor(priceOf(JIN_HILLA_HARD) / 3))
  })

  it('지난 주 클리어는 빼고, 초기화 전에 옮겨 둔 pending 클리어는 넣는다', () => {
    const { record } = runSnapshot([
      makeCharacter('a', [
        bossEntry(WEEKLY_KEYS_BY_PRICE[0], PREV_WEEK),
        bossEntry(WEEKLY_KEYS_BY_PRICE[1], null, { pendingWeeklySnapshotClearedAt: IN_WEEK })
      ])
    ])

    expect(record.crystalIncome).toBe(priceOf(WEEKLY_KEYS_BY_PRICE[1]))
  })

  // Renderer의 resetBossEntry()는 이번 달 지난 주의 실제 월간 클리어에 #locked를 붙인다.
  // 목요일 00:00에 Renderer가 Main보다 먼저 돌면 결산은 접미사가 붙은 값을 받으므로, 이 경우도 수익이다.
  it('이번 주 실제 월간 클리어는 자동 잠금 접미사가 붙어 있어도 결산에 넣는다', () => {
    const { record } = runSnapshot([
      makeCharacter('a', [bossEntry(BLACK_MAGE_HARD, IN_WEEK)]),
      makeCharacter('b', [
        bossEntry(BLACK_MAGE_HARD, `${IN_WEEK}#locked`, { clearState: 'locked' })
      ])
    ])

    expect(record.monthlyBossIncome).toBe(2 * priceOf(BLACK_MAGE_HARD))
  })

  // ARCHITECTURE.md §6.4 #1: 수동 잠금은 클리어가 아니다
  it('그 주에 리프한 캐릭터의 처치는 잡은 월드로 남긴다', () => {
    const [first, second] = WEEKLY_KEYS_BY_PRICE
    const { record } = runSnapshot([
      {
        ...makeCharacter('a', [
          bossEntry(first, IN_WEEK),
          bossEntry(second, '2026-10-05T12:00:00.000Z')
        ]),
        worldName: '루나',
        previousWorlds: [{ worldName: '챌린저스', until: '2026-10-04T12:00:00.000Z' }]
      }
    ])
    expect(record.bossIncomes?.map((income) => [income.bossKey, income.worldName])).toEqual([
      [first, '챌린저스'],
      [second, '루나']
    ])
    expect(record.crystalIncome).toBe(priceOf(first) + priceOf(second))
    expect(record.characterIncomes).toHaveLength(1)
  })

  it('수동 잠금(월초 시각 + #locked)은 결산에서 뺀다', () => {
    const { record } = runSnapshot([
      makeCharacter('a', [bossEntry(BLACK_MAGE_HARD, MANUAL_LOCK, { clearState: 'locked' })])
    ])

    expect(record.monthlyBossIncome).toBe(0)
  })
})

describe('buildWeeklySnapshot: 드롭·가계부·초기화', () => {
  it('해당 주차 드롭만 파티 인원으로 나눠 합산하고 나머지 기록은 남긴다', () => {
    const thisWeek: DropRecord = {
      id: 'r1',
      characterId: 'a',
      dropItemId: 'item',
      quantity: 2,
      snapshotPrice: 10_000_000,
      partySize: 2,
      recordedAt: IN_WEEK,
      weekKey: WEEK_KEY
    }
    const otherWeek: DropRecord = { ...thisWeek, id: 'r2', weekKey: '2026-09-24' }

    const { record, remainingDropRecords } = runSnapshot([], {
      dropRecords: [thisWeek, otherWeek]
    })

    expect(record.dropIncome).toBe(10_000_000)
    expect(remainingDropRecords).toEqual([otherWeek])
  })

  it('결산 드롭에 주차 안의 가장 늦은 기록 시각을 남기고, 주차 밖 등록 시각은 남기지 않는다', () => {
    const base: DropRecord = {
      id: 'r1',
      characterId: 'a',
      dropItemId: 'item',
      quantity: 1,
      snapshotPrice: 10_000_000,
      recordedAt: IN_WEEK,
      weekKey: WEEK_KEY
    }
    const earlier: DropRecord = { ...base, id: 'r2', recordedAt: '2026-10-01T01:00:00.000Z' }
    // 초기화 뒤에 지난 주차로 뒤늦게 등록한 기록
    const lateRegistered: DropRecord = { ...base, id: 'r3', recordedAt: RESET_AT }
    const onlyLate: DropRecord = { ...lateRegistered, id: 'r4', dropItemId: 'late-item' }

    const { record } = runSnapshot([], {
      dropRecords: [earlier, base, lateRegistered, onlyLate]
    })

    const byItem = new Map(record.dropItems?.map((item) => [item.dropItemId, item]))
    expect(byItem.get('item')).toMatchObject({ quantity: 3, recordedAt: IN_WEEK })
    expect(byItem.get('late-item')?.recordedAt).toBeUndefined()
  })

  it('결산 드롭에 기록 당시 월드를 남긴다 (묶음 첫 기록 값, 월드 없는 예전 기록은 뒤 기록 값)', () => {
    const base: DropRecord = {
      id: 'r1',
      characterId: 'a',
      dropItemId: 'item',
      quantity: 1,
      snapshotPrice: 10_000_000,
      recordedAt: IN_WEEK,
      weekKey: WEEK_KEY
    }
    const legacy: DropRecord = { ...base, id: 'legacy', dropItemId: 'mixed' }
    const elysium: DropRecord = { ...legacy, id: 'r2', worldName: '엘리시움' }
    const aurora: DropRecord = { ...base, worldName: '오로라' }
    const leaped: DropRecord = { ...aurora, id: 'r3', worldName: '엘리시움' }
    const noWorld: DropRecord = { ...base, id: 'r4', dropItemId: 'no-world' }

    const { record } = runSnapshot([], { dropRecords: [aurora, leaped, legacy, elysium, noWorld] })

    const byItem = new Map(record.dropItems?.map((item) => [item.dropItemId, item]))
    expect(byItem.get('item')?.worldName).toBe('오로라')
    expect(byItem.get('mixed')?.worldName).toBe('엘리시움')
    expect(byItem.get('no-world') && 'worldName' in byItem.get('no-world')!).toBe(false)
  })

  it('보관함 획득 기록은 수익 없이 따로 묶어 남기고, 보관함 판매 기록은 수익으로 넣는다', () => {
    const base: DropRecord = {
      id: 'normal',
      characterId: 'a',
      dropItemId: 'item',
      quantity: 1,
      snapshotPrice: 10_000_000,
      recordedAt: IN_WEEK,
      weekKey: WEEK_KEY
    }
    // 가격이 남아 있어도 보관함 획득은 수익이 아니다
    const acquired: DropRecord = { ...base, id: 'acquired', storage: 'acquired' }
    const sold: DropRecord = { ...base, id: 'sold', snapshotPrice: 8_000_000, storage: 'sold' }

    const { record } = runSnapshot([], { dropRecords: [base, acquired, sold] })

    expect(record.dropIncome).toBe(18_000_000)
    const byStorage = new Map(record.dropItems?.map((item) => [item.storage ?? 'normal', item]))
    expect(record.dropItems).toHaveLength(3)
    expect(byStorage.get('acquired')).toMatchObject({ quantity: 1, totalPrice: 0 })
    expect(byStorage.get('sold')).toMatchObject({ quantity: 1, totalPrice: 8_000_000 })
    expect(byStorage.get('normal')).toMatchObject({ quantity: 1, totalPrice: 10_000_000 })
    expect(isEmptyWeeklyRecord(runSnapshot([], { dropRecords: [acquired] }).record)).toBe(false)
  })

  it('다음 주 이후에 판매된 보관함 획득(판매됨)은 수익 0, 지난 주 획득의 판매는 판매한 주 수익이며 연결 날짜를 남긴다', () => {
    const base: DropRecord = {
      id: 'r',
      characterId: 'a',
      dropItemId: 'item',
      quantity: 1,
      snapshotPrice: 10_000_000,
      recordedAt: IN_WEEK,
      weekKey: WEEK_KEY
    }
    const soldLater: DropRecord = {
      ...base,
      id: 'later',
      storage: 'soldLater',
      storageLinkedAt: '2026-10-09T05:00:00.000Z'
    }
    const pastSale: DropRecord = {
      ...base,
      id: 'past',
      storage: 'pastSale',
      storageLinkedAt: '2026-09-25T05:00:00.000Z'
    }

    const { record } = runSnapshot([], { dropRecords: [soldLater, pastSale] })

    expect(record.dropIncome).toBe(10_000_000)
    const byStorage = new Map(record.dropItems?.map((item) => [item.storage, item]))
    expect(byStorage.get('soldLater')).toMatchObject({
      totalPrice: 0,
      storageLinkedAt: '2026-10-09T05:00:00.000Z'
    })
    expect(byStorage.get('pastSale')).toMatchObject({
      totalPrice: 10_000_000,
      storageLinkedAt: '2026-09-25T05:00:00.000Z'
    })
  })

  it('가계부는 주차 시작 이상, 다음 주차 시작 미만의 수입에서 지출을 뺀다', () => {
    const entry = (
      id: string,
      type: LedgerEntry['type'],
      amount: number,
      date: string
    ): LedgerEntry => ({
      id,
      type,
      category: type === 'income' ? '기타 수입' : '기타 지출',
      amount,
      date
    })

    const { record } = runSnapshot([], {
      ledgerEntries: [
        entry('in', 'income', 5_000_000, IN_WEEK),
        entry('out', 'expense', 2_000_000, IN_WEEK),
        entry('prev', 'income', 100_000_000, PREV_WEEK),
        entry('next', 'income', 100_000_000, RESET_AT)
      ]
    })

    expect(record.ledgerNet).toBe(3_000_000)
  })

  it('주간 보스와 일간 날짜 목록은 초기화하고 월간 클리어와 타임스탬프는 넘긴다', () => {
    const weeklyKey = WEEKLY_KEYS_BY_PRICE[0]
    const { resetCharacters, nextResetTimestamps } = runSnapshot([
      makeCharacter('a', [
        bossEntry(weeklyKey, IN_WEEK),
        bossEntry(BLACK_MAGE_HARD, IN_WEEK),
        bossEntry(CYGNUS_NORMAL, null, { weeklyDailyClearedDates: ['2026-10-01'] })
      ])
    ])

    const [weekly, monthly, daily] = resetCharacters[0].bosses
    expect(weekly).toMatchObject({ isCleared: false, clearedAt: null, clearState: 'pending' })
    expect(monthly).toMatchObject({ isCleared: true, clearedAt: IN_WEEK })
    expect(daily.weeklyDailyClearedDates).toEqual([])
    expect(nextResetTimestamps.lastWeeklyReset).toBe(RESET_AT)
  })
})

describe('isEmptyWeeklyRecord', () => {
  it('보스·드롭·가계부 기록이 하나도 없으면 빈 주차다', () => {
    expect(isEmptyWeeklyRecord(runSnapshot([makeCharacter('a', [])]).record)).toBe(true)
  })

  it('가계부만 있거나, 가격이 0인 시즌 보스만 잡았어도 빈 주차가 아니다', () => {
    const ledgerOnly = runSnapshot([], {
      ledgerEntries: [
        { id: 'l', type: 'expense', category: '기타 지출', amount: 1_000, date: IN_WEEK }
      ]
    })
    const freeSeasonMap = new Map(BOSS_MAP)
    freeSeasonMap.set(SEASON_HARD, { ...BOSS_MAP.get(SEASON_HARD)!, price: 0 })
    const zeroPriceSeason = runSnapshot([makeCharacter('a', [bossEntry(SEASON_HARD, IN_WEEK)])], {
      bossMap: freeSeasonMap
    })

    expect(isEmptyWeeklyRecord(ledgerOnly.record)).toBe(false)
    expect(zeroPriceSeason.record.crystalIncome).toBe(0)
    expect(isEmptyWeeklyRecord(zeroPriceSeason.record)).toBe(false)
  })
})

// 같은 규칙이 Main 결산과 Renderer 실시간 계산에 따로 구현돼 있다 (ARCHITECTURE.md §6.4 #5).
// 수익 규칙을 Shared로 통합(P2-1)하기 전까지 두 구현이 벌어지지 않는지 감시한다.
describe('Main 결산과 Renderer 실시간 수익의 일치', () => {
  function compare(characters: Character[]): {
    record: ReturnType<typeof buildWeeklySnapshot>['record']
    live: ReturnType<typeof calcAccountIncome>
  } {
    return {
      record: runSnapshot(characters).record,
      live: calcAccountIncome(characters, BOSS_MAP, MID_WEEK_NOW)
    }
  }

  it('주간·일간·월간·파티 인원이 섞인 계정에서 합계가 같다', () => {
    const { record, live } = compare([
      makeCharacter('a', [
        ...WEEKLY_KEYS_BY_PRICE.slice(0, 13).map((key) => bossEntry(key, IN_WEEK)),
        bossEntry(CYGNUS_NORMAL, null, { weeklyDailyClearedDates: ['2026-10-01', '2026-10-02'] }),
        bossEntry(BLACK_MAGE_HARD, IN_WEEK)
      ]),
      makeCharacter('b', [
        ...WEEKLY_KEYS_BY_PRICE.slice(20, 25).map((key) =>
          bossEntry(key, IN_WEEK, { partySize: 2 })
        ),
        bossEntry(CYGNUS_NORMAL, null, {
          weeklyDailyClearedDates: ['2026-10-03', '2026-10-04', '2026-10-05']
        })
      ])
    ])

    expect(live.totalOptimalIncome).toBe(record.crystalIncome)
    expect(live.totalMonthlyBossIncome).toBe(record.monthlyBossIncome)
    expect(live.totalWeeklyBossIncome + live.totalDailyIncome).toBe(record.weeklyBossIncome)
  })

  it('수동 잠금한 월간 보스가 있어도 합계가 같다', () => {
    const { record, live } = compare([
      makeCharacter('a', [
        bossEntry(WEEKLY_KEYS_BY_PRICE[0], IN_WEEK),
        bossEntry(BLACK_MAGE_HARD, MANUAL_LOCK, { clearState: 'locked' })
      ])
    ])

    expect(live.totalOptimalIncome).toBe(record.crystalIncome)
  })
})

describe('결산할 주차 고르기', () => {
  const oct31 = new Date('2026-10-31T14:55:00.000Z') // 10/31(토) 23:55 KST, 10/29 주
  const nov5 = new Date('2026-11-04T15:05:00.000Z') // 11/5(목) 00:05 KST

  it('from~to 사이에 지난 주간 초기화마다 끝난 주차를 오래된 순으로 고른다', () => {
    expect(getWeeksToSettle(new Date('2026-10-15T03:00:00.000Z'), nov5)).toEqual([
      '2026-10-15',
      '2026-10-22',
      '2026-10-29'
    ])
    expect(getWeeksToSettle(oct31, oct31)).toEqual([])
  })

  it('이미 초기화한 주는 다시 결산하지 않는다 (초기화 뒤 상태로 덮어쓰지 않게)', () => {
    // 11/5 00:05에 10/29 주를 결산·초기화한 뒤 같은 구간을 또 처리하는 경우
    expect(getWeeksToSettle(oct31, nov5, nov5.toISOString())).toEqual([])
    // 초기화 시각이 앞이면 그 주부터 결산한다
    expect(getWeeksToSettle(oct31, nov5, '2026-10-29T00:00:00.000Z')).toEqual(['2026-10-29'])
    expect(getWeeksToSettle(oct31, nov5, 'invalid')).toEqual(['2026-10-29'])
  })
})
