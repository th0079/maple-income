import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Megaphone } from 'lucide-react'
import type { EventNoticeResult, NoticeBoardKind, NoticeBoardResult } from '@shared/types'
import { Button, Callout, FilterTabs, PAGE_TONE } from '../../design-system'
import PageHeader from '../Common/PageHeader'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import NexonAttribution from '../Common/NexonAttribution'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { nexonApi } from '../../services/bridge'
import { useSettingsStore } from '../../stores/settingsStore'
import { getNow } from '../../utils/resetTracker'
import { buildEventRows } from '../../utils/eventNotices'
import { visibleCashshopItems } from '../../utils/noticeBoards'
import { EventCard } from './EventCards'
import NoticeBoardList from './NoticeBoardList'
import CashshopGrid from './CashshopGrid'

const TICK_MS = 60_000

type Tab = 'events' | NoticeBoardKind

const TABS: readonly Tab[] = ['events', 'notice', 'update', 'cashshop']

const TAB_LABEL: Record<Tab, string> = {
  events: '이벤트',
  notice: '공지',
  update: '업데이트',
  cashshop: '캐시샵'
}

const EMPTY_TEXT: Record<Tab, string> = {
  events: '진행 중인 이벤트가 없습니다',
  notice: '공지가 없습니다',
  update: '업데이트 공지가 없습니다',
  cashshop: '판매 중인 캐시샵 공지가 없습니다'
}

/** 탭 하나의 목록 결과 (공통 모양) */
interface TabResult {
  ids: number[]
  fetchedAt: string | null
  failed: boolean
}

function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
}

/**
 * 새소식 페이지 — 이벤트 · 공지 · 업데이트 · 캐시샵 탭 (넥슨 공지 API). 줄·카드를 누르면 공지로 이동.
 * NEW는 탭마다 마지막으로 본 공지 id보다 큰 글이고, 새 글이 있는 탭에는 점을 찍는다(그 탭을 열면 사라짐)
 */
export default function EventsPage(): React.JSX.Element {
  const hasApiKey = useSettingsStore((state) => state.hasApiKey)
  const settingsLoaded = useSettingsStore((state) => state.loaded)
  const seenState = useSettingsStore((state) => state.eventNotices)
  const markEventNoticesSeen = useSettingsStore((state) => state.markEventNoticesSeen)
  const markNoticeBoardSeen = useSettingsStore((state) => state.markNoticeBoardSeen)
  const apiKeyMissing = useApiKeyMissing()

  const [tab, setTab] = useState<Tab>('events')
  const [eventResult, setEventResult] = useState<EventNoticeResult | null>(null)
  const [boards, setBoards] = useState<Partial<Record<NoticeBoardKind, NoticeBoardResult>>>({})
  const [loading, setLoading] = useState<Partial<Record<Tab, boolean>>>({})
  const [nowMs, setNowMs] = useState(() => getNow().getTime())
  // 페이지를 열 때의 "마지막으로 본 공지" — 보는 동안에는 NEW를 그대로 둔다 (없는 탭: 아직 정하지 않음)
  const [baselines, setBaselines] = useState<Partial<Record<Tab, number | null>>>({})
  const [viewedTabs, setViewedTabs] = useState<ReadonlySet<Tab>>(() => new Set<Tab>(['events']))
  const aliveRef = useRef(true)
  const spin = useRefreshSpin(loading[tab] === true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const loadTab = useCallback((target: Tab, force: boolean): void => {
    setLoading((prev) => ({ ...prev, [target]: true }))
    const request =
      target === 'events'
        ? nexonApi.getEventNotices(force).then((next) => {
            if (aliveRef.current) setEventResult(next)
          })
        : nexonApi.getNoticeBoard(target, force).then((next) => {
            if (aliveRef.current) setBoards((prev) => ({ ...prev, [target]: next }))
          })
    request
      .catch(() => {
        if (!aliveRef.current) return
        if (target === 'events') {
          setEventResult((prev) => ({
            notices: prev?.notices ?? [],
            fetchedAt: prev?.fetchedAt ?? null,
            failed: true
          }))
        } else {
          setBoards((prev) => ({
            ...prev,
            [target]: {
              items: prev[target]?.items ?? [],
              fetchedAt: prev[target]?.fetchedAt ?? null,
              failed: true
            }
          }))
        }
      })
      .finally(() => {
        if (!aliveRef.current) return
        setLoading((prev) => ({ ...prev, [target]: false }))
        setNowMs(getNow().getTime())
      })
  }, [])

  // 탭마다 점(새 글)을 보여 주려고 네 목록을 모두 받는다 (Main이 한 시간씩 캐시)
  useEffect(() => {
    if (!hasApiKey) return
    for (const target of TABS) loadTab(target, false)
  }, [hasApiKey, loadTab])

  useEffect(() => {
    const tick = (): void => setNowMs(getNow().getTime())
    const timer = window.setInterval(tick, TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  const results = useMemo((): Partial<Record<Tab, TabResult>> => {
    const next: Partial<Record<Tab, TabResult>> = {}
    if (eventResult) {
      next.events = {
        ids: eventResult.notices.map((notice) => notice.noticeId),
        fetchedAt: eventResult.fetchedAt,
        failed: eventResult.failed
      }
    }
    for (const kind of ['notice', 'update', 'cashshop'] as const) {
      const board = boards[kind]
      if (!board) continue
      const items = kind === 'cashshop' ? visibleCashshopItems(board.items, nowMs) : board.items
      next[kind] = {
        ids: items.map((item) => item.noticeId),
        fetchedAt: board.fetchedAt,
        failed: board.failed
      }
    }
    return next
  }, [eventResult, boards, nowMs])

  // 목록을 처음 받으면 그 탭의 NEW 기준을 잡는다
  useEffect(() => {
    if (!settingsLoaded) return
    const missing = TABS.filter(
      (target) =>
        !(target in baselines) && results[target] !== undefined && !results[target]?.failed
    )
    if (missing.length === 0) return
    setBaselines((prev) => {
      const next = { ...prev }
      for (const target of missing) {
        next[target] =
          target === 'events'
            ? seenState.lastSeenNoticeId
            : (seenState.boardLastSeen[target] ?? null)
      }
      return next
    })
  }, [settingsLoaded, results, baselines, seenState])

  // 연 탭은 지금 가장 큰 공지 id를 본 기록으로 남긴다
  const currentIds = results[tab] && !results[tab]?.failed ? results[tab]?.ids : undefined
  const currentMax = currentIds && currentIds.length > 0 ? Math.max(...currentIds) : null
  const currentBaselineReady = tab in baselines
  useEffect(() => {
    if (!currentBaselineReady || currentMax === null) return
    const save =
      tab === 'events' ? markEventNoticesSeen(currentMax) : markNoticeBoardSeen(tab, currentMax)
    save.catch(() => undefined)
  }, [tab, currentMax, currentBaselineReady, markEventNoticesSeen, markNoticeBoardSeen])

  const hasNew = (target: Tab): boolean => {
    const baseline = baselines[target]
    if (baseline === undefined || baseline === null) return false
    return (results[target]?.ids ?? []).some((id) => id > baseline)
  }

  const eventRows = useMemo(
    () => buildEventRows(eventResult?.notices ?? [], nowMs, baselines.events ?? null),
    [eventResult, nowMs, baselines.events]
  )
  const cashshopItems = useMemo(
    () => visibleCashshopItems(boards.cashshop?.items ?? [], nowMs),
    [boards.cashshop, nowMs]
  )

  const current = results[tab]
  const currentCount = current?.ids.length ?? 0
  const description = (() => {
    if (!current) return '이벤트 · 공지 · 업데이트 · 캐시샵'
    if (tab === 'events') {
      const ongoing = eventRows.filter((row) => row.phase === 'ongoing').length
      return `진행 중 ${ongoing} · 예정 ${eventRows.length - ongoing}`
    }
    if (tab === 'cashshop') return `판매 중 ${cashshopItems.length}`
    return `최근 ${currentCount}개`
  })()
  const shownCount = tab === 'events' ? eventRows.length : currentCount

  const changeTab = (next: Tab): void => {
    setTab(next)
    setViewedTabs((prev) => new Set(prev).add(next))
  }

  return (
    <div className="flex min-h-full flex-col p-6">
      <PageHeader
        className="mb-6 shrink-0"
        icon={Megaphone}
        tone={PAGE_TONE.events}
        title="새소식"
        description={description}
        actions={
          <Button
            size="xl"
            weight="medium"
            onClick={() => loadTab(tab, true)}
            disabled={spin.spinning || apiKeyMissing}
          >
            <RefreshSpinIcon spin={spin} />
            새로고침
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center rounded-2xl border border-gray-200 bg-white p-2 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <FilterTabs
          variant="solid"
          aria-label="새소식 탭"
          value={tab}
          onChange={changeTab}
          options={TABS.map((target) => ({
            value: target,
            label: (
              <span className="inline-flex items-center gap-1.5">
                {TAB_LABEL[target]}
                {hasNew(target) && !viewedTabs.has(target) && (
                  <span
                    data-tab-new-dot
                    className="h-1.5 w-1.5 rounded-full bg-violet-500"
                    aria-label="새 글"
                  />
                )}
              </span>
            )
          }))}
        />
      </div>

      {apiKeyMissing && <ApiKeyNotice className="mb-6" />}

      {current?.failed && (
        <Callout tone="warning" icon={AlertTriangle} className="mb-4">
          {current.fetchedAt
            ? `최신 목록을 받지 못했습니다 · ${formatClock(current.fetchedAt)} 기준`
            : '목록을 불러오지 못했습니다'}
        </Callout>
      )}

      {!apiKeyMissing && !current && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="h-40 animate-pulse rounded-2xl bg-gray-200 dark:bg-gray-800"
            />
          ))}
        </div>
      )}

      {current && shownCount === 0 && !current.failed && (
        <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
          {EMPTY_TEXT[tab]}
        </p>
      )}

      {tab === 'events' && eventRows.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {eventRows.map((row) => (
            <EventCard key={row.notice.noticeId} row={row} />
          ))}
        </div>
      )}

      {(tab === 'notice' || tab === 'update') && (boards[tab]?.items.length ?? 0) > 0 && (
        <NoticeBoardList
          items={boards[tab]?.items ?? []}
          baseline={baselines[tab] ?? null}
          markLatest={tab === 'update'}
        />
      )}

      {tab === 'cashshop' && cashshopItems.length > 0 && (
        <CashshopGrid items={cashshopItems} nowMs={nowMs} baseline={baselines.cashshop ?? null} />
      )}

      {shownCount > 0 && <NexonAttribution />}
    </div>
  )
}
