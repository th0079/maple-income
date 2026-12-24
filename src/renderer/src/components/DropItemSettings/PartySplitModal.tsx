import React, { useEffect, useMemo, useState } from 'react'
import { Calculator, Check, Copy, X } from 'lucide-react'
import { useCharacterStore } from '../../stores/characterStore'
import { useDropStore } from '../../stores/dropStore'
import { useNotesStore } from '../../stores/notesStore'
import { formatMeso, formatMesoFull } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { FilterTabs, IconButton, type FilterTabOption } from '../../design-system'
import { hasCustomShareWeights } from '../../utils/bossParty'
import { getPartySplitEntries } from '../../utils/partyDrops'
import { AUCTION_FEE_RATES, calculatePartySplit, type AuctionFeeRate } from '../../utils/partySplit'
import { formatBossPartyOption } from '../../utils/bossParty'

const MIN_PARTY_SIZE = 2
const MAX_PARTY_SIZE = 6
const STORAGE_KEY = 'msi.partySplit'

type SplitMode = 'equal' | 'ratio'

const FEE_RATE_OPTIONS: Array<FilterTabOption<string>> = AUCTION_FEE_RATES.map((rate) => ({
  value: String(rate),
  label: `${Math.round(rate * 100)}%`
}))

const SPLIT_MODE_OPTIONS: Array<FilterTabOption<SplitMode>> = [
  { value: 'equal', label: '균등 분배' },
  { value: 'ratio', label: '비율 분배' }
]

/** 판매 수수료·마지막 파티 인원은 다음에 열 때도 쓰도록 이 기기에만 기억한다 */
function readSaved(): { saleFeeRate: AuctionFeeRate; partySize: number } {
  const fallback = {
    saleFeeRate: AUCTION_FEE_RATES[0] as AuctionFeeRate,
    partySize: MIN_PARTY_SIZE
  }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      saleFeeRate?: number
      partySize?: number
    } | null
    const rate = AUCTION_FEE_RATES.find((candidate) => candidate === saved?.saleFeeRate)
    const size = Number(saved?.partySize)
    return {
      saleFeeRate: rate ?? fallback.saleFeeRate,
      partySize:
        size >= MIN_PARTY_SIZE && size <= MAX_PARTY_SIZE ? Math.floor(size) : fallback.partySize
    }
  } catch {
    return fallback
  }
}

function MesoValue({ value, className }: { value: number; className?: string }): React.JSX.Element {
  return (
    <span title={formatMesoFull(value)} className={`tabular-nums ${className ?? ''}`}>
      {formatMeso(value)}
    </span>
  )
}

const AMOUNT_CELL_TONE = {
  default: {
    box: 'border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/40',
    label: 'text-gray-500 dark:text-gray-400',
    value: 'text-gray-900 dark:text-white'
  },
  fee: {
    box: 'border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/20',
    label: 'text-rose-600 dark:text-rose-400',
    value: 'text-rose-600 dark:text-rose-400'
  },
  result: {
    box: 'border-emerald-300 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/30',
    label: 'text-emerald-700 dark:text-emerald-300',
    value: 'text-emerald-600 dark:text-emerald-400'
  }
} as const

/** 계산 줄의 한 칸: 이름 · 조/억/만 금액 · 정확한 숫자 */
function AmountCell({
  label,
  value,
  tone = 'default'
}: {
  label: string
  value: number
  tone?: keyof typeof AMOUNT_CELL_TONE
}): React.JSX.Element {
  const style = AMOUNT_CELL_TONE[tone]
  return (
    <div className={`min-w-0 rounded-xl border px-3 py-2.5 ${style.box}`}>
      <p className={`text-[11px] font-semibold ${style.label}`}>{label}</p>
      <p
        className={`mt-0.5 truncate font-extrabold tabular-nums ${tone === 'result' ? 'text-xl' : 'text-base'} ${style.value}`}
      >
        {tone === 'fee' && value > 0 ? '−' : ''}
        {formatMeso(value)}
      </p>
      <p className="truncate text-[10px] tabular-nums text-gray-400">
        {value.toLocaleString()} 메소
      </p>
    </div>
  )
}

function Operator({ symbol }: { symbol: string }): React.JSX.Element {
  return (
    <span className="flex items-center text-lg font-bold text-gray-300 dark:text-gray-600">
      {symbol}
    </span>
  )
}

function CopyAmountButton({ amount }: { amount: number }): React.JSX.Element {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard
          ?.writeText(String(amount))
          .then(() => setCopied(true))
          .catch(() => {})
      }}
      title={`${amount.toLocaleString()} 복사`}
      className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-1.5 py-0.5 text-[11px] text-gray-500 transition hover:bg-gray-100 dark:border-gray-600 dark:text-gray-400 dark:hover:bg-gray-700 cursor-pointer"
    >
      {copied ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
      {copied ? '복사됨' : '복사'}
    </button>
  )
}

export default function PartySplitModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  const dropItems = useDropStore((state) => state.items)
  const bossParties = useNotesStore((state) => state.data.bossParties)
  const characters = useCharacterStore((state) => state.characters)
  const [initial] = useState(readSaved)
  const [priceInput, setPriceInput] = useState('')
  const [saleFeeRate, setSaleFeeRate] = useState<AuctionFeeRate>(initial.saleFeeRate)
  const [partySize, setPartySize] = useState(initial.partySize)
  const [selectedPartyId, setSelectedPartyId] = useState('')
  const [splitMode, setSplitMode] = useState<SplitMode>('equal')
  // 비율 분배의 사람별 비율 (0번이 판매자). 입력 중인 문자열을 그대로 둔다
  const [weightInputs, setWeightInputs] = useState<string[]>(() =>
    Array.from({ length: MAX_PARTY_SIZE }, () => '1')
  )

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ saleFeeRate, partySize }))
    } catch {
      // 저장하지 못해도 계산에는 영향 없다
    }
  }, [saleFeeRate, partySize])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  const pricedItems = useMemo(
    () =>
      dropItems.filter((item) => item.price > 0).sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    [dropItems]
  )

  const selectedParty = useMemo(
    () => bossParties.find((party) => party.id === selectedPartyId),
    [bossParties, selectedPartyId]
  )
  const splitEntries = useMemo(
    () => (selectedParty ? getPartySplitEntries(selectedParty, characters, partySize) : null),
    [selectedParty, characters, partySize]
  )

  function handleSelectParty(partyId: string): void {
    setSelectedPartyId(partyId)
    const party = bossParties.find((candidate) => candidate.id === partyId)
    if (!party) return
    const nextSize =
      party.members.length > 0
        ? Math.min(MAX_PARTY_SIZE, Math.max(MIN_PARTY_SIZE, party.members.length))
        : partySize
    if (party.members.length > 0) {
      setPartySize(nextSize)
    }
    const entries = getPartySplitEntries(party, characters, nextSize)
    setWeightInputs(
      Array.from({ length: MAX_PARTY_SIZE }, (_, index) => String(entries[index]?.weight ?? 1))
    )
    setSplitMode(hasCustomShareWeights(party.members) ? 'ratio' : 'equal')
  }

  const salePrice = parseMesoInput(priceInput)
  const weights = useMemo(
    () =>
      weightInputs.slice(0, partySize).map((input) => (splitMode === 'equal' ? 1 : Number(input))),
    [weightInputs, partySize, splitMode]
  )
  const result = useMemo(
    () => calculatePartySplit({ salePrice, saleFeeRate, weights }),
    [salePrice, saleFeeRate, weights]
  )

  function updateWeight(index: number, raw: string): void {
    const cleaned = raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
    setWeightInputs((prev) => prev.map((value, i) => (i === index ? cleaned : value)))
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="파티 분배금 계산"
        className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-gray-700">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Calculator size={18} />
            </span>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                파티 분배금 계산
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                파티원은 교환으로 받는다고 보고 교환 수수료(5%)까지 반영합니다.
              </p>
            </div>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {/* 1. 경매장 판매액 → 실제 수령액 */}
          <div className="space-y-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  경매장 판매액
                </label>
                <div className="relative w-48">
                  <input
                    value={priceInput}
                    onChange={(event) => setPriceInput(formatMesoInput(event.target.value))}
                    inputMode="numeric"
                    placeholder="0"
                    autoFocus
                    className="w-48 rounded-lg border border-gray-300 px-3 py-1.5 pr-10 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                    메소
                  </span>
                  <KoreanAmountHint value={priceInput} />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-500 dark:text-gray-400">경매장 수수료</label>
                <FilterTabs
                  options={FEE_RATE_OPTIONS}
                  value={String(saleFeeRate)}
                  onChange={(value) => setSaleFeeRate(Number(value) as AuctionFeeRate)}
                  size="sm"
                />
              </div>
              {pricedItems.length > 0 && (
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-gray-500 dark:text-gray-400">시세 불러오기</label>
                  <select
                    value=""
                    onChange={(event) => {
                      const item = pricedItems.find(
                        (candidate) => candidate.id === event.target.value
                      )
                      if (item) setPriceInput(formatMesoInput(String(item.price)))
                    }}
                    className="max-w-40 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-800 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                  >
                    <option value="">드롭 아이템</option>
                    {pricedItems.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {formatMeso(item.price)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {/* 판매액 − 수수료 = 실제 수령액 */}
            <div className="grid grid-cols-[1fr_auto_1fr_auto_1.25fr] items-stretch gap-2 pt-2">
              <AmountCell label="판매액" value={salePrice} />
              <Operator symbol="−" />
              <AmountCell
                label={`수수료 ${Math.round(result.saleFeeRate * 100)}%`}
                value={result.saleFee}
                tone="fee"
              />
              <Operator symbol="=" />
              <AmountCell label="실제 수령액" value={result.netProceeds} tone="result" />
            </div>
          </div>

          {/* 2. 인원·분배 방식 */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900/60">
              {Array.from(
                { length: MAX_PARTY_SIZE - MIN_PARTY_SIZE + 1 },
                (_, i) => MIN_PARTY_SIZE + i
              ).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    setPartySize(size)
                    setSelectedPartyId('')
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    partySize === size
                      ? 'bg-white text-amber-600 shadow-sm dark:bg-gray-700 dark:text-amber-300'
                      : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100'
                  }`}
                >
                  {size}인
                </button>
              ))}
            </div>
            <FilterTabs
              options={SPLIT_MODE_OPTIONS}
              value={splitMode}
              onChange={setSplitMode}
              size="sm"
            />
            {bossParties.length > 0 && (
              <select
                value={selectedPartyId}
                onChange={(event) => handleSelectParty(event.target.value)}
                aria-label="내 파티 불러오기"
                className="max-w-44 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
              >
                <option value="">내 파티 불러오기</option>
                {bossParties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {formatBossPartyOption(party, party.members.length)}
                  </option>
                ))}
              </select>
            )}
          </div>
          {selectedParty?.lootRule && (
            <p className="-mt-2 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              분배 · {selectedParty.lootRule}
            </p>
          )}
          {splitMode === 'ratio' && (
            <p className="-mt-2 text-[11px] text-gray-500 dark:text-gray-400">
              파티장이나 딜량이 높은 사람의 비율을 높이세요. 예: 파티장 1.5, 나머지 1
            </p>
          )}

          {/* 3. 사람별 분배 */}
          <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 dark:bg-gray-900/40 dark:text-gray-400">
                <tr>
                  <th className="px-3 py-2 text-left">파티원</th>
                  {splitMode === 'ratio' && <th className="px-3 py-2 text-left">비율</th>}
                  <th className="px-3 py-2 text-right">교환으로 보낼 금액</th>
                  <th className="px-3 py-2 text-right">받는 금액</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {result.members.map((member, index) => {
                  const rowLabel =
                    (splitEntries ? splitEntries[index]?.label : undefined) ??
                    (index === 0 ? '판매자 (나)' : `파티원 ${index + 1}`)
                  return (
                    <tr
                      key={index}
                      className={index === 0 ? 'bg-amber-50/60 dark:bg-amber-950/20' : undefined}
                    >
                      <td className="px-3 py-2 font-semibold text-gray-900 dark:text-white">
                        {rowLabel}
                      </td>
                      {splitMode === 'ratio' && (
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <input
                              value={weightInputs[index]}
                              onChange={(event) => updateWeight(index, event.target.value)}
                              inputMode="decimal"
                              aria-label={`${rowLabel} 비율`}
                              className="w-14 rounded-lg border border-gray-300 px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                            />
                            <span className="text-[11px] tabular-nums text-gray-400">
                              {(member.ratio * 100).toFixed(1)}%
                            </span>
                          </div>
                        </td>
                      )}
                      <td className="px-3 py-2 text-right">
                        {index === 0 ? (
                          <span className="text-xs text-gray-400">-</span>
                        ) : (
                          <>
                            <div className="flex items-center justify-end gap-1.5">
                              <MesoValue
                                value={member.sendAmount}
                                className="font-semibold text-gray-900 dark:text-white"
                              />
                              {member.sendAmount > 0 && (
                                <CopyAmountButton amount={member.sendAmount} />
                              )}
                            </div>
                            <p className="text-[10px] tabular-nums text-gray-400">
                              {member.sendAmount.toLocaleString()} · 수수료{' '}
                              {member.tradeFee.toLocaleString()}
                            </p>
                          </>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <MesoValue
                          value={member.receiveAmount}
                          className="font-bold text-emerald-600 dark:text-emerald-400"
                        />
                        <p className="text-[10px] tabular-nums text-gray-400">
                          {member.receiveAmount.toLocaleString()}
                        </p>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-1 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
            <li>· 경매장 판매 수수료는 기본 5%, MVP 실버 이상이거나 PC방이면 3%입니다.</li>
            <li>
              · 교환은 보낸 메소의 5%가 수수료로 빠집니다. 이 수수료도 분배 비율대로 나눠 내도록
              계산해서, 모두가 최종으로 받는 금액이 비율과 같습니다.
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}
