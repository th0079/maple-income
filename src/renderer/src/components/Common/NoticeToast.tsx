import React from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useNoticeStore } from '../../stores/noticeStore'

/** 저장 실패·예상하지 못한 오류, 등록·추가 완료를 화면 오른쪽 아래에 잠시 보여 준다 */
export default function NoticeToast(): React.JSX.Element | null {
  const notices = useNoticeStore((state) => state.notices)
  const dismissNotice = useNoticeStore((state) => state.dismissNotice)
  if (notices.length === 0) return null

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {notices.map((notice) => (
        <div
          key={notice.id}
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`animate-toast-enter flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm shadow-lg ${
            notice.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-950/80 dark:text-red-200'
              : notice.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/85 dark:text-emerald-200'
                : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-950/80 dark:text-blue-200'
          }`}
        >
          {notice.tone === 'error' ? (
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          ) : notice.tone === 'success' ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          ) : (
            <Info size={16} className="mt-0.5 shrink-0" />
          )}
          <span className="flex-1">{notice.message}</span>
          {notice.action && (
            <button
              type="button"
              onClick={() => {
                dismissNotice(notice.id)
                notice.action?.run()
              }}
              className="shrink-0 rounded px-1.5 py-0.5 text-xs font-bold underline-offset-2 transition hover:underline"
            >
              {notice.action.label}
            </button>
          )}
          <button
            type="button"
            onClick={() => dismissNotice(notice.id)}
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
