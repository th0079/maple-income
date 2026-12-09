import React, { useEffect, useState } from 'react'

/** 펼침/접힘 전환 시간 (ms) — CSS duration과 맞춘다 */
const DURATION_MS = 200

/**
 * 접이식 영역 공통 컴포넌트
 * - `grid-template-rows: 0fr ↔ 1fr` 전환으로 높이를 모르는 내용도 부드럽게 펼치고 접는다
 * - 접힌 뒤에는 내용을 언마운트해서 무거운 목록이 계속 렌더되지 않도록 한다
 * - 자식을 함수로 넘기면 펼쳐져 있는 동안에만 계산한다 (무거운 집계용)
 */
export default function Collapsible({
  open,
  children
}: {
  open: boolean
  children: React.ReactNode | (() => React.ReactNode)
}): React.JSX.Element {
  // 접는 애니메이션이 끝날 때까지는 내용을 남겨 둔다
  const [mounted, setMounted] = useState(open)

  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    const timer = setTimeout(() => setMounted(false), DURATION_MS + 20)
    return () => clearTimeout(timer)
  }, [open])

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-200 ease-out ${
        open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
      }`}
    >
      <div
        className={`overflow-hidden transition-opacity duration-200 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {mounted ? (typeof children === 'function' ? children() : children) : null}
      </div>
    </div>
  )
}
