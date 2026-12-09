import { create } from 'zustand'
import {
  buildResetNotice,
  buildResetNotices,
  type ResetCrossing,
  type ResetNotice,
  type ResetNoticeKind
} from '../utils/resetNotice'

type ByKind<T> = Record<ResetNoticeKind, T>

interface ResetNoticeState {
  notices: ByKind<ResetNotice | null>
  /** 닫은 알림의 key (같은 초기화를 다시 알려도 띄우지 않는다) */
  dismissed: ByKind<string | null>
  announce: (crossing: ResetCrossing, nowMs: number) => void
  /** 설정 > 테스트: 닫은 기록과 상관없이 띄우고, 닫아도 기록하지 않는다 */
  preview: (kind: ResetNoticeKind, nowMs: number) => void
  dismiss: (kind: ResetNoticeKind) => void
}

const EMPTY = { daily: null, monthly: null } as const

/** 일간·월간 초기화 상단 알림 (따로 띄우고 따로 닫는다. 초기화 적용·시계 확인 양쪽에서 알려도 하나씩만 뜬다) */
export const useResetNoticeStore = create<ResetNoticeState>((set, get) => ({
  notices: { ...EMPTY },
  dismissed: { ...EMPTY },

  announce: (crossing, nowMs) => {
    const { notices, dismissed } = get()
    let next = notices
    for (const notice of buildResetNotices(crossing, nowMs)) {
      const current = notices[notice.kind]
      if (dismissed[notice.kind] === notice.key) continue
      // 테스트로 띄운 알림은 실제 초기화 알림이 대신한다
      if (current && !current.preview && current.key === notice.key) continue
      next = { ...next, [notice.kind]: notice }
    }
    if (next !== notices) set({ notices: next })
  },

  preview: (kind, nowMs) => {
    set({
      notices: { ...get().notices, [kind]: { ...buildResetNotice(kind, nowMs), preview: true } }
    })
  },

  dismiss: (kind) => {
    const { notices, dismissed } = get()
    const notice = notices[kind]
    if (!notice) return
    set({
      notices: { ...notices, [kind]: null },
      ...(!notice.preview && { dismissed: { ...dismissed, [kind]: notice.key } })
    })
  }
}))

/** 테스트용 */
export function resetResetNotice(): void {
  useResetNoticeStore.setState({ notices: { ...EMPTY }, dismissed: { ...EMPTY } })
}
