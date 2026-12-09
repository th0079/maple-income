import React, { useState } from 'react'
import { Sun } from 'lucide-react'
import type { EventNotice } from '@shared/types'
import { isSundayMapleTitle } from '@shared/eventNotice'
import { nexonApi } from '../../services/bridge'
import { SUNDAY_MAPLE_PREVIEW_EVENT } from '../../utils/sundayMapleNotice'

const BUTTON_CLASS =
  'px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer disabled:opacity-50 disabled:cursor-wait'

/** 테스트 옵션: 썬데이 메이플 상단 공지 띄우기 (샘플 · 넥슨 이벤트 공지에서 찾은 실제 공지) */
export default function SundayMapleTestPanel(): React.JSX.Element {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<string | null>(null)

  const show = (notice?: EventNotice): void => {
    window.dispatchEvent(new CustomEvent(SUNDAY_MAPLE_PREVIEW_EVENT, { detail: notice }))
  }

  const showLatest = (): void => {
    setLoading(true)
    setResult(null)
    nexonApi
      .getEventNotices(true)
      .then((result) => {
        const latest = result.notices
          .filter((notice) => isSundayMapleTitle(notice.title))
          .sort((a, b) => a.noticeId - b.noticeId)
          .at(-1)
        if (!latest) {
          setResult('이벤트 공지에 썬데이 메이플이 없습니다')
          return
        }
        setResult(`#${latest.noticeId} ${latest.title}`)
        show(latest)
      })
      .catch(() => setResult('공지를 받지 못했습니다'))
      .finally(() => setLoading(false))
  }

  return (
    <div className="mt-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-5">
      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
        <Sun size={16} className="text-amber-500" />
        썬데이 메이플 공지 띄우기
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => show()} className={BUTTON_CLASS}>
          샘플 공지
        </button>
        <button type="button" onClick={showLatest} disabled={loading} className={BUTTON_CLASS}>
          {loading ? '불러오는 중…' : '실제 공지'}
        </button>
      </div>
      {result && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{result}</p>}
    </div>
  )
}
