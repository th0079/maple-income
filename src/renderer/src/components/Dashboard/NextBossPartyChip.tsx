import React, { useEffect, useMemo, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { useNotesStore } from '../../stores/notesStore'
import { nextBossParty, partyStartDayLabel } from '../../utils/bossPartyReminder'
import { getNow } from '../../utils/resetTracker'

const TICK_MS = 30_000

/** 대시보드 상단 — 7일 안에 가장 먼저 시작하는 보스 파티 (예: 오늘 21:00 · 익스 검마 고정팟). 누르면 보스 > 보스 파티 */
export default function NextBossPartyChip({
  onOpen
}: {
  onOpen?: () => void
}): React.JSX.Element | null {
  const parties = useNotesStore((state) => state.data.bossParties)
  const [nowMs, setNowMs] = useState(() => getNow().getTime())
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(getNow().getTime()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [])
  const next = useMemo(() => nextBossParty(parties, nowMs), [parties, nowMs])
  if (!next) return null

  const when = `${partyStartDayLabel(next.startAt, nowMs)} ${next.time}`
  return (
    <button
      type="button"
      data-next-boss-party
      onClick={onOpen}
      title={`${when} · ${next.title}`}
      className="hidden h-8 min-w-0 @min-[7.5rem]:flex max-w-[min(18rem,100%)] items-center overflow-hidden gap-1.5 rounded-xl border border-violet-200 bg-violet-50/80 px-3 text-xs text-violet-700 shadow-2xs transition hover:border-violet-300 hover:bg-violet-100/80 dark:border-violet-800/70 dark:bg-violet-950/40 dark:text-violet-300 dark:hover:border-violet-700 dark:hover:bg-violet-900/40"
    >
      <CalendarClock size={13} className="shrink-0" />
      <span className="shrink-0 font-bold">{when}</span>
      <span className="min-w-0 truncate">· {next.title}</span>
    </button>
  )
}
