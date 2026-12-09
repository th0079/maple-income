import { cx } from '../cx'
import { MODE_SWITCH_COLOR } from '../tokens/colors'
import { DESKTOP_CONTROL, DISABLED, TRANSITION } from '../tokens/interaction'
import { RADIUS } from '../tokens/spacing'
import { FONT_SIZE, FONT_WEIGHT } from '../tokens/typography'

/** 모드 스위치 크기 — md 모달 헤더 (BossConfigModal), sm 캐릭터 카드 (Dashboard) */
export type ModeSwitchSize = 'sm' | 'md'

const LABEL_SIZE: Record<ModeSwitchSize, string> = {
  sm: cx('w-12', FONT_SIZE['11px']),
  md: cx('w-13', FONT_SIZE['12px'])
}

export function modeSwitchTrackClassName(): string {
  return cx(
    'relative inline-flex items-center border p-0.5',
    RADIUS.control,
    MODE_SWITCH_COLOR.track,
    TRANSITION,
    DESKTOP_CONTROL,
    DISABLED.control
  )
}

/** 켜진 칸 뒤로 미끄러지는 바탕 */
export function modeSwitchThumbClassName(auto: boolean): string {
  return cx(
    'absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] shadow-xs transition-all duration-200 ease-out',
    RADIUS.tab,
    auto
      ? cx('left-[calc(50%+1px)]', MODE_SWITCH_COLOR.thumbAuto)
      : cx('left-0.5', MODE_SWITCH_COLOR.thumbManual)
  )
}

export function modeSwitchLabelClassName(
  size: ModeSwitchSize,
  slot: 'manual' | 'auto',
  auto: boolean
): string {
  const on = slot === 'auto' ? auto : !auto
  const onColor = slot === 'auto' ? MODE_SWITCH_COLOR.labelOnAuto : MODE_SWITCH_COLOR.labelOn
  return cx(
    'relative z-10 py-0.5 text-center transition-colors duration-150',
    slot === 'auto' && 'flex items-center justify-center gap-1',
    LABEL_SIZE[size],
    FONT_WEIGHT.semibold,
    on ? onColor : MODE_SWITCH_COLOR.labelOff
  )
}

export function modeSwitchIconClassName(auto: boolean): string {
  return cx('shrink-0', auto ? MODE_SWITCH_COLOR.iconOn : MODE_SWITCH_COLOR.iconOff)
}
