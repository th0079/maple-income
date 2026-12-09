import { RotateCcw } from 'lucide-react'
import { Button, type ButtonSize } from '../../design-system'

/** 등록 입력란·목록 필터를 처음 값으로 되돌리는 버튼 (모든 화면에서 같은 모양) */
export default function ResetInputsButton({
  onClick,
  label = '입력 초기화',
  size = 'sm'
}: {
  onClick: () => void
  /** 입력 초기화 또는 필터 초기화 */
  label?: string
  size?: ButtonSize
}): React.JSX.Element {
  return (
    <Button
      type="button"
      variant="ghost"
      tone="neutral"
      size={size}
      weight="normal"
      icon={RotateCcw}
      onClick={onClick}
      data-reset-inputs
    >
      {label}
    </Button>
  )
}
