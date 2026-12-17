import { describe, expect, it } from 'vitest'
import { ALL_BOSSES, bossKey } from './bossRegistry'
import { totalXpForLevel } from './attendance'
import type { WeeklyIncomeBossIncome } from './types'
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_CATEGORIES,
  ITEM_COLLECTIONS,
  STAT_UNITS,
  achievementProgress,
  achievementRatio,
  applyAchievementUnlocks,
  canSelectTitle,
  collectAchievementStats,
  findAchievement,
  mesoLabel,
  newlyMetAchievementIds,
  parseAchievementUnlocks,
  type AchievementSources
} from './achievements'

const EMPTY_SOURCES: AchievementSources = {
  attendanceDays: 0,
  bestStreak: 0,
  questFullDays: 0,
  questCompleted: 0,
  accountLevel: 1,
  characters: [],
  incomeHistory: [],
  dropRecords: [],
  dropItems: [],
  ledgerEntries: [],
  potionSessionEntries: []
}

const NOW = '2026-10-27T03:00:00.000Z'
const EOK = 1_0000_0000

function bossIncome(key: string, partySize?: number): WeeklyIncomeBossIncome {
  return {
    characterId: 'c1',
    characterName: '본캐',
    bossKey: key,
    resetType: 'weekly' as const,
    clearedAt: NOW,
    income: 1,
    partySize
  }
}

describe('업적 정의', () => {
  it('id가 겹치지 않고, 모든 업적이 알려진 분야에 속하며 경험치가 있다', () => {
    const ids = ACHIEVEMENTS.map((achievement) => achievement.id)
    expect(new Set(ids).size).toBe(ids.length)
    const categories = new Set(ACHIEVEMENT_CATEGORIES.map((category) => category.id))
    for (const achievement of ACHIEVEMENTS) {
      expect(categories.has(achievement.category)).toBe(true)
      expect(achievement.xp).toBeGreaterThan(0)
      expect(achievement.group).not.toBe('')
    }
  })

  it('분야마다 업적이 있고, 보스·아이템·수익 업적이 많다', () => {
    const count = (id: string): number => ACHIEVEMENTS.filter((a) => a.category === id).length
    for (const category of ACHIEVEMENT_CATEGORIES) expect(count(category.id)).toBeGreaterThan(10)
    expect(count('boss')).toBeGreaterThan(100)
    expect(count('item')).toBeGreaterThan(50)
    expect(count('income')).toBeGreaterThan(30)
  })

  it('보스 데이터의 모든 보스·난이도에 도감 업적이 있다', () => {
    for (const boss of ALL_BOSSES) {
      const achievement = findAchievement(`boss-${bossKey(boss.name, boss.difficulty)}`)
      expect(achievement?.goal).toEqual({
        kind: 'boss',
        bossKey: bossKey(boss.name, boss.difficulty)
      })
      expect(achievement?.group).toBe(boss.name)
    }
  })

  it('같은 기록의 단계 업적은 목표가 올라가고, 난이도 완전 정복 목표는 보스 데이터와 같다', () => {
    const steps = ACHIEVEMENTS.filter(
      (a) => a.goal.kind === 'count' && a.goal.stat === 'bestStreak'
    ).map((a) => (a.goal.kind === 'count' ? a.goal.target : 0))
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    const extremeAll = findAchievement('boss-extreme-all')!
    expect(extremeAll.goal).toEqual({
      kind: 'count',
      stat: 'regularExtremeBossKinds',
      target: ALL_BOSSES.filter(
        (boss) => boss.difficulty === '익스트림' && boss.resetType !== 'seasonal'
      ).length
    })
  })

  it('시즌 보스 익스트림은 익스트림 처치에는 세고 완전 정복에는 세지 않는다', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      incomeHistory: [
        {
          crystalIncome: 0,
          dropIncome: 0,
          bossIncomes: [bossIncome('스우__익스트림', 1), bossIncome('힐데__익스트림', 1)]
        }
      ]
    })
    expect(stats).toMatchObject({ extremeBossKinds: 2, regularExtremeBossKinds: 1 })
  })

  it('모든 숫자 기록에 단위가 있고, 수집 세트 목표는 세트 크기를 넘지 않는다', () => {
    for (const achievement of ACHIEVEMENTS) {
      const { goal } = achievement
      if (goal.kind === 'count') expect(STAT_UNITS[goal.stat]).toBeTruthy()
      if (goal.kind === 'collection') {
        const collection = ITEM_COLLECTIONS.find((c) => c.id === goal.collectionId)!
        expect(goal.target).toBeLessThanOrEqual(collection.items.length)
      }
    }
  })

  it('이색·재미 분야와 히든 업적이 정의되어 있고, 모든 히든 업적에 힌트가 있다', () => {
    const funList = ACHIEVEMENTS.filter((a) => a.category === 'fun')
    const secrets = ACHIEVEMENTS.filter((a) => a.secret)
    expect(funList.length).toBeGreaterThanOrEqual(40)
    expect(secrets.length).toBeGreaterThanOrEqual(10)
    for (const secret of secrets) {
      expect(secret.hint?.trim()).toBeTruthy()
    }
  })

  it('경험치를 모두 합쳐도 Lv42까지 필요한 경험치를 넘지 않는다', () => {
    const total = ACHIEVEMENTS.reduce((sum, achievement) => sum + achievement.xp, 0)
    expect(total).toBeLessThanOrEqual(totalXpForLevel(42))
  })

  it('메소 문구는 상위 단위로 올려 적는다', () => {
    expect(mesoLabel(5000_0000)).toBe('5,000만')
    expect(mesoLabel(EOK)).toBe('1억')
    expect(mesoLabel(1000 * EOK)).toBe('1,000억')
    expect(mesoLabel(10000 * EOK)).toBe('1조')
    expect(mesoLabel(15000 * EOK)).toBe('1조 5,000억')
  })
})

describe('기록에서 통계 모으기', () => {
  it('보스: 결산 기록과 지금 클리어(잠금 포함)를 합쳐 난이도·솔로·횟수를 센다', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      characters: [
        {
          level: 285,
          worldName: '스카니아',
          bosses: [
            { bossKey: '카링__노멀', clearState: 'cleared', partySize: 1 },
            { bossKey: '검은 마법사__하드', clearState: 'locked', partySize: 6 },
            { bossKey: '감시자 칼로스__노멀', clearState: 'pending', partySize: 1 }
          ]
        }
      ],
      incomeHistory: [
        {
          crystalIncome: 6 * EOK,
          dropIncome: 2 * EOK,
          bossIncomes: [bossIncome('선택받은 세렌__하드', 1), bossIncome('카링__노멀', 1)]
        },
        {
          crystalIncome: 9 * EOK,
          dropIncome: 0,
          bossIncomes: [
            bossIncome('스우__익스트림', 2),
            bossIncome('자쿰__카오스'),
            bossIncome('자쿰__카오스')
          ]
        }
      ]
    })
    expect(stats).toMatchObject({
      settledBossClears: 5,
      bestWeekBossClears: 3,
      bossKinds: 5,
      bossKeyKinds: 5,
      normalBossKinds: 1,
      hardBossKinds: 2,
      chaosBossKinds: 1,
      extremeBossKinds: 1,
      soloBossKinds: 2,
      soloHardBossKinds: 1,
      settledWeeks: 2,
      totalCrystalIncome: 15 * EOK,
      bestWeekCrystalIncome: 9 * EOK,
      totalDropIncome: 2 * EOK,
      totalSettledIncome: 17 * EOK,
      bestWeekSettledIncome: 9 * EOK
    })
    expect(stats.defeatedBossKeys.sort()).toEqual(
      [
        '검은 마법사__하드',
        '선택받은 세렌__하드',
        '스우__익스트림',
        '자쿰__카오스',
        '카링__노멀'
      ].sort()
    )
  })

  it('분배받은 드롭은 내 판매 횟수에 세지 않는다', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      dropRecords: [
        {
          dropItemId: 'd2',
          quantity: 1,
          salePrice: 30 * EOK,
          distributions: [{ settled: false, direction: 'receive' }]
        },
        { dropItemId: 'd2', quantity: 1, salePrice: 30 * EOK }
      ]
    })
    expect(stats).toMatchObject({ dropCount: 2, soldDropCount: 1 })
  })

  it('아이템: 개수·종류·이름·1개 최고 가격·판매·사용을 센다 (보관함 판매는 획득에서 뺀다)', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      dropItems: [{ id: 'd2', name: '창세의 뱃지' }],
      incomeHistory: [
        {
          crystalIncome: 0,
          dropIncome: 0,
          dropItems: [
            {
              dropItemId: 'd1',
              dropItemName: '미트라의 분노 선택 상자',
              characterId: 'c1',
              quantity: 2,
              // 2인 파티 몫 → 1개 가격 10억
              totalPrice: 10 * EOK,
              partySize: 2
            },
            {
              dropItemId: 'd3',
              dropItemName: '고통의 근원',
              characterId: 'c1',
              quantity: 1,
              totalPrice: 0,
              salePrice: 40 * EOK,
              storage: 'pastSale'
            }
          ]
        }
      ],
      dropRecords: [
        { dropItemId: 'd2', quantity: 1, snapshotPrice: 30 * EOK },
        { dropItemId: 'd4', dropItemName: '생명의 연마석', quantity: 3, storage: 'used' },
        { dropItemId: 'd5', quantity: -1 }
      ]
    })
    expect(stats).toMatchObject({
      dropCount: 6,
      dropKinds: 3,
      bestDropPrice: 40 * EOK,
      soldDropCount: 1,
      usedDropCount: 3
    })
    expect(stats.acquiredItemNames.sort()).toEqual(
      ['미트라의 분노 선택 상자', '생명의 연마석', '창세의 뱃지'].sort()
    )
  })

  it('가계부·사냥·캐릭터를 센다', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      questCompleted: 12,
      characters: [
        { level: 291, worldName: '스카니아', bosses: [] },
        { level: 262, worldName: '엘리시움', bosses: [] },
        { level: null, worldName: null, bosses: [] }
      ],
      ledgerEntries: [
        { type: 'income', amount: 12 * EOK },
        { type: 'income', amount: 3 * EOK },
        { type: 'expense', amount: 50 * EOK }
      ],
      potionSessionEntries: [
        { durationMinutes: 120, mesoEarned: 2 * EOK, solErdaFragmentCount: 40 },
        { durationMinutes: 30, mesoEarned: 5000_0000, solErdaFragmentCount: 5 }
      ]
    })
    expect(stats).toMatchObject({
      questCompleted: 12,
      characterCount: 3,
      maxCharacterLevel: 291,
      level260Characters: 2,
      worldCount: 2,
      ledgerEntryCount: 3,
      ledgerIncomeTotal: 15 * EOK,
      ledgerExpenseTotal: 50 * EOK,
      bestLedgerIncome: 12 * EOK,
      huntingMinutes: 150,
      huntingSessions: 2,
      longestHuntMinutes: 120,
      huntingMeso: 2.5 * EOK,
      bestHuntMeso: 2 * EOK,
      solErdaFragments: 45
    })
  })

  it('이색·재미 통계: 시간대(KST)·보스 에피소드·중복 제거·수동 잠금 제외를 정확히 센다', () => {
    // 2026-10-01(목) 00:30 KST = 2026-09-30T15:30:00.000Z (목요일 오픈런)
    const thuOpenRun = '2026-09-30T15:30:00.000Z'
    // 2026-09-30(수) 23:10 KST = 2026-09-30T14:10:00.000Z (수요일 막차)
    const wedLastMin = '2026-09-30T14:10:00.000Z'
    // 2026-10-02(금) 03:30 KST = 2026-10-01T18:30:00.000Z (새벽 감성)
    const nightOwl = '2026-10-01T18:30:00.000Z'
    // 2026-10-01(목) 00:00 KST 수동 월간 잠금 (실제 처치 시각이 아니므로 시간대·하루 집계에서 제외)
    const manualMonthlyLock = '2026-09-30T15:00:00.000Z#locked'

    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      characters: [
        {
          id: 'c1',
          level: 285,
          worldName: '스카니아',
          className: '아델',
          peakCombatPower: { value: 3.5 * EOK, dateKey: '2026-10-02' },
          bosses: [
            // 결산 기록과 같은 처치(#locked 접미사만 다름) → 중복 집계 금지
            {
              bossKey: '스우__하드',
              clearState: 'locked',
              partySize: 2,
              clearedAt: `${thuOpenRun}#locked`
            },
            // 예전 수동 월간 잠금 → 목요일 0시 오픈런/하루 처치로 세지 않음
            {
              bossKey: '검은 마법사__하드',
              clearState: 'locked',
              partySize: 6,
              clearedAt: manualMonthlyLock
            },
            // 이번 주 신규 처치 (같은 날 2회째)
            {
              bossKey: '데미안__하드',
              clearState: 'cleared',
              partySize: 6,
              clearedAt: '2026-10-01T19:00:00.000Z' // 2026-10-02 04:00 KST
            }
          ]
        },
        {
          id: 'c2',
          level: 270,
          worldName: '스카니아',
          className: '비숍',
          bosses: []
        }
      ],
      incomeHistory: [
        {
          weekKey: '2026-10-01',
          crystalIncome: 0,
          dropIncome: 0,
          bossIncomes: [
            { ...bossIncome('스우__하드', 2), clearedAt: thuOpenRun },
            { ...bossIncome('스우__하드', 2), clearedAt: wedLastMin },
            { ...bossIncome('루시드__하드', 6), clearedAt: nightOwl },
            // 결산된 일간 보스의 합성 시각(목요일 00:00+09:00)은 시간대 업적을 오탐하지 않는다
            {
              ...bossIncome('자쿰__노멀', 1),
              resetType: 'daily',
              clearedAt: '2026-10-01T00:00:00+09:00'
            }
          ]
        }
      ],
      potionSessionEntries: [
        // ISO 시각: 2026-10-02 03:30 KST → 새벽 사냥, 25분(짧은 사냥), 조각 0개(30분 미만이라 0조각 아님)
        { durationMinutes: 25, mesoEarned: 0, solErdaFragmentCount: 0, date: nightOwl },
        // 날짜만 있는 문자열 → 시각 미포함이라 새벽 사냥으로 세지 않음, 45분 0조각 → zeroFragmentHuntCount
        { durationMinutes: 45, mesoEarned: 0, solErdaFragmentCount: 0, date: '2026-10-02' },
        { durationMinutes: 120, mesoEarned: 0, solErdaFragmentCount: 65, date: '2026-10-03' }
      ],
      selectedTitleId: 'attendance-1',
      selectedPillSkinId: 'rare'
    })

    expect(stats).toMatchObject({
      thursdayOpenRunClears: 1,
      wednesdayLastMinuteClears: 1,
      nightOwlBossClears: 2,
      nightHuntSessions: 1,
      duoBossClears: 2,
      fullPartyBossClears: 3, // 루시드(결산) + 데미안(현재) + 검마(수동잠금, partySize=6)
      bestDayBossClears: 2, // 2026-10-02: 루시드(03:30) + 데미안(04:00)
      maxSameBossClears: 2, // 스우__하드 2회 (결산+현재 중복 제거됨)
      shortHuntCount: 1,
      zeroFragmentHuntCount: 1,
      bestHuntFragments: 65,
      uniqueClassCount: 2,
      maxCombatPower: 3.5 * EOK,
      equippedTitleFlag: 1,
      customSkinFlag: 1
    })
  })

  it('이색·재미 통계: 드롭 운빨·파티 정산(보관함 나중 판매 포함)·강화 지출·과소비를 센다', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      dropStorageCount: 7,
      incomeHistory: [
        {
          weekKey: '2026-10-01',
          crystalIncome: 0,
          dropIncome: 0,
          dropItems: [
            {
              dropItemId: 'd1',
              dropItemName: '마력이 깃든 안대',
              characterId: 'c1',
              quantity: 1,
              totalPrice: 20 * EOK
            },
            {
              dropItemId: 'd2',
              dropItemName: '근원의 속삭임',
              characterId: 'c1',
              quantity: 1,
              totalPrice: 50 * EOK,
              splitExcluded: true
            },
            // 보관함 나중 판매(pastSale): 획득 수·주간 칠흑 수엔 안 세지만 완료된 파티 정산은 센다
            {
              dropItemId: 'd3',
              dropItemName: '몽환의 벨트',
              characterId: 'c1',
              quantity: 1,
              totalPrice: 0,
              salePrice: 15 * EOK,
              storage: 'pastSale',
              distributions: [
                {
                  memberName: '파티원1',
                  settled: true
                }
              ]
            }
          ]
        }
      ],
      dropRecords: [
        {
          dropItemId: 'd4',
          dropItemName: '가디언 엔젤 링',
          quantity: 4,
          weekKey: '2026-10-08',
          distributions: [
            {
              settled: false
            }
          ]
        }
      ],
      ledgerEntries: [
        { type: 'income', amount: 10 * EOK, category: '보스 결정' },
        { type: 'expense', amount: 15 * EOK, category: '스타포스 강화' },
        { type: 'expense', amount: 12 * EOK, category: '잠재능력 재설정' },
        { type: 'expense', amount: 3 * EOK, category: '큐브 구매' },
        { type: 'expense', amount: 1 * EOK, category: '장비 구매' },
        { type: 'expense', amount: 1 * EOK, category: '소비 아이템' }
      ]
    })

    expect(stats).toMatchObject({
      soloLootDropCount: 1,
      settledPartyDropCount: 1,
      bestWeekDropCount: 4,
      bestWeekRareDropCount: 2,
      dropStorageCount: 7,
      starforceExpenseTotal: 15 * EOK,
      cubeExpenseTotal: 15 * EOK,
      bestLedgerExpense: 15 * EOK,
      overspendFlag: 1,
      ledgerCategoryKinds: 6
    })

    // 과소비 경계: 수입이 0이거나 지출이 10억 미만이면 0
    expect(
      collectAchievementStats({
        ...EMPTY_SOURCES,
        ledgerEntries: [{ type: 'expense', amount: 50 * EOK, category: '스타포스 강화' }]
      }).overspendFlag
    ).toBe(0)
    expect(
      collectAchievementStats({
        ...EMPTY_SOURCES,
        ledgerEntries: [
          { type: 'income', amount: 1 * EOK },
          { type: 'expense', amount: 9 * EOK }
        ]
      }).overspendFlag
    ).toBe(0)
  })

  it('조건을 채운 업적 가운데 아직 달성으로 남기지 않은 것만 찾는다', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      attendanceDays: 8,
      bestStreak: 7,
      characters: [
        {
          level: 255,
          worldName: null,
          bosses: [{ bossKey: '카링__익스트림', clearState: 'cleared', partySize: 3 }]
        }
      ]
    })
    const ids = newlyMetAchievementIds(stats, {})
    expect(ids).toEqual(
      expect.arrayContaining([
        'streak-3',
        'streak-7',
        'attendance-1',
        'attendance-7',
        'boss-extreme-1',
        'boss-카링__익스트림',
        'characters-1'
      ])
    )
    expect(ids).not.toContain('streak-14')
    expect(ids).not.toContain('level-260')
    expect(newlyMetAchievementIds(stats, { 'streak-3': NOW })).not.toContain('streak-3')
  })

  it('진행도: 숫자는 목표에서 멈추고, 보스·아이템은 1 / 1, 수집 세트는 모은 종류 수', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      bestStreak: 45,
      dropRecords: [
        { dropItemId: 'a', dropItemName: '몽환의 벨트', quantity: 1 },
        { dropItemId: 'b', dropItemName: '저주받은 마도서 선택 상자', quantity: 1 }
      ]
    })
    expect(achievementProgress(findAchievement('streak-30')!, stats)).toEqual({
      current: 30,
      target: 30
    })
    expect(achievementProgress(findAchievement('streak-100')!, stats)).toEqual({
      current: 45,
      target: 100
    })
    expect(achievementProgress(findAchievement('boss-검은 마법사__하드')!, stats)).toEqual({
      current: 0,
      target: 1
    })
    expect(achievementProgress(findAchievement('item-pitch-저주받은 마도서')!, stats)).toEqual({
      current: 1,
      target: 1
    })
    expect(achievementProgress(findAchievement('collection-pitch-3')!, stats)).toEqual({
      current: 2,
      target: 3
    })
  })
})

describe('계정 레벨 업적', () => {
  it('계정 레벨로 단계 업적을 달성하고, 진행도는 Lv로 적는다', () => {
    const stats = collectAchievementStats({ ...EMPTY_SOURCES, accountLevel: 12 })
    const ids = newlyMetAchievementIds(stats, {})
    expect(ids).toEqual(
      expect.arrayContaining(['account-level-2', 'account-level-5', 'account-level-10'])
    )
    expect(ids).not.toContain('account-level-15')
    // 계정 레벨은 0부터 센다 (캐릭터 레벨처럼 앞 단계부터 세지 않는다)
    expect(achievementRatio(findAchievement('account-level-20')!, stats)).toBeCloseTo(0.6)
    expect(findAchievement('account-level-99')?.category).toBe('level')
  })
})

describe('진행 막대 비율', () => {
  it('레벨 업적은 바로 앞 단계부터 세고, 나머지는 목표 대비', () => {
    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      bestStreak: 15,
      characters: [{ level: 287, worldName: null, bosses: [] }]
    })
    expect(achievementRatio(findAchievement('level-290')!, stats)).toBeCloseTo(0.4)
    expect(achievementRatio(findAchievement('level-295')!, stats)).toBe(0)
    expect(achievementRatio(findAchievement('level-285')!, stats)).toBe(1)
    expect(achievementRatio(findAchievement('streak-30')!, stats)).toBe(0.5)
  })
})

describe('달성 기록', () => {
  it('처음 달성한 업적만 기록하고 경험치를 더한다 (모르는 id·이미 달성한 업적은 건너뛴다)', () => {
    const first = applyAchievementUnlocks({}, ['attendance-1', 'streak-7', 'nope'], NOW)
    expect(first.unlocked.map((achievement) => achievement.id)).toEqual([
      'attendance-1',
      'streak-7'
    ])
    expect(first.gainedXp).toBe(
      findAchievement('attendance-1')!.xp + findAchievement('streak-7')!.xp
    )
    expect(first.unlocks).toEqual({ 'attendance-1': NOW, 'streak-7': NOW })

    const again = applyAchievementUnlocks(first.unlocks, ['streak-7'], '2026-10-28T00:00:00.000Z')
    expect(again.unlocked).toEqual([])
    expect(again.gainedXp).toBe(0)
    expect(again.unlocks).toEqual(first.unlocks)
  })

  it('달성한 업적만 칭호로 고를 수 있고, 빈 값은 칭호를 뗀다', () => {
    const unlocks = { 'streak-7': NOW }
    expect(canSelectTitle(unlocks, 'streak-7')).toBe(true)
    expect(canSelectTitle(unlocks, 'streak-30')).toBe(false)
    expect(canSelectTitle(unlocks, 'nope')).toBe(false)
    expect(canSelectTitle(unlocks, '')).toBe(true)
  })

  it('저장 값은 알려진 업적과 올바른 시각만 남긴다', () => {
    expect(parseAchievementUnlocks(null)).toEqual({})
    expect(parseAchievementUnlocks(['streak-7'])).toEqual({})
    expect(
      parseAchievementUnlocks({
        'streak-7': NOW,
        nope: NOW,
        'drop-1': 'yesterday',
        'hunt-time-600': 3
      })
    ).toEqual({ 'streak-7': NOW })
  })

  it('예전 단일 시즌 보스 업적과 처치 기록을 메이린으로 호환하고 카이 도감도 포함한다', () => {
    expect(findAchievement('boss-메이린__하드')?.group).toBe('메이린')
    expect(findAchievement('boss-카이__하드')?.group).toBe('카이')

    const earlier = '2026-10-01T00:00:00.000Z'
    expect(
      parseAchievementUnlocks({
        'boss-시즌 보스__노멀': earlier,
        'boss-시즌 보스__하드': earlier,
        'boss-메이린__하드': NOW
      })
    ).toEqual({
      'boss-메이린__노멀': earlier,
      'boss-메이린__하드': earlier
    })

    const stats = collectAchievementStats({
      ...EMPTY_SOURCES,
      incomeHistory: [
        {
          crystalIncome: 0,
          dropIncome: 0,
          bossIncomes: [bossIncome('시즌 보스__하드', 1)]
        }
      ]
    })
    expect(stats.defeatedBossKeys).toContain('메이린__하드')
    expect(achievementProgress(findAchievement('boss-메이린__하드')!, stats)).toEqual({
      current: 1,
      target: 1
    })
  })
})
