import type { DropPartyDistribution } from './types'

const nameKey = (name: string): string => name.trim().toLowerCase()

/** 분배받은 기록이면 분배자에게서 받을 몫 (내가 나눠 주는 기록이면 undefined) */
export function getReceivedShare(
  distributions: readonly DropPartyDistribution[] | undefined
): DropPartyDistribution | undefined {
  return distributions?.find((item) => item.direction === 'receive')
}

/**
 * 결산 묶음을 나누는 분배자 값 (내가 나눠 주는 기록이면 빈 문자열, Main 결산·Renderer 공용).
 * 내가 판 것과 분배받은 것, 분배자가 다른 것은 정산을 따로 체크해야 해 한 묶음으로 합치지 않는다
 */
export function receivedFromKey(
  distributions: readonly DropPartyDistribution[] | undefined
): string {
  return nameKey(getReceivedShare(distributions)?.memberName ?? '')
}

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
    (previous ?? []).filter((item) => !item.settled).map((item) => nameKey(item.memberName))
  )
  if (pending.size === 0) return next
  return next.map((item) => {
    if (!item.settled || !pending.has(nameKey(item.memberName))) return item
    const merged = { ...item, settled: false }
    delete merged.settledAt
    return merged
  })
}
