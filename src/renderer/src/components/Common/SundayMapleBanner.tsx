import React, { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import sundayMapleSun from '../../assets/events/sunday-maple-sun.webp'
import type { EventNotice } from '@shared/types'
import type { SundayMapleNoticePreference } from '@shared/desktopPreferences'
import { appApi, nexonApi } from '../../services/bridge'
import {
  onDesktopPreferencesChanged,
  announceDesktopPreferences
} from '../../utils/desktopPreferencesEvents'
import { getNow } from '../../utils/resetTracker'
import {
  SUNDAY_MAPLE_PREVIEW_EVENT,
  activeSundayMapleNotice,
  buildSampleSundayMapleNotice,
  sundayMapleDayLabel
} from '../../utils/sundayMapleNotice'

const TICK_MS = 60_000
/** 공지 목록을 다시 받는 주기 (Main이 1시간 캐시) */
const REFRESH_MS = 3 * 60 * 60 * 1000

/**
 * 썬데이 메이플 공지가 올라오면 이벤트가 끝날 때까지 앱 상단에 띄운다 (설정 > 알림에서 끈다).
 * [공지 보기]나 ✕로 닫은 공지는 다시 띄우지 않는다 — 다음 주 공지는 id가 달라 새로 뜬다
 */
export default function SundayMapleBanner({
  hasApiKey
}: {
  hasApiKey: boolean
}): React.JSX.Element | null {
  // 설정을 읽기 전(null)에는 띄우지 않는다 — 닫은 공지가 잠깐 보이지 않게
  const [preference, setPreference] = useState<SundayMapleNoticePreference | null>(null)
  const [notices, setNotices] = useState<EventNotice[]>([])
  const [preview, setPreview] = useState<EventNotice | null>(null)
  const [nowMs, setNowMs] = useState(() => getNow().getTime())
  const enabled = preference?.enabled === true

  useEffect(() => {
    let alive = true
    appApi
      .getDesktopPreferences()
      .then((preferences) => {
        if (alive) setPreference(preferences.sundayMapleNotice)
      })
      .catch(() => undefined)
    const off = onDesktopPreferencesChanged((preferences) =>
      setPreference(preferences.sundayMapleNotice)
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

  useEffect(() => {
    if (!hasApiKey || !enabled) {
      setNotices([])
      return
    }
    let alive = true
    const load = (): void => {
      nexonApi
        .getEventNotices()
        .then((result) => {
          if (alive) setNotices(result.notices)
        })
        .catch(() => undefined)
    }
    load()
    const timer = window.setInterval(load, REFRESH_MS)
    const offResumed = window.appApi?.onResumed?.(load)
    return () => {
      alive = false
      window.clearInterval(timer)
      offResumed?.()
    }
  }, [hasApiKey, enabled])

  useEffect(() => {
    const handlePreview = (event: Event): void => {
      const now = getNow().getTime()
      setNowMs(now)
      setPreview(
        (event as CustomEvent<EventNotice | undefined>).detail ?? buildSampleSundayMapleNotice(now)
      )
    }
    window.addEventListener(SUNDAY_MAPLE_PREVIEW_EVENT, handlePreview)
    return () => window.removeEventListener(SUNDAY_MAPLE_PREVIEW_EVENT, handlePreview)
  }, [])

  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const clearDismissTimer = (): void => {
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current)
      dismissTimerRef.current = null
    }
  }

  const notice =
    preview ??
    (enabled && preference
      ? activeSundayMapleNotice(notices, nowMs, preference.dismissedNoticeId)
      : null)

  useEffect(() => clearDismissTimer, [notice?.noticeId, preview])

  if (!notice) return null

  const dismiss = (): void => {
    clearDismissTimer()
    // 테스트로 띄운 공지는 닫은 기록을 남기지 않는다
    if (notice === preview) {
      setPreview(null)
      return
    }
    if (!preference || preference.dismissedNoticeId === notice.noticeId) return
    const next = { ...preference, dismissedNoticeId: notice.noticeId }
    setPreference(next)
    appApi
      .setDesktopPreferences({ sundayMapleNotice: next })
      .then(announceDesktopPreferences)
      .catch((error: unknown) =>
        console.warn('[sundayMapleNotice] 닫은 공지를 저장하지 못했습니다:', error)
      )
  }

  const dismissAfterOpen = (): void => {
    if (dismissTimerRef.current !== null) return
    // 링크 열기 기본 동작이 먼저 실행되도록 다음 틱에 배너를 닫는다
    dismissTimerRef.current = setTimeout(() => {
      dismissTimerRef.current = null
      dismiss()
    }, 0)
  }

  return (
    <SundayMapleNoticeView
      notice={notice}
      nowMs={nowMs}
      onOpen={dismissAfterOpen}
      onDismiss={dismiss}
    />
  )
}

/** 글자 테두리 (진한 초록) — 배너 제목 */
const TITLE_OUTLINE =
  '[text-shadow:-1.5px_-1.5px_0_#14532d,1.5px_-1.5px_0_#14532d,-1.5px_1.5px_0_#14532d,1.5px_1.5px_0_#14532d,0_2px_0_#14532d,0_3px_4px_rgba(20,83,45,0.45)]'

/** 햇살 배너 — 왼쪽 해 그림은 썬데이 메이플 공식 이미지에서 잘라 냄 (스토어·시계 없이 그린다) */
export function SundayMapleNoticeView({
  notice,
  nowMs,
  onOpen,
  onDismiss
}: {
  notice: EventNotice
  nowMs: number
  /** [공지 보기] 클릭 시 호출 (생략하면 onDismiss 사용) */
  onOpen?: () => void
  onDismiss: () => void
}): React.JSX.Element {
  return (
    <div
      role="status"
      data-sunday-maple-notice
      className="relative flex h-[5.5rem] items-center gap-2 overflow-hidden rounded-2xl border border-white/70 bg-gradient-to-r from-[#bfe5f8] via-[#b0ddf4] to-[#9fd3f0] pr-2.5 pl-[7.25rem] shadow-lg shadow-sky-500/25 transition-[translate,opacity] duration-500 ease-out starting:-translate-y-4 starting:opacity-0"
    >
      <img
        src={sundayMapleSun}
        alt=""
        draggable={false}
        className="pointer-events-none absolute top-0 left-0 h-full w-auto select-none [mask-image:linear-gradient(to_right,#000_72%,transparent)]"
      />
      <div className="relative min-w-0 flex-1">
        <p
          className={`truncate text-lg leading-tight font-black tracking-tight text-[#f4ff6b] ${TITLE_OUTLINE}`}
        >
          {notice.title}
        </p>
        <span className="mt-0.5 inline-block rounded-full bg-white/85 px-2 py-px text-[11px] font-bold text-sky-700">
          {sundayMapleDayLabel(notice, nowMs)}
        </span>
      </div>
      <a
        href={notice.url}
        target="_blank"
        rel="noreferrer"
        onClick={onOpen ?? onDismiss}
        className="relative shrink-0 rounded-lg bg-orange-500 px-2.5 py-1 text-xs font-bold text-white shadow-sm transition hover:bg-orange-400"
      >
        공지 보기
      </a>
      <button
        type="button"
        onClick={onDismiss}
        className="relative shrink-0 rounded p-0.5 text-sky-900 opacity-60 transition hover:opacity-100"
        aria-label="공지 닫기"
      >
        <X size={14} />
      </button>
    </div>
  )
}
