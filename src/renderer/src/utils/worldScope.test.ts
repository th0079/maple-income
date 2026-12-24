import { resetFakeWindow, setVirtualNow } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  Character,
  CharacterBossEntry,
  DropRecord,
  LedgerEntry,
  WeeklyIncomeBossIncome,
  WeeklyIncomeRecord
} from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import {
  ALL_WORLDS,
  collectScopedWeekClears,
  createWorldResolver,
  listCharacterMapleIds,
  latestWorldByCharacter,
  listCharacterWorlds,
  listPastWorlds,
  toMapleIdScope,
  scopeCharacters,
  scopeIncomeHistory,
  scopeRecords,
  scopeWeeklyRecord,
  summarizeWeekIncomeByWorld
} from './worldScope'

// 가상 시각 KST 2026-10-18(일) 12:00 → 이번 주차는 2026-10-15
const NOW = '2026-10-18T03:00:00.000Z'
const THIS_WEEK = '2026-10-15'
const PAST_WEEK = '2026-10-08'
const IN_PAST_WEEK = '2026-10-10T03:00:00.000Z'

const KARING_HARD = bossKey('카링', '하드')
const LIMBO_HARD = bossKey('림보', '하드')

function character(
  id: string,
  worldName: string | null,
  bosses: CharacterBossEntry[] = []
): Character {
  return {
    id,
    name: id,
    ocid: null,
    worldName,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses
  }
}

function clear(characterId: string, key: string, worldName?: string): WeeklyIncomeBossIncome {
  return {
    characterId,
    characterName: characterId,
    ...(worldName && { worldName }),
    bossKey: key,
    resetType: 'weekly',
    clearedAt: IN_PAST_WEEK,
    income: BOSS_MAP.get(key)!.price,
    partySize: 1
  }
}

const price = (key: string): number => BOSS_MAP.get(key)!.price

// 박촘직(지금 엘리시움)은 지난 주에 오로라에 있었다
const CHARACTERS = [
  character('aurora-main', '오로라'),
  character('elysium-sub', '엘리시움'),
  character('leaped', '엘리시움')
]
const resolve = createWorldResolver(CHARACTERS)

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow(NOW)
})

describe('월드 목록·기록의 월드', () => {
  it('캐릭터 월드를 처음 나온 순서로, 모르는 월드는 빼고 모은다', () => {
    expect(
      listCharacterWorlds([...CHARACTERS, character('unknown', null), character('x', ' 오로라 ')])
    ).toEqual(['오로라', '엘리시움'])
  })

  it('기록 당시 월드가 있으면 그 월드, 없으면 캐릭터의 지금 월드로 본다', () => {
    expect(resolve('leaped', '오로라')).toBe('오로라')
    expect(resolve('leaped')).toBe('엘리시움')
    expect(resolve('deleted')).toBe('')
    expect(resolve(undefined)).toBe('')
  })

  it('전체 보기는 그대로 돌려주고, 월드를 고르면 그 월드 기록만 남긴다 (월드를 모르는 기록은 뺀다)', () => {
    const entries = [
      { characterId: 'aurora-main' },
      { characterId: 'leaped', worldName: '오로라' },
      { characterId: 'leaped' },
      { characterId: 'deleted' },
      {}
    ]
    expect(scopeRecords(entries, ALL_WORLDS, resolve)).toBe(entries)
    expect(scopeRecords(entries, '오로라', resolve)).toEqual([entries[0], entries[1]])
    expect(scopeRecords(entries, '엘리시움', resolve)).toEqual([entries[2]])
    expect(scopeCharacters(CHARACTERS, '엘리시움').map((c) => c.id)).toEqual([
      'elysium-sub',
      'leaped'
    ])
  })
})

describe('결산 기록을 월드 몫으로 줄이기', () => {
  const ledger: LedgerEntry[] = [
    {
      id: 'l1',
      type: 'expense',
      category: '스타포스 강화',
      amount: 1_000,
      characterId: 'aurora-main',
      worldName: '오로라',
      date: IN_PAST_WEEK
    },
    {
      id: 'l2',
      type: 'income',
      category: '사냥',
      amount: 5_000,
      characterId: 'elysium-sub',
      worldName: '엘리시움',
      date: IN_PAST_WEEK
    }
  ]
  const record: WeeklyIncomeRecord = {
    id: 'w',
    weekKey: PAST_WEEK,
    weekEnd: NOW,
    crystalIncome: price(KARING_HARD) * 2 + price(LIMBO_HARD),
    weeklyBossIncome: price(KARING_HARD) * 2 + price(LIMBO_HARD),
    monthlyBossIncome: 0,
    bossIncomes: [
      clear('aurora-main', KARING_HARD, '오로라'),
      clear('leaped', KARING_HARD, '오로라'),
      clear('elysium-sub', LIMBO_HARD, '엘리시움')
    ],
    characterIncomes: [
      {
        characterId: 'aurora-main',
        characterName: 'aurora-main',
        crystalIncome: price(KARING_HARD)
      },
      { characterId: 'leaped', characterName: 'leaped', crystalIncome: price(KARING_HARD) },
      { characterId: 'elysium-sub', characterName: 'elysium-sub', crystalIncome: price(LIMBO_HARD) }
    ],
    dropIncome: 300,
    dropItems: [
      {
        dropItemId: 'belt',
        dropItemName: '벨트',
        characterId: 'leaped',
        worldName: '오로라',
        quantity: 1,
        totalPrice: 100
      },
      {
        dropItemId: 'ring',
        dropItemName: '반지',
        characterId: 'elysium-sub',
        quantity: 1,
        totalPrice: 200
      }
    ],
    ledgerNet: 4_000
  }

  it('리프한 캐릭터의 처치·드롭은 그 주에 있던 월드로 센다', () => {
    const aurora = scopeWeeklyRecord(
      record,
      '오로라',
      resolve,
      scopeRecords(ledger, '오로라', resolve)
    )

    expect(aurora.crystalIncome).toBe(price(KARING_HARD) * 2)
    expect(aurora.bossIncomes?.map((b) => b.characterId)).toEqual(['aurora-main', 'leaped'])
    expect(aurora.characterIncomes.map((c) => c.characterId)).toEqual(['aurora-main', 'leaped'])
    expect(aurora.dropItems?.map((d) => d.dropItemId)).toEqual(['belt'])
    expect(aurora.dropIncome).toBe(100)
    expect(aurora.ledgerNet).toBe(-1_000)
  })

  it('월드별 몫을 더하면 전체 결산과 같고, 한 번 더 줄여도 같다', () => {
    const scoped = ['오로라', '엘리시움'].map((world) =>
      scopeWeeklyRecord(record, world, resolve, scopeRecords(ledger, world, resolve))
    )

    expect(scoped.reduce((sum, r) => sum + r.crystalIncome, 0)).toBe(record.crystalIncome)
    expect(scoped.reduce((sum, r) => sum + r.dropIncome, 0)).toBe(record.dropIncome)
    expect(scoped.reduce((sum, r) => sum + (r.ledgerNet ?? 0), 0)).toBe(record.ledgerNet)
    const elysiumLedger = scopeRecords(ledger, '엘리시움', resolve)
    expect(scopeWeeklyRecord(scoped[1], '엘리시움', resolve, elysiumLedger)).toEqual(scoped[1])
  })

  it('처치 목록이 없는 예전 결산은 캐릭터별 수익을 캐릭터의 지금 월드로 나눠 더한다', () => {
    const legacy: WeeklyIncomeRecord = {
      ...record,
      bossIncomes: undefined,
      characterIncomes: [
        { characterId: 'aurora-main', characterName: 'a', crystalIncome: 10, monthlyBossIncome: 4 },
        { characterId: 'leaped', characterName: 'l', crystalIncome: 20, weeklyBossIncome: 20 }
      ]
    }

    const elysium = scopeWeeklyRecord(legacy, '엘리시움', resolve, [])

    expect(elysium).toMatchObject({ crystalIncome: 20, weeklyBossIncome: 20, monthlyBossIncome: 0 })
    expect('bossIncomes' in elysium && elysium.bossIncomes).toBeFalsy()
  })

  it('전체 보기는 결산 기록을 그대로 쓴다', () => {
    const history = [record]
    expect(scopeIncomeHistory(history, ALL_WORLDS, resolve, ledger)).toBe(history)
  })
})

describe('월드별 이번 주 소계', () => {
  it('월드마다 보스 처치·드롭·가계부를 따로 더한다', () => {
    const cleared: CharacterBossEntry = {
      bossKey: KARING_HARD,
      partySize: 1,
      isCleared: true,
      clearedAt: '2026-10-16T03:00:00.000Z',
      pendingWeeklySnapshotClearedAt: null,
      clearState: 'cleared',
      weeklyDailyClearedDates: []
    }
    const characters = [character('a', '오로라', [cleared]), character('e', '엘리시움')]
    const records: DropRecord[] = [
      {
        id: 'd1',
        characterId: 'e',
        dropItemId: 'belt',
        quantity: 1,
        snapshotPrice: 300,
        recordedAt: NOW,
        weekKey: THIS_WEEK
      },
      {
        id: 'd2',
        characterId: 'e',
        dropItemId: 'belt',
        quantity: 1,
        snapshotPrice: 999,
        recordedAt: IN_PAST_WEEK,
        weekKey: PAST_WEEK
      }
    ]
    const ledgerEntries: LedgerEntry[] = [
      { id: 'l', type: 'expense', category: '기타 지출', amount: 50, characterId: 'a', date: NOW }
    ]

    const [aurora, elysium] = summarizeWeekIncomeByWorld({
      worlds: ['오로라', '엘리시움'],
      characters,
      records,
      items: [],
      ledgerEntries,
      bossMap: BOSS_MAP
    })

    expect(aurora).toMatchObject({ crystal: price(KARING_HARD), drop: 0, ledgerNet: -50 })
    expect(aurora.total).toBe(price(KARING_HARD) - 50)
    expect(elysium).toMatchObject({ crystal: 0, drop: 300, ledgerNet: 0, total: 300 })
  })
})

describe('메이플 ID별 보기', () => {
  // 이번 주(2026-10-15 주차) 처치
  const bossEntry = (key: string): CharacterBossEntry => ({
    bossKey: key,
    partySize: 1,
    isCleared: true,
    clearedAt: '2026-10-16T03:00:00.000Z',
    pendingWeeklySnapshotClearedAt: null,
    clearState: 'cleared',
    weeklyDailyClearedDates: []
  })
  // 본 ID: 오로라·엘리시움 캐릭터, 부 ID: 엘리시움 캐릭터, ID 모름: 직접 입력 캐릭터
  const withId = (base: Character, mapleIdGroup: string | null, level: number): Character => ({
    ...base,
    mapleIdGroup,
    level
  })
  const ID_CHARACTERS = [
    withId(character('main-aurora', '오로라', [bossEntry(KARING_HARD)]), 'm:main', 290),
    withId(character('main-elysium', '엘리시움', [bossEntry(LIMBO_HARD)]), 'm:main', 280),
    withId(character('side-elysium', '엘리시움', [bossEntry(KARING_HARD)]), 'm:side', 270),
    withId(character('manual', '엘리시움'), null, 260)
  ]
  const MAIN = toMapleIdScope('m:main')
  const SIDE = toMapleIdScope('m:side')
  const idResolve = createWorldResolver(ID_CHARACTERS)

  it('메이플 ID 목록은 대표 캐릭터(레벨이 가장 높은 캐릭터) 이름과 그 ID의 월드로, 모르는 캐릭터는 빼고', () => {
    expect(listCharacterMapleIds(ID_CHARACTERS)).toEqual([
      {
        scope: MAIN,
        mapleIdGroup: 'm:main',
        label: 'main-aurora 외 1',
        representativeName: 'main-aurora',
        defaultLabel: 'main-aurora 외 1',
        customName: '',
        worldNames: ['오로라', '엘리시움']
      },
      {
        scope: SIDE,
        mapleIdGroup: 'm:side',
        label: 'side-elysium',
        representativeName: 'side-elysium',
        defaultLabel: 'side-elysium',
        customName: '',
        worldNames: ['엘리시움']
      }
    ])
    expect(toMapleIdScope(null)).toBe('')
    expect(toMapleIdScope('  ')).toBe('')
  })

  it('사용자가 붙인 이름이 있으면 메뉴·단추 이름으로 쓰고, 없는 ID는 대표 캐릭터 이름 그대로', () => {
    const [main, side] = listCharacterMapleIds(ID_CHARACTERS, { 'm:main': ' 본계정 ' })
    expect([main.label, main.representativeName, main.customName, main.defaultLabel]).toEqual([
      '본계정',
      '본계정',
      '본계정',
      'main-aurora 외 1'
    ])
    expect([side.label, side.customName]).toEqual(['side-elysium', ''])
  })

  it('캐릭터와 기록을 캐릭터의 지금 메이플 ID로 거른다 (기록의 월드와 상관없이, ID를 모르는 기록은 뺀다)', () => {
    expect(scopeCharacters(ID_CHARACTERS, MAIN).map((c) => c.id)).toEqual([
      'main-aurora',
      'main-elysium'
    ])
    const entries = [
      { characterId: 'main-aurora' },
      { characterId: 'main-elysium', worldName: '엘리시움' },
      { characterId: 'side-elysium', worldName: '엘리시움' },
      { characterId: 'manual' },
      {}
    ]
    expect(scopeRecords(entries, MAIN, idResolve)).toEqual(entries.slice(0, 2))
    expect(scopeRecords(entries, SIDE, idResolve)).toEqual([entries[2]])
    // 월드 보기는 그대로 월드로 거른다
    expect(scopeRecords(entries, '엘리시움', idResolve)).toEqual(entries.slice(1, 4))
  })

  it('결산 기록은 메이플 ID로 나누고, 지워진 캐릭터는 처치 기록에 남은 메이플 ID를 쓴다', () => {
    const bossIncomes = [
      { ...clear('main-aurora', KARING_HARD, '오로라'), mapleIdGroup: 'm:main' },
      { ...clear('deleted', LIMBO_HARD, '루나'), mapleIdGroup: 'm:main' },
      { ...clear('side-elysium', KARING_HARD, '엘리시움'), mapleIdGroup: 'm:side' }
    ]
    const record: WeeklyIncomeRecord = {
      id: 'week',
      weekKey: PAST_WEEK,
      weekEnd: NOW,
      crystalIncome: price(KARING_HARD) * 2 + price(LIMBO_HARD),
      weeklyBossIncome: price(KARING_HARD) * 2 + price(LIMBO_HARD),
      monthlyBossIncome: 0,
      bossIncomes,
      dropIncome: 0,
      characterIncomes: bossIncomes.map((bossIncome) => ({
        characterId: bossIncome.characterId,
        characterName: bossIncome.characterName,
        crystalIncome: bossIncome.income
      }))
    }
    const main = scopeWeeklyRecord(record, MAIN, idResolve, [])
    expect(main.crystalIncome).toBe(price(KARING_HARD) + price(LIMBO_HARD))
    expect(main.characterIncomes.map((income) => income.characterId)).toEqual([
      'main-aurora',
      'deleted'
    ])
    const side = scopeWeeklyRecord(record, SIDE, idResolve, [])
    expect(side.crystalIncome).toBe(price(KARING_HARD))
    expect(main.crystalIncome + side.crystalIncome).toBe(record.crystalIncome)
  })

  it('보기 단추의 소계는 메이플 ID 보기 값도 같은 계산으로 낸다', () => {
    const [main, side] = summarizeWeekIncomeByWorld({
      worlds: [MAIN, SIDE],
      characters: ID_CHARACTERS,
      records: [],
      items: [],
      ledgerEntries: [],
      bossMap: BOSS_MAP
    })
    expect([main.world, side.world]).toEqual([MAIN, SIDE])
    expect(main.crystal).toBe(price(KARING_HARD) + price(LIMBO_HARD))
    expect(side.crystal).toBe(price(KARING_HARD))
  })
})

describe('리프한 주와 지난 월드', () => {
  const BEFORE_LEAP = '2026-10-16T03:00:00.000Z'
  const LEAP_AT = '2026-10-17T03:00:00.000Z'
  const AFTER_LEAP = '2026-10-17T06:00:00.000Z'
  const bossEntry = (key: string, clearedAt: string): CharacterBossEntry => ({
    bossKey: key,
    partySize: 1,
    isCleared: true,
    clearedAt,
    clearState: 'cleared'
  })
  const LEAPED: Character = {
    ...character('leaped', '엘리시움', [
      bossEntry(KARING_HARD, BEFORE_LEAP),
      bossEntry(LIMBO_HARD, AFTER_LEAP)
    ]),
    previousWorlds: [{ worldName: '챌린저스', until: LEAP_AT }]
  }

  it('지금 캐릭터가 없고 기록에만 남은 월드를 모은다', () => {
    const history = [
      { bossIncomes: [{ worldName: '챌린저스2' }], dropItems: [{ worldName: '루나' }] }
    ] as unknown as WeeklyIncomeRecord[]
    expect(
      listPastWorlds(
        [LEAPED, character('sub', '스카니아')],
        [[{ worldName: '스카니아' }, {}, { worldName: '크로아' }], [{ worldName: '크로아' }]],
        history
      )
    ).toEqual(['챌린저스', '크로아', '챌린저스2', '루나'])
    expect(listPastWorlds(CHARACTERS, [[{ worldName: '오로라' }]], [])).toEqual([])
  })

  it('이번 주 소계는 리프 전 처치를 지난 월드로 센다', () => {
    const incomes = summarizeWeekIncomeByWorld({
      worlds: ['엘리시움', '챌린저스'],
      characters: [LEAPED],
      records: [],
      items: [],
      ledgerEntries: [],
      bossMap: BOSS_MAP
    })
    expect(incomes.map((income) => income.crystal)).toEqual([price(LIMBO_HARD), price(KARING_HARD)])
  })

  it('결산의 주간 12개 한도는 두 월드를 합쳐 적용한 뒤 나눈다', () => {
    const top13 = [...BOSS_MAP.entries()]
      .filter(([, template]) => template.resetType === 'weekly')
      .sort(([, a], [, b]) => b.price - a.price)
      .slice(0, 13)
      .map(([key]) => key)
    const sum = (keys: string[]): number => keys.reduce((total, key) => total + price(key), 0)
    const record: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: IN_PAST_WEEK,
      crystalIncome: sum(top13.slice(0, 12)),
      dropIncome: 0,
      characterIncomes: [],
      bossIncomes: top13.map((key, index) => clear('leaped', key, index < 6 ? '챌린저스' : '루나'))
    }
    const scoped = scopeWeeklyRecord(record, '루나', createWorldResolver([]), [])
    expect(scoped.bossIncomes).toHaveLength(7)
    expect(scoped.crystalIncome).toBe(sum(top13.slice(6, 12)))
  })

  it('다른 월드 캐릭터가 이미 받은 시즌 보스 보상은 월드 보기에서도 0이다 (명의당 주 1회)', () => {
    const key = bossKey('힐데', '하드')
    const seasonal = (id: string, worldName: string): Character =>
      character(id, worldName, [bossEntry(key, BEFORE_LEAP)])
    const bossMap = new Map(BOSS_MAP)
    bossMap.set(key, { ...BOSS_MAP.get(key)!, price: 100 })
    const characters = [seasonal('a', '루나'), seasonal('b', '스카니아')]
    const incomeOf = (world: string): number[] =>
      collectScopedWeekClears(characters, world, bossMap, THIS_WEEK).map((item) => item.income)
    expect(incomeOf(ALL_WORLDS)).toEqual([100, 0])
    expect(incomeOf('루나')).toEqual([100])
    expect(incomeOf('스카니아')).toEqual([0])
  })

  it('한 캐릭터가 두 월드에서 잡은 결산은 월드마다 그 몫만 남긴다', () => {
    const bossIncomes = [
      { ...clear('leaped', KARING_HARD, '챌린저스'), clearedAt: '2026-10-09T03:00:00.000Z' },
      clear('leaped', LIMBO_HARD, '엘리시움')
    ]
    const total = price(KARING_HARD) + price(LIMBO_HARD)
    const record: WeeklyIncomeRecord = {
      id: PAST_WEEK,
      weekKey: PAST_WEEK,
      weekEnd: IN_PAST_WEEK,
      crystalIncome: total,
      weeklyBossIncome: total,
      monthlyBossIncome: 0,
      dropIncome: 0,
      ledgerNet: 0,
      characterIncomes: [
        {
          characterId: 'leaped',
          characterName: 'leaped',
          crystalIncome: total,
          weeklyBossIncome: total
        }
      ],
      bossIncomes
    }
    const scopedResolve = createWorldResolver([LEAPED])
    for (const [world, key] of [
      ['챌린저스', KARING_HARD],
      ['엘리시움', LIMBO_HARD]
    ]) {
      const scoped = scopeWeeklyRecord(record, world, scopedResolve, [])
      expect(scoped.crystalIncome).toBe(price(key))
      expect(scoped.bossIncomes?.map((income) => income.bossKey)).toEqual([key])
      expect(scoped.characterIncomes).toMatchObject([
        { characterId: 'leaped', crystalIncome: price(key), weeklyBossIncome: price(key) }
      ])
    }
    expect(latestWorldByCharacter(bossIncomes)).toEqual(new Map([['leaped', '엘리시움']]))
  })
})
