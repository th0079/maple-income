import React from 'react'
import { Globe } from 'lucide-react'
import { getWorldIcon } from '../../utils/worldIcon'

/** 월드 아이콘 (모르는 월드는 지구본) */
export default function WorldIcon({
  worldName,
  size = 14,
  className = ''
}: {
  worldName: string | null | undefined
  size?: number
  className?: string
}): React.JSX.Element {
  const src = getWorldIcon(worldName)
  if (!src) return <Globe size={size} aria-hidden className={`shrink-0 opacity-70 ${className}`} />
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
