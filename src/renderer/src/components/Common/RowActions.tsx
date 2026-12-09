import React from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import InlineDeleteConfirm from './InlineDeleteConfirm'

/**
 * 목록 줄의 편집·삭제 단추 묶음 — 앱 전체 기본 양식 (가계부·사냥 기록·카테고리 관리·드롭 아이템·계정).
 * 테두리 안에 두 단추를 구분선으로 나눠 어디를 누르는지 보이게 한다.
 * - 삭제를 줄 안에서 확인하면(onConfirmDelete를 주면) 삭제를 누른 자리가 [삭제]/[취소]로 바뀐다
 * - 확인 팝업·확인 줄을 따로 띄우는 화면은 onConfirmDelete 없이 onRequestDelete만 준다
 * - 편집할 수 없는 줄은 onEdit 없이(삭제만), 지울 수 없는 줄은 onRequestDelete 없이(편집만) 같은 상자로 그린다
 */
export default function RowActions({
  editLabel = '수정',
  editTitle = '수정',
  onEdit,
  deleteLabel = '삭제',
  deleteTitle = '삭제',
  confirmingDelete = false,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete
}: {
  /** 편집 단추 이름 (화면 낭독기) */
  editLabel?: string
  /** 편집 단추 말풍선 */
  editTitle?: string
  onEdit?: () => void
  /** 삭제 단추 이름 (화면 낭독기) */
  deleteLabel?: string
  /** 삭제 단추 말풍선과 확인 단추 글자 */
  deleteTitle?: string
  confirmingDelete?: boolean
  onRequestDelete?: () => void
  /** 주면 줄 안에서 삭제를 확인한다 */
  onConfirmDelete?: () => void
  onCancelDelete?: () => void
}): React.JSX.Element {
  if (confirmingDelete && onRequestDelete && onConfirmDelete) {
    return (
      <InlineDeleteConfirm
        confirming
        label={deleteTitle}
        onRequestConfirm={onRequestDelete}
        onConfirm={onConfirmDelete}
        onCancel={onCancelDelete ?? (() => undefined)}
      />
    )
  }

  return (
    <div
      data-row-actions
      className="inline-flex shrink-0 items-center divide-x divide-gray-200 overflow-hidden rounded-lg border border-gray-200 bg-white/70 dark:divide-gray-700 dark:border-gray-700 dark:bg-gray-800/60"
    >
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={editLabel}
          title={editTitle}
          className="flex items-center justify-center p-1.5 text-gray-400 transition hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400"
        >
          <Pencil size={13} />
        </button>
      )}
      {onRequestDelete && (
        <button
          type="button"
          onClick={onRequestDelete}
          aria-label={deleteLabel}
          title={deleteTitle}
          className="flex items-center justify-center p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
        >
          <Trash2 size={13} />
        </button>
      )}
    </div>
  )
}
