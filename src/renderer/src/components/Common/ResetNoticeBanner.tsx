import React, { useEffect, useRef } from 'react'
import { CalendarClock, RotateCcw, X } from 'lucide-react'
import { useResetNoticeStore } from '../../stores/resetNoticeStore'
import { getNow, getVirtualTimeChangedEventName } from '../../utils/resetTracker'
import {
  RESET_NOTICE_KINDS,
  detectResetCrossing,
  resetNoticeTimeLabel,
  resetNoticeTitle,
  type ResetNotice
} from '../../utils/resetNotice'

const TICK_MS = 15_000
/** 저절로 닫히기까지 */
const AUTO_DISMISS_MS = 60_000

/**
 * 일간·월간 초기화가 지나면 앱 상단에 따로 띄우는 알림.
 * 초기화를 적용한 창(characterStore.applyResets)이 알리고, 다른 창(사냥 위젯)이 먼저 적용했을 때를 위해 시계로도 확인한다
 */
export default function ResetNoticeBanner({
  onOpenHomework
}: {
  /** 일간 [숙제 보기] (월간 알림에는 단추가 없다) */
  onOpenHomework: () => void
}): React.JSX.Element | null {
  const notices = useResetNoticeStore((state) => state.notices)
  const lastCheckedRef = useRef(getNow().getTime())

  useEffect(() => {
    const check = (): void => {
      const now = getNow().getTime()
      const crossing = detectResetCrossing(lastCheckedRef.current, now)
      lastCheckedRef.current = now
      useResetNoticeStore.getState().announce(crossing, now)
    }
    // 가상 시각을 옮기면 기준만 맞춘다 (초기화 적용은 다시 불러오기가 알린다)
    const resync = (): void => {
      lastCheckedRef.current = getNow().getTime()
    }
    const timer = window.setInterval(check, TICK_MS)
    const offResumed = window.appApi?.onResumed?.(check)
    const virtualTimeEvent = getVirtualTimeChangedEventName()
    window.addEventListener(virtualTimeEvent, resync)
    return () => {
      window.clearInterval(timer)
      offResumed?.()
      window.removeEventListener(virtualTimeEvent, resync)
    }
  }, [])

  const visible = RESET_NOTICE_KINDS.map((kind) => notices[kind]).filter(
    (notice): notice is ResetNotice => notice !== null
  )
  if (visible.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {visible.map((notice) => (
        <AutoDismissResetNotice
          key={notice.kind}
          notice={notice}
          onOpen={notice.kind === 'daily' ? onOpenHomework : undefined}
        />
      ))}
    </div>
  )
}

/** 알림마다 따로 60초 뒤 닫는다 */
function AutoDismissResetNotice({
  notice,
  onOpen
}: {
  notice: ResetNotice
  /** 없으면 단추를 그리지 않는다 */
  onOpen?: () => void
}): React.JSX.Element {
  const { kind, key } = notice
  useEffect(() => {
    const timer = window.setTimeout(
      () => useResetNoticeStore.getState().dismiss(kind),
      AUTO_DISMISS_MS
    )
    return () => window.clearTimeout(timer)
  }, [kind, key])

  const dismiss = (): void => useResetNoticeStore.getState().dismiss(kind)
  return (
    <ResetNoticeView
      notice={notice}
      onOpen={
        onOpen &&
        (() => {
          dismiss()
          onOpen()
        })
      }
      onDismiss={dismiss}
    />
  )
}

const VIEW_BY_KIND = {
  daily: { Icon: RotateCcw, action: '숙제 보기' },
  monthly: { Icon: CalendarClock, action: null }
} as const

/** 알림 화면 (스토어와 시계 없이 그린다, 자리는 TopBannerStack이 잡는다) */
export function ResetNoticeView({
  notice,
  onOpen,
  onDismiss
}: {
  notice: ResetNotice
  onOpen?: () => void
  onDismiss: () => void
}): React.JSX.Element {
  const { Icon, action } = VIEW_BY_KIND[notice.kind]
  return (
    <div
      role="status"
      data-reset-notice={notice.kind}
      className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900 shadow-lg transition-[translate,opacity] duration-500 ease-out starting:-translate-y-4 starting:opacity-0 dark:border-emerald-500/40 dark:bg-emerald-950/90 dark:text-emerald-100"
    >
      <Icon size={16} className="shrink-0 text-emerald-500 dark:text-emerald-300" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{resetNoticeTitle(notice.kind)}</p>
        <p className="text-xs text-emerald-700/80 dark:text-emerald-200/80">
          {resetNoticeTimeLabel(notice)}
        </p>
      </div>
      {action && onOpen && (
        <button
          type="button"
          onClick={onOpen}
          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-emerald-500"
        >
          {action}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 rounded p-0.5 opacity-60 transition hover:opacity-100"
        aria-label="알림 닫기"
      >
        <X size={14} />
      </button>
    </div>
  )
}
