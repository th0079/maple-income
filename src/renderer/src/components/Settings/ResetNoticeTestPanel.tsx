import React from 'react'
import { RotateCcw } from 'lucide-react'
import { useResetNoticeStore } from '../../stores/resetNoticeStore'
import { getNow } from '../../utils/resetTracker'
import type { ResetNoticeKind } from '../../utils/resetNotice'

const BUTTON_CLASS =
  'px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer'

/** 테스트 옵션: 일간·월간 초기화 상단 알림 띄우기 (닫아도 기록하지 않는다) */
export default function ResetNoticeTestPanel(): React.JSX.Element {
  const show = (kind: ResetNoticeKind): void =>
    useResetNoticeStore.getState().preview(kind, getNow().getTime())

  return (
    <div className="mt-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-5">
      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
        <RotateCcw size={16} className="text-emerald-500" />
        초기화 알림 띄우기
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => show('daily')} className={BUTTON_CLASS}>
          일간 초기화
        </button>
        <button type="button" onClick={() => show('monthly')} className={BUTTON_CLASS}>
          월간 초기화
        </button>
      </div>
    </div>
  )
}
