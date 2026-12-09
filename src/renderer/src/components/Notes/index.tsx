import React, { useState } from 'react'
import { Link2, NotebookPen, Shirt, Target } from 'lucide-react'
import { PAGE_TONE } from '../../design-system'
import { useNotesStore } from '../../stores/notesStore'
import PageHeader from '../Common/PageHeader'
import EquipmentNoteTab from './EquipmentNoteTab'
import FreeNotesTab from './FreeNotesTab'
import LinksTab from './LinksTab'
import SpecGoalTab from './SpecGoalTab'

export type NotesTabId = 'free' | 'equipment' | 'spec-goals' | 'links'

/** 노트 페이지 — 노트 · 착용 장비 메모 · 스펙업 목표 · 링크 모음 (보스 파티·클리어 타임은 보스 페이지) */
export default function NotesPage({
  initialTab
}: {
  /** 처음 열 탭 (대시보드 [등록하러 가기] → 스펙업 목표) */
  initialTab?: NotesTabId
} = {}): React.JSX.Element {
  const [tab, setTab] = useState<NotesTabId>(initialTab ?? 'free')
  const freeCount = useNotesStore((state) => state.data.notes.length)
  const equipmentCount = useNotesStore((state) => state.data.equipmentSnapshots.length)
  const specGoalCount = useNotesStore((state) => state.data.specGoals.length)
  const linkCount = useNotesStore((state) => state.data.links.length)

  const tabs: Array<{
    id: NotesTabId
    label: string
    count: number
    icon: React.ComponentType<{ className?: string }>
    iconClassName: string
  }> = [
    {
      id: 'free',
      label: '노트',
      count: freeCount,
      icon: NotebookPen,
      iconClassName: 'text-amber-500'
    },
    {
      id: 'equipment',
      label: '착용 장비 메모',
      count: equipmentCount,
      icon: Shirt,
      iconClassName: 'text-blue-500'
    },
    {
      id: 'spec-goals',
      label: '스펙업 목표',
      count: specGoalCount,
      icon: Target,
      iconClassName: 'text-emerald-500'
    },
    {
      id: 'links',
      label: '링크 모음',
      count: linkCount,
      icon: Link2,
      iconClassName: 'text-cyan-500'
    }
  ]

  return (
    <div className="flex min-h-full flex-col p-6">
      <PageHeader
        className="mb-6 shrink-0"
        icon={NotebookPen}
        tone={PAGE_TONE.notes}
        title="노트"
        description="메모 · 착용 장비 · 스펙업 목표 · 링크"
      />

      <div className="mb-6 flex shrink-0 gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        {tabs.map((tabItem) => {
          const Icon = tabItem.icon
          const active = tab === tabItem.id
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setTab(tabItem.id)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80 dark:bg-gray-700 dark:text-gray-100 dark:ring-0'
                  : 'text-gray-500 hover:bg-gray-100/80 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-gray-300'
              }`}
            >
              <Icon className={`h-4 w-4 ${tabItem.iconClassName}`} />
              <span>{tabItem.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                  active
                    ? 'bg-blue-100/80 text-blue-700 dark:bg-white/10 dark:text-gray-300'
                    : 'bg-black/5 text-gray-500 dark:bg-white/10 dark:text-gray-400'
                }`}
              >
                {tabItem.count}
              </span>
            </button>
          )
        })}
      </div>

      {tab === 'free' && <FreeNotesTab />}
      {tab === 'equipment' && <EquipmentNoteTab />}
      {tab === 'spec-goals' && <SpecGoalTab />}
      {tab === 'links' && <LinksTab />}
    </div>
  )
}
