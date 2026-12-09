import React, { useState } from 'react'
import { Check, X } from 'lucide-react'
import { PROFILE_LABEL_MAX_LENGTH, type ProfileActionResult } from '@shared/types'
import { Button, IconButton } from '../../design-system'

/**
 * 새 계정 이름 입력 (사이드바 계정 메뉴·설정 계정 목록 공용).
 * 만들기를 누르면 onSubmit을 기다리고, 실패하면 그 자리에 이유를 보여 준다
 */
export default function NewAccountForm({
  defaultLabel,
  submitLabel = '만들기',
  onSubmit,
  onCancel
}: {
  defaultLabel: string
  submitLabel?: string
  onSubmit: (label: string) => Promise<ProfileActionResult>
  onCancel: () => void
}): React.JSX.Element {
  const [label, setLabel] = useState(defaultLabel)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const submit = async (): Promise<void> => {
    if (pending) return
    setPending(true)
    setError(null)
    const result = await onSubmit(label)
    setPending(false)
    if (!result.success) setError(result.error ?? '계정을 만들지 못했습니다.')
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      className="space-y-1.5"
    >
      <div className="flex items-center gap-1.5">
        <input
          autoFocus
          aria-label="새 계정 이름"
          value={label}
          maxLength={PROFILE_LABEL_MAX_LENGTH}
          onChange={(event) => setLabel(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              onCancel()
            }
          }}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 focus:border-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
        />
        <Button type="submit" size="sm" icon={Check} iconSize={12} disabled={pending}>
          {submitLabel}
        </Button>
        <IconButton icon={X} aria-label="취소" title="취소" onClick={onCancel} />
      </div>
      {error && <p className="text-[11px] text-rose-500 dark:text-rose-400">{error}</p>}
    </form>
  )
}
