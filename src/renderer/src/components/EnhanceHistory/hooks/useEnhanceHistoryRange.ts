import { useCallback, useEffect, useRef, useState } from 'react'
import type { EnhanceHistoryItemMap, EnhanceHistoryType } from '@shared/types'
import type { DateRange } from '../types'
import { buildHistoryDateList } from '../lib/dates'
import { sortByLatest } from '../lib/format'
import { nexonApi } from '../../../services/bridge'
import { userErrorMessage } from '../../../utils/ipcErrorMessage'

/** 동시에 요청할 날짜 수 (메인 프로세스에도 동시 요청 상한이 있다) */
const CONCURRENT_DAYS = 4
/** 이만큼 연속으로 실패하면 API 키 오류 등으로 보고 나머지 날짜 요청을 중단한다 */
const MAX_CONSECUTIVE_FAILURES = 5
/** 진행 중 목록 갱신 간격 (매 날짜마다 다시 그리지 않도록 묶는다) */
const FLUSH_INTERVAL_MS = 150

export interface HistoryLoadState<T> {
  /** 완료된 날짜들의 기록 (최신순) */
  items: T[]
  loading: boolean
  totalDays: number
  doneDays: number
  cachedDays: number
  failedDays: number
  /** 연속 실패로 조회를 중단한 경우의 오류 메시지 */
  error: string | null
}

function createInitialState<T>(): HistoryLoadState<T> {
  return {
    items: [],
    loading: false,
    totalDays: 0,
    doneDays: 0,
    cachedDays: 0,
    failedDays: 0,
    error: null
  }
}

/**
 * 기간 내 강화 이력을 날짜별로 병렬 조회해 완료되는 대로 목록에 반영한다.
 * - 끝난 날짜는 메인 프로세스 캐시에서 즉시 반환되므로 재방문·재조회가 빠르다.
 * - enabled가 false인 동안에는 조회하지 않고, 이미 불러온 결과는 유지한다.
 * - 같은 기간을 다시 조회(새로고침)하면 목록을 비우지 않고 이전 날짜별 기록에서 시작해 도착하는 날짜만 바꾼다
 *   (비웠다가 다시 채우면 화면이 깜박인다).
 */
export function useEnhanceHistoryRange<K extends EnhanceHistoryType>(
  type: K,
  ouid: string | null,
  range: DateRange,
  enabled: boolean
): HistoryLoadState<EnhanceHistoryItemMap[K]> & { reload: () => void } {
  type Item = EnhanceHistoryItemMap[K]
  const [state, setState] = useState<HistoryLoadState<Item>>(createInitialState)
  const [reloadToken, setReloadToken] = useState(0)
  const completedKeyRef = useRef<string | null>(null)
  /** 마지막으로 조회한 기간과 날짜별 기록 (같은 기간을 다시 조회할 때 이어 쓴다) */
  const lastLoadRef = useRef<{ rangeKey: string; dayItems: Map<string, unknown[]> } | null>(null)

  useEffect(() => {
    if (!enabled || !ouid) return
    const loadKey = `${ouid}:${range.startDate}:${range.endDate}:${reloadToken}`
    if (completedKeyRef.current === loadKey) return

    const dates = buildHistoryDateList(range, type)
    const rangeKey = `${ouid}:${range.startDate}:${range.endDate}`
    const previous = lastLoadRef.current?.rangeKey === rangeKey ? lastLoadRef.current : null
    const dayItems = new Map<string, Item[]>(
      (previous?.dayItems as Map<string, Item[]> | undefined) ?? []
    )
    lastLoadRef.current = { rangeKey, dayItems }
    const refreshing = previous !== null
    let cancelled = false
    let nextIndex = 0
    let doneDays = 0
    let cachedDays = 0
    let failedDays = 0
    let consecutiveFailures = 0
    let stopError: string | null = null
    let flushTimer: ReturnType<typeof setTimeout> | null = null

    // 날짜 목록이 최신순이므로 완료된 날짜를 순서대로 이어 붙이면 전체가 최신순이 된다
    const collectItems = (): Item[] => dates.flatMap((date) => dayItems.get(date) ?? [])

    const flush = (loading: boolean): void => {
      if (cancelled) return
      setState({
        items: collectItems(),
        loading,
        totalDays: dates.length,
        doneDays,
        cachedDays,
        failedDays,
        error: stopError
      })
    }
    const scheduleFlush = (): void => {
      if (flushTimer) return
      flushTimer = setTimeout(() => {
        flushTimer = null
        flush(true)
      }, FLUSH_INTERVAL_MS)
    }

    const worker = async (): Promise<void> => {
      while (!cancelled && !stopError && nextIndex < dates.length) {
        const date = dates[nextIndex]
        nextIndex += 1
        try {
          const result = await nexonApi.getEnhanceHistoryDay({ type, ouid, date })
          if (cancelled) return
          dayItems.set(date, sortByLatest(result.items as Item[]))
          if (result.fromCache) cachedDays += 1
          consecutiveFailures = 0
        } catch (err) {
          if (cancelled) return
          failedDays += 1
          consecutiveFailures += 1
          if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            stopError = userErrorMessage(err, '강화 기록을 불러오지 못했습니다.')
          }
        }
        doneDays += 1
        scheduleFlush()
      }
    }

    const loading = dates.length > 0
    setState((current) =>
      refreshing
        ? {
            ...current,
            loading,
            totalDays: dates.length,
            doneDays: 0,
            cachedDays: 0,
            failedDays: 0,
            error: null
          }
        : { ...createInitialState<Item>(), loading, totalDays: dates.length }
    )

    void Promise.all(Array.from({ length: Math.min(CONCURRENT_DAYS, dates.length) }, worker)).then(
      () => {
        if (cancelled) return
        if (flushTimer) clearTimeout(flushTimer)
        flushTimer = null
        flush(false)
        // 실패한 날짜가 있으면 다시 켤 때 재조회하도록 완료로 기록하지 않는다
        if (failedDays === 0) completedKeyRef.current = loadKey
      }
    )

    return () => {
      cancelled = true
      if (flushTimer) clearTimeout(flushTimer)
    }
  }, [enabled, ouid, range, type, reloadToken])

  // 끝난 날짜는 캐시에서 즉시 오고, 오늘 등 미확정 날짜와 실패한 날짜만 다시 요청된다
  const reload = useCallback(() => {
    completedKeyRef.current = null
    setReloadToken((prev) => prev + 1)
  }, [])

  return { ...state, reload }
}
