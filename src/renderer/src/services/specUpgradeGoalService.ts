import type { Character } from '@shared/types'
import { useNotesStore } from '../stores/notesStore'
import { SPEC_UPGRADE_GOAL_CATEGORY, findPendingSpecGoal } from '../utils/specUpgradeCost'

export interface SpecUpgradeGoalInput {
  character: Pick<Character, 'id' | 'name' | 'worldName'>
  title: string
  cost: number
  memo?: string
}

/**
 * 남은 비용을 스펙업 목표로 만들고 대시보드 목표에 올린다.
 * 같은 이름의 진행 중 목표가 있으면 새로 만들지 않고 금액만 바꿔 올린다.
 * 이미 대시보드에 올린 목표는 그대로 둔다 — 목표는 등록한 뒤의 수입으로 채워지므로, 강화해 줄어든 금액으로 바꾸면 두 번 채워진다
 */
export async function registerSpecUpgradeGoal({
  character,
  title,
  cost,
  memo
}: SpecUpgradeGoalInput): Promise<void> {
  const store = useNotesStore.getState()
  const existing = findPendingSpecGoal(store.data.specGoals, character.id, title)
  if (existing?.dashboardGoalAt) return
  if (existing) await store.updateSpecGoal(existing.id, { estimatedCost: cost })
  const goal =
    existing ??
    (await store.addSpecGoal({
      characterId: character.id,
      characterName: character.name,
      worldName: character.worldName ?? undefined,
      title,
      category: SPEC_UPGRADE_GOAL_CATEGORY,
      estimatedCost: cost,
      priority: 'normal',
      memo
    }))
  await store.setSpecGoalDashboard(goal.id, true)
}
