import { describe, expect, it } from 'vitest'
import type { WeeklyIncomeBossIncome, WeeklyIncomeRecord } from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import { removeManualLockIncome, removeManualLockIncomeFromHistory } from './historyMigrations'
import { summarizeBossIncomes } from './weeklyReset'

const WEEK_KEY = '2026-10-01'
const IN_WEEK = '2026-10-03T12:00:00.000Z' // 10/3(토) 21:00 KST
const MANUAL_LOCK = '2026-09-30T15:00:00.000Z#locked' // 10월 수동 잠금

const BLACK_MAGE_HARD = bossKey('검은 마법사', '하드')
const BLACK_MAGE_EXTREME = bossKey('검은 마법사', '익스트림')
const TOP_12_WEEKLY = [...BOSS_MAP.entries()]
  .filter(([, template]) => template.resetType === 'weekly')
  .sort(([, a], [, b]) => b.price - a.price)
  .slice(0, 12)
  .map(([key]) => key)

function priceOf(key: string): number {
  return BOSS_MAP.get(key)!.price
}

function sumPrices(keys: string[]): number {
  return keys.reduce((sum, key) => sum + priceOf(key), 0)
}

function bossIncome(characterId: string, key: string, clearedAt: string): WeeklyIncomeBossIncome {
  const template = BOSS_MAP.get(key)!
  return {
    characterId,
    characterName: characterId,
    bossKey: key,
    resetType: template.resetType,
    clearedAt,
    income: template.price,
    partySize: 1
  }
}

// 버그가 있던 버전처럼 수동 잠금까지 수익으로 계산한 결산
function legacyRecord(bossIncomes: WeeklyIncomeBossIncome[]): WeeklyIncomeRecord {
  const summary = summarizeBossIncomes(bossIncomes)
  return {
    id: 'record',
    weekKey: WEEK_KEY,
    weekEnd: '2026-10-07T15:00:00.000Z',
    crystalIncome: summary.totalCrystalIncome,
    weeklyBossIncome: summary.totalWeeklyBossIncome,
    monthlyBossIncome: summary.totalMonthlyBossIncome,
    bossIncomes,
    dropIncome: 0,
    ledgerNet: 0,
    characterIncomes: summary.characterIncomes
  }
}

describe('removeManualLockIncome', () => {
  it('수동 잠금 월간 수익을 결산 합계와 캐릭터 수익에서 뺀다', () => {
    const record = legacyRecord([
      bossIncome('a', TOP_12_WEEKLY[0], IN_WEEK),
      bossIncome('a', BLACK_MAGE_HARD, MANUAL_LOCK),
      bossIncome('b', TOP_12_WEEKLY[1], IN_WEEK)
    ])

    const fixed = removeManualLockIncome(record)

    expect(fixed.crystalIncome).toBe(sumPrices(TOP_12_WEEKLY.slice(0, 2)))
    expect(fixed.monthlyBossIncome).toBe(0)
    expect(fixed.bossIncomes).toHaveLength(2)
    expect(fixed.characterIncomes.find((ci) => ci.characterId === 'a')).toMatchObject({
      crystalIncome: priceOf(TOP_12_WEEKLY[0]),
      monthlyBossIncome: 0
    })
  })

  it('90개 한도로 밀려났던 주간 결정이 다시 들어온다', () => {
    const bossIncomes = Array.from({ length: 8 }, (_, index) =>
      TOP_12_WEEKLY.map((key) => bossIncome(`char-${index}`, key, IN_WEEK))
    ).flat()
    bossIncomes.push(bossIncome('char-0', BLACK_MAGE_EXTREME, MANUAL_LOCK))
    const record = legacyRecord(bossIncomes)
    const cheapest = priceOf(TOP_12_WEEKLY[11])

    // 버그 버전: 검은 마법사(익스트림)가 가장 싼 주간 결정 하나를 밀어냈다
    expect(record.crystalIncome).toBe(
      8 * sumPrices(TOP_12_WEEKLY) - 7 * cheapest + priceOf(BLACK_MAGE_EXTREME)
    )

    const fixed = removeManualLockIncome(record)

    expect(fixed.crystalIncome).toBe(8 * sumPrices(TOP_12_WEEKLY) - 6 * cheapest)
    expect(fixed.weeklyBossIncome).toBe(8 * sumPrices(TOP_12_WEEKLY) - 6 * cheapest)
    expect(fixed.monthlyBossIncome).toBe(0)
  })

  it('자동 잠금(실제 클리어 시각 + #locked)과 처치 기록이 없는 결산은 그대로 둔다', () => {
    const autoLocked = legacyRecord([bossIncome('a', BLACK_MAGE_HARD, `${IN_WEEK}#locked`)])
    const withoutBossIncomes: WeeklyIncomeRecord = { ...autoLocked, bossIncomes: undefined }

    expect(removeManualLockIncome(autoLocked)).toBe(autoLocked)
    expect(removeManualLockIncome(withoutBossIncomes)).toBe(withoutBossIncomes)
  })

  it('여러 번 실행해도 결과가 같다', () => {
    const record = legacyRecord([
      bossIncome('a', TOP_12_WEEKLY[0], IN_WEEK),
      bossIncome('a', BLACK_MAGE_HARD, MANUAL_LOCK)
    ])

    const fixed = removeManualLockIncome(record)

    expect(removeManualLockIncome(fixed)).toBe(fixed)
  })
})

describe('removeManualLockIncomeFromHistory', () => {
  it('바뀐 주차만 알려 주고, 바뀐 것이 없으면 같은 배열을 돌려준다', () => {
    const clean = legacyRecord([bossIncome('a', TOP_12_WEEKLY[0], IN_WEEK)])
    const buggy = {
      ...legacyRecord([bossIncome('a', BLACK_MAGE_HARD, MANUAL_LOCK)]),
      weekKey: '2026-10-08'
    }

    const result = removeManualLockIncomeFromHistory([clean, buggy])
    expect(result.changedWeekKeys).toEqual(['2026-10-08'])
    expect(result.history[0]).toBe(clean)

    const untouched = [clean]
    expect(removeManualLockIncomeFromHistory(untouched).history).toBe(untouched)
  })
})
