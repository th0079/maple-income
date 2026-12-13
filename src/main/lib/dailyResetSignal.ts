import { DAY_MS, getKstDailyStart } from '@shared/kstTime'

/** 일간 초기화(00:00 KST) 이만큼 전에 알린다 — 동기화가 자정 전에 끝날 만큼만 앞당긴다 */
export const DAILY_RESET_SIGNAL_LEAD_MS = 20_000
/** 긴 setTimeout은 절전 동안 밀리므로 이 간격으로 나눠 기다린다 */
const MAX_WAIT_MS = 60_000

/** 다음 '초기화 직전' 시각(ms). 오늘 것이 이미 지났으면 내일 것 */
export function getNextDailyResetSignalAt(nowMs: number): number {
  const today = getKstDailyStart(new Date(nowMs)).getTime() + DAY_MS - DAILY_RESET_SIGNAL_LEAD_MS
  return nowMs < today ? today : today + DAY_MS
}

/**
 * 매일 23:59:40(KST)에 notify를 부른다. 숨기거나 가려진 창의 타이머는 최대 1분씩 밀려 자정을 넘길 수 있어
 * Main이 잰다. 절전 등으로 자정을 넘겨 깨어났으면 그날은 부르지 않는다. 돌려준 함수를 부르면 멈춘다
 */
export function startDailyResetSignal(notify: () => void): () => void {
  let target = getNextDailyResetSignalAt(Date.now())
  let timer: ReturnType<typeof setTimeout>
  const arm = (): void => {
    const wait = Math.min(MAX_WAIT_MS, Math.max(0, target - Date.now()))
    timer = setTimeout(() => {
      const now = Date.now()
      if (now >= target) {
        const beforeReset = now < target + DAILY_RESET_SIGNAL_LEAD_MS
        target = getNextDailyResetSignalAt(now)
        if (beforeReset) notify()
      }
      arm()
    }, wait)
  }
  arm()
  return () => clearTimeout(timer)
}
