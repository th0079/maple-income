import React, { useState } from 'react'
import { Package } from 'lucide-react'
import type { DropItem } from '@shared/types'
import { Badge } from '../../design-system'
import CharacterWorldTag from '../Common/CharacterWorldTag'
import { getDropImage } from '../../utils/dropItemImage'
import { formatMeso } from '../../utils/incomeCalculator'
import { recordedAtLabel, weekLabel } from '../../utils/incomePage'
import { computePartyDropTradeSendAmount, distributionStatusLabel } from '../../utils/partyDrops'
import { buildSettlementGroups, type DropSettlementEntry } from '../../utils/dropSettlement'
import PartyDistributionChecklist from './PartyDistributionChecklist'

/** 처음 보여 주는 줄 수 (나머지는 더 보기) */
const PREVIEW_COUNT = 20

const STATUS = {
  sold: { label: '판매', tone: 'emerald' },
  used: { label: '사용', tone: 'slate' },
  stored: { label: '보관', tone: 'amber' }
} as const

/** 캐릭터 묶음 한 칸을 그리는 데 필요한 값 */
export interface SettlementGroupView {
  characterId: string
  characterName: string
  recordedWorld?: string
  summary: React.ReactNode
  rowCount: number
  /** 앞에서부터 limit개의 목록 줄 */
  renderRows: (limit: number) => React.ReactNode
}

interface DropSettlementPanelProps {
  entries: readonly DropSettlementEntry[]
  items: readonly DropItem[]
  emptyMessage: string
  resolveWorld: (
    characterId: string,
    recordedWorld?: string
  ) => React.ComponentProps<typeof CharacterWorldTag>['worldName']
  /** 캐릭터별로 묶을 때 묶음을 그리는 함수 (없으면 건별 나열) */
  renderGroup?: (group: SettlementGroupView) => React.JSX.Element
  onToggleMember: (entry: DropSettlementEntry, memberName: string) => void
  onToggleAll: (entry: DropSettlementEntry, settled: boolean) => void
}

/** 정산 내역 (드롭 기록의 탭): 판매·사용·보관 아이템의 파티 분배 정산을 한곳에서 체크한다 */
export default function DropSettlementPanel({
  entries,
  items,
  emptyMessage,
  resolveWorld,
  renderGroup,
  onToggleMember,
  onToggleAll
}: DropSettlementPanelProps): React.JSX.Element {
  const [showAll, setShowAll] = useState(false)

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 py-10 text-center dark:border-gray-700">
        <Package size={28} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />
        <p className="text-sm font-medium text-gray-600 dark:text-gray-400">{emptyMessage}</p>
      </div>
    )
  }

  function renderRow(entry: DropSettlementEntry, showCharacter: boolean): React.JSX.Element {
    const imageUrl =
      getDropImage(entry.name) ?? items.find((item) => item.id === entry.itemId)?.iconUrl
    const status = STATUS[entry.status]
    return (
      <li key={entry.id}>
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            {imageUrl ? (
              <img src={imageUrl} alt={entry.name} className="h-full w-full object-contain p-0.5" />
            ) : (
              <Package size={16} className="text-blue-500 dark:text-emerald-300" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate">
              <p
                className="truncate text-sm font-semibold text-gray-900 dark:text-white"
                title={entry.name}
              >
                {entry.name}
                {entry.qty > 1 ? ` ×${entry.qty}` : ''}
              </p>
              <Badge variant="soft" tone={status.tone} size="sm" className="shrink-0">
                {status.label}
              </Badge>
              {entry.partyTitle && (
                <Badge variant="soft" tone="violet" size="sm" className="shrink-0">
                  {entry.partyTitle}
                </Badge>
              )}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden text-[11px] text-gray-500 dark:text-gray-400">
              <span className="w-[34px] shrink-0 rounded-full bg-blue-50 py-0.5 text-center font-semibold tabular-nums text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                {entry.partySize}인
              </span>
              {showCharacter && (
                <CharacterWorldTag
                  name={entry.characterName}
                  worldName={resolveWorld(entry.characterId, entry.worldName)}
                />
              )}
              <span className="shrink-0 tabular-nums">
                {entry.recordedAt ? recordedAtLabel(entry.recordedAt) : weekLabel(entry.weekKey)}
              </span>
              {entry.salePrice && entry.salePrice > 0 ? (
                <span className="truncate tabular-nums">
                  · {entry.status === 'sold' ? '판매가' : '기준'} {formatMeso(entry.salePrice)}
                </span>
              ) : null}
            </div>
          </div>
          <Badge
            variant="soft"
            tone={entry.pendingCount > 0 ? 'amber' : 'emerald'}
            size="sm"
            className="shrink-0 tabular-nums"
          >
            {distributionStatusLabel(entry.distributions)}
          </Badge>
        </div>
        <PartyDistributionChecklist
          distributions={entry.distributions}
          tradeSendAmount={computePartyDropTradeSendAmount(
            entry.salePrice,
            entry.feeRate,
            entry.partySize
          )}
          partySize={entry.partySize}
          salePrice={entry.salePrice}
          feeRate={entry.feeRate}
          myShare={entry.myShare}
          onToggleMember={(memberName) => onToggleMember(entry, memberName)}
          onToggleAll={(settled) => onToggleAll(entry, settled)}
        />
      </li>
    )
  }

  if (renderGroup) {
    return (
      <div className="space-y-3">
        {buildSettlementGroups(entries).map((group) =>
          renderGroup({
            characterId: group.characterId,
            characterName: group.characterName,
            recordedWorld: group.entries[0]?.worldName,
            summary: (
              <>
                {group.pendingSendCount > 0 && (
                  <Badge variant="soft" tone="amber" size="sm" className="tabular-nums">
                    미정산 {group.pendingSendCount}건
                  </Badge>
                )}
                {group.pendingReceiveCount > 0 && (
                  <Badge variant="soft" tone="amber" size="sm" className="tabular-nums">
                    미수령 {group.pendingReceiveCount}건
                  </Badge>
                )}
              </>
            ),
            rowCount: group.entries.length,
            renderRows: (limit) =>
              group.entries.slice(0, limit).map((entry) => renderRow(entry, false))
          })
        )}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white/70 dark:border-gray-700 dark:bg-gray-900/30">
      <ul className="divide-y divide-gray-100 dark:divide-gray-700/70">
        {(showAll ? entries : entries.slice(0, PREVIEW_COUNT)).map((entry) =>
          renderRow(entry, true)
        )}
      </ul>
      {entries.length > PREVIEW_COUNT && (
        <button
          type="button"
          onClick={() => setShowAll((current) => !current)}
          className="w-full border-t border-gray-100 px-3 py-2 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-50/60 dark:border-gray-700/70 dark:text-blue-300 dark:hover:bg-blue-950/20"
        >
          {showAll ? '접기' : `더 보기 (+${entries.length - PREVIEW_COUNT})`}
        </button>
      )}
    </div>
  )
}
