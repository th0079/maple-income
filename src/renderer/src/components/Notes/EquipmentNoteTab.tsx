import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  Download,
  GitCompareArrows,
  Loader2,
  RefreshCw,
  Shirt,
  Star,
  StickyNote,
  X
} from 'lucide-react'
import CharacterImage from '../Common/CharacterImage'
import type {
  Character,
  CharacterStatResponse,
  EquipItem,
  EquipmentNoteSnapshot,
  EquipmentResponse
} from '@shared/types'
import { Button, FilterTabs, cx } from '../../design-system'
import { NOTE_INPUT_CLASS } from './noteStyles'
import { nexonApi } from '../../services/bridge'
import { useCharacterStore } from '../../stores/characterStore'
import { useNotesStore } from '../../stores/notesStore'
import { notifySuccess, notifyUndoable } from '../../stores/noticeStore'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { reportPersistError } from '../../utils/errorReporting'
import { parseCombatPowerFromStat } from '../../utils/characterHistory'
import { combatPowerTier } from '../../utils/combatPowerTier'
import { todayKST } from '../../utils/kstDate'
import { paginateItems } from '../../utils/pagination'
import { formatSavedAt } from '../../utils/savedAtText'
import {
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_SLOT_LAYOUT,
  EQUIPMENT_TITLE_SLOT,
  buildEquipmentSlotMap,
  formatCombatPowerShort,
  getEquipmentMemoEntries,
  isSnapshotRefreshDue,
  summarizeEquipmentPreset
} from '../../utils/equipmentNotes'
import { ReserveRingBadge, SlotCell, TitleCell } from '../CharacterEquipment'
import ItemTooltip from '../CharacterEquipment/ItemTooltip'
import TitleTooltip from '../CharacterEquipment/TitleTooltip'
import {
  EQUIPMENT_PRESET_NOS,
  activeEquipmentPreset,
  equipmentPresetItems,
  equippedTitle,
  findReserveRing,
  hasEquipmentPresets,
  type EquipmentPresetNo
} from '../CharacterEquipment/lib/equipment'
import ApiKeyNotice from '../Common/ApiKeyNotice'
import CharacterSelect from '../Common/CharacterSelect'
import NexonAttribution from '../Common/NexonAttribution'
import RowActions from '../Common/RowActions'
import WorldIcon from '../Common/WorldIcon'
import PaginationBar from './PaginationBar'
import EquipmentCompareView from './EquipmentCompareView'
import { defaultComparePair } from '../../utils/equipmentCompare'
import { userErrorMessage } from '../../utils/ipcErrorMessage'
import ErrorBanner from '../Common/ErrorBanner'

const SNAPSHOTS_PER_PAGE = 10

type CaptureMode = 'create' | 'refresh'

const CAPTURE_MODE_OPTIONS: Array<{ value: CaptureMode; label: string }> = [
  { value: 'create', label: '새로 저장' },
  { value: 'refresh', label: '장비 갱신' }
]

interface PendingCapture {
  characterId: string
  response: EquipmentResponse
  presetNo: EquipmentPresetNo
  activePresetNo: EquipmentPresetNo | null
  activeCombatPower: number | null
  mode: CaptureMode
  targetSnapshotId: string
  name: string
}

function MemoSlotBadge({ position }: { position: 'top-left' | 'bottom-left' }): React.JSX.Element {
  return (
    <span
      data-memo-badge
      title="메모 있음"
      className={`absolute z-10 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-white shadow ring-2 ring-white dark:ring-gray-800 ${
        position === 'top-left' ? '-top-1.5 -left-1.5' : '-bottom-1.5 -left-1.5'
      }`}
    >
      <StickyNote size={9} />
    </span>
  )
}

export default function EquipmentNoteTab(): React.JSX.Element {
  const characters = useCharacterStore((state) => state.characters)
  const apiKeyMissing = useApiKeyMissing()
  const snapshots = useNotesStore((state) => state.data.equipmentSnapshots)
  const addEquipmentSnapshot = useNotesStore((state) => state.addEquipmentSnapshot)
  const renameEquipmentSnapshot = useNotesStore((state) => state.renameEquipmentSnapshot)
  const updateEquipmentSnapshotSummary = useNotesStore(
    (state) => state.updateEquipmentSnapshotSummary
  )
  const refreshEquipmentSnapshot = useNotesStore((state) => state.refreshEquipmentSnapshot)
  const setEquipmentItemMemo = useNotesStore((state) => state.setEquipmentItemMemo)
  const removeEquipmentSnapshot = useNotesStore((state) => state.removeEquipmentSnapshot)
  const restoreNotesData = useNotesStore((state) => state.restoreNotesData)

  const selectableCharacters = useMemo<Character[]>(() => {
    const known = new Set(characters.map((c) => c.id))
    const historical: Character[] = []
    for (const s of snapshots) {
      if (known.has(s.characterId)) continue
      known.add(s.characterId)
      historical.push({
        id: s.characterId,
        name: s.characterName,
        ocid: null,
        worldName: s.worldName ?? null,
        className: null,
        level: null,
        avatarUrl: s.avatarUrl ?? null,
        guildName: null,
        bosses: []
      })
    }
    return [...characters, ...historical]
  }, [characters, snapshots])

  const [selectedCharId, setSelectedCharId] = useState(selectableCharacters[0]?.id ?? '')
  useEffect(() => {
    if (selectedCharId && selectableCharacters.some((c) => c.id === selectedCharId)) return
    setSelectedCharId(selectableCharacters[0]?.id ?? '')
  }, [selectableCharacters, selectedCharId])

  const selectedChar = useMemo(
    () => selectableCharacters.find((c) => c.id === selectedCharId) ?? null,
    [selectableCharacters, selectedCharId]
  )
  const selectedCharIdRef = useRef(selectedCharId)
  useEffect(() => {
    selectedCharIdRef.current = selectedCharId
  }, [selectedCharId])

  const charSnapshots = useMemo(
    () =>
      snapshots
        .filter((s) => s.characterId === selectedCharId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [snapshots, selectedCharId]
  )

  const [snapshotPage, setSnapshotPage] = useState(1)
  const snapshotPagination = useMemo(
    () => paginateItems(charSnapshots, snapshotPage, SNAPSHOTS_PER_PAGE),
    [charSnapshots, snapshotPage]
  )

  const [activeSnapshotId, setActiveSnapshotId] = useState<string | null>(null)
  useEffect(() => {
    if (activeSnapshotId && !charSnapshots.some((s) => s.id === activeSnapshotId)) {
      setActiveSnapshotId(null)
    }
  }, [charSnapshots, activeSnapshotId])

  const activeSnapshot: EquipmentNoteSnapshot | null = useMemo(
    () => charSnapshots.find((s) => s.id === activeSnapshotId) ?? null,
    [charSnapshots, activeSnapshotId]
  )

  // 세팅 비교 (기준·비교 세팅 id, 닫혀 있으면 null)
  const [comparePair, setComparePair] = useState<{ baseId: string; targetId: string } | null>(null)
  useEffect(() => {
    if (!comparePair) return
    const ids = new Set(charSnapshots.map((s) => s.id))
    if (ids.has(comparePair.baseId) && ids.has(comparePair.targetId)) return
    // 비교 중인 세팅이 지워지면 남은 세팅으로 다시 고르고, 2개가 안 되면 닫는다
    setComparePair(defaultComparePair(charSnapshots, null))
  }, [charSnapshots, comparePair])

  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingCapture, setPendingCapture] = useState<PendingCapture | null>(null)
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null)

  // 스냅샷 이름 수정·요약 메모·선택 아이템 메모 초안
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const [summaryDraft, setSummaryDraft] = useState('')
  const [slotMemoDraft, setSlotMemoDraft] = useState('')
  const [savingMemo, setSavingMemo] = useState(false)

  const detailSectionRef = useRef<HTMLElement>(null)

  const activeSnapshotIdValue = activeSnapshot?.id ?? null
  const activeSummaryMemo = activeSnapshot?.summaryMemo ?? ''
  const activeSlotMemo =
    activeSnapshot && selectedSlot ? (activeSnapshot.itemMemos[selectedSlot] ?? '') : ''

  useEffect(() => {
    setRenamingId(null)
    setConfirmingDeleteId(null)
    setSelectedSlot(null)
  }, [activeSnapshotIdValue])

  useEffect(() => {
    if (!activeSnapshotIdValue) return
    const frameId = requestAnimationFrame(() => {
      detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(frameId)
  }, [activeSnapshotIdValue])

  useEffect(() => {
    setSummaryDraft(activeSummaryMemo)
  }, [activeSnapshotIdValue, activeSummaryMemo])

  useEffect(() => {
    setSlotMemoDraft(activeSlotMemo)
  }, [activeSnapshotIdValue, selectedSlot, activeSlotMemo])

  const flushSlotMemoDraft = async (): Promise<void> => {
    if (!activeSnapshot || !selectedSlot) return
    const saved = activeSnapshot.itemMemos[selectedSlot] ?? ''
    if (slotMemoDraft.trim() === saved) return
    try {
      await setEquipmentItemMemo(activeSnapshot.id, selectedSlot, slotMemoDraft)
    } catch (err) {
      reportPersistError(err)
    }
  }

  const flushSummaryDraft = async (): Promise<void> => {
    if (!activeSnapshot) return
    if ((activeSnapshot.summaryMemo ?? '') === summaryDraft.trim()) return
    try {
      await updateEquipmentSnapshotSummary(activeSnapshot.id, summaryDraft)
    } catch (err) {
      reportPersistError(err)
    }
  }

  const selectSlotWithFlush = (nextSlot: string | null): void => {
    if (nextSlot === selectedSlot) {
      void flushSlotMemoDraft()
      setSelectedSlot(null)
      return
    }
    void flushSlotMemoDraft()
    setSelectedSlot(nextSlot)
  }

  const handleSelectSnapshot = (nextSnapshotId: string): void => {
    void flushSlotMemoDraft()
    void flushSummaryDraft()
    setComparePair(null)
    setActiveSnapshotId((prev) => (prev === nextSnapshotId ? null : nextSnapshotId))
  }

  const handleOpenCompare = (): void => {
    if (comparePair) {
      setComparePair(null)
      return
    }
    const pair = defaultComparePair(charSnapshots, activeSnapshotId)
    if (!pair) return
    void flushSlotMemoDraft()
    void flushSummaryDraft()
    setActiveSnapshotId(null)
    setComparePair(pair)
  }

  const handleCloseSnapshot = (): void => {
    void flushSlotMemoDraft()
    void flushSummaryDraft()
    setActiveSnapshotId(null)
  }

  const handleCharacterChange = (nextId: string): void => {
    if (nextId === selectedCharId) return
    void flushSlotMemoDraft()
    void flushSummaryDraft()
    setSelectedCharId(nextId)
    setSnapshotPage(1)
    setActiveSnapshotId(null)
    setComparePair(null)
    setPendingCapture(null)
    setRenamingId(null)
    setError(null)
    setSelectedSlot(null)
  }

  const handleCaptureEquipment = async (): Promise<void> => {
    if (!selectedChar?.ocid) {
      setError('캐릭터 OCID가 없습니다. 대시보드에서 API 조회를 먼저 진행해 주세요.')
      return
    }
    const targetId = selectedChar.id
    const targetOcid = selectedChar.ocid
    setFetching(true)
    setError(null)
    try {
      const [equipRaw, statRaw] = await Promise.all([
        nexonApi.getCharacterEquipment(targetOcid),
        nexonApi.getCharacterStat(targetOcid).catch(() => null)
      ])
      if (selectedCharIdRef.current !== targetId) return
      const response = equipRaw as unknown as EquipmentResponse
      const activePresetNo = activeEquipmentPreset(response)
      const parsedCp = parseCombatPowerFromStat(statRaw as CharacterStatResponse | null)
      setPendingCapture({
        characterId: targetId,
        response,
        presetNo: activePresetNo ?? 1,
        activePresetNo,
        activeCombatPower: parsedCp > 0 ? parsedCp : null,
        mode: 'create',
        targetSnapshotId: activeSnapshot?.id ?? charSnapshots[0]?.id ?? '',
        name: `${todayKST()} 세팅`
      })
    } catch (err) {
      if (selectedCharIdRef.current !== targetId) return
      setError(userErrorMessage(err, '장비 정보를 불러오지 못했습니다.'))
    } finally {
      setFetching(false)
    }
  }

  const effectiveCaptureMode: CaptureMode =
    pendingCapture && pendingCapture.mode === 'refresh' && charSnapshots.length > 0
      ? 'refresh'
      : 'create'
  const effectiveTargetSnapshot =
    charSnapshots.find((s) => s.id === pendingCapture?.targetSnapshotId) ?? charSnapshots[0] ?? null

  const handleSaveCapturedSnapshot = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!pendingCapture || !selectedChar || pendingCapture.characterId !== selectedChar.id) return
    const items = equipmentPresetItems(pendingCapture.response, pendingCapture.presetNo)
    const title = equippedTitle(pendingCapture.response)
    const snapshotDate = pendingCapture.response.date?.slice(0, 10) || todayKST()
    const presetNo = hasEquipmentPresets(pendingCapture.response)
      ? pendingCapture.presetNo
      : undefined
    try {
      if (effectiveCaptureMode === 'refresh' && effectiveTargetSnapshot) {
        await refreshEquipmentSnapshot(effectiveTargetSnapshot.id, {
          characterName: selectedChar.name,
          worldName: selectedChar.worldName ?? undefined,
          avatarUrl: selectedChar.avatarUrl,
          presetNo,
          snapshotDate,
          items,
          title
        })
        setPendingCapture(null)
        setComparePair(null)
        setActiveSnapshotId(effectiveTargetSnapshot.id)
        notifySuccess(`장비 갱신 완료 · ${effectiveTargetSnapshot.name}`)
        return
      }

      const created = await addEquipmentSnapshot({
        characterId: selectedChar.id,
        characterName: selectedChar.name,
        worldName: selectedChar.worldName ?? undefined,
        avatarUrl: selectedChar.avatarUrl,
        name: pendingCapture.name,
        presetNo,
        snapshotDate,
        items,
        title
      })
      setPendingCapture(null)
      setSnapshotPage(1)
      setComparePair(null)
      setActiveSnapshotId(created.id)
      notifySuccess(`장비 스냅샷 저장 · ${created.name}`)
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleSaveRename = async (snapshotId: string): Promise<void> => {
    if (renameText.trim()) {
      try {
        await renameEquipmentSnapshot(snapshotId, renameText)
      } catch (err) {
        reportPersistError(err)
        return
      }
    }
    setRenamingId(null)
  }

  const handleDeleteSnapshot = async (snap: EquipmentNoteSnapshot): Promise<void> => {
    setConfirmingDeleteId(null)
    if (renamingId === snap.id) setRenamingId(null)
    try {
      const before = useNotesStore.getState().data
      const removing = removeEquipmentSnapshot(snap.id)
      const after = useNotesStore.getState().data
      await removing
      if (after !== before) {
        notifyUndoable(`${snap.name} 삭제`, () => restoreNotesData(before, after))
      }
    } catch (err) {
      reportPersistError(err)
    }
  }

  const handleSaveSummary = async (): Promise<void> => {
    await flushSummaryDraft()
  }

  const handleSaveSlotMemo = async (): Promise<void> => {
    if (!activeSnapshot || !selectedSlot) return
    setSavingMemo(true)
    try {
      await setEquipmentItemMemo(activeSnapshot.id, selectedSlot, slotMemoDraft)
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSavingMemo(false)
    }
  }

  const handleClearSlotMemo = async (): Promise<void> => {
    if (!activeSnapshot || !selectedSlot) return
    setSavingMemo(true)
    try {
      setSlotMemoDraft('')
      await setEquipmentItemMemo(activeSnapshot.id, selectedSlot, '')
    } catch (err) {
      reportPersistError(err)
    } finally {
      setSavingMemo(false)
    }
  }

  const slotMap = useMemo(
    () =>
      activeSnapshot ? buildEquipmentSlotMap(activeSnapshot.items) : new Map<string, EquipItem>(),
    [activeSnapshot]
  )
  const memoEntries = useMemo(
    () => (activeSnapshot ? getEquipmentMemoEntries(activeSnapshot) : []),
    [activeSnapshot]
  )
  // 리스트레인트·컨티뉴어스 링 4레벨 이상이 연 예비 특수 반지 (그 반지 칸에 함께 보여 준다)
  const reserveRing = useMemo(
    () => (activeSnapshot ? findReserveRing(activeSnapshot.items) : null),
    [activeSnapshot]
  )
  const selectedItem =
    selectedSlot && selectedSlot !== EQUIPMENT_TITLE_SLOT
      ? (slotMap.get(selectedSlot) ?? null)
      : null
  const selectedTitle =
    selectedSlot === EQUIPMENT_TITLE_SLOT ? (activeSnapshot?.title ?? null) : null
  const selectedMemoSlotLabel = selectedSlot
    ? (EQUIPMENT_SLOT_LABELS[selectedSlot] ?? selectedSlot)
    : null
  const selectedMemoItemName = selectedItem
    ? selectedItem.item_name
    : selectedTitle?.title_name
      ? selectedTitle.title_name
      : selectedMemoSlotLabel
  const selectedMemoItemIcon = selectedItem
    ? selectedItem.item_icon
    : (selectedTitle?.title_icon ?? null)

  const handleSlotItemClick = (item: EquipItem): void => {
    selectSlotWithFlush(item.item_equipment_slot)
  }

  const pendingHasPresets = pendingCapture ? hasEquipmentPresets(pendingCapture.response) : false
  const pendingPresetSummary = useMemo(
    () =>
      pendingCapture
        ? summarizeEquipmentPreset(
            equipmentPresetItems(pendingCapture.response, pendingCapture.presetNo)
          )
        : null,
    [pendingCapture]
  )
  const isSelectedActivePreset =
    !pendingHasPresets ||
    pendingCapture?.activePresetNo === null ||
    pendingCapture?.presetNo === pendingCapture?.activePresetNo

  return (
    <div className="space-y-4">
      {apiKeyMissing && <ApiKeyNotice />}

      {error && <ErrorBanner message={error} className="" />}

      {/* 상단 바: 캐릭터 선택 + 현재 장비 불러와 저장 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-center gap-2.5">
          <CharacterSelect
            characters={selectableCharacters}
            selectedId={selectedCharId}
            onChange={handleCharacterChange}
            size="md"
            align="left"
          />
          {selectedChar && (
            <span className="text-xs text-gray-400 dark:text-gray-500">
              저장된 스냅샷 {charSnapshots.length}개
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="md"
            {...(comparePair
              ? ({ variant: 'solid', tone: 'blue' } as const)
              : ({ variant: 'outline', tone: 'blue' } as const))}
            weight="bold"
            disabled={charSnapshots.length < 2}
            aria-pressed={comparePair !== null}
            onClick={handleOpenCompare}
          >
            <GitCompareArrows size={15} />
            세팅 비교
          </Button>
          <Button
            size="md"
            tone="blue"
            weight="bold"
            disabled={fetching || !selectedChar?.ocid || apiKeyMissing}
            onClick={() => void handleCaptureEquipment()}
          >
            {fetching ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            현재 장비 저장
          </Button>
        </div>
      </div>

      {/* 방금 불러온 장비 등록 바 (새로 저장 / 장비 갱신 + 세팅 이름·대상 + 프리셋 선택 + 전투력·프리셋 요약) */}
      {pendingCapture && pendingCapture.characterId === selectedCharId && (
        <form
          onSubmit={(e) => void handleSaveCapturedSnapshot(e)}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-800/60 dark:bg-blue-950/30"
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {charSnapshots.length > 0 && (
              <FilterTabs
                size="sm"
                options={CAPTURE_MODE_OPTIONS}
                value={effectiveCaptureMode}
                onChange={(nextMode) =>
                  setPendingCapture((prev) => {
                    if (!prev) return null
                    const nextTarget =
                      charSnapshots.find((s) => s.id === prev.targetSnapshotId) ?? charSnapshots[0]
                    const nextPresetNo =
                      nextMode === 'refresh' && nextTarget?.presetNo
                        ? nextTarget.presetNo
                        : prev.presetNo
                    return {
                      ...prev,
                      mode: nextMode,
                      targetSnapshotId: nextTarget?.id ?? prev.targetSnapshotId,
                      presetNo: nextPresetNo
                    }
                  })
                }
                aria-label="장비 저장 방식"
              />
            )}

            {effectiveCaptureMode === 'create' ? (
              <>
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                  저장할 세팅 이름
                </span>
                <input
                  type="text"
                  value={pendingCapture.name}
                  onChange={(e) =>
                    setPendingCapture((prev) => (prev ? { ...prev, name: e.target.value } : null))
                  }
                  placeholder="예: 보스 세팅"
                  aria-label="저장할 세팅 이름"
                  className={cx(NOTE_INPUT_CLASS, 'w-48 py-1 text-sm')}
                  autoFocus
                />
              </>
            ) : (
              <>
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                  갱신할 세팅
                </span>
                <select
                  value={effectiveTargetSnapshot?.id ?? ''}
                  onChange={(e) => {
                    const nextId = e.target.value
                    const targetSnap = charSnapshots.find((s) => s.id === nextId)
                    setPendingCapture((prev) =>
                      prev
                        ? {
                            ...prev,
                            targetSnapshotId: nextId,
                            presetNo: targetSnap?.presetNo ?? prev.presetNo
                          }
                        : null
                    )
                  }}
                  aria-label="갱신할 세팅"
                  className={cx(NOTE_INPUT_CLASS, 'w-52 py-1 text-sm')}
                >
                  {charSnapshots.map((snap) => (
                    <option key={snap.id} value={snap.id}>
                      {snap.name}
                      {snap.presetNo ? ` (P${snap.presetNo})` : ''}
                    </option>
                  ))}
                </select>
              </>
            )}
            {pendingHasPresets && (
              <FilterTabs
                size="sm"
                options={EQUIPMENT_PRESET_NOS.map((no) => ({
                  value: String(no) as `${EquipmentPresetNo}`,
                  label: (
                    <>
                      프리셋 {no}
                      {no === pendingCapture.activePresetNo ? (
                        <span className="ml-1 text-[10px] text-emerald-500">ON</span>
                      ) : null}
                    </>
                  )
                }))}
                value={String(pendingCapture.presetNo) as `${EquipmentPresetNo}`}
                onChange={(next) =>
                  setPendingCapture((prev) =>
                    prev ? { ...prev, presetNo: Number(next) as EquipmentPresetNo } : null
                  )
                }
                aria-label="저장할 장비 프리셋"
              />
            )}

            {pendingPresetSummary && (
              <div className="flex flex-wrap items-center gap-1.5">
                {isSelectedActivePreset && pendingCapture.activeCombatPower !== null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold shadow-xs dark:bg-slate-950">
                    <span className="text-[10px] font-medium text-white/60">전투력</span>
                    <span
                      className={cx(
                        'tabular-nums',
                        combatPowerTier(pendingCapture.activeCombatPower).className
                      )}
                    >
                      {formatCombatPowerShort(pendingCapture.activeCombatPower)}
                    </span>
                  </span>
                ) : !isSelectedActivePreset ? (
                  <span className="inline-flex items-center rounded-lg border border-gray-200 bg-white/80 px-2 py-1 text-[11px] font-medium text-gray-500 dark:border-gray-700 dark:bg-gray-800/80 dark:text-gray-400">
                    전투력 미적용
                  </span>
                ) : null}

                {pendingPresetSummary.itemCount === 0 ? (
                  <span className="inline-flex items-center rounded-lg bg-gray-100 px-2 py-1 text-[11px] font-medium text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                    장착 장비 없음
                  </span>
                ) : (
                  <>
                    {pendingPresetSummary.totalStarforce > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100/90 px-2 py-1 text-[11px] font-semibold text-amber-800 tabular-nums dark:bg-amber-900/40 dark:text-amber-300">
                        <Star size={11} className="fill-amber-400 text-amber-400" />
                        {pendingPresetSummary.totalStarforce}성
                      </span>
                    )}
                    {pendingPresetSummary.mesoDropRate > 0 && (
                      <span className="inline-flex items-center rounded-lg bg-emerald-100/90 px-2 py-1 text-[11px] font-semibold text-emerald-700 tabular-nums dark:bg-emerald-900/40 dark:text-emerald-300">
                        메획 {pendingPresetSummary.mesoDropRate}%
                      </span>
                    )}
                    {pendingPresetSummary.itemDropRate > 0 && (
                      <span className="inline-flex items-center rounded-lg bg-sky-100/90 px-2 py-1 text-[11px] font-semibold text-sky-700 tabular-nums dark:bg-sky-900/40 dark:text-sky-300">
                        아획 {pendingPresetSummary.itemDropRate}%
                      </span>
                    )}
                    {pendingPresetSummary.seedRingName && (
                      <span className="inline-flex items-center rounded-lg bg-violet-100/90 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                        {pendingPresetSummary.seedRingName}
                      </span>
                    )}
                    {pendingPresetSummary.reserveRingName && (
                      <span className="inline-flex items-center rounded-lg bg-violet-100/90 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                        {pendingPresetSummary.reserveRingName}
                      </span>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              tone="neutral"
              onClick={() => setPendingCapture(null)}
            >
              취소
            </Button>
            <Button type="submit" size="sm" tone="blue" weight="bold">
              {effectiveCaptureMode === 'refresh' ? (
                <>
                  <RefreshCw size={14} />
                  갱신
                </>
              ) : (
                <>
                  <Check size={14} />
                  저장
                </>
              )}
            </Button>
          </div>
        </form>
      )}

      {comparePair && (
        <EquipmentCompareView
          snapshots={charSnapshots}
          baseId={comparePair.baseId}
          targetId={comparePair.targetId}
          onChangePair={(baseId, targetId) => setComparePair({ baseId, targetId })}
          onClose={() => setComparePair(null)}
        />
      )}

      {/* 위쪽: 선택한 세팅 정보·메모 + 장비창 그리드 + 선택 아이템 메모·상세 */}
      {activeSnapshot && (
        <section ref={detailSectionRef} className="space-y-4 scroll-mt-4">
          <div className="rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-700 dark:bg-gray-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                  {activeSnapshot.worldName && (
                    <WorldIcon worldName={activeSnapshot.worldName} size={14} />
                  )}
                  {activeSnapshot.characterName} · {activeSnapshot.name}
                </span>
                {activeSnapshot.presetNo && (
                  <span className="rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-300">
                    P{activeSnapshot.presetNo}
                  </span>
                )}
                <span className="text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                  기준: {activeSnapshot.snapshotDate}
                </span>
                <span className="text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                  갱신: {formatSavedAt(activeSnapshot.refreshedAt || activeSnapshot.createdAt)}
                </span>
              </div>

              <Button
                size="sm"
                variant="solid"
                tone="slate"
                weight="bold"
                onClick={handleCloseSnapshot}
                aria-label="세팅 닫기"
                className="shrink-0 whitespace-nowrap ring-1 ring-slate-400/40 dark:ring-slate-400/50"
              >
                <X size={14} />
                닫기
              </Button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2.5 dark:border-gray-700">
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                세팅 메모
              </span>
              <input
                type="text"
                value={summaryDraft}
                onChange={(e) => setSummaryDraft(e.target.value)}
                onBlur={() => void handleSaveSummary()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSaveSummary()
                }}
                placeholder="세팅 메모"
                aria-label="세팅 전체 메모"
                className={cx(NOTE_INPUT_CLASS, 'min-w-[220px] flex-1 py-1 text-xs')}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-start justify-center gap-6">
            {/* 왼쪽: 장비 슬롯 그리드 + 메모 모아보기 */}
            <div className="flex flex-col gap-4">
              <div className="flex-shrink-0 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300">
                    {activeSnapshot.worldName && (
                      <WorldIcon worldName={activeSnapshot.worldName} size={13} />
                    )}
                    {activeSnapshot.characterName} · {activeSnapshot.name}
                  </span>
                  <span className="text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                    기준: {activeSnapshot.snapshotDate}
                  </span>
                </div>

                <div
                  style={{
                    display: 'inline-grid',
                    gridTemplateColumns: 'repeat(7, 56px)',
                    gridTemplateRows: 'repeat(6, 76px)',
                    gap: '10px'
                  }}
                >
                  {/* 중앙 캐릭터 영역 */}
                  <div
                    className="relative flex items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-100 dark:border-gray-600 dark:bg-gray-700/50"
                    style={{ gridColumn: '3 / 6', gridRow: '1 / 5' }}
                  >
                    {(selectedChar?.avatarUrl ?? activeSnapshot.avatarUrl) ? (
                      <CharacterImage
                        src={selectedChar?.avatarUrl ?? activeSnapshot.avatarUrl ?? ''}
                        alt={activeSnapshot.characterName}
                        className="h-full w-full object-contain"
                        style={{ transform: 'scale(2.5)', transformOrigin: 'center center' }}
                      />
                    ) : (
                      <Shirt size={32} className="text-gray-300 dark:text-gray-600" />
                    )}
                    <span className="absolute bottom-2 left-1/2 max-w-[90%] -translate-x-1/2 truncate rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {activeSnapshot.characterName}
                    </span>
                  </div>

                  {EQUIPMENT_SLOT_LAYOUT.map((row, rowIdx) =>
                    row.map((slot, colIdx) => {
                      if (rowIdx < 4 && colIdx >= 2 && colIdx <= 4) return null
                      if (slot === null) return null
                      const hasMemo = Boolean(activeSnapshot.itemMemos[slot]?.trim())
                      if (slot === EQUIPMENT_TITLE_SLOT) {
                        return (
                          <div
                            key={`${rowIdx}-${colIdx}`}
                            style={{ gridColumn: colIdx + 1, gridRow: rowIdx + 1 }}
                          >
                            <TitleCell
                              title={activeSnapshot.title ?? null}
                              selected={selectedSlot === EQUIPMENT_TITLE_SLOT}
                              loading={false}
                              extraBadge={
                                hasMemo ? <MemoSlotBadge position="bottom-left" /> : undefined
                              }
                              onClick={() => selectSlotWithFlush(EQUIPMENT_TITLE_SLOT)}
                            />
                          </div>
                        )
                      }
                      const item = slotMap.get(slot)
                      const reserveRingHere =
                        reserveRing?.hostSlot === slot ? reserveRing.ring : null
                      return (
                        <div
                          key={`${rowIdx}-${colIdx}`}
                          style={{ gridColumn: colIdx + 1, gridRow: rowIdx + 1 }}
                        >
                          <SlotCell
                            slotName={slot}
                            item={item}
                            selected={Boolean(item) && selectedSlot === slot}
                            loading={false}
                            extraBadge={
                              hasMemo || reserveRingHere ? (
                                <>
                                  {reserveRingHere && <ReserveRingBadge ring={reserveRingHere} />}
                                  {/* 왼쪽 위에 예비 반지가 있으면 메모는 왼쪽 아래 */}
                                  {hasMemo && (
                                    <MemoSlotBadge
                                      position={reserveRingHere ? 'bottom-left' : 'top-left'}
                                    />
                                  )}
                                </>
                              ) : undefined
                            }
                            onClick={handleSlotItemClick}
                          />
                        </div>
                      )
                    })
                  )}
                </div>
              </div>

              {/* 메모 모아보기 */}
              <div className="w-[464px] max-w-full rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
                    <StickyNote size={14} className="text-amber-500" />
                    메모 모아보기 ({memoEntries.length})
                  </h3>
                </div>
                {memoEntries.length === 0 ? (
                  <p className="text-xs text-gray-400 dark:text-gray-500">
                    등록된 아이템 메모가 없습니다.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {memoEntries.map((entry) => {
                      const active = selectedSlot === entry.slot
                      return (
                        <button
                          key={entry.slot}
                          type="button"
                          onClick={() => selectSlotWithFlush(entry.slot)}
                          className={`flex w-full items-start gap-2.5 rounded-xl border p-2 text-left transition ${
                            active
                              ? 'border-amber-400 bg-amber-50/70 dark:border-amber-500/60 dark:bg-amber-950/30'
                              : 'border-gray-100 bg-gray-50/60 hover:bg-gray-100/70 dark:border-gray-700/70 dark:bg-gray-900/40 dark:hover:bg-gray-700/40'
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
                            {entry.itemIcon ? (
                              <img
                                src={entry.itemIcon}
                                alt={entry.itemName}
                                className="h-6 w-6 object-contain"
                              />
                            ) : (
                              <StickyNote size={13} className="text-gray-400" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-gray-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                                {entry.label}
                              </span>
                              <span className="truncate text-xs font-semibold text-gray-900 dark:text-white">
                                {entry.itemName}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap break-words text-xs text-gray-600 dark:text-gray-300">
                              {entry.memo}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 오른쪽: 아이템 메모 편집 카드 + 아이템 상세 툴팁 */}
            <div className="sticky top-6 flex flex-shrink-0 flex-col gap-3">
              {selectedSlot &&
              (selectedItem || selectedTitle || activeSnapshot.itemMemos[selectedSlot]) ? (
                <>
                  <div className="w-[320px] rounded-xl border border-amber-200 bg-white p-3.5 shadow-sm dark:border-amber-700/50 dark:bg-gray-800">
                    <div className="mb-2 flex items-center gap-2">
                      {selectedMemoItemIcon && (
                        <img
                          src={selectedMemoItemIcon}
                          alt={selectedMemoItemName ?? ''}
                          className="h-7 w-7 shrink-0 rounded border border-gray-200 bg-gray-50 object-contain p-0.5 dark:border-gray-700 dark:bg-gray-900"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          {selectedMemoSlotLabel}
                        </span>
                        <p className="truncate text-xs font-bold text-gray-900 dark:text-white">
                          {selectedMemoItemName}
                        </p>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={slotMemoDraft}
                      onChange={(e) => setSlotMemoDraft(e.target.value)}
                      onBlur={() => void flushSlotMemoDraft()}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault()
                          void handleSaveSlotMemo()
                        }
                      }}
                      placeholder="아이템 메모"
                      aria-label="선택 아이템 메모"
                      className={cx(NOTE_INPUT_CLASS, 'resize-y text-xs')}
                    />
                    <div className="mt-2 flex items-center justify-end gap-1.5">
                      {activeSnapshot.itemMemos[selectedSlot] && (
                        <Button
                          size="xs"
                          variant="soft"
                          tone="rose"
                          disabled={savingMemo}
                          onClick={() => void handleClearSlotMemo()}
                        >
                          메모 삭제
                        </Button>
                      )}
                      <Button
                        size="xs"
                        tone="amber"
                        weight="bold"
                        disabled={
                          savingMemo ||
                          slotMemoDraft.trim() === (activeSnapshot.itemMemos[selectedSlot] ?? '')
                        }
                        onClick={() => void handleSaveSlotMemo()}
                      >
                        메모 저장
                      </Button>
                    </div>
                  </div>

                  {selectedItem && (
                    <ItemTooltip
                      item={selectedItem}
                      reserveRing={
                        reserveRing?.hostSlot === selectedItem.item_equipment_slot
                          ? reserveRing.ring
                          : null
                      }
                    />
                  )}
                  {selectedTitle && <TitleTooltip title={selectedTitle} />}
                </>
              ) : (
                <div className="flex h-[420px] w-[320px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 p-6 text-center text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
                  <Shirt size={28} className="opacity-40" />
                  <p>장비 칸을 클릭하면 아이템 정보와 메모 창이 표시됩니다.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 아래쪽: 저장된 스냅샷 한 줄씩 세팅별 목록 + 페이지 이동 */}
      {charSnapshots.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white py-16 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500">
          <Shirt size={36} className="mb-3 opacity-30" />
          <p className="text-sm">
            {selectableCharacters.length === 0
              ? '등록된 캐릭터가 없습니다.'
              : '저장된 장비 스냅샷이 없습니다.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-700 dark:bg-gray-800">
          <div className="space-y-1.5">
            {snapshotPagination.items.map((snap) => {
              const active = snap.id === activeSnapshot?.id
              const isRenamingRow = renamingId === snap.id
              const memoCount = Object.keys(snap.itemMemos).length
              const rowRefreshDue = isSnapshotRefreshDue(snap)

              return (
                <div
                  key={snap.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                    active
                      ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400/70 dark:bg-blue-950/30'
                      : 'border-gray-200 bg-gray-50/70 hover:bg-gray-100/70 dark:border-gray-700 dark:bg-gray-900/40 dark:hover:bg-gray-700/40'
                  }`}
                >
                  {isRenamingRow ? (
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSaveRename(snap.id)
                          if (e.key === 'Escape') setRenamingId(null)
                        }}
                        aria-label="세팅 이름 수정"
                        className={cx(NOTE_INPUT_CLASS, 'max-w-[240px] flex-1 py-1 text-xs')}
                        autoFocus
                      />
                      <Button size="xs" tone="blue" onClick={() => void handleSaveRename(snap.id)}>
                        확인
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        tone="neutral"
                        onClick={() => setRenamingId(null)}
                      >
                        취소
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSelectSnapshot(snap.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          active ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'
                        }`}
                      />
                      <span
                        className={`max-w-[200px] shrink-0 truncate text-xs font-bold ${
                          active
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-gray-800 dark:text-gray-100'
                        }`}
                      >
                        {snap.name}
                      </span>
                      {snap.presetNo && (
                        <span className="shrink-0 rounded bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-300">
                          P{snap.presetNo}
                        </span>
                      )}
                      {memoCount > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                          메모 {memoCount}
                        </span>
                      )}
                      {rowRefreshDue && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          30일 경과
                        </span>
                      )}
                      {snap.summaryMemo && (
                        <span className="min-w-0 flex-1 truncate text-xs text-gray-500 dark:text-gray-400">
                          {snap.summaryMemo}
                        </span>
                      )}
                    </button>
                  )}

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="hidden text-[11px] text-gray-400 tabular-nums sm:inline dark:text-gray-500">
                      {formatSavedAt(snap.refreshedAt || snap.createdAt)}
                    </span>

                    <RowActions
                      editLabel="이름 수정"
                      editTitle="이름 수정"
                      onEdit={
                        !isRenamingRow
                          ? () => {
                              setRenameText(snap.name)
                              setRenamingId(snap.id)
                            }
                          : undefined
                      }
                      deleteLabel="세팅 삭제"
                      confirmingDelete={confirmingDeleteId === snap.id}
                      onRequestDelete={() => setConfirmingDeleteId(snap.id)}
                      onConfirmDelete={() => void handleDeleteSnapshot(snap)}
                      onCancelDelete={() => setConfirmingDeleteId(null)}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <PaginationBar
            page={snapshotPagination.page}
            totalPages={snapshotPagination.totalPages}
            onPageChange={setSnapshotPage}
            ariaLabel="착용 장비 목록 페이지 이동"
            className="mt-2 pt-2.5"
          />
        </div>
      )}

      <NexonAttribution />
    </div>
  )
}
