import { Zap } from 'lucide-react'
import { cx } from '../cx'
import {
  modeSwitchIconClassName,
  modeSwitchLabelClassName,
  modeSwitchThumbClassName,
  modeSwitchTrackClassName,
  type ModeSwitchSize
} from '../recipes/modeSwitch'

export interface ModeSwitchProps {
  /** true면 자동 모드(인게임 스케줄러 연동) */
  auto: boolean
  /** 누를 때마다 호출 — 카드 클릭 등으로 번지지 않게 하려면 event.stopPropagation() */
  onToggle: (event: React.MouseEvent<HTMLButtonElement>) => void
  /** md 모달 헤더 (기본), sm 캐릭터 카드 */
  size?: ModeSwitchSize
  /** 동기화 중 등 전환을 막을 때 */
  disabled?: boolean
  /** 배치용 (여백·정렬) */
  className?: string
}

/**
 * 수동/자동 보스 추적 모드 스위치. 누를 때마다 다른 모드로 바뀐다 (role="switch", 켜짐 = 자동).
 */
export function ModeSwitch({
  auto,
  onToggle,
  size = 'md',
  disabled,
  className
}: ModeSwitchProps): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={auto}
      aria-label="자동 모드"
      title={
        auto
          ? '현재 자동 모드 (클릭 시 수동 모드로 전환)'
          : '현재 수동 모드 (클릭 시 자동 모드로 전환)'
      }
      disabled={disabled}
      onClick={onToggle}
      className={cx(modeSwitchTrackClassName(), className)}
    >
      <span aria-hidden="true" className={modeSwitchThumbClassName(auto)} />
      <span className={modeSwitchLabelClassName(size, 'manual', auto)}>수동</span>
      <span className={modeSwitchLabelClassName(size, 'auto', auto)}>
        <Zap size={11} className={modeSwitchIconClassName(auto)} />
        <span>자동</span>
      </span>
    </button>
  )
}
