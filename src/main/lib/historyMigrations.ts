import type { WeeklyIncomeBossIncome, WeeklyIncomeRecord } from '@shared/types'
import { isManualMonthlyLock } from '@shared/bossLock'
import { summarizeBossIncomes } from './weeklyReset'

function isManualLockIncome(bossIncome: WeeklyIncomeBossIncome): boolean {
  return bossIncome.resetType === 'monthly' && isManualMonthlyLock(bossIncome.clearedAt)
}

function subtract(value: number, delta: number): number {
  return Math.max(0, value - delta)
}

/**
 * 수동 잠금한 월간 보스가 수익으로 들어간 주간 결산을 바로잡는다 (ARCHITECTURE.md §6.4 #1).
 * 기록이 만들어진 당시 규칙이 지금과 다를 수 있으므로 합계를 새로 계산하지 않고,
 * 수동 잠금 항목이 지금 규칙에서 보태던 몫만 뺀다 (90개 한도로 밀려났던 결정이 다시 들어오는 것까지 반영).
 * 고칠 것이 없으면 같은 객체를 그대로 돌려주므로 여러 번 실행해도 결과가 같다.
 */
export function removeManualLockIncome(record: WeeklyIncomeRecord): WeeklyIncomeRecord {
  const bossIncomes = record.bossIncomes ?? []
  const lockIncomes = bossIncomes.filter(isManualLockIncome)
  if (lockIncomes.length === 0) return record

  const keptIncomes = bossIncomes.filter((bossIncome) => !isManualLockIncome(bossIncome))
  const before = summarizeBossIncomes(bossIncomes)
  const after = summarizeBossIncomes(keptIncomes)

  const lockIncomeByCharacter = new Map<string, number>()
  for (const bossIncome of lockIncomes) {
    lockIncomeByCharacter.set(
      bossIncome.characterId,
      (lockIncomeByCharacter.get(bossIncome.characterId) ?? 0) + bossIncome.income
    )
  }

  const characterIncomes = record.characterIncomes.flatMap((characterIncome) => {
    const lockIncome = lockIncomeByCharacter.get(characterIncome.characterId) ?? 0
    if (lockIncome === 0) return [characterIncome]
    const crystalIncome = subtract(characterIncome.crystalIncome, lockIncome)
    if (crystalIncome <= 0) return []
    return [
      {
        ...characterIncome,
        crystalIncome,
        ...(characterIncome.monthlyBossIncome !== undefined && {
          monthlyBossIncome: subtract(characterIncome.monthlyBossIncome, lockIncome)
        })
      }
    ]
  })

  return {
    ...record,
    crystalIncome: subtract(
      record.crystalIncome,
      before.totalCrystalIncome - after.totalCrystalIncome
    ),
    ...(record.weeklyBossIncome !== undefined && {
      weeklyBossIncome: subtract(
        record.weeklyBossIncome,
        before.totalWeeklyBossIncome - after.totalWeeklyBossIncome
      )
    }),
    ...(record.monthlyBossIncome !== undefined && {
      monthlyBossIncome: subtract(
        record.monthlyBossIncome,
        before.totalMonthlyBossIncome - after.totalMonthlyBossIncome
      )
    }),
    bossIncomes: keptIncomes,
    characterIncomes
  }
}

/** 결산 목록 전체에 적용한다. 바뀐 주차 키를 함께 돌려준다. */
export function removeManualLockIncomeFromHistory(history: WeeklyIncomeRecord[]): {
  history: WeeklyIncomeRecord[]
  changedWeekKeys: string[]
} {
  const changedWeekKeys: string[] = []
  const nextHistory = history.map((record) => {
    const fixed = removeManualLockIncome(record)
    if (fixed !== record) changedWeekKeys.push(record.weekKey)
    return fixed
  })
  return { history: changedWeekKeys.length > 0 ? nextHistory : history, changedWeekKeys }
}
