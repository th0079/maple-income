import type { HexaMatrixResponse, SpecGoalItem, SymbolEquipment } from '@shared/types'
import { getHexaRemainingCost } from './hexaCost'
import type { SPEC_GOAL_CATEGORIES } from './specGoals'
import {
  calcSymbolRangeMeso,
  getSymbolMaxLevel,
  isArcaneSymbolName,
  isAuthenticSymbolName
} from './symbolUpgradeCost'

/** 캐릭터 스펙에서 등록하는 스펙업 목표의 분류 */
export const SPEC_UPGRADE_GOAL_CATEGORY: (typeof SPEC_GOAL_CATEGORIES)[number] = '6차·심볼'

/** 장착한 심볼을 모두 만렙까지 올리는 데 남은 메소 (비용을 모르는 프라임 어센틱심볼은 0) */
export function calcSymbolRemainingMeso(
  symbols: readonly Pick<SymbolEquipment, 'symbol_name' | 'symbol_level'>[] | null | undefined
): number {
  return (symbols ?? []).reduce((sum, { symbol_name: name, symbol_level: level }) => {
    if (!isAuthenticSymbolName(name) && !isArcaneSymbolName(name)) return sum
    return sum + calcSymbolRangeMeso(name, level, getSymbolMaxLevel(name))
  }, 0)
}

export interface HexaRemainingMeso {
  frag: number
  /** 조각 시세를 정하지 않았으면 null */
  meso: number | null
}

/** 보유한 헥사 코어를 모두 만렙까지 올리는 데 남은 솔 에르다 조각과 그 시세 */
export function calcHexaRemainingMeso(
  cores: HexaMatrixResponse['character_hexa_core_equipment'] | null | undefined,
  fragmentPrice: number
): HexaRemainingMeso {
  const { frag } = getHexaRemainingCost(cores)
  return { frag, meso: fragmentPrice > 0 ? frag * fragmentPrice : null }
}

/** 이 캐릭터의 같은 이름 목표 중 아직 진행 중인 것 */
export function findPendingSpecGoal(
  goals: readonly SpecGoalItem[],
  characterId: string,
  title: string
): SpecGoalItem | null {
  return (
    goals.find(
      (goal) => !goal.completed && goal.characterId === characterId && goal.title === title
    ) ?? null
  )
}
