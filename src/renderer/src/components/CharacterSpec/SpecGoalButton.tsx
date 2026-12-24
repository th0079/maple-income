import { useState } from 'react'
import { Check, Target } from 'lucide-react'
import type { Character } from '@shared/types'
import { Button } from '../../design-system'
import { registerSpecUpgradeGoal } from '../../services/specUpgradeGoalService'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess } from '../../stores/noticeStore'
import { isLookupCharacter } from '../../utils/characterLookup'
import { reportPersistError } from '../../utils/errorReporting'
import { findPendingSpecGoal } from '../../utils/specUpgradeCost'

/** 남은 비용을 스펙업 목표·대시보드 목표로 등록하는 버튼 (검색으로 보기만 하는 캐릭터에는 없다) */
export default function SpecGoalButton({
  character,
  title,
  cost,
  memo
}: {
  character: Character | null
  title: string
  cost: number
  memo?: string
}): React.JSX.Element | null {
  const loaded = useNotesStore((state) => state.loaded)
  const goals = useNotesStore((state) => state.data.specGoals)
  const [saving, setSaving] = useState(false)

  if (!character || isLookupCharacter(character) || cost < 1) return null
  const registered = !!findPendingSpecGoal(goals, character.id, title)?.dashboardGoalAt

  async function handleRegister(target: Character): Promise<void> {
    setSaving(true)
    try {
      await registerSpecUpgradeGoal({ character: target, title, cost, memo })
      notifySuccess(`대시보드 목표 등록 · ${title}`)
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Button
      size="sm"
      variant="outline"
      tone="neutral"
      icon={registered ? Check : Target}
      disabled={!loaded || saving || registered}
      onClick={() => void handleRegister(character)}
      className="shrink-0 whitespace-nowrap"
      data-spec-upgrade-goal={title}
    >
      {registered ? '목표 등록됨' : '목표로 등록'}
    </Button>
  )
}
