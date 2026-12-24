import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyNotesData, type SpecGoalItem } from '@shared/types'
import { resetFakeWindow, stubApi } from '../test/fakeWindow'
import { useNotesStore } from '../stores/notesStore'
import { getDashboardSpecGoals } from '../utils/specGoals'
import { registerSpecUpgradeGoal } from './specUpgradeGoalService'

const character = { id: 'c1', name: '아델', worldName: '루나' }
const goals = (): SpecGoalItem[] => useNotesStore.getState().data.specGoals

beforeEach(async () => {
  resetFakeWindow()
  stubApi('setNotesData', () => undefined)
  stubApi('getNotesData', () => createEmptyNotesData())
  await useNotesStore.getState().load()
})

describe('registerSpecUpgradeGoal', () => {
  it('6차·심볼 목표를 만들고 대시보드 목표에 올린다', async () => {
    await registerSpecUpgradeGoal({ character, title: '심볼 만렙', cost: 1_234.9, memo: '메모' })
    expect(goals()).toHaveLength(1)
    expect(goals()[0]).toMatchObject({
      characterId: 'c1',
      worldName: '루나',
      title: '심볼 만렙',
      category: '6차·심볼',
      estimatedCost: 1_234,
      memo: '메모'
    })
    expect(getDashboardSpecGoals(goals())).toHaveLength(1)
  })

  it('노트에만 있는 같은 이름 목표는 금액을 바꿔 올리고 새로 만들지 않는다', async () => {
    await useNotesStore.getState().addSpecGoal({
      characterId: 'c1',
      characterName: '아델',
      title: '심볼 만렙',
      estimatedCost: 5_000,
      priority: 'high',
      memo: '내 메모'
    })
    await registerSpecUpgradeGoal({ character, title: '심볼 만렙', cost: 3_000 })
    expect(goals()).toHaveLength(1)
    expect(goals()[0]).toMatchObject({ estimatedCost: 3_000, priority: 'high', memo: '내 메모' })
    expect(goals()[0].dashboardGoalAt).toBeTruthy()
  })

  it('이미 대시보드에 올린 목표는 금액을 바꾸지 않는다', async () => {
    await registerSpecUpgradeGoal({ character, title: '심볼 만렙', cost: 5_000 })
    const before = goals()[0]
    await registerSpecUpgradeGoal({ character, title: '심볼 만렙', cost: 3_000 })
    expect(goals()).toEqual([before])
  })
})
