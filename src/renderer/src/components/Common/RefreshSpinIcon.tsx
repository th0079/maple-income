import React from 'react'
import { RefreshCw } from 'lucide-react'
import { cx } from '../../design-system'
import type { RefreshSpin } from '../../hooks/useRefreshSpin'

/**
 * 조회·새로고침 버튼의 화살표 — 감속·가속하며 한 바퀴씩 돈다(`animate-refresh-spin`).
 * 버튼 글자는 바꾸지 않는다 (불러오는 중·조회 중 같은 글자 대신 화살표만 돈다)
 */
export default function RefreshSpinIcon({
  spin,
  size = 14,
  className
}: {
  spin: RefreshSpin
  size?: number
  className?: string
}): React.JSX.Element {
  return (
    <RefreshCw
      size={size}
      aria-hidden
      className={cx(spin.spinning && 'animate-refresh-spin', className)}
      onAnimationIteration={spin.onAnimationIteration}
    />
  )
}
