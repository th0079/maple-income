import { cx } from '../cx'
import { modalBarClassName } from '../recipes/modal'

type ModalBarProps = React.ComponentProps<'div'> & {
  /** 패딩을 py-4에서 py-3.5로 줄인다 (BossConfigModal) */
  compact?: boolean
}

/** 모달 헤더 띠 (제목 · 오른쪽 조작). 아래 구분선 */
export function ModalHeader({
  compact = false,
  className,
  ...rest
}: ModalBarProps): React.JSX.Element {
  return <div className={cx(modalBarClassName('header', compact), className)} {...rest} />
}

/** 헤더 아래 탭·필터·요약 칩 툴바 띠. 아래 구분선 */
export function ModalToolbar({
  className,
  ...rest
}: React.ComponentProps<'div'>): React.JSX.Element {
  return <div className={cx(modalBarClassName('toolbar'), className)} {...rest} />
}

/** 모달 푸터 띠 (상태 문구 · 취소/저장). 위 구분선 */
export function ModalFooter({
  compact = false,
  className,
  ...rest
}: ModalBarProps): React.JSX.Element {
  return <div className={cx(modalBarClassName('footer', compact), className)} {...rest} />
}
