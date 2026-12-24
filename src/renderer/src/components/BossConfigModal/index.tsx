import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useCharacterStore } from '../../stores/characterStore'
import { useShallow } from 'zustand/react/shallow'
import { usePresetStore } from '../../stores/presetStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { notifyUndoable } from '../../stores/noticeStore'
import {
  ALL_BOSSES,
  BOSS_MAP,
  bossKey,
  CHARACTER_WEEKLY_BOSS_LIMIT,
  countSeasonBossPriceOverrides,
  getBossEntryLevel,
  normalizeSeasonBossPrices,
  resolveSeasonBossPrice,
  sortBossNames,
  type BossListSort,
  type NormalizedSeasonBossPrices
} from '../../utils/bossData'
import { getBossImageUrl, getBossMaxPartySize } from '../../registries/boss'
import { applySavedPreset, mergeEditedBosses, toggleBossSelection } from '../../utils/bossEntryEdit'
import { isSeasonBossOver } from '@shared/bossRegistry'
import { toKstDateStr } from '@shared/kstTime'
import { migrateCharacterBossEntries } from '@shared/seasonBossMigration'
import type { Character, CharacterBossEntry, Difficulty, ResetType } from '@shared/types'
import {
  Settings,
  X,
  BookOpen,
  AlertTriangle,
  Info,
  Pencil,
  RotateCcw,
  ArrowDown,
  ArrowUp,
  ListOrdered,
  Search,
  Check,
  Minus,
  Plus,
  type LucideIcon
} from 'lucide-react'
import { useBossMap } from '../../hooks/useBossMap'
import { formatMeso, calcCrystalIncome } from '../../utils/incomeCalculator'
import { getEntryClearState, getNow } from '../../utils/resetTracker'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from '../Common/CharacterImage'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import WorldIcon from '../Common/WorldIcon'
import ManualModeConfirmDialog from '../Common/ManualModeConfirmDialog'
import { HeaderToolbar, HeaderToolButton } from '../Common/HeaderToolbar'
import PresetView from './PresetView'
import SelectedBossSidebar from './SelectedBossSidebar'
import {
  DIFFICULTY_ACCENT_BAR,
  filterBossNames,
  hasClearedOrLockedMonthlyBoss,
  serializeSelection,
  summarizeSelectedBosses
} from './bossConfigHelpers'
import {
  FIXED_BOSS_PRESETS,
  applyFixedPreset,
  type FixedBossPreset
} from '../../utils/fixedBossPresets'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import {
  Button,
  Callout,
  DIFFICULTY_CHIP_FALLBACK,
  DIFFICULTY_FILL,
  DIFFICULTY_FILL_BORDER,
  DIFFICULTY_TEXT_SHADOW,
  FilterTabs,
  IconButton,
  ModalFooter,
  ModalHeader,
  ModalToolbar,
  ModeSwitch,
  cx,
  isDifficulty,
  type FilterTabOption
} from '../../design-system'

const TABS: FilterTabOption<ResetType>[] = [
  { label: '주간', value: 'weekly' },
  { label: '일간', value: 'daily' },
  { label: '월간', value: 'monthly' },
  { label: '시즌', value: 'seasonal' }
]

/** 헤더 제목의 이름 | 레벨 | 직업 사이 구분선 */
const HEADER_DIVIDER_CLASS = 'h-3.5 w-px shrink-0 bg-gray-300 dark:bg-gray-600'

/** 보스 목록 정렬 단추: 누르면 다음 정렬로, 정렬마다 글자·아이콘 */
const BOSS_SORT_NEXT: Record<BossListSort, BossListSort> = {
  default: 'default-reverse',
  'default-reverse': 'desc',
  desc: 'asc',
  asc: 'default'
}
const BOSS_SORT_LABEL: Record<BossListSort, string> = {
  default: '기본 순',
  'default-reverse': '기본 역순',
  desc: '높은 순',
  asc: '낮은 순'
}
const BOSS_SORT_ICON: Record<BossListSort, LucideIcon> = {
  default: ListOrdered,
  'default-reverse': ListOrdered,
  desc: ArrowDown,
  asc: ArrowUp
}

/**
 * 결정 가격 직접 수정 칸 (가격 수정 모드). 입력 중에는 저장하지 않고, 칸을 벗어나거나 Enter를 누르면 저장한다.
 * 비우거나 0이면 앱 가격으로 되돌린다
 */
function PriceEditField({
  label,
  difficulty,
  basePrice,
  price,
  overridden,
  onCommit
}: {
  /** 화면 낭독기용 이름 (예: 유피테르 노멀) */
  label: string
  difficulty: string
  /** 앱 기본 가격 */
  basePrice: number
  /** 지금 쓰는 가격 (직접 넣었으면 그 가격) */
  price: number
  overridden: boolean
  onCommit: (price: number | null) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState(() => (price > 0 ? formatMesoInput(String(price)) : ''))

  function commit(): void {
    const next = parseMesoInput(draft)
    if (next > 0) {
      onCommit(next)
      return
    }
    setDraft(formatMesoInput(String(basePrice)))
    onCommit(null)
  }

  return (
    <div className="flex items-center gap-1 pb-3.5">
      <span
        className={`rounded-md border-2 px-1.5 py-0.5 text-[11px] font-semibold ${selectedDifficultyClass(difficulty)}`}
        style={{
          textShadow: DIFFICULTY_TEXT_SHADOW[difficulty as keyof typeof DIFFICULTY_TEXT_SHADOW]
        }}
      >
        {difficulty}
      </span>
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(formatMesoInput(e.target.value))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          aria-label={`${label} 결정 가격`}
          title={`앱 가격 ${formatMeso(basePrice)}`}
          className={`w-28 rounded-md border px-2 py-1 text-xs font-semibold tabular-nums focus:ring-1 focus:ring-blue-500 focus:outline-none ${
            overridden
              ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/70 dark:bg-amber-950/40 dark:text-amber-200'
              : 'border-gray-300 bg-white text-slate-900 dark:border-gray-600 dark:bg-gray-800 dark:text-slate-100'
          }`}
        />
        <KoreanAmountHint value={draft} />
      </div>
      {overridden && (
        <IconButton
          icon={RotateCcw}
          tone="muted"
          size="xs"
          iconSize={12}
          aria-label={`${label} 앱 가격으로 되돌리기`}
          title={`앱 가격 ${formatMeso(basePrice)}으로 되돌리기`}
          onClick={() => {
            setDraft(formatMesoInput(String(basePrice)))
            onCommit(null)
          }}
        />
      )}
    </div>
  )
}

/** 파티 인원 원클릭 스테퍼 (− N인 +) */
function PartyStepper({
  bossName,
  value,
  max,
  onChange
}: {
  bossName: string
  value: number
  max: number
  onChange: (next: number) => void
}): React.JSX.Element {
  return (
    <div
      className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50/80 dark:border-gray-700 dark:bg-gray-800"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={value <= 1}
        aria-label={`${bossName} 파티원 줄이기`}
        onClick={() => onChange(Math.max(1, value - 1))}
        className="flex h-6 w-5 items-center justify-center rounded-l-lg text-slate-500 transition hover:bg-gray-200/70 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer dark:text-slate-400 dark:hover:bg-gray-700 dark:hover:text-white"
      >
        <Minus size={11} />
      </button>
      <span
        aria-label={`${bossName} 파티원 수`}
        className={cx(
          'min-w-[28px] text-center text-xs font-semibold tabular-nums',
          value > 1 ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-700 dark:text-slate-200'
        )}
      >
        {value}인
      </span>
      <button
        type="button"
        disabled={value >= max}
        aria-label={`${bossName} 파티원 늘리기`}
        onClick={() => onChange(Math.min(max, value + 1))}
        className="flex h-6 w-5 items-center justify-center rounded-r-lg text-slate-500 transition hover:bg-gray-200/70 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer dark:text-slate-400 dark:hover:bg-gray-700 dark:hover:text-white"
      >
        <Plus size={11} />
      </button>
    </div>
  )
}

/** 선택한 난이도 칩 색 (알 수 없는 난이도는 파랑) */
function selectedDifficultyClass(difficulty: string): string {
  return isDifficulty(difficulty)
    ? cx(DIFFICULTY_FILL_BORDER[difficulty], DIFFICULTY_FILL[difficulty])
    : DIFFICULTY_CHIP_FALLBACK
}

export default function BossConfigModal({
  character,
  onClose
}: {
  character: Character
  onClose: () => void
}): React.JSX.Element {
  const { setBosses, setBossTrackingMode } = useCharacterStore(
    useShallow((state) => ({
      setBosses: state.setBosses,
      setBossTrackingMode: state.setBossTrackingMode
    }))
  )
  const liveCharacter =
    useCharacterStore((state) => state.characters.find((c) => c.id === character.id)) ?? character
  const isAutoMode = liveCharacter.bossMode === 'auto'

  const { presets, savePreset, deletePreset, renamePreset, restorePresets } = usePresetStore(
    useShallow((state) => ({
      presets: state.presets,
      savePreset: state.savePreset,
      deletePreset: state.deletePreset,
      renamePreset: state.renamePreset,
      restorePresets: state.restorePresets
    }))
  )
  const {
    seasonBossPrices,
    setSeasonBossPrices,
    bossPriceOverrides,
    setBossPriceOverride,
    clearBossPriceOverrides
  } = useSettingsStore(
    useShallow((state) => ({
      seasonBossPrices: state.seasonBossPrices,
      setSeasonBossPrices: state.setSeasonBossPrices,
      bossPriceOverrides: state.bossPriceOverrides,
      setBossPriceOverride: state.setBossPriceOverride,
      clearBossPriceOverrides: state.clearBossPriceOverrides
    }))
  )
  // 직접 넣은 결정 가격을 반영한 보스 맵 (시즌 보스는 이 팝업의 입력값을 쓴다)
  const pricedBossMap = useBossMap()
  /** 결정 가격 직접 수정 모드 (패치가 아직 앱에 반영되지 않았을 때) */
  const [editingPrices, setEditingPrices] = useState(false)
  const [tab, setTab] = useState<ResetType>('weekly')
  /** 보스 목록 정렬: 기본 순(최신 보스가 위) → 기본 역순 → 결정 가격 높은 순 → 낮은 순 */
  const [bossSort, setBossSort] = useState<BossListSort>('default')
  const [searchQuery, setSearchQuery] = useState('')
  // 자동 모드는 스케줄러에 등록된 보스만 다루므로 선택한 보스만 먼저 보여 준다
  const [onlySelected, setOnlySelected] = useState(isAutoMode)
  const [entries, setEntries] = useState<CharacterBossEntry[]>(() =>
    migrateCharacterBossEntries([...character.bosses])
  )
  const [showPresetPanel, setShowPresetPanel] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [showManualConfirm, setShowManualConfirm] = useState(false)
  const [confirmAction, setConfirmAction] = useState<{
    title?: string
    message: string
    confirmLabel?: string
    onConfirm: () => void
  } | null>(null)
  const [seasonPrices, setSeasonPrices] = useState<NormalizedSeasonBossPrices>(() =>
    normalizeSeasonBossPrices(seasonBossPrices)
  )
  const overrideCount =
    Object.keys(bossPriceOverrides).length + countSeasonBossPriceOverrides(seasonPrices)

  const isDirty = useMemo(
    () => serializeSelection(entries) !== serializeSelection(liveCharacter.bosses),
    [entries, liveCharacter.bosses]
  )

  /** 저장하지 않은 변경이 있으면 한 번 더 확인하고 닫는다 */
  const requestClose = useCallback((): void => {
    if (!isDirty) {
      onClose()
      return
    }
    setConfirmAction({
      title: '저장하지 않은 변경',
      message: '변경한 보스 설정이 저장되지 않았습니다.\n변경사항을 버리고 닫을까요?',
      confirmLabel: '버리고 닫기',
      onConfirm: onClose
    })
  }, [isDirty, onClose])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (confirmAction) {
        setConfirmAction(null)
        return
      }
      if (showManualConfirm) {
        setShowManualConfirm(false)
        return
      }
      requestClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmAction, showManualConfirm, requestClose])

  /** 모드를 바꾸고 바뀐 보스 목록을 돌려준다 (실패하면 null) */
  async function switchMode(targetMode: 'manual' | 'auto'): Promise<CharacterBossEntry[] | null> {
    if (isSyncing) return null
    setIsSyncing(true)
    try {
      const res = await setBossTrackingMode(character.id, targetMode)
      if (!res.success) {
        if (res.error) alert(res.error)
        return null
      }
      const updated = useCharacterStore.getState().characters.find((c) => c.id === character.id)
      if (!updated) return null
      setEntries([...updated.bosses])
      setOnlySelected(targetMode === 'auto')
      return updated.bosses
    } finally {
      setIsSyncing(false)
    }
  }

  async function handleToggleMode(): Promise<void> {
    if (isAutoMode) {
      setShowManualConfirm(true)
      return
    }
    await switchMode('auto')
  }

  function setSeasonPrice(
    bossName: string,
    difficulty: 'normal' | 'hard' | 'extreme',
    num: number
  ): void {
    const currentBoss = seasonPrices.byBoss[bossName] ?? { normal: 0, hard: 0, extreme: 0 }
    const next: NormalizedSeasonBossPrices = {
      byBoss: {
        ...seasonPrices.byBoss,
        [bossName]: { ...currentBoss, [difficulty]: num }
      }
    }
    setSeasonPrices(next)
    setSeasonBossPrices(next)
  }

  /** 직접 넣은 가격을 시즌 보스까지 모두 앱 가격으로 되돌린다 */
  async function resetAllPrices(): Promise<void> {
    await clearBossPriceOverrides()
    setSeasonPrices(normalizeSeasonBossPrices(useSettingsStore.getState().seasonBossPrices))
  }

  function getEntry(key: string): CharacterBossEntry | undefined {
    return entries.find((e) => e.bossKey === key)
  }

  function maxPartySizeOf(candidate: string): number {
    const template = BOSS_MAP.get(candidate)
    return template ? getBossMaxPartySize(template.name, template.difficulty) : 6
  }

  function executeToggleBoss(key: string): void {
    setEntries((prev) =>
      toggleBossSelection(prev, key, (candidate) => BOSS_MAP.get(candidate), maxPartySizeOf)
    )
  }

  function toggleBoss(key: string, bossName: string): void {
    if (isAutoMode) {
      setConfirmAction({
        title: '자동 모드 안내',
        confirmLabel: '확인',
        message:
          '현재 자동 모드(인게임 스케줄러 연동)입니다.\n보스 등록 및 해제는 인게임 메이플 스케줄러에서 관리됩니다.\n직접 편집하려면 상단 모드를 [수동]으로 전환해 주세요.',
        onConfirm: () => {}
      })
      return
    }

    const isMonthly = BOSS_MAP.get(key)?.resetType === 'monthly'

    if (isMonthly) {
      const currentEntry = entries.find((e) => {
        const t = BOSS_MAP.get(e.bossKey)
        return t && t.name === bossName
      })
      const isExistingSelected = !!getEntry(key)

      if (currentEntry) {
        const clearState = getEntryClearState(currentEntry, 'monthly')
        const hasHistory =
          clearState === 'cleared' || clearState === 'locked' || currentEntry.isCleared

        if (hasHistory) {
          const actionText = isExistingSelected ? '삭제' : '난이도를 변경'
          setConfirmAction({
            message: `월간 보스(${bossName})를 ${actionText}하면 기존 클리어 기록 및 잠금 상태가 초기화됩니다.\n계속 진행하시겠습니까?`,
            onConfirm: () => executeToggleBoss(key)
          })
          return
        }
      }
    }

    executeToggleBoss(key)
  }

  function handleClearAll(): void {
    if (isAutoMode || entries.length === 0) return
    const hasMonthlyClear =
      hasClearedOrLockedMonthlyBoss(entries) || hasClearedOrLockedMonthlyBoss(liveCharacter.bosses)
    setConfirmAction({
      title: '선택한 보스 전체 해제',
      confirmLabel: '전체 해제',
      message: hasMonthlyClear
        ? '선택한 보스를 모두 해제하면 월간 보스의 클리어 기록 및 잠금 상태가 초기화됩니다.\n계속 진행하시겠습니까?'
        : `선택한 보스 ${entries.length}개를 모두 해제할까요?`,
      onConfirm: () => setEntries([])
    })
  }

  function handleApplyPreset(
    buildBosses: (base: CharacterBossEntry[]) => CharacterBossEntry[],
    monthlyChanges = true
  ): void {
    if (isAutoMode) {
      setConfirmAction({
        title: '수동 모드로 전환',
        confirmLabel: '전환하고 적용',
        message: '프리셋을 적용하면 수동 모드로 전환됩니다.\n계속 진행하시겠습니까?',
        onConfirm: () => {
          void switchMode('manual').then((manualBosses) => {
            if (manualBosses) applyPresetTo(manualBosses, manualBosses, buildBosses, monthlyChanges)
          })
        }
      })
      return
    }

    applyPresetTo(entries, liveCharacter.bosses, buildBosses, monthlyChanges)
  }

  function applyPresetTo(
    base: CharacterBossEntry[],
    saved: CharacterBossEntry[],
    buildBosses: (base: CharacterBossEntry[]) => CharacterBossEntry[],
    monthlyChanges: boolean
  ): void {
    const presetBosses = buildBosses(base)
    const hasMonthlyClear =
      monthlyChanges &&
      (hasClearedOrLockedMonthlyBoss(base) || hasClearedOrLockedMonthlyBoss(saved))
    const apply = (): void => {
      setEntries([...presetBosses])
      setShowPresetPanel(false)
      setTab('weekly')
    }

    if (hasMonthlyClear) {
      setConfirmAction({
        message:
          '프리셋을 적용하면 월간 보스의 기존 클리어 기록 및 잠금 상태가 초기화될 수 있습니다.\n계속 진행하시겠습니까?',
        onConfirm: apply
      })
      return
    }

    apply()
  }

  function handleApplyFixedPreset(preset: FixedBossPreset): void {
    handleApplyPreset(
      (base) => applyFixedPreset(base, preset, (key) => pricedBossMap.get(key)?.resetType),
      preset.bosses.some((boss) => boss.resetType === 'monthly')
    )
  }

  function handleDeletePreset(presetId: string): void {
    const before = usePresetStore.getState().presets
    const target = before.find((preset) => preset.id === presetId)
    if (!target) return
    deletePreset(presetId)
    const after = usePresetStore.getState().presets
    notifyUndoable(`${target.name} 프리셋 삭제`, () => restorePresets(before, after))
  }

  function setPartySize(key: string, size: number): void {
    setEntries((prev) => prev.map((e) => (e.bossKey === key ? { ...e, partySize: size } : e)))
  }

  function handleSave(): void {
    const latest = useCharacterStore.getState().characters.find((c) => c.id === character.id)
    setBosses(
      character.id,
      mergeEditedBosses(latest?.bosses ?? character.bosses, entries, latest?.bossMode === 'auto')
    )
    onClose()
  }

  const effectivePrice = useCallback(
    (boss: { name: string; difficulty: string; price: number; resetType?: ResetType }): number => {
      const key = bossKey(boss.name, boss.difficulty)
      const resetType = boss.resetType ?? BOSS_MAP.get(key)?.resetType
      if (resetType === 'seasonal') {
        return (
          resolveSeasonBossPrice(seasonPrices, boss.name, boss.difficulty as Difficulty) ??
          boss.price
        )
      }
      return pricedBossMap.get(key)?.price ?? boss.price
    },
    [pricedBossMap, seasonPrices]
  )

  // 지금 탭의 보스 목록 (정렬 + 검색 + 선택만 보기)
  const tabBosses = useMemo(() => ALL_BOSSES.filter((b) => b.resetType === tab), [tab])
  const today = toKstDateStr(getNow())
  const sortedBossNames = useMemo(() => {
    const names = sortBossNames(tabBosses, effectivePrice, bossSort)
    // 지난 시즌 보스는 어느 정렬이든 아래로 모은다
    return [
      ...names.filter((name) => !isSeasonBossOver(name, today)),
      ...names.filter((name) => isSeasonBossOver(name, today))
    ]
  }, [tabBosses, effectivePrice, bossSort, today])
  const selectedTabBossNames = useMemo(() => {
    const set = new Set<string>()
    for (const entry of entries) {
      const template = BOSS_MAP.get(entry.bossKey)
      if (template && template.resetType === tab) set.add(template.name)
    }
    return set
  }, [entries, tab])
  const visibleBossNames = useMemo(
    () => filterBossNames(sortedBossNames, searchQuery, onlySelected, selectedTabBossNames),
    [sortedBossNames, searchQuery, onlySelected, selectedTabBossNames]
  )

  const SortIcon = BOSS_SORT_ICON[bossSort]

  // 선택한 보스 전체 요약 (주간 한도·주기별·툴바 수익)
  const summary = useMemo(
    () =>
      summarizeSelectedBosses(
        entries,
        (key) => BOSS_MAP.get(key),
        (boss) => (isSeasonBossOver(boss.name, today) ? 0 : effectivePrice(boss))
      ),
    [entries, effectivePrice, today]
  )
  const weeklyAtLimit = summary.weeklyCount >= CHARACTER_WEEKLY_BOSS_LIMIT
  const selectedSeasonalKey =
    entries.find((e) => BOSS_MAP.get(e.bossKey)?.resetType === 'seasonal')?.bossKey ?? null

  const tabKeys = useMemo(
    () => new Set(tabBosses.map((boss) => bossKey(boss.name, boss.difficulty))),
    [tabBosses]
  )
  const selectedTabCount = entries.filter((entry) => tabKeys.has(entry.bossKey)).length
  const hasActiveFilter = searchQuery.trim().length > 0 || onlySelected

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={requestClose}
    >
      {/* 높이 962px = 보스 12줄이 다 보이는 크기 (자동 모드 안내 줄 포함). 창이 작으면 창에 맞춘다 */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="boss-config-title boss-config-kind"
        className="flex h-[962px] max-h-full w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-[color-mix(in_oklab,var(--color-gray-900),var(--color-gray-800))]"
        onClick={(e) => e.stopPropagation()}
      >
        <ModalHeader compact>
          <div className="flex min-w-0 items-center gap-3">
            {/* 캐릭터 얼굴 확대 아바타 */}
            {liveCharacter.avatarUrl ? (
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-100 shadow-2xs dark:border-gray-700 dark:bg-gray-800">
                <CharacterImage
                  face
                  src={liveCharacter.avatarUrl}
                  alt={character.name}
                  className={`${CHARACTER_FACE_CLASS} pointer-events-none`}
                />
              </div>
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-gray-100 text-blue-600 dark:border-gray-700 dark:bg-gray-800 dark:text-blue-400">
                <Settings size={18} />
              </span>
            )}
            <div className="min-w-0">
              <p
                id="boss-config-kind"
                className="text-[11px] leading-4 font-semibold text-slate-500 dark:text-slate-400"
              >
                보스 설정
              </p>
              <h3
                id="boss-config-title"
                className="flex min-w-0 items-center gap-2 text-[15px] leading-5 font-bold text-slate-900 dark:text-white"
              >
                <span className="truncate">{character.name}</span>
                {liveCharacter.worldName && (
                  <>
                    <span aria-hidden className={HEADER_DIVIDER_CLASS} />
                    <span className="flex shrink-0 items-center gap-1">
                      <WorldIcon worldName={liveCharacter.worldName} size={14} />
                      {liveCharacter.worldName}
                    </span>
                  </>
                )}
                {liveCharacter.level ? (
                  <>
                    <span aria-hidden className={HEADER_DIVIDER_CLASS} />
                    <span className="shrink-0 tabular-nums">Lv.{liveCharacter.level}</span>
                  </>
                ) : null}
                {liveCharacter.className && (
                  <>
                    <span aria-hidden className={HEADER_DIVIDER_CLASS} />
                    <span className="min-w-0 truncate">{liveCharacter.className}</span>
                  </>
                )}
              </h3>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ModeSwitch
              auto={isAutoMode}
              onToggle={handleToggleMode}
              disabled={isSyncing}
              className="h-8"
            />
            <HeaderToolbar size="sm">
              <HeaderToolButton
                icon={Pencil}
                iconClassName="text-amber-500 dark:text-amber-400"
                compact
                active={editingPrices && !showPresetPanel}
                activeClassName="bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-200 dark:hover:bg-amber-950/80"
                aria-pressed={editingPrices && !showPresetPanel}
                onClick={() => {
                  if (showPresetPanel) {
                    setShowPresetPanel(false)
                    setEditingPrices(true)
                  } else {
                    setEditingPrices((v) => !v)
                  }
                }}
                title="결정 가격 직접 수정"
                className="font-semibold"
              >
                <span>가격 수정</span>
                {overrideCount > 0 && (
                  <span className="rounded-full bg-amber-500/15 px-1.5 text-[10px] font-bold text-amber-700 tabular-nums dark:text-amber-300">
                    {overrideCount}
                  </span>
                )}
              </HeaderToolButton>
              <HeaderToolButton
                icon={BookOpen}
                iconClassName="text-indigo-500 dark:text-indigo-400"
                compact
                active={showPresetPanel}
                activeClassName="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-950/80"
                aria-pressed={showPresetPanel}
                onClick={() => setShowPresetPanel((v) => !v)}
                title="보스 라인 프리셋"
                className="font-semibold"
              >
                <span>프리셋</span>
                <span
                  className={cx(
                    'rounded-full px-1.5 text-[10px] font-bold tabular-nums',
                    showPresetPanel
                      ? 'bg-indigo-600/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200'
                      : 'bg-gray-100 text-slate-600 dark:bg-gray-700 dark:text-slate-300'
                  )}
                >
                  {FIXED_BOSS_PRESETS.length}
                </span>
              </HeaderToolButton>
            </HeaderToolbar>
            <span aria-hidden className="mx-0.5 h-5 w-px bg-gray-200 dark:bg-gray-700" />
            <IconButton icon={X} tone="muted" size="xs" aria-label="닫기" onClick={requestClose} />
          </div>
        </ModalHeader>

        {/* 자동 모드 안내 띠 (모드 스위치가 있는 헤더 바로 아래) */}
        {isAutoMode && (
          <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-blue-200 bg-blue-50 px-5 text-xs text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
            <Info size={13} className="shrink-0" />
            <strong className="font-semibold">스케줄러 자동 연동 중</strong>
            <span aria-hidden className="text-blue-400 dark:text-blue-400/70">
              ·
            </span>
            <span>파티원 수만 변경 가능</span>
          </div>
        )}

        {/* 툴바: 보스 주기 · 요약 */}
        <ModalToolbar>
          <FilterTabs
            variant="solid"
            options={TABS}
            value={tab}
            onChange={(next) => {
              setTab(next)
              setShowPresetPanel(false)
            }}
            aria-label="보스 주기"
          />

          {/* 요약: 선택 수 · 주간(시즌 포함) · 월간 · 한달(4주) 수익 (주간·시즌 4주 + 월간 보스) */}
          <div className="flex shrink-0 items-baseline gap-3 tabular-nums">
            <span
              className={cx(
                'text-sm font-bold',
                tab === 'weekly' && weeklyAtLimit
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-700 dark:text-slate-200'
              )}
              title={
                tab === 'weekly' && weeklyAtLimit
                  ? '주간 결정 12마리 도달 · 다른 보스 해제 후 추가 가능'
                  : undefined
              }
            >
              {tab === 'weekly'
                ? `${summary.weeklyCount}/${CHARACTER_WEEKLY_BOSS_LIMIT}`
                : tab === 'seasonal'
                  ? `${selectedTabCount}/1`
                  : `${selectedTabCount}개`}
            </span>
            <span aria-hidden className="h-4 w-px self-center bg-gray-200 dark:bg-gray-700" />
            <span className="flex items-baseline gap-1.5" title="주간·시즌 보스 예상 수익">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                주간
              </span>
              <span
                data-summary-income="weekly"
                className="text-lg font-bold text-violet-500 dark:text-violet-300"
              >
                {formatMeso(summary.weeklyIncome + summary.seasonalIncome)}
              </span>
            </span>
            <span aria-hidden className="h-4 w-px self-center bg-gray-200 dark:bg-gray-700" />
            <span className="flex items-baseline gap-1.5" title="월간 보스 예상 수익">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                월간
              </span>
              <span
                data-summary-income="monthly"
                className="text-lg font-bold text-amber-500/90 dark:text-yellow-200"
              >
                {formatMeso(summary.monthlyIncome)}
              </span>
            </span>
            <span aria-hidden className="h-4 w-px self-center bg-gray-200 dark:bg-gray-700" />
            <span
              className="flex items-baseline gap-1.5"
              title="주간·시즌 4주 + 월간 보스 예상 수익"
            >
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                한달(4주)
              </span>
              <span
                data-summary-income="month-total"
                className="text-lg font-bold text-emerald-500 dark:text-emerald-400"
              >
                {formatMeso(summary.estimatedMonthlyTotal)}
              </span>
            </span>
          </div>
        </ModalToolbar>

        {/* 본문: 프리셋 화면 또는 (왼쪽 보스 목록 + 오른쪽 선택한 보스 요약) */}
        <div className="flex min-h-0 flex-1">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col px-5 pt-3">
            {/* 시즌 보스 결정 가격 안내 (가격 수정을 켜기 전) */}
            {!showPresetPanel && !editingPrices && tab === 'seasonal' && (
              <Callout tone="info" icon={Info} size="sm" className="mb-2.5">
                <strong>시즌 보스 가격</strong> · 상단 [가격 수정]에서 변경 · 1인 기준 · 명의당 주
                1회 · 주간 12마리 한도 제외 · 1종 선택
              </Callout>
            )}

            {/* 결정 가격 직접 수정 안내 */}
            {!showPresetPanel && editingPrices && (
              <Callout tone="warning" icon={Pencil} size="sm" className="mb-2.5">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>결정 가격 직접 수정</strong> · 입력 후 칸을 벗어나면 저장
                  </span>
                  {overrideCount > 0 && (
                    <Button
                      variant="ghost"
                      tone="neutral"
                      size="sm"
                      icon={RotateCcw}
                      onClick={() => void resetAllPrices()}
                    >
                      모두 앱 가격으로
                    </Button>
                  )}
                </span>
              </Callout>
            )}

            {/* 프리셋 화면 */}
            {showPresetPanel && (
              <PresetView
                presets={presets}
                currentEntries={entries}
                onApplyFixed={handleApplyFixedPreset}
                onApplySaved={(preset) =>
                  handleApplyPreset((base) => applySavedPreset(base, preset.bosses, maxPartySizeOf))
                }
                onSave={(name) => savePreset(name, entries)}
                onRename={renamePreset}
                onDelete={handleDeletePreset}
              />
            )}

            {/* 월간 보스 주의 */}
            {!showPresetPanel && tab === 'monthly' && (
              <Callout tone="warning" icon={AlertTriangle} size="sm" className="mb-2.5">
                <strong>월간 보스 주의</strong> · 변경·삭제 시 클리어/잠금 상태 초기화
              </Callout>
            )}

            {/* 보스 목록 영역 */}
            <div
              className={cx('min-h-0 flex-1 flex-col pb-2', showPresetPanel ? 'hidden' : 'flex')}
            >
              {/* 검색 · 선택만 보기 · 정렬 바 (보스가 3종 이상인 탭에서만 표시) */}
              {(sortedBossNames.length > 2 || hasActiveFilter) && (
                <div className="mb-2.5 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-40 flex-1">
                    <Search
                      size={13}
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="보스 검색 (초성 지원)..."
                      aria-label="보스 검색"
                      className="w-full rounded-lg border border-gray-200 bg-gray-50/70 py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-gray-400 focus:bg-white focus:outline-none dark:border-gray-700 dark:bg-gray-800/80 dark:text-slate-100 dark:focus:border-gray-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="검색어 지우기"
                        onClick={() => setSearchQuery('')}
                        className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer dark:hover:text-slate-200"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-pressed={onlySelected}
                    onClick={() => setOnlySelected((v) => !v)}
                    className={cx(
                      'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer',
                      onlySelected
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-blue-400 dark:bg-blue-500/20 dark:text-blue-200'
                        : 'border-gray-200 bg-white text-slate-700 hover:border-gray-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-slate-300 dark:hover:border-gray-600'
                    )}
                  >
                    {onlySelected && <Check size={12} strokeWidth={2.5} />}
                    <span>선택만 보기</span>
                    <span className="tabular-nums opacity-75">{selectedTabCount}</span>
                  </button>

                  <button
                    type="button"
                    data-boss-sort={bossSort}
                    onClick={() => setBossSort((current) => BOSS_SORT_NEXT[current])}
                    title="정렬 바꾸기"
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-gray-300 hover:bg-gray-50 cursor-pointer dark:border-gray-700 dark:bg-gray-800 dark:text-slate-200 dark:hover:border-gray-600"
                  >
                    <SortIcon size={12} className="text-blue-600 dark:text-blue-400" />
                    <span>{BOSS_SORT_LABEL[bossSort]}</span>
                  </button>
                </div>
              )}

              {/* 열 머리글 */}
              <div className="grid grid-cols-[minmax(0,156px)_minmax(0,1fr)_82px_80px] items-center gap-3 px-3 pb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>보스</span>
                <span>난이도 · 결정 가격</span>
                <span className="text-center">파티</span>
                <span className="text-right">1인 수익</span>
              </div>

              {/* 보스 줄 목록 (E2E bossConfig.cjs가 ul > li로 보스 행을 읽는다) */}
              {visibleBossNames.length > 0 ? (
                <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
                  {visibleBossNames.map((name) => {
                    const difficulties = tabBosses.filter((b) => b.name === name)
                    const imageUrl = getBossImageUrl(name)
                    const isOver = isSeasonBossOver(name, today)
                    const selectedBoss = difficulties.find(
                      (d) => !!getEntry(bossKey(d.name, d.difficulty))
                    )
                    const selectedKey = selectedBoss
                      ? bossKey(selectedBoss.name, selectedBoss.difficulty)
                      : null
                    const selectedEntry = selectedKey ? getEntry(selectedKey) : undefined
                    const anyInGroupSelected = !!selectedBoss
                    const entryLevels = difficulties
                      .map((d) => getBossEntryLevel(d.name, d.difficulty))
                      .filter((level): level is number => level !== null)
                    const entryLevel = entryLevels.length > 0 ? Math.min(...entryLevels) : null

                    return (
                      <li
                        key={name}
                        data-selected-difficulty={selectedBoss?.difficulty}
                        className={cx(
                          'relative grid grid-cols-[minmax(0,156px)_minmax(0,1fr)_82px_80px] items-center gap-3 overflow-hidden rounded-xl border px-3 py-1.5 transition',
                          selectedBoss
                            ? 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800/75'
                            : 'border-gray-200 bg-gray-50/40 dark:border-gray-800 dark:bg-gray-900/40'
                        )}
                      >
                        {selectedBoss && (
                          <span
                            aria-hidden="true"
                            className={cx(
                              'absolute inset-y-0 left-0 w-1',
                              DIFFICULTY_ACCENT_BAR[selectedBoss.difficulty]
                            )}
                          />
                        )}

                        {/* 보스 */}
                        <div
                          className={cx(
                            'flex min-w-0 items-center gap-2.5',
                            anyInGroupSelected && 'pl-0.5'
                          )}
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-900 ring-1 ring-black/10 dark:ring-white/10">
                            {imageUrl ? (
                              <img
                                src={imageUrl}
                                alt={name}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none'
                                  e.currentTarget.nextElementSibling?.classList.remove('hidden')
                                }}
                              />
                            ) : null}
                            <span
                              className={`text-xs font-bold text-gray-400 ${imageUrl ? 'hidden' : ''}`}
                            >
                              ?
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p
                              className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100"
                              title={name}
                            >
                              {name}
                            </p>
                            {entryLevel !== null && (
                              <p
                                className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400"
                                title="입장 레벨"
                              >
                                Lv.{entryLevel}
                                {isOver && (
                                  <span className="ml-1.5 rounded bg-gray-200/80 px-1 text-[10px] font-semibold text-slate-600 dark:bg-gray-700 dark:text-slate-300">
                                    지난 시즌
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* 난이도별 결정 가격 */}
                        <div className="flex min-w-0 flex-wrap gap-1.5">
                          {difficulties.map((boss) => {
                            const key = bossKey(boss.name, boss.difficulty)
                            const overridden =
                              boss.resetType === 'seasonal'
                                ? effectivePrice(boss) !== boss.price
                                : key in bossPriceOverrides
                            if (editingPrices && boss.resetType === 'seasonal') {
                              const price = effectivePrice(boss)
                              return (
                                <PriceEditField
                                  key={`${key}:${price}`}
                                  label={`${boss.name} ${boss.difficulty}`}
                                  difficulty={boss.difficulty}
                                  basePrice={boss.price}
                                  price={price}
                                  overridden={overridden}
                                  onCommit={(next) =>
                                    setSeasonPrice(
                                      boss.name,
                                      boss.difficulty === '노멀'
                                        ? 'normal'
                                        : boss.difficulty === '익스트림'
                                          ? 'extreme'
                                          : 'hard',
                                      next === boss.price ? 0 : (next ?? 0)
                                    )
                                  }
                                />
                              )
                            }
                            if (editingPrices) {
                              const price = effectivePrice(boss)
                              return (
                                <PriceEditField
                                  key={`${key}:${price}`}
                                  label={`${boss.name} ${boss.difficulty}`}
                                  difficulty={boss.difficulty}
                                  basePrice={boss.price}
                                  price={price}
                                  overridden={overridden}
                                  onCommit={(next) => void setBossPriceOverride(key, next)}
                                />
                              )
                            }
                            const selected = key === selectedKey
                            const hasOtherSeasonalSelected =
                              tab === 'seasonal' && !!selectedSeasonalKey && !anyInGroupSelected
                            const isReplaceTarget =
                              !selected && (anyInGroupSelected || hasOtherSeasonalSelected)
                            const isDisabled =
                              tab === 'weekly' && !selected && weeklyAtLimit && !anyInGroupSelected
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => !isDisabled && toggleBoss(key, boss.name)}
                                disabled={isDisabled}
                                aria-pressed={selected}
                                title={
                                  isDisabled
                                    ? `주간 결정 ${CHARACTER_WEEKLY_BOSS_LIMIT}마리 도달`
                                    : hasOtherSeasonalSelected
                                      ? `${boss.name} ${boss.difficulty}로 변경`
                                      : anyInGroupSelected && !selected
                                        ? `${boss.difficulty}로 변경`
                                        : selected
                                          ? '선택 해제'
                                          : undefined
                                }
                                className={cx(
                                  'flex items-baseline gap-1 rounded-lg border-2 px-2 py-1 text-xs font-medium whitespace-nowrap transition',
                                  selected
                                    ? selectedDifficultyClass(boss.difficulty)
                                    : isDisabled
                                      ? 'cursor-not-allowed border-gray-200 bg-white text-gray-300 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-600'
                                      : isReplaceTarget
                                        ? 'border-dashed border-gray-300 bg-white text-slate-600 hover:border-gray-400 hover:bg-gray-50 cursor-pointer dark:border-gray-600 dark:bg-gray-800/80 dark:text-slate-300 dark:hover:border-gray-500'
                                        : 'border-gray-200 bg-white text-slate-700 hover:border-gray-400 hover:bg-gray-50 cursor-pointer dark:border-gray-700 dark:bg-gray-800/80 dark:text-slate-200 dark:hover:border-gray-500'
                                )}
                                style={
                                  selected
                                    ? { textShadow: DIFFICULTY_TEXT_SHADOW[boss.difficulty] }
                                    : undefined
                                }
                              >
                                <span>{boss.difficulty}</span>
                                <span
                                  className="text-[11px] font-semibold tabular-nums opacity-85"
                                  title={
                                    overridden
                                      ? `직접 입력 · 앱 가격 ${formatMeso(boss.price)}`
                                      : undefined
                                  }
                                >
                                  {formatMeso(effectivePrice(boss))}
                                </span>
                                {overridden && (
                                  <span
                                    className="text-[9px] font-bold text-amber-600 dark:text-amber-300"
                                    aria-label="직접 입력한 가격"
                                  >
                                    수정
                                  </span>
                                )}
                              </button>
                            )
                          })}
                        </div>

                        {/* 파티 (선택했을 때만, 1인 전용은 고정 표시) */}
                        <div className="flex justify-center">
                          {selectedBoss &&
                            selectedKey &&
                            (getBossMaxPartySize(selectedBoss.name, selectedBoss.difficulty) > 1 ? (
                              <PartyStepper
                                bossName={name}
                                value={selectedEntry?.partySize ?? 1}
                                max={getBossMaxPartySize(
                                  selectedBoss.name,
                                  selectedBoss.difficulty
                                )}
                                onChange={(size) => setPartySize(selectedKey, size)}
                              />
                            ) : (
                              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                                1인
                              </span>
                            ))}
                        </div>

                        {/* 1인 수익 (li.lastElementChild — E2E bossConfig.cjs 계약 유지) */}
                        <span
                          className={cx(
                            'text-right text-sm font-bold tabular-nums',
                            selectedBoss && !isOver
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : 'text-gray-300 dark:text-gray-600'
                          )}
                        >
                          {selectedBoss && selectedEntry && !isOver
                            ? formatMeso(
                                calcCrystalIncome(
                                  effectivePrice(selectedBoss),
                                  selectedEntry.partySize
                                )
                              )
                            : '–'}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    조건에 맞는 보스가 없습니다.
                  </p>
                  {hasActiveFilter && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearchQuery('')
                        setOnlySelected(false)
                      }}
                    >
                      필터 초기화
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 오른쪽 실시간 선택 요약 패널 */}
          {!showPresetPanel && (
            <SelectedBossSidebar
              summary={summary}
              activeTab={tab}
              isAutoMode={isAutoMode}
              onSelectCycle={setTab}
              onRemove={toggleBoss}
              onClearAll={handleClearAll}
            />
          )}
        </div>

        <ModalFooter compact>
          <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {isDirty && (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                <span>저장하지 않은 변경 있음</span>
              </>
            )}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="lg" weight="normal" onClick={requestClose}>
              취소
            </Button>
            <Button size="lg" onClick={handleSave} disabled={!isDirty}>
              저장
            </Button>
          </div>
        </ModalFooter>
      </div>

      {showManualConfirm && (
        <ManualModeConfirmDialog
          characterName={character.name}
          hasManualBackup={(character.manualBossBackup?.bosses?.length ?? 0) > 0}
          onConfirm={() => {
            setShowManualConfirm(false)
            void switchMode('manual')
          }}
          onCancel={() => setShowManualConfirm(false)}
        />
      )}

      {/* 확인 모달 (월간 보스 경고 · 자동 모드 안내 · 미저장 닫기 · 전체 해제) */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs"
          onClick={(event) => {
            event.stopPropagation()
            setConfirmAction(null)
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center gap-2.5 text-base font-bold text-amber-600 dark:text-amber-400">
              <AlertTriangle size={20} />
              <span>{confirmAction.title ?? '월간 보스 변경 경고'}</span>
            </div>
            <p className="mb-4 text-sm leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-300">
              {confirmAction.message}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="normal"
                onClick={() => setConfirmAction(null)}
              >
                취소
              </Button>
              <Button
                tone="amber"
                size="lg"
                weight="medium"
                onClick={() => {
                  confirmAction.onConfirm()
                  setConfirmAction(null)
                }}
              >
                {confirmAction.confirmLabel ?? '계속 진행'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
