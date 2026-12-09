import { cx } from '../cx'
import {
  BUTTON_GHOST,
  BUTTON_GLOW,
  BUTTON_OUTLINE,
  BUTTON_SOLID,
  ICON_BUTTON_GHOST,
  ICON_BUTTON_OUTLINE,
  SOFT,
  type GhostTone,
  type GlowTone,
  type IconGhostTone,
  type IconOutlineTone,
  type OutlineTone,
  type SoftTone,
  type SolidTone
} from '../tokens/colors'
import { DESKTOP_CONTROL, DISABLED, TRANSITION } from '../tokens/interaction'
import {
  CONTROL_PADDING,
  GAP,
  ICON_CONTROL_SIZE,
  RADIUS,
  type ControlSize,
  type IconControlSize
} from '../tokens/spacing'
import { FONT_SIZE, FONT_WEIGHT, type FontWeightToken } from '../tokens/typography'

/**
 * 버튼 변형과 tone. 변형마다 실제 화면에 있는 tone만 고를 수 있다
 * (예: soft·glow는 tone 필수). tone `dark`는 테마와 관계없이 항상 어두운 모달용이다.
 */
export type ButtonAppearance =
  | { variant?: 'solid'; tone?: SolidTone }
  | { variant: 'soft'; tone: SoftTone }
  | { variant: 'outline'; tone?: OutlineTone }
  | { variant: 'ghost'; tone?: GhostTone }
  | { variant: 'glow'; tone: GlowTone }

export type ButtonVariant = NonNullable<ButtonAppearance['variant']>

export type ButtonSize = ControlSize

export interface ButtonStyle {
  /** 높이 xs 24 · sm 28 · md 32 · lg 36 · xl 40 (기본 md) */
  size?: ButtonSize
  /**
   * 글자 굵기 (기본 semibold). 기존 화면을 픽셀 그대로 옮길 때만 다른 값을 준다.
   * normal은 font-normal을 명시하므로, 부모가 굵기를 정하지 않은 자리에서만 "굵기 클래스 없음"과 같다.
   */
  weight?: Exclude<FontWeightToken, 'extrabold' | 'black'>
  /** 부모 폭을 채우는 블록 버튼 (`flex w-full`). 블록 부모 안에서 inline-flex의 줄 상자 여백을 피한다 */
  fullWidth?: boolean
}

const BUTTON_FONT_SIZE: Record<ButtonSize, string> = {
  xs: FONT_SIZE['12px'],
  sm: FONT_SIZE['12px'],
  md: FONT_SIZE['12px'],
  lg: FONT_SIZE['14px'],
  xl: FONT_SIZE['14px']
}

const BUTTON_GAP: Record<ButtonSize, string> = {
  xs: GAP.tight,
  sm: GAP.control,
  md: GAP.control,
  lg: GAP.control,
  xl: GAP.control
}

/** xl(페이지 주 액션)만 rounded-xl, 나머지는 기본 컨트롤 곡률 */
const BUTTON_RADIUS: Record<ButtonSize, string> = {
  xs: RADIUS.control,
  sm: RADIUS.control,
  md: RADIUS.control,
  lg: RADIUS.control,
  xl: RADIUS.panel
}

/** 변형·tone에 맞는 색 레시피 */
export function buttonColorClass(appearance: ButtonAppearance): string {
  switch (appearance.variant) {
    case 'soft':
      return SOFT[appearance.tone]
    case 'outline':
      return BUTTON_OUTLINE[appearance.tone ?? 'neutral']
    case 'ghost':
      return BUTTON_GHOST[appearance.tone ?? 'neutral']
    case 'glow':
      return BUTTON_GLOW[appearance.tone]
    default:
      return BUTTON_SOLID[appearance.tone ?? 'blue']
  }
}

/** 텍스트 버튼 className. <label> 등 button이 아닌 요소를 버튼처럼 보이게 할 때도 쓴다 */
export function buttonClassName(options: ButtonAppearance & ButtonStyle): string {
  const size = options.size ?? 'md'
  return cx(
    options.fullWidth ? 'flex w-full' : 'inline-flex',
    'items-center justify-center',
    BUTTON_GAP[size],
    BUTTON_RADIUS[size],
    CONTROL_PADDING[size],
    BUTTON_FONT_SIZE[size],
    FONT_WEIGHT[options.weight ?? 'semibold'],
    buttonColorClass(options),
    TRANSITION,
    DESKTOP_CONTROL,
    DISABLED.control
  )
}

/** 아이콘 전용 버튼 변형과 tone */
export type IconButtonAppearance =
  | { variant?: 'ghost'; tone?: IconGhostTone }
  | { variant: 'outline'; tone?: IconOutlineTone }
  /** 채운 아이콘 버튼 — 텍스트 버튼과 같은 색 (HuntingPip 타이머 시작) */
  | { variant: 'solid'; tone?: SolidTone }

export type IconButtonSize = IconControlSize

/** 36px(lg)만 rounded-xl (DropManagementPanel·IncomePage 기간 이동) */
const ICON_BUTTON_RADIUS: Record<IconButtonSize, string> = {
  xs: RADIUS.control,
  sm: RADIUS.control,
  md: RADIUS.control,
  lg: RADIUS.panel
}

export function iconButtonColorClass(appearance: IconButtonAppearance): string {
  switch (appearance.variant) {
    case 'outline':
      return ICON_BUTTON_OUTLINE[appearance.tone ?? 'neutral']
    case 'solid':
      return BUTTON_SOLID[appearance.tone ?? 'blue']
    default:
      return ICON_BUTTON_GHOST[appearance.tone ?? 'neutral']
  }
}

export function iconButtonClassName(
  options: IconButtonAppearance & { size?: IconButtonSize }
): string {
  const size = options.size ?? 'sm'
  return cx(
    'inline-flex shrink-0 items-center justify-center',
    ICON_CONTROL_SIZE[size],
    ICON_BUTTON_RADIUS[size],
    iconButtonColorClass(options),
    TRANSITION,
    DESKTOP_CONTROL,
    DISABLED.icon
  )
}
