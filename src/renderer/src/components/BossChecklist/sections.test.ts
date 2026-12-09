import { describe, expect, it } from 'vitest'
import type { ResetType } from '@shared/types'
import { sideBySideSections } from './sections'

const counts =
  (map: Partial<Record<ResetType, number>>) =>
  (tab: ResetType): number =>
    map[tab] ?? 0

describe('펼친 캐릭터 카드의 보스 줄', () => {
  it('월간·시즌이 둘 다 있고 합쳐 2개 이하면 한 줄에 나란히', () => {
    expect(
      sideBySideSections(
        ['weekly', 'daily', 'monthly', 'seasonal'],
        counts({ weekly: 10, daily: 3, monthly: 1, seasonal: 1 })
      )
    ).toEqual([['weekly'], ['daily'], ['monthly', 'seasonal']])
  })

  it('하나만 있거나 합쳐 2개를 넘으면 예전처럼 따로', () => {
    expect(sideBySideSections(['weekly', 'monthly'], counts({ weekly: 3, monthly: 1 }))).toEqual([
      ['weekly'],
      ['monthly']
    ])
    expect(
      sideBySideSections(['monthly', 'seasonal'], counts({ monthly: 2, seasonal: 1 }))
    ).toEqual([['monthly'], ['seasonal']])
  })
})
