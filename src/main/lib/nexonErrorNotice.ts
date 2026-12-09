import { BrowserWindow } from 'electron'
import type { NexonApiErrorNotice, NexonApiErrorNoticeKind } from '@shared/types'
import { NEXON_POPUP_ERROR_CODES } from '@shared/nexonErrorCode'
import { NexonApiError } from './nexonErrors'

/** 같은 종류의 알림은 이 시간 안에 한 번만 보낸다 (페이지마다 여러 번 불러도 팝업이 쌓이지 않게) */
export const NOTICE_INTERVAL_MS = 60_000

// 화면 배너 문구(utils/ipcErrorMessage)와 같은 기준을 쓴다
const POPUP_CODES = NEXON_POPUP_ERROR_CODES as ReadonlySet<string>

/**
 * 끝내 실패한 넥슨 호출 → 화면 알림 내용. 캐릭터 없음·조회 대상 없음·데이터 준비 중·알 수 없는 오류처럼
 * 화면이 직접 다루는 실패는 null (팝업을 띄우지 않는다). 네트워크 오류(fetch TypeError)는 NETWORK
 */
export function toNexonErrorNotice(error: unknown): NexonApiErrorNotice | null {
  if (error instanceof NexonApiError) {
    if (!POPUP_CODES.has(error.code)) return null
    return {
      kind: error.code as NexonApiErrorNoticeKind,
      ...(error.errorName ? { errorName: error.errorName } : {}),
      ...(error.status !== undefined ? { status: error.status } : {})
    }
  }
  if (error instanceof Error && error.name === 'TypeError') return { kind: 'NETWORK' }
  return null
}

const lastSentAt = new Map<NexonApiErrorNoticeKind, number>()

/** 화면에 보낼 알림인지 (같은 종류는 NOTICE_INTERVAL_MS에 한 번) — 보낼 거면 보낸 시각을 기록한다 */
export function shouldSendNotice(kind: NexonApiErrorNoticeKind, now: number = Date.now()): boolean {
  const last = lastSentAt.get(kind)
  if (last !== undefined && now - last < NOTICE_INTERVAL_MS) return false
  lastSentAt.set(kind, now)
  return true
}

/** 테스트 전용: 보낸 기록 비우기 */
export function resetNoticeThrottleForTest(): void {
  lastSentAt.clear()
}

/** 끝내 실패한 넥슨 호출을 모든 창에 알린다 (팝업 대상이 아니거나 방금 보낸 종류면 보내지 않는다) */
export function reportNexonFailure(error: unknown): void {
  const notice = toNexonErrorNotice(error)
  if (!notice || !shouldSendNotice(notice.kind)) return
  // 창이 없는 환경(테스트·종료 중)에서는 보내지 않는다 — 알림 실패가 원래 오류를 가리지 않게
  try {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send('nexon:api-error', notice)
    }
  } catch {
    // 알림만 실패한 것이라 무시한다
  }
}
