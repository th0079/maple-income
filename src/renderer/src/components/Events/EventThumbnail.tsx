import React, { useEffect, useState } from 'react'
import { Gift } from 'lucide-react'
import sundayMapleSun from '../../assets/events/sunday-maple-sun.webp'
import { nexonApi } from '../../services/bridge'

/**
 * 이벤트 카드 썸네일 — Main이 홈페이지 이벤트 목록의 공식 썸네일(없으면 본문 첫 이미지의 맨 위)을 준다.
 * 잘리지 않게 그대로 담고, 이미지가 없거나 받지 못하면 기본 그림 (썬데이 메이플은 해 그림)
 */
export default function EventThumbnail({
  noticeId,
  sundayMaple
}: {
  noticeId: number
  sundayMaple: boolean
}): React.JSX.Element {
  // undefined: 받는 중 · null: 이미지 없음
  const [src, setSrc] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    nexonApi
      .getEventNoticeImage(noticeId)
      .then((dataUrl) => {
        if (alive) setSrc(dataUrl)
      })
      .catch(() => {
        if (alive) setSrc(null)
      })
    return () => {
      alive = false
    }
  }, [noticeId])

  if (src === undefined) {
    return <div className="h-full w-full animate-pulse bg-gray-200 dark:bg-gray-700" />
  }
  if (src) {
    return <img src={src} alt="" draggable={false} className="h-full w-full object-contain" />
  }
  if (sundayMaple) {
    return (
      <img
        src={sundayMapleSun}
        alt=""
        draggable={false}
        className="h-full w-full bg-[#bfe5f8] object-contain"
      />
    )
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-100 to-sky-100 text-violet-400 dark:from-violet-950/60 dark:to-sky-950/60 dark:text-violet-300/70">
      <Gift size={36} strokeWidth={1.6} />
    </div>
  )
}
