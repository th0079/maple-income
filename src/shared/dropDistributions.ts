import type { DropPartyDistribution } from './types'

/**
 * 같은 결산 묶음으로 합칠 때의 파티원 정산 목록 (Main 결산·Renderer 공용).
 * 금액·배율은 나중 목록을 쓰고, 먼저 있던 목록에 미정산으로 남은 파티원은 정산됐다고 보지 않는다
 */
export function mergeDistributions(
  previous: DropPartyDistribution[] | undefined,
  next: DropPartyDistribution[] | undefined
): DropPartyDistribution[] | undefined {
  if (!next?.length) return previous
  const pending = new Set(
    (previous ?? []).filter((item) => !item.settled).map((item) => item.memberName.trim())
  )
  if (pending.size === 0) return next
  return next.map((item) => {
    if (!item.settled || !pending.has(item.memberName.trim())) return item
    const merged = { ...item, settled: false }
    delete merged.settledAt
    return merged
  })
}
