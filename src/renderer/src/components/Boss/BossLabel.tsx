import React from 'react'
import type { Difficulty, ResetType } from '@shared/types'
import { BossCycleTag, DifficultyBadge, cx } from '../../design-system'
import { getBossImageUrl } from '../../registries/boss'

/** 보스 이미지 · 이름 · 난이도 (월간·시즌은 꼬리표) — 보스 페이지 표의 첫 칸 */
export default function BossLabel({
  name,
  difficulty,
  resetType,
  className
}: {
  name: string
  difficulty: Difficulty | (string & Record<never, never>)
  resetType?: ResetType
  className?: string
}): React.JSX.Element {
  const imageUrl = getBossImageUrl(name)
  return (
    <span className={cx('flex min-w-0 items-center gap-2', className)}>
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          className="h-7 w-7 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span className="h-7 w-7 shrink-0 rounded-lg bg-gray-200 dark:bg-gray-700" />
      )}
      <span className="truncate text-sm font-semibold text-gray-800 dark:text-gray-100">
        {name}
      </span>
      <DifficultyBadge difficulty={difficulty} className="shrink-0" />
      {(resetType === 'monthly' || resetType === 'seasonal') && (
        <BossCycleTag cycle={resetType} className="shrink-0" />
      )}
    </span>
  )
}
