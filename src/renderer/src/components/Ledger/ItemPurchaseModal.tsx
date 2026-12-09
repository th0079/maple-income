import React, { useMemo, useState } from 'react'
import { Package, Search, ShoppingBag } from 'lucide-react'
import type { Character } from '@shared/types'
import { useDropStore } from '../../stores/dropStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { notifySuccess } from '../../stores/noticeStore'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInputOrNaN } from '../../utils/koreanNumber'
import { fromDateWithRegisterTime, toDateInputValue } from '../../utils/dateInput'
import { cx } from '../../design-system'
import { getDropImage } from '../../utils/dropItemImage'
import FormDialog, { FORM_FIELD_CLASS, FormField } from '../Common/FormDialog'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { quantitySaleAmount } from './categories'
import { QUICK_PRICE_ITEM_NAMES } from '../../utils/quickPriceItems'
import {
  ITEM_PURCHASE,
  filterPurchaseItems,
  shouldUpdateItemPrice,
  unitPriceInputOf,
  unregisteredPurchaseNames
} from './itemPurchase'

/** 고른 아이템: 드롭 아이템 목록의 아이템(id) 또는 시세 빠른 등록에 있지만 아직 시세를 넣지 않은 아이템(이름) */
type PurchasePick = { kind: 'item'; id: string } | { kind: 'name'; name: string }

/** 목록 한 줄 (등록한 아이템은 시세, 등록하지 않은 아이템은 -) */
function PurchaseRow({
  name,
  iconUrl,
  price,
  selected,
  onPick
}: {
  name: string
  iconUrl?: string
  price: number | null
  selected: boolean
  onPick: () => void
}): React.JSX.Element {
  return (
    <li>
      <button
        type="button"
        data-purchase-item={name}
        aria-pressed={selected}
        onClick={onPick}
        className={cx(
          'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition',
          selected
            ? 'bg-blue-50 ring-1 ring-blue-300 dark:bg-blue-500/15 dark:ring-blue-500/40'
            : 'hover:bg-gray-50 dark:hover:bg-gray-700/50'
        )}
      >
        <PurchaseItemIcon name={name} iconUrl={iconUrl} />
        <span className="min-w-0 flex-1 truncate font-medium text-gray-900 dark:text-gray-100">
          {name}
        </span>
        <span className="shrink-0 text-xs text-gray-500 tabular-nums dark:text-gray-400">
          {price !== null && price > 0 ? formatMeso(price) : '-'}
        </span>
      </button>
    </li>
  )
}

/**
 * 아이템 아이콘 — 드롭 아이템 페이지와 같은 순서(앱 그림·아이템 번호로 만든 넥슨 아이콘 → 등록할 때 저장한 주소),
 * 못 받으면 기본 아이콘
 */
function PurchaseItemIcon({
  name,
  iconUrl
}: {
  name: string
  iconUrl?: string
}): React.JSX.Element {
  const src = getDropImage(name) ?? iconUrl
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gray-50 dark:bg-gray-700/60">
      {src && failedSrc !== src ? (
        <img
          src={src}
          alt=""
          className="h-6 w-6 object-contain"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <Package size={13} className="text-gray-400 dark:text-gray-500" />
      )}
    </span>
  )
}

/**
 * 드롭 아이템 구매 빠른 등록 (가계부 새 항목 추가 머리의 단추로 연다).
 * 드롭 아이템 목록(위)과 시세 빠른 등록에 있지만 아직 시세를 넣지 않은 아이템(아래)에서 고르고 개수 × 개당 가격만 넣으면
 * 지출 `아이템 구매`로 기록한다. `가격 시세에 반영`이면 개당 가격을 그 드롭 아이템 시세로 바꾸고,
 * 등록하지 않은 아이템이면 그 시세로 드롭 아이템 목록에 새로 등록한다
 */
export default function ItemPurchaseModal({
  characters,
  defaultCharacterId,
  onClose
}: {
  characters: readonly Character[]
  defaultCharacterId: string
  onClose: () => void
}): React.JSX.Element {
  const dropItems = useDropStore((state) => state.items)
  const updateDropItem = useDropStore((state) => state.updateItem)
  const addDropItem = useDropStore((state) => state.addItem)
  const addEntry = useLedgerStore((state) => state.addEntry)

  const [date, setDate] = useState(() => toDateInputValue(new Date().toISOString()))
  const [characterId, setCharacterId] = useState(defaultCharacterId)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<PurchasePick | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [unitPrice, setUnitPrice] = useState('')
  const [registerPrice, setRegisterPrice] = useState(true)
  const [memo, setMemo] = useState('')
  const [saving, setSaving] = useState(false)

  const items = useMemo(() => filterPurchaseItems(dropItems, query), [dropItems, query])
  const unregistered = useMemo(
    () => unregisteredPurchaseNames(QUICK_PRICE_ITEM_NAMES, dropItems, query),
    [dropItems, query]
  )
  const item =
    picked?.kind === 'item' ? dropItems.find((candidate) => candidate.id === picked.id) : undefined
  // 고른 아이템 이름 (등록하지 않은 아이템은 이름만 있다)
  const pickedName = item?.name ?? (picked?.kind === 'name' ? picked.name : null)
  const enteredQuantity = Number(quantity.replace(/,/g, ''))
  const enteredUnitPrice = parseMesoInputOrNaN(unitPrice)
  const amount = quantitySaleAmount(enteredQuantity, enteredUnitPrice)
  const canSave = !!pickedName && Number.isFinite(amount) && amount > 0

  function pick(next: PurchasePick): void {
    setPicked(next)
    // 등록한 아이템은 지금 시세를 개당 가격으로, 등록하지 않은 아이템은 빈 칸
    setUnitPrice(
      next.kind === 'item'
        ? unitPriceInputOf(dropItems.find((candidate) => candidate.id === next.id))
        : ''
    )
  }

  async function handleSave(): Promise<void> {
    if (!pickedName || !canSave) return
    setSaving(true)
    try {
      const count = Math.floor(enteredQuantity)
      const price = Math.floor(enteredUnitPrice)
      await addEntry(
        'expense',
        ITEM_PURCHASE,
        amount,
        memo.trim() || pickedName,
        characterId || undefined,
        fromDateWithRegisterTime(date),
        { quantity: count, unitPrice: price }
      )
      // 산 개당 가격을 그 드롭 아이템 시세로 (체크했고 시세와 다를 때),
      // 등록하지 않은 아이템이면 그 시세로 드롭 아이템 목록에 새로 등록한다
      const updatePrice = shouldUpdateItemPrice(item, price, registerPrice)
      if (updatePrice) await updateDropItem(item.id, { price })
      const addItem = !item && registerPrice
      if (addItem) await addDropItem(pickedName, price)
      notifySuccess(
        `${pickedName} 구매 · ${formatMeso(amount)}${
          updatePrice ? ` · 시세 ${formatMeso(price)}` : addItem ? ' · 드롭 아이템에 등록' : ''
        }`
      )
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog
      title="드롭 아이템 구매"
      icon={ShoppingBag}
      iconClassName="bg-rose-500/15 text-rose-600 dark:text-rose-400"
      widthClassName="max-w-lg"
      saveLabel="등록"
      canSave={canSave}
      saving={saving}
      onSave={() => void handleSave()}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormField label="날짜">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <FormField label="캐릭터">
          <select
            value={characterId}
            onChange={(e) => setCharacterId(e.target.value)}
            className={FORM_FIELD_CLASS}
          >
            {characters.length === 0 && <option value="">캐릭터 없음</option>}
            {characters.map((character) => (
              <option key={character.id} value={character.id}>
                {character.name}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <FormField label="아이템">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
          />
          <input
            data-purchase-search
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="아이템 이름"
            className={cx(FORM_FIELD_CLASS, 'pl-8')}
          />
        </div>
        <ul
          data-purchase-items
          className="max-h-[min(26rem,calc(100vh-36rem))] min-h-40 overflow-y-auto rounded-xl border border-gray-200 p-1 dark:border-gray-700"
        >
          {items.length === 0 && unregistered.length === 0 ? (
            <li className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
              검색 결과 없음
            </li>
          ) : (
            <>
              {items.map((candidate) => (
                <PurchaseRow
                  key={candidate.id}
                  name={candidate.name}
                  iconUrl={candidate.iconUrl}
                  price={candidate.price}
                  selected={picked?.kind === 'item' && picked.id === candidate.id}
                  onPick={() => pick({ kind: 'item', id: candidate.id })}
                />
              ))}
              {unregistered.length > 0 && (
                <li
                  data-purchase-unregistered
                  className="px-2 pt-3 pb-1 text-[11px] font-semibold text-gray-400 dark:text-gray-500"
                >
                  시세 미등록
                </li>
              )}
              {unregistered.map((name) => (
                <PurchaseRow
                  key={`name:${name}`}
                  name={name}
                  price={null}
                  selected={picked?.kind === 'name' && picked.name === name}
                  onPick={() => pick({ kind: 'name', name })}
                />
              ))}
            </>
          )}
        </ul>
      </FormField>

      {/* 개당 가격 아래 조·억·만 힌트가 들어갈 자리를 두어 합계 줄과 띄운다 */}
      <div className="flex items-end gap-2 pb-4">
        <FormField label="개수" className="w-24">
          <input
            data-purchase-quantity
            value={quantity}
            onChange={(e) => setQuantity(formatMesoInput(e.target.value))}
            inputMode="numeric"
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <span className="pb-2.5 text-sm text-gray-400">×</span>
        <FormField label="개당 가격" className="flex-1">
          <div className="relative">
            <input
              data-purchase-unit-price
              value={unitPrice}
              onChange={(e) => setUnitPrice(formatMesoInput(e.target.value))}
              inputMode="numeric"
              placeholder="0"
              className={cx(FORM_FIELD_CLASS, 'pr-12')}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
              메소
            </span>
            <KoreanAmountHint value={unitPrice} />
          </div>
        </FormField>
      </div>

      <div className="flex items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
          <input
            type="checkbox"
            data-register-item-price
            checked={registerPrice}
            onChange={(e) => setRegisterPrice(e.target.checked)}
            className="h-3.5 w-3.5 accent-blue-600"
          />
          가격 시세에 반영
        </label>
        <p className="flex items-baseline">
          <span className="mr-2 text-sm text-gray-500 dark:text-gray-400">합계</span>
          <span
            data-purchase-total
            className="text-2xl font-bold text-rose-600 tabular-nums dark:text-rose-400"
          >
            {Number.isFinite(amount) && amount > 0 ? formatMeso(amount) : '-'}
          </span>
        </p>
      </div>

      <FormField label="메모">
        <input
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          placeholder={pickedName ?? '메모 (선택)'}
          className={FORM_FIELD_CLASS}
        />
      </FormField>
    </FormDialog>
  )
}
