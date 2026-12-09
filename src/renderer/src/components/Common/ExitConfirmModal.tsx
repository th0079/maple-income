import React, { useState } from 'react'
import { CloudUpload, LogOut, X } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { appApi } from '../../services/bridge'
import { Button, IconButton } from '../../design-system'

interface ExitConfirmModalProps {
  isOpen: boolean
  onClose: () => void
}

export default function ExitConfirmModal({
  isOpen,
  onClose
}: ExitConfirmModalProps): React.JSX.Element | null {
  // 이번 실행에서 바뀐 뒤 아직 클라우드에 올리지 않은 내용이 있는지 (저장할 때마다 켜지고, 클라우드 저장에 성공하면 꺼진다)
  const hasUnsavedChanges = useAuthStore((state) => state.hasUnsavedChanges)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  if (!isOpen) return null

  async function handleExit(): Promise<void> {
    await appApi.confirmExit(true)
  }

  async function handleSaveAndExit(): Promise<void> {
    setSaving(true)
    setSaveError('')
    const result = await useAuthStore.getState().syncNow()
    if (result.success) {
      await appApi.confirmExit(true)
      return
    }
    setSaveError(result.error ?? '클라우드 저장에 실패했습니다.')
    setSaving(false)
  }

  async function handleCancel(): Promise<void> {
    setSaveError('')
    onClose()
    await appApi.confirmExit(false)
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl bg-slate-900/95 border border-slate-700/70 p-6 shadow-2xl text-slate-100">
        <IconButton
          icon={X}
          tone="dark"
          size="xs"
          aria-label="취소"
          title="취소"
          onClick={handleCancel}
          className="absolute top-3 right-3"
        />

        <div className="flex items-center gap-3.5 mb-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30">
            <LogOut size={20} />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-100">앱 종료</h3>
            <p className="text-xs text-slate-400 mt-0.5">앱을 종료하시겠습니까?</p>
          </div>
        </div>

        {hasUnsavedChanges && (
          <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            이번에 앱을 켠 뒤 바뀐 내용을 아직 클라우드에 저장하지 않았습니다. 이 기기에는 그대로
            남지만, 다른 기기에서 이어서 쓰려면 클라우드에 저장하세요.
          </p>
        )}
        {saveError && <p className="mb-3 text-xs text-red-400">{saveError}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="ghost" tone="dark" onClick={handleCancel} disabled={saving}>
            취소
          </Button>
          {hasUnsavedChanges && (
            <Button
              variant="outline"
              tone="dark"
              weight="bold"
              icon={CloudUpload}
              iconSize={13}
              onClick={handleSaveAndExit}
              disabled={saving}
            >
              <span>{saving ? '저장하는 중...' : '클라우드에 저장하고 종료'}</span>
            </Button>
          )}
          <Button
            variant="glow"
            tone="blue"
            weight="bold"
            icon={LogOut}
            iconSize={13}
            onClick={handleExit}
            disabled={saving}
          >
            <span>종료</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
