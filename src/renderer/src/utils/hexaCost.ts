import type { HexaMatrixResponse } from '@shared/types'

/** 헥사 코어 레벨별 비용 (솔 에르다·솔 에르다 조각) — 헥사 화면과 남은 비용 계산이 함께 쓴다 */

export interface HexaCost {
  erda: number
  frag: number
}

export type HexaCoreTypeKey = 'skill' | 'mastery' | 'enhance' | 'common' | 'other'

export const HEXA_MAX = 30

/** [솔 에르다, 솔 에르다 조각] — index는 올리기 전 레벨 */
type CostTable = [number, number][]

const SKILL_CORE_COST: CostTable = [
  [5, 100],
  [1, 30],
  [1, 35],
  [1, 40],
  [2, 45],
  [2, 50],
  [2, 55],
  [3, 60],
  [3, 65],
  [10, 200],
  [3, 80],
  [3, 90],
  [4, 100],
  [4, 110],
  [4, 120],
  [4, 130],
  [4, 140],
  [4, 150],
  [5, 160],
  [15, 350],
  [5, 170],
  [5, 180],
  [5, 190],
  [5, 200],
  [5, 210],
  [6, 220],
  [6, 230],
  [6, 240],
  [7, 250],
  [20, 500]
]
const MASTERY_CORE_COST: CostTable = [
  [3, 50],
  [1, 15],
  [1, 18],
  [1, 20],
  [1, 23],
  [1, 25],
  [1, 28],
  [2, 30],
  [2, 33],
  [5, 100],
  [2, 40],
  [2, 45],
  [2, 50],
  [2, 55],
  [2, 60],
  [2, 65],
  [2, 70],
  [2, 75],
  [3, 80],
  [8, 175],
  [3, 85],
  [3, 90],
  [3, 95],
  [3, 100],
  [3, 105],
  [3, 110],
  [3, 115],
  [3, 120],
  [4, 125],
  [10, 250]
]
const ENHANCE_CORE_COST: CostTable = [
  [4, 75],
  [1, 23],
  [1, 27],
  [1, 30],
  [2, 34],
  [2, 38],
  [2, 42],
  [3, 45],
  [3, 49],
  [8, 150],
  [3, 60],
  [3, 68],
  [3, 75],
  [3, 83],
  [3, 90],
  [3, 98],
  [3, 105],
  [3, 113],
  [4, 120],
  [12, 263],
  [4, 128],
  [4, 135],
  [4, 143],
  [4, 150],
  [4, 158],
  [5, 165],
  [5, 173],
  [5, 180],
  [6, 188],
  [15, 375]
]
const COMMON_CORE_COST: CostTable = [
  [7, 125],
  [2, 38],
  [2, 44],
  [2, 50],
  [3, 57],
  [3, 63],
  [3, 69],
  [5, 75],
  [5, 82],
  [14, 300],
  [5, 110],
  [5, 124],
  [6, 138],
  [6, 152],
  [6, 165],
  [6, 179],
  [6, 193],
  [6, 207],
  [7, 220],
  [17, 525],
  [7, 234],
  [7, 248],
  [7, 262],
  [7, 275],
  [7, 289],
  [9, 303],
  [9, 317],
  [9, 330],
  [10, 344],
  [20, 750]
]

export function getHexaCoreType(coreType: string | null | undefined): HexaCoreTypeKey {
  const normalized = (coreType ?? '').replace(/\s+/g, '').toLowerCase()
  if (normalized.includes('마스터리') || normalized.includes('mastery')) return 'mastery'
  if (normalized.includes('강화') || normalized.includes('enhance')) return 'enhance'
  if (normalized.includes('공용') || normalized.includes('common')) return 'common'
  if (normalized.includes('스킬') || normalized.includes('skill')) return 'skill'
  return 'other'
}

function getCostTable(coreType: string | null | undefined): CostTable {
  const type = getHexaCoreType(coreType)
  if (type === 'mastery') return MASTERY_CORE_COST
  if (type === 'enhance') return ENHANCE_CORE_COST
  if (type === 'common') return COMMON_CORE_COST
  return SKILL_CORE_COST
}

/** 다음 레벨로 올리는 비용 (만렙이면 null) */
export function getHexaNextLevelCost(
  coreType: string | null | undefined,
  level: number
): HexaCost | null {
  if (level >= HEXA_MAX) return null
  const cost = getCostTable(coreType)[level]
  if (!cost) return null
  return { erda: cost[0], frag: cost[1] }
}

/** 0레벨에서 지금 레벨까지 쓴 비용 */
export function getHexaSpentCost(coreType: string | null | undefined, level: number): HexaCost {
  const table = getCostTable(coreType)
  let erda = 0
  let frag = 0
  for (let current = 0; current < Math.min(level, table.length); current += 1) {
    erda += table[current][0]
    frag += table[current][1]
  }
  return { erda, frag }
}

/** 0레벨에서 만렙까지 드는 비용 */
export function getHexaTotalCost(coreType: string | null | undefined): HexaCost {
  return getCostTable(coreType).reduce(
    (sum, [erda, frag]) => ({ erda: sum.erda + erda, frag: sum.frag + frag }),
    { erda: 0, frag: 0 }
  )
}

/** 보유한 헥사 코어를 모두 만렙까지 올리는 데 남은 비용 */
export function getHexaRemainingCost(
  cores: HexaMatrixResponse['character_hexa_core_equipment'] | null | undefined
): HexaCost {
  return (cores ?? []).reduce(
    (sum, core) => {
      const spent = getHexaSpentCost(core.hexa_core_type, core.hexa_core_level)
      const total = getHexaTotalCost(core.hexa_core_type)
      return {
        erda: sum.erda + total.erda - spent.erda,
        frag: sum.frag + total.frag - spent.frag
      }
    },
    { erda: 0, frag: 0 }
  )
}
