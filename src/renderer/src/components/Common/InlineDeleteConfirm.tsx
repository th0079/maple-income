import React from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '../../design-system'

interface InlineDeleteConfirmProps {
  confirming: boolean
  onRequestConfirm: () => void
  onConfirm: () => void
  onCancel: () => void
  /** 휴지통 툴팁과 확인 단추 글자 (기본 "삭제") */
  label?: string
}

/**
 * 목록 행 안에서 바로 삭제를 확인하는 인라인 컨트롤.
 * 평소에는 휴지통 아이콘만 보이다가, 클릭하면 같은 자리에서 [삭제]/[취소] 버튼으로 바뀐다.
 */
export default function InlineDeleteConfirm({
  confirming,
  onRequestConfirm,
  onConfirm,
  onCancel,
  label = '삭제'
}: InlineDeleteConfirmProps): React.JSX.Element {
  if (confirming) {
    return (
      <div className="flex items-center gap-1 justify-end">
        <Button
          tone="red"
          size="xs"
          weight="normal"
          onClick={onConfirm}
          className="whitespace-nowrap"
        >
          {label}
        </Button>
        <Button
          variant="ghost"
          tone="muted"
          size="xs"
          weight="normal"
          onClick={onCancel}
          className="whitespace-nowrap"
        >
          취소
        </Button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onRequestConfirm}
      className="text-gray-300 hover:text-red-500 transition"
      title={label}
      aria-label={label}
    >
      <Trash2 size={13} />
    </button>
  )
}
