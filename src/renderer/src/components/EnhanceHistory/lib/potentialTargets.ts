import { toInt } from './calculatorInput'
import {
  ANY_VALUE_MIN,
  type PotentialTargetGroup,
  type PotentialTargetKey
} from './potentialCalculator'

/** 기댓값 계산기 옵션 목표의 입력 상태 — 메이플 옥션의 잠재능력 검색 조건처럼 옵션·최소값·합산으로 고른다 */

export interface ConditionInput {
  id: number
  /** ''이면 선택 안 함 */
  key: PotentialTargetKey | ''
  /** ''이면 값과 상관없이 그 옵션이 나오면 된다 */
  min: string
}

/** 조건 묶음 — 안의 조건은 모두(그리고), 묶음끼리는 하나만(또는) 채우면 된다 */
export interface ConditionGroupInput {
  id: number
  /** 합산 — 켜면 세 줄 합계, 끄면 조건마다 서로 다른 한 줄 */
  sum: boolean
  conditions: ConditionInput[]
}

export function emptyConditionGroup(id = 0): ConditionGroupInput {
  return { id, sum: true, conditions: [{ id: 0, key: '', min: '' }] }
}

/**
 * 입력을 확률 계산용 묶음으로 바꾼다. 선택 안 한 조건은 빼고, 남은 조건이 없는 묶음도 뺀다.
 * 장비 분류 등을 바꿔 나올 수 없게 된 옵션은 빼지 않는다 — 그 묶음은 채울 수 없어야 하고, 빼면 더 쉬운 목표가 된다
 */
export function toTargetGroups(groups: readonly ConditionGroupInput[]): PotentialTargetGroup[] {
  return groups
    .map(({ sum, conditions }) => ({
      sum,
      conditions: conditions.flatMap(({ key, min }) => {
        if (key === '') return []
        const value = toInt(min)
        return [{ key, min: value > 0 ? value : ANY_VALUE_MIN }]
      })
    }))
    .filter(({ conditions }) => conditions.length > 0)
}
