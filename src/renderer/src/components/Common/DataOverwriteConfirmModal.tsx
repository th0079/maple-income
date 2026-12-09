import React from 'react'
import { Loader2, TriangleAlert, X } from 'lucide-react'
import { Button, IconButton } from '../../design-system'

interface DataOverwriteConfirmModalProps {
  isOpen: boolean
  title: string
  icon: React.ReactNode
  children: React.ReactNode
  confirmLabel: string
  isProcessing?: boolean
  confirmDisabled?: boolean
  onConfirm: () => void
  onClose: () => void
}

/** 현재 기기의 데이터를 덮어쓰는 작업(클라우드 불러오기, 백업 파일 가져오기) 전 확인 팝업 */
export default function DataOverwriteConfirmModal({
  isOpen,
  title,
  icon,
  children,
  confirmLabel,
  isProcessing = false,
  confirmDisabled = false,
  onConfirm,
  onClose
}: DataOverwriteConfirmModalProps): React.JSX.Element | null {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md rounded-2xl bg-slate-900/95 border border-slate-700/70 p-6 shadow-2xl text-slate-100">
        <IconButton
          icon={X}
          tone="dark"
          size="xs"
          aria-label="취소"
          title="취소"
          onClick={onClose}
          disabled={isProcessing}
          className="absolute top-3 right-3"
        />

        <div className="flex items-center gap-3.5 mb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
            {icon}
          </div>
          <h3 className="text-base font-bold text-slate-100">{title}</h3>
        </div>

        <div className="space-y-3 text-xs text-slate-300 leading-relaxed">{children}</div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-[11px] text-rose-300 leading-relaxed">
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <span>
            현재 기기에 있는 데이터는 사라질 수 있습니다. 필요하면 먼저 백업 파일로 내보내 두세요.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2 pt-5">
          <Button variant="ghost" tone="dark" onClick={onClose} disabled={isProcessing}>
            취소
          </Button>
          <Button
            variant="glow"
            tone="amber"
            weight="bold"
            onClick={onConfirm}
            disabled={isProcessing || confirmDisabled}
          >
            {isProcessing && <Loader2 size={13} className="animate-spin" />}
            <span>{confirmLabel}</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
