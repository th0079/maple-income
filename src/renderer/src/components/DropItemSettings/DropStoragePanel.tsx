import React, { useEffect, useMemo, useState } from 'react'
import { Archive, Coins, Package, PackageCheck, StickyNote, Trash2, X } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import type { BossPartyMemo, DropStorageItem } from '@shared/types'
import { useCharacterStore } from '../../stores/characterStore'
import { useDropStore } from '../../stores/dropStore'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess, notifyUndoable } from '../../stores/noticeStore'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { reportPersistError } from '../../utils/errorReporting'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import { feeOf } from '../../utils/partySplit'
import { getDropImage } from '../../utils/dropItemImage'
import { recordedAtLabel } from '../../utils/incomePage'
import { buildStorageOverview } from '../../utils/dropAnalytics'
import {
  applyPartyWeightOverrides,
  buildFallbackDistributions,
  buildInitialDistributions,
  computePartyDropShare,
  computePartyDropTradeSendAmount,
  deriveStoredWeightOverrides,
  formatSharePercent,
  getAdjustablePartyMembers,
  getPartyMemberCountForDrop,
  getPendingDistributionCount,
  getSellerShareMember,
  sortPartiesForDropForm,
  withoutDistributionAmounts,
  type PartyWeightOverrides
} from '../../utils/partyDrops'
import PartyDistributionChecklist from './PartyDistributionChecklist'
import PartyShareWeightEditor from './PartyShareWeightEditor'
import { getNow } from '../../utils/resetTracker'
import { useFreshIds } from '../../hooks/useFreshIds'
import { useWorldScope } from '../../hooks/useWorldScope'
import CharacterWorldTag from '../Common/CharacterWorldTag'
import { scopeRecords } from '../../utils/worldScope'
import {
  Button,
  Checkbox,
  FilterTabs,
  IconButton,
  cx,
  type FilterTabOption
} from '../../design-system'

type FeeRateString = '0.05' | '0.03'
type UseFeeRateString = '0' | '0.03' | '0.05'

const FEE_RATE_OPTIONS: FilterTabOption<FeeRateString>[] = [
  { value: '0.05', label: '5%' },
  { value: '0.03', label: '3% (PC방/MVP)' }
]

const USE_FEE_RATE_OPTIONS: FilterTabOption<UseFeeRateString>[] = [
  { value: '0', label: '없음' },
  { value: '0.03', label: '3%' },
  { value: '0.05', label: '5%' }
]

function useEscapeToClose(onClose: () => void): void {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])
}

interface StorageItemView {
  entry: DropStorageItem
  name: string
  characterName: string
  /** 아이템을 얻은 월드 (모르면 빈 문자열) */
  worldName: string
  imageUrl?: string
  acquiredLabel: string
  /** 판매 금액 입력 기본값 (지금 시세) */
  currentPrice: number
}

function ItemImage({ view, size }: { view: StorageItemView; size: string }): React.JSX.Element {
  return (
    <div
      className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-900`}
    >
      {view.imageUrl ? (
        <img src={view.imageUrl} alt={view.name} className="h-full w-full object-contain p-1" />
      ) : (
        <Package size={20} className="text-blue-500 dark:text-emerald-300" />
      )}
    </div>
  )
}

function StorageDialogItemCard({ view }: { view: StorageItemView }): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
      <ItemImage view={view} size="h-12 w-12" />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{view.name}</p>
        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
          <CharacterWorldTag
            name={view.characterName}
            worldName={view.worldName}
            className="mr-1.5"
          />
          {view.acquiredLabel} 획득
        </p>
      </div>
    </div>
  )
}

function StoragePartyField({
  sortedParties,
  selectedPartyId,
  selectedPartyLootRule,
  entryPartyTitle,
  focusRingClass,
  onSelectParty
}: {
  sortedParties: BossPartyMemo[]
  selectedPartyId: string
  selectedPartyLootRule?: string
  entryPartyTitle?: string
  focusRingClass: string
  onSelectParty: (partyId: string) => void
}): React.JSX.Element | null {
  if (sortedParties.length === 0 && !(selectedPartyId && entryPartyTitle)) return null
  return (
    <div className="col-span-2 flex flex-col gap-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-gray-500 dark:text-gray-400">내 파티 (선택)</span>
        {selectedPartyLootRule && (
          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
            분배 · {selectedPartyLootRule}
          </span>
        )}
      </div>
      <select
        value={selectedPartyId}
        onChange={(event) => onSelectParty(event.target.value)}
        aria-label="내 파티"
        className={`w-full rounded-xl border border-gray-300 bg-white px-2.5 py-2 text-xs focus:outline-none focus:ring-2 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 ${focusRingClass}`}
      >
        <option value="">파티 미선택</option>
        {selectedPartyId &&
          !sortedParties.some((p) => p.id === selectedPartyId) &&
          entryPartyTitle && <option value={selectedPartyId}>{entryPartyTitle}</option>}
        {sortedParties.map((party) => {
          const memberCount = getPartyMemberCountForDrop(party)
          return (
            <option key={party.id} value={party.id}>
              {party.title}
              {party.characterName ? ` (${party.characterName})` : ''}
              {memberCount ? ` · ${memberCount}인` : ''}
            </option>
          )
        })}
      </select>
    </div>
  )
}

/** 보관함 아이템 판매 등록: 판매한 시점(이번 주)의 드롭 수익으로 들어간다 */
function StorageSaleDialog({
  view,
  onClose,
  onSold
}: {
  view: StorageItemView
  onClose: () => void
  /** 판매를 등록했을 때 (닫기와 구분) */
  onSold: () => void
}): React.JSX.Element {
  const { sellFromStorage, updateItem, hasPricedItem } = useDropStore(
    useShallow((state) => ({
      sellFromStorage: state.sellFromStorage,
      updateItem: state.updateItem,
      // 시세 목록에서 지운 아이템이면 시세를 고칠 수 없다
      hasPricedItem: state.items.some((item) => item.id === view.entry.dropItemId)
    }))
  )
  const characters = useCharacterStore((state) => state.characters)
  const bossParties = useNotesStore((state) => state.data.bossParties)
  const [salePriceInput, setSalePriceInput] = useState(
    view.currentPrice > 0 ? formatMesoInput(String(view.currentPrice)) : ''
  )
  const [feeRate, setFeeRate] = useState<FeeRateString>('0.05')
  const [selectedPartyId, setSelectedPartyId] = useState(view.entry.partyId ?? '')
  const [partySize, setPartySize] = useState(Math.max(1, view.entry.partySize ?? 1))
  const [splitExcluded, setSplitExcluded] = useState(Boolean(view.entry.splitExcluded))
  /** 이번 분배에서만 바꾼 배율 (파티 설정은 그대로, 0이면 빠진다) */
  const [weightOverrides, setWeightOverrides] = useState<PartyWeightOverrides>(() =>
    deriveStoredWeightOverrides(
      view.entry,
      bossParties.find((party) => party.id === view.entry.partyId),
      characters
    )
  )
  const [memo, setMemo] = useState(view.entry.memo ?? '')
  const [syncItemPrice, setSyncItemPrice] = useState(true)
  const [saving, setSaving] = useState(false)
  useEscapeToClose(onClose)

  const sortedParties = useMemo(
    () => sortPartiesForDropForm(bossParties, view.entry.characterId),
    [bossParties, view.entry.characterId]
  )
  const selectedParty = useMemo(
    () => bossParties.find((party) => party.id === selectedPartyId),
    [bossParties, selectedPartyId]
  )

  function handleSelectParty(partyId: string): void {
    setSelectedPartyId(partyId)
    setWeightOverrides({})
    const party = bossParties.find((candidate) => candidate.id === partyId)
    if (!party) return
    const count = getPartyMemberCountForDrop(party)
    if (count !== null) setPartySize(count)
  }

  const sellerCharacterName = characters.find(
    (character) => character.id === view.entry.characterId
  )?.name
  const isSplitExcluded = partySize > 1 && splitExcluded
  // 지운 파티의 아이템이면 보관할 때의 파티원·정산 체크를 이어 쓴다 (금액은 지금 입력한 값의 균등 분배)
  const storedMembers =
    !selectedParty &&
    selectedPartyId !== '' &&
    selectedPartyId === view.entry.partyId &&
    partySize > 1 &&
    partySize === view.entry.partySize &&
    view.entry.distributions
      ? withoutDistributionAmounts(view.entry.distributions)
      : undefined
  const adjustable = splitExcluded
    ? []
    : getAdjustablePartyMembers(selectedParty, characters, partySize, sellerCharacterName)
  const sellerMember = splitExcluded
    ? null
    : getSellerShareMember(selectedParty, characters, partySize, sellerCharacterName)
  // 이번 분배에서만 바꾼 배율을 넣은 파티
  const splitParty = applyPartyWeightOverrides(
    selectedParty,
    sellerMember ? [sellerMember, ...adjustable] : adjustable,
    weightOverrides
  )
  const salePrice = parseMesoInput(salePriceInput)
  const numericFeeRate = Number(feeRate)
  const saleFee = feeOf(salePrice, numericFeeRate, true)
  const partyShare = computePartyDropShare({
    salePrice,
    feeRate: numericFeeRate,
    partySize,
    splitExcluded: isSplitExcluded,
    party: splitParty,
    ownCharacters: characters,
    sellerCharacterName
  })
  const share = partyShare.unitIncome

  async function handleSubmit(): Promise<void> {
    if (salePrice <= 0 || saving) return
    setSaving(true)
    try {
      // 드롭 기록 폼과 같이, 판매한 금액을 지금 시세로도 반영할 수 있다
      if (syncItemPrice && hasPricedItem) {
        await updateItem(view.entry.dropItemId, { price: salePrice })
      }
      const distributions =
        !isSplitExcluded && selectedParty && partySize > 1
          ? buildInitialDistributions(splitParty!, characters, sellerCharacterName, {
              salePrice,
              feeRate: numericFeeRate,
              partySize
            })
          : !isSplitExcluded
            ? storedMembers
            : undefined
      const resolvedPartyId = selectedParty
        ? selectedParty.id
        : selectedPartyId && selectedPartyId === view.entry.partyId
          ? view.entry.partyId
          : undefined
      const resolvedPartyTitle = selectedParty
        ? selectedParty.title
        : selectedPartyId && selectedPartyId === view.entry.partyId
          ? view.entry.partyTitle
          : undefined
      await sellFromStorage(view.entry.id, {
        salePrice,
        feeRate: numericFeeRate,
        netProceeds: partyShare.recordBase,
        partySize,
        partyId: resolvedPartyId,
        partyTitle: resolvedPartyTitle,
        splitExcluded: isSplitExcluded ? true : undefined,
        distributions: distributions?.length ? distributions : undefined,
        memo
      })
      notifySuccess(`${view.name} 판매 등록 · ${formatMeso(share)}`)
      onSold()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="아이템 판매 등록"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Coins size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                아이템 판매 등록
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                판매 수익은 이번 주(판매한 주) 드롭 수익에 들어갑니다.
              </p>
            </div>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        <div className="space-y-4 px-5 py-4">
          <StorageDialogItemCard view={view} />

          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 flex flex-col gap-1.5 text-xs">
              <span className="text-gray-500 dark:text-gray-400">판매 금액</span>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={salePriceInput}
                  onChange={(event) => setSalePriceInput(formatMesoInput(event.target.value))}
                  placeholder="판매 금액"
                  className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
                <KoreanAmountHint value={salePriceInput} />
              </div>
            </label>
            {hasPricedItem && (
              <Checkbox
                checked={syncItemPrice}
                onChange={setSyncItemPrice}
                label="판매 금액을 현재 시세로 등록"
                className="col-span-2 mt-2"
              />
            )}
            <div className="flex flex-col gap-1.5 text-xs">
              <span className="text-gray-500 dark:text-gray-400">판매 수수료</span>
              <div className="flex h-[34px] items-center">
                <FilterTabs
                  size="sm"
                  options={FEE_RATE_OPTIONS}
                  value={feeRate}
                  onChange={setFeeRate}
                  aria-label="판매 수수료율"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500 dark:text-gray-400">파티원</span>
                {partySize > 1 && (
                  <Checkbox checked={splitExcluded} onChange={setSplitExcluded} label="분배 제외" />
                )}
              </div>
              <select
                value={partySize}
                onChange={(event) => setPartySize(Number(event.target.value))}
                aria-label="파티원"
                className="w-full rounded-xl border border-gray-300 bg-white px-2.5 py-2 text-xs dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                {Array.from({ length: 6 }, (_, index) => index + 1).map((size) => (
                  <option key={size} value={size}>
                    {size}인
                  </option>
                ))}
              </select>
            </div>
            <StoragePartyField
              sortedParties={sortedParties}
              selectedPartyId={selectedPartyId}
              selectedPartyLootRule={selectedParty?.lootRule}
              entryPartyTitle={view.entry.partyTitle}
              focusRingClass="focus:ring-emerald-400"
              onSelectParty={handleSelectParty}
            />
            {adjustable.length > 0 && (
              <div className="col-span-2">
                <PartyShareWeightEditor
                  seller={sellerMember}
                  members={adjustable}
                  overrides={weightOverrides}
                  onChange={setWeightOverrides}
                />
              </div>
            )}
            <label className="col-span-2 flex flex-col gap-1.5 text-xs">
              <span className="text-gray-500 dark:text-gray-400">메모</span>
              <input
                type="text"
                value={memo}
                onChange={(event) => setMemo(event.target.value)}
                placeholder="선택 입력"
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </label>
          </div>

          <div className="space-y-1.5 rounded-xl border border-emerald-300/80 bg-emerald-50/90 px-4 py-3 dark:border-emerald-700/60 dark:bg-emerald-950/40">
            <div className="flex items-center justify-between">
              <span className="text-xs text-emerald-700 dark:text-emerald-300">
                {isSplitExcluded
                  ? `실수령액 (${partySize}인 · 분배 제외)`
                  : partyShare.usesCustomWeights
                    ? `내 몫 (${formatSharePercent(partyShare.sellerRatio)})`
                    : partySize === 1
                      ? '실수령액 (1인)'
                      : `${partySize}인 분배 (1인당)`}
                {salePrice > 0 && (
                  <span className="ml-1 text-[11px] text-gray-400 dark:text-gray-500">
                    (수수료 -{formatMeso(saleFee)})
                  </span>
                )}
              </span>
              <span className="text-lg font-black tabular-nums text-emerald-600 dark:text-emerald-300">
                {formatMeso(share)}
              </span>
            </div>
            {partyShare.usesCustomWeights &&
              partyShare.memberShares.length > 0 &&
              salePrice > 0 && (
                <p className="text-[11px] text-gray-600 tabular-nums dark:text-gray-300">
                  송금 ·{' '}
                  {partyShare.memberShares
                    .map(
                      (ms) =>
                        `${ms.memberName} (${formatSharePercent(ms.ratio)}) ${formatMeso(ms.sendAmount)}`
                    )
                    .join(' · ')}
                </p>
              )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3 dark:border-gray-700">
          <Button variant="ghost" tone="neutral" size="lg" onClick={onClose}>
            취소
          </Button>
          <Button
            tone="green"
            size="lg"
            weight="bold"
            onClick={() => void handleSubmit()}
            disabled={salePrice <= 0 || saving}
          >
            판매 등록
          </Button>
        </div>
      </div>
    </div>
  )
}

/** 보관함 아이템 사용 등록: 수익 0, 다인 파티 내 구매 시 분배금 정산 체크리스트를 함께 만든다 */
function StorageUseDialog({
  view,
  onClose
}: {
  view: StorageItemView
  onClose: () => void
}): React.JSX.Element {
  const consumeFromStorage = useDropStore((state) => state.consumeFromStorage)
  const characters = useCharacterStore((state) => state.characters)
  const bossParties = useNotesStore((state) => state.data.bossParties)
  // 보관할 때 정한 기준 금액·수수료가 있으면 이어 쓴다
  const basePrice = view.entry.salePrice ?? view.currentPrice
  const [priceInput, setPriceInput] = useState(
    basePrice > 0 ? formatMesoInput(String(basePrice)) : ''
  )
  const [feeRate, setFeeRate] = useState<UseFeeRateString>(
    USE_FEE_RATE_OPTIONS.find((option) => Number(option.value) === view.entry.feeRate)?.value ??
      '0.05'
  )
  const [selectedPartyId, setSelectedPartyId] = useState(view.entry.partyId ?? '')
  const [partySize, setPartySize] = useState(Math.max(1, view.entry.partySize ?? 1))
  const [splitExcluded, setSplitExcluded] = useState(Boolean(view.entry.splitExcluded))
  /** 이번 분배에서만 바꾼 배율 (파티 설정은 그대로, 0이면 빠진다) */
  const [weightOverrides, setWeightOverrides] = useState<PartyWeightOverrides>(() =>
    deriveStoredWeightOverrides(
      view.entry,
      bossParties.find((party) => party.id === view.entry.partyId),
      characters
    )
  )
  const [usedMemo, setUsedMemo] = useState('')
  const [saving, setSaving] = useState(false)
  useEscapeToClose(onClose)

  const sortedParties = useMemo(
    () => sortPartiesForDropForm(bossParties, view.entry.characterId),
    [bossParties, view.entry.characterId]
  )
  const selectedParty = useMemo(
    () => bossParties.find((party) => party.id === selectedPartyId),
    [bossParties, selectedPartyId]
  )

  function handleSelectParty(partyId: string): void {
    setSelectedPartyId(partyId)
    setWeightOverrides({})
    const party = bossParties.find((candidate) => candidate.id === partyId)
    if (!party) return
    const count = getPartyMemberCountForDrop(party)
    if (count !== null) setPartySize(count)
  }

  const sellerCharacterName = characters.find(
    (character) => character.id === view.entry.characterId
  )?.name
  const isSplitExcluded = partySize > 1 && splitExcluded
  // 지운 파티의 아이템이면 보관할 때의 파티원·정산 체크를 이어 쓴다 (금액은 지금 입력한 값의 균등 분배)
  const storedMembers =
    !selectedParty &&
    selectedPartyId !== '' &&
    selectedPartyId === view.entry.partyId &&
    partySize > 1 &&
    partySize === view.entry.partySize &&
    view.entry.distributions
      ? withoutDistributionAmounts(view.entry.distributions)
      : undefined
  const adjustable = splitExcluded
    ? []
    : getAdjustablePartyMembers(selectedParty, characters, partySize, sellerCharacterName)
  const sellerMember = splitExcluded
    ? null
    : getSellerShareMember(selectedParty, characters, partySize, sellerCharacterName)
  // 이번 분배에서만 바꾼 배율을 넣은 파티
  const splitParty = applyPartyWeightOverrides(
    selectedParty,
    sellerMember ? [sellerMember, ...adjustable] : adjustable,
    weightOverrides
  )
  const needsSettlement = partySize > 1 && !splitExcluded
  const salePrice = parseMesoInput(priceInput)
  const numericFeeRate = Number(feeRate)
  const saleFee = feeOf(salePrice, numericFeeRate, true)
  const partyShare = computePartyDropShare({
    salePrice,
    feeRate: numericFeeRate,
    partySize,
    splitExcluded: isSplitExcluded,
    party: splitParty,
    ownCharacters: characters,
    sellerCharacterName
  })
  const totalPayout = partyShare.usesCustomWeights
    ? partyShare.memberShares.reduce((sum, member) => sum + member.sendAmount, 0)
    : partyShare.sendAmount * Math.max(0, partySize - 1)

  async function handleSubmit(): Promise<void> {
    if (saving) return
    setSaving(true)
    try {
      const hasPrice = needsSettlement && salePrice > 0
      const distributions = needsSettlement
        ? selectedParty
          ? buildInitialDistributions(splitParty!, characters, sellerCharacterName, {
              salePrice,
              feeRate: numericFeeRate,
              partySize
            })
          : (storedMembers ?? (salePrice > 0 ? buildFallbackDistributions(partySize) : undefined))
        : undefined
      const resolvedPartyId = selectedParty
        ? selectedParty.id
        : selectedPartyId && selectedPartyId === view.entry.partyId
          ? view.entry.partyId
          : undefined
      const resolvedPartyTitle = selectedParty
        ? selectedParty.title
        : selectedPartyId && selectedPartyId === view.entry.partyId
          ? view.entry.partyTitle
          : undefined
      await consumeFromStorage(view.entry.id, {
        salePrice: hasPrice ? salePrice : undefined,
        feeRate: hasPrice ? numericFeeRate : undefined,
        partySize,
        partyId: resolvedPartyId,
        partyTitle: resolvedPartyTitle,
        splitExcluded: isSplitExcluded ? true : undefined,
        distributions: distributions?.length ? distributions : undefined,
        usedMemo
      })
      notifySuccess(
        distributions?.length
          ? `${view.name} 사용 · 정산 ${distributions.length}명`
          : `${view.name} 사용 · 사용 내역으로 이동`
      )
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="아이템 사용"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <PackageCheck size={18} />
            </span>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">아이템 사용</h2>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        <div className="space-y-4 px-5 py-4">
          <StorageDialogItemCard view={view} />

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 flex flex-col gap-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500 dark:text-gray-400">파티원</span>
                {partySize > 1 && (
                  <Checkbox checked={splitExcluded} onChange={setSplitExcluded} label="분배 제외" />
                )}
              </div>
              <select
                value={partySize}
                onChange={(event) => setPartySize(Number(event.target.value))}
                aria-label="파티원"
                className="w-full rounded-xl border border-gray-300 bg-white px-2.5 py-2 text-xs dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                {Array.from({ length: 6 }, (_, index) => index + 1).map((size) => (
                  <option key={size} value={size}>
                    {size}인
                  </option>
                ))}
              </select>
            </div>
            <StoragePartyField
              sortedParties={sortedParties}
              selectedPartyId={selectedPartyId}
              selectedPartyLootRule={selectedParty?.lootRule}
              entryPartyTitle={view.entry.partyTitle}
              focusRingClass="focus:ring-blue-400"
              onSelectParty={handleSelectParty}
            />
            {adjustable.length > 0 && (
              <div className="col-span-2">
                <PartyShareWeightEditor
                  seller={sellerMember}
                  members={adjustable}
                  overrides={weightOverrides}
                  onChange={setWeightOverrides}
                />
              </div>
            )}
            {needsSettlement && (
              <>
                <label className="col-span-2 flex flex-col gap-1.5 text-xs">
                  <span className="text-gray-500 dark:text-gray-400">기준 금액</span>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={priceInput}
                      onChange={(event) => setPriceInput(formatMesoInput(event.target.value))}
                      placeholder="기준 금액"
                      className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <KoreanAmountHint value={priceInput} />
                  </div>
                </label>
                <div className="col-span-2 flex flex-col gap-1.5 text-xs pt-2">
                  <span className="text-gray-500 dark:text-gray-400">경매장 수수료</span>
                  <div className="flex h-[34px] items-center">
                    <FilterTabs
                      size="sm"
                      options={USE_FEE_RATE_OPTIONS}
                      value={feeRate}
                      onChange={setFeeRate}
                      aria-label="기준 수수료율"
                    />
                  </div>
                </div>
              </>
            )}
            <label className="col-span-2 flex flex-col gap-1.5 text-xs">
              <span className="text-gray-500 dark:text-gray-400">사용 메모</span>
              <input
                type="text"
                value={usedMemo}
                onChange={(event) => setUsedMemo(event.target.value)}
                placeholder="선택 입력"
                className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </label>
          </div>

          {needsSettlement && (
            <div className="space-y-1.5 rounded-xl border border-blue-300/80 bg-blue-50/90 px-4 py-3 dark:border-blue-700/60 dark:bg-blue-950/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-blue-700 dark:text-blue-300">
                  파티원 정산 합계
                </span>
                <span className="text-lg font-black tabular-nums text-blue-600 dark:text-blue-300">
                  {formatMeso(totalPayout)}
                </span>
              </div>
              {salePrice > 0 && (
                <p className="text-[11px] text-gray-600 tabular-nums dark:text-gray-300">
                  내 몫
                  {partyShare.usesCustomWeights
                    ? ` (${formatSharePercent(partyShare.sellerRatio)})`
                    : ''}{' '}
                  {formatMeso(partyShare.unitIncome)}
                  {saleFee > 0 ? ` · 수수료 -${formatMeso(saleFee)}` : ''}
                </p>
              )}
              {partyShare.usesCustomWeights &&
              partyShare.memberShares.length > 0 &&
              salePrice > 0 ? (
                <p className="text-[11px] text-gray-600 tabular-nums dark:text-gray-300">
                  송금 ·{' '}
                  {partyShare.memberShares
                    .map(
                      (ms) =>
                        `${ms.memberName} (${formatSharePercent(ms.ratio)}) ${formatMeso(ms.sendAmount)}`
                    )
                    .join(' · ')}
                </p>
              ) : (
                partyShare.sendAmount > 0 && (
                  <p className="text-[11px] font-semibold text-blue-700 tabular-nums dark:text-blue-300">
                    1인당 1:1 교환액 {formatMeso(partyShare.sendAmount)}
                  </p>
                )
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3 dark:border-gray-700">
          <Button variant="ghost" tone="neutral" size="lg" onClick={onClose}>
            취소
          </Button>
          <Button
            tone="blue"
            size="lg"
            weight="bold"
            onClick={() => void handleSubmit()}
            disabled={saving}
          >
            사용
          </Button>
        </div>
      </div>
    </div>
  )
}

/** 보관함 요약 칩 한 개 (이름 + 값, 한 줄) */
function StorageStat({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="flex items-baseline gap-1 rounded-lg border border-amber-200/70 bg-amber-50/60 px-2 py-0.5 dark:border-amber-500/20 dark:bg-amber-500/5">
      <dt className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/70">{label}</dt>
      <dd className="text-xs font-bold tabular-nums text-amber-800 dark:text-amber-200">{value}</dd>
    </div>
  )
}

/** 드롭 보관함 (드롭 아이템 화면의 탭): 판매·사용 전 아이템을 모아 보고, 판매하거나 사용 처리한다 */
export default function DropStoragePanel({
  onSold
}: {
  /** 판매를 등록하면 부른다 (수익 내역 탭으로 넘어가 판매 기록을 보여 준다) */
  onSold?: () => void
}): React.JSX.Element {
  const characters = useCharacterStore((state) => state.characters)
  const {
    storage: allStorage,
    items,
    removeFromStorage,
    updateStorageMemo,
    toggleStorageDistribution,
    setAllStorageDistributions
  } = useDropStore(
    useShallow((state) => ({
      storage: state.storage,
      items: state.items,
      removeFromStorage: state.removeFromStorage,
      updateStorageMemo: state.updateStorageMemo,
      toggleStorageDistribution: state.toggleStorageDistribution,
      setAllStorageDistributions: state.setAllStorageDistributions
    }))
  )
  // 월드 보기: 고른 월드에서 얻은 아이템만 보인다 (아이템은 월드를 옮길 수 없다)
  const { world, resolve } = useWorldScope()
  const storage = useMemo(
    () => scopeRecords(allStorage, world, resolve),
    [allStorage, world, resolve]
  )
  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** 고른 아이템에서 진행 중인 일: 삭제 확인 · 메모 수정 */
  const [pending, setPending] = useState<{ id: string; kind: 'delete' | 'memo' } | null>(null)
  const [memoDraft, setMemoDraft] = useState('')
  const [saleTarget, setSaleTarget] = useState<StorageItemView | null>(null)
  const [useTarget, setUseTarget] = useState<StorageItemView | null>(null)
  const overview = buildStorageOverview(storage, items, getNow())
  // 새로 보관한 아이템 카드만 미끄러져 들어온다
  const freshEntryIds = useFreshIds(
    storage.map((entry) => entry.id),
    'storage'
  )

  const views: StorageItemView[] = [...storage]
    .sort((left, right) => right.acquiredAt.localeCompare(left.acquiredAt))
    .map((entry) => {
      const item = items.find((candidate) => candidate.id === entry.dropItemId)
      const name = item?.name ?? entry.dropItemName ?? '알 수 없음'
      return {
        entry,
        name,
        characterName:
          characters.find((character) => character.id === entry.characterId)?.name ?? '알 수 없음',
        worldName: resolve(entry.characterId, entry.worldName),
        imageUrl: getDropImage(name) ?? item?.iconUrl,
        acquiredLabel: recordedAtLabel(entry.acquiredAt),
        currentPrice: item?.price ?? 0
      }
    })

  function select(id: string): void {
    setSelectedId((current) => (current === id ? null : id))
    setPending(null)
  }

  async function handleDelete(id: string): Promise<void> {
    const entry = storage.find((candidate) => candidate.id === id)
    const name =
      items.find((item) => item.id === entry?.dropItemId)?.name ?? entry?.dropItemName ?? '아이템'
    const { captureUndoSnapshot, restoreUndoSnapshot } = useDropStore.getState()
    const before = captureUndoSnapshot()
    await removeFromStorage(id)
    const after = captureUndoSnapshot()
    if (after.storage !== before.storage) {
      notifyUndoable(`${name} 보관함에서 삭제`, () => restoreUndoSnapshot(before, after))
    }
    setSelectedId(null)
    setPending(null)
  }

  function startMemo(id: string, memo: string | undefined): void {
    setMemoDraft(memo ?? '')
    setPending({ id, kind: 'memo' })
  }

  async function saveMemo(id: string): Promise<void> {
    await updateStorageMemo(id, memoDraft)
    setPending(null)
  }

  return (
    <section aria-label="드롭 보관함">
      <div>
        {/* 설명(왼쪽)과 보관함 요약 칩(오른쪽 위)을 한 줄에 둬서 아이템 목록을 밀지 않는다 */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            판매하거나 사용하기 전까지는 수익에 넣지 않습니다. 아이템을 눌러 판매·사용을 고르세요.
          </p>
          {overview.count > 0 && (
            <dl
              aria-label="보관함 요약"
              className="flex flex-wrap items-center justify-end gap-1.5"
            >
              <StorageStat label="보관 중" value={`${overview.count}개`} />
              <StorageStat label="현재 시세 합" value={formatMeso(overview.marketValue)} />
              {overview.oldestDays !== null && overview.oldestDays > 0 && (
                <StorageStat label="가장 오래 보관" value={`${overview.oldestDays}일`} />
              )}
            </dl>
          )}
        </div>

        <div>
          {views.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
              <Archive size={28} className="text-gray-300 dark:text-gray-600" />
              <p>보관 중인 아이템이 없습니다.</p>
              <p className="text-xs">드롭 기록에서 [보관함 등록]으로 아이템을 넣을 수 있습니다.</p>
            </div>
          ) : (
            <ul className="grid grid-flow-row-dense grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
              {views.map((view) => {
                const selected = selectedId === view.entry.id
                const action = pending?.id === view.entry.id ? pending.kind : null
                const distList = view.entry.distributions
                const pendingDistCount = getPendingDistributionCount(distList)
                const card = (
                  <li
                    className={freshEntryIds.has(view.entry.id) ? 'animate-row-enter' : undefined}
                  >
                    <div
                      className={`flex h-full flex-col rounded-2xl border p-3 transition ${
                        selected
                          ? 'border-blue-400 bg-blue-50/70 shadow-sm dark:border-blue-500/70 dark:bg-blue-950/30'
                          : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm dark:border-gray-700 dark:bg-gray-900/40 dark:hover:border-gray-600'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => select(view.entry.id)}
                        aria-pressed={selected}
                        className="flex flex-col items-center gap-2 text-center"
                      >
                        <ItemImage view={view} size="h-16 w-16" />
                        <span className="w-full space-y-0.5">
                          <span
                            className="block truncate text-sm font-semibold text-gray-900 dark:text-white"
                            title={view.name}
                          >
                            {view.name}
                          </span>
                          <span className="block truncate">
                            <CharacterWorldTag
                              name={view.characterName}
                              worldName={view.worldName}
                            />
                          </span>
                          <span className="block text-[11px] tabular-nums text-gray-400 dark:text-gray-500">
                            {view.acquiredLabel} 획득
                          </span>
                          {view.entry.partyTitle && (
                            <span
                              className="mt-0.5 inline-block max-w-full truncate rounded-md bg-violet-500/15 align-middle px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300"
                              title={view.entry.partyTitle}
                            >
                              {view.entry.partyTitle}
                            </span>
                          )}
                          {view.entry.splitExcluded && (
                            <span className="mt-0.5 inline-block rounded-md bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                              분배 제외
                            </span>
                          )}
                          {distList && (
                            <span
                              className={cx(
                                'mt-0.5 ml-1 inline-block rounded-full align-middle px-2 py-0.5 text-[10px] font-semibold tabular-nums',
                                pendingDistCount > 0
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                              )}
                            >
                              {pendingDistCount > 0
                                ? `미정산 ${pendingDistCount}/${distList.length}`
                                : '정산 완료'}
                            </span>
                          )}
                          {view.entry.memo && (
                            <span
                              className="mt-1 block truncate rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                              title={view.entry.memo}
                            >
                              {view.entry.memo}
                            </span>
                          )}
                        </span>
                      </button>

                      {selected && (
                        <div className="mt-3">
                          {action === 'delete' ? (
                            <div className="space-y-2">
                              <p className="text-center text-[11px] text-gray-600 dark:text-gray-300">
                                보관함 등록을 취소할까요? 보관함과 드롭 기록에서 함께 지웁니다.
                              </p>
                              <div className="grid grid-cols-2 gap-1.5">
                                <Button
                                  variant="outline"
                                  tone="surface"
                                  size="sm"
                                  onClick={() => setPending(null)}
                                >
                                  취소
                                </Button>
                                <Button
                                  variant="outline"
                                  tone="surface"
                                  size="sm"
                                  onClick={() => void handleDelete(view.entry.id)}
                                  className="!border-red-300 !bg-red-50 !text-red-600 hover:!bg-red-100 dark:!border-red-500/40 dark:!bg-red-500/10 dark:!text-red-300 dark:hover:!bg-red-500/20"
                                >
                                  삭제
                                </Button>
                              </div>
                            </div>
                          ) : action === 'memo' ? (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={memoDraft}
                                onChange={(event) => setMemoDraft(event.target.value)}
                                placeholder="메모를 입력하세요"
                                aria-label="보관함 메모"
                                className="w-full rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none dark:border-amber-800 dark:bg-gray-800 dark:text-gray-100"
                                autoFocus
                              />
                              <div className="grid grid-cols-2 gap-1.5">
                                <Button
                                  variant="outline"
                                  tone="surface"
                                  size="sm"
                                  onClick={() => setPending(null)}
                                >
                                  취소
                                </Button>
                                <Button
                                  variant="outline"
                                  tone="surface"
                                  size="sm"
                                  onClick={() => void saveMemo(view.entry.id)}
                                  className="!border-amber-300 !bg-amber-50 !text-amber-700 hover:!bg-amber-100 dark:!border-amber-500/40 dark:!bg-amber-500/10 dark:!text-amber-300 dark:hover:!bg-amber-500/20"
                                >
                                  저장
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              <Button
                                variant="outline"
                                tone="surface"
                                size="sm"
                                icon={Coins}
                                onClick={() => setSaleTarget(view)}
                                className="!border-emerald-300 !bg-emerald-50 !text-emerald-700 hover:!bg-emerald-100 dark:!border-emerald-500/40 dark:!bg-emerald-500/10 dark:!text-emerald-300 dark:hover:!bg-emerald-500/20"
                              >
                                판매
                              </Button>
                              <Button
                                variant="outline"
                                tone="surface"
                                size="sm"
                                icon={PackageCheck}
                                onClick={() => setUseTarget(view)}
                                className="!border-blue-300 !bg-blue-50 !text-blue-700 hover:!bg-blue-100 dark:!border-blue-500/40 dark:!bg-blue-500/10 dark:!text-blue-300 dark:hover:!bg-blue-500/20"
                              >
                                사용
                              </Button>
                              <Button
                                variant="outline"
                                tone="surface"
                                size="sm"
                                icon={StickyNote}
                                onClick={() => startMemo(view.entry.id, view.entry.memo)}
                                className="!border-amber-300 !bg-amber-50 !text-amber-700 hover:!bg-amber-100 dark:!border-amber-500/40 dark:!bg-amber-500/10 dark:!text-amber-300 dark:hover:!bg-amber-500/20"
                              >
                                메모
                              </Button>
                              <Button
                                variant="outline"
                                tone="surface"
                                size="sm"
                                icon={Trash2}
                                onClick={() => setPending({ id: view.entry.id, kind: 'delete' })}
                                className="!border-red-300 !bg-red-50 !text-red-600 hover:!bg-red-100 dark:!border-red-500/40 dark:!bg-red-500/10 dark:!text-red-300 dark:hover:!bg-red-500/20"
                                title="잘못 넣은 보관함 등록을 취소합니다"
                              >
                                삭제
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
                const { salePrice, feeRate } = view.entry
                // 고른 카드의 정산 목록은 카드 줄 바로 아래에 한 줄로 펼친다 (뒤 카드가 빈자리를 채운다)
                return (
                  <React.Fragment key={view.entry.id}>
                    {card}
                    {selected && distList && (
                      <li className="col-span-full overflow-hidden rounded-2xl border border-blue-400 dark:border-blue-500/70">
                        <PartyDistributionChecklist
                          distributions={distList}
                          tradeSendAmount={computePartyDropTradeSendAmount(
                            salePrice,
                            feeRate,
                            view.entry.partySize ?? 1
                          )}
                          partySize={view.entry.partySize}
                          salePrice={salePrice}
                          feeRate={feeRate}
                          onToggleMember={(memberName) =>
                            void toggleStorageDistribution(view.entry.id, memberName).catch(
                              reportPersistError
                            )
                          }
                          onToggleAll={(settled) =>
                            void setAllStorageDistributions(view.entry.id, settled).catch(
                              reportPersistError
                            )
                          }
                        />
                      </li>
                    )}
                  </React.Fragment>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {saleTarget && (
        <StorageSaleDialog
          view={saleTarget}
          onSold={() => onSold?.()}
          onClose={() => {
            setSaleTarget(null)
            setSelectedId(null)
          }}
        />
      )}

      {useTarget && (
        <StorageUseDialog
          view={useTarget}
          onClose={() => {
            setUseTarget(null)
            setSelectedId(null)
          }}
        />
      )}
    </section>
  )
}
