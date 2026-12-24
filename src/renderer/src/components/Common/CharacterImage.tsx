import React, { useState } from 'react'
import type { ZeroLook } from '@shared/types'
import { cx } from '../../design-system'
import { useZeroPair } from '../../hooks/useZeroPair'
import { ZERO_LAYOUT } from '../../utils/characterFace'
import type { ZeroPair } from '../../utils/zeroLook'

/**
 * 넥슨 캐릭터 이미지 한 장. 제로는 알파(왼쪽)·베타(오른쪽)를 같은 칸에 함께 그린다.
 * 크기·확대는 className·style로 정하고, 얼굴만 보이는 칸(CHARACTER_FACE_CLASS)은 face를 켜서 두 얼굴이 들어오게 한다
 */
export default function CharacterImage({
  src,
  alt = '',
  look,
  face = false,
  className,
  style
}: {
  src: string
  alt?: string
  /** 저장하지 않은 캐릭터(이름으로 찾은 캐릭터 등)의 제로 이미지 */
  look?: ZeroLook | null
  face?: boolean
  className?: string
  style?: React.CSSProperties
}): React.JSX.Element {
  const pair = useZeroPair(src, look)
  // 둘 중 한 장이라도 못 받으면 평소처럼 한 명만 그린다
  const [failedPair, setFailedPair] = useState<ZeroPair | null>(null)
  if (!pair || pair === failedPair) {
    // 못 받은 이미지는 숨기고, 주소가 바뀌어 다시 받으면 보여 준다 (받는 동안은 이전 그림이 남는다)
    return (
      <img
        src={src}
        alt={alt}
        draggable={false}
        className={className}
        style={style}
        onLoad={(event) => (event.currentTarget.style.display = '')}
        onError={(event) => (event.currentTarget.style.display = 'none')}
      />
    )
  }
  const layout = face ? ZERO_LAYOUT.face : ZERO_LAYOUT.body
  return (
    <span
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      data-zero-pair
      className={cx('relative block', className)}
      style={{ ...style, containerType: 'size' }}
    >
      {(['alpha', 'beta'] as const).map((form) => (
        <img
          key={form}
          src={pair[form]}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-contain"
          style={{
            transform: `translateX(${layout[form] * 100}cqmin) scale(${layout.scale})`
          }}
          onError={() => setFailedPair(pair)}
        />
      ))}
    </span>
  )
}
