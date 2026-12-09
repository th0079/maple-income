import React from 'react'

/**
 * 앱 상단 가운데 알림 자리 (일간·월간 초기화·보스 파티 시작·썬데이 메이플 공지) — 여러 개가 떠도 겹치지 않고 아래로 쌓인다.
 * 빈 자리는 클릭을 막지 않는다
 */
export default function TopBannerStack({
  lowered,
  children
}: {
  /** 상단 가운데 다른 안내(API 키·데이터 불러오는 중)가 떠 있을 때 그 아래로 내린다 */
  lowered: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      data-top-banner-stack
      className={`pointer-events-none fixed left-1/2 z-[55] flex w-[26rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2 *:pointer-events-auto ${
        lowered
          ? 'top-[calc(var(--title-bar-height)_+_3.5rem)]'
          : 'top-[calc(var(--title-bar-height)_+_0.75rem)]'
      }`}
    >
      {children}
    </div>
  )
}
