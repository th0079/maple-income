import { describe, expect, it } from 'vitest'
import type { Character, CharacterBossEntry } from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import {
  calcAccountIncome,
  calcExpectedAccountIncomeBreakdown,
  calcExpectedIncomeByCharacter,
  crystalLimitGroupDisplayName,
  crystalLimitGroupLabel,
  representativeMember,
  sumExpectedIncome
} from './crystalOptimizer'

// 2026-10-01(목) 주차: 10/1 00:00 ~ 10/8 00:00 KST
const IN_WEEK = '2026-10-03T12:00:00.000Z' // 10/3(토) 21:00 KST
const NOW = new Date('2026-10-06T03:00:00.000Z') // 10/6(화) 12:00 KST
const MANUAL_LOCK = '2026-09-30T15:00:00.000Z#locked' // 10월 수동 잠금

const BLACK_MAGE_HARD = bossKey('검은 마법사', '하드')
const CYGNUS_NORMAL = bossKey('시그너스', '노멀') // 일간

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

describe('calcAccountIncome', () => {
  it('주간 보스는 캐릭터당 상위 12개만 수익으로 치고, 처치 수는 모두 센다', () => {
    const keys = WEEKLY_KEYS_BY_PRICE.slice(0, 13)
    const income = calcAccountIncome(
      [
        makeCharacter(
          'a',
          keys.map((key) => bossEntry(key, IN_WEEK))
        )
      ],
      BOSS_MAP,
      NOW
    )

    expect(income.totalWeeklyBossIncome).toBe(sumPrices(keys.slice(0, 12)))
    expect(income.characters[0].weeklyBossCount).toBe(13)
  })

  it('같은 월드(월드를 모르는 캐릭터끼리 포함)는 상위 90개만 합산하고, 결정 개수는 한도 전 개수로 센다', () => {
    const characters = Array.from({ length: 8 }, (_, index) =>
      makeCharacter(
        `char-${index}`,
        TOP_12_WEEKLY.map((key) => bossEntry(key, IN_WEEK))
      )
    )

    const income = calcAccountIncome(characters, BOSS_MAP, NOW)

    const cheapest = priceOf(TOP_12_WEEKLY[11])
    expect(income.totalOptimalIncome).toBe(8 * sumPrices(TOP_12_WEEKLY) - 6 * cheapest)
    expect(income.totalCrystalCount).toBe(96)
  })

  it('일간 보스는 날짜 목록과 옛 형식의 오늘 clearedAt을 합쳐 날짜별로 한 번만 센다', () => {
    const income = calcAccountIncome(
      [
        makeCharacter('a', [
          // 10/6 11:00 KST 클리어가 날짜 목록과 clearedAt 양쪽에 있음 → 1회
          bossEntry(CYGNUS_NORMAL, '2026-10-06T02:00:00.000Z', {
            weeklyDailyClearedDates: ['2026-10-06']
          })
        ]),
        makeCharacter('b', [
          // 날짜 목록 없이 clearedAt만 있는 옛 형식 → 1회 (Main 결산은 세지 않음, P2-1에서 통일)
          bossEntry(CYGNUS_NORMAL, '2026-10-06T02:00:00.000Z')
        ])
      ],
      BOSS_MAP,
      NOW
    )

    expect(income.totalDailyIncome).toBe(2 * priceOf(CYGNUS_NORMAL))
  })

  it('월간 보스는 이번 주 클리어만 세고, pending과 clearedAt이 같으면 한 번만 센다', () => {
    const income = calcAccountIncome(
      [
        makeCharacter('a', [
          bossEntry(BLACK_MAGE_HARD, IN_WEEK, { pendingWeeklySnapshotClearedAt: IN_WEEK })
        ]),
        makeCharacter('b', [bossEntry(BLACK_MAGE_HARD, MANUAL_LOCK, { clearState: 'locked' })])
      ],
      BOSS_MAP,
      NOW
    )

    expect(income.totalMonthlyBossIncome).toBe(priceOf(BLACK_MAGE_HARD))
  })
})

describe('월드별 주간 결정 제한 (월드당 90개)', () => {
  const withWorld = (character: Character, worldName: string | null): Character => ({
    ...character,
    worldName
  })
  const full12 = (id: string, worldName: string | null): Character =>
    withWorld(
      makeCharacter(
        id,
        TOP_12_WEEKLY.map((key) => bossEntry(key, IN_WEEK))
      ),
      worldName
    )

  it('대시보드 게이지: 등록된 캐릭터의 월드마다 결정 수를 캐릭터 순서대로, 처치가 없는 월드는 0으로', () => {
    const characters = [
      full12('a', '스카니아'),
      withWorld(makeCharacter('b', []), '루나'),
      full12('c', '스카니아'),
      full12('d', null)
    ]
    expect(calcAccountIncome(characters, BOSS_MAP, NOW).crystalLimitGroups).toMatchObject([
      { key: 'world:스카니아', worldNames: ['스카니아'], crystalCount: 24 },
      { key: 'world:루나', worldNames: ['루나'], crystalCount: 0 },
      { key: 'world:', worldNames: [''], crystalCount: 12 }
    ])
  })

  it('실제 처치 수익: 월드가 나뉘면 월드마다 90개 한도를 따로 적용한다', () => {
    const characters = Array.from({ length: 8 }, (_, i) =>
      full12(`w${i}`, i < 4 ? '스카니아' : '루나')
    )
    const income = calcAccountIncome(characters, BOSS_MAP, NOW)
    expect(income.totalOptimalIncome).toBe(8 * sumPrices(TOP_12_WEEKLY))
    expect(income.crystalLimitGroups).toMatchObject([
      { key: 'world:스카니아', worldNames: ['스카니아'], crystalCount: 48 },
      { key: 'world:루나', worldNames: ['루나'], crystalCount: 48 }
    ])
  })

  it('예상 수익: 선택한 보스도 월드마다 90개 한도를 따로 적용한다', () => {
    const selected = (id: string, worldName: string): Character =>
      withWorld(
        makeCharacter(
          id,
          TOP_12_WEEKLY.map((key) => bossEntry(key, null))
        ),
        worldName
      )
    const cheapest = priceOf(TOP_12_WEEKLY[11])
    const sameWorld = Array.from({ length: 8 }, (_, i) => selected(`s${i}`, '스카니아'))
    expect(calcExpectedAccountIncomeBreakdown(sameWorld, BOSS_MAP).weeklyBossIncome).toBe(
      8 * sumPrices(TOP_12_WEEKLY) - 6 * cheapest
    )
    const twoWorlds = Array.from({ length: 8 }, (_, i) =>
      selected(`w${i}`, i < 4 ? '스카니아' : '루나')
    )
    expect(calcExpectedAccountIncomeBreakdown(twoWorlds, BOSS_MAP).weeklyBossIncome).toBe(
      8 * sumPrices(TOP_12_WEEKLY)
    )
  })

  it('캐릭터 카드: 실현·예상 수익 모두 월드 한도로 빠진 몫을 빼서, 카드 합이 계정 합계와 같다', () => {
    const cheapest = priceOf(TOP_12_WEEKLY[11])
    const sum12 = sumPrices(TOP_12_WEEKLY)
    const sameWorld = Array.from({ length: 8 }, (_, i) => full12(`s${i}`, '스카니아'))

    const income = calcAccountIncome(sameWorld, BOSS_MAP, NOW)
    expect(income.characters.map((c) => c.excludedByWorldLimit)).toEqual([
      0,
      0,
      ...Array<number>(6).fill(cheapest)
    ])
    expect(income.characters[0].excludedByWorldLimitByCycle).toEqual({
      weekly: 0,
      monthly: 0,
      daily: 0
    })
    expect(income.characters[2].excludedByWorldLimitByCycle).toEqual({
      weekly: cheapest,
      monthly: 0,
      daily: 0
    })
    expect(income.characters[2].totalIncome).toBe(sum12 - cheapest)
    expect(income.characters.reduce((sum, c) => sum + c.totalIncome, 0)).toBe(
      income.totalOptimalIncome
    )

    // 월드 보기(pool)에서도 한도 묶음 전체 기준으로 주기별 제외 금액이 유지된다
    const scoped = calcAccountIncome([sameWorld[2]], BOSS_MAP, NOW, sameWorld)
    expect(scoped.characters[0].excludedByWorldLimitByCycle).toEqual({
      weekly: cheapest,
      monthly: 0,
      daily: 0
    })

    // 주간 90개 + 일간 혼합 시 가장 싼 일간 결정이 daily 제외분으로 잡히고 시즌 보스는 제외되지 않는다
    const dailyPrice = priceOf(CYGNUS_NORMAL)
    const seasonalKey = bossKey('힐데', '하드')
    const mixedChars = [
      ...Array.from({ length: 7 }, (_, i) => full12(`w${i}`, '루나')),
      {
        ...makeCharacter('w7', [
          ...TOP_12_WEEKLY.slice(0, 6).map((key) => bossEntry(key, IN_WEEK)),
          bossEntry(CYGNUS_NORMAL, IN_WEEK, { weeklyDailyClearedDates: ['2026-10-03'] }),
          bossEntry(seasonalKey, IN_WEEK)
        ]),
        worldName: '루나'
      },
      { ...makeCharacter('idle', []), worldName: '루나' }
    ]
    const mixedIncome = calcAccountIncome(mixedChars, BOSS_MAP, NOW)
    expect(mixedIncome.characters[7].excludedByWorldLimitByCycle).toEqual({
      weekly: 0,
      monthly: 0,
      daily: dailyPrice
    })
    expect(mixedIncome.characters[7].dailyIncome).toBe(0)
    expect(mixedIncome.characters[7].weeklyIncome).toBe(
      sumPrices(TOP_12_WEEKLY.slice(0, 6)) + priceOf(seasonalKey)
    )
    expect(mixedIncome.characters[8].excludedByWorldLimitByCycle).toEqual({
      weekly: 0,
      monthly: 0,
      daily: 0
    })

    const expected = calcExpectedIncomeByCharacter(sameWorld, BOSS_MAP)
    const expectedTotal = [...expected.values()].reduce((sum, b) => sum + b.totalIncome, 0)
    expect(expectedTotal).toBe(calcExpectedAccountIncomeBreakdown(sameWorld, BOSS_MAP).totalIncome)
    expect(expected.get('s0')?.totalIncome).toBe(sum12)
    expect(expected.get('s7')?.totalIncome).toBe(sum12 - cheapest)
  })
})

describe('메이플 ID 주간 결정 제한 (2026-11-19 주차부터 메이플 ID당 90개)', () => {
  // 2026-11-19(목) 주차: 11/19 00:00 ~ 11/26 00:00 KST
  const AFTER_IN_WEEK = '2026-11-20T12:00:00.000Z' // 11/20(금) 21:00 KST
  const AFTER_NOW = new Date('2026-11-23T03:00:00.000Z') // 11/23(월) 12:00 KST
  const full12 = (
    id: string,
    worldName: string,
    mapleIdGroup: string | null,
    clearedAt: string | null
  ): Character => ({
    ...makeCharacter(
      id,
      TOP_12_WEEKLY.map((key) => bossEntry(key, clearedAt))
    ),
    worldName,
    mapleIdGroup
  })
  const cheapest = priceOf(TOP_12_WEEKLY[11])
  const sum12 = sumPrices(TOP_12_WEEKLY)

  it('같은 메이플 ID는 월드가 달라도(에오스·핼리오스 포함) 90개를 함께 쓰고, 게이지는 묶음의 월드 이름으로 한 줄', () => {
    const worlds = [
      '스카니아',
      '스카니아',
      '루나',
      '루나',
      '에오스',
      '에오스',
      '핼리오스',
      '핼리오스'
    ]
    const characters = worlds.map((world, i) => full12(`m${i}`, world, 'm:main', AFTER_IN_WEEK))
    const income = calcAccountIncome(characters, BOSS_MAP, AFTER_NOW)
    expect(income.totalOptimalIncome).toBe(8 * sum12 - 6 * cheapest)
    expect(income.crystalLimitGroups).toMatchObject([
      {
        key: 'maple:m:main',
        worldNames: ['스카니아', '루나', '에오스', '핼리오스'],
        crystalCount: 96
      }
    ])
    expect(income.characters.reduce((sum, c) => sum + c.totalIncome, 0)).toBe(
      income.totalOptimalIncome
    )
  })

  it('챌린저스·스페셜 월드와 메이플 ID를 모르는 캐릭터는 따로 세고, 다른 메이플 ID도 따로 센다', () => {
    const characters = [
      ...Array.from({ length: 4 }, (_, i) =>
        full12(`main${i}`, '스카니아', 'm:main', AFTER_IN_WEEK)
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        full12(`ch${i}`, '챌린저스2', 'm:main', AFTER_IN_WEEK)
      ),
      full12('special', '스페셜', 'm:main', AFTER_IN_WEEK),
      full12('other-id', '스카니아', 'm:side', AFTER_IN_WEEK),
      full12('unknown', '스카니아', null, AFTER_IN_WEEK)
    ]
    const income = calcAccountIncome(characters, BOSS_MAP, AFTER_NOW)
    expect(income.totalOptimalIncome).toBe(11 * sum12)
    expect(income.crystalLimitGroups.map((group) => [group.key, group.crystalCount])).toEqual([
      ['maple:m:main', 48],
      ['maple:m:main|world:챌린저스2', 48],
      ['maple:m:main|world:스페셜', 12],
      ['maple:m:side', 12],
      ['world:스카니아', 12]
    ])
  })

  it('예상 수익도 이번 주가 바뀐 규칙이면 메이플 ID로 묶고, 그 전 주는 월드로 나눈다', () => {
    const characters = Array.from({ length: 8 }, (_, i) =>
      full12(`e${i}`, i < 4 ? '스카니아' : '루나', 'm:main', null)
    )
    const after = calcExpectedIncomeByCharacter(characters, BOSS_MAP, AFTER_NOW)
    expect([...after.values()].reduce((sum, b) => sum + b.weeklyBossIncome, 0)).toBe(
      8 * sum12 - 6 * cheapest
    )
    const before = calcExpectedIncomeByCharacter(characters, BOSS_MAP, NOW)
    expect([...before.values()].reduce((sum, b) => sum + b.weeklyBossIncome, 0)).toBe(8 * sum12)
  })
})

describe('주간 결정 제한 줄 이름 (메이플 ID 대표 캐릭터)', () => {
  const AFTER_IN_WEEK = '2026-11-20T12:00:00.000Z'
  const AFTER_NOW = new Date('2026-11-23T03:00:00.000Z')
  const character = (
    id: string,
    level: number | null,
    mapleIdGroup: string,
    weeklyCount: number
  ): Character => ({
    ...makeCharacter(
      id,
      WEEKLY_KEYS_BY_PRICE.slice(0, weeklyCount).map((key) => bossEntry(key, AFTER_IN_WEEK))
    ),
    level,
    worldName: '엘리시움',
    mapleIdGroup
  })

  it('레벨이 가장 높은 캐릭터 이름 + 외 N, 레벨이 같으면 먼저 등록한 캐릭터, 혼자면 이름만', () => {
    const income = calcAccountIncome(
      [
        character('윤새리정혁', 285, 'm:main', 14),
        character('dknice', 293, 'm:main', 12),
        character('박춤직', 293, 'm:main', 3),
        character('정복자43', 82, 'm:side', 0),
        character('대검에영웅', null, 'm:side2', 0)
      ],
      BOSS_MAP,
      AFTER_NOW
    )
    const [main, side, side2] = income.crystalLimitGroups
    expect(representativeMember(main)?.name).toBe('dknice')
    expect(crystalLimitGroupLabel(main)).toBe('dknice 외 2')
    expect(crystalLimitGroupLabel(side)).toBe('정복자43')
    expect(crystalLimitGroupLabel(side2)).toBe('대검에영웅')
    // 주간 보스는 캐릭터당 12개까지만 센다
    expect(main.members.map((member) => [member.name, member.crystalCount])).toEqual([
      ['윤새리정혁', 12],
      ['dknice', 12],
      ['박춤직', 3]
    ])
    expect(main.crystalCount).toBe(27)
    expect(crystalLimitGroupLabel({ members: [] })).toBe('')
  })
})

describe('월드 보기 (pool) — 판매 한도는 모든 캐릭터로 적용하고 고른 캐릭터 몫만', () => {
  const AFTER_IN_WEEK = '2026-11-20T12:00:00.000Z'
  const AFTER_NOW = new Date('2026-11-23T03:00:00.000Z')
  const full12 = (id: string, worldName: string, clearedAt: string | null): Character => ({
    ...makeCharacter(
      id,
      TOP_12_WEEKLY.map((key) => bossEntry(key, clearedAt))
    ),
    level: 280,
    worldName,
    mapleIdGroup: 'm:main'
  })
  const cheapest = priceOf(TOP_12_WEEKLY[11])
  const sum12 = sumPrices(TOP_12_WEEKLY)

  it('실현 수익: 월드 몫을 더하면 전체와 같고, 게이지는 메이플 ID 전체 결정 수', () => {
    const all = [
      ...Array.from({ length: 2 }, (_, i) => full12(`s${i}`, '스카니아', AFTER_IN_WEEK)),
      ...Array.from({ length: 6 }, (_, i) => full12(`l${i}`, '루나', AFTER_IN_WEEK))
    ]
    const scania = all.filter((char) => char.worldName === '스카니아')
    const luna = all.filter((char) => char.worldName === '루나')
    const total = calcAccountIncome(all, BOSS_MAP, AFTER_NOW).totalOptimalIncome
    const scaniaIncome = calcAccountIncome(scania, BOSS_MAP, AFTER_NOW, all)
    const lunaIncome = calcAccountIncome(luna, BOSS_MAP, AFTER_NOW, all)
    expect(total).toBe(8 * sum12 - 6 * cheapest)
    expect(scaniaIncome.totalOptimalIncome + lunaIncome.totalOptimalIncome).toBe(total)
    expect(lunaIncome.totalOptimalIncome).toBe(6 * sum12 - 6 * cheapest)
    // pool 없이 루나만 계산하면 72개라 모두 판 것처럼 보인다
    expect(calcAccountIncome(luna, BOSS_MAP, AFTER_NOW).totalOptimalIncome).toBe(6 * sum12)
    expect(lunaIncome.crystalLimitGroups).toMatchObject([
      { key: 'maple:m:main', worldNames: ['스카니아', '루나'], crystalCount: 96 }
    ])
    expect(lunaIncome.characters.map((c) => c.characterId)).toEqual([
      'l0',
      'l1',
      'l2',
      'l3',
      'l4',
      'l5'
    ])
    expect(lunaIncome.totalCrystalCount).toBe(72)
  })

  it('예상 수익: 고른 캐릭터만 돌려주고 한도는 모든 캐릭터로 적용한다', () => {
    const all = Array.from({ length: 8 }, (_, i) =>
      full12(`e${i}`, i < 2 ? '스카니아' : '루나', null)
    )
    const luna = all.filter((char) => char.worldName === '루나')
    const lunaExpected = calcExpectedIncomeByCharacter(luna, BOSS_MAP, AFTER_NOW, all)
    expect([...lunaExpected.keys()]).toEqual(luna.map((char) => char.id))
    const lunaTotal = [...lunaExpected.values()].reduce((sum, b) => sum + b.totalIncome, 0)
    const allTotal = [...calcExpectedIncomeByCharacter(all, BOSS_MAP, AFTER_NOW).values()].reduce(
      (sum, b) => sum + b.totalIncome,
      0
    )
    expect(allTotal).toBe(8 * sum12 - 6 * cheapest)
    expect(lunaTotal).toBe(6 * sum12 - 6 * cheapest)
  })
})

describe('판매 한도에서 빠지는 보스 표시 · 월드 보기 게이지 나눠 칠하기', () => {
  const AFTER_IN_WEEK = '2026-11-20T12:00:00.000Z'
  const AFTER_NOW = new Date('2026-11-23T03:00:00.000Z')
  const CHEAPEST = TOP_12_WEEKLY[11]
  const full12 = (id: string, worldName: string, clearedAt: string | null): Character => ({
    ...makeCharacter(
      id,
      TOP_12_WEEKLY.map((key) => bossEntry(key, clearedAt))
    ),
    level: 280,
    worldName,
    mapleIdGroup: 'm:main'
  })

  it('실현: 한도에서 빠진 결정의 보스를 캐릭터별로 알려 준다 (빠지지 않은 캐릭터는 빈 목록)', () => {
    // 스카니아 2명 + 루나 6명 = 96개 — 같은 가격이면 먼저 든 스카니아가 남고 루나의 가장 싼 보스가 빠진다
    const all = [
      ...Array.from({ length: 2 }, (_, i) => full12(`s${i}`, '스카니아', AFTER_IN_WEEK)),
      ...Array.from({ length: 6 }, (_, i) => full12(`l${i}`, '루나', AFTER_IN_WEEK))
    ]
    const income = calcAccountIncome(all, BOSS_MAP, AFTER_NOW)
    expect(income.characters.map((c) => [c.characterId, c.limitExcludedBossKeys])).toEqual([
      ['s0', []],
      ['s1', []],
      ...Array.from({ length: 6 }, (_, i) => [`l${i}`, [CHEAPEST]])
    ])
  })

  it('예상: 아직 안 잡은 선택 보스도 다 잡았을 때 빠질 보스를 알려 준다', () => {
    const all = Array.from({ length: 8 }, (_, i) => full12(`e${i}`, '루나', null))
    const expected = calcExpectedIncomeByCharacter(all, BOSS_MAP, AFTER_NOW)
    expect(expected.get('e0')?.limitExcludedBossKeys).toBeUndefined()
    expect(expected.get('e1')?.limitExcludedBossKeys).toBeUndefined()
    expect(expected.get('e7')?.limitExcludedBossKeys).toEqual([CHEAPEST])
    // 한도를 넘지 않으면 아무 보스도 표시하지 않는다
    const few = calcExpectedIncomeByCharacter(all.slice(0, 7), BOSS_MAP, AFTER_NOW)
    expect([...few.values()].every((b) => !b.limitExcludedBossKeys)).toBe(true)
  })

  it('월드 보기 게이지: 묶음 전체 결정 수와 이 월드 몫을 함께 준다 (전체 보기에는 이 월드 몫이 없다)', () => {
    const all = [
      ...Array.from({ length: 2 }, (_, i) => full12(`s${i}`, '스카니아', AFTER_IN_WEEK)),
      ...Array.from({ length: 6 }, (_, i) => full12(`l${i}`, '루나', AFTER_IN_WEEK))
    ]
    const scania = all.filter((char) => char.worldName === '스카니아')
    const [group] = calcAccountIncome(scania, BOSS_MAP, AFTER_NOW, all).crystalLimitGroups
    expect([group.crystalCount, group.scopedCrystalCount]).toEqual([96, 24])
    const [wholeGroup] = calcAccountIncome(all, BOSS_MAP, AFTER_NOW).crystalLimitGroups
    expect(wholeGroup.scopedCrystalCount).toBeUndefined()
  })
})

describe('주간 결정 제한 줄 이름 — 사용자가 붙인 메이플 ID 이름', () => {
  const member = (
    name: string,
    level: number
  ): { characterId: string; name: string; level: number; crystalCount: number } => ({
    characterId: name,
    name,
    level,
    crystalCount: 0
  })
  const members = [member('대표', 290), member('부캐', 280)]

  it('이름이 있으면 그 이름, 같은 ID라도 따로 세는 챌린저스 줄은 이름 · 월드, 없으면 대표 캐릭터 외 N', () => {
    const names = { 'm:main': '본계정' }
    expect(crystalLimitGroupDisplayName({ key: 'maple:m:main', members }, names)).toBe('본계정')
    expect(
      crystalLimitGroupDisplayName({ key: 'maple:m:main|world:챌린저스2', members }, names)
    ).toBe('본계정 · 챌린저스2')
    expect(crystalLimitGroupDisplayName({ key: 'maple:m:side', members }, names)).toBe('대표 외 1')
    // 줄에 붙인 이름이 먼저고, 같은 메이플 ID의 다른 줄에는 번지지 않는다
    const limitNames = { 'maple:m:main|world:챌린저스2': '챌섭', 'world:스카니아': '스카' }
    expect(
      crystalLimitGroupDisplayName(
        { key: 'maple:m:main|world:챌린저스2', members },
        names,
        limitNames
      )
    ).toBe('챌섭')
    expect(crystalLimitGroupDisplayName({ key: 'maple:m:main', members }, names, limitNames)).toBe(
      '본계정'
    )
    expect(
      crystalLimitGroupDisplayName({ key: 'world:스카니아', members }, names, limitNames)
    ).toBe('스카')
    // 월드 묶음(메이플 ID를 모르거나 바뀌기 전 주차)에는 메이플 ID 이름을 붙이지 않는다
    expect(crystalLimitGroupDisplayName({ key: 'world:스카니아', members }, names)).toBe(
      '대표 외 1'
    )
  })
})

describe('시즌 보스 예상 수익', () => {
  const SEASON_NOW = new Date('2026-12-21T03:00:00.000Z') // 12/21(월) 12:00 KST
  const THIS_WEEK = '2026-12-19T03:00:00.000Z'
  const LAST_WEEK = '2026-12-12T03:00:00.000Z'
  const NORMAL = bossKey('힐데', '노멀')
  const HARD = bossKey('힐데', '하드')
  const EXTREME = bossKey('힐데', '익스트림')
  const expectedWeekly = (characters: Character[], now = SEASON_NOW): number[] =>
    [...calcExpectedIncomeByCharacter(characters, BOSS_MAP, now).values()].map(
      (income) => income.weeklyBossIncome
    )

  it('여러 캐릭터에 설정해도 명의당 주 1회라 가장 비싼 한 캐릭터에만 넣는다', () => {
    const characters = [
      makeCharacter('a', [bossEntry(NORMAL, null)]),
      makeCharacter('b', [bossEntry(EXTREME, null), bossEntry(TOP_12_WEEKLY[0], null)]),
      makeCharacter('c', [bossEntry(EXTREME, null)]),
      makeCharacter('d', [bossEntry(HARD, LAST_WEEK)])
    ]
    expect(expectedWeekly(characters)).toEqual([
      0,
      priceOf(EXTREME) + priceOf(TOP_12_WEEKLY[0]),
      0,
      0
    ])
    const [first] = calcExpectedIncomeByCharacter(characters, BOSS_MAP, SEASON_NOW).values()
    expect(first.totalIncome).toBe(0)
  })

  it('이번 주에 잡은 캐릭터가 있으면 더 비싼 캐릭터가 있어도 잡은 캐릭터에 넣는다', () => {
    const characters = [
      makeCharacter('a', [bossEntry(NORMAL, THIS_WEEK)]),
      makeCharacter('b', [bossEntry(EXTREME, null)])
    ]
    expect(expectedWeekly(characters)).toEqual([priceOf(NORMAL), 0])
  })

  it('여러 캐릭터를 처치로 표시해도 예상·실현 수익에 가장 비싼 하나만 넣는다', () => {
    const characters = [
      makeCharacter('a', [bossEntry(NORMAL, THIS_WEEK)]),
      makeCharacter('b', [bossEntry(HARD, THIS_WEEK)]),
      makeCharacter('c', [bossEntry(HARD, THIS_WEEK)]),
      makeCharacter('d', [bossEntry(EXTREME, null)])
    ]
    expect(expectedWeekly(characters)).toEqual([0, priceOf(HARD), 0, 0])
    const realized = calcAccountIncome(characters, BOSS_MAP, SEASON_NOW)
    expect(realized.totalOptimalIncome).toBe(priceOf(HARD))
  })

  it('월드 보기도 모든 캐릭터에서 한 번만 센다', () => {
    const luna = { ...makeCharacter('a', [bossEntry(NORMAL, null)]), worldName: '챌린저스' }
    const other = { ...makeCharacter('b', [bossEntry(HARD, null)]), worldName: '챌린저스2' }
    const scoped = calcExpectedIncomeByCharacter([luna], BOSS_MAP, SEASON_NOW, [luna, other])
    expect([...scoped.keys()]).toEqual(['a'])
    expect(scoped.get('a')!.weeklyBossIncome).toBe(0)
  })

  it('끝난 시즌 보스는 넣지 않고, 진행 중인 시즌 보스의 자리를 뺏지도 않는다', () => {
    const characters = [
      makeCharacter('a', [bossEntry(bossKey('메이린', '하드'), THIS_WEEK)]),
      makeCharacter('b', [bossEntry(bossKey('카이', '하드'), null)]),
      makeCharacter('c', [bossEntry(NORMAL, null)])
    ]
    expect(expectedWeekly(characters)).toEqual([0, 0, priceOf(NORMAL)])
    // 힐데는 2027-03-17(수) 23:59 KST까지
    expect(expectedWeekly(characters, new Date('2027-03-17T14:59:00.000Z'))).toEqual([
      0,
      0,
      priceOf(NORMAL)
    ])
    expect(expectedWeekly(characters, new Date('2027-03-17T15:00:00.000Z'))).toEqual([0, 0, 0])
  })
})

describe('리프한 주의 실현·예상 수익', () => {
  const NOW_AFTER = new Date('2026-11-23T03:00:00.000Z')
  const LEAP_AT = '2026-11-21T03:00:00.000Z'
  const weekly = [...BOSS_MAP.entries()]
    .filter(([, template]) => template.resetType === 'weekly')
    .slice(0, 3)
    .map(([key]) => key)
  const priceOf = (key: string): number => BOSS_MAP.get(key)!.price
  const entry = (key: string, clearedAt: string | null): Character['bosses'][number] => ({
    bossKey: key,
    partySize: 1,
    isCleared: clearedAt !== null,
    clearedAt,
    clearState: clearedAt ? 'cleared' : 'pending'
  })
  const leaped: Character = {
    id: 'x',
    name: 'x',
    ocid: 'new',
    worldName: '루나',
    className: null,
    level: 280,
    avatarUrl: null,
    guildName: null,
    mapleIdGroup: 'm:a',
    previousWorlds: [{ worldName: '챌린저스', until: LEAP_AT }],
    bosses: [
      entry(weekly[0], '2026-11-20T12:00:00.000Z'),
      entry(weekly[1], '2026-11-22T12:00:00.000Z'),
      entry(weekly[2], null)
    ]
  }
  const inWorld = (world: string) => (_id: string, worldName: string) => worldName === world

  it('결정 제한은 떠난 월드 묶음을 따로 보여 준다', () => {
    const { crystalLimitGroups } = calcAccountIncome([leaped], BOSS_MAP, NOW_AFTER)
    expect(
      crystalLimitGroups.map((group) => [
        group.key,
        group.worldNames,
        group.crystalCount,
        group.members.map((member) => member.crystalCount)
      ])
    ).toEqual([
      ['maple:m:a', ['루나'], 1, [1]],
      ['maple:m:a|world:챌린저스', ['챌린저스'], 1, [1]]
    ])
  })

  it('월드 보기는 그 월드에서 잡은 몫만, 남은 보스의 예상 수익은 지금 월드로 센다', () => {
    const realized = (world: string, characters: Character[]): number =>
      calcAccountIncome(characters, BOSS_MAP, NOW_AFTER, [leaped], inWorld(world))
        .totalOptimalIncome
    expect(realized('챌린저스', [])).toBe(priceOf(weekly[0]))
    expect(
      calcAccountIncome([], BOSS_MAP, NOW_AFTER, [leaped], inWorld('챌린저스')).characters
    ).toMatchObject([{ characterId: 'x', totalIncome: priceOf(weekly[0]) }])
    expect(realized('루나', [leaped])).toBe(priceOf(weekly[1]))

    const expected = (world: string, characters: Character[]): number =>
      sumExpectedIncome(
        calcExpectedIncomeByCharacter(characters, BOSS_MAP, NOW_AFTER, [leaped], inWorld(world))
      ).totalIncome
    expect(expected('챌린저스', [])).toBe(priceOf(weekly[0]))
    expect(expected('루나', [leaped])).toBe(priceOf(weekly[1]) + priceOf(weekly[2]))
  })
})
