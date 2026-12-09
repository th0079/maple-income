import type { LucideIcon } from 'lucide-react'
import { cx } from '../cx'
import {
  buttonClassName,
  iconButtonClassName,
  type ButtonAppearance,
  type ButtonSize,
  type ButtonStyle,
  type IconButtonAppearance,
  type IconButtonSize
} from '../recipes/button'
import { ICON_GLYPH_PX } from '../tokens/spacing'

type NativeButtonProps = Omit<React.ComponentProps<'button'>, 'children'>

/** 텍스트 버튼 아이콘 크기(px) — 툴바 14, 모달 푸터·페이지 액션 16 */
const BUTTON_ICON_PX: Record<ButtonSize, number> = { xs: 12, sm: 14, md: 14, lg: 16, xl: 16 }

export type ButtonProps = NativeButtonProps &
  ButtonAppearance &
  ButtonStyle & {
    children?: React.ReactNode
    /** 글자 앞 아이콘 */
    icon?: LucideIcon
    /** 아이콘 크기(px). 기본: xs 12 · sm·md 14 · lg·xl 16 */
    iconSize?: number
  }

/**
 * 텍스트 버튼. 색·크기는 variant/tone/size로만 고르고, className은 배치(여백·폭·정렬)에만 쓴다.
 * 글자 선택 방지와 창 끌기 영역 클릭(app-no-drag)이 기본으로 들어 있고 type 기본값은 "button"이다.
 */
export function Button({
  variant,
  tone,
  size = 'md',
  weight,
  fullWidth,
  icon: Icon,
  iconSize,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps): React.JSX.Element {
  // props 타입이 변형↔tone 짝을 보장하므로, 나눠 받은 두 값을 다시 묶을 때만 단언한다
  const appearance = { variant, tone } as ButtonAppearance
  return (
    <button
      type={type}
      className={cx(buttonClassName({ ...appearance, size, weight, fullWidth }), className)}
      {...rest}
    >
      {Icon && <Icon size={iconSize ?? BUTTON_ICON_PX[size]} />}
      {children}
    </button>
  )
}

export type IconButtonProps = NativeButtonProps &
  IconButtonAppearance & {
    /** 아이콘만 있으므로 화면 낭독기용 이름이 필수 */
    'aria-label': string
    icon: LucideIcon
    /** xs p-1 · sm p-1.5 · md 32px · lg 36px (기본 sm) */
    size?: IconButtonSize
    /** 아이콘 크기(px). 기본: xs·sm 18 · md·lg 16 */
    iconSize?: number
  }

/** 아이콘 전용 버튼 (닫기·이동·삭제) */
export function IconButton({
  variant,
  tone,
  size = 'sm',
  icon: Icon,
  iconSize,
  type = 'button',
  className,
  ...rest
}: IconButtonProps): React.JSX.Element {
  const appearance = { variant, tone } as IconButtonAppearance
  return (
    <button
      type={type}
      className={cx(iconButtonClassName({ ...appearance, size }), className)}
      {...rest}
    >
      <Icon size={iconSize ?? ICON_GLYPH_PX[size]} />
    </button>
  )
}
