import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useShallow } from 'zustand/react/shallow'
import { usePotionSessionStore, withoutPotionSession } from '../../stores/potionSessionStore'
import { useCharacterStore } from '../../stores/characterStore'
import { useDropStore } from '../../stores/dropStore'
import { formatMeso } from '../../utils/incomeCalculator'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import RowActions from '../Common/RowActions'
import CharacterWorldTag from '../Common/CharacterWorldTag'
import Collapsible from '../Common/Collapsible'
import DropCharacterGroup, { GROUP_PREVIEW_COUNT } from '../DropItemSettings/DropCharacterGroup'
import { findGroupsToReveal, groupLedgerByCharacter } from './characterGroups'
import { formatMesoInput, parseMesoInputOrNaN } from '../../utils/koreanNumber'
import { OcrCaptureModal, type OcrBannerField } from '../Common/OcrCaptureTrigger'
import { buildDropItemDictionary } from '../../utils/ocr/dictionary'
import {
  isSolErdaFragmentRow,
  parseAuctionOcr,
  type ParsedAuctionRow
} from '../../utils/ocr/parseAuction'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import {
  auctionRowLedgerKind,
  buildLedgerEntryFromAuctionRow,
  hasAuctionSaleRow
} from './auctionRowEntry'
import { runOcrOnBlob } from '../../utils/ocr/recognizeWithPreprocess'
import { auctionNetProceeds } from '../../utils/partySplit'
import {
  formatDate,
  fromDateWithRegisterTime,
  getMonthKey,
  groupByDate,
  monthLabel,
  toDateInputValue,
  toTimeInputValue
} from '../../utils/dateInput'
import Cylinder3DDonutChart from './Cylinder3DDonutChart'
import { useMonthNavigation } from '../../hooks/useMonthNavigation'
import { useWorldScope } from '../../hooks/useWorldScope'
import { scopeCharacters, scopeRecords } from '../../utils/worldScope'
import { useFreshIds } from '../../hooks/useFreshIds'
import type {
  LedgerCategory,
  IncomeCategory,
  ExpenseCategory,
  LedgerEntry,
  PotionSessionEntry
} from '@shared/types'
import LedgerEntryEditModal from './LedgerEntryEditModal'
import PotionSessionEditModal from '../PotionSession/PotionSessionEditModal'
import QuickLedgerModal from '../EnhanceHistory/components/QuickLedgerModal'
import {
  BookOpen,
  Bookmark,
  Camera,
  ChevronDown,
  Plus,
  ChevronLeft,
  ChevronRight,
  Sword,
  Sparkle,
  Sparkles,
  Package,
  ShoppingCart,
  Coins,
  CircleDollarSign,
  TrendingUp,
  Star,
  Zap,
  Dices,
  Tag,
  ShoppingBag,
  HelpCircle,
  type LucideIcon
} from 'lucide-react'
import PageHeader from '../Common/PageHeader'
import ResetInputsButton from '../Common/ResetInputsButton'
import { notifySuccess, notifyUndoable, useNoticeStore } from '../../stores/noticeStore'
import { reportPersistError } from '../../utils/errorReporting'
import { Button, FilterTabs, IconButton, type FilterTabOption } from '../../design-system'
import CharacterSelect, {
  ALL_CHARACTERS_ID,
  UNASSIGNED_CHARACTER_ID
} from '../Common/CharacterSelect'

import {
  SALE_FEE_OPTIONS,
  isAuctionSaleCategory,
  isQuantityFragmentCategory,
  quantitySaleAmount,
  type SaleFeeOption
} from './categories'
import {
  OTHER_CATEGORY,
  displayCategoryName,
  selectableLedgerCategoriesOf,
  ledgerCategoryColor,
  ledgerCategoryIconColor,
  ledgerCategoryOrder,
  type LedgerCategoryLists
} from '../../utils/ledgerCategories'
import LedgerCategoryManager from './LedgerCategoryManager'
import LedgerPresetModal from './LedgerPresetModal'
import ItemPurchaseModal from './ItemPurchaseModal'
import SymbolUpgradeModal from './SymbolUpgradeModal'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

// 카테고리 아이콘 (색은 도넛 조각과 같은 카테고리 색, 라이트 모드에서는 조금 짙게 — ledgerCategoryIconColor)
const INCOME_ICON: Record<IncomeCategory, LucideIcon> = {
  사냥: Sword,
  '아이템 판매': Package,
  '주화 판매': CircleDollarSign,
  '솔 에르다 조각 판매': Sparkle,
  '메이플포인트 환전': Coins,
  '자산 보정': HelpCircle,
  기타: BookOpen
}

const EXPENSE_ICON: Record<ExpenseCategory, LucideIcon> = {
  '스타포스 강화': Star,
  '잠재능력 재설정': Sparkles,
  '어빌리티 재설정': Dices,
  '주문서 강화': Zap,
  '아이템 구매': ShoppingCart,
  '심볼 업그레이드': TrendingUp,
  '솔 에르다 조각 구매': Sparkle,
  '메이플포인트 환전': Coins,
  '자산 보정': HelpCircle,
  기타: BookOpen
}

// 예전 카테고리는 지금 카테고리로 묶어 집계·표시한다
const normalizeCategory = displayCategoryName

function getCategoryColor(
  cat: string,
  type: 'income' | 'expense',
  custom: LedgerCategoryLists
): string {
  return ledgerCategoryColor(type, cat, custom)
}

function getCategoryIcon(
  cat: string,
  type: 'income' | 'expense',
  custom: LedgerCategoryLists
): React.ReactNode {
  const Icon =
    (custom[type].includes(cat)
      ? Tag
      : type === 'income'
        ? INCOME_ICON[cat as IncomeCategory]
        : EXPENSE_ICON[cat as ExpenseCategory]) ?? BookOpen
  return <Icon size={13} style={{ color: ledgerCategoryIconColor(type, cat, custom) }} />
}

/** 새 항목 추가 입력란 공통 모양. transition을 걸면 포커스 외곽선이 글자색(흰색)에서 시작해 번쩍인다 */
const ENTRY_FIELD =
  'w-full border text-gray-900 placeholder:text-gray-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/40 focus:outline-none dark:text-gray-100 dark:placeholder:text-gray-500'
/** 윗줄 입력란: 캐릭터 선택 칸과 같은 곡률·바탕 */
const ENTRY_TOP_FIELD = `${ENTRY_FIELD} h-[42px] rounded-xl border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-gray-600 text-sm`
/** 금액 칸 안의 입력란 */
const ENTRY_AMOUNT_FIELD = `${ENTRY_FIELD} h-12 rounded-lg border-gray-300 bg-white font-bold tabular-nums dark:border-gray-600 dark:bg-gray-700`

/** 단추로 만든 라디오 묶음: Tab은 고른 단추에만 서고, 방향키로 옆 단추를 고른다 */
function moveRadioByArrow(event: React.KeyboardEvent<HTMLDivElement>): void {
  const step =
    event.key === 'ArrowRight' || event.key === 'ArrowDown'
      ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
        ? -1
        : 0
  if (step === 0) return
  const radios = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
  const index = radios.indexOf(document.activeElement as HTMLButtonElement)
  if (index < 0) return
  event.preventDefault()
  const next = radios[(index + step + radios.length) % radios.length]
  next.focus()
  next.click()
}

/** 타임라인 내역을 캐릭터별로 묶을지, 날짜별로 묶을지 */
type LedgerGrouping = 'character' | 'date'
const GROUPING_STORAGE_KEY = 'ledgerList.grouping'
const GROUPING_OPTIONS: FilterTabOption<LedgerGrouping>[] = [
  { value: 'character', label: '캐릭터별' },
  { value: 'date', label: '날짜별' }
]

/** 마지막으로 고른 묶기 방식 (기기별, 없으면 캐릭터별) */
function readStoredGrouping(): LedgerGrouping {
  try {
    return localStorage.getItem(GROUPING_STORAGE_KEY) === 'date' ? 'date' : 'character'
  } catch {
    return 'character'
  }
}

const CHARTS_OPEN_STORAGE_KEY = 'ledger.categoryChartsOpen'
function readStoredChartsOpen(): boolean {
  try {
    return localStorage.getItem(CHARTS_OPEN_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function toggledSet(current: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(current)
  if (!next.delete(key)) next.add(key)
  return next
}

export default function Ledger(): React.JSX.Element {
  const {
    entries: allEntries,
    addEntry,
    addEntries,
    removeEntry,
    restoreEntries
  } = useLedgerStore(
    useShallow((state) => ({
      entries: state.entries,
      addEntry: state.addEntry,
      addEntries: state.addEntries,
      removeEntry: state.removeEntry,
      restoreEntries: state.restoreEntries
    }))
  )
  // 월드 보기: 고른 월드의 항목과 캐릭터만 보이고, 새 항목도 그 월드 캐릭터 중에서 고른다
  // (캐릭터 이름은 다른 월드로 리프한 캐릭터의 예전 항목도 나오도록 모든 캐릭터에서 찾는다)
  const { world, resolve } = useWorldScope()
  const allCharacters = useCharacterStore((state) => state.characters)
  const characters = useMemo(() => scopeCharacters(allCharacters, world), [allCharacters, world])
  const entries = useMemo(
    () => scopeRecords(allEntries, world, resolve),
    [allEntries, world, resolve]
  )
  const potionSessionEntries = usePotionSessionStore((s) => s.entries)
  const linkedLedgerEntryIds = useMemo(
    () =>
      new Set(potionSessionEntries.map((e) => e.ledgerEntryId).filter((id): id is string => !!id)),
    [potionSessionEntries]
  )

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  /** 편집 팝업으로 고치는 항목 (사냥 연동 항목은 이어진 사냥 기록을 고친다) */
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null)
  const [editingSession, setEditingSession] = useState<PotionSessionEntry | null>(null)
  const [quickLedgerOpen, setQuickLedgerOpen] = useState(false)
  // 드롭 아이템 구매 빠른 등록 팝업 (새 항목 추가의 아이템 구매와 따로)
  const [itemPurchaseOpen, setItemPurchaseOpen] = useState(false)
  const [symbolUpgradeOpen, setSymbolUpgradeOpen] = useState(false)
  const [presetModalOpen, setPresetModalOpen] = useState(false)
  const dropItems = useDropStore((state) => state.items)
  const [ocrOpen, setOcrOpen] = useState(false)
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrDraft, setOcrDraft] = useState<{
    rows: ParsedAuctionRow[]
    selectedIndex: number
    /** 한 번에 등록할 줄 (기본은 금액을 아는 줄 모두) */
    checked?: boolean[]
    previewBlob: Blob | null
    rawText: string
    error?: string
  } | null>(null)
  const ocrRequest = useLatestRequest()
  const ledgerPresets = useSettingsStore((state) => state.ledgerPresets)
  const replaceLedgerPresetCategory = useSettingsStore((state) => state.replaceLedgerPresetCategory)

  const removeSession = usePotionSessionStore((s) => s.removeEntry)
  const [newType, setNewType] = useState<'income' | 'expense'>('income')
  const [newCategory, setNewCategory] = useState<LedgerCategory>('사냥')
  const [newAmount, setNewAmount] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newSaleFee, setNewSaleFee] = useState<SaleFeeOption>('0.05')
  // 솔 에르다 조각 판매·구매: 개수 × 개당 가격으로 넣거나(기본) 총액으로 넣는다
  const [newSaleMode, setNewSaleMode] = useState<'quantity' | 'total'>('quantity')
  const [newQuantity, setNewQuantity] = useState('')
  const [newUnitPrice, setNewUnitPrice] = useState('')
  // 개수로 입력한 개당 가격을 사냥 기록의 솔 에르다 조각 시세로 등록할지 (기본 켬)
  const [newRegisterPrice, setNewRegisterPrice] = useState(true)
  const setSolErdaFragmentPrice = useSettingsStore((state) => state.setSolErdaFragmentPrice)
  // 사용자가 만든 카테고리: 새 항목 추가 카드 머리 [카테고리 관리]에서 만들기·이름 바꾸기·지우기
  const ledgerCategories = useSettingsStore((state) => state.ledgerCategories)
  const [categoryManagerOpen, setCategoryManagerOpen] = useState(false)
  const [newDate, setNewDate] = useState(() => toDateInputValue(new Date().toISOString()))
  const [newCharacterId, setNewCharacterId] = useState('')
  // 지난 월드를 보는 중이면 그 월드에 캐릭터가 없으므로 모든 캐릭터 중에서 고른다
  const formCharacters = characters.length > 0 ? characters : allCharacters
  // 고른 캐릭터가 없으면(처음·지운 캐릭터) 대표 캐릭터(목록 맨 위)로 기록한다
  const selectedCharacterId = formCharacters.some((character) => character.id === newCharacterId)
    ? newCharacterId
    : (formCharacters[0]?.id ?? '')
  const [filterType, setFilterType] = useState<'income' | 'expense' | null>(null)
  const [filterCategory, setFilterCategory] = useState<LedgerCategory | null>(null)
  /** 캐릭터별 보기 (ALL_CHARACTERS_ID = 전체, UNASSIGNED_CHARACTER_ID = 캐릭터 미지정) */
  const [pickedFilterCharacterId, setFilterCharacterId] = useState(ALL_CHARACTERS_ID)
  // 새 항목은 늘 캐릭터가 있으니, `캐릭터 미지정` 보기는 캐릭터 없이 남은 예전 항목이 있을 때만 둔다
  const showUnassignedFilter = entries.some((entry) => !entry.characterId)
  // 다른 월드를 고르거나 미지정 항목이 없어지면, 지금 목록에 없는 보기는 전체 캐릭터로 돌아간다
  const filterCharacterId =
    pickedFilterCharacterId === ALL_CHARACTERS_ID ||
    (pickedFilterCharacterId === UNASSIGNED_CHARACTER_ID && showUnassignedFilter) ||
    characters.some((character) => character.id === pickedFilterCharacterId)
      ? pickedFilterCharacterId
      : ALL_CHARACTERS_ID

  const {
    months,
    displayMonth,
    monthIdx,
    isCurrentMonth,
    goPrevMonth,
    goNextMonth,
    goCurrentMonth
  } = useMonthNavigation(entries)

  const monthEntries = useMemo(
    () => entries.filter((e) => getMonthKey(e.date) === displayMonth),
    [entries, displayMonth]
  )

  const prevMonthKey = useMemo(() => {
    const d = new Date(displayMonth + '-01T00:00:00')
    d.setMonth(d.getMonth() - 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  }, [displayMonth])

  const prevMonthEntries = useMemo(
    () => entries.filter((e) => getMonthKey(e.date) === prevMonthKey),
    [entries, prevMonthKey]
  )

  const totalIncome = useMemo(
    () => monthEntries.filter((e) => e.type === 'income').reduce((s, e) => s + e.amount, 0),
    [monthEntries]
  )
  const totalExpense = useMemo(
    () => monthEntries.filter((e) => e.type === 'expense').reduce((s, e) => s + e.amount, 0),
    [monthEntries]
  )
  const netIncome = totalIncome - totalExpense
  const prevNetIncome = prevMonthEntries.reduce(
    (s, e) => s + (e.type === 'income' ? e.amount : -e.amount),
    0
  )
  const growthRate =
    prevNetIncome !== 0 ? ((netIncome - prevNetIncome) / Math.abs(prevNetIncome)) * 100 : 0

  // 카테고리별 집계 (정규화 포함)
  const incomeByCategory = useMemo(() => {
    const map = new Map<string, number>()
    monthEntries
      .filter((e) => e.type === 'income')
      .forEach((e) => {
        const cat = normalizeCategory(e.category, 'income') as string
        map.set(cat, (map.get(cat) ?? 0) + e.amount)
      })
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .filter((i) => i.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [monthEntries])

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>()
    monthEntries
      .filter((e) => e.type === 'expense')
      .forEach((e) => {
        const cat = normalizeCategory(e.category, 'expense') as string
        map.set(cat, (map.get(cat) ?? 0) + e.amount)
      })
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .filter((i) => i.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [monthEntries])

  /** 캐릭터별 보기 조건에 맞는 기록인지 */
  const matchesCharacter = useCallback(
    (entry: LedgerEntry): boolean => {
      if (filterCharacterId === ALL_CHARACTERS_ID) return true
      if (filterCharacterId === UNASSIGNED_CHARACTER_ID) return !entry.characterId
      return entry.characterId === filterCharacterId
    },
    [filterCharacterId]
  )

  /** 선택한 캐릭터의 이번 달 수입·지출 (전체 보기에서는 null) */
  const characterSummary = useMemo(() => {
    if (filterCharacterId === ALL_CHARACTERS_ID) return null
    const scoped = monthEntries.filter(matchesCharacter)
    const income = scoped.filter((e) => e.type === 'income').reduce((sum, e) => sum + e.amount, 0)
    const expense = scoped.filter((e) => e.type === 'expense').reduce((sum, e) => sum + e.amount, 0)
    return { income, expense, net: income - expense }
  }, [filterCharacterId, monthEntries, matchesCharacter])

  const filteredEntries = useMemo(() => {
    return monthEntries
      .filter((e) => (filterType ? e.type === filterType : true))
      .filter((e) =>
        filterCategory ? normalizeCategory(e.category, e.type) === filterCategory : true
      )
      .filter(matchesCharacter)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [monthEntries, filterType, filterCategory, matchesCharacter])

  // 새로 추가한 항목 줄만 미끄러져 들어온다 (달·거르기를 바꾸면 기준을 새로 잡는다)
  const freshEntryIds = useFreshIds(
    filteredEntries.map((entry) => entry.id),
    `${displayMonth}|${filterType}|${filterCategory}|${filterCharacterId}`
  )

  const groupedTimeline = useMemo(() => {
    return groupByDate(filteredEntries).map((group) => ({
      ...group,
      dayTotal: group.entries.reduce(
        (sum, e) => sum + (e.type === 'income' ? e.amount : -e.amount),
        0
      )
    }))
  }, [filteredEntries])

  // 내역 묶기: 캐릭터별(얼굴은 묶음 머리에 한 번) 또는 날짜별
  const [grouping, setGrouping] = useState<LedgerGrouping>(readStoredGrouping)
  /** 접은 캐릭터 묶음 · [더 보기]로 전부 펼친 묶음 (`달:캐릭터`) */
  const [closedGroups, setClosedGroups] = useState<ReadonlySet<string>>(new Set())
  const [fullListGroups, setFullListGroups] = useState<ReadonlySet<string>>(new Set())
  const characterGroups = useMemo(() => groupLedgerByCharacter(filteredEntries), [filteredEntries])

  // 새로 추가했거나 방금 고친 항목은 접은 묶음이나 [더 보기] 뒤에 가려지지 않게 그 묶음을 펼친다
  const [editedEntryId, setEditedEntryId] = useState<string | null>(null)
  useEffect(() => {
    if (freshEntryIds.size === 0 && !editedEntryId) return
    const ids = new Set(freshEntryIds)
    if (editedEntryId) ids.add(editedEntryId)
    const { open, full } = findGroupsToReveal(characterGroups, ids, GROUP_PREVIEW_COUNT)
    const keyOf = (characterId: string): string => `${displayMonth}:${characterId}`
    if (open.length > 0) {
      const opened = new Set(open.map(keyOf))
      setClosedGroups((current) => new Set([...current].filter((key) => !opened.has(key))))
    }
    if (full.length > 0) setFullListGroups((current) => new Set([...current, ...full.map(keyOf)]))
    setEditedEntryId(null)
    // 추가·편집한 순간에만 펼친다 (그 뒤 사용자가 다시 접을 수 있게 목록이 바뀔 때는 실행하지 않는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshEntryIds, editedEntryId])

  // 수익 카드 아래 카테고리 그래프를 펼쳤는지 (기기별 저장, 처음엔 접힘)
  const [categoryChartsOpen, setCategoryChartsOpen] = useState(readStoredChartsOpen)

  function toggleCategoryCharts(): void {
    const next = !categoryChartsOpen
    setCategoryChartsOpen(next)
    try {
      localStorage.setItem(CHARTS_OPEN_STORAGE_KEY, String(next))
    } catch {
      // 저장소를 못 쓰면 이번 실행에만 적용한다
    }
  }

  function changeGrouping(next: LedgerGrouping): void {
    setGrouping(next)
    try {
      localStorage.setItem(GROUPING_STORAGE_KEY, next)
    } catch {
      // 저장소를 못 쓰면 이번 실행에만 적용한다
    }
  }

  // 양방향 바 계산
  const grandTotal = totalIncome + totalExpense
  const incomeBarW = grandTotal > 0 ? (totalIncome / grandTotal) * 100 : 0
  const expenseBarW = grandTotal > 0 ? (totalExpense / grandTotal) * 100 : 0

  // 입력 시 카테고리 자동 전환
  function handleTypeChange(t: 'income' | 'expense'): void {
    setNewType(t)
    setNewCategory(t === 'income' ? '사냥' : '스타포스 강화')
  }

  function buildAuctionFields(row: ParsedAuctionRow): OcrBannerField[] {
    const nextType: 'income' | 'expense' =
      row.tradeType === 'sell' ? 'income' : row.tradeType === 'buy' ? 'expense' : newType
    const isFragment = isSolErdaFragmentRow(row)
    const nextCategory: LedgerCategory = isFragment
      ? nextType === 'income'
        ? '솔 에르다 조각 판매'
        : '솔 에르다 조각 구매'
      : nextType === 'income'
        ? '아이템 판매'
        : '아이템 구매'

    const fields: OcrBannerField[] = [
      { label: '분류', value: `${nextType === 'income' ? '수입' : '지출'} · ${nextCategory}` },
      { label: '항목', value: row.itemName + (row.nameCorrected ? ' (사전 보정)' : '') }
    ]

    if (isFragment && row.quantity > 0 && row.unitPrice) {
      fields.push({
        label: '금액',
        value: `${row.quantity}개 × ${formatMeso(row.unitPrice)}`,
        tone: 'amber'
      })
    } else {
      const amt = row.totalPrice ?? row.unitPrice ?? 0
      if (row.quantity > 1) fields.push({ label: '수량', value: `${row.quantity}개` })
      if (amt > 0) fields.push({ label: '금액', value: formatMeso(amt), tone: 'amber' })
    }
    if (row.date) {
      fields.push({ label: '날짜', value: row.date })
    }
    if (row.priceCrossChecked) {
      fields.push({ label: '', value: '✓ 검산 일치', tone: 'emerald' })
    }
    return fields
  }

  function applyAuctionRowToLedgerForm(row: ParsedAuctionRow): void {
    // 한 번에 추가(auctionRowEntry)와 같은 종류·카테고리 규칙
    const { type: nextType, category: nextCategory } = auctionRowLedgerKind(row, newType)
    const isFragment = isSolErdaFragmentRow(row)

    setNewType(nextType)
    setNewCategory(nextCategory)

    if (isFragment) {
      if (row.quantity > 0 && row.unitPrice) {
        setNewSaleMode('quantity')
        setNewQuantity(formatMesoInput(String(row.quantity)))
        setNewUnitPrice(formatMesoInput(String(row.unitPrice)))
      } else {
        setNewSaleMode('total')
        const amt = row.totalPrice ?? row.unitPrice ?? 0
        setNewAmount(amt > 0 ? formatMesoInput(String(amt)) : '')
      }
    } else {
      const amt = row.totalPrice ?? row.unitPrice ?? 0
      setNewAmount(amt > 0 ? formatMesoInput(String(amt)) : '')
    }

    setNewDesc(row.quantity > 1 ? `${row.itemName} ${row.quantity}개` : row.itemName)
    if (row.date) {
      setNewDate(row.date)
    }
  }

  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  function resetLedgerOcr(): void {
    ocrRequest.cancel()
    setOcrBusy(false)
    setOcrDraft(null)
  }

  async function handleLedgerOcrBlob(blob: Blob): Promise<void> {
    if (ocrBusy) return
    const requestId = ocrRequest.begin()
    setOcrBusy(true)
    try {
      const dictionary = buildDropItemDictionary(dropItems.map((item) => item.name))
      const ocrRes = await runOcrOnBlob(blob, {
        preset: 'auction',
        fallbackPreset: 'standard',
        shouldRetry: (res) => parseAuctionOcr(res.lines, dictionary).length === 0
      })
      if (!ocrRequest.isLatest(requestId)) return
      if (!ocrRes.ok) {
        setOcrDraft({
          rows: [],
          selectedIndex: 0,
          previewBlob: blob,
          rawText: '',
          error: ocrRes.message
        })
        return
      }
      const rows = parseAuctionOcr(ocrRes.lines, dictionary)
      setOcrDraft({
        rows,
        selectedIndex: 0,
        checked: rows.map((row) => buildLedgerOcrEntry(row) !== null),
        previewBlob: blob,
        rawText: ocrRes.text
      })
    } catch (err) {
      if (!ocrRequest.isLatest(requestId)) return
      setOcrDraft({
        rows: [],
        selectedIndex: 0,
        previewBlob: blob,
        rawText: '',
        error: userErrorMessage(err, '이미지를 인식하지 못했습니다.')
      })
    } finally {
      if (ocrRequest.isLatest(requestId)) setOcrBusy(false)
    }
  }

  const canApplyLedgerOcr = Boolean(ocrDraft && ocrDraft.rows.length > 0)

  /** 인식한 한 줄 → 가계부 항목 ([입력란 채우기]로 채운 뒤 [추가]한 것과 같은 규칙, 지금 폼의 캐릭터·수수료·날짜) */
  function buildLedgerOcrEntry(
    row: ParsedAuctionRow
  ): ReturnType<typeof buildLedgerEntryFromAuctionRow> {
    return buildLedgerEntryFromAuctionRow(row, {
      fallbackType: newType,
      saleFee: newSaleFee,
      characterId: selectedCharacterId || undefined,
      fallbackDate: newDate
    })
  }
  const ledgerOcrCheckedCount = ocrDraft?.checked?.filter(Boolean).length ?? 0
  const [ocrBulkSaving, setOcrBulkSaving] = useState(false)

  /**
   * 체크한 줄을 한 번에 가계부에 넣는다 (알림의 [되돌리기]로 한 번에 지운다).
   * 남은 줄이 있으면 창을 열어 두어 다른 캐릭터로 이어서 넣을 수 있게 한다
   */
  async function registerLedgerOcrRows(): Promise<void> {
    if (!ocrDraft || ocrBulkSaving) return
    const draft = ocrDraft
    const registeredIndexes = new Set<number>()
    const items = draft.rows.flatMap((row, index) => {
      if (!draft.checked?.[index]) return []
      const item = buildLedgerOcrEntry(row)
      if (!item) return []
      registeredIndexes.add(index)
      return [item]
    })
    if (items.length === 0) return
    setOcrBulkSaving(true)
    try {
      const before = useLedgerStore.getState().entries
      const adding = addEntries(items)
      const after = useLedgerStore.getState().entries
      await adding
      const total = items.reduce(
        (sum, item) => sum + (item.type === 'income' ? item.amount : -item.amount),
        0
      )
      const remainingRows = draft.rows.filter((_, index) => !registeredIndexes.has(index))
      // 넣을 수 있는 줄이 더 없으면 창을 닫는다
      if (!remainingRows.some((row) => buildLedgerOcrEntry(row) !== null)) {
        setOcrOpen(false)
        setOcrDraft(null)
      } else {
        setOcrDraft((prev) =>
          prev && prev.rows === draft.rows
            ? {
                ...prev,
                rows: remainingRows,
                selectedIndex: 0,
                checked: remainingRows.map(() => false)
              }
            : prev
        )
      }
      notifyUndoable(
        `가계부 ${items.length.toLocaleString()}건 추가 · ${total < 0 ? '-' : '+'}${formatMeso(Math.abs(total))}`,
        () => restoreEntries(before, after)
      )
    } catch (err) {
      reportPersistError(err)
    } finally {
      setOcrBulkSaving(false)
    }
  }

  function applyLedgerOcrDraft(): void {
    if (!ocrDraft || !canApplyLedgerOcr) return
    const snap = {
      newType,
      newCategory,
      newSaleMode,
      newQuantity,
      newUnitPrice,
      newAmount,
      newDesc,
      newDate
    }

    applyAuctionRowToLedgerForm(ocrDraft.rows[ocrDraft.selectedIndex] ?? ocrDraft.rows[0])

    setOcrOpen(false)
    setOcrDraft(null)
    useNoticeStore.getState().pushNotice('스샷 내용을 입력란에 채웠습니다', 'success', {
      label: '되돌리기',
      run: () => {
        setNewType(snap.newType)
        setNewCategory(snap.newCategory)
        setNewSaleMode(snap.newSaleMode)
        setNewQuantity(snap.newQuantity)
        setNewUnitPrice(snap.newUnitPrice)
        setNewAmount(snap.newAmount)
        setNewDesc(snap.newDesc)
        setNewDate(snap.newDate)
      }
    })
  }

  // 경매장에서 파는 수입(아이템 판매·솔 에르다 조각 판매)은 입력 금액을 판매 금액으로 보고 수수료를 뗀 실수령액을 기록한다
  const isAuctionSale = isAuctionSaleCategory(newType, newCategory)
  const saleFeeRate = isAuctionSale && newSaleFee !== 'none' ? Number(newSaleFee) : undefined
  // 솔 에르다 조각 판매·구매: 개수로 넣으면 금액 = 개수 × 개당 가격
  const isFragmentCategory = isQuantityFragmentCategory(newType, newCategory)
  const isQuantityEntry = isFragmentCategory && newSaleMode === 'quantity'
  const enteredQuantity = Number(newQuantity.replace(/,/g, ''))
  const enteredUnitPrice = parseMesoInputOrNaN(newUnitPrice)
  const enteredAmount = isQuantityEntry
    ? quantitySaleAmount(enteredQuantity, enteredUnitPrice)
    : parseMesoInputOrNaN(newAmount)
  const recordedAmount =
    saleFeeRate === undefined || isNaN(enteredAmount)
      ? enteredAmount
      : auctionNetProceeds(enteredAmount, saleFeeRate)

  async function handleAdd(): Promise<void> {
    if (isNaN(recordedAmount) || recordedAmount <= 0) return
    const quantity = Math.floor(enteredQuantity)
    const unitPrice = Math.floor(enteredUnitPrice)
    await addEntry(
      newType,
      newCategory,
      recordedAmount,
      newDesc.trim() || undefined,
      selectedCharacterId || undefined,
      fromDateWithRegisterTime(newDate),
      {
        ...(isQuantityEntry && { quantity, unitPrice }),
        ...(saleFeeRate !== undefined && { salePrice: enteredAmount, feeRate: saleFeeRate })
      }
    )
    // 개당 가격을 사냥 기록의 솔 에르다 조각 시세로 등록한다 (체크했을 때)
    const registerPrice = isQuantityEntry && newRegisterPrice
    if (registerPrice) await setSolErdaFragmentPrice(unitPrice)
    notifySuccess(
      `${newCategory} 추가 · ${formatMeso(recordedAmount)}${
        registerPrice ? ` · 조각 시세 ${formatMeso(unitPrice)}` : ''
      }`
    )
    setNewAmount('')
    setNewQuantity('')
    setNewDesc('')
  }

  /** 새 항목 추가 입력란을 처음 값으로 */
  function resetNewEntryInputs(): void {
    setNewType('income')
    setNewCategory('사냥')
    setNewAmount('')
    setNewDesc('')
    setNewSaleFee('0.05')
    setNewSaleMode('quantity')
    setNewQuantity('')
    setNewUnitPrice('')
    setNewRegisterPrice(true)
    setNewDate(toDateInputValue(new Date().toISOString()))
    setNewCharacterId('')
  }

  async function handleRemove(id: string): Promise<void> {
    const entry = entries.find((candidate) => candidate.id === id)
    try {
      const before = useLedgerStore.getState().entries
      await removeEntry(id)
      // 저장하는 사이 바뀐 다른 항목이 섞이지 않게 이 항목만 뺀 목록을 쓴다
      const after = before.filter((candidate) => candidate.id !== id)
      const removed = !useLedgerStore.getState().entries.some((candidate) => candidate.id === id)
      // 지우지 않았으면(사냥 기록 연동 항목) 알리지 않는다
      if (entry && removed) {
        notifyUndoable(
          `${normalizeCategory(entry.category, entry.type)} 삭제 · ${formatMeso(entry.amount)}`,
          () => restoreEntries(before, after)
        )
      }
    } catch (err) {
      console.error('[Ledger] Failed to remove entry:', err)
    } finally {
      setDeleteConfirmId(null)
    }
  }

  /** 사냥 연동 항목이면 이어진 사냥 기록 */
  function linkedSessionOf(entry: LedgerEntry): PotionSessionEntry | undefined {
    return potionSessionEntries.find((session) => session.ledgerEntryId === entry.id)
  }

  function startEdit(entry: LedgerEntry): void {
    setDeleteConfirmId(null)
    const session = linkedSessionOf(entry)
    if (session) setEditingSession(session)
    else setEditingEntry(entry)
  }

  /** 사냥 연동 항목은 이어진 사냥 기록을 지운다 (가계부 항목도 함께 지워진다) */
  async function handleRemoveEntry(entry: LedgerEntry): Promise<void> {
    const session = linkedSessionOf(entry)
    if (!session) {
      await handleRemove(entry.id)
      return
    }
    try {
      const { captureUndoSnapshot, restoreUndoSnapshot } = usePotionSessionStore.getState()
      const before = captureUndoSnapshot()
      await removeSession(session.id)
      const after = withoutPotionSession(before, session.id)
      notifyUndoable(`사냥 기록 삭제 · ${formatMeso(entry.amount)}`, () =>
        restoreUndoSnapshot(before, after)
      )
    } catch (err) {
      console.error('[Ledger] Failed to remove hunting entry:', err)
    } finally {
      setDeleteConfirmId(null)
    }
  }

  const currentCategories = selectableLedgerCategoriesOf(newType, ledgerCategories)

  /**
   * 도넛은 카테고리 고정 순서로 그린다 — 이웃 조각이 늘 카테고리 색 순서의 이웃이라 서로 구별되고
   * (금액 순이면 비슷한 색이 붙을 수 있다), 달을 바꿔도 조각 자리가 같다. 범례 목록은 금액 순 그대로
   */
  function inCategoryOrder<T extends { name: string }>(
    items: readonly T[],
    type: 'income' | 'expense'
  ): T[] {
    return [...items].sort(
      (a, b) =>
        ledgerCategoryOrder(type, a.name, ledgerCategories) -
        ledgerCategoryOrder(type, b.name, ledgerCategories)
    )
  }

  /** 관리 창에서 이름을 바꾸거나 지운 카테고리를 고르고 있었으면 따라 바꾼다 (지우면 '기타') */
  function handleCategoryChanged(
    type: 'income' | 'expense',
    from: string,
    to: string | null
  ): void {
    const next = to ?? OTHER_CATEGORY
    if (newType === type && newCategory === from) setNewCategory(next)
    if (filterType === type && filterCategory === from) setFilterCategory(next)
    void replaceLedgerPresetCategory(type, from, next)
  }

  /** 가계부 항목 한 줄. 캐릭터별로 묶었으면 캐릭터 대신 날짜를 보여 준다 */
  function renderEntryRow(entry: LedgerEntry, by: LedgerGrouping): React.JSX.Element {
    const normalizedCat = normalizeCategory(entry.category, entry.type) as string
    const character = allCharacters.find((c) => c.id === entry.characterId)
    // 기록 당시 월드 (없으면 캐릭터의 지금 월드)
    const entryWorld = resolve(entry.characterId, entry.worldName)
    const isLinked = linkedLedgerEntryIds.has(entry.id)
    const timeStr = toTimeInputValue(entry.date)

    return (
      <div
        key={entry.id}
        className={`px-4 py-3 flex items-center gap-3 hover:bg-gray-50/70 dark:hover:bg-gray-700/30 transition ${
          freshEntryIds.has(entry.id) ? 'animate-row-enter' : ''
        }`}
      >
        {/* 카테고리 아이콘 뱃지 */}
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
            entry.type === 'income'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/60 dark:border-emerald-800/40'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200/60 dark:border-rose-800/40'
          }`}
        >
          {getCategoryIcon(normalizedCat, entry.type, ledgerCategories)}
        </div>

        {/* 내용 & 메타 태그 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 truncate">
            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">
              {entry.description || normalizedCat}
            </p>
            {isLinked && (
              <span className="text-[9px] font-medium text-purple-600 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800/70 px-1.5 py-0.5 rounded shrink-0">
                사냥 연동
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 text-xs text-gray-400 dark:text-gray-400">
            <span className="tabular-nums text-[11px] text-gray-400">
              {by === 'character' ? `${formatDate(entry.date)} ${timeStr}` : timeStr}
            </span>
            <span>·</span>
            <span className="text-[10px] font-medium whitespace-nowrap px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
              {normalizedCat}
            </span>
            {entry.salePrice !== undefined && entry.feeRate !== undefined && (
              <>
                <span>·</span>
                <span
                  className="tabular-nums text-[11px] text-gray-500 dark:text-gray-400 shrink-0"
                  title={`경매장 판매 ${entry.salePrice.toLocaleString()} 메소`}
                >
                  판매 {formatMeso(entry.salePrice)} · 수수료 {Math.round(entry.feeRate * 100)}%
                </span>
              </>
            )}
            {entry.quantity !== undefined && entry.unitPrice !== undefined && (
              <>
                <span>·</span>
                <span
                  data-ledger-quantity
                  className="tabular-nums text-[11px] text-gray-500 dark:text-gray-400 shrink-0"
                  title={`개당 ${entry.unitPrice.toLocaleString()} 메소`}
                >
                  {entry.quantity.toLocaleString()}개 × 개당 {formatMeso(entry.unitPrice)}
                </span>
              </>
            )}
            {by === 'date' && character && (
              <CharacterWorldTag name={character.name} worldName={entryWorld} />
            )}
          </div>
        </div>

        {/* 금액 & 삭제 액션 */}
        <div className="flex items-center gap-2 shrink-0 ml-2">
          <div className="text-right shrink-0">
            <p
              className={`text-sm font-bold tabular-nums ${
                entry.type === 'income'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {entry.type === 'income' ? '+' : '-'}
              {formatMeso(entry.amount)}
            </p>
            <p className="text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
              {entry.type === 'income' ? '+' : '-'}
              {entry.amount.toLocaleString()} 메소
            </p>
          </div>

          {/* 편집·삭제 (사냥 연동 항목도 같은 모양) */}
          <RowActions
            editLabel="내역 편집"
            editTitle={isLinked ? '사냥 기록 편집 (가계부 항목도 함께 바뀝니다)' : '내역 편집'}
            onEdit={() => startEdit(entry)}
            confirmingDelete={deleteConfirmId === entry.id}
            onRequestDelete={() => setDeleteConfirmId(entry.id)}
            onConfirmDelete={() => void handleRemoveEntry(entry)}
            onCancelDelete={() => setDeleteConfirmId(null)}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-5">
      {/* 헤더 */}
      <PageHeader
        icon={BookOpen}
        tone="blue"
        title="가계부"
        description="월간 자산 흐름과 카테고리별 소비 패턴을 한 번에 확인하세요."
      />

      {/* 요약 카드 (월 이동 + 순이익). 아래 여백은 펼치기 단추·그래프가 갖는다 (겹치면 단추가 마우스를 못 받는다) */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl px-5 pt-5 shadow-sm">
        <div className="relative flex items-center justify-between mb-4 min-h-[36px]">
          <IconButton
            icon={ChevronLeft}
            size="md"
            aria-label="이전 달"
            onClick={goPrevMonth}
            disabled={monthIdx >= months.length - 1}
          />
          <p className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-sm font-semibold text-gray-700 dark:text-gray-200 pointer-events-none whitespace-nowrap">
            {monthLabel(displayMonth)}
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={goCurrentMonth}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 transition shadow-2xs whitespace-nowrap active:scale-95"
                title="이번 달로 이동"
              >
                이번 달로
              </button>
            )}
            <IconButton
              icon={ChevronRight}
              size="md"
              aria-label="다음 달"
              onClick={goNextMonth}
              disabled={monthIdx <= 0}
            />
          </div>
        </div>
        <div className="relative flex items-center justify-center mb-5 pt-4 border-t border-gray-100 dark:border-gray-700">
          <div className="text-center">
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">가계부 순이익</p>
            <p
              className={`text-3xl font-extrabold ${netIncome >= 0 ? 'text-income-600 dark:text-white' : 'text-red-500'}`}
            >
              {formatMeso(netIncome)}
            </p>
            <p className="text-xs mt-1.5 text-gray-500 dark:text-gray-400 tabular-nums">
              {netIncome.toLocaleString()} 메소
            </p>
          </div>
          <div className="absolute right-0 text-right">
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">전월 대비</p>
            <p
              className={`text-lg font-bold ${growthRate >= 0 ? 'text-emerald-500' : 'text-red-400'}`}
            >
              {growthRate >= 0 ? '↑' : '↓'} {Math.abs(growthRate).toFixed(1)}%
            </p>
          </div>
        </div>

        {/* 양방향 수입/지출 바 */}
        {grandTotal > 0 && (
          <div>
            <div className="flex justify-between text-[11px] font-medium mb-1.5">
              <span className="text-emerald-500">수입 {Math.round(incomeBarW)}%</span>
              <span className="text-red-400">지출 {Math.round(expenseBarW)}%</span>
            </div>
            <div className="relative h-6 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700 flex">
              {/* 수입 (좌 → 중앙) */}
              <div
                className="h-full flex items-center justify-center transition-all"
                style={{
                  width: `${incomeBarW}%`,
                  background:
                    'linear-gradient(90deg, var(--color-emerald-600), var(--color-emerald-500))'
                }}
              >
                {incomeBarW >= 12 && (
                  <span
                    className="text-[10px] text-white font-bold"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}
                  >
                    {formatMeso(totalIncome)}
                  </span>
                )}
              </div>
              {/* 구분선 */}
              {incomeBarW > 0 && expenseBarW > 0 && (
                <div
                  className="absolute top-0 h-full w-0.5 bg-white/60 dark:bg-gray-900/60 z-10"
                  style={{ left: `${incomeBarW}%`, transform: 'translateX(-50%)' }}
                />
              )}
              {/* 지출 (중앙 → 우) */}
              <div
                className="h-full flex items-center justify-center transition-all"
                style={{
                  width: `${expenseBarW}%`,
                  background: 'linear-gradient(90deg, var(--color-red-400), var(--color-red-500))'
                }}
              >
                {expenseBarW >= 12 && (
                  <span
                    className="text-[10px] text-white font-bold"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.4)' }}
                  >
                    {formatMeso(totalExpense)}
                  </span>
                )}
              </div>
            </div>
            <div className="flex justify-between mt-1 text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">
              <span>{totalIncome.toLocaleString()} 메소</span>
              <span>{totalExpense.toLocaleString()} 메소</span>
            </div>
          </div>
        )}

        {/* 카테고리 그래프 펼치기 */}
        <button
          type="button"
          onClick={toggleCategoryCharts}
          aria-expanded={categoryChartsOpen}
          data-ledger-category-charts-toggle
          className="-mx-5 mt-4 flex w-[calc(100%+2.5rem)] cursor-pointer items-center justify-center gap-1.5 rounded-b-2xl border-t border-gray-100 py-2.5 text-xs font-semibold text-gray-500 transition hover:bg-gray-50 hover:text-gray-800 focus-visible:bg-gray-50 focus-visible:outline-none dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-700/40 dark:hover:text-gray-100 dark:focus-visible:bg-gray-700/40"
        >
          카테고리별 수입 · 지출
          <ChevronDown
            size={14}
            className={`transition-transform duration-200 ${categoryChartsOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {/* 카테고리 3D 원통형 도넛 차트 */}
        <Collapsible open={categoryChartsOpen}>
          <div className="grid grid-cols-1 gap-4 border-t border-gray-100 py-5 md:grid-cols-2 dark:border-gray-700">
            {/* 수입 카테고리 */}
            <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <span>수입 카테고리</span>
                </p>
                {filterType === 'income' && filterCategory && (
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    {filterCategory} 선택됨
                  </span>
                )}
              </div>
              {incomeByCategory.length > 0 ? (
                <>
                  <Cylinder3DDonutChart
                    data={inCategoryOrder(incomeByCategory, 'income').map((d) => ({
                      name: d.name,
                      value: d.value,
                      color: getCategoryColor(d.name, 'income', ledgerCategories)
                    }))}
                    total={totalIncome}
                    type="income"
                    selectedCategory={filterType === 'income' ? filterCategory : null}
                    onSelectCategory={(cat) => {
                      if (filterType === 'income' && filterCategory === cat) {
                        setFilterType(null)
                        setFilterCategory(null)
                      } else {
                        setFilterType('income')
                        setFilterCategory(cat)
                      }
                    }}
                  />
                  <div className="space-y-1 mt-3 pt-2.5 border-t border-gray-100 dark:border-gray-700/60">
                    {incomeByCategory.map((item) => {
                      const pct = totalIncome > 0 ? Math.round((item.value / totalIncome) * 100) : 0
                      const isSelected = filterType === 'income' && filterCategory === item.name

                      return (
                        <div
                          key={item.name}
                          className={`flex items-center gap-2 cursor-pointer rounded-lg px-2.5 py-1.5 transition ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/70 shadow-2xs'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-700/40 border border-transparent'
                          }`}
                          onClick={() => {
                            if (isSelected) {
                              setFilterType(null)
                              setFilterCategory(null)
                            } else {
                              setFilterType('income')
                              setFilterCategory(item.name as LedgerCategory)
                            }
                          }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                            style={{
                              background: getCategoryColor(item.name, 'income', ledgerCategories)
                            }}
                          />
                          <span
                            className={`text-xs flex-1 truncate ${
                              isSelected
                                ? 'font-bold text-emerald-800 dark:text-emerald-200'
                                : 'text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            {item.name}
                          </span>
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                            {formatMeso(item.value)}
                          </span>
                          <span className="text-[10px] text-gray-400 shrink-0 w-8 text-right tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </>
              ) : (
                <p className="text-xs text-gray-400 py-10 text-center">수입 기록이 없습니다.</p>
              )}
            </div>

            {/* 지출 카테고리 */}
            <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                  <span>지출 카테고리</span>
                </p>
                {filterType === 'expense' && filterCategory && (
                  <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-full">
                    {filterCategory} 선택됨
                  </span>
                )}
              </div>
              {expenseByCategory.length > 0 ? (
                <>
                  <Cylinder3DDonutChart
                    data={inCategoryOrder(expenseByCategory, 'expense').map((d) => ({
                      name: d.name,
                      value: d.value,
                      color: getCategoryColor(d.name, 'expense', ledgerCategories)
                    }))}
                    total={totalExpense}
                    type="expense"
                    selectedCategory={filterType === 'expense' ? filterCategory : null}
                    onSelectCategory={(cat) => {
                      if (filterType === 'expense' && filterCategory === cat) {
                        setFilterType(null)
                        setFilterCategory(null)
                      } else {
                        setFilterType('expense')
                        setFilterCategory(cat)
                      }
                    }}
                  />
                  <div className="space-y-1 mt-3 pt-2.5 border-t border-gray-100 dark:border-gray-700/60">
                    {expenseByCategory.map((item) => {
                      const pct =
                        totalExpense > 0 ? Math.round((item.value / totalExpense) * 100) : 0
                      const isSelected = filterType === 'expense' && filterCategory === item.name

                      return (
                        <div
                          key={item.name}
                          className={`flex items-center gap-2 cursor-pointer rounded-lg px-2.5 py-1.5 transition ${
                            isSelected
                              ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700/70 shadow-2xs'
                              : 'hover:bg-gray-50 dark:hover:bg-gray-700/40 border border-transparent'
                          }`}
                          onClick={() => {
                            if (isSelected) {
                              setFilterType(null)
                              setFilterCategory(null)
                            } else {
                              setFilterType('expense')
                              setFilterCategory(item.name as LedgerCategory)
                            }
                          }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                            style={{
                              background: getCategoryColor(item.name, 'expense', ledgerCategories)
                            }}
                          />
                          <span
                            className={`text-xs flex-1 truncate ${
                              isSelected
                                ? 'font-bold text-rose-800 dark:text-rose-200'
                                : 'text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            {item.name}
                          </span>
                          <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0 tabular-nums">
                            {formatMeso(item.value)}
                          </span>
                          <span className="text-[10px] text-gray-400 shrink-0 w-8 text-right tabular-nums">
                            {pct}%
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </>
              ) : (
                <p className="text-xs text-gray-400 py-10 text-center">지출 기록이 없습니다.</p>
              )}
            </div>
          </div>
        </Collapsible>
      </div>

      {/* 새 항목 추가 */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">+ 새 항목 추가</p>
          <div className="flex flex-wrap items-center gap-2">
            <ResetInputsButton onClick={resetNewEntryInputs} />
            {/* 직접 넣는 대신 다른 방법으로 등록 (한 묶음) */}
            <div
              role="group"
              aria-label="빠른 등록"
              data-quick-register
              className="flex h-8 divide-x divide-gray-200 overflow-hidden rounded-lg border border-gray-200 dark:divide-gray-700 dark:border-gray-700"
            >
              {[
                {
                  label: '스샷 입력',
                  icon: Camera,
                  iconClassName: 'text-indigo-500 dark:text-indigo-400',
                  attr: { 'data-ledger-ocr-open': '' },
                  open: () => {
                    resetLedgerOcr()
                    setOcrOpen(true)
                  }
                },
                {
                  label: '프리셋',
                  icon: Bookmark,
                  iconClassName: 'text-blue-500 dark:text-blue-400',
                  count: ledgerPresets.length,
                  attr: { 'data-ledger-preset-open': '' },
                  open: () => setPresetModalOpen(true)
                },
                {
                  label: '드롭 아이템 구매',
                  icon: ShoppingBag,
                  iconClassName: 'text-rose-500 dark:text-rose-400',
                  attr: { 'data-item-purchase-open': '' },
                  open: () => setItemPurchaseOpen(true)
                },
                {
                  label: '심볼',
                  icon: TrendingUp,
                  iconClassName: 'text-emerald-500 dark:text-emerald-400',
                  attr: { 'data-symbol-upgrade-open': '' },
                  open: () => setSymbolUpgradeOpen(true)
                },
                {
                  label: '강화 기록',
                  icon: Star,
                  iconClassName: 'text-amber-500 dark:text-amber-400',
                  attr: { 'data-quick-ledger-open': '' },
                  open: () => setQuickLedgerOpen(true)
                }
              ].map((item) => {
                const ItemIcon = item.icon
                return (
                  <button
                    key={item.label}
                    type="button"
                    {...item.attr}
                    aria-haspopup="dialog"
                    onClick={item.open}
                    className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-semibold text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 focus-visible:bg-gray-100 focus-visible:outline-none dark:text-gray-300 dark:hover:bg-gray-700/70 dark:hover:text-white dark:focus-visible:bg-gray-700/70"
                  >
                    <ItemIcon size={13} className={`shrink-0 ${item.iconClassName}`} />
                    {item.label}
                    {item.count !== undefined && item.count > 0 && (
                      <span className="text-[11px] font-bold text-blue-600 tabular-nums dark:text-blue-300">
                        {item.count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* 윗줄은 구분 · 날짜 | 캐릭터 · 메모, 아랫줄은 카테고리 | 금액 — 좌우 경계를 맞춘다 */}
        <div className="grid grid-cols-[minmax(0,4fr)_minmax(0,5fr)] gap-4">
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500 dark:text-gray-400">구분</span>
              <div
                role="radiogroup"
                aria-label="구분"
                onKeyDown={moveRadioByArrow}
                className="flex h-[42px] rounded-xl bg-gray-100 p-1 dark:bg-gray-900/60"
              >
                {(
                  [
                    ['income', '수입', 'bg-emerald-600 text-white shadow-sm'],
                    ['expense', '지출', 'bg-rose-600 text-white shadow-sm']
                  ] as const
                ).map(([type, label, activeClassName]) => (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={newType === type}
                    tabIndex={newType === type ? 0 : -1}
                    data-ledger-type={type}
                    onClick={() => {
                      if (newType !== type) handleTypeChange(type)
                    }}
                    className={`flex-1 cursor-pointer rounded-lg px-2 text-sm font-bold transition ${
                      newType === type
                        ? activeClassName
                        : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
              날짜
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className={`${ENTRY_TOP_FIELD} px-2.5`}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-gray-500 dark:text-gray-400">캐릭터</span>
              <CharacterSelect
                characters={formCharacters}
                selectedId={selectedCharacterId}
                onChange={setNewCharacterId}
                size="sm"
                align="left"
                widthClassName="w-full"
              />
            </div>
            <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
              메모
              <input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className={`${ENTRY_TOP_FIELD} px-3`}
                placeholder="메모 (선택)"
              />
            </label>
          </div>

          {/* 카테고리 (수입/지출별 분리, 만든 카테고리 포함) */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              카테고리
              <button
                type="button"
                onClick={() => setCategoryManagerOpen(true)}
                aria-haspopup="dialog"
                data-ledger-category-manage
                className="inline-flex cursor-pointer items-center gap-1 rounded transition hover:text-gray-900 dark:hover:text-white"
              >
                <Tag size={11} />
                카테고리 관리
              </button>
            </div>
            <div
              role="radiogroup"
              aria-label="카테고리"
              onKeyDown={moveRadioByArrow}
              className="flex flex-wrap gap-1.5"
            >
              {currentCategories.map((category) => {
                const active = newCategory === category
                return (
                  <button
                    key={category}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    tabIndex={active ? 0 : -1}
                    data-ledger-category={category}
                    onClick={() => setNewCategory(category as LedgerCategory)}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition ${
                      active
                        ? newType === 'income'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500/70 dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-rose-500 bg-rose-50 text-rose-700 dark:border-rose-500/70 dark:bg-rose-500/15 dark:text-rose-200'
                        : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:bg-gray-700/50'
                    }`}
                  >
                    {getCategoryIcon(category, newType, ledgerCategories)}
                    {category}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 금액 · 추가 */}
          <div
            className={`flex min-h-[166px] flex-col rounded-xl border p-3 transition-colors ${
              newType === 'income'
                ? 'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-800/50 dark:bg-emerald-950/20'
                : 'border-rose-200/80 bg-rose-50/50 dark:border-rose-800/50 dark:bg-rose-950/20'
            }`}
          >
            <div className="flex min-h-7 items-center gap-2">
              <span className="whitespace-nowrap text-xs font-semibold text-gray-600 dark:text-gray-300">
                {isAuctionSale ? '판매 금액' : '금액'}
              </span>
              {isQuantityEntry && saleFeeRate !== undefined && enteredAmount > 0 && (
                <span
                  data-sale-total
                  className="truncate text-xs text-gray-500 tabular-nums dark:text-gray-400"
                >
                  {formatMeso(enteredAmount)}
                </span>
              )}
              {/* 솔 에르다 조각 판매 · 구매: 개수로 넣을지 총액으로 넣을지 */}
              {isFragmentCategory && (
                <div className="ml-auto flex shrink-0 items-center gap-2.5">
                  {isQuantityEntry && (
                    <label className="flex cursor-pointer items-center gap-1 whitespace-nowrap text-[11px] text-gray-500 dark:text-gray-400">
                      <input
                        type="checkbox"
                        data-register-sol-erda-price
                        checked={newRegisterPrice}
                        onChange={(e) => setNewRegisterPrice(e.target.checked)}
                        className="h-3 w-3 accent-blue-600"
                      />
                      사냥 기록 시세로 등록
                    </label>
                  )}
                  <div
                    role="radiogroup"
                    aria-label="입력 방식"
                    onKeyDown={moveRadioByArrow}
                    className="flex rounded-lg bg-gray-200/70 p-0.5 dark:bg-gray-900/60"
                  >
                    {(
                      [
                        ['quantity', '개수'],
                        ['total', '총액']
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={newSaleMode === mode}
                        tabIndex={newSaleMode === mode ? 0 : -1}
                        data-sale-mode={mode}
                        onClick={() => setNewSaleMode(mode)}
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          newSaleMode === mode
                            ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-600 dark:text-white'
                            : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {isQuantityEntry ? (
              // 개수 × 개당 가격
              <div className="mt-1.5 flex items-center gap-2">
                <div className="relative w-28 shrink-0">
                  <input
                    data-sale-quantity
                    aria-label="개수"
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(formatMesoInput(e.target.value))}
                    inputMode="numeric"
                    className={`${ENTRY_AMOUNT_FIELD} pl-3 pr-8 text-lg`}
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                    개
                  </span>
                </div>
                <span className="text-sm text-gray-400">×</span>
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                    개당
                  </span>
                  <input
                    data-sale-unit-price
                    aria-label="개당 가격"
                    value={newUnitPrice}
                    onChange={(e) => setNewUnitPrice(formatMesoInput(e.target.value))}
                    inputMode="numeric"
                    className={`${ENTRY_AMOUNT_FIELD} pl-11 pr-11 text-right text-lg`}
                    placeholder="0"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                    메소
                  </span>
                  <KoreanAmountHint value={newUnitPrice} />
                </div>
              </div>
            ) : (
              <div className="relative mt-1.5">
                <span
                  className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold ${
                    newType === 'income'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {newType === 'income' ? '+' : '-'}
                </span>
                <input
                  aria-label={isAuctionSale ? '판매 금액' : '금액'}
                  value={newAmount}
                  onChange={(e) => setNewAmount(formatMesoInput(e.target.value))}
                  inputMode="numeric"
                  className={`${ENTRY_AMOUNT_FIELD} pl-10 pr-14 text-right text-xl`}
                  placeholder="0"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-gray-400">
                  메소
                </span>
                <KoreanAmountHint value={newAmount} />
              </div>
            )}

            {/* 경매장 수수료 · 기록될 금액 (수수료를 떼면 실수령액, 개수 입력은 수수료 없이도 합계) */}
            <div className="mt-auto flex items-center gap-3 pt-5">
              {isAuctionSale && (
                <label className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">
                  수수료
                  <select
                    aria-label="경매장 수수료"
                    value={newSaleFee}
                    onChange={(e) => setNewSaleFee(e.target.value as SaleFeeOption)}
                    className="h-8 cursor-pointer rounded-lg border border-gray-300 bg-white px-1.5 text-xs text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                  >
                    {SALE_FEE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(saleFeeRate !== undefined || isQuantityEntry) && (
                <p className="flex min-w-0 items-baseline gap-1.5">
                  <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                    {saleFeeRate === undefined ? '합계' : '실수령액'}
                  </span>
                  <span
                    data-sale-net
                    className={`truncate text-base font-bold tabular-nums ${
                      newType === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                    title={
                      recordedAmount > 0 ? `${recordedAmount.toLocaleString()} 메소` : undefined
                    }
                  >
                    {recordedAmount > 0 ? formatMeso(recordedAmount) : '-'}
                  </span>
                </p>
              )}
              <div className="ml-auto shrink-0">
                <Button
                  size="lg"
                  weight="bold"
                  icon={Plus}
                  onClick={handleAdd}
                  disabled={isQuantityEntry ? !(recordedAmount > 0) : !newAmount}
                >
                  추가
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 타임라인 내역 */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold text-gray-800 dark:text-gray-100">타임라인 내역</p>
            <span className="text-[11px] font-semibold bg-gray-100 dark:bg-gray-700/80 text-gray-500 dark:text-gray-400 px-2 py-0.5 rounded-full tabular-nums">
              {filteredEntries.length}건
            </span>
            {/* 선택한 캐릭터의 이번 달 수입·지출 */}
            {characterSummary && (
              <span className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                <span className="text-income-600 dark:text-income-400">
                  수입 {formatMeso(characterSummary.income)}
                </span>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span className="text-red-500 dark:text-red-400">
                  지출 {formatMeso(characterSummary.expense)}
                </span>
                <span className="text-gray-300 dark:text-gray-600">·</span>
                <span className="text-gray-600 dark:text-gray-300">
                  순액 {formatMeso(characterSummary.net)}
                </span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <FilterTabs
              size="sm"
              options={GROUPING_OPTIONS}
              value={grouping}
              onChange={changeGrouping}
              aria-label="가계부 내역 묶기"
            />
            <CharacterSelect
              characters={characters}
              selectedId={filterCharacterId}
              onChange={setFilterCharacterId}
              allOption={{ label: '전체 캐릭터' }}
              extraOptions={
                showUnassignedFilter
                  ? [{ id: UNASSIGNED_CHARACTER_ID, label: '캐릭터 미지정' }]
                  : undefined
              }
              size="sm"
            />
            {(filterType || filterCategory || filterCharacterId !== ALL_CHARACTERS_ID) && (
              <button
                onClick={() => {
                  setFilterType(null)
                  setFilterCategory(null)
                  setFilterCharacterId(ALL_CHARACTERS_ID)
                }}
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-700/50 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-xs font-medium transition"
              >
                필터 해제
              </button>
            )}
          </div>
        </div>

        {groupedTimeline.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <BookOpen size={28} className="mx-auto mb-2 opacity-50" />
            <p className="text-sm">해당 조건의 기록이 없습니다.</p>
          </div>
        ) : grouping === 'character' ? (
          <div className="space-y-3" data-ledger-character-groups>
            {characterGroups.map((group) => {
              const character = allCharacters.find((c) => c.id === group.characterId)
              const groupKey = `${displayMonth}:${group.characterId}`
              const open = !closedGroups.has(groupKey)
              const showAll = fullListGroups.has(groupKey)
              return (
                <DropCharacterGroup
                  key={groupKey}
                  surface="card"
                  characterName={
                    character?.name ?? (group.characterId ? '알 수 없는 캐릭터' : '캐릭터 미지정')
                  }
                  avatarUrl={character?.avatarUrl}
                  worldName={
                    group.characterId
                      ? resolve(group.characterId, group.entries[0].worldName)
                      : undefined
                  }
                  summary={
                    <span
                      className={`truncate text-sm font-bold tabular-nums ${
                        group.net >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {group.net >= 0 ? '+' : '-'}
                      {formatMeso(Math.abs(group.net))}
                    </span>
                  }
                  rowCount={group.entries.length}
                  renderRows={(limit) =>
                    group.entries
                      .slice(0, limit)
                      .map((entry) => <li key={entry.id}>{renderEntryRow(entry, 'character')}</li>)
                  }
                  open={open}
                  onToggle={() => setClosedGroups((current) => toggledSet(current, groupKey))}
                  showAll={showAll}
                  onToggleShowAll={() =>
                    setFullListGroups((current) => toggledSet(current, groupKey))
                  }
                />
              )
            })}
          </div>
        ) : (
          <div className="space-y-3">
            {groupedTimeline.map((group) => (
              <div
                key={group.key}
                className="border border-gray-200/80 dark:border-gray-700 rounded-xl overflow-hidden shadow-2xs"
              >
                {/* 일일 그룹 헤더 */}
                <div className="bg-gray-50/80 dark:bg-gray-700/50 px-4 py-2.5 flex items-center justify-between border-b border-gray-100 dark:border-gray-700/60">
                  <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
                    {group.dateLabel}
                  </p>
                  <span
                    className={`text-[11px] font-semibold tabular-nums px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                      group.dayTotal >= 0
                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                        : 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25'
                    }`}
                  >
                    <span>일일 합계</span>
                    <span className="font-bold">
                      {group.dayTotal >= 0 ? '+' : '-'}
                      {formatMeso(Math.abs(group.dayTotal))}
                    </span>
                  </span>
                </div>

                {/* 내역 리스트 */}
                <div className="divide-y divide-gray-100 dark:divide-gray-700">
                  {group.entries.map((entry) => renderEntryRow(entry, 'date'))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {editingEntry && (
        <LedgerEntryEditModal
          entry={editingEntry}
          characters={allCharacters}
          onClose={() => {
            setEditedEntryId(editingEntry.id)
            setEditingEntry(null)
          }}
        />
      )}
      {editingSession && (
        <PotionSessionEditModal
          entry={editingSession}
          characters={allCharacters}
          onClose={() => {
            setEditedEntryId(editingSession.ledgerEntryId ?? null)
            setEditingSession(null)
          }}
        />
      )}
      {presetModalOpen && (
        <LedgerPresetModal
          characters={formCharacters}
          defaultCharacterId={selectedCharacterId}
          onClose={() => setPresetModalOpen(false)}
        />
      )}
      {itemPurchaseOpen && (
        <ItemPurchaseModal
          characters={formCharacters}
          defaultCharacterId={selectedCharacterId}
          onClose={() => setItemPurchaseOpen(false)}
        />
      )}
      {symbolUpgradeOpen && (
        <SymbolUpgradeModal
          characters={formCharacters}
          defaultCharacterId={selectedCharacterId}
          onClose={() => setSymbolUpgradeOpen(false)}
        />
      )}
      {quickLedgerOpen && (
        <QuickLedgerModal characters={allCharacters} onClose={() => setQuickLedgerOpen(false)} />
      )}
      {categoryManagerOpen && (
        <LedgerCategoryManager
          onClose={() => setCategoryManagerOpen(false)}
          onChanged={handleCategoryChanged}
        />
      )}
      <OcrCaptureModal
        open={ocrOpen}
        title="경매장 정산 스샷 입력"
        examplePreset="ledger"
        busy={ocrBusy}
        previewBlob={ocrDraft?.previewBlob ?? null}
        statusTone={ocrDraft?.error ? 'error' : ocrDraft && !canApplyLedgerOcr ? 'warning' : 'info'}
        statusMessage={
          ocrDraft?.error
            ? ocrDraft.error
            : ocrDraft && ocrDraft.rows.length > 1
              ? `경매장 정산 ${ocrDraft.rows.length}건 인식`
              : ocrDraft && ocrDraft.rows.length === 1
                ? '경매장 정산 인식'
                : ocrDraft
                  ? '경매장 정산 내역을 찾지 못했습니다.'
                  : undefined
        }
        fields={
          ocrDraft && ocrDraft.rows.length > 0
            ? buildAuctionFields(ocrDraft.rows[ocrDraft.selectedIndex] ?? ocrDraft.rows[0])
            : undefined
        }
        choices={
          ocrDraft && ocrDraft.rows.length > 1
            ? ocrDraft.rows.map((row, index) => {
                const tradeLabel =
                  row.tradeType === 'sell' ? '판매' : row.tradeType === 'buy' ? '구매' : '거래'
                return {
                  id: `${row.itemName}-${index}`,
                  label: `${tradeLabel} · ${row.itemName}${row.totalPrice ? ` (${formatMeso(row.totalPrice)})` : ''}`,
                  active: index === ocrDraft.selectedIndex,
                  onSelect: () =>
                    setOcrDraft((prev) => (prev ? { ...prev, selectedIndex: index } : null)),
                  checked: Boolean(ocrDraft.checked?.[index]),
                  checkDisabled: buildLedgerOcrEntry(row) === null,
                  onToggleCheck: () =>
                    setOcrDraft((prev) =>
                      prev
                        ? {
                            ...prev,
                            checked: prev.rows.map((_, i) =>
                              i === index ? !prev.checked?.[i] : Boolean(prev.checked?.[i])
                            )
                          }
                        : null
                    )
                }
              })
            : undefined
        }
        bulkAction={{
          label: `선택한 ${ledgerOcrCheckedCount}건 추가`,
          disabled: ledgerOcrCheckedCount === 0 || ocrBulkSaving,
          onRun: () => void registerLedgerOcrRows(),
          target: (
            <>
              {formCharacters.length > 0 && (
                <div role="group" aria-label="추가할 캐릭터" data-ocr-bulk-character>
                  <CharacterSelect
                    characters={formCharacters}
                    selectedId={selectedCharacterId}
                    onChange={setNewCharacterId}
                    size="sm"
                    align="left"
                    widthClassName="w-48"
                    floating
                  />
                </div>
              )}
              {ocrDraft && hasAuctionSaleRow(ocrDraft.rows, newType) && (
                <label className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300">
                  수수료
                  <select
                    value={newSaleFee}
                    onChange={(e) => setNewSaleFee(e.target.value as SaleFeeOption)}
                    aria-label="경매장 수수료"
                    data-ocr-bulk-fee
                    className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                  >
                    {SALE_FEE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )
        }}
        rawText={ocrDraft?.rawText}
        canApply={canApplyLedgerOcr}
        onImageBlob={handleLedgerOcrBlob}
        onReset={resetLedgerOcr}
        onApply={applyLedgerOcrDraft}
        onClose={() => {
          resetLedgerOcr()
          setOcrOpen(false)
        }}
      />
    </div>
  )
}
