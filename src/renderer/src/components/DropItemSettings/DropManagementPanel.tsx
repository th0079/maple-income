import React, { useEffect, useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Package,
  Plus,
  StickyNote,
  Users,
  X
} from 'lucide-react'
import { useCharacterStore } from '../../stores/characterStore'
import { useShallow } from 'zustand/react/shallow'
import {
  runUndoableDropChange,
  useDropStore,
  type DropPartyLinkInput,
  type SettledDropUnitSource
} from '../../stores/dropStore'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess, notifyUndoable, useNoticeStore } from '../../stores/noticeStore'
import CharacterWorldTag from '../Common/CharacterWorldTag'
import CharacterFace from '../Common/CharacterFace'
import CharacterSelect from '../Common/CharacterSelect'
import { useFreshIds } from '../../hooks/useFreshIds'
import { useWorldScope } from '../../hooks/useWorldScope'
import { scopeCharacters, scopeIncomeHistory, scopeRecords } from '../../utils/worldScope'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import { feeOf } from '../../utils/partySplit'
import { getDropImage } from '../../utils/dropItemImage'
import { reportPersistError } from '../../utils/errorReporting'
import DropItemCombobox, { type SelectedDropItemResult } from './DropItemCombobox'
import DropStoragePanel from './DropStoragePanel'
import DropCharacterGroup from './DropCharacterGroup'
import DropSettlementPanel, { type SettlementGroupView } from './DropSettlementPanel'
import PartyDistributionChecklist from './PartyDistributionChecklist'
import PartyShareWeightEditor from './PartyShareWeightEditor'
import { auctionRowSaleUnits } from './auctionRowSale'
import {
  applyPartyWeightOverrides,
  DEFAULT_DISTRIBUTOR_NAME,
  buildInitialDistributions,
  buildReceivedDistributions,
  computePartyDropShare,
  computePartyDropTradeSendAmount,
  computeRecipientShare,
  deriveWeightOverrides,
  distributionStatusLabel,
  formatSharePercent,
  getAdjustablePartyMembers,
  getDistributorNames,
  getPartyMemberCountForDrop,
  getSellerShareMember,
  getPendingDistributionCount,
  partyWeightKey,
  sortPartiesForDropForm,
  syncDistributionsWithSplit,
  type DistributionSplitContext,
  type PartyWeightOverrides,
  type RecipientShareResult
} from '../../utils/partyDrops'
import {
  buildCharacterDropDetailGroups,
  buildItemSummaries,
  sortDropDetails,
  summarizeDropPeriod,
  buildWeekDropDetails,
  getSnapshotPriceForWeek,
  type DropDetailItem,
  type DropDetailSort,
  type DropItemSummary
} from '../../utils/dropAnalytics'
import {
  buildSettlementEntries,
  isSettledInPeriod,
  buildAcquisitionIncomes,
  matchesAcquisitionFilter,
  type AcquisitionFilter,
  type DropSettlementEntry
} from '../../utils/dropSettlement'
import {
  dayWithWeekdayLabel,
  getDropRecordDateOptions,
  getMonthKey,
  getRelativeMonthLabel,
  getRelativeWeekLabel,
  monthLabelFull,
  recordedAtLabel,
  toDropRecordedAt,
  weekLabel,
  weekListLabel,
  weekRangeLabel
} from '../../utils/incomePage'
import { getNow, toKstDateStr } from '../../utils/resetTracker'
import { countsAsAcquisition, isStorageIncomeExcluded, isStorageSale } from '@shared/dropStorage'
import type { BossPartyMemo, DropPartyDistribution, DropStorageKind } from '@shared/types'
import { getReceivedShare, receivedFromKey } from '@shared/dropDistributions'
import {
  Badge,
  Button,
  Checkbox,
  FilterTabs,
  IconButton,
  cx,
  type FilterTabOption
} from '../../design-system'
import RowActions from '../Common/RowActions'
import { OcrCaptureModal, OcrOpenButton, type OcrBannerField } from '../Common/OcrCaptureTrigger'
import ResetInputsButton from '../Common/ResetInputsButton'
import {
  buildDropOnlyDictionary,
  resolveAllowedDropItem,
  type DropItemMatchResult
} from '../../utils/ocr/dictionary'
import { parseAuctionOcr, type ParsedAuctionRow } from '../../utils/ocr/parseAuction'
import { runOcrOnBlob } from '../../utils/ocr/recognizeWithPreprocess'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import { userErrorMessage } from '../../utils/ipcErrorMessage'
import { formatCharacterLabel } from '../../utils/characterMeta'
import { formatBossPartyOption } from '../../utils/bossParty'

/**
 * 드롭 수익 통합 카드
 * - 주간/월간/전체를 오가며 드롭 수익을 보고, 주간 기준으로 아이템을 바로 등록한다
 * - 드롭 아이템 페이지(시세 설정)와 같은 화면에서 쓰도록 이곳에 둔다
 */

/** 아이템 요약표에서 처음 보여 주는 종류 수 (나머지는 더 보기) */
const SUMMARY_PREVIEW_COUNT = 8
const SUMMARY_GRID = 'grid grid-cols-[minmax(0,1fr)_44px_84px_88px] items-center gap-2'
const SORT_STORAGE_KEY = 'dropList.sort'
const SORT_OPTIONS: FilterTabOption<DropDetailSort>[] = [
  { value: 'recent', label: '최신순' },
  { value: 'priceDesc', label: '높은 금액순' },
  { value: 'priceAsc', label: '낮은 금액순' }
]

/** 마지막으로 고른 드롭 목록 정렬 (기기별, 없으면 높은 금액순) */
function readStoredSort(): DropDetailSort {
  try {
    const saved = localStorage.getItem(SORT_STORAGE_KEY)
    return saved === 'recent' || saved === 'priceAsc' ? saved : 'priceDesc'
  } catch {
    return 'priceDesc'
  }
}

const VIEW_OPTIONS: FilterTabOption<'week' | 'month' | 'all'>[] = [
  { value: 'week', label: '주간' },
  { value: 'month', label: '월간' },
  { value: 'all', label: '전체' }
]

type FeeRateString = '0.05' | '0.03'

/** 보관함 연결 날짜 표시 (KST 10/18 (토)) */
function shortDateLabel(iso: string): string {
  return dayWithWeekdayLabel(toKstDateStr(new Date(iso)))
}

type DropRecordLike = ReturnType<typeof useDropStore.getState>['records'][number]

const FEE_RATE_OPTIONS: FilterTabOption<FeeRateString>[] = [
  { value: '0.05', label: '5% 일반' },
  { value: '0.03', label: '3% PC방·MVP' }
]

/** 기록 보기 탭 */
type RecordsTab = 'records' | 'acquisitions' | 'settlements' | 'storage' | 'summary'
const ACQUISITION_FILTER_OPTIONS: FilterTabOption<AcquisitionFilter>[] = [
  { value: 'all', label: '전체' },
  { value: 'stored', label: '보관' },
  { value: 'used', label: '사용' },
  { value: 'sold', label: '판매' }
]
type SettlementFilter = 'pending' | 'settled'
const SETTLEMENT_FILTER_OPTIONS: FilterTabOption<SettlementFilter>[] = [
  { value: 'pending', label: '미정산' },
  { value: 'settled', label: '정산 완료' }
]
/** 획득 내역에서 아이템의 지금 상태 (보관함 구분별) */
const ACQUISITION_STATUS = {
  normal: { label: '수익 등록', tone: 'emerald' },
  sold: { label: '보관함 판매', tone: 'sky' },
  acquired: { label: '보관', tone: 'amber' },
  used: { label: '사용', tone: 'slate' },
  soldLater: { label: '판매됨', tone: 'violet' },
  // 지난 주 획득의 판매 기록은 획득 내역에 넣지 않는다 (얻은 주에 `판매됨`으로 보인다)
  pastSale: { label: '보관함 판매', tone: 'sky' }
} as const satisfies Record<
  DropStorageKind | 'normal',
  { label: string; tone: 'emerald' | 'sky' | 'amber' | 'slate' | 'violet' }
>
/** 획득·수익·정산 내역을 캐릭터별로 묶을지, 한 줄로 나열할지 */
type DropListGrouping = 'character' | 'flat'
const GROUPING_STORAGE_KEY = 'dropList.grouping'
const GROUPING_OPTIONS: FilterTabOption<DropListGrouping>[] = [
  { value: 'character', label: '캐릭터별' },
  { value: 'flat', label: '건별 나열' }
]
/** 건별 나열에서 처음 보여 주는 줄 수 (나머지는 더 보기) */
const FLAT_PREVIEW_COUNT = 20
// 가계부·사냥 기록 추가 폼과 같은 라벨·입력란
const FORM_LABEL = 'text-xs text-gray-500 dark:text-gray-400'
const FORM_FIELD =
  'w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'
const RECORD_HEADER_SELECT =
  'rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs font-semibold text-gray-700 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

/** 마지막으로 고른 묶기 방식 (기기별, 없으면 캐릭터별) */
function readStoredGrouping(): DropListGrouping {
  try {
    return localStorage.getItem(GROUPING_STORAGE_KEY) === 'flat' ? 'flat' : 'character'
  } catch {
    return 'character'
  }
}

type DropManagementPanelProps = {
  currentWeekKey: string
  selectedWeekKey: string
  onSelectedWeekKeyChange: (weekKey: string) => void
  selectedMonthKey: string
  onSelectedMonthKeyChange: (monthKey: string) => void
  weekOptions: string[]
  monthOptions: string[]
  onOpenBossParty?: () => void
}

export default function DropManagementPanel({
  currentWeekKey,
  selectedWeekKey,
  onSelectedWeekKeyChange,
  selectedMonthKey,
  onSelectedMonthKeyChange,
  weekOptions,
  monthOptions,
  onOpenBossParty
}: DropManagementPanelProps): React.JSX.Element {
  const allCharacters = useCharacterStore((state) => state.characters)
  const bossParties = useNotesStore((state) => state.data.bossParties)
  const {
    items,
    records: allRecords,
    history: allHistory,
    addItem,
    updateItem,
    addRecord,
    updateWeekEntry,
    moveSettledDropUnit,
    removeRecord,
    restoreFromUsed,
    fetchItemIcons,
    storage: allStorage,
    addToStorage,
    updateRecordMemo,
    updateUsedRecordMemo,
    updateSettledEntryMemo,
    updateSettledUsedMemo,
    toggleStorageDistribution,
    setAllStorageDistributions,
    updateStorageSale,
    cancelStorageSale,
    toggleRecordDistribution,
    setAllRecordDistributions,
    toggleSettledDropDistribution,
    setAllSettledDropDistributions
  } = useDropStore(
    useShallow((state) => ({
      items: state.items,
      records: state.records,
      history: state.history,
      storage: state.storage,
      addToStorage: state.addToStorage,
      updateRecordMemo: state.updateRecordMemo,
      updateUsedRecordMemo: state.updateUsedRecordMemo,
      updateSettledEntryMemo: state.updateSettledEntryMemo,
      updateSettledUsedMemo: state.updateSettledUsedMemo,
      toggleStorageDistribution: state.toggleStorageDistribution,
      setAllStorageDistributions: state.setAllStorageDistributions,
      updateStorageSale: state.updateStorageSale,
      cancelStorageSale: state.cancelStorageSale,
      addItem: state.addItem,
      updateItem: state.updateItem,
      addRecord: state.addRecord,
      updateWeekEntry: state.updateWeekEntry,
      moveSettledDropUnit: state.moveSettledDropUnit,
      removeRecord: state.removeRecord,
      restoreFromUsed: state.restoreFromUsed,
      fetchItemIcons: state.fetchItemIcons,
      toggleRecordDistribution: state.toggleRecordDistribution,
      setAllRecordDistributions: state.setAllRecordDistributions,
      toggleSettledDropDistribution: state.toggleSettledDropDistribution,
      setAllSettledDropDistributions: state.setAllSettledDropDistributions
    }))
  )
  // 월드 보기: 고른 월드의 드롭·결산·보관함과 캐릭터만 보이고, 새 드롭도 그 월드 캐릭터 중에서 고른다
  // (지난 월드에는 캐릭터가 없으므로 모든 캐릭터 중에서).
  // 캐릭터 이름 찾기와 `알 수 없는 캐릭터` 판정은 모든 캐릭터로 한다 (다른 월드로 리프한 캐릭터의 예전 기록)
  const { world, resolve } = useWorldScope()
  const characters = useMemo(() => {
    const scoped = scopeCharacters(allCharacters, world)
    return scoped.length > 0 ? scoped : allCharacters
  }, [allCharacters, world])
  const records = useMemo(
    () => scopeRecords(allRecords, world, resolve),
    [allRecords, world, resolve]
  )
  // 드롭 화면은 결산의 가계부 순수익을 쓰지 않아 가계부 항목은 넘기지 않는다
  const history = useMemo(
    () => scopeIncomeHistory(allHistory, world, resolve, []),
    [allHistory, world, resolve]
  )
  const storage = useMemo(
    () => scopeRecords(allStorage, world, resolve),
    [allStorage, world, resolve]
  )
  const [view, setView] = useState<'week' | 'month' | 'all'>('week')
  const [sort, setSort] = useState<DropDetailSort>(readStoredSort)
  /** 아이템 요약표에서 고른 아이템만 목록에 보인다 (기간을 바꿔도 유지) */
  const [itemFilter, setItemFilter] = useState<{ itemId: string; name: string } | null>(null)
  const [showAllSummaries, setShowAllSummaries] = useState(false)
  const [charId, setCharId] = useState(characters[0]?.id ?? '')
  // 처음에는 아이템을 고르지 않은 상태 ('' — 고르기 전에는 등록할 수 없다)
  const [itemId, setItemId] = useState('')
  const [selectedNewItemName, setSelectedNewItemName] = useState<string | null>(null)
  const [syncItemPrice, setSyncItemPrice] = useState(true)
  const [copiedTradeAmount, setCopiedTradeAmount] = useState(false)
  const [copiedSplitMember, setCopiedSplitMember] = useState<string | null>(null)
  const [selectedPartyId, setSelectedPartyId] = useState('')
  /** 이번 드롭에서만 바꾼 분배 배율 (파티 설정은 그대로, 0이면 분배에서 빠진다) */
  const [weightOverrides, setWeightOverrides] = useState<PartyWeightOverrides>({})
  const [partySize, setPartySize] = useState(1)
  const [splitExcluded, setSplitExcluded] = useState(false)
  /** 다른 파티원이 팔아 나에게 나눠 준 드롭인지 (분배 제외와 함께 쓰지 않는다) */
  const [receiveShare, setReceiveShare] = useState(false)
  const [distributorName, setDistributorName] = useState('')
  const [dropMemo, setDropMemo] = useState('')
  const [salePriceInput, setSalePriceInput] = useState('')
  const [isCustomSalePrice, setIsCustomSalePrice] = useState(false)
  /** 스샷으로 채운 판매 수량 (여러 개 판 소비·기타 아이템). 수익·보관함 등록 시 1개씩 이만큼 기록한다 */
  const [saleQuantity, setSaleQuantity] = useState(1)
  const [saleFeeRate, setSaleFeeRate] = useState<FeeRateString>('0.05')
  /** 주간 뷰가 아닐 때 직접 고른 기록 대상 주차 */
  const [manualRecordWeekKey, setManualRecordWeekKey] = useState(currentWeekKey)
  /** 직접 고른 드롭 날짜 (KST YYYY-MM-DD). 기록 주차 밖이면 그 주차의 기록 가능한 마지막 날로 본다 */
  const [manualRecordDate, setManualRecordDate] = useState('')
  /** 캐릭터 그룹 펼침 여부 (값이 없으면 뷰 기본값을 따른다) */
  const [groupOpenOverrides, setGroupOpenOverrides] = useState<Record<string, boolean>>({})
  /** 그룹 안에서 전체 행을 펼친 캐릭터 */
  const [fullListGroups, setFullListGroups] = useState<Record<string, boolean>>({})
  const [editingDetail, setEditingDetail] = useState<DropDetailItem | null>(null)
  const [editCharId, setEditCharId] = useState('')
  const [editItemId, setEditItemId] = useState('')
  const [editNewItemName, setEditNewItemName] = useState<string | null>(null)
  const [editPartyId, setEditPartyId] = useState('')
  const [editWeightOverrides, setEditWeightOverrides] = useState<PartyWeightOverrides>({})
  const [editPartySize, setEditPartySize] = useState(1)
  const [editSplitExcluded, setEditSplitExcluded] = useState(false)
  const [editReceiveShare, setEditReceiveShare] = useState(false)
  const [editDistributorName, setEditDistributorName] = useState('')
  const [editMemo, setEditMemo] = useState('')
  const [editSalePriceInput, setEditSalePriceInput] = useState('')
  const [editSaleFeeRate, setEditSaleFeeRate] = useState<FeeRateString>('0.05')
  const [editSyncItemPrice, setEditSyncItemPrice] = useState(true)
  // 수정 창 금액 칸이 판매가가 아니라 실수령액인지 (판매가 없이 결산된 묶음)
  const [editPriceIsNet, setEditPriceIsNet] = useState(false)
  // 등록 중 (버튼 연타 막기)
  const [isAdding, setIsAdding] = useState(false)
  const [editCopiedTradeAmount, setEditCopiedTradeAmount] = useState(false)
  const [expandedMemoId, setExpandedMemoId] = useState<string | null>(null)
  const [memoDraft, setMemoDraft] = useState('')
  const [expandedDistId, setExpandedDistId] = useState<string | null>(null)
  const [expandedUsedMemoId, setExpandedUsedMemoId] = useState<string | null>(null)
  const [usedMemoDraft, setUsedMemoDraft] = useState('')
  const [pendingDeleteDetail, setPendingDeleteDetail] = useState<DropDetailItem | null>(null)
  /** 보관함으로 되돌릴지 묻는 중인 사용 기록 */
  const [pendingRestoreDetail, setPendingRestoreDetail] = useState<DropDetailItem | null>(null)
  const [unknownAssignmentTargets, setUnknownAssignmentTargets] = useState<Record<string, string>>(
    {}
  )
  const [tab, setTab] = useState<RecordsTab>('records')
  const [grouping, setGrouping] = useState<DropListGrouping>(readStoredGrouping)
  const [showAllFlat, setShowAllFlat] = useState(false)
  const [showAllAcquisitions, setShowAllAcquisitions] = useState(false)
  const [acquisitionFilter, setAcquisitionFilter] = useState<AcquisitionFilter>('all')
  const [settlementFilter, setSettlementFilter] = useState<SettlementFilter>('pending')
  const [ocrOpen, setOcrOpen] = useState(false)
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrDraft, setOcrDraft] = useState<{
    rows: ParsedAuctionRow[]
    selectedIndex: number
    /** 한 번에 등록할 줄 (기본은 등록할 수 있는 줄 모두) */
    checked?: boolean[]
    /** 이름에 레벨이 없는 특수 스킬 반지 등 여러 후보 중 줄별로 고른 아이템 이름 */
    selectedCandidates?: Record<number, string>
    previewBlob: Blob | null
    rawText: string
    error?: string
  } | null>(null)
  const ocrRequest = useLatestRequest()
  /** 결산 전 판매 기록을 지우는 중 (= 판매 취소) */
  const isCancellingSale =
    isStorageSale(pendingDeleteDetail?.storage) &&
    Boolean(pendingDeleteDetail && findLiveRecord(pendingDeleteDetail))
  /** 이미 결산한 주의 판매 기록 수정 (결산 묶음이라 캐릭터는 바꿀 수 없다) */
  const isSaleEdit = isStorageSale(editingDetail?.storage)
  /** 결산한 판매 기록이나 지난 주 획득의 판매 기록은 다른 기록과 묶여 있어 캐릭터를 바꾸지 않는다 */
  const isSaleCharacterLocked =
    isSaleEdit &&
    (editingDetail?.storage === 'pastSale' || !(editingDetail && findLiveRecord(editingDetail)))

  const selectedHistoryRecord = history.find((record) => record.weekKey === selectedWeekKey)
  const selectedWeekDetails = buildWeekDropDetails(
    selectedWeekKey,
    selectedHistoryRecord,
    records,
    items,
    allCharacters
  )
  const monthWeekKeys = weekOptions.filter((weekKey) => getMonthKey(weekKey) === selectedMonthKey)
  const monthDetails = monthWeekKeys.flatMap((weekKey) =>
    buildWeekDropDetails(
      weekKey,
      history.find((record) => record.weekKey === weekKey),
      records,
      items,
      allCharacters
    )
  )
  const allDetails = weekOptions.flatMap((weekKey) =>
    buildWeekDropDetails(
      weekKey,
      history.find((record) => record.weekKey === weekKey),
      records,
      items,
      allCharacters
    )
  )
  const activeDetails =
    view === 'week' ? selectedWeekDetails : view === 'month' ? monthDetails : allDetails
  // 아이템 요약표는 기간 전체(보관 포함), 수익 내역은 수익이 들어간 기록만 (보관·판매됨·사용은 드롭 보관함 쪽)
  const itemSummaries = buildItemSummaries(activeDetails)
  const incomeDetails = activeDetails.filter((detail) => !isStorageIncomeExcluded(detail.storage))
  const filteredDetails = itemFilter
    ? incomeDetails.filter((detail) => detail.itemId === itemFilter.itemId)
    : incomeDetails
  const activeGroups = buildCharacterDropDetailGroups(filteredDetails, sort)
  const totalAmount = filteredDetails.reduce((sum, detail) => sum + detail.total, 0)
  const periodSummary = summarizeDropPeriod(activeDetails)
  const topSummary = itemSummaries.find((summary) => summary.total > 0) ?? null
  const topSummaryImage = topSummary
    ? (getDropImage(topSummary.name) ??
      items.find((candidate) => candidate.id === topSummary.itemId)?.iconUrl)
    : undefined
  // 새로 등록한 줄만 미끄러져 들어온다 (보는 기간·거르기를 바꾸면 기준을 새로 잡는다. 탭은 기준에 넣지 않아
  // 보관함에서 판매한 뒤 수익 내역으로 넘어오면 그 판매 줄이 새 줄로 들어온다)
  const freshRowIds = useFreshIds(
    filteredDetails.map((detail) => detail.id),
    `${view}|${selectedWeekKey}|${selectedMonthKey}|${itemFilter?.itemId ?? ''}`
  )
  // 획득 내역: 보관·사용·판매와 상관없이 그 기간에 얻은 아이템 (지난 주 획득의 판매 기록은 새로 얻은 것이 아니라 뺀다)
  const acquisitionDetails = activeDetails.filter(
    (detail) =>
      countsAsAcquisition(detail.storage) && (!itemFilter || detail.itemId === itemFilter.itemId)
  )
  // 정렬·합계는 줄에 보이는 수익(나중에 판 아이템은 판매 수익)을 쓴다
  const acquisitionIncomes = buildAcquisitionIncomes(acquisitionDetails, allDetails)
  const acquisitionAmountOf = (detail: DropDetailItem): number =>
    acquisitionIncomes.get(detail) ?? 0
  const sortedAcquisitions = sortDropDetails(
    acquisitionDetails.filter((detail) =>
      matchesAcquisitionFilter(detail.storage, acquisitionFilter)
    ),
    sort,
    acquisitionAmountOf
  )
  // 정산 내역: 미정산은 기간과 상관없이 모두, 정산 완료는 보는 기간에 정산을 마친 것만
  const settlementEntries = buildSettlementEntries(
    allDetails,
    storage,
    items,
    allCharacters
  ).filter((entry) => !itemFilter || entry.itemId === itemFilter.itemId)
  const pendingSettlements = settlementEntries.filter((entry) => entry.pendingCount > 0)
  const visibleSettlements =
    settlementFilter === 'pending'
      ? pendingSettlements
      : settlementEntries.filter((entry) =>
          isSettledInPeriod(entry, view, selectedWeekKey, selectedMonthKey)
        )
  const visibleAcquisitions = showAllAcquisitions
    ? sortedAcquisitions
    : sortedAcquisitions.slice(0, FLAT_PREVIEW_COUNT)
  const freshAcquisitionIds = useFreshIds(
    acquisitionDetails.map((detail) => detail.id),
    `${view}|${selectedWeekKey}|${selectedMonthKey}|${itemFilter?.itemId ?? ''}`
  )
  const flatDetails = sortDropDetails(filteredDetails, sort)
  const visibleFlatDetails = showAllFlat ? flatDetails : flatDetails.slice(0, FLAT_PREVIEW_COUNT)
  const summaryItemCount = itemSummaries.reduce((sum, summary) => sum + summary.qty, 0)
  const summaryAmount = itemSummaries.reduce((sum, summary) => sum + summary.total, 0)
  const selectedSummaryIndex = itemFilter
    ? itemSummaries.findIndex((summary) => summary.itemId === itemFilter.itemId)
    : -1
  // 고른 아이템이 접힌 줄에 있으면 모두 펼쳐 보여 준다
  const visibleSummaries =
    showAllSummaries || selectedSummaryIndex >= SUMMARY_PREVIEW_COUNT
      ? itemSummaries
      : itemSummaries.slice(0, SUMMARY_PREVIEW_COUNT)
  const weekIndex = weekOptions.indexOf(selectedWeekKey)
  const monthIndex = monthOptions.indexOf(selectedMonthKey)
  const resolvedCharId =
    characters.find((character) => character.id === charId)?.id ?? characters[0]?.id ?? ''
  const sortedPartiesForAdd = useMemo(
    () => sortPartiesForDropForm(bossParties, resolvedCharId),
    [bossParties, resolvedCharId]
  )
  const selectedParty = useMemo(
    () => bossParties.find((party) => party.id === selectedPartyId),
    [bossParties, selectedPartyId]
  )
  const editParty = useMemo(
    () => bossParties.find((party) => party.id === editPartyId),
    [bossParties, editPartyId]
  )
  const sortedPartiesForEdit = useMemo(
    () => sortPartiesForDropForm(bossParties, editCharId),
    [bossParties, editCharId]
  )
  const isCustomOrCatalogItem = itemId.startsWith('catalog__') || itemId.startsWith('custom__')
  const resolvedItemId = isCustomOrCatalogItem
    ? itemId
    : (items.find((item) => item.id === itemId)?.id ?? '')
  const selectedWeekRelativeLabel = getRelativeWeekLabel(currentWeekKey, selectedWeekKey)
  const currentMonthKey = getMonthKey(currentWeekKey)
  const selectedMonthRelativeLabel = getRelativeMonthLabel(currentMonthKey, selectedMonthKey)
  const isCurrentSelectedWeek = selectedWeekKey === currentWeekKey
  const isCurrentSelectedMonth = selectedMonthKey === currentMonthKey

  // 기록 대상 주차: 주간 뷰에서는 보고 있는 주차, 월간/전체에서는 직접 고른 주차
  const recordWeekKey =
    view === 'week'
      ? selectedWeekKey
      : weekOptions.includes(manualRecordWeekKey)
        ? manualRecordWeekKey
        : currentWeekKey
  const todayKst = toKstDateStr()
  const recordDateOptions = getDropRecordDateOptions(recordWeekKey, todayKst)
  const recordDate = recordDateOptions.includes(manualRecordDate)
    ? manualRecordDate
    : recordDateOptions[recordDateOptions.length - 1]

  useEffect(() => {
    if (!isCustomSalePrice) {
      if (resolvedItemId.startsWith('catalog__') || resolvedItemId.startsWith('custom__')) {
        setSalePriceInput('')
        return
      }
      const selectedItem = items.find((item) => item.id === resolvedItemId)
      const defaultPrice = getSnapshotPriceForWeek(selectedItem, recordWeekKey)
      setSalePriceInput(defaultPrice > 0 ? formatMesoInput(String(defaultPrice)) : '')
    }
  }, [resolvedItemId, recordWeekKey, items, isCustomSalePrice])

  // 등록 폼 계산: 판매 금액 - 경매장 수수료(올림) 차감 후 실수령액 분배금
  const rawSalePrice = parseMesoInput(salePriceInput)
  const numericFeeRate = Number(saleFeeRate)
  const saleFee = feeOf(rawSalePrice, numericFeeRate, true)
  const resolvedCharName = allCharacters.find((c) => c.id === resolvedCharId)?.name
  const editSellerCharId =
    isSaleCharacterLocked && editingDetail ? editingDetail.characterId : editCharId
  const editSellerCharName = allCharacters.find((c) => c.id === editSellerCharId)?.name
  // 이번 드롭에서만 바꾼 배율을 넣은 파티 (파티원 수 = 파티 인원일 때만 바꿀 수 있다)
  const isReceiving = partySize > 1 && receiveShare
  const addDistributors = getDistributorNames(selectedParty, allCharacters, resolvedCharName)
  const addDistributor = addDistributors.includes(distributorName)
    ? distributorName
    : (addDistributors[0] ?? DEFAULT_DISTRIBUTOR_NAME)
  const addAdjustable =
    splitExcluded || isReceiving
      ? []
      : getAdjustablePartyMembers(selectedParty, allCharacters, partySize, resolvedCharName)
  const addSeller =
    splitExcluded || isReceiving
      ? null
      : getSellerShareMember(selectedParty, allCharacters, partySize, resolvedCharName)
  const addSplitParty = applyPartyWeightOverrides(
    selectedParty,
    addSeller ? [addSeller, ...addAdjustable] : addAdjustable,
    weightOverrides
  )
  const addReceivedShare = isReceiving ? recipientShareOf(rawSalePrice) : null
  const addShare =
    addReceivedShare ??
    computePartyDropShare({
      salePrice: rawSalePrice,
      feeRate: numericFeeRate,
      partySize,
      splitExcluded: partySize > 1 && splitExcluded,
      party: addSplitParty,
      ownCharacters: allCharacters,
      sellerCharacterName: resolvedCharName
    })
  const appliedUnitPrice = addShare.unitIncome
  /** 파티 설정에서 내 배율이 0이라 분배받을 몫이 없다 */
  const isMyShareExcluded = isReceiving && addShare.usesCustomWeights && addShare.sellerRatio <= 0
  const tradeSendAmount = addShare.sendAmount

  // 수정 모달 계산
  const rawEditSalePrice = parseMesoInput(editSalePriceInput)
  const numericEditFeeRate = Number(editSaleFeeRate)
  // 판매가가 없는 결산 묶음은 금액 칸에 실수령액을 채우므로, 사용자가 금액·수수료를 바꾸기 전까지 수수료를 다시 빼지 않는다
  const editSaleFee = editPriceIsNet ? 0 : feeOf(rawEditSalePrice, numericEditFeeRate, true)
  const isEditReceiving = !isSaleEdit && editPartySize > 1 && editReceiveShare
  const editDistributors = getDistributorNames(editParty, allCharacters, editSellerCharName)
  const recordedReceive = getReceivedShare(editingDetail?.distributions)
  // 파티에서 빠진 분배자도 그 기록에서는 그대로 고를 수 있다
  const editDistributorOptions =
    recordedReceive &&
    editPartyId === (editingDetail?.partyId ?? '') &&
    !editDistributors.includes(recordedReceive.memberName)
      ? [recordedReceive.memberName, ...editDistributors]
      : editDistributors
  const editDistributor = editDistributorOptions.includes(editDistributorName)
    ? editDistributorName
    : (editDistributorOptions[0] ?? DEFAULT_DISTRIBUTOR_NAME)
  const editAdjustable =
    editSplitExcluded || isEditReceiving
      ? []
      : getAdjustablePartyMembers(editParty, allCharacters, editPartySize, editSellerCharName)
  const editSeller =
    editSplitExcluded || isEditReceiving
      ? null
      : getSellerShareMember(editParty, allCharacters, editPartySize, editSellerCharName)
  const editSplitParty = applyPartyWeightOverrides(
    editParty,
    editSeller ? [editSeller, ...editAdjustable] : editAdjustable,
    editWeightOverrides
  )
  const editReceivedShare = isEditReceiving ? editRecipientShare() : null
  const editShare =
    editReceivedShare ??
    computePartyDropShare({
      salePrice: rawEditSalePrice,
      feeRate: numericEditFeeRate,
      partySize: editPartySize,
      amountIsNet: editPriceIsNet,
      splitExcluded: editPartySize > 1 && editSplitExcluded,
      party: editSplitParty,
      ownCharacters: allCharacters,
      sellerCharacterName: editSellerCharName
    })
  const editNetProceeds = editShare.netProceeds
  const editAppliedUnitPrice = editShare.unitIncome
  const editTradeSendAmount = editShare.sendAmount

  /** 등록 폼 값으로 낸, 분배자가 판 금액 중 내 몫 */
  function recipientShareOf(salePrice: number): RecipientShareResult {
    return computeRecipientShare({
      salePrice,
      feeRate: numericFeeRate,
      partySize,
      party: selectedParty,
      ownCharacters: allCharacters,
      recipientCharacterName: resolvedCharName,
      distributorName: addDistributor
    })
  }

  /**
   * 수정 창의 분배받는 몫. 금액에 영향을 주는 값을 바꾸지 않았으면 기록된 몫을 그대로 쓴다
   * (메모만 고쳤는데 그 뒤 바뀐 파티 배율로 금액이 달라지지 않게)
   */
  function editRecipientShare(): RecipientShareResult {
    const share = computeRecipientShare({
      salePrice: rawEditSalePrice,
      feeRate: numericEditFeeRate,
      partySize: editPartySize,
      amountIsNet: editPriceIsNet,
      party: editParty,
      ownCharacters: allCharacters,
      recipientCharacterName: editSellerCharName,
      distributorName: editDistributor
    })
    const unchanged =
      recordedReceive?.sendAmount !== undefined &&
      recordedReceive.memberName === editDistributor &&
      editingDetail?.salePrice === rawEditSalePrice &&
      editingDetail.feeRate === numericEditFeeRate &&
      (editingDetail.storedPartySize ?? editingDetail.partySize) === editPartySize &&
      (editingDetail.partyId ?? '') === editPartyId &&
      editingDetail.characterId === editCharId
    if (!unchanged) return share
    // 결산 묶음은 여러 건의 평균 몫이라 저장된 송금액(마지막 기록)이 아니라 이 줄의 금액을 쓴다
    const unitIncome = editingDetail.total
    return {
      ...share,
      unitIncome,
      recordBase: unitIncome * editPartySize,
      sellerRatio: recordedReceive.shareRatio ?? share.sellerRatio,
      receivedSendAmount: recordedReceive.sendAmount ?? 0
    }
  }

  function changeSplitExcluded(next: boolean): void {
    setSplitExcluded(next)
    if (next) setReceiveShare(false)
  }

  function changeReceiveShare(next: boolean): void {
    setReceiveShare(next)
    if (next) setSplitExcluded(false)
  }

  function changeEditSplitExcluded(next: boolean): void {
    setEditSplitExcluded(next)
    if (next) setEditReceiveShare(false)
  }

  function changeEditReceiveShare(next: boolean): void {
    setEditReceiveShare(next)
    if (next) setEditSplitExcluded(false)
  }

  function copyTradeAmount(): void {
    if (tradeSendAmount <= 0) return
    void navigator.clipboard.writeText(String(tradeSendAmount))
    setCopiedTradeAmount(true)
    setTimeout(() => setCopiedTradeAmount(false), 2000)
  }

  function copyEditTradeAmount(): void {
    if (editTradeSendAmount <= 0) return
    void navigator.clipboard.writeText(String(editTradeSendAmount))
    setEditCopiedTradeAmount(true)
    setTimeout(() => setEditCopiedTradeAmount(false), 2000)
  }

  function copyMemberSplitAmount(key: string, amount: number): void {
    if (amount <= 0) return
    void navigator.clipboard
      ?.writeText(String(amount))
      .then(() => {
        setCopiedSplitMember(key)
        setTimeout(
          () => setCopiedSplitMember((current) => (current === key ? null : current)),
          1500
        )
      })
      .catch(() => {})
  }

  function renderMemberShareCopies(
    prefix: string,
    shares: typeof addShare.memberShares,
    justifyEnd = false
  ): React.JSX.Element {
    return (
      <div
        className={
          justifyEnd ? 'mt-2 flex flex-wrap justify-end gap-1.5' : 'mt-1.5 flex flex-wrap gap-1.5'
        }
      >
        {shares.map((ms) => {
          const copyKey = `${prefix}:${ms.memberName}`
          const isCopied = copiedSplitMember === copyKey
          return (
            <button
              key={ms.memberName}
              type="button"
              onClick={() => copyMemberSplitAmount(copyKey, ms.sendAmount)}
              title={`${ms.memberName} ${ms.sendAmount.toLocaleString()} 메소 복사`}
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 tabular-nums transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-gray-800 dark:text-blue-300 dark:hover:bg-blue-900/40"
            >
              {isCopied ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
              <span>
                {ms.memberName} ({formatSharePercent(ms.ratio)}) ·{' '}
                {isCopied ? '복사됨' : formatMeso(ms.sendAmount)}
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  /** 등록 폼에서 고른 파티의 파티원 이미지 (파티에 저장된 이미지가 없으면 내 캐릭터 이미지) */
  function formPartyAvatarOf(memberName: string): string | null {
    const key = partyWeightKey(memberName)
    const sameName = (candidate: { name: string }): boolean =>
      partyWeightKey(candidate.name) === key
    return (
      selectedParty?.members.find(sameName)?.avatarUrl ??
      allCharacters.find(sameName)?.avatarUrl ??
      null
    )
  }

  /** 분배 받음일 때 판매한 파티원을 고르는 칸 (등록 폼·스샷 한 번에 등록 공용) */
  function renderDistributorSelect(): React.ReactNode {
    if (!isReceiving || addDistributors.length === 0) return null
    return (
      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300">
        분배자
        <select
          value={addDistributor}
          onChange={(event) => setDistributorName(event.target.value)}
          aria-label="분배자"
          className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        >
          {addDistributors.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
    )
  }

  /** 등록 폼·스샷 한 번에 등록이 같이 쓰는 내 파티 목록 */
  function renderFormPartyOptions(): React.ReactNode {
    return sortedPartiesForAdd.map((party) => {
      const memberCount = getPartyMemberCountForDrop(party)
      return (
        <option key={party.id} value={party.id}>
          {formatBossPartyOption(party, memberCount)}
        </option>
      )
    })
  }

  function handleSelectDropItem(result: SelectedDropItemResult): void {
    setSaleQuantity(1)
    if (result.isNew) {
      setItemId(result.id)
      setSelectedNewItemName(result.name)
      setIsCustomSalePrice(true)
      setSalePriceInput('')
    } else {
      setItemId(result.id)
      setSelectedNewItemName(null)
      setIsCustomSalePrice(false)
      const targetItem = items.find((item) => item.id === result.id)
      const defaultPrice = getSnapshotPriceForWeek(targetItem, recordWeekKey)
      setSalePriceInput(defaultPrice > 0 ? formatMesoInput(String(defaultPrice)) : '')
    }
  }

  function applyAuctionRowToDropForm(
    row: ParsedAuctionRow,
    preferredCandidate?: string
  ): string | null {
    const resolved = resolveAllowedDropItem(
      row.baseItemName ?? row.itemName,
      items,
      preferredCandidate
    )
    if (!resolved.allowed) return null

    if (resolved.source === 'registered') {
      setItemId(resolved.id)
      setSelectedNewItemName(null)
    } else {
      setItemId(resolved.id)
      setSelectedNewItemName(resolved.name)
    }

    const hasEnhancement = row.scrollUpgrade !== undefined || row.starforce !== undefined
    if (hasEnhancement) {
      setDropMemo(row.itemName)
    } else if (resolved.mappedFrom) {
      setDropMemo(resolved.mappedFrom)
    }

    const { price: chosenPrice, quantity } = auctionRowSaleUnits(row)
    setIsCustomSalePrice(true)
    setSalePriceInput(chosenPrice > 0 ? formatMesoInput(String(chosenPrice)) : '')
    setSaleQuantity(quantity)

    if (row.date && recordDateOptions.includes(row.date)) {
      setManualRecordDate(row.date)
    }
    return hasEnhancement ? row.itemName : resolved.name
  }

  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  function resetDropOcr(): void {
    ocrRequest.cancel()
    setOcrBusy(false)
    setOcrDraft(null)
  }

  async function handleDropOcrBlob(blob: Blob): Promise<void> {
    if (ocrBusy) return
    const requestId = ocrRequest.begin()
    setOcrBusy(true)
    try {
      const dictionary = buildDropOnlyDictionary(items.map((item) => item.name))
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
      const firstAllowedIdx = rows.findIndex(
        (r) => resolveAllowedDropItem(r.baseItemName ?? r.itemName, items).allowed
      )
      setOcrDraft({
        rows,
        selectedIndex: firstAllowedIdx >= 0 ? firstAllowedIdx : 0,
        checked: rows.map((row) => dropSaleFromRow(row) !== null),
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

  function applyDropOcrDraft(): void {
    if (!ocrDraft || ocrDraft.rows.length === 0) return
    const activeIndex = ocrDraft.rows[ocrDraft.selectedIndex] ? ocrDraft.selectedIndex : 0
    const row = ocrDraft.rows[activeIndex]
    const snap = {
      itemId,
      selectedNewItemName,
      dropMemo,
      isCustomSalePrice,
      salePriceInput,
      saleQuantity,
      manualRecordDate
    }
    const appliedName = applyAuctionRowToDropForm(row, ocrDraft.selectedCandidates?.[activeIndex])
    if (!appliedName) return
    setOcrOpen(false)
    setOcrDraft(null)
    useNoticeStore.getState().pushNotice(`${appliedName} 정보를 채웠습니다`, 'success', {
      label: '되돌리기',
      run: () => {
        setItemId(snap.itemId)
        setSelectedNewItemName(snap.selectedNewItemName)
        setDropMemo(snap.dropMemo)
        setIsCustomSalePrice(snap.isCustomSalePrice)
        setSalePriceInput(snap.salePriceInput)
        setSaleQuantity(snap.saleQuantity)
        setManualRecordDate(snap.manualRecordDate)
      }
    })
  }

  function buildDropOcrFields(
    row: ParsedAuctionRow,
    resolved: DropItemMatchResult
  ): OcrBannerField[] {
    const { price, quantity } = auctionRowSaleUnits(row)
    const hasEnhancement = row.scrollUpgrade !== undefined || row.starforce !== undefined
    const fields: OcrBannerField[] =
      resolved.allowed && resolved.mappedFrom
        ? [
            { label: '아이템', value: resolved.name },
            { label: '메모', value: hasEnhancement ? row.itemName : resolved.mappedFrom }
          ]
        : [
            {
              label: '아이템',
              value:
                (resolved.allowed && !hasEnhancement ? resolved.name : row.itemName) +
                (row.nameCorrected ? ' (사전 보정)' : '')
            },
            ...(resolved.allowed && hasEnhancement ? [{ label: '메모', value: row.itemName }] : [])
          ]
    if (!resolved.allowed) {
      fields.push({ label: '상태', value: '등록 불가', tone: 'amber' })
    }
    if (row.quantity > 1) {
      fields.push({ label: '수량', value: `${row.quantity}개` })
    }
    if (price) {
      fields.push({
        label: quantity > 1 ? '개당 판매 금액' : '판매 금액',
        value: formatMeso(price),
        tone: 'amber'
      })
    }
    if (row.date) {
      fields.push({ label: '날짜', value: row.date })
    }
    if (resolved.allowed && row.priceCrossChecked) {
      fields.push({ label: '', value: '✓ 검산 일치', tone: 'emerald' })
    }
    return fields
  }

  // items 배열 참조에 반응하면 아이콘을 못 받는 아이템이 있을 때 무한 반복된다
  const missingIconCount = items.filter((item) => !item.iconUrl).length
  useEffect(() => {
    if (missingIconCount === 0) return
    void fetchItemIcons()
  }, [fetchItemIcons, missingIconCount])

  function moveWeek(offset: -1 | 1): void {
    const nextIndex = weekIndex + offset
    if (nextIndex < 0 || nextIndex >= weekOptions.length) return
    const nextWeekKey = weekOptions[nextIndex]
    onSelectedWeekKeyChange(nextWeekKey)
    onSelectedMonthKeyChange(getMonthKey(nextWeekKey))
  }

  function moveMonth(offset: -1 | 1): void {
    const nextIndex = monthIndex + offset
    if (nextIndex < 0 || nextIndex >= monthOptions.length) return
    onSelectedMonthKeyChange(monthOptions[nextIndex])
  }

  function handleGoCurrent(): void {
    if (view === 'week') {
      onSelectedWeekKeyChange(currentWeekKey)
      onSelectedMonthKeyChange(getMonthKey(currentWeekKey))
    } else if (view === 'month') {
      onSelectedMonthKeyChange(currentMonthKey)
    }
  }

  function handleEditItemSelect(result: SelectedDropItemResult): void {
    setEditItemId(result.id)
    // 아이템을 바꾸면 금액 칸은 그 아이템의 판매가(시세)로 다시 채운다
    setEditPriceIsNet(false)
    if (result.isNew) {
      setEditNewItemName(result.name)
      setEditSalePriceInput('')
    } else {
      setEditNewItemName(null)
      const targetItem = items.find((item) => item.id === result.id)
      const defaultPrice = getSnapshotPriceForWeek(
        targetItem,
        editingDetail?.weekKey ?? currentWeekKey
      )
      setEditSalePriceInput(defaultPrice > 0 ? formatMesoInput(String(defaultPrice)) : '')
    }
  }

  /**
   * 등록할 아이템 id. 시세 목록에 없는 카탈로그/신규 아이템이면 먼저 시세 목록에 추가한다.
   * syncPrice면 입력한 판매 금액을 지금 시세로도 반영한다
   */
  async function resolveRecordItemId(syncPrice: boolean): Promise<string> {
    return resolveItemIdFor(resolvedItemId, selectedNewItemName, rawSalePrice, syncPrice)
  }

  /**
   * 기록할 드롭 아이템 id: 목록에 없는 아이템(카탈로그·직접 입력)이면 새로 등록하고, 있으면 시세를 반영한다.
   * 스토어의 지금 목록으로 찾아, 한 번에 여러 줄을 등록해도 같은 새 아이템을 두 번 만들지 않는다
   */
  async function resolveItemIdFor(
    itemId: string,
    newItemName: string | null,
    salePrice: number,
    syncPrice: boolean
  ): Promise<string> {
    const currentItems = useDropStore.getState().items
    if (
      itemId.startsWith('catalog__') ||
      itemId.startsWith('custom__') ||
      !currentItems.some((i) => i.id === itemId)
    ) {
      const itemName =
        newItemName || currentItems.find((i) => i.id === itemId)?.name || '새 드롭 아이템'
      const existing = currentItems.find((i) => i.name.trim() === itemName.trim())
      if (existing) {
        if (syncPrice && salePrice > 0) await updateItem(existing.id, { price: salePrice })
        return existing.id
      }
      await addItem(itemName, salePrice > 0 ? salePrice : 0)
      const added = useDropStore.getState().items.find((i) => i.name.trim() === itemName.trim())
      return added?.id ?? itemId
    }
    if (syncPrice && salePrice > 0) {
      // 이번 주 기본 시세로도 반영
      await updateItem(itemId, { price: salePrice })
    }
    return itemId
  }

  /** 등록한 아이템 이름 (새로 만든 아이템이면 방금 추가된 목록에서 찾는다) */
  function recordItemName(itemId: string): string {
    return (
      useDropStore.getState().items.find((item) => item.id === itemId)?.name ??
      selectedNewItemName ??
      '드롭 아이템'
    )
  }

  function handleSelectFormParty(partyId: string): void {
    setSelectedPartyId(partyId)
    setWeightOverrides({})
    const party = bossParties.find((candidate) => candidate.id === partyId)
    if (!party) return
    const count = getPartyMemberCountForDrop(party)
    if (count !== null) setPartySize(count)
    if (party.characterId && characters.some((character) => character.id === party.characterId)) {
      setCharId(party.characterId)
    }
  }

  function handleSelectEditParty(partyId: string): void {
    setEditPartyId(partyId)
    setEditWeightOverrides({})
    const party = bossParties.find((candidate) => candidate.id === partyId)
    if (!party) return
    const count = getPartyMemberCountForDrop(party)
    if (count !== null) setEditPartySize(count)
    if (
      !isSaleCharacterLocked &&
      party.characterId &&
      characters.some((character) => character.id === party.characterId)
    ) {
      setEditCharId(party.characterId)
    }
  }

  function resolveEditedPartyLink(
    party: BossPartyMemo | undefined,
    nextPartyId: string,
    existingPartyId: string | undefined,
    existingPartyTitle: string | undefined,
    existingDistributions: DropPartyDistribution[] | undefined,
    nextPartySize: number,
    sellerCharacterId: string,
    splitExcluded: boolean,
    splitContext?: DistributionSplitContext
  ): DropPartyLinkInput {
    const isSplitExcluded = nextPartySize > 1 && splitExcluded
    if (!nextPartyId) {
      return {
        partyId: undefined,
        partyTitle: undefined,
        distributions: undefined,
        splitExcluded: isSplitExcluded || undefined
      }
    }
    const partyTitle =
      party?.title ?? (nextPartyId === existingPartyId ? existingPartyTitle : undefined)
    let distributions: DropPartyDistribution[] | undefined
    if (!isSplitExcluded && nextPartySize > 1) {
      if (party) {
        const sellerName = allCharacters.find((c) => c.id === sellerCharacterId)?.name
        const initial = buildInitialDistributions(party, allCharacters, sellerName, splitContext)
        const synced =
          nextPartyId === existingPartyId
            ? syncDistributionsWithSplit(existingDistributions, initial)
            : initial
        distributions = synced.length > 0 ? synced : undefined
      } else if (
        nextPartyId === existingPartyId &&
        existingDistributions?.length &&
        // 분배 받음을 끄면 받을 몫도 지운다 (켜져 있으면 저장할 때 다시 만든다)
        !getReceivedShare(existingDistributions)
      ) {
        distributions = existingDistributions
      }
    }
    return {
      partyId: nextPartyId,
      partyTitle,
      distributions,
      // 끈 것도 저장되게 항상 넘긴다
      splitExcluded: isSplitExcluded || undefined
    }
  }

  function resetRecordForm(finalItemId: string): void {
    setSelectedPartyId('')
    setWeightOverrides({})
    setPartySize(1)
    setSplitExcluded(false)
    setReceiveShare(false)
    setDistributorName('')
    setDropMemo('')
    setIsCustomSalePrice(false)
    setSaleQuantity(1)
    setSelectedNewItemName(null)
    setSyncItemPrice(true)
    setItemId(finalItemId)
  }

  /** 드롭 기록 등록 입력란을 처음 값으로 (주간 보기의 기록 주차는 보고 있는 주차라 그대로) */
  function resetRecordInputs(): void {
    resetRecordForm('')
    setCharId(characters[0]?.id ?? '')
    setSaleFeeRate('0.05')
    setManualRecordDate('')
    if (view !== 'week') setManualRecordWeekKey(currentWeekKey)
  }

  /** 보관함에 넣는다: 드롭 기록에는 획득으로 남고 수익에는 들어가지 않는다 (판매하면 그때 수익이 된다) */
  /** 등록을 한 번에 하나만 한다 (버튼 연타로 같은 기록이 두 번 들어가지 않게). 실패하면 알린다 */
  async function runAdd(add: () => Promise<void>): Promise<void> {
    if (isAdding) return
    setIsAdding(true)
    try {
      await add()
    } catch (err) {
      reportPersistError(err)
    } finally {
      setIsAdding(false)
    }
  }

  /**
   * 드롭 기록 여러 건을 한 묶음으로 넣는다. 도중에 저장이 실패하면 이미 넣은 것까지 되돌려 일부만 남지 않게 하고,
   * 다 넣으면 한 번에 되돌리는 함수를 돌려준다
   */
  async function runDropBatch(add: () => Promise<void>): Promise<() => Promise<boolean>> {
    const { captureUndoSnapshot, restoreUndoSnapshot } = useDropStore.getState()
    const before = captureUndoSnapshot()
    try {
      await add()
    } catch (err) {
      await restoreUndoSnapshot(before, captureUndoSnapshot()).catch(() => false)
      throw err
    }
    const after = captureUndoSnapshot()
    return () => restoreUndoSnapshot(before, after)
  }

  async function handleAddToStorage(): Promise<void> {
    // 분배받은 드롭은 분배자가 이미 팔아 보관할 아이템이 없다
    if (!resolvedCharId || !resolvedItemId || isReceiving) return
    await runAdd(async () => {
      const isSplitExcluded = partySize > 1 && splitExcluded
      // 스샷으로 채운 수량이 있으면 수익 등록처럼 1개씩 그만큼 넣는다
      const count = Math.max(1, saleQuantity)
      let finalItemId = resolvedItemId
      const distributions =
        !isSplitExcluded && selectedParty && partySize > 1
          ? buildInitialDistributions(addSplitParty!, allCharacters, resolvedCharName, {
              salePrice: rawSalePrice,
              feeRate: numericFeeRate,
              partySize
            })
          : []
      const undo = await runDropBatch(async () => {
        // 아직 팔지 않았으므로 입력한 판매 금액을 시세로 바꾸지 않는다 (새 아이템의 시세로만 쓴다)
        finalItemId = await resolveRecordItemId(false)
        for (let index = 0; index < count; index += 1) {
          await addToStorage(
            resolvedCharId,
            finalItemId,
            recordWeekKey,
            partySize,
            dropMemo,
            toDropRecordedAt(recordDate, getNow()),
            selectedParty || isSplitExcluded
              ? {
                  ...(selectedParty && {
                    partyId: selectedParty.id,
                    partyTitle: selectedParty.title
                  }),
                  ...(isSplitExcluded && { splitExcluded: true }),
                  ...(distributions.length > 0 && {
                    distributions,
                    salePrice: rawSalePrice,
                    feeRate: numericFeeRate
                  })
                }
              : undefined
          )
        }
      })
      const message = `${recordItemName(finalItemId)}${count > 1 ? ` ${count}개` : ''} 보관함 등록${
        distributions.length > 0 ? ` · 정산 ${distributions.length}명` : ''
      }`
      // 여러 개를 넣었으면 한 번에 지울 수 있게 [되돌리기]를 준다
      if (count > 1) notifyUndoable(message, undo)
      else notifySuccess(message)
      resetRecordForm(finalItemId)
    })
  }

  /**
   * 판매 한 건을 드롭 수익으로 등록한다 — 캐릭터·기록 주차·파티·인원·분배 배율·수수료는 지금 폼 값.
   * 폼의 [수익 등록]과 스샷 여러 줄 한 번에 등록이 같이 쓴다. 수량이 2 이상이면 개당 가격으로 그만큼 기록한다.
   * 등록한 아이템 id와 내 몫 합계를 돌려준다
   */
  async function registerDropSale(
    sale: {
      itemId: string
      newItemName: string | null
      salePrice: number
      quantity: number
      memo: string
      dateStr: string
    },
    syncPrice: boolean
  ): Promise<{ itemId: string; income: number }> {
    const finalItemId = await resolveItemIdFor(
      sale.itemId,
      sale.newItemName,
      sale.salePrice,
      syncPrice
    )
    const isSplitExcluded = partySize > 1 && splitExcluded
    const received = isReceiving ? recipientShareOf(sale.salePrice) : null
    const share =
      received ??
      computePartyDropShare({
        salePrice: sale.salePrice,
        feeRate: numericFeeRate,
        partySize,
        splitExcluded: isSplitExcluded,
        party: addSplitParty,
        ownCharacters: allCharacters,
        sellerCharacterName: resolvedCharName
      })
    const count = Math.max(1, Math.floor(sale.quantity))
    for (let index = 0; index < count; index += 1) {
      // 기록마다 파티원 정산 체크리스트를 따로 둔다
      const distributions = received
        ? buildReceivedDistributions(addDistributor, received)
        : !isSplitExcluded && selectedParty && partySize > 1
          ? buildInitialDistributions(addSplitParty!, allCharacters, resolvedCharName, {
              salePrice: sale.salePrice,
              feeRate: numericFeeRate,
              partySize
            })
          : undefined
      const partyLink =
        selectedParty || isSplitExcluded || received
          ? {
              ...(selectedParty && { partyId: selectedParty.id, partyTitle: selectedParty.title }),
              ...(isSplitExcluded && { splitExcluded: true }),
              ...(distributions?.length && { distributions })
            }
          : undefined

      await addRecord(
        resolvedCharId,
        finalItemId,
        1,
        share.recordBase,
        recordWeekKey,
        partySize,
        sale.memo,
        toDropRecordedAt(sale.dateStr, getNow()),
        sale.salePrice > 0 ? sale.salePrice : undefined,
        numericFeeRate,
        partyLink
      )
    }
    return { itemId: finalItemId, income: share.unitIncome * count }
  }

  async function handleAdd(): Promise<void> {
    if (!resolvedCharId || !resolvedItemId || rawSalePrice <= 0) return
    await runAdd(async () => {
      let finalItemId = resolvedItemId
      let income = 0
      const undo = await runDropBatch(async () => {
        const result = await registerDropSale(
          {
            itemId: resolvedItemId,
            newItemName: selectedNewItemName,
            salePrice: rawSalePrice,
            quantity: saleQuantity,
            memo: dropMemo,
            dateStr: recordDate
          },
          syncItemPrice
        )
        finalItemId = result.itemId
        income = result.income
      })
      const message = `${recordItemName(finalItemId)}${saleQuantity > 1 ? ` ${saleQuantity}개` : ''} 수익 등록 · ${formatMeso(income)}`
      // 여러 개를 넣었으면 한 번에 지울 수 있게 [되돌리기]를 준다
      if (saleQuantity > 1) notifyUndoable(message, undo)
      else notifySuccess(message)
      resetRecordForm(finalItemId)
    })
  }

  /** 스샷 한 줄 → 드롭 판매 (등록할 수 없는 아이템·금액 없는 줄은 null). [입력란 채우기]와 같은 규칙 */
  function dropSaleFromRow(
    row: ParsedAuctionRow,
    preferredCandidate?: string
  ): {
    itemId: string
    newItemName: string | null
    salePrice: number
    quantity: number
    memo: string
    dateStr: string
  } | null {
    const resolved = resolveAllowedDropItem(
      row.baseItemName ?? row.itemName,
      items,
      preferredCandidate
    )
    const { price: salePrice, quantity } = auctionRowSaleUnits(row)
    if (!resolved.allowed || salePrice <= 0) return null
    const hasEnhancement = row.scrollUpgrade !== undefined || row.starforce !== undefined
    return {
      itemId: resolved.id,
      newItemName: resolved.source === 'registered' ? null : resolved.name,
      salePrice,
      quantity,
      memo: hasEnhancement ? row.itemName : (resolved.mappedFrom ?? dropMemo),
      // 스샷 날짜가 기록 주차 안이면 그 날짜, 아니면 폼에서 고른 날짜
      dateStr: row.date && recordDateOptions.includes(row.date) ? row.date : recordDate
    }
  }

  const dropOcrCheckedCount = ocrDraft?.checked?.filter(Boolean).length ?? 0

  /**
   * 체크한 줄을 한 번에 드롭 수익으로 등록한다 (알림의 [되돌리기]로 한 번에 지운다).
   * 남은 줄이 있으면 창을 열어 두어 다른 파티로 이어서 등록할 수 있게 한다
   */
  async function registerDropOcrRows(): Promise<void> {
    if (!ocrDraft || !resolvedCharId) return
    const draft = ocrDraft
    const registeredIndexes = new Set<number>()
    const sales = draft.rows.flatMap((row, index) => {
      if (!draft.checked?.[index]) return []
      const sale = dropSaleFromRow(row, draft.selectedCandidates?.[index])
      if (!sale) return []
      registeredIndexes.add(index)
      return [sale]
    })
    if (sales.length === 0) return
    await runAdd(async () => {
      let total = 0
      let recordCount = 0
      const undo = await runDropBatch(async () => {
        for (const sale of sales) {
          const { income } = await registerDropSale(sale, syncItemPrice)
          total += income
          recordCount += Math.max(1, sale.quantity)
        }
      })
      const remainingRows: ParsedAuctionRow[] = []
      const remainingCandidates: Record<number, string> = {}
      draft.rows.forEach((row, index) => {
        if (registeredIndexes.has(index)) return
        const nextIndex = remainingRows.length
        remainingRows.push(row)
        const chosen = draft.selectedCandidates?.[index]
        if (chosen) {
          remainingCandidates[nextIndex] = chosen
        } else {
          // 이전 배치에서 다른 레벨이 새로 등록되더라도 남아 있는 줄의 표시 레벨이 뒤바뀌지 않게 고정
          const initialResolved = resolveAllowedDropItem(row.baseItemName ?? row.itemName, items)
          if (
            initialResolved.allowed &&
            initialResolved.candidates &&
            initialResolved.candidates.length > 1
          ) {
            remainingCandidates[nextIndex] = initialResolved.name
          }
        }
      })
      // 등록할 수 있는 줄이 더 없으면 (미등록 아이템 줄만 남아도) 창을 닫는다
      if (
        !remainingRows.some(
          (row, index) => dropSaleFromRow(row, remainingCandidates[index]) !== null
        )
      ) {
        setOcrOpen(false)
        setOcrDraft(null)
      } else {
        setOcrDraft((prev) =>
          prev && prev.rows === draft.rows
            ? {
                ...prev,
                rows: remainingRows,
                selectedIndex: 0,
                checked: remainingRows.map(() => false),
                selectedCandidates: remainingCandidates
              }
            : prev
        )
      }
      notifyUndoable(
        `드롭 ${recordCount.toLocaleString()}건 수익 등록 · ${formatMeso(total)}`,
        undo
      )
    })
  }

  /** 상세 행에 해당하는 결산 전 드롭 기록 (보관함 구분까지 같아야 한다) */
  function findLiveRecord(detail: DropDetailItem): DropRecordLike | undefined {
    const rawId = detail.id
    const baseRecordId =
      rawId.includes('__') && !rawId.startsWith('history__') ? rawId.split('__')[0] : rawId
    return (
      records.find((candidate) => candidate.id === rawId || candidate.id === baseRecordId) ??
      records.find(
        (candidate) =>
          candidate.weekKey === detail.weekKey &&
          candidate.characterId === detail.characterId &&
          candidate.dropItemId === detail.itemId &&
          (candidate.storage ?? undefined) === detail.storage
      )
    )
  }

  function openEdit(detail: DropDetailItem): void {
    const rawId = detail.id
    const baseRecordId =
      rawId.includes('__') && !rawId.startsWith('history__') ? rawId.split('__')[0] : rawId
    const record = records.find(
      (candidate) =>
        candidate.id === rawId ||
        candidate.id === baseRecordId ||
        (candidate.weekKey === detail.weekKey &&
          candidate.characterId === detail.characterId &&
          candidate.dropItemId === detail.itemId &&
          (candidate.storage ?? undefined) === detail.storage)
    )
    setEditingDetail(detail)
    setEditCharId(detail.characterId)
    setEditItemId(detail.itemId)
    setEditNewItemName(null)
    // 결산 전 기록이 없으면 이미 결산한 주의 묶음이다
    const isSettled = !record
    const partySizeForEdit = record?.partySize ?? detail.storedPartySize ?? detail.partySize ?? 1
    const splitExcludedForEdit = Boolean(record?.splitExcluded ?? detail.splitExcluded)
    const partyIdForEdit = record?.partyId ?? detail.partyId ?? ''
    setEditPartyId(partyIdForEdit)
    setEditPartySize(partySizeForEdit)
    setEditSplitExcluded(splitExcludedForEdit)
    const receivedForEdit = getReceivedShare(record?.distributions ?? detail.distributions)
    setEditReceiveShare(Boolean(receivedForEdit))
    setEditDistributorName(receivedForEdit?.memberName ?? '')
    // 저장된 정산 목록의 배율(목록에 없으면 0)·분배 비율로 그 기록에서 바꾼 배율(내 배율 포함)을 되살린다
    setEditWeightOverrides(
      splitExcludedForEdit
        ? {}
        : deriveWeightOverrides(
            bossParties.find((party) => party.id === partyIdForEdit),
            allCharacters,
            partySizeForEdit,
            allCharacters.find((character) => character.id === detail.characterId)?.name,
            record?.distributions ?? detail.distributions
          )
    )
    setEditMemo(record?.memo ?? detail.memo ?? '')

    // 결산한 주를 고칠 때는 지금 시세를 바꾸지 않는 것이 기본이다
    setEditSyncItemPrice(!isSettled)

    const recordedSalePrice = detail.salePrice ?? record?.salePrice
    // 판매가 없이 결산된 묶음은 한 사람 몫 × 인원(분배 제외 시 100%)을 채우고 수수료를 다시 빼지 않는다
    setEditPriceIsNet(isSettled && recordedSalePrice === undefined)
    const initialSalePrice =
      recordedSalePrice ??
      record?.snapshotPrice ??
      (detail.qty > 0
        ? Math.round((detail.total / detail.qty) * (splitExcludedForEdit ? 1 : partySizeForEdit))
        : 0)
    const rawRate = String(detail.feeRate ?? record?.feeRate ?? '0.05')
    const validFeeRate: FeeRateString = rawRate === '0.03' ? '0.03' : '0.05'
    setEditSalePriceInput(initialSalePrice > 0 ? formatMesoInput(String(initialSalePrice)) : '')
    setEditSaleFeeRate(validFeeRate)
  }

  /** 보관함에서 판매한 기록 수정: 아이템은 그대로 두고 판매 금액·수수료·파티원·메모(·결산 전이면 캐릭터)를 고친다 */
  async function saveStorageSaleEdit(detail: DropDetailItem): Promise<void> {
    const recordedSalePrice = editPriceIsNet || rawEditSalePrice <= 0 ? undefined : rawEditSalePrice
    if (
      editSyncItemPrice &&
      recordedSalePrice !== undefined &&
      items.some((i) => i.id === detail.itemId)
    ) {
      await updateItem(detail.itemId, { price: recordedSalePrice })
    }
    const liveRecord = findLiveRecord(detail)
    const partyLink = resolveEditedPartyLink(
      editSplitParty,
      editPartyId,
      liveRecord?.partyId ?? detail.partyId,
      liveRecord?.partyTitle ?? detail.partyTitle,
      liveRecord?.distributions ?? detail.distributions,
      editPartySize,
      isSaleCharacterLocked ? detail.characterId : editCharId,
      editSplitExcluded,
      {
        salePrice: rawEditSalePrice,
        feeRate: numericEditFeeRate,
        partySize: editPartySize,
        amountIsNet: editPriceIsNet
      }
    )
    if (liveRecord) {
      await updateStorageSale(liveRecord.id, {
        characterId: editCharId,
        salePrice: recordedSalePrice,
        feeRate: Number(editSaleFeeRate),
        netProceeds: editShare.recordBase,
        partySize: editPartySize,
        ...partyLink,
        memo: editMemo
      })
      return
    }
    // 이미 결산한 주의 판매 기록은 결산 묶음의 이 1개만 고친다 (캐릭터는 그대로)
    await moveSettledDropUnit(detail.weekKey, settledSourceOf(detail), {
      characterId: detail.characterId,
      dropItemId: detail.itemId,
      partySize: editPartySize,
      totalPrice: editAppliedUnitPrice,
      salePrice: recordedSalePrice,
      feeRate: Number(editSaleFeeRate),
      ...partyLink,
      memo: editMemo
    })
  }

  /** 상세 행이 가리키는 결산 묶음 (저장된 파티 인원으로 찾는다) */
  function settledSourceOf(detail: DropDetailItem): SettledDropUnitSource {
    return {
      characterId: detail.characterId,
      dropItemId: detail.itemId,
      partySize: detail.storedPartySize ?? detail.partySize,
      storage: detail.storage,
      ...(detail.partyId && { partyId: detail.partyId }),
      ...(detail.splitExcluded && { splitExcluded: true }),
      receivedFrom: receivedFromKey(detail.distributions)
    }
  }

  function handleEditSave(): void {
    if (!editingDetail || !editCharId || !editItemId) return
    if (isStorageSale(editingDetail.storage)) {
      const detail = editingDetail
      void saveStorageSaleEdit(detail).then(() => setEditingDetail(null))
      return
    }
    const numericFeeRate = Number(editSaleFeeRate)

    void (async () => {
      let finalEditItemId = editItemId
      if (
        finalEditItemId.startsWith('catalog__') ||
        finalEditItemId.startsWith('custom__') ||
        !items.some((i) => i.id === finalEditItemId)
      ) {
        const itemName =
          editNewItemName || items.find((i) => i.id === finalEditItemId)?.name || '새 드롭 아이템'
        const basePrice = rawEditSalePrice > 0 ? rawEditSalePrice : 0
        await addItem(itemName, basePrice)
        const added = useDropStore.getState().items.find((i) => i.name.trim() === itemName.trim())
        if (added) {
          finalEditItemId = added.id
        }
      } else if (editSyncItemPrice && rawEditSalePrice > 0 && !editPriceIsNet) {
        await updateItem(finalEditItemId, { price: rawEditSalePrice })
      }

      const priceToSave = editShare.recordBase
      const recordedSalePrice =
        editPriceIsNet || rawEditSalePrice <= 0 ? undefined : rawEditSalePrice
      const recordedFeeRate = numericFeeRate

      const rawId = editingDetail.id
      const baseRecordId =
        rawId.includes('__') && !rawId.startsWith('history__') ? rawId.split('__')[0] : rawId
      const currentRecord = records.find(
        (record) => record.id === rawId || record.id === baseRecordId
      )
      const recordedDistributions = currentRecord?.distributions ?? editingDetail.distributions
      const partyLink: DropPartyLinkInput = {
        ...resolveEditedPartyLink(
          editSplitParty,
          editPartyId,
          currentRecord?.partyId ?? editingDetail.partyId,
          currentRecord?.partyTitle ?? editingDetail.partyTitle,
          recordedDistributions,
          editPartySize,
          editCharId,
          editSplitExcluded,
          {
            salePrice: rawEditSalePrice,
            feeRate: numericEditFeeRate,
            partySize: editPartySize,
            amountIsNet: editPriceIsNet
          }
        ),
        ...(editReceivedShare && {
          distributions: syncDistributionsWithSplit(
            recordedDistributions,
            buildReceivedDistributions(editDistributor, editReceivedShare)
          )
        })
      }
      if (currentRecord) {
        if (currentRecord.quantity > 1) {
          await updateWeekEntry(
            currentRecord.weekKey,
            currentRecord.characterId,
            currentRecord.dropItemId,
            currentRecord.quantity - 1,
            currentRecord.snapshotPrice,
            currentRecord.partySize,
            currentRecord.memo,
            currentRecord.salePrice,
            currentRecord.feeRate
          )
          await addRecord(
            editCharId,
            finalEditItemId,
            1,
            priceToSave,
            editingDetail.weekKey,
            editPartySize,
            editMemo,
            currentRecord.recordedAt,
            recordedSalePrice,
            recordedFeeRate,
            partyLink
          )
        } else {
          await removeRecord(currentRecord.id)
          await addRecord(
            editCharId,
            finalEditItemId,
            1,
            priceToSave,
            editingDetail.weekKey,
            editPartySize,
            editMemo,
            currentRecord.recordedAt,
            recordedSalePrice,
            recordedFeeRate,
            partyLink
          )
        }
        setEditingDetail(null)
        return
      }
      // 결산한 주: 묶음에서 이 1개만 빼서 바뀐 캐릭터·아이템·파티 인원·금액 묶음에 합친다 (드롭 날짜는 그대로)
      await moveSettledDropUnit(editingDetail.weekKey, settledSourceOf(editingDetail), {
        characterId: editCharId,
        dropItemId: finalEditItemId,
        partySize: editPartySize,
        totalPrice: editAppliedUnitPrice,
        salePrice: recordedSalePrice,
        feeRate: recordedFeeRate,
        ...partyLink,
        memo: editMemo
      })
      setEditingDetail(null)
    })()
  }

  function toggleDistribution(detail: DropDetailItem, memberName: string): Promise<void> {
    const liveRecord = findLiveRecord(detail)
    return liveRecord
      ? toggleRecordDistribution(liveRecord.id, memberName)
      : toggleSettledDropDistribution(detail.weekKey, settledSourceOf(detail), memberName)
  }

  function setAllDistributions(detail: DropDetailItem, settled: boolean): Promise<void> {
    const liveRecord = findLiveRecord(detail)
    return liveRecord
      ? setAllRecordDistributions(liveRecord.id, settled)
      : setAllSettledDropDistributions(detail.weekKey, settledSourceOf(detail), settled)
  }

  function toggleDetailDistribution(detail: DropDetailItem, memberName: string): void {
    void toggleDistribution(detail, memberName).catch(reportPersistError)
  }

  function setAllDetailDistributions(detail: DropDetailItem, settled: boolean): void {
    void setAllDistributions(detail, settled).catch(reportPersistError)
  }

  /** 정산 내역에서 체크를 바꾼다. 미정산 ↔ 정산 완료로 넘어가 줄이 사라지면 [되돌리기]를 준다 */
  async function changeSettlement(
    entry: DropSettlementEntry,
    change: () => Promise<void>,
    nextPendingCount: number
  ): Promise<void> {
    try {
      const { undo } = await runUndoableDropChange(change)
      const isPending = nextPendingCount > 0
      if (!undo || entry.pendingCount > 0 === isPending) return
      const label = getReceivedShare(entry.distributions)
        ? isPending
          ? '미수령'
          : '수령 완료'
        : isPending
          ? '미정산'
          : '정산 완료'
      notifyUndoable(`${entry.name} ${label}`, undo)
    } catch (err) {
      reportPersistError(err)
    }
  }

  function toggleSettlementMember(entry: DropSettlementEntry, memberName: string): void {
    const { detail, storageId } = entry
    const settled = entry.distributions.find((item) => item.memberName === memberName)?.settled
    void changeSettlement(
      entry,
      async () => {
        if (storageId) await toggleStorageDistribution(storageId, memberName)
        else if (detail) await toggleDistribution(detail, memberName)
      },
      entry.pendingCount + (settled ? 1 : -1)
    )
  }

  function setAllSettlementMembers(entry: DropSettlementEntry, settled: boolean): void {
    const { detail, storageId } = entry
    void changeSettlement(
      entry,
      async () => {
        if (storageId) await setAllStorageDistributions(storageId, settled)
        else if (detail) await setAllDistributions(detail, settled)
      },
      settled ? 0 : entry.distributions.length
    )
  }

  function openMemo(detail: DropDetailItem): void {
    if (expandedMemoId === detail.id) {
      setExpandedMemoId(null)
      return
    }
    setExpandedMemoId(detail.id)
    setMemoDraft(detail.memo ?? '')
  }

  function saveMemo(detail: DropDetailItem): void {
    const liveRecord = findLiveRecord(detail)
    if (liveRecord) {
      // 기록을 다시 만들지 않고 메모만 바꾼다 (보관함 구분·연결과 기록 시각이 그대로 남는다)
      void updateRecordMemo(liveRecord.id, memoDraft)
    } else {
      // 결산한 주는 묶음의 메모만 바꾼다 (목록 한 줄은 묶음의 1개라 개수·금액을 다시 쓰면 줄어든다)
      void updateSettledEntryMemo(
        detail.weekKey,
        detail.characterId,
        detail.itemId,
        detail.storedPartySize ?? detail.partySize,
        detail.storage,
        memoDraft,
        settledSourceOf(detail)
      )
    }
    setExpandedMemoId(null)
  }

  function openUsedMemo(detail: DropDetailItem): void {
    if (expandedUsedMemoId === detail.id) {
      setExpandedUsedMemoId(null)
      return
    }
    setExpandedUsedMemoId(detail.id)
    setUsedMemoDraft(detail.usedMemo ?? '')
  }

  function saveUsedMemo(detail: DropDetailItem): void {
    const liveRecord = findLiveRecord(detail)
    if (liveRecord) {
      void updateUsedRecordMemo(liveRecord.id, usedMemoDraft)
    } else {
      void updateSettledUsedMemo(
        detail.weekKey,
        detail.characterId,
        detail.itemId,
        detail.storedPartySize ?? detail.partySize,
        usedMemoDraft
      )
    }
    setExpandedUsedMemoId(null)
  }

  function handleDeleteConfirm(): void {
    if (!pendingDeleteDetail) return
    const rawId = pendingDeleteDetail.id
    const baseRecordId =
      rawId.includes('__') && !rawId.startsWith('history__') ? rawId.split('__')[0] : rawId
    const record = records.find(
      (candidate) => candidate.id === rawId || candidate.id === baseRecordId
    )
    const name = pendingDeleteDetail.name
    const detail = pendingDeleteDetail
    let message: string
    let remove: () => Promise<boolean | void>
    if (record && isStorageSale(record.storage)) {
      // 판매 기록 삭제 = 판매 취소: 보관함 등록 기록으로 되돌리고 아이템을 보관함에 넣는다
      message = `${name} 판매 취소 · 보관함으로 돌아감`
      remove = () => cancelStorageSale(record.id)
    } else if (record) {
      message = record.quantity > 1 ? `${name} 1개 삭제` : `${name} 기록 삭제`
      remove =
        record.quantity > 1
          ? () =>
              updateWeekEntry(
                record.weekKey,
                record.characterId,
                record.dropItemId,
                record.quantity - 1,
                record.snapshotPrice,
                record.partySize,
                record.memo,
                record.salePrice,
                record.feeRate,
                record.storage
              )
          : () => removeRecord(record.id)
    } else {
      // 결산한 주: 목록의 한 줄은 묶음의 1개라 그 1개만 뺀다
      message = `${name} 기록 삭제`
      remove = () => moveSettledDropUnit(detail.weekKey, settledSourceOf(detail), null)
    }
    setPendingDeleteDetail(null)
    // [되돌리기]는 이 삭제로 바뀐 기록·결산·보관함만 되돌린다
    void runUndoableDropChange(remove).then(({ result: removed, undo }) => {
      if (removed === false || !undo) {
        useNoticeStore.getState().pushNotice(`${name} 기록을 찾지 못했습니다`)
        return
      }
      notifyUndoable(message, undo)
    })
  }

  /** 뷰를 바꾸면 그룹 펼침 상태는 그 뷰의 기본값으로 되돌린다 */
  function changeView(nextView: 'week' | 'month' | 'all'): void {
    setView(nextView)
    setGroupOpenOverrides({})
    setFullListGroups({})
  }

  /** 주간 뷰나 아이템을 골라 보는 중이면 펼친 상태, 월간·전체는 접힌 상태가 기본 */
  function isGroupOpen(groupKey: string): boolean {
    return (
      groupOpenOverrides[groupKey] ??
      // 미정산은 보는 기간과 상관없이 모두 보여 주므로 늘 펼쳐 둔다
      (view === 'week' ||
        itemFilter !== null ||
        (tab === 'settlements' && settlementFilter === 'pending'))
    )
  }

  /** 아이템 요약표의 줄을 누르면 목록을 그 아이템만 보이게 거르고, 다시 누르면 해제한다 */
  function toggleItemFilter(summary: DropItemSummary): void {
    setItemFilter((current) =>
      current?.itemId === summary.itemId ? null : { itemId: summary.itemId, name: summary.name }
    )
    setTab('records')
    setGroupOpenOverrides({})
    setFullListGroups({})
  }

  function clearItemFilter(): void {
    setItemFilter(null)
    setGroupOpenOverrides({})
    setFullListGroups({})
  }

  function toggleGroup(groupKey: string): void {
    const open = isGroupOpen(groupKey)
    setGroupOpenOverrides((current) => ({ ...current, [groupKey]: !open }))
    if (open) {
      setFullListGroups((current) => ({ ...current, [groupKey]: false }))
    }
  }

  /** 캐릭터 묶음 한 칸 (펼침 상태는 탭마다 따로 둔다) */
  function renderCharacterGroup({
    characterId,
    characterName,
    recordedWorld,
    summary,
    rowCount,
    renderRows
  }: SettlementGroupView): React.JSX.Element {
    const groupKey = `${tab === 'settlements' ? `${tab}-${settlementFilter}` : tab}:${characterId}`
    const showAll = fullListGroups[groupKey] ?? false
    return (
      <DropCharacterGroup
        key={groupKey}
        characterName={characterName}
        avatarUrl={allCharacters.find((character) => character.id === characterId)?.avatarUrl}
        worldName={resolve(characterId, recordedWorld)}
        summary={summary}
        rowCount={rowCount}
        renderRows={renderRows}
        open={isGroupOpen(groupKey)}
        onToggle={() => toggleGroup(groupKey)}
        showAll={showAll}
        onToggleShowAll={() =>
          setFullListGroups((current) => ({ ...current, [groupKey]: !showAll }))
        }
      />
    )
  }

  /** 이 카드에서 해당 주차를 연다 (과거 기록 행에서 사용) */
  function openWeek(weekKey: string): void {
    changeView('week')
    onSelectedWeekKeyChange(weekKey)
    onSelectedMonthKeyChange(getMonthKey(weekKey))
  }

  /** 등록 폼의 기록 대상 주차 변경 (주간 뷰에서는 보고 있는 주차가 곧 대상) */
  function changeRecordWeekKey(weekKey: string): void {
    if (view === 'week') {
      onSelectedWeekKeyChange(weekKey)
      onSelectedMonthKeyChange(getMonthKey(weekKey))
      return
    }
    setManualRecordWeekKey(weekKey)
  }

  function resolveUnknownAssignmentTarget(detail: DropDetailItem): string {
    return unknownAssignmentTargets[detail.id] ?? characters[0]?.id ?? ''
  }

  function handleAssignUnknownCharacter(detail: DropDetailItem): void {
    const targetCharacterId = resolveUnknownAssignmentTarget(detail)
    if (!targetCharacterId || detail.qty <= 0) return

    void (async () => {
      const liveRecord = findLiveRecord(detail)
      if (liveRecord) {
        // 결산 전 기록: 이 1개만 새 캐릭터 기록으로 옮긴다 (금액·파티 인원·날짜는 그대로)
        if (liveRecord.quantity > 1) {
          await updateWeekEntry(
            liveRecord.weekKey,
            liveRecord.characterId,
            liveRecord.dropItemId,
            liveRecord.quantity - 1,
            liveRecord.snapshotPrice,
            liveRecord.partySize,
            liveRecord.memo,
            liveRecord.salePrice,
            liveRecord.feeRate,
            liveRecord.storage
          )
        } else {
          await removeRecord(liveRecord.id)
        }
        await addRecord(
          targetCharacterId,
          liveRecord.dropItemId,
          1,
          liveRecord.snapshotPrice,
          liveRecord.weekKey,
          liveRecord.partySize,
          liveRecord.memo,
          liveRecord.recordedAt,
          liveRecord.salePrice,
          liveRecord.feeRate,
          liveRecord.partyId || liveRecord.splitExcluded || liveRecord.distributions?.length
            ? {
                ...(liveRecord.partyId && { partyId: liveRecord.partyId }),
                ...(liveRecord.partyTitle && { partyTitle: liveRecord.partyTitle }),
                ...(liveRecord.splitExcluded && { splitExcluded: true }),
                ...(liveRecord.distributions?.length && { distributions: liveRecord.distributions })
              }
            : undefined
        )
      } else {
        // 결산한 주: 묶음에서 이 1개만 새 캐릭터 묶음으로 옮긴다
        await moveSettledDropUnit(detail.weekKey, settledSourceOf(detail), {
          characterId: targetCharacterId,
          dropItemId: detail.itemId,
          partySize: detail.storedPartySize ?? detail.partySize ?? 1,
          salePrice: detail.salePrice,
          feeRate: detail.feeRate,
          memo: detail.memo
        })
      }

      setUnknownAssignmentTargets((current) => {
        if (!(detail.id in current)) return current
        const next = { ...current }
        delete next[detail.id]
        return next
      })
    })()
  }

  function changeGrouping(next: DropListGrouping): void {
    setGrouping(next)
    setShowAllFlat(false)
    setShowAllAcquisitions(false)
    try {
      localStorage.setItem(GROUPING_STORAGE_KEY, next)
    } catch {
      // 기억하지 못해도 지금 묶기는 바뀐다
    }
  }

  function changeSort(next: DropDetailSort): void {
    setSort(next)
    try {
      localStorage.setItem(SORT_STORAGE_KEY, next)
    } catch {
      // 기억하지 못해도 지금 정렬은 바뀐다
    }
  }

  // 아이템 요약에서 고른 아이템만 보는 중 (수익 내역·획득 내역 공용)
  const itemFilterChip = itemFilter ? (
    <div className="flex justify-end">
      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 py-0.5 pr-1 pl-2.5 text-xs font-semibold text-blue-700 dark:border-blue-500/30 dark:bg-blue-900/30 dark:text-blue-300">
        {itemFilter.name}만 보는 중
        <IconButton
          icon={X}
          tone="muted"
          size="xs"
          iconSize={12}
          aria-label="아이템 거르기 해제"
          title="아이템 거르기 해제"
          onClick={clearItemFilter}
        />
      </span>
    </div>
  ) : null

  /** 사용한 아이템을 되돌리면 드롭 보관함으로 돌아간다 */
  async function handleRestoreUsed(detail: DropDetailItem): Promise<void> {
    setPendingRestoreDetail(null)
    try {
      await restoreFromUsed({
        id: detail.id,
        weekKey: detail.weekKey,
        itemId: detail.itemId,
        characterId: detail.characterId,
        worldName: detail.worldName,
        partySize: detail.partySize,
        ...(detail.partyId && { partyId: detail.partyId }),
        ...(detail.partyTitle && { partyTitle: detail.partyTitle }),
        ...(detail.splitExcluded && { splitExcluded: true }),
        memo: detail.memo,
        recordedAt: detail.recordedAt
      })
      notifySuccess('드롭 보관함으로 되돌렸습니다')
    } catch (err) {
      reportPersistError(err)
    }
  }

  /** 획득 내역 한 줄: 아이템 · 지금 상태 · 파티 · 캐릭터(건별 나열) · 획득 시각 (수익이 들어간 기록이면 금액) */
  function renderAcquisitionRow(detail: DropDetailItem, showCharacter: boolean): React.JSX.Element {
    const item = items.find((candidate) => candidate.id === detail.itemId)
    const imageUrl = getDropImage(detail.name) ?? item?.iconUrl
    const status = ACQUISITION_STATUS[detail.storage ?? 'normal']
    // 나중에 판 보관함 아이템은 판매한 주의 판매 수익을 보여 준다 (그 수익은 판매한 주에 들어간다)
    const incomeAmount = acquisitionIncomes.get(detail) ?? null
    const isUsed = detail.storage === 'used'
    // 판매 기록의 정산은 수익 내역에서, 보관 중인 정산은 드롭 보관함에서 체크한다
    const distList = isUsed ? detail.distributions : undefined
    const pendingDistCount = getPendingDistributionCount(distList)
    const hasDist = Boolean(distList && distList.length > 0)
    const distOpen = Boolean(hasDist && expandedDistId === detail.id)
    return (
      <li
        key={detail.id}
        className={freshAcquisitionIds.has(detail.id) ? 'animate-row-enter' : undefined}
      >
        <div className="flex items-center gap-3 px-3 py-2">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={detail.name}
                className="h-full w-full object-contain p-0.5"
              />
            ) : (
              <Package size={16} className="text-blue-500 dark:text-emerald-300" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate">
              <p
                className="truncate text-sm font-semibold text-gray-900 dark:text-white"
                title={detail.name}
              >
                {detail.name}
              </p>
              <Badge variant="soft" tone={status.tone} size="sm" className="shrink-0">
                {status.label}
                {detail.storage === 'soldLater' && detail.storageLinkedAt
                  ? ` · ${shortDateLabel(detail.storageLinkedAt)}`
                  : ''}
              </Badge>
              {detail.partyTitle && (
                <Badge variant="soft" tone="violet" size="sm" className="shrink-0">
                  {detail.partyTitle}
                </Badge>
              )}
              {detail.splitExcluded && (
                <Badge variant="soft" tone="slate" size="sm" className="shrink-0">
                  분배 제외(독식)
                </Badge>
              )}
              {hasDist && distList && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedDistId((current) => (current === detail.id ? null : detail.id))
                  }
                  aria-expanded={distOpen}
                  className={cx(
                    'inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums transition',
                    pendingDistCount > 0
                      ? 'bg-amber-100 text-amber-700 hover:bg-amber-200/80 dark:bg-amber-900/40 dark:text-amber-300 dark:hover:bg-amber-900/60'
                      : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200/80 dark:bg-emerald-900/40 dark:text-emerald-300 dark:hover:bg-emerald-900/60'
                  )}
                >
                  {distributionStatusLabel(distList)}
                  {distOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                </button>
              )}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden text-[11px] text-gray-500 dark:text-gray-400">
              <span className="w-[34px] shrink-0 rounded-full bg-blue-50 py-0.5 text-center font-semibold tabular-nums text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                {detail.partySize ?? 1}인
              </span>
              {showCharacter && (
                <CharacterWorldTag
                  name={detail.characterName}
                  worldName={resolve(detail.characterId, detail.worldName)}
                />
              )}
              <span className="shrink-0 tabular-nums" title="획득 시각">
                {detail.recordedAt ? recordedAtLabel(detail.recordedAt) : weekLabel(detail.weekKey)}
              </span>
              {isUsed && detail.salePrice && detail.salePrice > 0 ? (
                <span className="shrink-0">· 기준 {formatMeso(detail.salePrice)}</span>
              ) : null}
              {detail.memo && (
                <span className="min-w-0 truncate" title={detail.memo}>
                  · {detail.memo}
                </span>
              )}
              {isUsed && detail.usedMemo && (
                <span className="min-w-0 truncate" title={detail.usedMemo}>
                  · {detail.usedMemo}
                </span>
              )}
            </div>
          </div>
          {/* 사용한 줄은 수익이 없어 금액 자리에 단추를 둔다 */}
          {isUsed ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => openUsedMemo(detail)}
                className={cx(
                  'inline-flex h-8 w-8 items-center justify-center rounded-lg border transition',
                  detail.usedMemo
                    ? 'border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800'
                )}
                aria-label="사용 메모 확인 및 수정"
                title="사용 메모 확인 및 수정"
              >
                <StickyNote size={13} />
              </button>
              <button
                type="button"
                onClick={() => setPendingRestoreDetail(detail)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                aria-label="보관함으로 되돌리기"
                title="보관함으로 되돌리기"
              >
                <ArchiveRestore size={13} />
              </button>
            </div>
          ) : (
            <span
              className="w-[112px] shrink-0 truncate text-right"
              title={
                detail.storage === 'soldLater' && incomeAmount !== null && detail.storageLinkedAt
                  ? `${shortDateLabel(detail.storageLinkedAt)}에 판매해 그 주 수익에 들어갔습니다`
                  : undefined
              }
            >
              {incomeAmount === null ? (
                detail.storage === 'soldLater' && (
                  <span className="text-[11px] font-semibold text-gray-400 dark:text-gray-500">
                    판매 주 반영
                  </span>
                )
              ) : (
                <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                  +{formatMeso(incomeAmount)}
                </span>
              )}
            </span>
          )}
        </div>
        {expandedUsedMemoId === detail.id && (
          <div className="flex items-center gap-1.5 border-t border-amber-100 bg-amber-50/60 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
            <input
              type="text"
              value={usedMemoDraft}
              onChange={(event) => setUsedMemoDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') saveUsedMemo(detail)
              }}
              placeholder="사용 기록을 입력하세요"
              aria-label="사용 기록 메모"
              className="min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none dark:border-amber-800 dark:bg-gray-800 dark:text-gray-100"
              autoFocus
            />
            <Button
              variant="outline"
              tone="surface"
              size="sm"
              onClick={() => setExpandedUsedMemoId(null)}
              className="shrink-0"
            >
              취소
            </Button>
            <Button
              tone="amber"
              size="sm"
              onClick={() => saveUsedMemo(detail)}
              className="shrink-0"
            >
              저장
            </Button>
          </div>
        )}
        {distOpen && distList && (
          <PartyDistributionChecklist
            distributions={distList}
            tradeSendAmount={computePartyDropTradeSendAmount(
              detail.salePrice,
              detail.feeRate,
              detail.partySize ?? 1
            )}
            partySize={detail.partySize}
            salePrice={detail.salePrice}
            feeRate={detail.feeRate}
            onToggleMember={(memberName) => toggleDetailDistribution(detail, memberName)}
            onToggleAll={(settled) => setAllDetailDistributions(detail, settled)}
          />
        )}
      </li>
    )
  }

  /** 드롭 기록 한 줄 (캐릭터 묶음·건별 나열 공용, 건별이면 캐릭터 이름을 함께 보여 준다) */
  function renderDetailRow(detail: DropDetailItem, showCharacter: boolean): React.JSX.Element {
    const item = items.find((candidate) => candidate.id === detail.itemId)
    const imageUrl = getDropImage(detail.name) ?? item?.iconUrl
    const isUnknownCharacter = !allCharacters.some(
      (character) => character.id === detail.characterId
    )
    const assignmentTarget = resolveUnknownAssignmentTarget(detail)
    // 경매장에 올린 판매가 (수수료·파티 분배 전). 보관·판매됨·사용 기록은 수익이 아니라 보여 주지 않는다
    const salePrice =
      detail.salePrice && !isStorageIncomeExcluded(detail.storage) ? detail.salePrice : 0
    const distList = !isStorageIncomeExcluded(detail.storage) ? detail.distributions : undefined
    const pendingDistCount = getPendingDistributionCount(distList)
    const hasDist = Boolean(distList && distList.length > 0)
    const distOpen = Boolean(hasDist && expandedDistId === detail.id)
    const tradeSendAmountForRow = computePartyDropTradeSendAmount(
      salePrice > 0 ? salePrice : detail.salePrice,
      detail.feeRate,
      detail.partySize ?? 1
    )
    return (
      <li key={detail.id} className={freshRowIds.has(detail.id) ? 'animate-row-enter' : undefined}>
        <div
          onClick={
            hasDist
              ? () => setExpandedDistId((current) => (current === detail.id ? null : detail.id))
              : undefined
          }
          className={cx(
            'flex items-center gap-3 px-3 py-2',
            hasDist && 'cursor-pointer transition hover:bg-gray-50/80 dark:hover:bg-gray-800/50'
          )}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={detail.name}
                className="h-full w-full object-contain p-0.5"
              />
            ) : (
              <Package size={16} className="text-blue-500 dark:text-emerald-300" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 truncate">
              <p
                className="truncate text-sm font-semibold text-gray-900 dark:text-white"
                title={detail.name}
              >
                {detail.name}
                {detail.qty > 1 ? ` ×${detail.qty}` : ''}
              </p>
              {detail.storage === 'acquired' && (
                <Badge variant="soft" tone="slate" size="sm" className="shrink-0">
                  보관함
                </Badge>
              )}
              {detail.storage === 'used' && (
                <Badge
                  variant="soft"
                  tone="slate"
                  size="sm"
                  className="shrink-0"
                  title="보관함에서 사용했습니다 (수익 없음)"
                >
                  사용함
                  {detail.storageLinkedAt ? ` · ${shortDateLabel(detail.storageLinkedAt)}` : ''}
                </Badge>
              )}
              {detail.storage === 'soldLater' && (
                <Badge
                  variant="soft"
                  tone="slate"
                  size="sm"
                  className="shrink-0"
                  title="다음 주 이후에 판매해 판매한 주 수익에 들어갔습니다"
                >
                  판매됨
                  {detail.storageLinkedAt ? ` · ${shortDateLabel(detail.storageLinkedAt)}` : ''}
                </Badge>
              )}
              {detail.storage === 'sold' && (
                <Badge variant="soft" tone="emerald" size="sm" className="shrink-0">
                  보관함 판매
                </Badge>
              )}
              {detail.storage === 'pastSale' && (
                <Badge
                  variant="soft"
                  tone="emerald"
                  size="sm"
                  className="shrink-0"
                  title="지난 주에 보관함에 넣은 아이템의 판매 (획득 개수에는 세지 않습니다)"
                >
                  보관함 판매
                  {detail.storageLinkedAt
                    ? ` · ${shortDateLabel(detail.storageLinkedAt)} 획득`
                    : ''}
                </Badge>
              )}
              {detail.partyTitle && (
                <Badge variant="soft" tone="violet" size="sm" className="shrink-0">
                  {detail.partyTitle}
                </Badge>
              )}
              {detail.splitExcluded && (
                <Badge variant="soft" tone="slate" size="sm" className="shrink-0">
                  분배 제외(독식)
                </Badge>
              )}
              {hasDist && distList && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    setExpandedDistId((current) => (current === detail.id ? null : detail.id))
                  }}
                  aria-expanded={distOpen}
                  className={cx(
                    'inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums transition',
                    pendingDistCount > 0
                      ? 'bg-amber-100 text-amber-700 hover:bg-amber-200/80 dark:bg-amber-900/40 dark:text-amber-300 dark:hover:bg-amber-900/60'
                      : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200/80 dark:bg-emerald-900/40 dark:text-emerald-300 dark:hover:bg-emerald-900/60'
                  )}
                >
                  {distributionStatusLabel(distList)}
                  {distOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                </button>
              )}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-1 overflow-hidden text-[11px] text-gray-500 dark:text-gray-400">
              <span className="w-[34px] shrink-0 rounded-full bg-blue-50 py-0.5 text-center font-semibold tabular-nums text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
                {detail.partySize ?? 1}인
              </span>
              {showCharacter && (
                <CharacterWorldTag
                  name={detail.characterName}
                  worldName={resolve(detail.characterId, detail.worldName)}
                />
              )}
              {/* 등록 날짜가 있으면 주차는 날짜로 알 수 있어 옛 결산에만 주차를 쓴다 */}
              {view !== 'week' && !detail.recordedAt && (
                <span className="shrink-0 tabular-nums">
                  {view === 'month' ? weekRangeLabel(detail.weekKey) : weekLabel(detail.weekKey)}
                </span>
              )}
              {detail.recordedAt && (
                <span
                  className="shrink-0 tabular-nums"
                  title={
                    // 결산한 주는 같은 아이템 묶음의 마지막 등록 시각만 남아 있다
                    detail.id.startsWith('history__')
                      ? '등록 시각 (결산한 주는 같은 아이템 중 마지막 등록 시각)'
                      : '등록 시각'
                  }
                >
                  {recordedAtLabel(detail.recordedAt)}
                </span>
              )}
              {detail.salePrice && detail.feeRate && !isStorageIncomeExcluded(detail.storage) ? (
                <span className="shrink-0">· 수수료 {Math.round(detail.feeRate * 100)}%</span>
              ) : null}
              {detail.memo && (
                <span className="min-w-0 truncate" title={detail.memo}>
                  · {detail.memo}
                </span>
              )}
            </div>
          </div>

          {isStorageIncomeExcluded(detail.storage) ? (
            <span
              className="w-[104px] shrink-0 truncate text-right text-[11px] font-semibold text-gray-400 dark:text-gray-500"
              title={
                detail.storage === 'soldLater'
                  ? '판매한 주의 수익에 들어갔습니다'
                  : detail.storage === 'used'
                    ? '사용한 아이템이라 수익에 넣지 않았습니다'
                    : '판매·사용 전이라 수익에 넣지 않았습니다'
              }
            >
              {detail.storage === 'soldLater'
                ? '판매 주 반영'
                : detail.storage === 'used'
                  ? '사용'
                  : '보관'}
            </span>
          ) : (
            <span className="w-[112px] shrink-0 text-right">
              <span className="block truncate text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                +{formatMeso(detail.total)}
              </span>
              {salePrice > detail.total && (
                <span className="block truncate text-[11px] tabular-nums text-gray-400 dark:text-gray-500">
                  판매가 {formatMeso(salePrice)}
                </span>
              )}
            </span>
          )}

          {view === 'week' ? (
            <div
              className="flex shrink-0 items-center gap-1"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => openMemo(detail)}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                  detail.memo
                    ? 'border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800'
                }`}
                aria-label="메모 확인 및 수정"
                title="메모 확인 및 수정"
              >
                <StickyNote size={13} />
              </button>
              {/* 수정·삭제 (삭제는 확인 팝업, 보관함 획득 기록은 수정 없이 삭제만) */}
              <RowActions
                editLabel="드롭 아이템 수정"
                onEdit={
                  isStorageIncomeExcluded(detail.storage) ? undefined : () => openEdit(detail)
                }
                deleteLabel="드롭 아이템 삭제"
                onRequestDelete={() => setPendingDeleteDetail(detail)}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                openWeek(detail.weekKey)
              }}
              className="shrink-0 rounded-lg border border-gray-200 px-2 py-1.5 text-[11px] font-semibold text-gray-600 transition hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
              title="이 주차를 열어 수정하기"
            >
              주차 보기
            </button>
          )}
        </div>

        {isUnknownCharacter && characters.length > 0 && !detail.storage && (
          <div className="flex items-center gap-1.5 border-t border-amber-100 bg-amber-50/60 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
            <span className="shrink-0 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              캐릭터 배정
            </span>
            <select
              value={assignmentTarget}
              onChange={(event) =>
                setUnknownAssignmentTargets((current) => ({
                  ...current,
                  [detail.id]: event.target.value
                }))
              }
              className="min-w-0 flex-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-700/70 dark:bg-gray-800 dark:text-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              {characters.map((character) => (
                <option key={character.id} value={character.id}>
                  {formatCharacterLabel(character.name, character.worldName)}
                </option>
              ))}
            </select>
            <Button
              tone="amber"
              size="xs"
              onClick={() => handleAssignUnknownCharacter(detail)}
              className="shrink-0"
            >
              배정
            </Button>
          </div>
        )}

        {view === 'week' && expandedMemoId === detail.id && (
          <div className="flex items-center gap-1.5 border-t border-amber-100 bg-amber-50/60 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
            <input
              type="text"
              value={memoDraft}
              onChange={(event) => setMemoDraft(event.target.value)}
              placeholder="메모를 입력하세요"
              className="min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-2 py-1.5 text-xs dark:border-amber-800 dark:bg-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
              autoFocus
            />
            <Button tone="amber" size="sm" onClick={() => saveMemo(detail)} className="shrink-0">
              저장
            </Button>
          </div>
        )}
        {distOpen && distList && (
          <PartyDistributionChecklist
            distributions={distList}
            tradeSendAmount={tradeSendAmountForRow}
            partySize={detail.partySize}
            salePrice={salePrice > 0 ? salePrice : detail.salePrice}
            feeRate={detail.feeRate}
            myShare={detail.total}
            onToggleMember={(memberName) => toggleDetailDistribution(detail, memberName)}
            onToggleAll={(settled) => setAllDetailDistributions(detail, settled)}
          />
        )}
      </li>
    )
  }

  return (
    <div className="space-y-4">
      {editingDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
          onClick={() => setEditingDetail(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-800"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-base font-bold text-gray-900 dark:text-gray-100">
                {isSaleEdit ? '판매 기록 수정' : '드롭 아이템 수정'}
              </p>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="text-gray-500 dark:text-gray-400">캐릭터</span>
                <select
                  value={editCharId}
                  onChange={(event) => setEditCharId(event.target.value)}
                  disabled={isSaleCharacterLocked}
                  title={
                    isSaleCharacterLocked
                      ? '이 판매 기록은 다른 기록과 이어져 있어 캐릭터를 바꿀 수 없습니다'
                      : undefined
                  }
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  {characters.map((character) => (
                    <option key={character.id} value={character.id}>
                      {formatCharacterLabel(character.name, character.worldName)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="space-y-1 text-xs">
                <span className="text-gray-500 dark:text-gray-400">파티원 수</span>
                <select
                  value={editPartySize}
                  onChange={(event) => setEditPartySize(Number(event.target.value))}
                  aria-label="수정 파티원 수"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  {Array.from({ length: 6 }, (_, index) => index + 1).map((size) => (
                    <option key={size} value={size}>
                      {size}인
                    </option>
                  ))}
                </select>
              </div>
              {editPartySize > 1 && (
                <div className="flex items-center justify-end gap-3 md:col-span-2">
                  {!isSaleEdit && (
                    <Checkbox
                      checked={editReceiveShare}
                      onChange={changeEditReceiveShare}
                      label="분배 받음"
                    />
                  )}
                  <Checkbox
                    checked={editSplitExcluded}
                    onChange={changeEditSplitExcluded}
                    label="분배 제외(독식)"
                  />
                </div>
              )}
              <div className="space-y-1 text-xs md:col-span-2">
                <span className="text-gray-500 dark:text-gray-400">아이템</span>
                {isSaleEdit ? (
                  // 보관함에서 판매한 아이템은 바꿀 수 없다 (보관함 아이템과 이어진 기록이다)
                  <p className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-200">
                    {editingDetail.name}
                  </p>
                ) : (
                  <DropItemCombobox
                    items={items}
                    selectedItemId={editItemId}
                    onSelect={handleEditItemSelect}
                  />
                )}
              </div>

              <label className="space-y-1 text-xs">
                <span className="text-gray-500 dark:text-gray-400">판매 금액</span>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editSalePriceInput}
                    onChange={(event) => {
                      setEditPriceIsNet(false)
                      setEditSalePriceInput(formatMesoInput(event.target.value))
                    }}
                    placeholder="판매 금액"
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 text-xs font-semibold tabular-nums dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                  <KoreanAmountHint value={editSalePriceInput} />
                </div>
                <Checkbox
                  checked={editSyncItemPrice}
                  onChange={setEditSyncItemPrice}
                  label="판매 금액을 현재 시세로 등록"
                  className="mt-3.5"
                />
              </label>
              <div className="space-y-1 text-xs">
                <span className="text-gray-500 dark:text-gray-400">판매 수수료</span>
                <div className="flex min-h-[38px] items-center">
                  <FilterTabs
                    size="sm"
                    options={FEE_RATE_OPTIONS}
                    value={editSaleFeeRate}
                    onChange={(val) => {
                      setEditPriceIsNet(false)
                      setEditSaleFeeRate(val)
                    }}
                    aria-label="수정 판매 수수료율"
                  />
                </div>
              </div>

              {(bossParties.length > 0 || (editPartyId && editingDetail.partyTitle)) && (
                <div className="space-y-1 text-xs md:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-gray-500 dark:text-gray-400">내 파티 (선택)</span>
                    {editParty?.lootRule && (
                      <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        분배 · {editParty.lootRule}
                      </span>
                    )}
                  </div>
                  <select
                    value={editPartyId}
                    onChange={(event) => handleSelectEditParty(event.target.value)}
                    className="w-full rounded-xl border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  >
                    <option value="">파티 미선택</option>
                    {editPartyId && !editParty && editingDetail.partyTitle && (
                      <option value={editPartyId}>{editingDetail.partyTitle}</option>
                    )}
                    {sortedPartiesForEdit.map((party) => {
                      const memberCount = getPartyMemberCountForDrop(party)
                      return (
                        <option key={party.id} value={party.id}>
                          {formatBossPartyOption(party, memberCount)}
                        </option>
                      )
                    })}
                  </select>
                  {isEditReceiving && editDistributorOptions.length > 0 && (
                    <label className="flex items-center gap-2 pt-1">
                      <span className="shrink-0 text-gray-500 dark:text-gray-400">분배자</span>
                      <select
                        value={editDistributor}
                        onChange={(event) => setEditDistributorName(event.target.value)}
                        aria-label="수정 분배자"
                        className="min-w-0 flex-1 rounded-xl border border-gray-300 px-3 py-1.5 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      >
                        {editDistributorOptions.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {editAdjustable.length > 0 && (
                    <div className="pt-1">
                      <PartyShareWeightEditor
                        seller={editSeller}
                        members={editAdjustable}
                        overrides={editWeightOverrides}
                        onChange={setEditWeightOverrides}
                      />
                    </div>
                  )}
                </div>
              )}

              <label className="space-y-1 text-xs md:col-span-2">
                <span className="text-gray-500 dark:text-gray-400">메모</span>
                <input
                  type="text"
                  value={editMemo}
                  onChange={(event) => setEditMemo(event.target.value)}
                  placeholder="메모를 입력하세요"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </label>

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-right dark:border-blue-900/50 dark:bg-blue-950/20 md:col-span-2">
                <div className="flex items-center justify-between">
                  {editPartySize > 1 && editTradeSendAmount > 0 ? (
                    <button
                      type="button"
                      onClick={copyEditTradeAmount}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-700 shadow-xs hover:bg-blue-50 dark:border-blue-800 dark:bg-gray-800 dark:text-blue-300 dark:hover:bg-blue-900/40"
                    >
                      {editCopiedTradeAmount ? (
                        <Check size={12} className="text-emerald-500" />
                      ) : (
                        <Copy size={12} />
                      )}
                      <span>1:1 교환액 {formatMeso(editTradeSendAmount)} 복사</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-blue-700 tabular-nums dark:text-blue-300">
                      {editReceivedShare && editReceivedShare.receivedSendAmount > 0
                        ? `1:1 교환액 ${editReceivedShare.receivedSendAmount.toLocaleString()}`
                        : ''}
                    </span>
                  )}
                  <div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {editPartySize > 1 && editSplitExcluded
                        ? `${editPartySize}인 · 분배 제외(독식)`
                        : isEditReceiving
                          ? `${editPartySize}인 · 분배 수령액 (${formatSharePercent(editShare.sellerRatio)})`
                          : editShare.usesCustomWeights
                            ? `내 몫 (${formatSharePercent(editShare.sellerRatio)})`
                            : editPartySize === 1
                              ? '실수령액 (1인)'
                              : `${editPartySize}인 분배 (1인당)`}
                    </p>
                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-300">
                      {formatMeso(editAppliedUnitPrice)}
                    </p>
                  </div>
                </div>
                {rawEditSalePrice > 0 && (
                  <p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400">
                    {editPartySize > 1 ? `실수령 총액 ${formatMeso(editNetProceeds)} · ` : ''}
                    수수료 {editSaleFeeRate === '0.03' ? '3%' : '5%'} (-{formatMeso(editSaleFee)})
                  </p>
                )}
                {editShare.usesCustomWeights &&
                  editShare.sendAmount === 0 &&
                  editShare.memberShares.length > 0 &&
                  rawEditSalePrice > 0 &&
                  renderMemberShareCopies('edit', editShare.memberShares, true)}
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="medium"
                onClick={() => setEditingDetail(null)}
              >
                취소
              </Button>
              <Button
                size="lg"
                onClick={handleEditSave}
                disabled={isEditReceiving && editAppliedUnitPrice <= 0}
              >
                저장
              </Button>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteDetail(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-800"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-base font-bold text-gray-900 dark:text-gray-100">
              {isCancellingSale ? '판매 취소' : '드롭 아이템 삭제'}
            </p>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {isCancellingSale
                ? `${pendingDeleteDetail.name} 판매를 취소할까요?`
                : `${pendingDeleteDetail.name} 항목을 삭제할까요?`}
            </p>
            {(pendingDeleteDetail.storage === 'acquired' || isCancellingSale) &&
              findLiveRecord(pendingDeleteDetail) && (
                <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                  {pendingDeleteDetail.storage === 'acquired'
                    ? '보관함에 넣어 둔 이 아이템도 보관함에서 함께 지웁니다.'
                    : '판매를 취소하고 아이템을 보관함으로 되돌립니다.'}
                </p>
              )}
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="medium"
                onClick={() => setPendingDeleteDetail(null)}
              >
                취소
              </Button>
              <Button tone="red" size="lg" onClick={handleDeleteConfirm}>
                {isCancellingSale ? '판매 취소' : '삭제'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {pendingRestoreDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 backdrop-blur-[2px]"
          onClick={() => setPendingRestoreDetail(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="보관함으로 되돌리기"
            className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-800"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-base font-bold text-gray-900 dark:text-gray-100">
              보관함으로 되돌리기
            </p>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              {pendingRestoreDetail.name} 항목을 보관함으로 되돌릴까요?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="medium"
                onClick={() => setPendingRestoreDetail(null)}
              >
                취소
              </Button>
              <Button size="lg" onClick={() => void handleRestoreUsed(pendingRestoreDetail)}>
                되돌리기
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 기간 요약 카드: 보기 탭 · 기간 이동 · 통계 (수익 현황·사냥 기록 요약 카드와 같은 구성) */}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div
          role="group"
          aria-label="드롭 기록 보기"
          className="flex gap-1.5 border-b border-gray-200 bg-gray-100/70 p-2 dark:border-gray-700 dark:bg-gray-900/40"
        >
          {VIEW_OPTIONS.map((option) => {
            const active = view === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => changeView(option.value)}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-white text-blue-600 shadow-sm dark:bg-gray-700 dark:text-blue-400'
                    : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>

        <div className="space-y-3 p-4">
          {/* 기간 이동 (화살표는 양 끝, 기간은 가운데) */}
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 border-b border-gray-100 pb-3 dark:border-gray-700/60">
            <IconButton
              icon={ChevronLeft}
              size="md"
              aria-label="이전 기간"
              className="justify-self-start"
              onClick={() =>
                view === 'week' ? moveWeek(1) : view === 'month' ? moveMonth(-1) : undefined
              }
              disabled={
                view === 'week'
                  ? weekIndex >= weekOptions.length - 1
                  : view === 'month'
                    ? monthIndex <= 0
                    : true
              }
            />
            <div className="flex flex-col items-center gap-0.5 whitespace-nowrap">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  (view === 'week' && isCurrentSelectedWeek) ||
                  (view === 'month' && isCurrentSelectedMonth)
                    ? 'border-blue-500/25 bg-blue-500/10 text-blue-700 dark:text-blue-300'
                    : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-400'
                }`}
              >
                {view === 'week'
                  ? selectedWeekRelativeLabel
                  : view === 'month'
                    ? selectedMonthRelativeLabel
                    : `${weekOptions.length}개 주차`}
              </span>
              <p className="text-sm font-bold tabular-nums text-gray-800 dark:text-gray-100">
                {view === 'week'
                  ? weekLabel(selectedWeekKey)
                  : view === 'month'
                    ? monthLabelFull(selectedMonthKey)
                    : '전체 기간'}
              </p>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              {((view === 'week' && !isCurrentSelectedWeek) ||
                (view === 'month' && !isCurrentSelectedMonth)) && (
                <button
                  type="button"
                  onClick={handleGoCurrent}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-blue-600 shadow-2xs transition hover:bg-blue-100 active:scale-95 dark:border-blue-500/30 dark:bg-blue-900/30 dark:text-blue-400 dark:hover:bg-blue-900/50"
                  title={view === 'week' ? '이번 주로 이동' : '이번 달로 이동'}
                >
                  {view === 'week' ? '이번 주로' : '이번 달로'}
                </button>
              )}
              <IconButton
                icon={ChevronRight}
                size="md"
                aria-label="다음 기간"
                onClick={() =>
                  view === 'week' ? moveWeek(-1) : view === 'month' ? moveMonth(1) : undefined
                }
                disabled={
                  view === 'week'
                    ? weekIndex <= 0
                    : view === 'month'
                      ? monthIndex >= monthOptions.length - 1
                      : true
                }
              />
            </div>
          </div>

          {/* 통계 3분할: 실수령액 · 수익 등록 건수 · 최고 수익 아이템 */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 shadow-xs transition-all duration-200 hover:border-emerald-300 hover:shadow-md dark:border-emerald-800/50 dark:bg-emerald-950/25 dark:hover:border-emerald-600/70">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                기간 총 실수령액
              </p>
              <p className="mt-1 truncate text-2xl leading-tight font-extrabold tracking-tight tabular-nums text-emerald-600 sm:text-3xl dark:text-emerald-300">
                {formatMeso(periodSummary.net)}
              </p>
              <p className="mt-1.5 text-[11px] tabular-nums text-emerald-700/60 dark:text-emerald-400/60">
                {periodSummary.net.toLocaleString()} 메소
              </p>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-income-200/80 bg-income-50/70 p-4 shadow-xs transition-all duration-200 hover:border-income-300 hover:shadow-md dark:border-income-800/50 dark:bg-income-950/25 dark:hover:border-income-600/70">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-income-700 dark:text-income-400">
                  수익 등록 건수
                </p>
                <button
                  type="button"
                  onClick={() => setTab('storage')}
                  title="드롭 보관함 보기"
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition ${
                    storage.length > 0
                      ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/60'
                      : 'border-income-200/80 bg-white/60 text-income-700/70 hover:bg-white dark:border-income-800/50 dark:bg-income-950/30 dark:text-income-300/70 dark:hover:bg-income-950/50'
                  }`}
                >
                  보관 중 {storage.length}개
                </button>
              </div>
              <p className="mt-1 text-2xl leading-tight font-extrabold tracking-tight tabular-nums text-income-700 sm:text-3xl dark:text-income-300">
                {periodSummary.incomeCount}
                <span className="ml-1 text-lg font-bold sm:text-xl">건</span>
              </p>
              <p className="mt-1.5 text-[11px] tabular-nums text-income-700/60 dark:text-income-400/60">
                (신규 드롭 {periodSummary.newDropCount} · 보관함 판매{' '}
                {periodSummary.storageSaleCount})
              </p>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 shadow-xs transition-all duration-200 hover:border-amber-300 hover:shadow-md dark:border-amber-800/50 dark:bg-amber-950/25 dark:hover:border-amber-600/70">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                최고 수익 아이템
              </p>
              {topSummary ? (
                <div className="mt-1 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className="text-base font-bold break-keep text-gray-900 dark:text-white"
                      title={topSummary.name}
                    >
                      {topSummary.name}
                    </p>
                    <p className="text-sm font-bold tabular-nums text-amber-600 dark:text-amber-300">
                      {formatMeso(topSummary.total)}
                    </p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-200/80 bg-white dark:border-amber-800/50 dark:bg-gray-900">
                    {topSummaryImage ? (
                      <img
                        src={topSummaryImage}
                        alt=""
                        className="h-full w-full object-contain p-1"
                      />
                    ) : (
                      <Package size={18} className="text-amber-500" />
                    )}
                  </span>
                </div>
              ) : (
                <p className="mt-1 text-sm text-amber-700/60 dark:text-amber-400/60">
                  아직 없습니다
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 드롭 기록 등록 (어느 뷰에서도 쓸 수 있고, 기록될 주차·날짜를 명시한다) */}
      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">+ 드롭 기록 등록</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <ResetInputsButton size="xs" onClick={resetRecordInputs} />
            <OcrOpenButton
              label="스샷 입력"
              size="xs"
              onClick={() => {
                resetDropOcr()
                setOcrOpen(true)
              }}
            />
            <select
              value={recordWeekKey}
              onChange={(event) => changeRecordWeekKey(event.target.value)}
              aria-label="기록할 주차"
              title="기록할 주차"
              className={RECORD_HEADER_SELECT}
            >
              {weekOptions.map((weekKey, index) => (
                <option key={weekKey} value={weekKey}>
                  {weekListLabel(weekKey, weekOptions[index - 1])}
                  {weekKey === currentWeekKey ? ' (이번 주)' : ''}
                </option>
              ))}
            </select>
            <select
              value={recordDate}
              onChange={(event) => setManualRecordDate(event.target.value)}
              aria-label="드롭 날짜"
              title="드롭 날짜"
              className={RECORD_HEADER_SELECT}
            >
              {recordDateOptions.map((dateStr) => (
                <option key={dateStr} value={dateStr}>
                  {dayWithWeekdayLabel(dateStr)}
                  {dateStr === todayKst ? ' 오늘' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(bossParties.length > 0 || onOpenBossParty) && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-gray-200/80 bg-gray-50/70 px-3 py-2 dark:border-gray-700 dark:bg-gray-900/40">
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
              내 파티 <span className="font-normal text-gray-400">(선택)</span>
            </span>
            {bossParties.length > 0 && (
              <select
                value={selectedPartyId}
                onChange={(event) => handleSelectFormParty(event.target.value)}
                aria-label="내 파티"
                className="min-w-[180px] flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none sm:flex-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
              >
                <option value="">파티 미선택</option>
                {renderFormPartyOptions()}
              </select>
            )}
            {selectedParty?.lootRule && (
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                분배 · {selectedParty.lootRule}
              </span>
            )}
            {renderDistributorSelect()}
            {onOpenBossParty && (
              <Button
                type="button"
                variant="outline"
                tone="blue"
                size="xs"
                icon={Users}
                iconSize={12}
                onClick={onOpenBossParty}
                className="ml-auto"
              >
                파티 등록하기
              </Button>
            )}
            {addAdjustable.length > 0 ? (
              <div className="basis-full">
                <PartyShareWeightEditor
                  seller={addSeller}
                  members={addAdjustable}
                  overrides={weightOverrides}
                  onChange={setWeightOverrides}
                  avatarOf={formPartyAvatarOf}
                />
              </div>
            ) : (
              // 분배 배율을 쓰지 않을 때(분배 제외·파티 인원을 바꿈)도 파티원은 보여 준다
              selectedParty &&
              selectedParty.members.length > 0 && (
                <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1.5">
                  {selectedParty.members.map((member, index) => (
                    <span
                      key={`${member.name}-${index}`}
                      className="inline-flex items-center gap-1.5 text-[11px] text-gray-600 dark:text-gray-300"
                    >
                      <CharacterFace
                        avatarUrl={formPartyAvatarOf(member.name)}
                        iconSize={14}
                        className="h-8 w-8 rounded-lg"
                      />
                      <span className="max-w-28 truncate" title={member.name}>
                        {member.name}
                      </span>
                    </span>
                  ))}
                </div>
              )
            )}
          </div>
        )}

        {/* 넓은 창(2xl, 1536px 이상)에서는 4칸: 캐릭터·아이템·판매 금액 / 파티 인원·수수료·메모 / 실수령액·단추 */}
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
          <div className="contents">
            <div className="space-y-1.5">
              <span className={FORM_LABEL}>획득 캐릭터</span>
              <CharacterSelect
                characters={characters}
                selectedId={resolvedCharId}
                onChange={setCharId}
                size="sm"
                align="left"
                widthClassName="w-full"
              />
            </div>
            <div className="space-y-1.5">
              <span className={FORM_LABEL}>드롭 아이템</span>
              <DropItemCombobox
                items={items}
                selectedItemId={resolvedItemId}
                onSelect={handleSelectDropItem}
                size="md"
              />
            </div>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className={FORM_LABEL}>판매 금액 (메소)</span>
              <Checkbox
                checked={syncItemPrice}
                onChange={setSyncItemPrice}
                label="판매 금액을 현재 시세로 등록"
              />
            </div>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={salePriceInput}
                onChange={(event) => {
                  setIsCustomSalePrice(true)
                  setSalePriceInput(formatMesoInput(event.target.value))
                }}
                placeholder="판매 금액"
                aria-label="판매 금액"
                className={`${FORM_FIELD} text-base font-bold tabular-nums`}
              />
              <KoreanAmountHint value={salePriceInput} />
            </div>
          </div>

          <div className="contents">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={FORM_LABEL}>파티 인원</span>
                {partySize > 1 && (
                  <span className="flex items-center gap-3">
                    <Checkbox
                      checked={receiveShare}
                      onChange={changeReceiveShare}
                      label="분배 받음"
                    />
                    <Checkbox
                      checked={splitExcluded}
                      onChange={changeSplitExcluded}
                      label="분배 제외(독식)"
                    />
                  </span>
                )}
              </div>
              <select
                value={partySize}
                onChange={(event) => setPartySize(Number(event.target.value))}
                aria-label="파티 인원"
                className={FORM_FIELD}
              >
                {Array.from({ length: 6 }, (_, index) => index + 1).map((size) => (
                  <option key={size} value={size}>
                    {size}인{size === 1 ? ' (솔로)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <span className={FORM_LABEL}>경매장 수수료</span>
              <div
                role="group"
                aria-label="판매 수수료율"
                className="grid grid-cols-2 gap-1 rounded-lg border border-gray-300 bg-gray-50 p-1 dark:border-gray-600 dark:bg-gray-700/60"
              >
                {FEE_RATE_OPTIONS.map((option) => {
                  const active = saleFeeRate === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSaleFeeRate(option.value)}
                      className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                        active
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-gray-500 hover:bg-white dark:text-gray-300 dark:hover:bg-gray-600'
                      }`}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <label className="block space-y-1.5 md:col-span-2">
            <span className={FORM_LABEL}>메모 (선택)</span>
            <input
              type="text"
              value={dropMemo}
              onChange={(event) => setDropMemo(event.target.value)}
              placeholder="파티원 닉네임, 분배 메모 등 입력"
              aria-label="드롭 메모"
              className={FORM_FIELD}
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3 dark:border-emerald-800/50 dark:bg-emerald-950/20">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                {partySize > 1 && splitExcluded
                  ? `${partySize}인 · 분배 제외(독식) 실수령액`
                  : isReceiving
                    ? `${partySize}인 · 분배 수령액 (${formatSharePercent(addShare.sellerRatio)})`
                    : addShare.usesCustomWeights
                      ? `내 몫 (${formatSharePercent(addShare.sellerRatio)})`
                      : partySize === 1
                        ? '1인 기준 실수령액'
                        : `${partySize}인 분배 (1인당) 실수령액`}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                {rawSalePrice > 0
                  ? `수수료 ${Math.round(Number(saleFeeRate) * 100)}% (-${formatMeso(saleFee)}) 차감`
                  : '판매 금액을 입력하면 수수료를 뺀 금액을 계산합니다'}
              </p>
              {addReceivedShare && addReceivedShare.receivedSendAmount > 0 && (
                <p className="mt-1 text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-300">
                  1:1 교환액 {addReceivedShare.receivedSendAmount.toLocaleString()}
                </p>
              )}
              {partySize > 1 && tradeSendAmount > 0 ? (
                <button
                  type="button"
                  onClick={copyTradeAmount}
                  className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-50 dark:border-blue-800 dark:bg-gray-800 dark:text-blue-300 dark:hover:bg-blue-900/40"
                  title="5% 수수료를 역산하여 파티원에게 보낼 1:1 교환 메소 금액을 복사합니다"
                >
                  {copiedTradeAmount ? (
                    <Check size={12} className="text-emerald-500" />
                  ) : (
                    <Copy size={12} />
                  )}
                  1:1 교환액 {formatMeso(tradeSendAmount)} 복사
                </button>
              ) : (
                addShare.usesCustomWeights &&
                addShare.sendAmount === 0 &&
                addShare.memberShares.length > 0 &&
                rawSalePrice > 0 &&
                renderMemberShareCopies('add', addShare.memberShares)
              )}
            </div>
            <p className="text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-300">
              {formatMeso(appliedUnitPrice)}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:col-span-2 2xl:self-center">
            <Button
              size="lg"
              weight="bold"
              icon={Plus}
              iconSize={15}
              onClick={() => void handleAdd()}
              // 판매 금액이 없으면 수익이 0이라 결산에서 빠진다 — 수익 없이 남기려면 보관함 등록을 쓴다
              disabled={
                characters.length === 0 ||
                !resolvedItemId ||
                rawSalePrice <= 0 ||
                isMyShareExcluded ||
                isAdding
              }
              className="h-11"
            >
              {saleQuantity > 1 ? `수익 등록 · ${saleQuantity}개` : '수익 등록'}
            </Button>
            <Button
              variant="outline"
              tone="amber"
              size="lg"
              weight="bold"
              icon={Archive}
              iconSize={14}
              onClick={() => void handleAddToStorage()}
              disabled={characters.length === 0 || !resolvedItemId || isReceiving || isAdding}
              className="h-11"
              title="판매하지 않고 보관·사용할 아이템: 드롭 기록에는 남기고 수익에는 넣지 않습니다"
            >
              {saleQuantity > 1 ? `보관함 등록 · ${saleQuantity}개` : '보관함 등록'}
            </Button>
          </div>
        </div>
      </div>

      {/* 기록 보기: 획득 내역 · 수익 내역 · 정산 내역 · 드롭 보관함 · 아이템 요약 */}
      <div className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 p-3 dark:border-gray-700/70">
          <div
            role="tablist"
            aria-label="드롭 기록 탭"
            className="inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900/50"
          >
            {(
              [
                ['acquisitions', '획득 내역', acquisitionDetails.length],
                ['records', '수익 내역', filteredDetails.length],
                ['settlements', '정산 내역', pendingSettlements.length],
                ['storage', '드롭 보관함', storage.length],
                ['summary', '아이템 요약', `${itemSummaries.length}종`]
              ] as const
            ).map(([value, label, count]) => {
              const active = tab === value
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white'
                      : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  {label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active
                        ? value === 'storage' || value === 'settlements'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                        : 'bg-gray-200 text-gray-500 dark:bg-gray-800 dark:text-gray-400'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>
          {(tab === 'records' || tab === 'acquisitions' || tab === 'settlements') && (
            <div className="flex flex-wrap items-center gap-2">
              <FilterTabs
                size="sm"
                options={GROUPING_OPTIONS}
                value={grouping}
                onChange={changeGrouping}
                aria-label="드롭 목록 묶기"
              />
              {tab === 'settlements' && (
                <FilterTabs
                  size="sm"
                  options={SETTLEMENT_FILTER_OPTIONS}
                  value={settlementFilter}
                  onChange={setSettlementFilter}
                  aria-label="정산 내역 거르기"
                />
              )}
              {tab === 'acquisitions' && (
                <FilterTabs
                  size="sm"
                  options={ACQUISITION_FILTER_OPTIONS}
                  value={acquisitionFilter}
                  onChange={setAcquisitionFilter}
                  aria-label="획득 내역 거르기"
                />
              )}
              {tab !== 'settlements' && (
                <select
                  value={sort}
                  onChange={(event) => changeSort(event.target.value as DropDetailSort)}
                  aria-label="드롭 목록 정렬"
                  className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        <div className="p-3">
          {tab === 'records' && (
            <div className="space-y-3">
              {itemFilterChip}
              {filteredDetails.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 py-10 text-center dark:border-gray-700">
                  <Package size={28} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    {itemFilter
                      ? `이 기간에는 ${itemFilter.name} 수익 기록이 없습니다.`
                      : view === 'week'
                        ? '선택한 주차에 등록된 드롭 아이템이 없습니다.'
                        : view === 'month'
                          ? '선택한 월간에 드롭 기록이 없습니다.'
                          : '전체 기간에 드롭 기록이 없습니다.'}
                  </p>
                </div>
              ) : grouping === 'flat' ? (
                <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white/70 dark:border-gray-700 dark:bg-gray-900/30">
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700/70">
                    {visibleFlatDetails.map((detail) => renderDetailRow(detail, true))}
                  </ul>
                  {flatDetails.length > FLAT_PREVIEW_COUNT && (
                    <button
                      type="button"
                      onClick={() => setShowAllFlat((current) => !current)}
                      className="w-full border-t border-gray-100 px-3 py-2 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-50/60 dark:border-gray-700/70 dark:text-blue-300 dark:hover:bg-blue-950/20"
                    >
                      {showAllFlat
                        ? '접기'
                        : `더 보기 (+${flatDetails.length - FLAT_PREVIEW_COUNT})`}
                    </button>
                  )}
                </section>
              ) : (
                activeGroups.map((group) =>
                  renderCharacterGroup({
                    characterId: group.characterId,
                    characterName: group.characterName,
                    recordedWorld: group.details[0]?.worldName,
                    summary: (
                      <>
                        <span className="truncate text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                          {formatMeso(group.total)}
                        </span>
                        <span className="w-[44px] rounded-full bg-gray-200/80 py-0.5 text-center text-[11px] font-semibold tabular-nums text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                          {totalAmount > 0 ? Math.round((group.total / totalAmount) * 100) : 0}%
                        </span>
                      </>
                    ),
                    rowCount: group.details.length,
                    renderRows: (limit) =>
                      group.details.slice(0, limit).map((detail) => renderDetailRow(detail, false))
                  })
                )
              )}
            </div>
          )}

          {tab === 'acquisitions' && (
            <section aria-label="획득 내역" className="space-y-3">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                보관·사용·판매와 상관없이 이 기간에 얻은 아이템입니다. 지난 주에 얻어 이번 주에 판
                아이템은 얻은 주에 “판매됨”으로 보입니다.
              </p>
              {itemFilterChip}
              {sortedAcquisitions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 py-10 text-center dark:border-gray-700">
                  <Package size={28} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    {acquisitionFilter !== 'all'
                      ? `이 기간에 ${ACQUISITION_FILTER_OPTIONS.find(({ value }) => value === acquisitionFilter)?.label}한 아이템이 없습니다.`
                      : itemFilter
                        ? `이 기간에는 ${itemFilter.name}을(를) 얻은 기록이 없습니다.`
                        : '이 기간에 얻은 아이템이 없습니다.'}
                  </p>
                </div>
              ) : grouping === 'character' ? (
                buildCharacterDropDetailGroups(sortedAcquisitions, sort, acquisitionAmountOf).map(
                  (group) =>
                    renderCharacterGroup({
                      characterId: group.characterId,
                      characterName: group.characterName,
                      recordedWorld: group.details[0]?.worldName,
                      summary: group.total > 0 && (
                        <span className="truncate text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-300">
                          {formatMeso(group.total)}
                        </span>
                      ),
                      rowCount: group.details.length,
                      renderRows: (limit) =>
                        group.details
                          .slice(0, limit)
                          .map((detail) => renderAcquisitionRow(detail, false))
                    })
                )
              ) : (
                <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white/70 dark:border-gray-700 dark:bg-gray-900/30">
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700/70">
                    {visibleAcquisitions.map((detail) => renderAcquisitionRow(detail, true))}
                  </ul>
                  {sortedAcquisitions.length > FLAT_PREVIEW_COUNT && (
                    <button
                      type="button"
                      onClick={() => setShowAllAcquisitions((current) => !current)}
                      className="w-full border-t border-gray-100 px-3 py-2 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-50/60 dark:border-gray-700/70 dark:text-blue-300 dark:hover:bg-blue-950/20"
                    >
                      {showAllAcquisitions
                        ? '접기'
                        : `더 보기 (+${sortedAcquisitions.length - FLAT_PREVIEW_COUNT})`}
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {tab === 'storage' && <DropStoragePanel onSold={() => setTab('records')} />}

          {tab === 'settlements' && (
            <section aria-label="정산 내역" className="space-y-3">
              {itemFilterChip}
              <DropSettlementPanel
                key={settlementFilter}
                entries={visibleSettlements}
                items={items}
                emptyMessage={
                  settlementFilter === 'pending'
                    ? '미정산 내역이 없습니다.'
                    : '이 기간에 정산을 마친 내역이 없습니다.'
                }
                resolveWorld={resolve}
                renderGroup={grouping === 'character' ? renderCharacterGroup : undefined}
                onToggleMember={toggleSettlementMember}
                onToggleAll={setAllSettlementMembers}
              />
            </section>
          )}

          {tab === 'summary' && (
            /* 아이템 요약: 보고 있는 기간의 아이템 종류별 개수·합계 (누르면 수익 내역을 그 아이템만 보이게 거른다) */
            <section aria-label="아이템 요약">
              <div className="flex items-center justify-between gap-3 pb-2">
                <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300">
                  아이템 요약
                  <span className="truncate font-medium text-gray-400 dark:text-gray-500">
                    ·{' '}
                    {view === 'week'
                      ? weekLabel(selectedWeekKey)
                      : view === 'month'
                        ? monthLabelFull(selectedMonthKey)
                        : '전체 기간'}
                  </span>
                </p>
                <p className="shrink-0 text-[11px] font-semibold tabular-nums text-gray-500 dark:text-gray-400">
                  {itemSummaries.length}종 · {summaryItemCount}개 · {formatMeso(summaryAmount)}
                </p>
              </div>
              {itemSummaries.length > 0 ? (
                <div>
                  <div
                    className={`${SUMMARY_GRID} px-2 pb-1 text-[11px] font-medium text-gray-400 dark:text-gray-500`}
                  >
                    <span>아이템</span>
                    <span className="text-right">개수</span>
                    <span className="text-right">합계</span>
                    <span className="text-right">최근 획득</span>
                  </div>
                  <ul className="space-y-1">
                    {visibleSummaries.map((summary) => {
                      const selected = itemFilter?.itemId === summary.itemId
                      const imageUrl =
                        items.find((candidate) => candidate.id === summary.itemId)?.iconUrl ??
                        getDropImage(summary.name)
                      return (
                        <li key={summary.itemId}>
                          <button
                            type="button"
                            onClick={() => toggleItemFilter(summary)}
                            aria-pressed={selected}
                            title={selected ? '거르기 해제' : '이 아이템만 수익 내역에 보기'}
                            className={`${SUMMARY_GRID} w-full rounded-xl border px-2 py-1.5 text-left transition ${
                              selected
                                ? 'border-blue-300 bg-blue-100/70 dark:border-blue-500/60 dark:bg-blue-900/30'
                                : 'border-gray-100 bg-gray-50/80 hover:border-blue-200 hover:bg-white dark:border-gray-700/60 dark:bg-gray-900/40 dark:hover:border-blue-800 dark:hover:bg-gray-900/70'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
                                {imageUrl ? (
                                  <img
                                    src={imageUrl}
                                    alt=""
                                    className="h-full w-full object-contain p-0.5"
                                  />
                                ) : (
                                  <Package size={13} className="text-gray-400" />
                                )}
                              </span>
                              <span
                                className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100"
                                title={summary.name}
                              >
                                {summary.name}
                              </span>
                              {summary.storedQty > 0 && (
                                <Badge variant="soft" tone="slate" size="sm" className="shrink-0">
                                  보관 {summary.storedQty}
                                </Badge>
                              )}
                            </span>
                            <span className="text-right text-xs tabular-nums text-gray-600 dark:text-gray-300">
                              {summary.qty > 0 ? `${summary.qty}개` : '–'}
                            </span>
                            <span className="text-right text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-300">
                              {summary.total > 0 ? formatMeso(summary.total) : '–'}
                            </span>
                            <span className="text-right text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
                              {summary.lastAcquiredAt
                                ? shortDateLabel(summary.lastAcquiredAt)
                                : '–'}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {itemSummaries.length > SUMMARY_PREVIEW_COUNT &&
                    selectedSummaryIndex < SUMMARY_PREVIEW_COUNT && (
                      <button
                        type="button"
                        onClick={() => setShowAllSummaries((current) => !current)}
                        className="mt-2 w-full rounded-lg py-1 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-100/60 dark:text-blue-300 dark:hover:bg-blue-950/30"
                      >
                        {showAllSummaries
                          ? '접기'
                          : `나머지 ${itemSummaries.length - SUMMARY_PREVIEW_COUNT}종 더 보기`}
                      </button>
                    )}
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-gray-500 dark:text-gray-400">
                  이 기간에 드롭 기록이 없습니다.
                </p>
              )}
            </section>
          )}
        </div>
      </div>

      {(() => {
        const activeIndex =
          ocrDraft && ocrDraft.rows.length > 0
            ? ocrDraft.rows[ocrDraft.selectedIndex]
              ? ocrDraft.selectedIndex
              : 0
            : 0
        const activeRow = ocrDraft && ocrDraft.rows.length > 0 ? ocrDraft.rows[activeIndex] : null
        const activeResolved: DropItemMatchResult = activeRow
          ? resolveAllowedDropItem(
              activeRow.baseItemName ?? activeRow.itemName,
              items,
              ocrDraft?.selectedCandidates?.[activeIndex]
            )
          : { allowed: false }
        const activeAllowed = activeResolved.allowed
        return (
          <OcrCaptureModal
            open={ocrOpen}
            title="경매장 스샷 입력"
            examplePreset="auction"
            busy={ocrBusy}
            previewBlob={ocrDraft?.previewBlob ?? null}
            statusTone={
              ocrDraft?.error
                ? 'error'
                : ocrDraft && (ocrDraft.rows.length === 0 || !activeAllowed)
                  ? 'warning'
                  : 'info'
            }
            statusMessage={
              ocrDraft?.error
                ? ocrDraft.error
                : ocrDraft && ocrDraft.rows.length === 0
                  ? '경매장 거래 내역을 찾지 못했습니다.'
                  : activeRow && !activeAllowed
                    ? '빠른 등록·직접 등록 목록에 없는 아이템입니다.'
                    : ocrDraft
                      ? '경매장 정산 인식'
                      : undefined
            }
            fields={activeRow ? buildDropOcrFields(activeRow, activeResolved) : undefined}
            itemChoices={
              activeRow &&
              activeResolved.allowed &&
              activeResolved.candidates &&
              activeResolved.candidates.length > 1
                ? {
                    label: '레벨',
                    options: activeResolved.candidates.map((candidate) => ({
                      id: candidate.id,
                      label: candidate.levelLabel,
                      active: candidate.id === activeResolved.id,
                      onSelect: () =>
                        setOcrDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                selectedCandidates: {
                                  ...prev.selectedCandidates,
                                  [activeIndex]: candidate.name
                                }
                              }
                            : null
                        )
                    }))
                  }
                : undefined
            }
            choices={
              ocrDraft && ocrDraft.rows.length > 1
                ? ocrDraft.rows.map((row, index) => {
                    const rowResolved = resolveAllowedDropItem(
                      row.baseItemName ?? row.itemName,
                      items,
                      ocrDraft.selectedCandidates?.[index]
                    )
                    const rowHasEnhancement =
                      row.scrollUpgrade !== undefined || row.starforce !== undefined
                    const displayName =
                      rowResolved.allowed && !rowResolved.mappedFrom && !rowHasEnhancement
                        ? rowResolved.name
                        : row.itemName
                    return {
                      id: `${row.itemName}-${index}`,
                      label: `${displayName}${row.totalPrice ? ` (${formatMeso(row.totalPrice)})` : ''}${rowResolved.allowed ? '' : ' · 미등록'}`,
                      active: index === activeIndex,
                      onSelect: () =>
                        setOcrDraft((prev) => (prev ? { ...prev, selectedIndex: index } : null)),
                      checked: Boolean(ocrDraft.checked?.[index]),
                      checkDisabled:
                        dropSaleFromRow(row, ocrDraft.selectedCandidates?.[index]) === null,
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
              label: `선택한 ${dropOcrCheckedCount}건 수익 등록`,
              disabled:
                dropOcrCheckedCount === 0 || isAdding || !resolvedCharId || isMyShareExcluded,
              onRun: () => void registerDropOcrRows(),
              target: (
                <>
                  <span className="truncate text-xs font-semibold text-gray-600 dark:text-gray-300">
                    {resolvedCharName}
                    {partySize > 1 ? ` · ${partySize}인` : ''}
                  </span>
                  {bossParties.length > 0 && (
                    <select
                      value={selectedPartyId}
                      onChange={(event) => handleSelectFormParty(event.target.value)}
                      aria-label="등록할 파티"
                      data-ocr-bulk-party
                      className="max-w-[220px] min-w-0 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                    >
                      <option value="">파티 미선택</option>
                      {renderFormPartyOptions()}
                    </select>
                  )}
                  {isReceiving && (
                    <span className="shrink-0 text-xs font-semibold text-gray-600 dark:text-gray-300">
                      분배 받음
                    </span>
                  )}
                  {renderDistributorSelect()}
                  <label className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300">
                    수수료
                    <select
                      value={saleFeeRate}
                      onChange={(event) => setSaleFeeRate(event.target.value as FeeRateString)}
                      aria-label="경매장 수수료"
                      data-ocr-bulk-fee
                      className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-800 focus:ring-2 focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
                    >
                      {FEE_RATE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )
            }}
            rawText={ocrDraft?.rawText}
            canApply={activeAllowed}
            onImageBlob={handleDropOcrBlob}
            onReset={resetDropOcr}
            onApply={applyDropOcrDraft}
            onClose={() => {
              resetDropOcr()
              setOcrOpen(false)
            }}
          />
        )
      })()}
    </div>
  )
}
