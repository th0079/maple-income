import React, { useEffect, useState } from 'react'
import { KeyRound, ServerCrash, WifiOff, Wrench, X, type LucideIcon } from 'lucide-react'
import type { NexonApiErrorNotice, NexonApiErrorNoticeKind } from '@shared/types'
import { nexonApi } from '../../services/bridge'
import { Button, IconButton } from '../../design-system'
import { requestApiKeyInput } from '../../utils/apiKeyInput'
import {
  nexonErrorCodeText,
  nexonErrorPopupContent,
  type NexonErrorTone
} from '../../utils/nexonErrorNotice'

const ICON_TONE: Record<NexonErrorTone, string> = {
  amber:
    'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  red: 'bg-red-50 text-red-600 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  slate:
    'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-700/60 dark:text-gray-300 dark:border-gray-600'
}

const ICON: Record<NexonApiErrorNoticeKind, LucideIcon> = {
  MAINTENANCE: Wrench,
  INVALID_KEY: KeyRound,
  FORBIDDEN: KeyRound,
  RATE_LIMIT: ServerCrash,
  SERVER_ERROR: ServerCrash,
  TIMEOUT: ServerCrash,
  NETWORK: WifiOff
}

/** 넥슨 API 오류 팝업 (보이는 내용만 — 열고 닫기는 NexonErrorPopup이 한다) */
export function NexonErrorPopupView({
  notice,
  onClose
}: {
  notice: NexonApiErrorNotice
  onClose: () => void
}): React.JSX.Element {
  const content = nexonErrorPopupContent(notice.kind)
  const code = nexonErrorCodeText(notice)
  return (
    <div
      role="alertdialog"
      aria-labelledby="nexon-error-title"
      data-nexon-error={notice.kind}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-800"
        onClick={(event) => event.stopPropagation()}
      >
        <IconButton
          icon={X}
          size="xs"
          tone="muted"
          aria-label="닫기"
          title="닫기"
          onClick={onClose}
          className="absolute top-3 right-3"
        />
        <div className="flex items-start gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${ICON_TONE[content.tone]}`}
          >
            {React.createElement(ICON[notice.kind], { size: 20 })}
          </div>
          <div className="min-w-0 pt-0.5">
            <h3
              id="nexon-error-title"
              className="text-base font-bold text-gray-900 dark:text-white"
            >
              {content.title}
            </h3>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{content.message}</p>
            {code && (
              <p
                data-nexon-error-code
                className="mt-2 font-mono text-[11px] text-gray-400 dark:text-gray-500"
              >
                {code}
              </p>
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          {content.apiKeyAction && (
            <Button
              variant="ghost"
              onClick={() => {
                onClose()
                requestApiKeyInput()
              }}
            >
              API 키 입력
            </Button>
          )}
          <Button onClick={onClose}>확인</Button>
        </div>
      </div>
    </div>
  )
}

/**
 * 넥슨 API가 끝내 실패하면(점검·키 오류·호출량 초과·네트워크 등) 오류 종류별 팝업을 띄운다.
 * Main이 같은 종류는 1분에 한 번만 보내고, 열려 있는 동안 새 알림이 오면 새것으로 바꾼다
 */
export default function NexonErrorPopup(): React.JSX.Element | null {
  const [notice, setNotice] = useState<NexonApiErrorNotice | null>(null)

  useEffect(() => {
    if (typeof nexonApi.onApiError !== 'function') return
    return nexonApi.onApiError((next) => setNotice(next))
  }, [])

  useEffect(() => {
    if (!notice) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setNotice(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notice])

  if (!notice) return null
  return <NexonErrorPopupView notice={notice} onClose={() => setNotice(null)} />
}
