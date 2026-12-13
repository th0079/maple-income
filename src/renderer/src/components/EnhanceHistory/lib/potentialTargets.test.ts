import { describe, expect, it } from 'vitest'
import { ANY_VALUE_MIN, getOptionTargetProbability } from './potentialCalculator'
import { emptyConditionGroup, toTargetGroups, type ConditionGroupInput } from './potentialTargets'

describe('toTargetGroups', () => {
  it('선택 안 한 조건과 빈 묶음은 빼고, 최소값이 없으면 값과 상관없이 본다', () => {
    expect(toTargetGroups([emptyConditionGroup()])).toEqual([])
    expect(
      toTargetGroups([
        {
          id: 0,
          sum: false,
          conditions: [
            { id: 0, key: 'STR', min: '1.5' },
            { id: 1, key: '', min: '' },
            { id: 2, key: 'critDamage', min: '' }
          ]
        },
        emptyConditionGroup(1)
      ])
    ).toEqual([
      {
        sum: false,
        conditions: [
          { key: 'STR', min: 1.5 },
          { key: 'critDamage', min: ANY_VALUE_MIN }
        ]
      }
    ])
  })

  it('나올 수 없는 옵션이 든 묶음은 쉬워지지 않고 채울 수 없는 것으로 계산한다', () => {
    const line = [
      { name: 'STR +12%', rate: 20 },
      { name: 'DEX +12%', rate: 80 }
    ]
    const table = { lines: [line, line] }
    const str24: ConditionGroupInput = {
      id: 0,
      sum: true,
      conditions: [{ id: 0, key: 'STR', min: '24' }]
    }
    const strAndCrit: ConditionGroupInput = {
      id: 1,
      sum: true,
      conditions: [
        { id: 0, key: 'STR', min: '12' },
        { id: 1, key: 'critDamage', min: '8' }
      ]
    }
    expect(getOptionTargetProbability(table, toTargetGroups([str24, strAndCrit]))).toBeCloseTo(
      0.04,
      12
    )
    expect(getOptionTargetProbability(table, toTargetGroups([strAndCrit]))).toBe(0)
  })
})
