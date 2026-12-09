import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Hand } from 'lucide-react'
import { Button } from '../../design-system'
import { manualModeSwitchLines } from '../../utils/bossModeSwitch'

/**
 * 캐릭터 보스 모드 자동 → 수동 전환 확인 (대시보드 캐릭터 카드·보스 설정 창).
 * 바깥을 누르거나 Esc를 누르면 취소한다
 */
export default function ManualModeConfirmDialog({
  characterName,
  hasManualBackup,
  onConfirm,
  onCancel
}: {
  characterName: string
  hasManualBackup: boolean
  onConfirm: () => void
  onCancel: () => void
}): React.JSX.Element {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onCancel])

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs"
      onClick={(event) => {
        // 뒤의 카드·설정 창까지 클릭이 올라가지 않게 이 창만 닫는다
        event.stopPropagation()
        onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-mode-confirm-title"
        data-manual-mode-confirm
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-gray-800"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <Hand size={18} />
          </span>
          <div className="min-w-0">
            <h3
              id="manual-mode-confirm-title"
              className="text-base font-bold text-gray-900 dark:text-gray-100"
            >
              수동 모드로 전환
            </h3>
            <p className="truncate text-xs text-gray-500 dark:text-gray-400">{characterName}</p>
          </div>
        </div>
        <ul className="mb-4 flex flex-col gap-1.5 rounded-xl bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-900/50 dark:text-gray-300">
          {manualModeSwitchLines(hasManualBackup).map((line) => (
            <li key={line} className="flex gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="lg" weight="normal" onClick={onCancel}>
            취소
          </Button>
          <Button tone="amber" size="lg" weight="medium" onClick={onConfirm}>
            수동으로 전환
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
