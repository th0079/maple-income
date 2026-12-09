import React, { useState } from 'react'
import { Package } from 'lucide-react'
import type { Difficulty } from '@shared/types'
import { getBossRewardSummary, type BossRewardSummaryItem } from '../../utils/bossRewardData'

function RewardTile({ item }: { item: BossRewardSummaryItem }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const label = item.count !== undefined ? `${item.name} ${item.count}` : item.name
  return (
    <li className="relative flex h-6 w-6 items-center justify-center" title={label}>
      {item.image && !failed ? (
        <img
          src={item.image}
          alt={label}
          draggable={false}
          className="h-full w-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <Package size={12} className="text-gray-500" aria-label={label} />
      )}
      {item.count !== undefined && (
        <span
          className={`absolute -bottom-1 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-white px-0.5 text-[8px] font-bold leading-none tabular-nums shadow ring-1 ring-gray-200 dark:ring-0 ${
            item.kind === 'solErda' ? 'text-blue-500' : 'text-red-500'
          }`}
        >
          {item.count}
        </span>
      )}
    </li>
  )
}

/** 보스 보상 목록: 그 난이도의 주요 드롭·고유 재료·메멘토 큐브·에리온의 조각·솔 에르다의 기운 (한 줄 최대 6칸) */
export default function BossRewardList({
  bossName,
  difficulty
}: {
  bossName: string
  difficulty: Difficulty
}): React.JSX.Element {
  const items = getBossRewardSummary(bossName, difficulty)
  if (items.length === 0) {
    return <p className="text-[11px] text-gray-500 dark:text-gray-400">보상 정보 없음</p>
  }
  return (
    <ul
      aria-label={`${bossName} ${difficulty} 보상`}
      style={{ gridTemplateColumns: `repeat(${Math.min(items.length, 6)}, 1.5rem)` }}
      className="grid gap-x-2 gap-y-1.5"
    >
      {items.map((item) => (
        <RewardTile key={item.name} item={item} />
      ))}
    </ul>
  )
}
