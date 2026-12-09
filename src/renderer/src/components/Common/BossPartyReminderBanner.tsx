import React, { useEffect, useMemo, useRef, useState } from 'react'
import { BellRing, X } from 'lucide-react'
import {
  BOSS_PARTY_REMINDER_ID_PREFIX,
  DEFAULT_BOSS_PARTY_REMINDER,
  type BossPartyReminderPreference
} from '@shared/desktopPreferences'
import { appApi } from '../../services/bridge'
import { useNotesStore } from '../../stores/notesStore'
import {
  buildBossPartyReminderMessage,
  dueBossPartyReminders,
  minutesUntilStart,
  type BossPartyReminder
} from '../../utils/bossPartyReminder'
import { onDesktopPreferencesChanged } from '../../utils/desktopPreferencesEvents'
import { getNow } from '../../utils/resetTracker'

const TICK_MS = 15_000

/** 앱 창을 보고 있지 않을 때 (트레이·최소화·다른 창) — 상단 알림이 켜져 있으면 이때만 Windows 알림을 보낸다 */
function isAppOutOfSight(): boolean {
  return document.visibilityState === 'hidden' || !document.hasFocus()
}

/**
 * 보스 파티 시작 N분 전(설정 > 알림)부터 시작할 때까지 앱 상단에 띄우는 알림 (닫으면 그 회차는 다시 띄우지 않는다).
 * 앱 창을 보고 있지 않거나 상단 알림을 껐으면 Windows 알림을 보낸다 — 회차마다 한 번(Main이 계정·파티별로 기록)
 */
export default function BossPartyReminderBanner({
  onOpen
}: {
  /** [보기] — 보스 > 보스 파티 탭으로 이동 */
  onOpen: () => void
}): React.JSX.Element | null {
  const parties = useNotesStore((state) => state.data.bossParties)
  const [nowMs, setNowMs] = useState(() => getNow().getTime())
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set())
  // 설정을 읽기 전(null)에는 기본값으로 상단 알림만 — Windows 알림은 끈 설정을 어기지 않게 읽은 뒤에만
  const [loadedPreference, setPreference] = useState<BossPartyReminderPreference | null>(null)
  const preference = loadedPreference ?? DEFAULT_BOSS_PARTY_REMINDER
  const sentRef = useRef(new Set<string>())

  useEffect(() => {
    let alive = true
    appApi
      .getDesktopPreferences()
      .then((preferences) => {
        if (alive) setPreference(preferences.bossPartyReminder)
      })
      .catch(() => undefined)
    const off = onDesktopPreferencesChanged((preferences) =>
      setPreference(preferences.bossPartyReminder)
    )
    return () => {
      alive = false
      off()
    }
  }, [])

  useEffect(() => {
    const tick = (): void => setNowMs(getNow().getTime())
    const timer = window.setInterval(tick, TICK_MS)
    const offResumed = window.appApi?.onResumed?.(tick)
    return () => {
      window.clearInterval(timer)
      offResumed?.()
    }
  }, [])

  const due = useMemo(
    () => dueBossPartyReminders(parties, nowMs, preference.leadMinutes * 60_000),
    [parties, nowMs, preference.leadMinutes]
  )

  useEffect(() => {
    if (!loadedPreference?.windows || due.length === 0) return
    // 상단 알림을 꺼 두었으면 앱을 보고 있어도 Windows 알림으로 알린다
    if (loadedPreference.banner && !isAppOutOfSight()) return
    for (const reminder of due) {
      if (dismissed.has(reminder.key) || sentRef.current.has(reminder.key)) continue
      const reminderId = `${BOSS_PARTY_REMINDER_ID_PREFIX}${reminder.partyId}`
      if (reminderId.length > 64) continue
      sentRef.current.add(reminder.key)
      appApi
        .completeReminder(
          reminderId,
          new Date(reminder.startAt).toISOString(),
          buildBossPartyReminderMessage(reminder, nowMs)
        )
        .catch((error: unknown) =>
          console.warn('[bossPartyReminder] Windows 알림을 보내지 못했습니다:', error)
        )
    }
  }, [due, dismissed, loadedPreference, nowMs])

  const reminders = preference.banner ? due.filter((r) => !dismissed.has(r.key)) : []
  return (
    <BossPartyReminderView
      reminders={reminders}
      nowMs={nowMs}
      onOpen={onOpen}
      onDismiss={(key) => setDismissed((prev) => new Set(prev).add(key))}
    />
  )
}

/** 알림 목록 화면 (스토어와 시계 없이 그린다, 자리는 TopBannerStack이 잡는다) */
export function BossPartyReminderView({
  reminders,
  nowMs,
  onOpen,
  onDismiss
}: {
  reminders: readonly BossPartyReminder[]
  nowMs: number
  onOpen: () => void
  onDismiss: (key: string) => void
}): React.JSX.Element | null {
  if (reminders.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      {reminders.map((reminder) => (
        <div
          key={reminder.key}
          role="status"
          data-boss-party-reminder
          className="flex items-center gap-2.5 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm text-violet-900 shadow-lg transition-[translate,opacity] duration-500 ease-out starting:-translate-y-4 starting:opacity-0 dark:border-violet-500/40 dark:bg-violet-950/90 dark:text-violet-100"
        >
          <BellRing size={16} className="shrink-0 text-violet-500 dark:text-violet-300" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{reminder.title}</p>
            <p className="text-xs text-violet-700/80 dark:text-violet-200/80">
              {reminder.time} · {minutesUntilStart(reminder.startAt, nowMs)}분 후 시작
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onDismiss(reminder.key)
              onOpen()
            }}
            className="shrink-0 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-violet-500"
          >
            보기
          </button>
          <button
            type="button"
            onClick={() => onDismiss(reminder.key)}
            className="shrink-0 rounded p-0.5 opacity-60 transition hover:opacity-100"
            aria-label="알림 닫기"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
