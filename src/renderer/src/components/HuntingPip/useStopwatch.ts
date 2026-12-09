import { useCallback, useEffect, useState } from 'react'

interface StopwatchState {
  running: boolean
  /** 실행 중일 때 마지막으로 시작한 시각 (ms) */
  startedAt: number | null
  /** 일시정지 전까지 쌓인 시간 (ms) */
  accumulatedMs: number
}

const STORAGE_KEY = 'huntingPip.stopwatch'
const INITIAL: StopwatchState = { running: false, startedAt: null, accumulatedMs: 0 }

function readState(): StopwatchState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return INITIAL
    const parsed = JSON.parse(raw) as Partial<StopwatchState>
    const accumulatedMs = Number(parsed.accumulatedMs) || 0
    const startedAt = typeof parsed.startedAt === 'number' ? parsed.startedAt : null
    return { running: Boolean(parsed.running) && startedAt !== null, startedAt, accumulatedMs }
  } catch {
    return INITIAL
  }
}

function writeState(state: StopwatchState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 저장하지 못해도 타이머는 동작한다
  }
}

/** 사냥 위젯 창을 닫았다 열어도 이어지는 사냥 스톱워치 */
export function useStopwatch(): {
  elapsedMs: number
  running: boolean
  start: () => void
  pause: () => void
  reset: () => void
  /** 0으로 되돌리고 바로 다시 시작한다 (이어서 사냥할 때) */
  restart: () => void
} {
  const [state, setState] = useState<StopwatchState>(readState)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    writeState(state)
  }, [state])

  useEffect(() => {
    if (!state.running) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [state.running])

  const start = useCallback(() => {
    const current = Date.now()
    setNow(current)
    setState((prev) => (prev.running ? prev : { ...prev, running: true, startedAt: current }))
  }, [])

  const pause = useCallback(() => {
    const current = Date.now()
    setNow(current)
    setState((prev) =>
      prev.running && prev.startedAt !== null
        ? {
            running: false,
            startedAt: null,
            accumulatedMs: prev.accumulatedMs + (current - prev.startedAt)
          }
        : prev
    )
  }, [])

  const reset = useCallback(() => setState(INITIAL), [])

  const restart = useCallback(() => {
    const current = Date.now()
    setNow(current)
    setState({ running: true, startedAt: current, accumulatedMs: 0 })
  }, [])

  const elapsedMs =
    state.accumulatedMs +
    (state.running && state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0)

  return { elapsedMs, running: state.running, start, pause, reset, restart }
}

export function formatStopwatch(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}
