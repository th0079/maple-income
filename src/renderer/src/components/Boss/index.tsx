import React, { useEffect, useState } from 'react'
import { CalendarDays, ChartLine, Clock, Coins, Crown, Gauge, Tags, Users } from 'lucide-react'
import { PAGE_TONE } from '../../design-system'
import { useNotesStore } from '../../stores/notesStore'
import PageHeader from '../Common/PageHeader'
import BossClearTimeTab from '../Notes/BossClearTimeTab'
import BossPartyTab from '../Notes/BossPartyTab'
import PartyScheduleTab from './PartyScheduleTab'
import ClearTimeTrendTab from './ClearTimeTrendTab'
import BossIncomeTab from './BossIncomeTab'
import BossPriceTab from './BossPriceTab'
import BossForceTab from './BossForceTab'

export type BossTabId =
  | 'parties'
  | 'schedule'
  | 'clear-times'
  | 'clear-trend'
  | 'income'
  | 'prices'
  | 'force'

/**
 * 보스 페이지 — 보스 파티 · 파티 일정표 · 클리어 타임 · 클리어 추이 · 보스별 수익 · 결정 가격표 · 요구 포스
 * (파티·클리어 타임 데이터는 노트 저장소에 그대로 둔다)
 */
export default function BossPage({
  initialTab,
  tabRequest
}: {
  initialTab?: BossTabId
  /** 바뀔 때마다 initialTab으로 다시 옮긴다 (같은 탭 재요청) */
  tabRequest?: number
} = {}): React.JSX.Element {
  const [tab, setTab] = useState<BossTabId>(initialTab ?? 'parties')
  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab, tabRequest])
  const partyCount = useNotesStore((state) => state.data.bossParties.length)
  const clearTimeCount = useNotesStore((state) => state.data.bossClearTimes.length)

  const tabs: Array<{
    id: BossTabId
    label: string
    count?: number
    icon: React.ComponentType<{ className?: string }>
    iconClassName: string
  }> = [
    {
      id: 'parties',
      label: '보스 파티',
      count: partyCount,
      icon: Users,
      iconClassName: 'text-violet-500'
    },
    { id: 'schedule', label: '파티 일정표', icon: CalendarDays, iconClassName: 'text-violet-500' },
    {
      id: 'clear-times',
      label: '보스 클리어 타임',
      count: clearTimeCount,
      icon: Clock,
      iconClassName: 'text-sky-500'
    },
    { id: 'clear-trend', label: '클리어 추이', icon: ChartLine, iconClassName: 'text-sky-500' },
    { id: 'income', label: '보스별 수익', icon: Coins, iconClassName: 'text-amber-500' },
    { id: 'prices', label: '결정 가격표', icon: Tags, iconClassName: 'text-amber-500' },
    { id: 'force', label: '요구 포스', icon: Gauge, iconClassName: 'text-violet-500' }
  ]

  return (
    <div className="flex min-h-full flex-col p-6">
      <PageHeader
        className="mb-6 shrink-0"
        icon={Crown}
        tone={PAGE_TONE.boss}
        title="보스"
        description="파티 · 클리어 타임 · 수익 · 결정 가격 · 요구 포스"
      />

      <div className="mb-6 flex shrink-0 gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xs [scrollbar-width:none] dark:border-gray-700 dark:bg-gray-800 [&::-webkit-scrollbar]:hidden">
        {tabs.map((tabItem) => {
          const Icon = tabItem.icon
          const active = tab === tabItem.id
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setTab(tabItem.id)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80 dark:bg-gray-700 dark:text-gray-100 dark:ring-0'
                  : 'text-gray-500 hover:bg-gray-100/80 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-gray-300'
              }`}
            >
              <Icon className={`h-4 w-4 ${tabItem.iconClassName}`} />
              <span>{tabItem.label}</span>
              {tabItem.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active
                      ? 'bg-blue-100/80 text-blue-700 dark:bg-white/10 dark:text-gray-300'
                      : 'bg-black/5 text-gray-500 dark:bg-white/10 dark:text-gray-400'
                  }`}
                >
                  {tabItem.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {tab === 'parties' && <BossPartyTab />}
      {tab === 'schedule' && <PartyScheduleTab onOpenParties={() => setTab('parties')} />}
      {tab === 'clear-times' && <BossClearTimeTab />}
      {tab === 'clear-trend' && (
        <ClearTimeTrendTab onOpenClearTimes={() => setTab('clear-times')} />
      )}
      {tab === 'income' && <BossIncomeTab />}
      {tab === 'prices' && <BossPriceTab />}
      {tab === 'force' && <BossForceTab />}
    </div>
  )
}
