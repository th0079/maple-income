import { describe, expect, it } from 'vitest'
import type { BossTemplate, Character, CharacterBossEntry } from './types'
import { BOSS_MAP, bossKey } from './bossRegistry'
import {
  applyWorldCrystalLimit,
  characterWorldAt,
  crystalLimitKey,
  scopeCrystalIncomeSummary,
  summarizeBossIncomes,
  MAPLE_ID_CRYSTAL_LIMIT_WEEK,
  crystalWorldKey,
  collectWeekClears,
  summarizeCrystalIncome,
  toWeeklyCharacterIncomes,
  type CrystalIncomeSummary
} from './crystalIncome'

// 2026-10-01(목) 주차: 10/1 00:00 ~ 10/8 00:00 KST
const WEEK_KEY = '2026-10-01'
const IN_WEEK = '2026-10-03T12:00:00.000Z' // 10/3(토) 21:00 KST
const PREV_WEEK = '2026-09-26T12:00:00.000Z'
const MANUAL_LOCK = '2026-09-30T15:00:00.000Z#locked'

const BLACK_MAGE_HARD = bossKey('검은 마법사', '하드')
const CYGNUS_NORMAL = bossKey('시그너스', '노멀') // 일간
const SEASON_HARD = bossKey('힐데', '하드')
const WEEKLY_KEYS_BY_PRICE = [...BOSS_MAP.entries()]
  .filter(([, template]) => template.resetType === 'weekly')
  .sort(([, a], [, b]) => b.price - a.price)
  .map(([key]) => key)

function priceOf(key: string): number {
  return BOSS_MAP.get(key)!.price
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

function clearedAtsOf(characters: Character[], bossMap = BOSS_MAP): string[] {
  return collectWeekClears(characters, bossMap, WEEK_KEY).map((clear) => clear.clearedAt)
}

describe('collectWeekClears', () => {
  it('pending과 clearedAt이 같은 시각이면 한 번만 센다', () => {
    const character = makeCharacter('a', [
      bossEntry(BLACK_MAGE_HARD, IN_WEEK, { pendingWeeklySnapshotClearedAt: IN_WEEK })
    ])
    expect(clearedAtsOf([character])).toEqual([IN_WEEK])
  })

  it('수동 잠금은 빼고, 자동 잠금(실제 처치 시각 + #locked)과 이번 주 pending은 센다', () => {
    const characters = [
      makeCharacter('manual', [bossEntry(BLACK_MAGE_HARD, MANUAL_LOCK)]),
      makeCharacter('auto', [bossEntry(BLACK_MAGE_HARD, `${IN_WEEK}#locked`)]),
      makeCharacter('pending', [
        bossEntry(WEEKLY_KEYS_BY_PRICE[0], PREV_WEEK, { pendingWeeklySnapshotClearedAt: IN_WEEK })
      ])
    ]
    expect(clearedAtsOf(characters)).toEqual([`${IN_WEEK}#locked`, IN_WEEK])
  })

  it('일간 보스는 주차 안의 날짜 목록과 예전 형식 clearedAt을 날짜별로 한 번씩 센다', () => {
    const character = makeCharacter('a', [
      bossEntry(CYGNUS_NORMAL, '2026-10-05T02:00:00.000Z', {
        // 9/30은 지난 주차, 10/5는 clearedAt과 같은 날
        weeklyDailyClearedDates: ['2026-09-30', '2026-10-02', '2026-10-05']
      })
    ])
    expect(clearedAtsOf([character])).toEqual([
      '2026-10-02T00:00:00+09:00',
      '2026-10-05T00:00:00+09:00'
    ])
  })

  it('includeClear 조건에 맞는 처치만 담는다', () => {
    const character = makeCharacter('a', [
      bossEntry(WEEKLY_KEYS_BY_PRICE[0], '2026-10-02T00:00:00.000Z'),
      bossEntry(WEEKLY_KEYS_BY_PRICE[1], IN_WEEK)
    ])
    const clears = collectWeekClears([character], BOSS_MAP, WEEK_KEY, {
      includeClear: (clear) => clear.clearedAt >= '2026-10-03'
    })
    expect(clears.map((clear) => clear.bossKey)).toEqual([WEEKLY_KEYS_BY_PRICE[1]])
  })
})

describe('summarizeCrystalIncome', () => {
  it('캐릭터당 주간 12개와 월드 90개 한도를 적용하고, 시즌 보스는 한도 밖에서 더한다 (월드를 모르는 캐릭터끼리 한 묶음)', () => {
    const top12 = WEEKLY_KEYS_BY_PRICE.slice(0, 12)
    const seasonPrice = 300_000_000
    const bossMap = new Map<string, BossTemplate>(BOSS_MAP)
    bossMap.set(SEASON_HARD, { ...BOSS_MAP.get(SEASON_HARD)!, price: seasonPrice })
    const characters = Array.from({ length: 8 }, (_, index) =>
      makeCharacter(
        `char-${index}`,
        // 13번째 주간 보스는 캐릭터 한도로 빠진다
        WEEKLY_KEYS_BY_PRICE.slice(0, 13).map((key) => bossEntry(key, IN_WEEK))
      )
    )
    characters[0].bosses.push(bossEntry(SEASON_HARD, IN_WEEK))

    const summary = summarizeCrystalIncome(collectWeekClears(characters, bossMap, WEEK_KEY))

    const sum12 = top12.reduce((sum, key) => sum + priceOf(key), 0)
    const cheapest = priceOf(top12[11])
    expect(summary.weekly).toBe(8 * sum12 - 6 * cheapest)
    expect(summary.seasonal).toBe(seasonPrice)
    expect(summary.total).toBe(8 * sum12 - 6 * cheapest + seasonPrice)
    expect(summary.characters[0]).toMatchObject({
      weekly: sum12,
      seasonal: seasonPrice,
      weeklyCount: 13,
      seasonalCount: 1
    })
  })

  it('그 주차에 이미 끝난 시즌 보스는 처치 기록만 남고 수익은 0이다', () => {
    const meilin = bossKey('메이린', '노멀')
    const summaryOf = (clearedAt: string, weekKey: string): CrystalIncomeSummary =>
      summarizeCrystalIncome(
        collectWeekClears([makeCharacter('a', [bossEntry(meilin, clearedAt)])], BOSS_MAP, weekKey)
      )

    // 메이린 시즌의 마지막 주 (9/10~9/16)
    expect(summaryOf('2026-09-16T14:00:00.000Z', '2026-09-10').seasonal).toBe(priceOf(meilin))
    // 시즌이 끝난 뒤 챌린저스 월드 미션으로 잡은 메이린
    const mission = summaryOf('2026-12-20T03:00:00.000Z', '2026-12-17')
    expect(mission.total).toBe(0)
    expect(mission.characters[0].seasonalCount).toBe(1)
  })

  it('시즌 보스를 여러 캐릭터가 잡은 기록은 가장 비싼 하나만 수익으로 센다 (명의당 주 1회)', () => {
    const normal = bossKey('힐데', '노멀')
    const characters = [
      makeCharacter('a', [bossEntry(normal, IN_WEEK)]),
      makeCharacter('b', [bossEntry(SEASON_HARD, IN_WEEK)]),
      makeCharacter('c', [bossEntry(SEASON_HARD, IN_WEEK)])
    ]
    const clears = collectWeekClears(characters, BOSS_MAP, WEEK_KEY)
    expect(clears.map((clear) => clear.income)).toEqual([0, priceOf(SEASON_HARD), 0])
    // 목표 시작 이후만 셀 때도 남긴 처치는 그대로다
    const onlyC = collectWeekClears(characters, BOSS_MAP, WEEK_KEY, {
      includeClear: (clear) => clear.characterId === 'c'
    })
    expect(onlyC.map((clear) => clear.income)).toEqual([0])
  })

  it('결산 형식의 캐릭터 수익은 주간+시즌을 주간 보스 수익으로 묶고, 수익이 0인 캐릭터는 뺀다', () => {
    const freeSeasonMap = new Map(BOSS_MAP)
    freeSeasonMap.set(SEASON_HARD, { ...BOSS_MAP.get(SEASON_HARD)!, price: 0 })
    const summary = summarizeCrystalIncome(
      collectWeekClears(
        [
          makeCharacter('a', [
            bossEntry(WEEKLY_KEYS_BY_PRICE[0], IN_WEEK),
            bossEntry(BLACK_MAGE_HARD, IN_WEEK)
          ]),
          // 가격이 0인 시즌 보스만 잡은 캐릭터
          makeCharacter('b', [bossEntry(SEASON_HARD, IN_WEEK)])
        ],
        freeSeasonMap,
        WEEK_KEY
      )
    )

    expect(toWeeklyCharacterIncomes(summary)).toEqual([
      {
        characterId: 'a',
        characterName: 'a',
        crystalIncome: priceOf(WEEKLY_KEYS_BY_PRICE[0]) + priceOf(BLACK_MAGE_HARD),
        weeklyBossIncome: priceOf(WEEKLY_KEYS_BY_PRICE[0]),
        monthlyBossIncome: priceOf(BLACK_MAGE_HARD)
      }
    ])
  })
})

describe('applyWorldCrystalLimit', () => {
  it('가격이 높은 90개만 남기고 종류별로 나눈다', () => {
    const candidates = [
      ...Array.from({ length: 89 }, () => ({ income: 10, type: 'weekly' as const })),
      { income: 5, type: 'daily' as const },
      { income: 20, type: 'monthly' as const },
      { income: 1, type: 'daily' as const }
    ]
    expect(applyWorldCrystalLimit(candidates)).toEqual({ weekly: 890, monthly: 20, daily: 0 })
  })
})

describe('월드별 결정 판매 한도 (월드당 90개)', () => {
  const top12 = WEEKLY_KEYS_BY_PRICE.slice(0, 12)
  const sum12 = top12.reduce((sum, key) => sum + priceOf(key), 0)
  const cheapest = priceOf(top12[11])
  /** 주간 보스 12개를 잡은 캐릭터 (월드 지정) */
  const worldCharacter = (id: string, worldName: string | null): Character => ({
    ...makeCharacter(
      id,
      top12.map((key) => bossEntry(key, IN_WEEK))
    ),
    worldName
  })

  it('처치 기록에 캐릭터의 월드를 담는다 (월드를 모르면 담지 않는다)', () => {
    const clears = collectWeekClears(
      [worldCharacter('a', ' 스카니아 '), worldCharacter('b', null)],
      BOSS_MAP,
      WEEK_KEY
    )
    expect(new Set(clears.filter((c) => c.characterId === 'a').map((c) => c.worldName))).toEqual(
      new Set(['스카니아'])
    )
    expect(clears.filter((c) => c.characterId === 'b').every((c) => !('worldName' in c))).toBe(true)
    expect(crystalWorldKey('  루나 ')).toBe('루나')
    expect(crystalWorldKey(null)).toBe('')
  })

  it('같은 월드 8명(96개)은 90개만 팔고, 두 월드로 나뉘면(48개씩) 모두 판다', () => {
    const sameWorld = Array.from({ length: 8 }, (_, i) => worldCharacter(`s${i}`, '스카니아'))
    const sameSummary = summarizeCrystalIncome(collectWeekClears(sameWorld, BOSS_MAP, WEEK_KEY))
    expect(sameSummary.weekly).toBe(8 * sum12 - 6 * cheapest)

    const twoWorlds = Array.from({ length: 8 }, (_, i) =>
      worldCharacter(`w${i}`, i < 4 ? '스카니아' : '루나')
    )
    const splitSummary = summarizeCrystalIncome(collectWeekClears(twoWorlds, BOSS_MAP, WEEK_KEY))
    expect(splitSummary.weekly).toBe(8 * sum12)
    expect(splitSummary.worlds).toEqual([
      expect.objectContaining({ worldName: '스카니아', weekly: 4 * sum12, crystalCount: 48 }),
      expect.objectContaining({ worldName: '루나', weekly: 4 * sum12, crystalCount: 48 })
    ])
  })

  it('월드마다 따로 한도를 넘는지 본다 — 한 월드가 넘쳐도 다른 월드 결정은 그대로 판다', () => {
    const characters = [
      ...Array.from({ length: 8 }, (_, i) => worldCharacter(`s${i}`, '스카니아')),
      worldCharacter('l0', '루나')
    ]
    const summary = summarizeCrystalIncome(collectWeekClears(characters, BOSS_MAP, WEEK_KEY))
    const scania = summary.worlds.find((world) => world.worldName === '스카니아')!
    const luna = summary.worlds.find((world) => world.worldName === '루나')!
    expect(scania.crystalCount).toBe(96)
    expect(scania.weekly).toBe(8 * sum12 - 6 * cheapest)
    expect(luna).toMatchObject({ crystalCount: 12, weekly: sum12 })
    expect(summary.weekly).toBe(scania.weekly + luna.weekly)
    expect(summary.total).toBe(scania.total + luna.total)
  })

  it('x / 90 게이지는 주간 보스를 캐릭터당 12개까지만 센다 — 14개씩 잡은 7명은 84개라 한도 초과가 아니다', () => {
    const top14 = WEEKLY_KEYS_BY_PRICE.slice(0, 14)
    const characters = Array.from({ length: 7 }, (_, i) => ({
      ...makeCharacter(
        `k${i}`,
        top14.map((key) => bossEntry(key, IN_WEEK))
      ),
      worldName: '스카니아'
    }))
    const summary = summarizeCrystalIncome(collectWeekClears(characters, BOSS_MAP, WEEK_KEY))
    expect(summary.worlds[0].crystalCount).toBe(84)
    expect(summary.weekly).toBe(7 * sum12)
    expect(summary.characters.every((c) => c.weeklyCount === 14)).toBe(true)
    expect(
      summary.characters.every(
        (c) =>
          c.excludedByWorldLimit.weekly +
            c.excludedByWorldLimit.monthly +
            c.excludedByWorldLimit.daily ===
          0
      )
    ).toBe(true)
  })

  it('월드 한도로 빠진 금액을 캐릭터별로 나눈다 — 캐릭터 몫을 빼고 더하면 계정 합계와 같다', () => {
    const characters = Array.from({ length: 8 }, (_, i) => worldCharacter(`s${i}`, '스카니아'))
    const summary = summarizeCrystalIncome(collectWeekClears(characters, BOSS_MAP, WEEK_KEY))
    // 같은 가격이면 먼저 들어온 결정이 남으므로 가장 싼 결정 6개는 뒤 6명(s2~s7)에게서 빠진다
    expect(summary.characters.map((c) => c.excludedByWorldLimit.weekly)).toEqual([
      0,
      0,
      cheapest,
      cheapest,
      cheapest,
      cheapest,
      cheapest,
      cheapest
    ])
    const afterLimit = summary.characters.reduce(
      (sum, c) =>
        sum +
        c.total -
        c.excludedByWorldLimit.weekly -
        c.excludedByWorldLimit.monthly -
        c.excludedByWorldLimit.daily,
      0
    )
    expect(afterLimit).toBe(summary.total)
  })

  it('챌린저스 월드끼리도 이름이 다르면 다른 월드다', () => {
    const characters = [
      ...Array.from({ length: 8 }, (_, i) => worldCharacter(`c${i}`, '챌린저스')),
      ...Array.from({ length: 8 }, (_, i) => worldCharacter(`d${i}`, '챌린저스2'))
    ]
    const summary = summarizeCrystalIncome(collectWeekClears(characters, BOSS_MAP, WEEK_KEY))
    expect(summary.worlds.map((world) => world.worldName)).toEqual(['챌린저스', '챌린저스2'])
    expect(summary.weekly).toBe(2 * (8 * sum12 - 6 * cheapest))
  })
})

describe('메이플 ID 결정 판매 한도 (2026-11-19 주차부터)', () => {
  // 2026-11-19(목) 주차
  const AFTER_KEY = '2026-11-19'
  const AFTER_IN_WEEK = '2026-11-20T12:00:00.000Z'
  const TOP_12 = WEEKLY_KEYS_BY_PRICE.slice(0, 12)
  const cheapest = priceOf(TOP_12[11])
  const sum12 = TOP_12.reduce((sum, key) => sum + priceOf(key), 0)
  const full12 = (id: string, worldName: string, mapleIdGroup?: string): Character => ({
    ...makeCharacter(
      id,
      TOP_12.map((key) => bossEntry(key, AFTER_IN_WEEK))
    ),
    worldName,
    ...(mapleIdGroup !== undefined && { mapleIdGroup })
  })

  it('한도 묶음 키: 바뀐 주차부터 메이플 ID, 챌린저스·스페셜은 메이플 ID + 월드, 그 전 주차·모르면 월드', () => {
    expect(MAPLE_ID_CRYSTAL_LIMIT_WEEK).toBe('2026-11-19')
    expect(crystalLimitKey('스카니아', 'm:a', '2026-11-12')).toBe('world:스카니아')
    expect(crystalLimitKey('스카니아', 'm:a', AFTER_KEY)).toBe('maple:m:a')
    expect(crystalLimitKey('에오스', 'm:a', AFTER_KEY)).toBe('maple:m:a')
    expect(crystalLimitKey('핼리오스', 'm:a', AFTER_KEY)).toBe('maple:m:a')
    expect(crystalLimitKey('챌린저스3', 'm:a', AFTER_KEY)).toBe('maple:m:a|world:챌린저스3')
    expect(crystalLimitKey('스페셜', 'm:a', AFTER_KEY)).toBe('maple:m:a|world:스페셜')
    expect(crystalLimitKey('스카니아', null, AFTER_KEY)).toBe('world:스카니아')
    expect(crystalLimitKey(' 루나 ', '  ', AFTER_KEY)).toBe('world:루나')
  })

  it('처치 기록에 메이플 ID 묶음 키를 담는다 (모르면 담지 않는다)', () => {
    const clears = collectWeekClears(
      [full12('a', '스카니아', 'm:a'), full12('b', '루나')],
      BOSS_MAP,
      AFTER_KEY
    )
    expect(clears.find((clear) => clear.characterId === 'a')?.mapleIdGroup).toBe('m:a')
    expect(clears.find((clear) => clear.characterId === 'b')).not.toHaveProperty('mapleIdGroup')
  })

  it('두 월드에 걸친 메이플 ID는 90개를 함께 쓰고, 고른 결정은 캐릭터의 월드 합계로 돌린다', () => {
    // 스카니아 2명(24개)·루나 6명(72개) = 96개 → 가장 싼 결정 6개가 빠진다 (같은 가격이면 먼저 든 후보가 남는다)
    const characters = [
      ...Array.from({ length: 2 }, (_, i) => full12(`s${i}`, '스카니아', 'm:a')),
      ...Array.from({ length: 6 }, (_, i) => full12(`l${i}`, '루나', 'm:a'))
    ]
    const summary = summarizeCrystalIncome(collectWeekClears(characters, BOSS_MAP, AFTER_KEY))
    expect(summary.total).toBe(8 * sum12 - 6 * cheapest)
    expect(summary.limitGroups).toEqual([
      {
        key: 'maple:m:a',
        worldNames: ['스카니아', '루나'],
        characterIds: ['s0', 's1', 'l0', 'l1', 'l2', 'l3', 'l4', 'l5'],
        crystalCount: 96
      }
    ])
    expect(
      summary.worlds.map((world) => [world.worldName, world.total, world.crystalCount])
    ).toEqual([
      ['스카니아', 2 * sum12, 24],
      ['루나', 6 * sum12 - 6 * cheapest, 72]
    ])
    expect(summary.worlds.reduce((sum, world) => sum + world.total, 0)).toBe(summary.total)
  })

  it('바뀌기 전 주차의 처치는 메이플 ID가 있어도 월드마다 따로 센다 (지난 결산이 바뀌지 않는다)', () => {
    const characters = Array.from({ length: 8 }, (_, i) => ({
      ...makeCharacter(
        `w${i}`,
        TOP_12.map((key) => bossEntry(key, IN_WEEK))
      ),
      worldName: i < 4 ? '스카니아' : '루나',
      mapleIdGroup: 'm:a'
    }))
    const summary = summarizeCrystalIncome(collectWeekClears(characters, BOSS_MAP, WEEK_KEY))
    expect(summary.total).toBe(8 * sum12)
    expect(summary.limitGroups.map((group) => group.key)).toEqual(['world:스카니아', 'world:루나'])
  })
})

describe('월드 보기 — 판매 한도는 모든 월드로 적용하고 그 월드 몫만', () => {
  const AFTER_KEY = '2026-11-19'
  const AFTER_IN_WEEK = '2026-11-20T12:00:00.000Z'
  const TOP_12 = WEEKLY_KEYS_BY_PRICE.slice(0, 12)
  const cheapest = priceOf(TOP_12[11])
  const sum12 = TOP_12.reduce((sum, key) => sum + priceOf(key), 0)
  const full12 = (id: string, worldName: string, mapleIdGroup?: string): Character => ({
    ...makeCharacter(
      id,
      TOP_12.map((key) => bossEntry(key, AFTER_IN_WEEK))
    ),
    worldName,
    ...(mapleIdGroup !== undefined && { mapleIdGroup })
  })
  // 같은 메이플 ID: 스카니아 2명(24개)·루나 6명(72개) = 96개 → 가장 싼 결정 6개가 빠진다
  const characters = [
    ...Array.from({ length: 2 }, (_, i) => full12(`s${i}`, '스카니아', 'm:a')),
    ...Array.from({ length: 6 }, (_, i) => full12(`l${i}`, '루나', 'm:a'))
  ]
  const clears = collectWeekClears(characters, BOSS_MAP, AFTER_KEY)
  const full = summarizeCrystalIncome(clears)
  const inWorld = (world: string) => (id: string) =>
    characters.find((character) => character.id === id)?.worldName === world

  it('월드 몫을 모두 더하면 전체 합계와 같고, 한도에서 빠진 결정은 그 결정을 가진 월드 몫에서 빠진다', () => {
    const scania = scopeCrystalIncomeSummary(full, inWorld('스카니아'))
    const luna = scopeCrystalIncomeSummary(full, inWorld('루나'))
    expect(scania.total + luna.total).toBe(full.total)
    expect(full.total).toBe(8 * sum12 - 6 * cheapest)
    // 같은 가격이면 먼저 든 후보가 남으므로 스카니아(먼저 등록)는 모두 팔고 루나에서 6개가 빠진다
    expect(scania.total).toBe(2 * sum12)
    expect(luna.total).toBe(6 * sum12 - 6 * cheapest)
    expect(scania.characters.map((income) => income.characterId)).toEqual(['s0', 's1'])
    expect(scania.worlds.map((world) => [world.worldName, world.crystalCount])).toEqual([
      ['스카니아', 24]
    ])
    // 게이지는 묶음 전체 결정 수 그대로 (90개는 메이플 ID 전체로 찬다)
    expect(scania.limitGroups.map((group) => [group.key, group.crystalCount])).toEqual([
      ['maple:m:a', 96]
    ])
  })

  it('월드만 걸러 다시 계산하면 한도를 나눠 쓰는 몫이 빠지지만, 전체로 적용하면 맞다 (결산 기록도 같은 규칙)', () => {
    const lunaOnly = summarizeCrystalIncome(clears.filter((clear) => clear.worldName === '루나'))
    // 루나만 따로 보면 72개라 모두 판 것처럼 보인다
    expect(lunaOnly.total).toBe(6 * sum12)
    const luna = summarizeBossIncomes(clears, inWorld('루나'))
    expect(luna.totalCrystalIncome).toBe(6 * sum12 - 6 * cheapest)
    expect(luna.characterIncomes.map((income) => income.characterId)).toEqual([
      'l0',
      'l1',
      'l2',
      'l3',
      'l4',
      'l5'
    ])
    expect(summarizeBossIncomes(clears).totalCrystalIncome).toBe(full.total)
  })

  it('바뀌기 전 주차는 월드마다 한도를 나누므로, 전체로 적용해 잘라도 월드만 걸러 계산한 값과 같다', () => {
    const before = Array.from({ length: 8 }, (_, i) => ({
      ...makeCharacter(
        `w${i}`,
        TOP_12.map((key) => bossEntry(key, IN_WEEK))
      ),
      worldName: i < 4 ? '스카니아' : '루나',
      mapleIdGroup: 'm:a'
    }))
    const beforeClears = collectWeekClears(before, BOSS_MAP, WEEK_KEY)
    const scoped = scopeCrystalIncomeSummary(
      summarizeCrystalIncome(beforeClears),
      (id) => before.find((character) => character.id === id)?.worldName === '루나'
    )
    const filtered = summarizeCrystalIncome(
      beforeClears.filter((clear) => clear.worldName === '루나')
    )
    expect(scoped.total).toBe(filtered.total)
    expect(scoped.total).toBe(4 * sum12)
  })
})

describe('리프한 주 — 처치는 잡은 월드로 센다', () => {
  const AFTER_KEY = '2026-11-19'
  const BEFORE_LEAP = '2026-11-20T12:00:00.000Z'
  const LEAP_AT = '2026-11-21T03:00:00.000Z' // 11/21(토) 12:00 KST
  const AFTER_LEAP = '2026-11-22T12:00:00.000Z'
  const cheapest = priceOf(WEEKLY_KEYS_BY_PRICE[11])
  const sumOf = (keys: string[]): number => keys.reduce((sum, key) => sum + priceOf(key), 0)
  const leaped = (id: string, bosses: CharacterBossEntry[]): Character => ({
    ...makeCharacter(id, bosses),
    worldName: '루나',
    mapleIdGroup: 'm:a',
    previousWorlds: [{ worldName: '챌린저스', until: LEAP_AT }]
  })
  const inWorld = (world: string) => (_id: string, worldName: string) => worldName === world

  it('처치 시각에 있던 월드를 찾는다 (여러 번 리프해도, 잠금 표시가 붙어 있어도)', () => {
    const character = {
      worldName: '엘리시움',
      previousWorlds: [
        { worldName: '챌린저스', until: '2026-11-20T00:00:00.000Z' },
        { worldName: '루나', until: '2026-11-22T00:00:00.000Z' }
      ]
    }
    expect(characterWorldAt(character, '2026-11-19T12:00:00.000Z')).toBe('챌린저스')
    expect(characterWorldAt(character, '2026-11-21T12:00:00.000Z#locked')).toBe('루나')
    expect(characterWorldAt(character, '2026-11-22T00:00:00.000Z')).toBe('엘리시움')
    expect(characterWorldAt({ worldName: null }, '2026-11-22T00:00:00.000Z')).toBe('')
  })

  it('리프 전 처치는 이전 월드, 리프한 뒤 처치는 새 월드 수익이 되고 둘을 더하면 전체와 같다', () => {
    const [first, second] = WEEKLY_KEYS_BY_PRICE
    const character = leaped('a', [
      bossEntry(first, BEFORE_LEAP),
      bossEntry(second, AFTER_LEAP),
      // 리프한 날(11/21)의 일간 처치는 날짜만 남아 이전 월드로 본다
      bossEntry(CYGNUS_NORMAL, null, { weeklyDailyClearedDates: ['2026-11-21', '2026-11-22'] })
    ])
    const summary = summarizeCrystalIncome(collectWeekClears([character], BOSS_MAP, AFTER_KEY))
    const old = scopeCrystalIncomeSummary(summary, inWorld('챌린저스'))
    const now = scopeCrystalIncomeSummary(summary, inWorld('루나'))
    expect(old.total).toBe(priceOf(first) + priceOf(CYGNUS_NORMAL))
    expect(now.total).toBe(priceOf(second) + priceOf(CYGNUS_NORMAL))
    expect(old.total + now.total).toBe(summary.total)
    // 전체 보기에서는 캐릭터 하나로 합친다
    expect(summary.characters).toHaveLength(1)
    expect(summary.characters[0]).toMatchObject({ weeklyCount: 2, dailyCount: 2, crystalCount: 4 })
    expect(summary.limitGroups.map((group) => [group.key, group.crystalCount])).toEqual([
      ['maple:m:a|world:챌린저스', 2],
      ['maple:m:a', 2]
    ])
  })

  it('캐릭터당 주간 12개 한도는 두 월드를 합쳐 적용한다', () => {
    const top13 = WEEKLY_KEYS_BY_PRICE.slice(0, 13)
    const character = leaped(
      'a',
      top13.map((key, index) => bossEntry(key, index < 6 ? BEFORE_LEAP : AFTER_LEAP))
    )
    const summary = summarizeCrystalIncome(collectWeekClears([character], BOSS_MAP, AFTER_KEY))
    expect(summary.total).toBe(sumOf(top13.slice(0, 12)))
    expect(scopeCrystalIncomeSummary(summary, inWorld('챌린저스')).total).toBe(
      sumOf(top13.slice(0, 6))
    )
    expect(scopeCrystalIncomeSummary(summary, inWorld('루나')).total).toBe(
      sumOf(top13.slice(6, 12))
    )
  })

  it('리프 전 결정은 새 월드의 90개 한도를 쓰지 않는다', () => {
    const top12 = WEEKLY_KEYS_BY_PRICE.slice(0, 12)
    const luna = Array.from({ length: 7 }, (_, i) => ({
      ...makeCharacter(
        `l${i}`,
        top12.map((key) => bossEntry(key, BEFORE_LEAP))
      ),
      worldName: '루나',
      mapleIdGroup: 'm:a'
    }))
    // 루나 84개 + 리프한 캐릭터 12개 — 리프 전에 잡았으면 한도가 따로라 모두 팔고, 뒤에 잡았으면 6개가 빠진다
    const total = (clearedAt: string): number =>
      summarizeCrystalIncome(
        collectWeekClears(
          [
            ...luna,
            leaped(
              'x',
              top12.map((key) => bossEntry(key, clearedAt))
            )
          ],
          BOSS_MAP,
          AFTER_KEY
        )
      ).total
    expect(total(BEFORE_LEAP)).toBe(8 * sumOf(top12))
    expect(total(AFTER_LEAP)).toBe(8 * sumOf(top12) - 6 * cheapest)
  })
})
