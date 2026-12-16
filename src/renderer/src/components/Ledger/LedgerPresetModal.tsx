import React, { useEffect, useMemo, useState } from 'react'
import { Bookmark, Check, Minus, Plus, X } from 'lucide-react'
import type { Character, LedgerCategory, LedgerPreset } from '@shared/types'
import CharacterFace from '../Common/CharacterFace'
import CharacterSelect from '../Common/CharacterSelect'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { notifySuccess } from '../../stores/noticeStore'
import { Button, FilterTabs, IconButton, cx, type FilterTabOption } from '../../design-system'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import RowActions from '../Common/RowActions'
import { fromDateWithRegisterTime, toDateInputValue } from '../../utils/dateInput'
import { reportPersistError } from '../../utils/errorReporting'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import {
  selectableLedgerCategoriesOf,
  ledgerCategoryColor,
  type LedgerType
} from '../../utils/ledgerCategories'
import {
  LEDGER_PRESET_MAX_COUNT,
  LEDGER_PRESET_MAX_QUANTITY,
  LEDGER_PRESET_MIN_QUANTITY,
  LEDGER_PRESET_NAME_MAX_LENGTH,
  clampLedgerPresetQuantity,
  ledgerPresetNameError,
  parseLedgerPresetQuantityInput,
  resolveLedgerPresetTotalAmount
} from '../../utils/ledgerPresets'

type FormMode = { kind: 'add' } | { kind: 'edit'; id: string }

const TYPE_OPTIONS: Array<FilterTabOption<LedgerType>> = [
  { value: 'income', label: '수입' },
  { value: 'expense', label: '지출' }
]

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

/**
 * 가계부 자주 쓰는 내역 프리셋 모달 (새 항목 추가 칸의 [프리셋]).
 * 프리셋 저장·수정·삭제와 원클릭(금액 현장 수정 가능) 가계부 등록을 한 창에서 처리한다.
 */
export default function LedgerPresetModal({
  characters,
  defaultCharacterId,
  onClose
}: {
  characters: readonly Character[]
  defaultCharacterId: string
  onClose: () => void
}): React.JSX.Element {
  const presets = useSettingsStore((state) => state.ledgerPresets)
  const addLedgerPreset = useSettingsStore((state) => state.addLedgerPreset)
  const updateLedgerPreset = useSettingsStore((state) => state.updateLedgerPreset)
  const removeLedgerPreset = useSettingsStore((state) => state.removeLedgerPreset)
  const customCategories = useSettingsStore((state) => state.ledgerCategories)
  const addEntry = useLedgerStore((state) => state.addEntry)

  const [entryDate, setEntryDate] = useState(() => toDateInputValue(new Date().toISOString()))
  const [entryCharacterId, setEntryCharacterId] = useState(
    () => defaultCharacterId || characters[0]?.id || ''
  )
  const [rowAmountOverrides, setRowAmountOverrides] = useState<Record<string, string>>({})
  const [rowQuantityOverrides, setRowQuantityOverrides] = useState<Record<string, string>>({})
  const [lastRegisteredId, setLastRegisteredId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [formMode, setFormMode] = useState<FormMode | null>(null)
  const [formName, setFormName] = useState('')
  const [formType, setFormType] = useState<LedgerType>('expense')
  const [formCategory, setFormCategory] = useState<LedgerCategory>('스타포스 강화')
  const [formAmount, setFormAmount] = useState('')
  const [formCharacterId, setFormCharacterId] = useState('')
  const [formDescription, setFormDescription] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      if (deletingId) setDeletingId(null)
      else if (formMode) setFormMode(null)
      else onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deletingId, formMode, onClose])

  const characterById = useMemo(
    () => new Map(characters.map((character) => [character.id, character])),
    [characters]
  )

  const formTypeCategories = useMemo(() => {
    const base = selectableLedgerCategoriesOf(formType, customCategories)
    return base.includes(formCategory) ? base : [formCategory, ...base]
  }, [formType, customCategories, formCategory])

  const formNameError = formMode
    ? ledgerPresetNameError(formName, presets, formMode.kind === 'edit' ? formMode.id : undefined)
    : null
  const canAddMore = presets.length < LEDGER_PRESET_MAX_COUNT
  const canSaveForm =
    Boolean(formMode) &&
    !busy &&
    formName.trim().length > 0 &&
    formNameError === null &&
    Boolean(formCategory)

  function getRowAmountText(preset: LedgerPreset): string {
    if (preset.id in rowAmountOverrides) return rowAmountOverrides[preset.id]
    return preset.amount > 0 ? formatMesoInput(String(preset.amount)) : ''
  }

  function getRowQuantityText(presetId: string): string {
    if (presetId in rowQuantityOverrides) return rowQuantityOverrides[presetId]
    return String(LEDGER_PRESET_MIN_QUANTITY)
  }

  function clearRowQuantityOverride(presetId: string): void {
    setRowQuantityOverrides((prev) => {
      if (!(presetId in prev)) return prev
      const next = { ...prev }
      delete next[presetId]
      return next
    })
  }

  function setRowQuantity(presetId: string, quantity: number): void {
    const clamped = clampLedgerPresetQuantity(quantity)
    if (clamped === LEDGER_PRESET_MIN_QUANTITY) {
      clearRowQuantityOverride(presetId)
      return
    }
    setRowQuantityOverrides((prev) => ({ ...prev, [presetId]: String(clamped) }))
  }

  function startAddForm(): void {
    if (!canAddMore) return
    setDeletingId(null)
    setFormMode({ kind: 'add' })
    setFormName('')
    setFormType('expense')
    setFormCategory('스타포스 강화')
    setFormAmount('')
    setFormCharacterId('')
    setFormDescription('')
  }

  function startEditForm(preset: LedgerPreset): void {
    setDeletingId(null)
    setFormMode({ kind: 'edit', id: preset.id })
    setFormName(preset.name)
    setFormType(preset.type)
    setFormCategory(preset.category)
    setFormAmount(preset.amount > 0 ? formatMesoInput(String(preset.amount)) : '')
    setFormCharacterId(preset.characterId ?? '')
    setFormDescription(preset.description ?? '')
  }

  function handleFormTypeChange(nextType: LedgerType): void {
    setFormType(nextType)
    setFormCategory(nextType === 'income' ? '사냥' : '스타포스 강화')
  }

  async function saveForm(): Promise<void> {
    if (!formMode || !canSaveForm) return
    const parsedAmount = parseMesoInput(formAmount)
    const payload: Omit<LedgerPreset, 'id'> = {
      name: formName.trim(),
      type: formType,
      category: formCategory,
      amount: parsedAmount,
      ...(formDescription.trim() ? { description: formDescription.trim() } : {}),
      ...(formCharacterId ? { characterId: formCharacterId } : {})
    }
    setBusy(true)
    try {
      if (formMode.kind === 'add') {
        const added = await addLedgerPreset(payload)
        if (!added) return
        notifySuccess(`프리셋 추가 · ${added.name}`)
      } else {
        const updated = await updateLedgerPreset(formMode.id, payload)
        if (!updated) return
        setRowAmountOverrides((prev) => {
          const next = { ...prev }
          delete next[formMode.id]
          return next
        })
        notifySuccess(`프리셋 수정 · ${payload.name}`)
      }
      setFormMode(null)
    } catch (err) {
      reportPersistError(err)
    } finally {
      setBusy(false)
    }
  }

  async function registerPreset(preset: LedgerPreset): Promise<void> {
    const unitAmount = parseMesoInput(getRowAmountText(preset))
    const quantity = parseLedgerPresetQuantityInput(getRowQuantityText(preset.id))
    const totalAmount = quantity !== null ? resolveLedgerPresetTotalAmount(unitAmount, quantity) : 0
    if (busy || quantity === null || totalAmount <= 0 || !entryDate) return
    const resolvedCharacterId =
      preset.characterId && characterById.has(preset.characterId)
        ? preset.characterId
        : entryCharacterId || undefined
    const saleFee = quantity > 1 ? { quantity, unitPrice: unitAmount } : undefined
    setBusy(true)
    try {
      await addEntry(
        preset.type,
        preset.category,
        totalAmount,
        preset.description || preset.name,
        resolvedCharacterId,
        fromDateWithRegisterTime(entryDate),
        saleFee
      )
      setLastRegisteredId(preset.id)
      clearRowQuantityOverride(preset.id)
      notifySuccess(
        quantity > 1
          ? `${preset.name} ×${quantity} 등록 · ${formatMeso(totalAmount)}`
          : `${preset.name} 등록 · ${formatMeso(totalAmount)}`
      )
    } catch (err) {
      reportPersistError(err)
    } finally {
      setBusy(false)
    }
  }

  async function confirmRemove(preset: LedgerPreset): Promise<void> {
    if (busy) return
    setBusy(true)
    try {
      await removeLedgerPreset(preset.id)
      setDeletingId(null)
      clearRowQuantityOverride(preset.id)
      if (formMode?.kind === 'edit' && formMode.id === preset.id) {
        setFormMode(null)
      }
      notifySuccess(`프리셋 삭제 · ${preset.name}`)
    } catch (err) {
      reportPersistError(err)
    } finally {
      setBusy(false)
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
        aria-label="프리셋"
        data-ledger-preset-modal
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Bookmark size={18} />
            </span>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">프리셋</h2>
            <span
              className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500 tabular-nums dark:bg-gray-700 dark:text-gray-300"
              data-ledger-preset-count
            >
              {presets.length} / {LEDGER_PRESET_MAX_COUNT}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              weight="bold"
              icon={Plus}
              disabled={!canAddMore || busy}
              onClick={startAddForm}
              data-ledger-preset-new
            >
              새 프리셋
            </Button>
            <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
          </div>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* 등록 기준 날짜·캐릭터 */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-gray-100 bg-gray-50/80 p-3 dark:border-gray-700 dark:bg-gray-900/40">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                등록 날짜
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className={cx(INPUT_CLASS, 'h-[42px]')}
                data-ledger-preset-date
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                등록 캐릭터
              </label>
              <div data-ledger-preset-character>
                <CharacterSelect
                  characters={characters}
                  selectedId={entryCharacterId}
                  onChange={setEntryCharacterId}
                  extraOptions={[{ id: '', label: '캐릭터 미선택' }]}
                  size="sm"
                  align="left"
                  widthClassName="w-full"
                  floating
                />
              </div>
            </div>
          </div>

          {/* 프리셋 추가/수정 폼 */}
          {formMode && (
            <div
              className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 dark:border-blue-800/60 dark:bg-blue-950/20"
              data-ledger-preset-form
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
                  {formMode.kind === 'add' ? '새 프리셋' : '프리셋 수정'}
                </span>
                <FilterTabs
                  options={TYPE_OPTIONS}
                  value={formType}
                  onChange={handleFormTypeChange}
                  size="sm"
                  aria-label="프리셋 구분"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="relative flex flex-col gap-1 pb-3">
                  <label className="text-[11px] text-gray-500 dark:text-gray-400">이름</label>
                  <input
                    autoFocus
                    value={formName}
                    maxLength={LEDGER_PRESET_NAME_MAX_LENGTH}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="예: 도핑 구매"
                    className={INPUT_CLASS}
                    data-ledger-preset-form-name
                  />
                  {formName.trim() && formNameError && (
                    <span className="absolute bottom-0 left-0.5 text-[10px] text-rose-500">
                      {formNameError}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1 pb-3">
                  <label className="text-[11px] text-gray-500 dark:text-gray-400">카테고리</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as LedgerCategory)}
                    className={cx(INPUT_CLASS, 'h-[42px]')}
                    data-ledger-preset-form-category
                  >
                    {formTypeCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1 pb-4">
                  <label className="text-[11px] text-gray-500 dark:text-gray-400">
                    기본 금액 (선택)
                  </label>
                  <div className="relative">
                    <input
                      value={formAmount}
                      onChange={(e) => setFormAmount(formatMesoInput(e.target.value))}
                      inputMode="numeric"
                      placeholder="0"
                      className={cx(INPUT_CLASS, 'h-[42px] pr-11')}
                      data-ledger-preset-form-amount
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-gray-400">
                      메소
                    </span>
                    <KoreanAmountHint value={formAmount} />
                  </div>
                </div>

                <div className="flex flex-col gap-1 pb-4">
                  <label className="text-[11px] text-gray-500 dark:text-gray-400">
                    고정 캐릭터 (선택)
                  </label>
                  <div data-ledger-preset-form-character>
                    <CharacterSelect
                      characters={characters}
                      selectedId={formCharacterId}
                      onChange={setFormCharacterId}
                      extraOptions={[{ id: '', label: '등록 시 선택한 캐릭터' }]}
                      size="sm"
                      align="left"
                      widthClassName="w-full"
                      floating
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] text-gray-500 dark:text-gray-400">메모 (선택)</label>
                <input
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder={formName.trim() || '프리셋 이름'}
                  className={INPUT_CLASS}
                  data-ledger-preset-form-memo
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" tone="neutral" size="sm" onClick={() => setFormMode(null)}>
                  취소
                </Button>
                <Button
                  size="sm"
                  weight="bold"
                  disabled={!canSaveForm}
                  onClick={() => void saveForm()}
                  data-ledger-preset-form-save
                >
                  저장
                </Button>
              </div>
            </div>
          )}

          {/* 프리셋 목록 */}
          {presets.length === 0 ? (
            <p className="rounded-xl bg-gray-50 py-8 text-center text-xs text-gray-400 dark:bg-gray-900/40 dark:text-gray-500">
              저장된 프리셋 없음
            </p>
          ) : (
            <div className="space-y-2">
              {presets.map((preset) => {
                const isDeleting = deletingId === preset.id
                const amountText = getRowAmountText(preset)
                const unitAmount = parseMesoInput(amountText)
                const quantityText = getRowQuantityText(preset.id)
                const parsedQuantity = parseLedgerPresetQuantityInput(quantityText)
                const totalAmount =
                  parsedQuantity !== null
                    ? resolveLedgerPresetTotalAmount(unitAmount, parsedQuantity)
                    : 0
                const presetCharacter = preset.characterId
                  ? characterById.get(preset.characterId)
                  : undefined
                const dotColor = ledgerCategoryColor(preset.type, preset.category, customCategories)

                return (
                  <div
                    key={preset.id}
                    data-ledger-preset-row={preset.name}
                    className={cx(
                      'flex flex-wrap items-center gap-2.5 rounded-xl border border-gray-200 px-3 dark:border-gray-700',
                      isDeleting ? 'py-2.5' : 'pt-2.5 pb-5'
                    )}
                  >
                    {isDeleting ? (
                      <>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                          {preset.name}
                        </span>
                        <Button
                          size="xs"
                          variant="soft"
                          tone="rose"
                          weight="bold"
                          disabled={busy}
                          onClick={() => void confirmRemove(preset)}
                          data-ledger-preset-confirm-delete
                        >
                          삭제
                        </Button>
                        <Button
                          size="xs"
                          variant="ghost"
                          tone="neutral"
                          onClick={() => setDeletingId(null)}
                        >
                          취소
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ background: dotColor }}
                            />
                            <span
                              className={cx(
                                'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold',
                                preset.type === 'income'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              )}
                            >
                              {preset.type === 'income' ? '수입' : '지출'}
                            </span>
                            <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                              {preset.name}
                            </p>
                            {lastRegisteredId === preset.id && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                <Check size={10} />
                                등록됨
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                            <span className="shrink-0">{preset.category}</span>
                            {presetCharacter && (
                              <>
                                <span>·</span>
                                <CharacterFace
                                  avatarUrl={presetCharacter.avatarUrl}
                                  iconSize={11}
                                  className="h-5 w-5 rounded-md"
                                />
                                <span className="max-w-32 truncate">{presetCharacter.name}</span>
                              </>
                            )}
                            {preset.description && (
                              <span className="min-w-0 truncate">· {preset.description}</span>
                            )}
                          </div>
                        </div>

                        <div className="relative w-40 shrink-0">
                          <input
                            value={amountText}
                            onChange={(e) =>
                              setRowAmountOverrides((prev) => ({
                                ...prev,
                                [preset.id]: formatMesoInput(e.target.value)
                              }))
                            }
                            aria-label={`${preset.name} 금액`}
                            inputMode="numeric"
                            placeholder="0"
                            className={cx(
                              INPUT_CLASS,
                              'py-1 pr-10 text-right font-semibold tabular-nums'
                            )}
                          />
                          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-gray-400">
                            메소
                          </span>
                          <KoreanAmountHint value={amountText} />
                        </div>

                        <div className="relative shrink-0">
                          <div className="inline-flex h-[30px] items-center overflow-hidden rounded-lg border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-700">
                            <button
                              type="button"
                              aria-label={`${preset.name} 개수 줄이기`}
                              disabled={(parsedQuantity ?? 1) <= LEDGER_PRESET_MIN_QUANTITY}
                              onClick={() => setRowQuantity(preset.id, (parsedQuantity ?? 1) - 1)}
                              className="flex h-full w-6 items-center justify-center text-gray-500 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-gray-300 dark:hover:bg-gray-600"
                            >
                              <Minus size={12} />
                            </button>
                            <input
                              value={quantityText}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/\D/g, '').slice(0, 3)
                                setRowQuantityOverrides((prev) => ({
                                  ...prev,
                                  [preset.id]: digits
                                }))
                              }}
                              onBlur={() => {
                                if (parsedQuantity === null) {
                                  clearRowQuantityOverride(preset.id)
                                } else {
                                  setRowQuantity(preset.id, parsedQuantity)
                                }
                              }}
                              inputMode="numeric"
                              aria-label={`${preset.name} 개수`}
                              data-ledger-preset-quantity={preset.name}
                              className="w-9 bg-transparent text-center text-xs font-semibold text-gray-900 tabular-nums focus:outline-none dark:text-gray-100"
                            />
                            <button
                              type="button"
                              aria-label={`${preset.name} 개수 늘리기`}
                              disabled={(parsedQuantity ?? 1) >= LEDGER_PRESET_MAX_QUANTITY}
                              onClick={() => setRowQuantity(preset.id, (parsedQuantity ?? 1) + 1)}
                              className="flex h-full w-6 items-center justify-center text-gray-500 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-35 dark:text-gray-300 dark:hover:bg-gray-600"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                          {parsedQuantity !== null && parsedQuantity > 1 && totalAmount > 0 && (
                            <span className="pointer-events-none absolute top-full right-0 mt-0.5 text-[10px] font-medium whitespace-nowrap text-gray-500 tabular-nums dark:text-gray-400">
                              총 {formatMeso(totalAmount)}
                            </span>
                          )}
                        </div>

                        <Button
                          size="sm"
                          tone={preset.type === 'income' ? 'green' : 'blue'}
                          weight="bold"
                          disabled={busy || totalAmount <= 0 || !entryDate}
                          onClick={() => void registerPreset(preset)}
                          data-ledger-preset-register={preset.name}
                        >
                          등록
                        </Button>

                        <RowActions
                          editLabel={`${preset.name} 수정`}
                          editTitle="수정"
                          onEdit={() => startEditForm(preset)}
                          deleteLabel={`${preset.name} 삭제`}
                          onRequestDelete={() => setDeletingId(preset.id)}
                        />
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-200 px-5 py-3 dark:border-gray-700">
          <Button variant="ghost" tone="neutral" size="lg" onClick={onClose}>
            닫기
          </Button>
        </div>
      </div>
    </div>
  )
}
