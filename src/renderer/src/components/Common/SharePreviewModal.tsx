import React from 'react'
import { Download, ImageDown, X } from 'lucide-react'
import { Button, IconButton } from '../../design-system'

/**
 * 수익 이미지 미리보기 모달
 * - 만들어진 이미지를 먼저 보여주고 저장/취소를 고르게 한다
 */
export default function SharePreviewModal({
  imageDataUrl,
  saving,
  title = '주간 수익 이미지',
  extraControls,
  onSave,
  onClose
}: {
  imageDataUrl: string
  saving: boolean
  /** 모달 제목 (기본값: 주간 수익 이미지) */
  title?: string
  /** 하단 왼쪽에 놓을 페이지별 추가 조작 (예: 캐릭터명 가리기) */
  extraControls?: React.ReactNode
  onSave: () => void
  onClose: () => void
}): React.JSX.Element {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/95 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-700/70 px-5 py-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <ImageDown size={16} className="text-emerald-400" />
            {title}
          </h3>
          <IconButton
            icon={X}
            tone="dark"
            size="xs"
            iconSize={16}
            aria-label="닫기"
            onClick={onClose}
          />
        </div>

        <div className="bg-slate-950/40 p-5">
          <img
            src={imageDataUrl}
            alt={`${title} 미리보기`}
            draggable={false}
            // 이미지가 길어도 저장 버튼이 화면 밖으로 밀리지 않게 창 높이에 맞춘다
            className="mx-auto max-h-[calc(100vh-13rem)] max-w-full rounded-xl shadow-lg"
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-700/70 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">{extraControls}</div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" tone="dark" onClick={onClose}>
              취소하기
            </Button>
            <Button
              variant="glow"
              tone="emerald"
              weight="bold"
              icon={Download}
              onClick={onSave}
              disabled={saving}
            >
              {saving ? '저장 중...' : '저장하기'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
