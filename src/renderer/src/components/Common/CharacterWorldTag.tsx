import React from 'react'
import { cx } from '../../design-system'
import { formatCharacterLabel } from '../../utils/characterMeta'
import WorldIcon from './WorldIcon'

/**
 * 목록 줄의 캐릭터 표시 — `[월드 아이콘] 월드 │ 캐릭터` 한 덩어리.
 * 옆의 시각·분류·금액 같은 정보와 섞여 이어 읽히지 않도록 작은 테두리 칸에 담는다.
 * 월드를 모르면 캐릭터 이름만 담는다 (가계부·사냥 기록·드롭 기록·보관함·수익 결산이 같이 쓴다)
 */
export default function CharacterWorldTag({
  name,
  worldName,
  className
}: {
  name: string
  /** 기록 당시 월드 (없으면 빈 문자열) */
  worldName?: string | null
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={cx(
        'inline-flex max-w-full min-w-0 shrink-0 items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-1.5 py-px align-middle text-[10.5px] leading-tight dark:border-gray-700 dark:bg-gray-800/70',
        className
      )}
      title={formatCharacterLabel(name, worldName)}
    >
      {worldName && (
        <>
          <WorldIcon worldName={worldName} size={11} />
          <span className="shrink-0 text-gray-400 dark:text-gray-500">{worldName}</span>
          <span aria-hidden className="h-2.5 w-px shrink-0 bg-gray-300 dark:bg-gray-600" />
        </>
      )}
      <span className="truncate font-semibold text-gray-600 dark:text-gray-300">{name}</span>
    </span>
  )
}
