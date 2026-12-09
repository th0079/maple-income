import { Star } from 'lucide-react'
import type { EquipItem } from '../../CharacterEquipment/types'
import EquipmentWindowPicker from './EquipmentWindowPicker'
import { getStarforcePick } from '../lib/calculatorInput'

export interface PickedEquipment {
  key: string
  level: number
  star: number
  item: EquipItem
}

/** 스타포스 기댓값 계산의 내 장비 — 누르면 장비 레벨·현재 별을 채운다 (강화할 수 없는 장비는 흐리게) */
export default function StarforceEquipmentPicker({
  selectedKey,
  onPick
}: {
  selectedKey: string | null
  onPick: (picked: PickedEquipment) => void
}): React.JSX.Element {
  return (
    <EquipmentWindowPicker
      selectedKey={selectedKey}
      describe={(item) => {
        const pick = getStarforcePick(item)
        if (!pick) return null
        return {
          title: `${item.item_name} · Lv.${pick.level} · ${pick.star}성`,
          badge:
            pick.star > 0 ? (
              <span className="absolute -right-1.5 -bottom-1.5 flex items-center gap-px rounded-full bg-gray-900 py-0.5 pr-1.5 pl-1 text-[11px] leading-none font-bold text-white tabular-nums shadow ring-2 ring-white dark:bg-black dark:ring-gray-800">
                <Star size={9} className="fill-amber-400 text-amber-400" />
                {pick.star}
              </span>
            ) : undefined
        }
      }}
      onPick={(item, key) => {
        const pick = getStarforcePick(item)
        if (pick) onPick({ key, ...pick, item })
      }}
    />
  )
}
