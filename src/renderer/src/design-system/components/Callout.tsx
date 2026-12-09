import type { LucideIcon } from 'lucide-react'
import { cx } from '../cx'
import {
  CALLOUT_ICON_PX,
  CALLOUT_TITLE_CLASS,
  calloutAsideClassName,
  calloutBodyClassName,
  calloutClassName,
  calloutIconClassName,
  type CalloutSize
} from '../recipes/callout'
import type { CalloutTone } from '../tokens/colors'

export type CalloutProps = Omit<React.ComponentProps<'div'>, 'title'> & {
  /** info 파랑 안내 · warning 앰버 주의 · danger 빨강 제한 */
  tone: CalloutTone
  /** md 모달·패널 본문 (기본), sm 확인 창 안 */
  size?: CalloutSize
  /** 글 앞 아이콘 */
  icon?: LucideIcon
  /** 굵은 제목. 있으면 children은 그 아래 옅은 본문이 된다 */
  title?: React.ReactNode
  /** 제목 줄 오른쪽 보조 글자 (title이 있을 때만) */
  aside?: React.ReactNode
}

/**
 * 안내 배너 — 모드 안내·주의·제한 메시지. 색은 tone으로만 고르고 className은 배치(여백)에만 쓴다.
 */
export function Callout({
  tone,
  size = 'md',
  icon: Icon,
  title,
  aside,
  className,
  children,
  ...rest
}: CalloutProps): React.JSX.Element {
  return (
    <div role="note" className={cx(calloutClassName(tone, size), className)} {...rest}>
      {Icon && <Icon size={CALLOUT_ICON_PX[size]} className={calloutIconClassName(tone)} />}
      <div className="min-w-0 flex-1 leading-relaxed">
        {title !== undefined ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className={CALLOUT_TITLE_CLASS}>{title}</p>
              {aside !== undefined && <span className={calloutAsideClassName(tone)}>{aside}</span>}
            </div>
            <div className={calloutBodyClassName(tone)}>{children}</div>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  )
}
