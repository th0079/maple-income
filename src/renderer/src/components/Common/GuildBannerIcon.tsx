import React from 'react'

interface GuildBannerIconProps {
  size?: number
  className?: string
}

/**
 * 길드 깃발 아이콘 — 창끝 장식·양 끝 장식이 달린 가로대에 매단 깃발(아래가 뾰족)과 가운데 문장, 아래로 내려온 깃대.
 * lucide 아이콘과 같은 24 격자·선 굵기로 그려 글자 옆에 나란히 쓴다
 */
export default function GuildBannerIcon({
  size = 24,
  className
}: GuildBannerIconProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* 창끝 장식 */}
      <path d="M12 0.8l1.4 2.1-1.4 1.8-1.4-1.8z" fill="currentColor" strokeWidth={1} />
      {/* 가로대 (양 끝 장식) */}
      <path d="M4.5 5.5h15" />
      <circle cx="3.2" cy="5.5" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="20.8" cy="5.5" r="1.1" fill="currentColor" stroke="none" />
      {/* 깃발 */}
      <path d="M6.5 5.5v10l5.5 4 5.5-4v-10" />
      {/* 깃대 */}
      <path d="M12 19.5v3.5" />
      {/* 문장 */}
      <path d="M12 8.8l2 2.3-2 2.3-2-2.3z" fill="currentColor" strokeWidth={1} />
    </svg>
  )
}
