import React, { useEffect, useMemo, useState } from 'react'
import { usePotionSessionStore } from '../../stores/potionSessionStore'
import { useShallow } from 'zustand/react/shallow'
import { useCharacterStore } from '../../stores/characterStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { formatMeso, formatMesoFull } from '../../utils/incomeCalculator'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import RowActions from '../Common/RowActions'
import CharacterWorldTag from '../Common/CharacterWorldTag'
import PotionSessionEditModal from './PotionSessionEditModal'
import SolErdaPriceChartCard from './SolErdaPriceChartCard'
import { ModeStack, SessionFormSection, UnitInput } from './SessionFormParts'
import type { PotionSessionEntry } from '@shared/types'
import { formatMesoInput, parseMesoInput, convertToTotalMeso } from '../../utils/koreanNumber'
import {
  formatDuration,
  fromDateWithRegisterTime,
  getMonthKey,
  groupByDate,
  monthLabel,
  toDateInputValue
} from '../../utils/dateInput'
import {
  ScrollText,
  Plus,
  ChevronLeft,
  ChevronRight,
  Gem,
  Clock,
  Camera,
  PictureInPicture2
} from 'lucide-react'
import { pipApi } from '../../services/bridge'
import { useMonthNavigation } from '../../hooks/useMonthNavigation'
import { useWorldScope } from '../../hooks/useWorldScope'
import { scopeCharacters, scopeRecords } from '../../utils/worldScope'
import { useFreshIds } from '../../hooks/useFreshIds'
import PageHeader from '../Common/PageHeader'
import { HeaderToolbar, HeaderToolButton } from '../Common/HeaderToolbar'
import { OcrCaptureModal, OcrOpenButton, type OcrBannerField } from '../Common/OcrCaptureTrigger'
import ResetInputsButton from '../Common/ResetInputsButton'
import { runOcrOnBlob } from '../../utils/ocr/recognizeWithPreprocess'
import { useHuntingOcrDraft } from '../../hooks/useHuntingOcrDraft'
import { useLatestRequest } from '../../hooks/useLatestRequest'
import {
  filterSolErdaFragmentRows,
  parseAuctionOcr,
  pickAuctionUnitPrice,
  type ParsedAuctionRow
} from '../../utils/ocr/parseAuction'
import { reportPersistError } from '../../utils/errorReporting'
import { notifySuccess, notifyUndoable, useNoticeStore } from '../../stores/noticeStore'
import CharacterSelect, {
  ALL_CHARACTERS_ID,
  UNASSIGNED_CHARACTER_ID
} from '../Common/CharacterSelect'
import { Button, FilterTabs, IconButton, type FilterTabOption } from '../../design-system'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

/** 솔 에르다 조각 입력란 최대값 (DB 범위 및 비정상 입력 방지) */
const MAX_SOL_ERDA_COUNT = 999_999

function clampSolErdaInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return ''
  return String(Math.min(Number(digits), MAX_SOL_ERDA_COUNT))
}

/** 소형 재물 획득의 비약(소재) 1개 = 30분 */
const UNIT30_MINUTES = 30

/** 소형 재물 획득의 비약 1개(30분) 기준 환산 */
function perUnit30Amount(totalMinutes: number, amount: number): number {
  return totalMinutes > 0 ? Math.round((amount / totalMinutes) * UNIT30_MINUTES) : 0
}

type DurationMode = 'direct' | 'unit30'
type EntryMode = 'direct' | 'diff'
/** 캐릭터별 카드 보기: 이번 달 합계 또는 1소재(30분) 평균 */
type CharacterStatMode = 'total' | 'unit30'

const DURATION_MODE_OPTIONS: Array<FilterTabOption<DurationMode>> = [
  { value: 'direct', label: '직접 입력' },
  { value: 'unit30', label: '30분 단위' }
]

const ENTRY_MODE_OPTIONS: Array<FilterTabOption<EntryMode>> = [
  { value: 'direct', label: '직접 입력' },
  { value: 'diff', label: '사냥 전/후 계산' }
]

const CHARACTER_STAT_MODE_OPTIONS: Array<FilterTabOption<CharacterStatMode>> = [
  { value: 'total', label: '이번 달 합계' },
  { value: 'unit30', label: '1소재 평균' }
]

export default function PotionSession(): React.JSX.Element {
  const {
    entries: allEntries,
    addEntry,
    removeEntry
  } = usePotionSessionStore(
    useShallow((state) => ({
      entries: state.entries,
      addEntry: state.addEntry,
      removeEntry: state.removeEntry
    }))
  )
  // 월드 보기: 고른 월드의 기록과 캐릭터만 보이고, 새 기록도 그 월드 캐릭터 중에서 고른다
  // (캐릭터 이름은 다른 월드로 리프한 캐릭터의 예전 기록도 나오도록 모든 캐릭터에서 찾는다)
  const { world, resolve } = useWorldScope()
  const allCharacters = useCharacterStore((state) => state.characters)
  const characters = useMemo(() => scopeCharacters(allCharacters, world), [allCharacters, world])
  const entries = useMemo(
    () => scopeRecords(allEntries, world, resolve),
    [allEntries, world, resolve]
  )
  const solErdaFragmentPrice = useSettingsStore((s) => s.solErdaFragmentPrice)
  const solErdaFragmentPriceHistory = useSettingsStore((s) => s.solErdaFragmentPriceHistory)
  const setSolErdaFragmentPrice = useSettingsStore((s) => s.setSolErdaFragmentPrice)
  const removeSolErdaFragmentPriceHistory = useSettingsStore(
    (s) => s.removeSolErdaFragmentPriceHistory
  )
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  /** 편집 팝업으로 고치는 사냥 기록 */
  const [editingSession, setEditingSession] = useState<PotionSessionEntry | null>(null)
  /** 캐릭터별 보기 (ALL_CHARACTERS_ID = 전체, UNASSIGNED_CHARACTER_ID = 캐릭터 미지정) */
  const [pickedFilterCharacterId, setFilterCharacterId] = useState(ALL_CHARACTERS_ID)
  // 새 기록은 늘 캐릭터가 있으니, `캐릭터 미지정` 보기는 캐릭터 없이 남은 예전 기록이 있을 때만 둔다
  const showUnassignedFilter = entries.some((entry) => !entry.characterId)
  // 다른 월드를 고르거나 미지정 기록이 없어지면, 지금 목록에 없는 보기는 전체 캐릭터로 돌아간다
  const filterCharacterId =
    pickedFilterCharacterId === ALL_CHARACTERS_ID ||
    (pickedFilterCharacterId === UNASSIGNED_CHARACTER_ID && showUnassignedFilter) ||
    characters.some((character) => character.id === pickedFilterCharacterId)
      ? pickedFilterCharacterId
      : ALL_CHARACTERS_ID
  const [characterStatMode, setCharacterStatMode] = useState<CharacterStatMode>('total')

  // ── 솔 에르다 시세 설정 ──────────────────────────────
  const [priceInput, setPriceInput] = useState('')
  const [priceEditing, setPriceEditing] = useState(false)
  const [isSavingPrice, setIsSavingPrice] = useState(false)

  useEffect(() => {
    if (!priceEditing) {
      setPriceInput(solErdaFragmentPrice > 0 ? solErdaFragmentPrice.toLocaleString() : '')
    }
  }, [solErdaFragmentPrice, priceEditing])

  const parsedPriceInput = parseMesoInput(priceInput)
  const canRegisterPrice = !isSavingPrice && parsedPriceInput !== solErdaFragmentPrice

  async function handleSavePrice(): Promise<void> {
    if (!canRegisterPrice) return
    setIsSavingPrice(true)
    try {
      await setSolErdaFragmentPrice(parsedPriceInput)
      setPriceEditing(false)
      notifySuccess(
        parsedPriceInput > 0
          ? `솔 에르다 조각 시세 등록 · ${formatMeso(parsedPriceInput)}`
          : '솔 에르다 조각 시세 초기화'
      )
    } catch (err) {
      reportPersistError(err)
    } finally {
      setIsSavingPrice(false)
    }
  }

  // ── 솔 에르다 조각 시세 스샷 OCR ──────────────────────────────
  const [priceOcrOpen, setPriceOcrOpen] = useState(false)
  const [priceOcrBusy, setPriceOcrBusy] = useState(false)
  const [priceOcrDraft, setPriceOcrDraft] = useState<{
    previewBlob: Blob | null
    rows: ParsedAuctionRow[]
    selectedIndex: number
    rawText?: string
    error?: string
  } | null>(null)
  // 창을 닫거나 초기화하면 진행 중인 인식 결과는 버린다
  const priceOcrRequest = useLatestRequest()

  function resetPriceOcr(): void {
    priceOcrRequest.cancel()
    setPriceOcrBusy(false)
    setPriceOcrDraft(null)
  }

  function openPriceOcrModal(): void {
    resetPriceOcr()
    setPriceOcrOpen(true)
  }

  function closePriceOcrModal(): void {
    resetPriceOcr()
    setPriceOcrOpen(false)
  }

  async function handlePriceOcrBlob(blob: Blob): Promise<void> {
    if (priceOcrBusy) return
    const requestId = priceOcrRequest.begin()
    setPriceOcrBusy(true)
    try {
      const ocrRes = await runOcrOnBlob(blob, { preset: 'auction' })
      if (!priceOcrRequest.isLatest(requestId)) return
      if (!ocrRes.ok) {
        setPriceOcrDraft({
          previewBlob: blob,
          rows: [],
          selectedIndex: 0,
          error: ocrRes.message
        })
        return
      }

      // 시세 스샷은 솔 에르다 조각 줄만 쓴다 (다른 아이템 가격으로 시세를 바꾸지 않는다)
      let rows = filterSolErdaFragmentRows(parseAuctionOcr(ocrRes.lines, ['솔 에르다 조각']))
      let rawText = ocrRes.text

      if (rows.length === 0) {
        const fallbackRes = await runOcrOnBlob(blob, { preset: 'standard' })
        if (fallbackRes.ok) {
          const fallbackRows = filterSolErdaFragmentRows(
            parseAuctionOcr(fallbackRes.lines, ['솔 에르다 조각'])
          )
          if (fallbackRows.length > 0) {
            rows = fallbackRows
            rawText = fallbackRes.text
          }
        }
      }

      if (!priceOcrRequest.isLatest(requestId)) return
      setPriceOcrDraft({
        previewBlob: blob,
        rows,
        selectedIndex: 0,
        rawText
      })
    } catch (err) {
      if (!priceOcrRequest.isLatest(requestId)) return
      setPriceOcrDraft({
        previewBlob: blob,
        rows: [],
        selectedIndex: 0,
        error: userErrorMessage(err, '이미지를 인식하지 못했습니다.')
      })
    } finally {
      if (priceOcrRequest.isLatest(requestId)) setPriceOcrBusy(false)
    }
  }

  function buildSolErdaPriceOcrFields(row: ParsedAuctionRow): OcrBannerField[] {
    const fields: OcrBannerField[] = []
    if (row.itemName && row.itemName !== '인식된 아이템') {
      fields.push({
        label: '아이템',
        value: row.itemName + (row.nameCorrected ? ' (사전 보정)' : '')
      })
    }
    fields.push({
      label: '기존 시세',
      value: solErdaFragmentPrice > 0 ? formatMeso(solErdaFragmentPrice) : '미설정'
    })
    const unitPrice = pickAuctionUnitPrice(row)
    if (unitPrice !== undefined) {
      fields.push({
        label: '갱신 시세 (개당)',
        value: formatMeso(unitPrice),
        tone: 'amber'
      })
    }
    if (row.quantity > 1) {
      fields.push({ label: '수량', value: `${row.quantity}개` })
    }
    if (row.priceCrossChecked) {
      fields.push({ label: '', value: '✓ 검산 일치', tone: 'emerald' })
    }
    return fields
  }

  async function applySolErdaPriceOcrDraft(): Promise<void> {
    if (!priceOcrDraft || priceOcrDraft.rows.length === 0) return
    const activeRow = priceOcrDraft.rows[priceOcrDraft.selectedIndex] ?? priceOcrDraft.rows[0]
    const unitPrice = activeRow ? pickAuctionUnitPrice(activeRow) : undefined
    if (unitPrice === undefined) return

    const currentPrice = useSettingsStore.getState().solErdaFragmentPrice
    if (currentPrice === unitPrice) {
      setPriceOcrOpen(false)
      setPriceOcrDraft(null)
      notifySuccess('기존 시세와 동일합니다')
      return
    }

    try {
      await setSolErdaFragmentPrice(unitPrice)
      setPriceEditing(false)
      setPriceOcrOpen(false)
      setPriceOcrDraft(null)

      const afterState = useSettingsStore.getState()
      const afterLen = afterState.solErdaFragmentPriceHistory.length
      const afterLastDate = afterState.solErdaFragmentPriceHistory.at(-1)?.date

      useNoticeStore
        .getState()
        .pushNotice(`솔 에르다 조각 시세 갱신 · ${formatMeso(unitPrice)}`, 'success', {
          label: '되돌리기',
          run: async () => {
            const cur = useSettingsStore.getState()
            if (
              cur.solErdaFragmentPrice !== unitPrice ||
              cur.solErdaFragmentPriceHistory.length !== afterLen ||
              cur.solErdaFragmentPriceHistory.at(-1)?.date !== afterLastDate ||
              afterLen === 0
            ) {
              useNoticeStore
                .getState()
                .pushNotice('이미 다른 변경이 있어 되돌릴 수 없습니다', 'error')
              return
            }
            try {
              await cur.removeSolErdaFragmentPriceHistory(afterLen - 1)
              setPriceEditing(false)
            } catch (err) {
              reportPersistError(err)
            }
          }
        })
    } catch (err) {
      reportPersistError(err)
    }
  }

  // ── 새 기록 입력 상태 ──────────────────────────────
  const [newDurationMode, setNewDurationMode] = useState<DurationMode>('direct')
  const [newDurationHours, setNewDurationHours] = useState('0')
  const [newDurationMins, setNewDurationMins] = useState('30')
  const [newUnit30Count, setNewUnit30Count] = useState('1')

  const [newEntryMode, setNewEntryMode] = useState<EntryMode>('direct')
  const [newMeso, setNewMeso] = useState('')
  const [newSolErda, setNewSolErda] = useState('')
  const [newMesoBefore, setNewMesoBefore] = useState('')
  const [newMesoAfter, setNewMesoAfter] = useState('')
  const [newSolErdaBefore, setNewSolErdaBefore] = useState('')
  const [newSolErdaAfter, setNewSolErdaAfter] = useState('')

  const [newDate, setNewDate] = useState(() => toDateInputValue(new Date().toISOString()))
  const [newCharacterId, setNewCharacterId] = useState('')
  // 고른 캐릭터가 없으면(처음·지운 캐릭터) 대표 캐릭터(목록 맨 위)로 기록한다
  const selectedCharacterId = characters.some((character) => character.id === newCharacterId)
    ? newCharacterId
    : (characters[0]?.id ?? '')
  const [newMemo, setNewMemo] = useState('')

  const durationMinutes =
    newDurationMode === 'unit30'
      ? (parseInt(newUnit30Count || '0', 10) || 0) * UNIT30_MINUTES
      : (parseInt(newDurationHours || '0', 10) || 0) * 60 +
        (parseInt(newDurationMins || '0', 10) || 0)

  const parsedMesoBefore = parseMesoInput(newMesoBefore)
  const parsedMesoAfter = parseMesoInput(newMesoAfter)
  const parsedSolErdaBefore = newSolErdaBefore ? parseInt(newSolErdaBefore, 10) : 0
  const parsedSolErdaAfter = newSolErdaAfter ? parseInt(newSolErdaAfter, 10) : 0
  const mesoDiffNegative =
    newMesoBefore !== '' && newMesoAfter !== '' && parsedMesoAfter < parsedMesoBefore
  const solErdaDiffNegative =
    newSolErdaBefore !== '' && newSolErdaAfter !== '' && parsedSolErdaAfter < parsedSolErdaBefore

  const finalMeso =
    newEntryMode === 'direct'
      ? parseMesoInput(newMeso)
      : Math.max(0, parsedMesoAfter - parsedMesoBefore)
  const finalSolErda =
    newEntryMode === 'direct'
      ? newSolErda
        ? parseInt(newSolErda, 10)
        : 0
      : Math.max(0, parsedSolErdaAfter - parsedSolErdaBefore)

  const [isAdding, setIsAdding] = useState(false)
  const canSubmit = durationMinutes > 0 && (finalMeso > 0 || finalSolErda > 0) && !isAdding
  // 사냥 스샷(보유 메소·조각) 인식 → 입력란 채우기 (사냥 위젯과 같은 훅)
  const huntingOcr = useHuntingOcrDraft({
    mode: newEntryMode,
    meso: newMeso,
    setMeso: setNewMeso,
    solErda: newSolErda,
    setSolErda: setNewSolErda,
    mesoBefore: newMesoBefore,
    setMesoBefore: setNewMesoBefore,
    mesoAfter: newMesoAfter,
    setMesoAfter: setNewMesoAfter,
    solErdaBefore: newSolErdaBefore,
    setSolErdaBefore: setNewSolErdaBefore,
    solErdaAfter: newSolErdaAfter,
    setSolErdaAfter: setNewSolErdaAfter,
    clampFragments: clampSolErdaInput
  })

  async function handleAdd(): Promise<void> {
    if (!canSubmit) return
    setIsAdding(true)
    try {
      await addEntry(
        durationMinutes,
        finalMeso,
        finalSolErda,
        selectedCharacterId || undefined,
        newMemo.trim() || undefined,
        fromDateWithRegisterTime(newDate)
      )
    } catch (err) {
      // 저장하지 못했으면 알리고 입력값은 그대로 둔다 (다시 누를 수 있게)
      reportPersistError(err)
      return
    } finally {
      setIsAdding(false)
    }
    notifySuccess(
      `사냥 기록 추가 · ${formatDuration(durationMinutes)} · ${formatMeso(
        convertToTotalMeso(finalMeso, finalSolErda, solErdaFragmentPrice)
      )}`
    )
    setNewMeso('')
    setNewSolErda('')
    setNewMesoBefore('')
    setNewMesoAfter('')
    setNewSolErdaBefore('')
    setNewSolErdaAfter('')
    setNewMemo('')
  }

  /** 새 사냥 기록 입력란을 처음 값으로 */
  function resetNewSessionInputs(): void {
    setNewDurationMode('direct')
    setNewDurationHours('0')
    setNewDurationMins('30')
    setNewUnit30Count('1')
    setNewEntryMode('direct')
    setNewMeso('')
    setNewSolErda('')
    setNewMesoBefore('')
    setNewMesoAfter('')
    setNewSolErdaBefore('')
    setNewSolErdaAfter('')
    setNewDate(toDateInputValue(new Date().toISOString()))
    setNewCharacterId('')
    setNewMemo('')
  }

  async function handleRemove(id: string): Promise<void> {
    const entry = entries.find((candidate) => candidate.id === id)
    try {
      const { captureUndoSnapshot, restoreUndoSnapshot } = usePotionSessionStore.getState()
      const before = captureUndoSnapshot()
      await removeEntry(id)
      const after = captureUndoSnapshot()
      if (entry) {
        notifyUndoable(
          `사냥 기록 삭제 · ${formatDuration(entry.durationMinutes)} · ${formatMeso(
            convertToTotalMeso(entry.mesoEarned, entry.solErdaFragmentCount, solErdaFragmentPrice)
          )}`,
          () => restoreUndoSnapshot(before, after)
        )
      }
    } catch (err) {
      console.error('[PotionSession] Failed to remove entry:', err)
    } finally {
      setDeleteConfirmId(null)
    }
  }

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
    () =>
      entries
        .filter((e) => getMonthKey(e.date) === displayMonth)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [entries, displayMonth]
  )

  const totalMeso = useMemo(
    () => monthEntries.reduce((s, e) => s + e.mesoEarned, 0),
    [monthEntries]
  )
  const totalSolErda = useMemo(
    () => monthEntries.reduce((s, e) => s + e.solErdaFragmentCount, 0),
    [monthEntries]
  )
  const totalMinutes = useMemo(
    () => monthEntries.reduce((s, e) => s + e.durationMinutes, 0),
    [monthEntries]
  )
  const totalConverted = convertToTotalMeso(totalMeso, totalSolErda, solErdaFragmentPrice)

  const perCharacterStats = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string
        name: string
        avatarUrl: string | null | undefined
        className: string | null | undefined
        level: number | null | undefined
        totalMeso: number
        totalSolErda: number
        totalMinutes: number
      }
    >()
    monthEntries.forEach((e) => {
      const key = e.characterId ?? '__unassigned__'
      const character = e.characterId
        ? allCharacters.find((c) => c.id === e.characterId)
        : undefined
      const name = e.characterId ? (character?.name ?? '알 수 없음') : '캐릭터 미지정'
      const stat = map.get(key) ?? {
        key,
        name,
        avatarUrl: character?.avatarUrl,
        className: character?.className,
        level: character?.level,
        totalMeso: 0,
        totalSolErda: 0,
        totalMinutes: 0
      }
      stat.totalMeso += e.mesoEarned
      stat.totalSolErda += e.solErdaFragmentCount
      stat.totalMinutes += e.durationMinutes
      map.set(key, stat)
    })
    return Array.from(map.values())
      .map((s) => ({
        ...s,
        totalConverted: convertToTotalMeso(s.totalMeso, s.totalSolErda, solErdaFragmentPrice),
        avgMesoPerUnit30: perUnit30Amount(s.totalMinutes, s.totalMeso),
        avgSolErdaPerUnit30:
          s.totalMinutes > 0 ? (s.totalSolErda / s.totalMinutes) * UNIT30_MINUTES : 0,
        avgConvertedPerUnit30: perUnit30Amount(
          s.totalMinutes,
          convertToTotalMeso(s.totalMeso, s.totalSolErda, solErdaFragmentPrice)
        )
      }))
      .sort((a, b) => b.totalConverted - a.totalConverted)
  }, [monthEntries, allCharacters, solErdaFragmentPrice])

  /** 캐릭터별 보기를 적용한 이번 달 기록 */
  const visibleEntries = useMemo(() => {
    if (filterCharacterId === ALL_CHARACTERS_ID) return monthEntries
    if (filterCharacterId === UNASSIGNED_CHARACTER_ID)
      return monthEntries.filter((e) => !e.characterId)
    return monthEntries.filter((e) => e.characterId === filterCharacterId)
  }, [monthEntries, filterCharacterId])

  // 새로 추가한 사냥 기록 줄만 미끄러져 들어온다 (달·캐릭터 보기를 바꾸면 기준을 새로 잡는다)
  const freshEntryIds = useFreshIds(
    visibleEntries.map((entry) => entry.id),
    `${displayMonth}|${filterCharacterId}`
  )

  const groupedTimeline = useMemo(() => {
    return groupByDate(visibleEntries).map((group) => ({
      ...group,
      dayMeso: group.entries.reduce((sum, e) => sum + e.mesoEarned, 0),
      daySolErda: group.entries.reduce((sum, e) => sum + e.solErdaFragmentCount, 0),
      dayMinutes: group.entries.reduce((sum, e) => sum + e.durationMinutes, 0)
    }))
  }, [visibleEntries])

  return (
    <div className="p-6 space-y-5">
      {/* 헤더 */}
      <PageHeader
        icon={ScrollText}
        tone="violet"
        title="사냥 기록"
        description="사냥에서 얻은 메소와 솔 에르다 조각을 기록하세요."
        keepActionsInline
        actions={
          <HeaderToolbar>
            <HeaderToolButton
              icon={Camera}
              iconClassName="text-indigo-500 dark:text-indigo-400"
              title="경매장 스샷으로 시세 갱신"
              onClick={openPriceOcrModal}
            >
              시세 스샷
            </HeaderToolButton>
            <HeaderToolButton
              icon={PictureInPicture2}
              iconClassName="text-violet-500 dark:text-violet-400"
              title="게임 위에 떠 있는 작은 사냥 기록 창을 엽니다"
              onClick={() => void pipApi.openHuntingPip()}
            >
              사냥 위젯
            </HeaderToolButton>
          </HeaderToolbar>
        }
      />

      {/* 날짜 변경 및 월간 요약 카드 통합 */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm space-y-3">
        {/* 상단 날짜 변경 헤더 */}
        <div className="relative flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700/60 min-h-[52px]">
          <IconButton
            icon={ChevronLeft}
            size="md"
            aria-label="이전 달"
            onClick={goPrevMonth}
            disabled={monthIdx >= months.length - 1}
          />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 pointer-events-none whitespace-nowrap">
            <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
              {monthLabel(displayMonth)}
            </p>
            {/* 이번 달 총 사냥 시간 */}
            <span
              title={`총 ${totalMinutes.toLocaleString()}분`}
              className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 bg-violet-500/10 px-2.5 py-0.5 rounded-full border border-violet-500/25 flex items-center gap-1 tabular-nums"
            >
              <Clock size={11} />총 사냥 {formatDuration(totalMinutes)}
              <span className="font-normal text-violet-600/70 dark:text-violet-300/70">
                · {(totalMinutes / UNIT30_MINUTES).toFixed(1).replace(/\.0$/, '')}소재 ·{' '}
                {monthEntries.length.toLocaleString()}건
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={goCurrentMonth}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-violet-50 hover:bg-violet-100 dark:bg-violet-900/30 dark:hover:bg-violet-900/50 text-violet-600 dark:text-violet-400 border border-violet-200 dark:border-violet-500/30 transition shadow-2xs whitespace-nowrap active:scale-95"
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

        {/* 이번 달 요약 3분할 카드 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* 이번 달 총 메소 */}
          <div
            title={totalMeso.toLocaleString() + ' 메소'}
            className="bg-amber-50/70 dark:bg-amber-950/25 rounded-2xl p-4 border border-amber-200/80 dark:border-amber-800/50 shadow-xs hover:shadow-md hover:border-amber-300 dark:hover:border-amber-600/70 transition-all duration-200 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                이번 달 총 메소
              </p>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-300 leading-tight tabular-nums tracking-tight mt-1">
              {formatMeso(totalMeso)}
            </p>
            <p className="text-[11px] text-amber-700/60 dark:text-amber-400/60 mt-1.5 tabular-nums">
              {totalMeso.toLocaleString()} 메소
            </p>
          </div>

          {/* 이번 달 솔 에르다 조각 */}
          <div
            title={`조각 ${totalSolErda.toLocaleString()}개`}
            className="bg-income-50/70 dark:bg-income-950/25 rounded-2xl p-4 border border-income-200/80 dark:border-income-800/50 shadow-xs hover:shadow-md hover:border-income-300 dark:hover:border-income-600/70 transition-all duration-200 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-semibold text-income-700 dark:text-income-400">
                이번 달 솔 에르다 조각
              </p>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-income-700 dark:text-income-300 leading-tight tabular-nums tracking-tight mt-1">
              {totalSolErda.toLocaleString()}
              <span className="text-lg sm:text-xl font-bold ml-1">개</span>
            </p>
            <p className="text-[11px] text-income-700/60 dark:text-income-400/60 mt-1.5 tabular-nums">
              {solErdaFragmentPrice > 0
                ? `환산 ${formatMeso(convertToTotalMeso(0, totalSolErda, solErdaFragmentPrice))} 가치`
                : '시세 미설정'}
            </p>
          </div>

          {/* 이번 달 총 환산 메소 */}
          <div
            title={totalConverted.toLocaleString() + ' 메소'}
            className="bg-emerald-50/70 dark:bg-emerald-950/25 rounded-2xl p-4 border border-emerald-200/80 dark:border-emerald-800/50 shadow-xs hover:shadow-md hover:border-emerald-300 dark:hover:border-emerald-600/70 transition-all duration-200 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                이번 달 총 환산 메소
              </p>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-300 leading-tight tabular-nums tracking-tight mt-1">
              {formatMeso(totalConverted)}
            </p>
            <p className="text-[11px] text-emerald-700/60 dark:text-emerald-400/60 mt-1.5 tabular-nums">
              {totalConverted.toLocaleString()} 메소
            </p>
          </div>
        </div>
      </div>

      {/* 캐릭터별 이번 달 합계 / 1소재(30분) 평균 */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">
            {characterStatMode === 'total' ? '캐릭터별 이번 달 합계' : '캐릭터별 1소재(30분) 평균'}
            <span className="ml-2 text-xs font-normal text-gray-400">
              {characterStatMode === 'total'
                ? '메소 · 솔 에르다 조각 · 환산 메소'
                : '소형 재물 획득의 비약 1개 기준'}
            </span>
          </p>
          <FilterTabs
            options={CHARACTER_STAT_MODE_OPTIONS}
            value={characterStatMode}
            onChange={setCharacterStatMode}
            size="sm"
          />
        </div>
        {perCharacterStats.length === 0 ? (
          <p className="text-xs text-gray-400 py-6 text-center">해당 월의 기록이 없습니다.</p>
        ) : (
          <div className="flex flex-wrap gap-2.5">
            {perCharacterStats.map((s, i) => (
              <button
                type="button"
                key={s.key}
                onClick={() =>
                  setFilterCharacterId((prev) => (prev === s.key ? ALL_CHARACTERS_ID : s.key))
                }
                title={`${s.name} (총 ${s.totalMinutes >= 60 ? `${(s.totalMinutes / 60).toFixed(1)}시간` : `${s.totalMinutes}분`} · 누적 ${formatMeso(s.totalMeso)} · 조각 ${s.totalSolErda}개)`}
                style={{ '--card-delay': `${Math.min(i, 8) * 30}ms` } as React.CSSProperties}
                className={`animate-card-in group w-[140px] cursor-pointer rounded-xl border bg-white dark:bg-gray-800/90 p-2 flex flex-col items-center shadow-xs hover:shadow-md transition-all duration-200 shrink-0 ${
                  filterCharacterId === s.key
                    ? 'border-violet-400 ring-2 ring-violet-400/40 dark:border-violet-400'
                    : 'border-gray-200 dark:border-gray-700 hover:border-blue-200 dark:hover:border-gray-600'
                }`}
              >
                {/* 아바타 (카드 색과 동일한 배경, 확대된 캐릭터) */}
                <div className="w-14 h-14 rounded-xl bg-white dark:bg-gray-800 flex items-center justify-center shrink-0 border border-gray-200 dark:border-gray-700 overflow-hidden shadow-2xs relative group-hover:scale-105 transition-transform duration-200">
                  {s.avatarUrl ? (
                    <img
                      src={s.avatarUrl}
                      alt={s.name}
                      draggable={false}
                      className="w-full h-full object-contain scale-[4.2] origin-center -translate-y-1"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-base shadow">
                      {(s.name || '?').slice(0, 1)}
                    </div>
                  )}
                </div>

                {/* 캐릭터 이름 */}
                <p className="w-full font-bold text-xs text-gray-900 dark:text-gray-100 truncate text-center mt-1.5">
                  {s.name}
                </p>
                <p className="w-full text-[10px] text-gray-400 dark:text-gray-500 truncate text-center">
                  {s.className ? s.className : s.key === '__unassigned__' ? '미지정' : '-'}
                </p>

                {/* 메소 / 조각 박스 (합계 또는 1소재 평균) */}
                <div className="w-full bg-gray-50/80 dark:bg-gray-900/40 rounded-lg px-2 py-1.5 mt-1.5 border border-gray-100 dark:border-gray-700/50 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 font-medium">메소</span>
                    <span className="text-[13px] font-extrabold text-amber-500 dark:text-amber-400 tabular-nums">
                      {formatMeso(characterStatMode === 'total' ? s.totalMeso : s.avgMesoPerUnit30)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-gray-400 font-medium">조각</span>
                    <span className="text-[13px] font-extrabold text-income-600 dark:text-income-400 tabular-nums">
                      {characterStatMode === 'total'
                        ? s.totalSolErda.toLocaleString()
                        : s.avgSolErdaPerUnit30.toFixed(1).replace(/\.0$/, '')}
                      개
                    </span>
                  </div>
                  {characterStatMode === 'total' && (
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-medium">시간</span>
                      <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-300 tabular-nums">
                        {formatDuration(s.totalMinutes)}
                      </span>
                    </div>
                  )}
                </div>

                {/* 총 환산 메소 배너 (합계 또는 1소재 평균) */}
                <div
                  title={
                    characterStatMode === 'total' ? formatMesoFull(s.totalConverted) : undefined
                  }
                  className="w-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-800/40 rounded-lg py-1 px-1 text-center mt-1.5"
                >
                  <p className="text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 leading-tight">
                    {characterStatMode === 'total' ? '이번 달 총 환산 메소' : '1소재 총 환산 메소'}
                  </p>
                  <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight mt-0.5">
                    {formatMeso(
                      characterStatMode === 'total' ? s.totalConverted : s.avgConvertedPerUnit30
                    )}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 새 항목 추가 */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">+ 새 사냥 기록 추가</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <ResetInputsButton size="xs" onClick={resetNewSessionInputs} />
            <OcrOpenButton
              label="시세 스샷"
              size="xs"
              title="경매장 스샷으로 시세 갱신"
              onClick={openPriceOcrModal}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 items-end pb-3.5">
          {/* 날짜 */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">날짜</label>
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5 text-sm w-36 dark:bg-gray-700 dark:text-gray-100"
            />
          </div>

          {/* 캐릭터 */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">캐릭터</label>
            <select
              value={selectedCharacterId}
              onChange={(e) => setNewCharacterId(e.target.value)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5 text-sm min-w-[7rem] dark:bg-gray-700 dark:text-gray-100"
            >
              {characters.length === 0 && <option value="">캐릭터 없음</option>}
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* 솔 에르다 조각 시세 */}
          <div className="flex flex-col gap-1 sm:ml-auto">
            <label
              htmlFor="sol-erda-price-input"
              className="text-xs text-gray-500 dark:text-gray-400"
            >
              솔 에르다 조각 시세 (개당 메소)
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative w-48">
                <input
                  id="sol-erda-price-input"
                  value={priceInput}
                  onChange={(e) => {
                    const formatted = formatMesoInput(e.target.value)
                    setPriceInput(formatted)
                    setPriceEditing(parseMesoInput(formatted) !== solErdaFragmentPrice)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canRegisterPrice) {
                      e.preventDefault()
                      void handleSavePrice()
                    } else if (e.key === 'Escape') {
                      setPriceEditing(false)
                      setPriceInput(
                        solErdaFragmentPrice > 0 ? solErdaFragmentPrice.toLocaleString() : ''
                      )
                      e.currentTarget.blur()
                    }
                  }}
                  inputMode="numeric"
                  className="border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5 pr-10 text-sm w-48 dark:bg-gray-700 dark:text-gray-100"
                  placeholder="0"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">
                  메소
                </span>
                <KoreanAmountHint value={priceInput} />
              </div>
              <Button
                type="button"
                tone="purple"
                size="sm"
                weight="medium"
                onClick={() => void handleSavePrice()}
                disabled={!canRegisterPrice}
                className="shrink-0 h-[34px]"
              >
                {isSavingPrice ? '등록 중...' : '등록'}
              </Button>
            </div>
          </div>
        </div>

        {/* 사냥 시간 · 획득량: 같은 틀(머리 · 입력 칸 · 결과 한 줄)의 두 칸 */}
        <div className="flex flex-col gap-3 border-t border-gray-100 pt-3 md:flex-row dark:border-gray-700">
          <SessionFormSection
            className="md:w-72 md:shrink-0"
            title="사냥 시간"
            tabs={
              <FilterTabs
                variant="joined"
                tone="purple"
                options={DURATION_MODE_OPTIONS}
                value={newDurationMode}
                onChange={setNewDurationMode}
                aria-label="사냥 시간 입력 방식"
              />
            }
            summary={
              <>
                합계{' '}
                <span
                  data-session-duration
                  className="font-semibold text-purple-600 tabular-nums dark:text-purple-400"
                >
                  {durationMinutes > 0 ? formatDuration(durationMinutes) : '-'}
                </span>
              </>
            }
          >
            <ModeStack
              mode={newDurationMode}
              views={[
                {
                  mode: 'direct',
                  content: (
                    <>
                      <UnitInput
                        label="시간"
                        value={newDurationHours}
                        onChange={(value) => setNewDurationHours(value.replace(/[^0-9]/g, ''))}
                        unit="시간"
                        widthClassName="w-28"
                        stepper={{ min: 0 }}
                      />
                      <UnitInput
                        label="분"
                        value={newDurationMins}
                        onChange={(value) =>
                          setNewDurationMins(value.replace(/[^0-9]/g, '').slice(0, 2))
                        }
                        unit="분"
                        widthClassName="w-24"
                        stepper={{ min: 0, max: 59 }}
                      />
                    </>
                  )
                },
                {
                  mode: 'unit30',
                  content: (
                    <>
                      <UnitInput
                        label="소형 재물 획득의 비약"
                        value={newUnit30Count}
                        onChange={(value) => setNewUnit30Count(value.replace(/[^0-9]/g, ''))}
                        unit="소재"
                        widthClassName="w-28"
                        stepper={{ min: 0 }}
                      />
                    </>
                  )
                }
              ]}
            />
          </SessionFormSection>

          <SessionFormSection
            className="md:min-w-0 md:flex-1"
            title="획득량"
            tabs={
              <div className="flex items-center gap-1.5">
                <OcrOpenButton
                  label="스샷 입력"
                  size="xs"
                  onClick={() => huntingOcr.open('auto')}
                />
                <FilterTabs
                  variant="joined"
                  tone="purple"
                  options={ENTRY_MODE_OPTIONS}
                  value={newEntryMode}
                  onChange={setNewEntryMode}
                  aria-label="획득량 입력 방식"
                />
              </div>
            }
            summary={
              <div className="flex flex-col gap-0.5">
                <span>
                  획득 메소{' '}
                  <span
                    data-session-meso
                    className="font-semibold text-amber-600 tabular-nums dark:text-amber-400"
                  >
                    {formatMeso(finalMeso)}
                  </span>
                  {' · '}솔 에르다 조각{' '}
                  <span className="font-semibold text-income-600 tabular-nums dark:text-income-400">
                    {finalSolErda}개
                  </span>
                </span>
                {newEntryMode === 'diff' && (mesoDiffNegative || solErdaDiffNegative) && (
                  <span className="text-red-500">
                    ⚠ 사냥 후 값이 사냥 전보다 작아 0으로 계산됩니다. 입력값을 확인하세요.
                  </span>
                )}
              </div>
            }
          >
            <ModeStack
              mode={newEntryMode}
              views={[
                {
                  mode: 'direct',
                  content: (
                    <>
                      <UnitInput
                        label="획득 메소"
                        labelClassName="text-amber-600 dark:text-amber-400"
                        value={newMeso}
                        onChange={(value) => setNewMeso(formatMesoInput(value))}
                        unit="메소"
                        widthClassName="w-44"
                        mesoHint
                      />
                      <UnitInput
                        label="솔 에르다 조각"
                        labelClassName="text-income-600 dark:text-income-400"
                        value={newSolErda}
                        onChange={(value) => setNewSolErda(clampSolErdaInput(value))}
                        unit="개"
                        widthClassName="w-24"
                      />
                    </>
                  )
                },
                {
                  mode: 'diff',
                  content: (
                    <>
                      {/* 사냥 전 → 사냥 후 (같은 칸 두 줄, 사냥 후 값이 작으면 빨간 테두리) */}
                      <div className="grid grid-cols-[auto_auto_auto] items-end gap-x-3 gap-y-5">
                        <span />
                        <span className="text-xs text-amber-600 dark:text-amber-400">메소</span>
                        <span className="text-xs text-income-600 dark:text-income-400">
                          솔 에르다 조각
                        </span>
                        {(
                          [
                            ['before', '사냥 전'],
                            ['after', '사냥 후']
                          ] as const
                        ).map(([phase, phaseLabel]) => (
                          <React.Fragment key={phase}>
                            <span className="flex h-9 items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${phase === 'before' ? 'bg-gray-400 dark:bg-gray-500' : 'bg-purple-500'}`}
                              />
                              <span>{phaseLabel}</span>
                              <OcrOpenButton
                                label="스샷"
                                size="xs"
                                onClick={() => huntingOcr.open(phase)}
                                className="ml-0.5"
                              />
                            </span>
                            <UnitInput
                              label={`${phaseLabel} 메소`}
                              hideLabel
                              value={phase === 'before' ? newMesoBefore : newMesoAfter}
                              onChange={(value) =>
                                (phase === 'before' ? setNewMesoBefore : setNewMesoAfter)(
                                  formatMesoInput(value)
                                )
                              }
                              unit="메소"
                              widthClassName="w-44"
                              invalid={phase === 'after' && mesoDiffNegative}
                              mesoHint
                            />
                            <UnitInput
                              label={`${phaseLabel} 솔 에르다 조각`}
                              hideLabel
                              value={phase === 'before' ? newSolErdaBefore : newSolErdaAfter}
                              onChange={(value) =>
                                (phase === 'before' ? setNewSolErdaBefore : setNewSolErdaAfter)(
                                  clampSolErdaInput(value)
                                )
                              }
                              unit="개"
                              widthClassName="w-24"
                              invalid={phase === 'after' && solErdaDiffNegative}
                            />
                          </React.Fragment>
                        ))}
                      </div>
                    </>
                  )
                }
              ]}
            />
          </SessionFormSection>
        </div>

        {/* 메모 + 추가 버튼 */}
        <div className="flex flex-wrap gap-2 items-end pt-1">
          <div className="flex flex-col gap-1 flex-1 min-w-40">
            <label className="text-xs text-gray-500">메모</label>
            <input
              value={newMemo}
              onChange={(e) => setNewMemo(e.target.value)}
              className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm dark:bg-gray-700 dark:text-gray-100"
              placeholder="메모 (선택)"
            />
          </div>
          <Button
            tone="purple"
            weight="medium"
            icon={Plus}
            onClick={handleAdd}
            disabled={!canSubmit}
          >
            {isAdding ? '추가 중...' : '추가'}
          </Button>
        </div>
      </div>

      {/* 솔 에르다 조각 시세 변동 차트 */}
      <SolErdaPriceChartCard
        price={solErdaFragmentPrice}
        history={solErdaFragmentPriceHistory}
        onRemoveHistory={removeSolErdaFragmentPriceHistory}
        onOpenPriceOcr={openPriceOcrModal}
      />

      {/* 타임라인 내역 */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold">타임라인 내역</p>
            <span className="text-xs text-gray-400 tabular-nums">{visibleEntries.length}건</span>
          </div>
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
        </div>

        {groupedTimeline.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <ScrollText size={28} className="mx-auto mb-2 opacity-50" />
            <p className="text-sm">해당 조건의 기록이 없습니다.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {groupedTimeline.map((group) => (
              <div
                key={group.key}
                className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden"
              >
                <div className="bg-gray-50 dark:bg-gray-700/60 px-4 py-2 flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                    {group.dateLabel}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 bg-violet-500/15 px-2 py-0.5 rounded-full border border-violet-500/30 flex items-center gap-1 tabular-nums">
                      <Clock size={10} />
                      {formatDuration(group.dayMinutes)}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30">
                      일일 합계 {formatMeso(group.dayMeso)}
                    </span>
                    {group.daySolErda > 0 && (
                      <span className="text-[11px] font-semibold text-income-700 dark:text-income-300 bg-income-500/15 px-2 py-0.5 rounded-full border border-income-500/30 flex items-center gap-1">
                        <Gem size={10} />
                        {group.daySolErda}개
                      </span>
                    )}
                  </div>
                </div>
                <div className="divide-y divide-gray-100 dark:divide-gray-700">
                  {group.entries.map((entry) => {
                    const characterName = allCharacters.find(
                      (c) => c.id === entry.characterId
                    )?.name
                    const converted = convertToTotalMeso(
                      entry.mesoEarned,
                      entry.solErdaFragmentCount,
                      solErdaFragmentPrice
                    )
                    const unit30Converted = perUnit30Amount(entry.durationMinutes, converted)
                    // 기록 당시 월드 (없으면 캐릭터의 지금 월드)
                    const entryWorld = resolve(entry.characterId, entry.worldName)
                    return (
                      <div
                        key={entry.id}
                        className={`px-4 py-3 flex items-center gap-3 hover:bg-gray-50/70 dark:hover:bg-gray-700/30 transition ${
                          freshEntryIds.has(entry.id) ? 'animate-row-enter' : ''
                        }`}
                      >
                        <div className="w-7 h-7 rounded-full bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center shrink-0">
                          <ScrollText size={13} className="text-purple-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-700 dark:text-gray-200 truncate">
                            {formatDuration(entry.durationMinutes)} 사냥
                            {entry.memo ? ` · ${entry.memo}` : ''}
                          </p>
                          <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-gray-400">
                            {characterName && (
                              <CharacterWorldTag name={characterName} worldName={entryWorld} />
                            )}
                            <span className="inline-flex shrink-0 items-center gap-1">
                              <Clock size={10} />
                              1소재 환산
                              <span className="font-semibold tabular-nums text-gray-600 dark:text-gray-300">
                                {formatMeso(unit30Converted)}
                              </span>
                            </span>
                          </div>
                        </div>
                        <div
                          className="text-right shrink-0 w-20 border-l border-gray-100 dark:border-gray-700 pl-2.5"
                          title={formatMesoFull(converted)}
                        >
                          <p className="text-[10px] text-gray-400">총 환산</p>
                          <p className="text-sm font-semibold tabular-nums text-emerald-500">
                            {formatMeso(converted)}
                          </p>
                        </div>
                        <div
                          className="text-right shrink-0 w-20 border-l border-gray-100 dark:border-gray-700 pl-2.5"
                          title={formatMesoFull(entry.mesoEarned)}
                        >
                          <p className="text-[10px] text-gray-400">메소</p>
                          <p className="text-sm font-semibold tabular-nums text-amber-500 dark:text-amber-400">
                            {formatMeso(entry.mesoEarned)}
                          </p>
                        </div>
                        <div className="text-right shrink-0 w-14 border-l border-gray-100 dark:border-gray-700 pl-2.5">
                          <p className="text-[10px] text-gray-400">조각</p>
                          <p className="text-sm font-semibold tabular-nums text-income-600 dark:text-income-400">
                            {entry.solErdaFragmentCount}개
                          </p>
                        </div>
                        {/* 편집·삭제 (가계부 항목 줄과 같은 모양) */}
                        <RowActions
                          editLabel="사냥 기록 편집"
                          editTitle="사냥 기록 편집 (가계부 사냥 연동 항목도 함께 바뀝니다)"
                          onEdit={() => {
                            setDeleteConfirmId(null)
                            setEditingSession(entry)
                          }}
                          confirmingDelete={deleteConfirmId === entry.id}
                          onRequestDelete={() => setDeleteConfirmId(entry.id)}
                          onConfirmDelete={() => handleRemove(entry.id)}
                          onCancelDelete={() => setDeleteConfirmId(null)}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {editingSession && (
        <PotionSessionEditModal
          entry={editingSession}
          characters={allCharacters}
          onClose={() => setEditingSession(null)}
        />
      )}

      <OcrCaptureModal {...huntingOcr.modalProps} />

      {(() => {
        const activeRow =
          priceOcrDraft && priceOcrDraft.rows.length > 0
            ? (priceOcrDraft.rows[priceOcrDraft.selectedIndex] ?? priceOcrDraft.rows[0])
            : null
        const activeUnitPrice = activeRow ? pickAuctionUnitPrice(activeRow) : undefined
        return (
          <OcrCaptureModal
            open={priceOcrOpen}
            title="솔 에르다 조각 시세 스샷 입력"
            examplePreset="erdaPrice"
            busy={priceOcrBusy}
            previewBlob={priceOcrDraft?.previewBlob ?? null}
            statusTone={
              priceOcrDraft?.error
                ? 'error'
                : priceOcrDraft && activeUnitPrice === undefined
                  ? 'warning'
                  : 'info'
            }
            statusMessage={
              priceOcrDraft?.error
                ? priceOcrDraft.error
                : priceOcrDraft && priceOcrDraft.rows.length === 0
                  ? '솔 에르다 조각 시세를 찾지 못했습니다.'
                  : activeRow && activeUnitPrice === undefined
                    ? '개당 시세를 찾지 못했습니다.'
                    : priceOcrDraft
                      ? '경매장 조각 시세 인식'
                      : undefined
            }
            fields={activeRow ? buildSolErdaPriceOcrFields(activeRow) : undefined}
            choices={
              priceOcrDraft && priceOcrDraft.rows.length > 1
                ? priceOcrDraft.rows.map((row, index) => {
                    const rowUnitPrice = pickAuctionUnitPrice(row)
                    return {
                      id: `${row.itemName}-${index}`,
                      label: `${row.itemName}${rowUnitPrice !== undefined ? ` (개당 ${formatMeso(rowUnitPrice)})` : ' · 금액 없음'}`,
                      active: index === priceOcrDraft.selectedIndex,
                      onSelect: () =>
                        setPriceOcrDraft((prev) =>
                          prev ? { ...prev, selectedIndex: index } : null
                        )
                    }
                  })
                : undefined
            }
            rawText={priceOcrDraft?.rawText}
            canApply={activeUnitPrice !== undefined}
            onImageBlob={handlePriceOcrBlob}
            onReset={resetPriceOcr}
            applyLabel="시세 반영"
            onApply={() => void applySolErdaPriceOcrDraft()}
            onClose={closePriceOcrModal}
          />
        )
      })()}
    </div>
  )
}
