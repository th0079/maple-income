import React from 'react'
import { parseMesoInput, toKoreanAmount } from '../../utils/koreanNumber'

interface KoreanAmountHintProps {
  value: string
  className?: string
}

/**
 * 콤마 포맷 금액 입력값을 조/억/만 단위 한국어로 실시간 표시한다.
 * 절대 위치로 렌더링되어 기존 레이아웃의 높이/위치에 영향을 주지 않는다.
 * 부모 요소는 반드시 position: relative 여야 한다.
 */
export default function KoreanAmountHint({
  value,
  className = ''
}: KoreanAmountHintProps): React.JSX.Element | null {
  const num = parseMesoInput(value)
  if (!num || Math.abs(num) < 10000) return null
  return (
    <p
      className={`pointer-events-none absolute right-0 top-full z-10 mt-0.5 truncate whitespace-nowrap text-right text-[10px] text-gray-400 dark:text-gray-500 ${className}`}
    >
      {toKoreanAmount(num)}
    </p>
  )
}
