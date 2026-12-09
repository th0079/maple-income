import React, { useState } from 'react'
import { BookOpen } from 'lucide-react'
import type { Character, LedgerCategory, LedgerEntry } from '@shared/types'
import { useLedgerStore } from '../../stores/ledgerStore'
import { notifySuccess } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import { fromDateTimeInput, toDateInputValue, toTimeInputValue } from '../../utils/dateInput'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import { auctionNetProceeds } from '../../utils/partySplit'
import { adjustAmountForSaleMode } from './saleAmountInput'
import { FilterTabs } from '../../design-system'
import FormDialog, { FORM_FIELD_CLASS, FormField } from '../Common/FormDialog'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { SALE_FEE_OPTIONS, isAuctionSaleCategory, type SaleFeeOption } from './categories'
import { useSettingsStore } from '../../stores/settingsStore'
import { selectableLedgerCategoriesOf } from '../../utils/ledgerCategories'

const TYPE_OPTIONS = [
  { value: 'income' as const, label: '수입' },
  { value: 'expense' as const, label: '지출' }
]

function toSaleFeeOption(feeRate: number | undefined): SaleFeeOption {
  if (feeRate === 0.05) return '0.05'
  if (feeRate === 0.03) return '0.03'
  return 'none'
}

/**
 * 가계부 항목 편집 팝업 (사냥 연동 항목은 사냥 기록 편집 팝업으로 고친다).
 * 새 항목 입력과 같은 규칙: 아이템 판매 수입은 판매 금액에서 경매장 수수료를 뗀 실수령액을 기록한다
 */
export default function LedgerEntryEditModal({
  entry,
  characters,
  onClose
}: {
  entry: LedgerEntry
  characters: Character[]
  onClose: () => void
}): React.JSX.Element {
  const updateEntry = useLedgerStore((state) => state.updateEntry)
  const [type, setType] = useState(entry.type)
  const [category, setCategory] = useState<LedgerCategory>(entry.category)
  // 판매 금액이 남아 있는 아이템 판매는 판매 금액을, 그 밖에는 기록 금액을 고친다
  const [amount, setAmount] = useState(() =>
    formatMesoInput(String(entry.salePrice ?? entry.amount))
  )
  const [saleFee, setSaleFee] = useState<SaleFeeOption>(() => toSaleFeeOption(entry.feeRate))
  // 아이템 판매에서 다른 분류로 바꿀 때 기억해 둔 판매 금액 (돌아오면 되돌린다)
  const [savedSalePrice, setSavedSalePrice] = useState<string | null>(null)
  const [date, setDate] = useState(() => toDateInputValue(entry.date))
  const [time, setTime] = useState(() => toTimeInputValue(entry.date))
  // 캐릭터 없이 남은 예전 기록은 새 항목 입력과 같이 대표 캐릭터(목록 맨 위)를 기본으로 고른다
  const [characterId, setCharacterId] = useState(() => entry.characterId || characters[0]?.id || '')
  const [memo, setMemo] = useState(entry.description ?? '')
  const [saving, setSaving] = useState(false)

  // 기본 카테고리 + 사용자가 만든 카테고리
  const customCategories = useSettingsStore((state) => state.ledgerCategories)
  const typeCategories = selectableLedgerCategoriesOf(type, customCategories)
  // 예전 분류·자산 보정(목록에 없는 이름)으로 남은 항목은 그 분류도 고를 수 있게 둔다 (저장해도 몰래 바뀌지 않게)
  const categories =
    type === entry.type && !typeCategories.includes(entry.category)
      ? [entry.category, ...typeCategories]
      : typeCategories
  // 경매장에서 파는 수입(아이템 판매·솔 에르다 조각 판매)은 금액 칸이 판매 금액이고 수수료를 뗀 실수령액을 기록한다
  const isItemSale = isAuctionSaleCategory(type, category)
  const feeRate = isItemSale && saleFee !== 'none' ? Number(saleFee) : undefined
  const enteredAmount = parseMesoInput(amount)
  const recordedAmount =
    feeRate === undefined ? enteredAmount : auctionNetProceeds(enteredAmount, feeRate)
  const canSave = recordedAmount > 0 && !!date

  /** 분류·종류를 바꾼다. 아이템 판매를 벗어나면 금액 칸을 실수령액으로, 돌아오면 판매 금액으로 맞춘다 */
  function changeCategory(nextType: 'income' | 'expense', nextCategory: LedgerCategory): void {
    const adjusted = adjustAmountForSaleMode(
      { amount, savedSalePrice },
      isItemSale,
      isAuctionSaleCategory(nextType, nextCategory),
      feeRate
    )
    setType(nextType)
    setCategory(nextCategory)
    setAmount(adjusted.amount)
    setSavedSalePrice(adjusted.savedSalePrice)
  }

  function handleTypeChange(next: 'income' | 'expense'): void {
    // 수입·지출을 바꾸면 분류도 그쪽 첫 분류로 맞춘다 (원래 종류로 돌아오면 원래 분류)
    changeCategory(
      next,
      next === entry.type ? entry.category : next === 'income' ? '사냥' : '스타포스 강화'
    )
  }

  async function handleSave(): Promise<void> {
    setSaving(true)
    // 개수 단위로 기록한 항목은 분류·금액이 그대로일 때만 개수·개당 가격을 남긴다 (금액을 고치면 서로 맞지 않는다)
    const keepQuantity =
      entry.quantity !== undefined &&
      type === entry.type &&
      category === entry.category &&
      recordedAmount === entry.amount
    try {
      await updateEntry(entry.id, {
        type,
        category,
        amount: recordedAmount,
        description: memo.trim() || undefined,
        characterId: characterId || undefined,
        date: fromDateTimeInput(date, time || '00:00'),
        salePrice: feeRate === undefined ? undefined : enteredAmount,
        feeRate,
        quantity: keepQuantity ? entry.quantity : undefined,
        unitPrice: keepQuantity ? entry.unitPrice : undefined
      })
      notifySuccess(`${category} 수정 · ${formatMeso(recordedAmount)}`)
      onClose()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog
      title="가계부 항목 편집"
      icon={BookOpen}
      iconClassName="bg-blue-500/15 text-blue-600 dark:text-blue-400"
      canSave={canSave}
      saving={saving}
      onSave={() => void handleSave()}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormField label="구분">
          <div className="flex h-[38px] items-center">
            <FilterTabs
              size="sm"
              options={TYPE_OPTIONS}
              value={type}
              onChange={handleTypeChange}
              aria-label="수입·지출"
            />
          </div>
        </FormField>
        <FormField label="분류">
          <select
            value={category}
            onChange={(event) => changeCategory(type, event.target.value as LedgerCategory)}
            className={FORM_FIELD_CLASS}
          >
            {categories.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={isItemSale && feeRate !== undefined ? '판매 금액' : '금액'}>
          {/* 아래 한글 금액(조/억/만) 자리를 비워 둬 다음 줄과 겹치지 않게 한다 */}
          <div className="relative mb-4">
            <input
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(event) => {
                // 금액을 직접 고쳤으면 기억해 둔 판매 금액으로 되돌리지 않는다
                setSavedSalePrice(null)
                setAmount(formatMesoInput(event.target.value))
              }}
              className={`${FORM_FIELD_CLASS} font-semibold tabular-nums`}
            />
            <KoreanAmountHint value={amount} />
          </div>
        </FormField>
        {isItemSale ? (
          <FormField label="경매장 수수료">
            <select
              value={saleFee}
              onChange={(event) => setSaleFee(event.target.value as SaleFeeOption)}
              className={FORM_FIELD_CLASS}
            >
              {SALE_FEE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FormField>
        ) : (
          <div />
        )}
        {feeRate !== undefined && enteredAmount > 0 && (
          <p className="col-span-2 -mt-2 text-[11px] text-emerald-600 dark:text-emerald-400">
            실수령액 {formatMeso(recordedAmount)} (수수료 -
            {formatMeso(enteredAmount - recordedAmount)})
          </p>
        )}
        <FormField label="날짜">
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <FormField label="시각">
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={FORM_FIELD_CLASS}
          />
        </FormField>
        <FormField label="캐릭터" className="col-span-2">
          <select
            value={characterId}
            onChange={(event) => setCharacterId(event.target.value)}
            className={FORM_FIELD_CLASS}
          >
            {/* 지운 캐릭터의 기록은 그대로 보여 줘, 고르지 않으면 바뀌지 않게 한다 */}
            {characters.length === 0 && <option value="">등록된 캐릭터 없음</option>}
            {characterId && !characters.some((c) => c.id === characterId) && (
              <option value={characterId}>알 수 없는 캐릭터</option>
            )}
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="메모" className="col-span-2">
          <input
            type="text"
            value={memo}
            onChange={(event) => setMemo(event.target.value)}
            placeholder="비우면 분류 이름으로 표시"
            className={FORM_FIELD_CLASS}
          />
        </FormField>
      </div>
    </FormDialog>
  )
}
