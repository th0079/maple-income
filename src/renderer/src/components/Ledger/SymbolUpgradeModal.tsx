import React, { useEffect, useMemo, useState } from 'react'
import { Check, TrendingUp } from 'lucide-react'
import type { Character } from '@shared/types'
import { useLedgerStore } from '../../stores/ledgerStore'
import { notifySuccess } from '../../stores/noticeStore'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { nexonApi } from '../../services/bridge'
import { FilterTabs, cx, type FilterTabOption } from '../../design-system'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import FormDialog, { FORM_FIELD_CLASS, FormField } from '../Common/FormDialog'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import NexonAttribution from '../Common/NexonAttribution'
import {
  fromDateTimeInput,
  fromDateWithRegisterTime,
  toDateInputValue
} from '../../utils/dateInput'
import { reportPersistError } from '../../utils/errorReporting'
import { formatMeso } from '../../utils/incomeCalculator'
import { symbolIcon } from '../../utils/homeworkIcons'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import { addDays, todayKST } from '../../utils/kstDate'
import {
  SYMBOL_CATALOG,
  SYMBOL_UPGRADE_CATEGORY,
  buildSymbolUpgradeDrafts,
  calcSymbolRangeMeso,
  formatSymbolUpgradeMemo,
  getSymbolMaxLevel,
  isSymbolDraftRegistered,
  parseSymbolEquipmentResponse,
  type SymbolKind,
  type SymbolUpgradeDraft
} from '../../utils/symbolUpgradeCost'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

type EntryMode = 'auto' | 'manual'

const MODE_OPTIONS: Array<FilterTabOption<EntryMode>> = [
  { value: 'auto', label: '자동 조회' },
  { value: 'manual', label: '직접 선택' }
]

const SYMBOL_GROUPS: Array<{ kind: SymbolKind; label: string }> = [
  { kind: 'arcane', label: '아케인심볼' },
  { kind: 'authentic', label: '어센틱심볼' },
  { kind: 'grand-authentic', label: '그랜드 어센틱심볼' }
]

/** 전날(D-1) 스냅샷을 함께 조회할 수 있는 최소 날짜(2023-12-21 다음 날) */
const SYMBOL_HISTORY_FIRST_DATE = '2023-12-22'

function defaultAutoCharacterId(characters: readonly Character[], preferredId: string): string {
  const preferred = characters.find((character) => character.id === preferredId)
  if (preferred?.ocid) return preferred.id
  return characters.find((character) => Boolean(character.ocid))?.id ?? characters[0]?.id ?? ''
}

function SymbolIcon({
  name,
  fallbackSrc,
  boxClassName = 'h-8 w-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  imgClassName = 'h-7 w-7 object-contain',
  fallbackSize = 15
}: {
  name: string
  fallbackSrc?: string
  boxClassName?: string
  imgClassName?: string
  fallbackSize?: number
}): React.JSX.Element {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const resolvedSrc = symbolIcon(name) ?? fallbackSrc
  return (
    <span className={cx('flex shrink-0 items-center justify-center', boxClassName)}>
      {resolvedSrc && failedSrc !== resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={name}
          className={imgClassName}
          onError={() => setFailedSrc(resolvedSrc)}
        />
      ) : (
        <TrendingUp size={fallbackSize} />
      )}
    </span>
  )
}

export default function SymbolUpgradeModal({
  characters,
  defaultCharacterId,
  onClose
}: {
  characters: readonly Character[]
  defaultCharacterId: string
  onClose: () => void
}): React.JSX.Element {
  const ledgerEntries = useLedgerStore((state) => state.entries)
  const addEntry = useLedgerStore((state) => state.addEntry)
  const addEntries = useLedgerStore((state) => state.addEntries)
  const ledgerLoaded = useLedgerStore((state) => state.loaded)
  const loadLedger = useLedgerStore((state) => state.load)
  const apiKeyMissing = useApiKeyMissing()

  const hasLinkedCharacter = characters.some((character) => Boolean(character.ocid))
  const [mode, setMode] = useState<EntryMode>(() =>
    apiKeyMissing && !hasLinkedCharacter ? 'manual' : 'auto'
  )

  // ── 자동 조회 상태 ──────────────────────────────────
  const [autoCharacterId, setAutoCharacterId] = useState(() =>
    defaultAutoCharacterId(characters, defaultCharacterId)
  )
  const [autoDate, setAutoDate] = useState(() => todayKST())
  const [drafts, setDrafts] = useState<SymbolUpgradeDraft[]>([])
  const [loading, setLoading] = useState(false)
  const [autoError, setAutoError] = useState<string | null>(null)
  const [emptyReason, setEmptyReason] = useState<string | null>(null)
  const [toggledKeys, setToggledKeys] = useState<Set<string>>(() => new Set())
  const [amountOverrides, setAmountOverrides] = useState<Record<string, string>>({})

  // ── 직접 선택 상태 ──────────────────────────────────
  const [manualDate, setManualDate] = useState(() => toDateInputValue(new Date().toISOString()))
  const [manualCharacterId, setManualCharacterId] = useState(
    () => defaultCharacterId || characters[0]?.id || ''
  )
  const [symbolName, setSymbolName] = useState(SYMBOL_CATALOG[0].name)
  const [fromLevel, setFromLevel] = useState(1)
  const [toLevel, setToLevel] = useState(2)
  const [manualAmount, setManualAmount] = useState(() =>
    formatMesoInput(String(calcSymbolRangeMeso(SYMBOL_CATALOG[0].name, 1, 2)))
  )
  const [manualMemo, setManualMemo] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (ledgerLoaded) return
    loadLedger().catch((err: unknown) =>
      setAutoError(userErrorMessage(err, '가계부를 불러오지 못했습니다.'))
    )
  }, [ledgerLoaded, loadLedger])

  const selectedAutoCharacter = useMemo(
    () => characters.find((character) => character.id === autoCharacterId) ?? null,
    [characters, autoCharacterId]
  )
  const autoOuidMissingNotice = !selectedAutoCharacter || !selectedAutoCharacter.ocid

  useEffect(() => {
    if (mode !== 'auto' || apiKeyMissing || !selectedAutoCharacter?.ocid || !autoDate) {
      return
    }
    const ocid = selectedAutoCharacter.ocid
    const characterName = selectedAutoCharacter.name
    const today = todayKST()
    if (autoDate < SYMBOL_HISTORY_FIRST_DATE || autoDate > today) {
      setDrafts([])
      setEmptyReason('해당 날짜 심볼 정보 없음')
      setAutoError(null)
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setAutoError(null)
    setEmptyReason(null)
    setToggledKeys(new Set())
    setAmountOverrides({})

    const prevDate = addDays(autoDate, -1)
    Promise.all([
      nexonApi.getSymbolEquipmentByDate({ ocid, date: prevDate }),
      autoDate === today
        ? nexonApi.getSymbolEquipment(ocid)
        : nexonApi.getSymbolEquipmentByDate({ ocid, date: autoDate })
    ])
      .then(([beforeRaw, afterRaw]) => {
        if (cancelled) return
        const beforeList = parseSymbolEquipmentResponse(beforeRaw)
        if (!beforeList) {
          setDrafts([])
          setEmptyReason('전날 심볼 정보 없음')
          return
        }
        const afterList = parseSymbolEquipmentResponse(afterRaw)
        if (!afterList) {
          setDrafts([])
          setEmptyReason('해당 날짜 심볼 정보 없음')
          return
        }
        if (beforeList.length === 0 && afterList.length > 0) {
          setDrafts([])
          setEmptyReason('전날 심볼 정보 없음')
          return
        }
        const entryDateIso =
          autoDate === today ? new Date().toISOString() : fromDateTimeInput(autoDate, '12:00')
        setDrafts(buildSymbolUpgradeDrafts(beforeList, afterList, characterName, entryDateIso))
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setDrafts([])
        setAutoError(userErrorMessage(err, '심볼 정보를 불러오지 못했습니다.'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [mode, apiKeyMissing, selectedAutoCharacter, autoDate])

  const registeredKeys = useMemo(
    () =>
      new Set(
        drafts
          .filter((draft) =>
            isSymbolDraftRegistered(
              draft,
              selectedAutoCharacter?.id || undefined,
              ledgerEntries,
              autoDate
            )
          )
          .map((draft) => draft.key)
      ),
    [drafts, selectedAutoCharacter?.id, ledgerEntries, autoDate]
  )

  const isChecked = (draft: SymbolUpgradeDraft): boolean => {
    if (registeredKeys.has(draft.key)) return false
    return draft.isNewEquip ? toggledKeys.has(draft.key) : !toggledKeys.has(draft.key)
  }

  const getDraftAmountText = (draft: SymbolUpgradeDraft): string =>
    amountOverrides[draft.key] ?? formatMesoInput(String(draft.baseCost))

  const getDraftAmount = (draft: SymbolUpgradeDraft): number =>
    parseMesoInput(getDraftAmountText(draft))

  const selectedDrafts = drafts.filter((draft) => isChecked(draft))
  const allSelectedHaveValidAmount =
    selectedDrafts.length > 0 && selectedDrafts.every((draft) => getDraftAmount(draft) > 0)
  const selectedAutoTotal = selectedDrafts.reduce((sum, draft) => sum + getDraftAmount(draft), 0)

  const maxManualLevel = getSymbolMaxLevel(symbolName)
  const defaultManualMemo = formatSymbolUpgradeMemo(symbolName, fromLevel, toLevel)
  const parsedManualAmount = parseMesoInput(manualAmount)
  const canSaveManual = parsedManualAmount > 0 && Boolean(manualDate)

  function toggleDraft(key: string): void {
    setToggledKeys((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function handleSymbolChange(nextName: string): void {
    const nextMax = getSymbolMaxLevel(nextName)
    const nextFrom = Math.min(fromLevel, nextMax - 1)
    const nextTo = Math.min(Math.max(toLevel, nextFrom + 1), nextMax)
    setSymbolName(nextName)
    setFromLevel(nextFrom)
    setToLevel(nextTo)
    setManualAmount(formatMesoInput(String(calcSymbolRangeMeso(nextName, nextFrom, nextTo))))
  }

  function handleFromLevelChange(nextFrom: number): void {
    const nextTo = Math.max(toLevel, nextFrom + 1)
    setFromLevel(nextFrom)
    setToLevel(nextTo)
    setManualAmount(formatMesoInput(String(calcSymbolRangeMeso(symbolName, nextFrom, nextTo))))
  }

  function handleToLevelChange(nextTo: number): void {
    setToLevel(nextTo)
    setManualAmount(formatMesoInput(String(calcSymbolRangeMeso(symbolName, fromLevel, nextTo))))
  }

  async function handleSave(): Promise<void> {
    if (saving) return
    setSaving(true)
    try {
      if (mode === 'auto') {
        if (!allSelectedHaveValidAmount) return
        const characterId = selectedAutoCharacter?.id || undefined
        const items = selectedDrafts.map((draft) => ({
          type: 'expense' as const,
          category: SYMBOL_UPGRADE_CATEGORY,
          amount: getDraftAmount(draft),
          description: draft.description,
          characterId,
          date: draft.date
        }))
        await addEntries(items)
        notifySuccess(
          `${SYMBOL_UPGRADE_CATEGORY} ${items.length.toLocaleString()}건 등록 · ${formatMeso(selectedAutoTotal)}`
        )
        onClose()
      } else {
        if (!canSaveManual) return
        await addEntry(
          'expense',
          SYMBOL_UPGRADE_CATEGORY,
          parsedManualAmount,
          manualMemo.trim() || defaultManualMemo,
          manualCharacterId || undefined,
          fromDateWithRegisterTime(manualDate)
        )
        notifySuccess(`${SYMBOL_UPGRADE_CATEGORY} 추가 · ${formatMeso(parsedManualAmount)}`)
        onClose()
      }
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSaving(false)
    }
  }

  const saveLabel =
    mode === 'auto'
      ? selectedDrafts.length > 0
        ? `${selectedDrafts.length.toLocaleString()}건 등록`
        : '등록'
      : '등록'
  const canSave =
    mode === 'auto'
      ? !loading &&
        ledgerLoaded &&
        !apiKeyMissing &&
        !autoOuidMissingNotice &&
        allSelectedHaveValidAmount
      : ledgerLoaded && canSaveManual

  return (
    <FormDialog
      title="심볼 빠른 등록"
      icon={TrendingUp}
      iconClassName="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
      widthClassName="max-w-xl"
      saveLabel={saveLabel}
      canSave={canSave}
      saving={saving}
      onSave={() => void handleSave()}
      onClose={onClose}
    >
      <div className="flex items-center justify-between gap-2">
        <FilterTabs
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          size="sm"
          aria-label="심볼 등록 방식"
        />
        {mode === 'auto' ? (
          <div className="text-right">
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              선택 {selectedDrafts.length.toLocaleString()}건
            </p>
            <p
              className="text-base font-bold text-rose-600 tabular-nums dark:text-rose-400"
              data-symbol-auto-total
            >
              {formatMeso(selectedAutoTotal)}
            </p>
          </div>
        ) : null}
      </div>

      {mode === 'auto' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="캐릭터">
              <select
                value={autoCharacterId}
                onChange={(e) => setAutoCharacterId(e.target.value)}
                className={FORM_FIELD_CLASS}
                data-symbol-auto-character
              >
                {characters.length === 0 && <option value="">캐릭터 없음</option>}
                {characters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                    {character.ocid ? '' : ' (미연동)'}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="날짜">
              <input
                type="date"
                value={autoDate}
                min={SYMBOL_HISTORY_FIRST_DATE}
                max={todayKST()}
                onChange={(e) => setAutoDate(e.target.value)}
                className={FORM_FIELD_CLASS}
                data-symbol-auto-date
              />
            </FormField>
          </div>

          <div className="max-h-[50vh] min-h-40 overflow-y-auto">
            {apiKeyMissing ? (
              <ApiKeyNotice />
            ) : autoOuidMissingNotice ? (
              <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                캐릭터 연동 필요
              </p>
            ) : autoError ? (
              <p className="py-10 text-center text-sm text-red-600 dark:text-red-400">
                {autoError}
              </p>
            ) : loading ? (
              <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                조회 중...
              </p>
            ) : emptyReason ? (
              <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                {emptyReason}
              </p>
            ) : drafts.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                등록할 심볼 업그레이드 없음
              </p>
            ) : (
              <div className="space-y-2">
                {drafts.map((draft) => {
                  const registered = registeredKeys.has(draft.key)
                  const checked = isChecked(draft)
                  const amountText = getDraftAmountText(draft)
                  const amountInvalid = checked && parseMesoInput(amountText) <= 0
                  return (
                    <div
                      key={draft.key}
                      data-symbol-draft-row={draft.symbolName}
                      className={cx(
                        'flex items-center gap-3 rounded-xl border px-3 transition',
                        registered ? 'py-2' : 'pt-2 pb-5',
                        registered
                          ? 'border-gray-200 bg-gray-50 opacity-60 dark:border-gray-700 dark:bg-gray-900/40'
                          : checked
                            ? 'border-blue-300 bg-blue-50/60 dark:border-blue-700/60 dark:bg-blue-900/20'
                            : 'border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700/40'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={registered}
                        onChange={() => toggleDraft(draft.key)}
                        aria-label={draft.description}
                        className="h-4 w-4 shrink-0 cursor-pointer accent-blue-600 disabled:cursor-not-allowed"
                      />
                      <SymbolIcon name={draft.symbolName} fallbackSrc={draft.symbolIcon} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                            {draft.symbolName}
                          </p>
                          {draft.isNewEquip && (
                            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              신규 장착
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-300">
                          {draft.fromLevel}→{draft.toLevel}레벨
                        </p>
                      </div>
                      {registered ? (
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          <Check size={12} />
                          등록됨
                        </span>
                      ) : (
                        <div className="relative w-36 shrink-0">
                          <input
                            value={amountText}
                            onChange={(e) =>
                              setAmountOverrides((prev) => ({
                                ...prev,
                                [draft.key]: formatMesoInput(e.target.value)
                              }))
                            }
                            aria-label={`${draft.description} 금액`}
                            inputMode="numeric"
                            placeholder="0"
                            className={cx(
                              FORM_FIELD_CLASS,
                              'py-1.5 pr-9 text-right font-semibold tabular-nums',
                              amountInvalid && 'border-red-400 dark:border-red-500'
                            )}
                          />
                          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-gray-400">
                            메소
                          </span>
                          <KoreanAmountHint value={amountText} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          <NexonAttribution />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="날짜">
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className={FORM_FIELD_CLASS}
              />
            </FormField>
            <FormField label="캐릭터">
              <select
                value={manualCharacterId}
                onChange={(e) => setManualCharacterId(e.target.value)}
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

          <FormField label="심볼">
            <div className="max-h-56 space-y-2.5 overflow-y-auto rounded-xl border border-gray-200 p-2.5 dark:border-gray-700">
              {SYMBOL_GROUPS.map((group) => (
                <div key={group.kind} className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                    {group.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {SYMBOL_CATALOG.filter((item) => item.kind === group.kind).map((item) => {
                      const selected = symbolName === item.name
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => handleSymbolChange(item.name)}
                          aria-pressed={selected}
                          data-symbol-pick={item.name}
                          title={item.name}
                          className={cx(
                            'flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition',
                            selected
                              ? 'border-blue-400 bg-blue-50 text-blue-700 ring-1 ring-blue-300 dark:border-blue-500/70 dark:bg-blue-500/15 dark:text-blue-200'
                              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800/70 dark:text-gray-200 dark:hover:bg-gray-700/60'
                          )}
                        >
                          <SymbolIcon
                            name={item.name}
                            boxClassName="h-6 w-6 rounded-md bg-gray-100/80 text-emerald-600 dark:bg-gray-700/70 dark:text-emerald-400"
                            imgClassName="h-5 w-5 object-contain"
                            fallbackSize={13}
                          />
                          <span className="min-w-0 flex-1 truncate text-xs font-medium">
                            {item.region}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </FormField>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
            <FormField label="이전 레벨">
              <select
                value={fromLevel}
                onChange={(e) => handleFromLevelChange(Number(e.target.value))}
                className={FORM_FIELD_CLASS}
                data-symbol-manual-from
              >
                {Array.from({ length: maxManualLevel - 1 }, (_, i) => i + 1).map((lv) => (
                  <option key={lv} value={lv}>
                    Lv.{lv}
                  </option>
                ))}
              </select>
            </FormField>
            <span className="pb-2 text-sm font-semibold text-gray-400">→</span>
            <FormField label="새 레벨">
              <select
                value={toLevel}
                onChange={(e) => handleToLevelChange(Number(e.target.value))}
                className={FORM_FIELD_CLASS}
                data-symbol-manual-to
              >
                {Array.from(
                  { length: maxManualLevel - fromLevel },
                  (_, i) => fromLevel + 1 + i
                ).map((lv) => (
                  <option key={lv} value={lv}>
                    Lv.{lv}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="pb-4">
            <FormField label="비용 (메소)">
              <div className="relative">
                <input
                  value={manualAmount}
                  onChange={(e) => setManualAmount(formatMesoInput(e.target.value))}
                  inputMode="numeric"
                  placeholder="0"
                  className={cx(FORM_FIELD_CLASS, 'pr-12')}
                  data-symbol-manual-amount
                />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
                  메소
                </span>
                <KoreanAmountHint value={manualAmount} />
              </div>
            </FormField>
          </div>

          <FormField label="메모">
            <input
              value={manualMemo}
              onChange={(e) => setManualMemo(e.target.value)}
              placeholder={defaultManualMemo}
              className={FORM_FIELD_CLASS}
              data-symbol-manual-memo
            />
          </FormField>
        </>
      )}
    </FormDialog>
  )
}
