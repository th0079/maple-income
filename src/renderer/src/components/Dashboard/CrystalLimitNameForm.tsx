import React, { useState } from 'react'
import { Check, X } from 'lucide-react'
import { MAPLE_ID_NAME_MAX_LENGTH, useSettingsStore } from '../../stores/settingsStore'
import { reportPersistError } from '../../utils/errorReporting'

const ACTION_CLASS =
  'shrink-0 rounded-md border border-white/20 bg-white/15 p-0.5 text-white transition cursor-pointer hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-50'

/** 주간 결정 제한 줄의 이름 입력란 — 비워서 저장하면 원래 이름(defaultName)으로 돌아간다 */
export default function CrystalLimitNameForm({
  limitKey,
  name,
  defaultName,
  onClose
}: {
  /** 한도 묶음 키 (crystalLimitKey) */
  limitKey: string
  /** 지금 붙인 이름 (없으면 '') */
  name: string
  /** 이름을 붙이지 않았을 때의 이름 */
  defaultName: string
  onClose: () => void
}): React.JSX.Element {
  const setCrystalLimitName = useSettingsStore((state) => state.setCrystalLimitName)
  const [draft, setDraft] = useState(name)
  const [saving, setSaving] = useState(false)

  const submit = (event: React.FormEvent): void => {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setCrystalLimitName(limitKey, draft)
      .then(onClose)
      .catch((error) => {
        reportPersistError(error)
        setSaving(false)
      })
  }

  return (
    // 이름 줄보다 높은 만큼 여백을 줄여, 열고 닫아도 게이지 위치가 바뀌지 않게 한다
    <form
      data-crystal-limit-name-form
      onSubmit={submit}
      className="-mt-1 mb-0.5 flex h-[22.5px] min-w-0 items-center gap-1"
    >
      <input
        autoFocus
        aria-label={`${name || defaultName} 새 이름`}
        value={draft}
        maxLength={MAPLE_ID_NAME_MAX_LENGTH}
        placeholder={defaultName}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
        className="min-w-0 flex-1 rounded-md border border-white/25 bg-white/15 px-1.5 text-[11px] font-semibold text-white placeholder:text-white/50 outline-none! focus:border-white/60"
      />
      <button
        type="submit"
        disabled={saving}
        aria-label="이름 저장"
        title="저장"
        className={ACTION_CLASS}
      >
        <Check size={12} />
      </button>
      <button
        type="button"
        aria-label="취소"
        title="취소"
        onClick={onClose}
        className={ACTION_CLASS}
      >
        <X size={12} />
      </button>
    </form>
  )
}
