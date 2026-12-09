import type { ResetType } from '@shared/types'

/** 카드 칸 수가 가장 적은 화면(2칸) — 월간·시즌을 나란히 둘 수 있는 최대 카드 수 */
const NARROWEST_CARD_COLUMNS = 2

/**
 * 보스 묶음을 줄 단위로: 월간·시즌이 둘 다 있고 카드가 합쳐 가장 좁은 화면 칸 수 이하면 한 줄로 묶는다.
 * 넘치면 칸이 모자라 어긋나므로 예전처럼 따로 줄을 쓴다
 */
export function sideBySideSections(
  tabs: readonly ResetType[],
  countOf: (tab: ResetType) => number
): ResetType[][] {
  const fits =
    tabs.includes('monthly') &&
    tabs.includes('seasonal') &&
    countOf('monthly') + countOf('seasonal') <= NARROWEST_CARD_COLUMNS
  if (!fits) return tabs.map((tab) => [tab])
  return tabs
    .filter((tab) => tab !== 'seasonal')
    .map((tab) => (tab === 'monthly' ? ['monthly', 'seasonal'] : [tab]))
}
