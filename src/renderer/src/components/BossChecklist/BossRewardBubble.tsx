import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Difficulty } from '@shared/types'
import BossRewardList from './BossRewardList'
import { placeBubble, type BubblePlacement } from './bubblePlacement'

/** 보스 카드에 마우스를 올리면 카드 위에 뜨는 보상 말풍선 (내용 크기) */
export default function BossRewardBubble({
  bossName,
  difficulty,
  anchor
}: {
  bossName: string
  difficulty: Difficulty
  anchor: HTMLElement
}): React.JSX.Element {
  const bubbleRef = useRef<HTMLDivElement>(null)
  const [placement, setPlacement] = useState<BubblePlacement | null>(null)

  useLayoutEffect(() => {
    const update = (): void => {
      const bubble = bubbleRef.current
      if (!bubble) return
      setPlacement(
        placeBubble(
          anchor.getBoundingClientRect(),
          { width: bubble.offsetWidth, height: bubble.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight }
        )
      )
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [anchor, bossName, difficulty])

  return createPortal(
    <div
      ref={bubbleRef}
      role="tooltip"
      style={
        placement
          ? { top: placement.top, left: placement.left }
          : { top: 0, left: 0, visibility: 'hidden' }
      }
      className="pointer-events-none fixed z-[55] w-max rounded-lg border border-gray-200 bg-white px-2 py-1.5 shadow-xl dark:border-gray-700 dark:bg-gray-800"
    >
      <BossRewardList bossName={bossName} difficulty={difficulty} />
      {placement && (
        <span
          aria-hidden
          style={{ left: placement.arrowLeft }}
          className={`absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800 ${
            placement.side === 'above'
              ? '-bottom-[5px] border-r border-b'
              : '-top-[5px] border-l border-t'
          }`}
        />
      )}
    </div>,
    document.body
  )
}
