import { describe, expect, it } from 'vitest'
import { toWeekKey, WEEK_MS } from '@shared/kstTime'
import { BOSS_MAP } from '@shared/bossRegistry'
import {
  buildCrystalLimitScenarioCharacters,
  buildMapleIdLimitScenarioCharacters,
  MAPLE_ID_SCENARIO_TIME,
  buildSampleData,
  findMidWeekMonthBoundary,
  isSampleId
} from './devSampleData'
import {
  calcAccountIncome,
  calcExpectedAccountIncomeBreakdown,
  calcExpectedIncomeByCharacter,
  crystalLimitGroupLabel
} from './crystalOptimizer'
import { getClearBarState, getWeeklyClearProgress } from './dashboard'
import { getEntryClearState } from './resetTracker'

const NOW = new Date('2026-09-29T03:00:00.000Z') // 2026-09-29 12:00 KST (화)
const characters = [
  { id: 'a', name: '캐릭A' },
  { id: 'b', name: '캐릭B' }
]
const dropItems = [
  { id: 'item-1', name: '아이템', price: 500_000_000 },
  { id: 'item-0', name: '시세 없음', price: 0 }
]

describe('개발용 샘플 데이터', () => {
  const data = buildSampleData({ now: NOW, characters, dropItems, existingWeekKeys: [] })

  it('이번 주 이전 52주의 주간 결산을 오래된 순으로 만든다', () => {
    expect(data.incomeHistory).toHaveLength(52)
    const keys = data.incomeHistory.map((record) => record.weekKey)
    expect(keys).toEqual([...keys].sort())
    const currentWeekKey = toWeekKey(NOW)
    expect(keys).not.toContain(currentWeekKey)
    expect(keys[keys.length - 1]).toBe(toWeekKey(new Date(NOW.getTime() - WEEK_MS)))
  })

  it('모든 기록의 id는 sample- 로 시작한다', () => {
    const ids = [
      ...data.incomeHistory.map((record) => record.id),
      ...data.ledgerEntries.map((entry) => entry.id),
      ...data.potionSessionEntries.map((entry) => entry.id)
    ]
    expect(ids.every(isSampleId)).toBe(true)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('주간 결산 합계가 캐릭터별 수익·드롭·가계부와 맞는다', () => {
    for (const record of data.incomeHistory) {
      expect(record.crystalIncome).toBe(
        record.characterIncomes.reduce((sum, income) => sum + income.crystalIncome, 0)
      )
      expect(record.dropIncome).toBe(
        (record.dropItems ?? []).reduce((sum, item) => sum + item.totalPrice, 0)
      )
      expect(record.dropItems?.every((item) => item.dropItemId === 'item-1')).toBe(true)
      const weekLedger = data.ledgerEntries.filter((entry) =>
        entry.id.includes(`ledger-${record.weekKey}-`)
      )
      expect(record.ledgerNet).toBe(
        weekLedger.reduce((sum, e) => sum + (e.type === 'income' ? e.amount : -e.amount), 0)
      )
    }
  })

  it('사냥 기록은 최근 12주에만, 기존 캐릭터로 만든다', () => {
    expect(data.potionSessionEntries.length).toBeGreaterThan(0)
    const oldest = Math.min(...data.potionSessionEntries.map((e) => Date.parse(e.date)))
    expect(NOW.getTime() - oldest).toBeLessThanOrEqual(13 * WEEK_MS)
    expect(
      data.potionSessionEntries.every((e) => e.characterId === 'a' || e.characterId === 'b')
    ).toBe(true)
  })

  it('이미 결산이 있는 주는 건너뛰고, 같은 seed면 같은 결과다', () => {
    const lastWeek = toWeekKey(new Date(NOW.getTime() - WEEK_MS))
    const skipped = buildSampleData({
      now: NOW,
      characters,
      dropItems,
      existingWeekKeys: [lastWeek]
    })
    expect(skipped.incomeHistory.map((r) => r.weekKey)).not.toContain(lastWeek)
    expect(skipped.incomeHistory).toHaveLength(51)
    expect(buildSampleData({ now: NOW, characters, dropItems, existingWeekKeys: [] })).toEqual(data)
  })

  it('가계부 순이익·손실 주가 섞이고, 총수익까지 마이너스인 주도 있다', () => {
    const ledgerNets = data.incomeHistory.map((record) => record.ledgerNet ?? 0)
    const gainWeeks = ledgerNets.filter((net) => net > 0).length
    const lossWeeks = ledgerNets.filter((net) => net < 0).length
    expect(gainWeeks).toBeGreaterThanOrEqual(15)
    expect(lossWeeks).toBeGreaterThanOrEqual(10)
    const netNegativeWeeks = data.incomeHistory.filter(
      (record) => record.crystalIncome + record.dropIncome + (record.ledgerNet ?? 0) < 0
    )
    expect(netNegativeWeeks.length).toBeGreaterThanOrEqual(3)
    // 대부분은 여전히 순수익인 주다
    expect(netNegativeWeeks.length).toBeLessThan(data.incomeHistory.length / 2)
  })

  it('캐릭터가 없으면 샘플 캐릭터로 채운다', () => {
    const noChars = buildSampleData({
      now: NOW,
      characters: [],
      dropItems: [],
      existingWeekKeys: []
    })
    expect(noChars.incomeHistory[0].characterIncomes[0].characterName).toBe('샘플 캐릭터')
  })
})

describe('월 경계 월간 보스 시나리오 시각', () => {
  it('1일이 목요일인 달(2026-10)은 주간 초기화와 겹쳐 건너뛰고 다음 달로 잡는다', () => {
    const times = findMidWeekMonthBoundary(new Date('2026-09-30T03:00:00.000Z'))
    expect(times).toEqual({
      monthKey: '2026-11',
      beforeResetIso: '2026-10-31T14:55:00.000Z', // 10/31 23:55 KST
      afterResetIso: '2026-10-31T15:05:00.000Z' // 11/1 00:05 KST
    })
    // 두 처치가 같은 주(10/29 목 시작)에 있다
    expect(toWeekKey(new Date(times.beforeResetIso))).toBe(toWeekKey(new Date(times.afterResetIso)))
  })

  it('연말에는 다음 해 1월로 넘어간다', () => {
    // 2026-12-15 → 2027-01-01은 금요일
    const times = findMidWeekMonthBoundary(new Date('2026-12-15T03:00:00.000Z'))
    expect(times.monthKey).toBe('2027-01')
    expect(times.beforeResetIso).toBe('2026-12-31T14:55:00.000Z')
  })
})

describe('결정 한도 초과 대시보드 시나리오', () => {
  // 예상 수익·잠금 판정이 실제 현재 시각(getNow)을 쓰므로 시나리오도 지금 시각으로 만든다
  const now = new Date()
  const characters = buildCrystalLimitScenarioCharacters(now)

  it('같은 월드 샘플 캐릭터 8명을 만든다', () => {
    expect(characters).toHaveLength(8)
    expect(characters.every((c) => isSampleId(c.id) && c.worldName === '스카니아')).toBe(true)
  })

  it('월드 90개를 넘고, 실현 수익이 예상 수익과 같아 클리어 바가 완료로 채워진다', () => {
    const income = calcAccountIncome(characters, BOSS_MAP, now)
    const expected = calcExpectedAccountIncomeBreakdown(characters, BOSS_MAP)
    expect(income.crystalLimitGroups[0].crystalCount).toBeGreaterThan(90)
    expect(income.characters.some((c) => c.excludedByWorldLimit > 0)).toBe(true)
    expect(income.totalOptimalIncome).toBe(expected.totalIncome)

    const monthlyStates = characters
      .flatMap((c) => c.bosses)
      .filter((entry) => BOSS_MAP.get(entry.bossKey)?.resetType === 'monthly')
      .map((entry) => getEntryClearState(entry, 'monthly', now))
    expect(monthlyStates).toEqual(['cleared', 'locked'])

    const dailyClears = characters
      .flatMap((c) => c.bosses)
      .reduce((sum, entry) => sum + (entry.weeklyDailyClearedDates?.length ?? 0), 0)
    const clear = getWeeklyClearProgress({
      weeklySelectedBosses: 8 * 13,
      weeklyClearedBosses: 8 * 12,
      monthlySelectedBosses: 2,
      monthlyClearedBosses: 1,
      monthlyLockedBosses: 1,
      dailySelectedBosses: 16,
      weeklyDailyClearedTotalCount: dailyClears
    })
    expect(clear.done).toBeLessThan(clear.total)
    expect(
      getClearBarState(clear, income.totalOptimalIncome, expected.totalIncome).incomeComplete
    ).toBe(true)
  })
})

describe('메이플 ID 결정 한도 시나리오', () => {
  const now = new Date(MAPLE_ID_SCENARIO_TIME)
  const characters = buildMapleIdLimitScenarioCharacters(now)
  const cheapest = [...BOSS_MAP.entries()]
    .filter(([, template]) => template.resetType === 'weekly')
    .sort(([, a], [, b]) => b.price - a.price)
    .map(([key]) => key)[11]
  const idOf = (name: string): string => characters.find((c) => c.name === name)!.id

  it('바뀐 규칙이 적용되는 첫 주차이고, 모든 캐릭터는 샘플 id', () => {
    expect(toWeekKey(now)).toBe('2026-11-19')
    expect(characters.every((character) => isSampleId(character.id))).toBe(true)
  })

  it('본 ID 일반 월드·본 ID 챌린저스·부 ID가 각각 한 줄이고 대표 캐릭터 이름으로 부른다', () => {
    const income = calcAccountIncome(characters, BOSS_MAP, now)
    expect(
      income.crystalLimitGroups.map((group) => [
        crystalLimitGroupLabel(group),
        group.worldNames,
        group.crystalCount
      ])
    ).toEqual([
      ['본ID스카1 외 7', ['스카니아', '루나'], 93],
      ['본ID챌섭', ['챌린저스'], 12],
      ['부ID엘리', ['엘리시움'], 12]
    ])
  })

  it('실현은 3개 초과로 잡은 보스(루나 1~3)에, 예상은 6개 초과로 안 잡은 보스(루나 4~6)에도 표시된다', () => {
    const income = calcAccountIncome(characters, BOSS_MAP, now)
    const realized = income.characters
      .filter((c) => c.limitExcludedBossKeys.length > 0)
      .map((c) => [c.characterName, c.limitExcludedBossKeys])
    expect(realized).toEqual([
      ['본ID루나1', [cheapest]],
      ['본ID루나2', [cheapest]],
      ['본ID루나3', [cheapest]]
    ])
    const expected = calcExpectedIncomeByCharacter(characters, BOSS_MAP, now)
    for (const name of ['본ID루나4', '본ID루나5', '본ID루나6']) {
      expect(expected.get(idOf(name))?.limitExcludedBossKeys).toEqual([cheapest])
    }
    expect(expected.get(idOf('본ID스카1'))?.limitExcludedBossKeys).toBeUndefined()
  })

  it('월드 보기(루나)에서 게이지는 본 ID 전체 93개 중 루나 69개', () => {
    const luna = characters.filter((c) => c.worldName === '루나')
    const [group] = calcAccountIncome(luna, BOSS_MAP, now, characters).crystalLimitGroups
    expect([group.crystalCount, group.scopedCrystalCount]).toEqual([93, 69])
  })
})
