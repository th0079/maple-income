import React from 'react'
import { AlertCircle, AlertTriangle } from 'lucide-react'

/**
 * 화면 배너 (오류 표시 규칙 ②) — 그 화면의 데이터를 불러오지 못했을 때 화면 위에 띄운다.
 * - error: 전부 실패 (빨강) / warning: 일부만 실패 (주황)
 * - 문구는 utils/ipcErrorMessage의 userErrorMessage·partialFailureMessage로 만든다 (오류 원문을 넣지 않는다)
 * - `data-error-banner`는 웹 가이드 촬영이 오류 화면을 찍지 않게 확인하는 표시다
 */
export default function ErrorBanner({
  message,
  tone = 'error',
  className = 'mb-6',
  action
}: {
  message: string
  tone?: 'error' | 'warning'
  className?: string
  /** 배너 오른쪽 단추 (예: 다시 시도) */
  action?: React.ReactNode
}): React.JSX.Element {
  const Icon = tone === 'error' ? AlertCircle : AlertTriangle
  return (
    <div
      role="alert"
      data-error-banner={tone}
      className={`flex items-center gap-3 rounded-xl border p-4 ${
        tone === 'error'
          ? 'border-red-200 bg-red-50 dark:border-red-700/50 dark:bg-red-900/20'
          : 'border-amber-200 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-900/20'
      } ${className}`}
    >
      <Icon
        size={16}
        className={`shrink-0 ${tone === 'error' ? 'text-red-500' : 'text-amber-500'}`}
      />
      <p
        className={`flex-1 text-sm ${
          tone === 'error' ? 'text-red-700 dark:text-red-300' : 'text-amber-700 dark:text-amber-300'
        }`}
      >
        {message}
      </p>
      {action}
    </div>
  )
}
