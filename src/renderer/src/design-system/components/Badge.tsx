import { cx } from '../cx'
import {
  BADGE_LEADING_LAYOUT,
  badgeClassName,
  type BadgeAppearance,
  type BadgeStyle
} from '../recipes/badge'

export type BadgeProps = Omit<React.ComponentProps<'span'>, 'children'> &
  BadgeAppearance &
  BadgeStyle & {
    children?: React.ReactNode
    /** 글자 앞 아이콘·점. 색을 따로 주지 않으면 뱃지 글자색을 따른다 */
    leading?: React.ReactNode
  }

/**
 * 범용 뱃지 — soft(라벨 칩) · stat(툴바 요약 칩) · tint(집계 뱃지).
 * 파티 인원·보스 주기·난이도·강화 기록처럼 의미가 정해진 뱃지는 DomainBadges를 쓴다.
 */
export function Badge({
  variant,
  tone,
  size,
  weight,
  leading,
  className,
  children,
  ...rest
}: BadgeProps): React.JSX.Element {
  // props 타입이 변형↔tone·size 짝을 보장하므로, 나눠 받은 값을 다시 묶을 때만 단언한다
  const appearance = { variant, tone, size } as BadgeAppearance
  return (
    <span
      className={cx(
        badgeClassName({ ...appearance, weight }),
        leading ? BADGE_LEADING_LAYOUT : null,
        className
      )}
      {...rest}
    >
      {leading}
      {children}
    </span>
  )
}
