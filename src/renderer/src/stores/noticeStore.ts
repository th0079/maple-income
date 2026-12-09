import { create } from 'zustand'

export type NoticeTone = 'error' | 'info' | 'success'

export interface NoticeAction {
  label: string
  run: () => void
}

export interface Notice {
  id: number
  message: string
  tone: NoticeTone
  /** 알림 안의 단추 (예: 지운 기록 되돌리기). 누르면 알림을 닫고 실행한다 */
  action?: NoticeAction
}

interface NoticeState {
  notices: Notice[]
  pushNotice: (message: string, tone?: NoticeTone, action?: NoticeAction) => void
  dismissNotice: (id: number) => void
}

const NOTICE_DURATION_MS = 6_000
/** 등록·추가 완료 알림은 짧게 보여 준다 */
const SUCCESS_DURATION_MS = 2_500
/** 완료 알림은 최근 것만 이만큼 쌓는다 (연달아 등록해도 화면을 덮지 않게) */
const MAX_SUCCESS_NOTICES = 3
// 같은 문구는 이 시간 안에 다시 띄우지 않는다 (같은 오류가 반복될 때 알림이 쌓이지 않게)
const DUPLICATE_WINDOW_MS = 10_000
const lastShownAt = new Map<string, number>()
let nextId = 1

/** 화면 오른쪽 아래에 잠시 보이는 알림 (저장 실패, 예상하지 못한 오류, 등록·추가 완료 등) */
export const useNoticeStore = create<NoticeState>((set, get) => ({
  notices: [],

  pushNotice: (message, tone = 'error', action) => {
    // 완료 알림은 같은 일을 반복해도 매번 보여 준다 (같은 문구를 잠시 막는 것은 오류·안내만)
    if (tone !== 'success') {
      const now = Date.now()
      if (now - (lastShownAt.get(message) ?? 0) < DUPLICATE_WINDOW_MS) return
      lastShownAt.set(message, now)
    }

    const id = nextId++
    let notices = [...get().notices, { id, message, tone, ...(action && { action }) }]
    if (tone === 'success') {
      const successIds = notices.filter((notice) => notice.tone === 'success').map((n) => n.id)
      const dropped = new Set(successIds.slice(0, -MAX_SUCCESS_NOTICES))
      notices = notices.filter((notice) => !dropped.has(notice.id))
    }
    set({ notices })
    // 단추가 있는 알림은 누를 시간을 주려고 오래 보여 준다
    setTimeout(
      () => get().dismissNotice(id),
      tone === 'success' && !action ? SUCCESS_DURATION_MS : NOTICE_DURATION_MS
    )
  },

  dismissNotice: (id) => {
    set({ notices: get().notices.filter((notice) => notice.id !== id) })
  }
}))

/** 등록·추가가 끝났음을 오른쪽 아래에 잠깐 알린다 (예: "몽환의 벨트 수익 등록 · 19억") */
export function notifySuccess(message: string): void {
  useNoticeStore.getState().pushNotice(message, 'success')
}

/**
 * 지운 뒤 [되돌리기] 단추를 단 완료 알림. undo가 false를 돌려주면(그 사이 다른 변경이 있어 되돌리지 않음) 오류로 알린다
 */
export function notifyUndoable(message: string, undo: () => Promise<boolean>): void {
  useNoticeStore.getState().pushNotice(message, 'success', {
    label: '되돌리기',
    run: () => {
      undo()
        .then((restored) => {
          if (restored) notifySuccess('되돌렸습니다')
          else useNoticeStore.getState().pushNotice('되돌리지 못했습니다')
        })
        .catch(() => useNoticeStore.getState().pushNotice('되돌리지 못했습니다'))
    }
  })
}

/** 알림과 중복 방지 기록을 모두 지운다 (테스트용) */
export function resetNotices(): void {
  lastShownAt.clear()
  useNoticeStore.setState({ notices: [] })
}
