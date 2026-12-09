import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getChangedStoreKeys } from '@shared/storeChanges'
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  X
} from 'lucide-react'
import type { Character } from '@shared/types'
import { usePotionSessionStore } from '../../stores/potionSessionStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { reloadProgressFromOtherWindow, useProgressStore } from '../../stores/progressStore'
import { setCharacterWorlds } from '../../stores/characterWorlds'
import { appApi, pipApi, storeApi } from '../../services/bridge'
import { formatMeso } from '../../utils/incomeCalculator'
import {
  CARD_COLORS_STORAGE_KEY,
  CARD_STYLE_STORAGE_KEY,
  CUSTOM_PALETTE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyTheme,
  readStoredCardColors,
  readStoredCardStyle,
  readStoredCustomPalette,
  readStoredTheme,
  themeCanvasColor
} from '../../utils/theme'
import { FONT_STORAGE_KEY, applyFont, readStoredFont } from '../../utils/font'
import { convertToTotalMeso, formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import {
  formatDuration,
  fromDateTimeInput,
  toDateInputValue,
  toTimeInputValue
} from '../../utils/dateInput'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import CharacterSelect from '../Common/CharacterSelect'
import NoticeToast from '../Common/NoticeToast'
import { OcrCaptureModal, OcrOpenButton } from '../Common/OcrCaptureTrigger'
import { useHuntingOcrDraft } from '../../hooks/useHuntingOcrDraft'
import { Button, FilterTabs, IconButton } from '../../design-system'
import { formatStopwatch, useStopwatch } from './useStopwatch'
import HuntingAlarms, { type HuntingAlarmStatus } from './HuntingAlarms'

type EntryMode = 'direct' | 'diff'
/** 사냥 시간을 스톱워치로 잴지, 직접 입력할지 */
type DurationSource = 'timer' | 'unit30' | 'manual'

const MAX_SOL_ERDA_COUNT = 999_999
const LAST_CHARACTER_KEY = 'huntingPip.characterId'
const DURATION_SOURCE_KEY = 'huntingPip.durationSource'
const ENTRY_MODE_KEY = 'huntingPip.entryMode'
const COMPACT_KEY = 'huntingPip.compact'
const COMPACT_TAB_KEY = 'huntingPip.compactTab'
/** 소형 재물 획득의 비약(소재) 1개 = 30분 */
const UNIT30_MINUTES = 30
const DURATION_SOURCE_OPTIONS = [
  ['timer', '타이머'],
  ['unit30', '소재'],
  ['manual', '직접']
] as const
const ENTRY_MODE_OPTIONS = [
  ['diff', '전/후'],
  ['direct', '직접']
] as const
const DRAG_REGION = { WebkitAppRegion: 'drag' } as React.CSSProperties
const NO_DRAG_REGION = { WebkitAppRegion: 'no-drag' } as React.CSSProperties

function clampSolErdaInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return ''
  return String(Math.min(Number(digits), MAX_SOL_ERDA_COUNT))
}

function readLastCharacterId(): string {
  try {
    return localStorage.getItem(LAST_CHARACTER_KEY) ?? ''
  } catch {
    return ''
  }
}

function readDurationSource(): DurationSource {
  try {
    const saved = localStorage.getItem(DURATION_SOURCE_KEY)
    return saved === 'manual' || saved === 'unit30' ? saved : 'timer'
  } catch {
    return 'timer'
  }
}

function readEntryMode(): EntryMode {
  try {
    return localStorage.getItem(ENTRY_MODE_KEY) === 'direct' ? 'direct' : 'diff'
  } catch {
    return 'diff'
  }
}

/** 타이머만 보이는 축소 상태였는지 */
function readCompact(): boolean {
  try {
    return localStorage.getItem(COMPACT_KEY) === 'true'
  } catch {
    return false
  }
}

/** 접은 위젯에서 보는 탭 (타이머 · 알림) */
type CompactTab = 'timer' | 'alarm'

function readCompactTab(): CompactTab {
  try {
    return localStorage.getItem(COMPACT_TAB_KEY) === 'alarm' ? 'alarm' : 'timer'
  } catch {
    return 'timer'
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 기억하지 못해도 선택은 유지된다
  }
}

/**
 * 메인 창에서 고른 테마(커스텀이면 그 팔레트까지)를 따른다 (읽지 못하면 기본 테마).
 * 창 바탕색도 테마 바탕색으로 맞춰, 계정 전환으로 창을 다시 불러올 때 흰 화면이 번쩍이지 않게 한다
 */
function applyStoredTheme(): void {
  const theme = readStoredTheme()
  const customPalette = readStoredCustomPalette()
  applyTheme(theme, {
    customPalette,
    cardStyle: readStoredCardStyle(),
    cardColors: readStoredCardColors()
  })
  appApi.setWindowBackground?.(themeCanvasColor(theme, customPalette)).catch(() => {
    // 창 바탕색을 못 바꿔도 화면은 그대로 쓸 수 있다
  })
}

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100'

function MesoField({
  label,
  value,
  onChange,
  invalid = false
}: {
  label: string
  value: string
  onChange: (value: string) => void
  invalid?: boolean
}): React.JSX.Element {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">{label}</span>
      <div className="relative">
        <input
          value={value}
          onChange={(event) => onChange(formatMesoInput(event.target.value))}
          inputMode="numeric"
          placeholder="0"
          className={`${inputClass} ${invalid ? 'border-red-400 dark:border-red-500' : ''}`}
        />
        <KoreanAmountHint value={value} />
      </div>
    </label>
  )
}

function FragmentField({
  label,
  value,
  onChange,
  invalid = false
}: {
  label: string
  value: string
  onChange: (value: string) => void
  invalid?: boolean
}): React.JSX.Element {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(clampSolErdaInput(event.target.value))}
        inputMode="numeric"
        placeholder="0"
        className={`${inputClass} ${invalid ? 'border-red-400 dark:border-red-500' : ''}`}
      />
    </label>
  )
}

function MiniSegment<V extends string>({
  options,
  value,
  onChange,
  label
}: {
  options: ReadonlyArray<readonly [V, string]>
  value: V
  onChange: (value: V) => void
  /** 토글 묶음 이름 (화면 낭독기) */
  label: string
}): React.JSX.Element {
  return (
    <FilterTabs
      variant="joined"
      tone="violet"
      size="sm"
      options={options.map(([optionValue, optionLabel]) => ({
        value: optionValue,
        label: optionLabel
      }))}
      value={value}
      onChange={onChange}
      aria-label={label}
    />
  )
}

/**
 * 접은 위젯의 탭 단추. 고르지 않은 쪽의 상태(돌아가는 타이머 시간, 켜진 알람 수)를 이름 옆에 보여 주고,
 * 알람이 울리면 알림 탭이 깜빡인다
 */
function CompactTabButton({
  selected,
  icon: Icon,
  label,
  badge,
  alert = false,
  onClick
}: {
  selected: boolean
  icon: typeof Clock
  label: string
  badge?: string | null
  alert?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      aria-label={badge ? `${label} ${badge}` : label}
      title={badge ? `${label} · ${badge}` : label}
      data-alert={alert || undefined}
      onClick={onClick}
      className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1 text-xs font-semibold whitespace-nowrap transition ${
        alert
          ? 'animate-pulse bg-amber-100 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200'
          : selected
            ? 'bg-white text-violet-700 shadow-xs dark:bg-gray-700 dark:text-violet-200'
            : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
      }`}
    >
      <Icon size={13} className="shrink-0" />
      {/* 좁은 창(탭 줄 16rem 미만)에서 상태 꼬리표가 있으면 이름을 숨겨 글자가 세로로 꺾이지 않게 한다 */}
      <span className={badge ? 'hidden @min-[16rem]:inline' : undefined}>{label}</span>
      {badge && (
        <span className="shrink-0 rounded-md bg-violet-100 px-1 text-[10px] tabular-nums text-violet-700 dark:bg-violet-500/25 dark:text-violet-200">
          {badge}
        </span>
      )}
    </button>
  )
}

/** 게임 위에 띄워 두고 쓰는 컴팩트 사냥 기록 창 (별도 BrowserWindow) */
export default function HuntingPip(): React.JSX.Element {
  const entries = usePotionSessionStore((state) => state.entries)
  const addEntry = usePotionSessionStore((state) => state.addEntry)
  const solErdaFragmentPrice = useSettingsStore((state) => state.solErdaFragmentPrice)
  const [characters, setCharacters] = useState<Character[]>([])
  const [pinned, setPinned] = useState(true)
  /** 타이머만 남기고 창을 줄인 상태 */
  const [compact, setCompact] = useState(readCompact)
  /** 접었을 때 타이머와 알림 중 하나만 보여 창을 더 작게 둔다 (펼치면 둘 다 보인다) */
  const [compactTab, setCompactTab] = useState<CompactTab>(readCompactTab)
  const [alarmStatus, setAlarmStatus] = useState<HuntingAlarmStatus>({
    running: 0,
    ringing: false
  })
  const compactRef = useRef<HTMLDivElement>(null)
  const stopwatch = useStopwatch()

  const [characterId, setCharacterId] = useState(readLastCharacterId)
  // 기억한 캐릭터는 기기 공통이라 다른 계정의 캐릭터일 수 있다 — 지금 계정에 있는 캐릭터만 쓰고,
  // 없으면(처음·지운 캐릭터) 대표 캐릭터(목록 맨 위)를 고른다
  const selectedCharacterId = characters.some((character) => character.id === characterId)
    ? characterId
    : (characters[0]?.id ?? '')
  const [durationSource, setDurationSource] = useState<DurationSource>(readDurationSource)
  const [unit30Count, setUnit30Count] = useState('1')
  const [hours, setHours] = useState('0')
  const [minutes, setMinutes] = useState('30')
  const [mode, setMode] = useState<EntryMode>(readEntryMode)
  const [meso, setMeso] = useState('')
  const [solErda, setSolErda] = useState('')
  const [mesoBefore, setMesoBefore] = useState('')
  const [mesoAfter, setMesoAfter] = useState('')
  const [solErdaBefore, setSolErdaBefore] = useState('')
  const [solErdaAfter, setSolErdaAfter] = useState('')
  const [memo, setMemo] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  // 사냥 스샷(보유 메소·조각) 인식 → 입력란 채우기 (사냥 기록 화면과 같은 훅)
  const huntingOcr = useHuntingOcrDraft({
    mode,
    meso,
    setMeso,
    solErda,
    setSolErda,
    mesoBefore,
    setMesoBefore,
    mesoAfter,
    setMesoAfter,
    solErdaBefore,
    setSolErdaBefore,
    solErdaAfter,
    setSolErdaAfter,
    clampFragments: clampSolErdaInput
  })

  // 캐릭터는 읽기만 한다 (characterStore.load는 초기화 적용·저장까지 하므로 PiP에서 호출하지 않음)
  const loadCharacters = useCallback(async () => {
    const loaded = await storeApi.getCharacters()
    // 사냥 기록에 캐릭터의 당시 월드를 남길 수 있게 월드 표도 채운다
    setCharacterWorlds(loaded)
    setCharacters(loaded)
  }, [])

  useEffect(() => {
    applyStoredTheme()
    applyFont(readStoredFont())
    document.title = '사냥 위젯'
    void Promise.all([
      loadCharacters(),
      useSettingsStore.getState().load(),
      useLedgerStore.getState().load(),
      usePotionSessionStore.getState().load(),
      // 사냥 기록을 저장하면 일일 퀘스트 '사냥 기록'을 채우도록 출석·퀘스트 정보도 불러온다
      useProgressStore.getState().load()
    ]).catch((err) => console.error('[HuntingPip] load error:', err))

    const offStoreChanged = pipApi.onStoreChanged((channel) => {
      const keys = getChangedStoreKeys(channel)
      if (keys.includes('potionSessionEntries')) void usePotionSessionStore.getState().load()
      if (keys.includes('ledgerEntries')) void useLedgerStore.getState().load()
      if (keys.includes('settings')) void useSettingsStore.getState().load()
      if (keys.includes('characters')) void loadCharacters()
      if (keys.includes('userProgress')) {
        void reloadProgressFromOtherWindow(false).catch((err) =>
          console.error('[HuntingPip] progress reload error:', err)
        )
      }
    })
    const onStorage = (event: StorageEvent): void => {
      if (
        event.key === THEME_STORAGE_KEY ||
        event.key === CUSTOM_PALETTE_STORAGE_KEY ||
        event.key === CARD_STYLE_STORAGE_KEY ||
        event.key === CARD_COLORS_STORAGE_KEY
      ) {
        applyStoredTheme()
      }
      // 메인 창에서 글꼴을 바꾸면 위젯도 바로 따른다
      if (event.key === FONT_STORAGE_KEY) applyFont(readStoredFont())
    }
    window.addEventListener('storage', onStorage)
    return () => {
      offStoreChanged()
      window.removeEventListener('storage', onStorage)
    }
  }, [loadCharacters])

  // 그려진 뒤의 실제 높이로 창 크기를 맞춘다 (타이머 자릿수가 늘어도 잘리지 않는다)
  useEffect(() => {
    const height = compactRef.current?.offsetHeight ?? 0
    void pipApi.setPipCompact(compact, height)
  }, [compact, compactTab])

  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 2500)
    return () => clearTimeout(timer)
  }, [message])

  function handleCharacterChange(id: string): void {
    setCharacterId(id)
    remember(LAST_CHARACTER_KEY, id)
  }

  async function togglePinned(): Promise<void> {
    setPinned(await pipApi.setPipAlwaysOnTop(!pinned))
  }

  function chooseCompactTab(next: CompactTab): void {
    setCompactTab(next)
    remember(COMPACT_TAB_KEY, next)
  }

  function toggleCompact(): void {
    const next = !compact
    if (next) huntingOcr.close()
    setCompact(next)
    remember(COMPACT_KEY, String(next))
  }

  function handleDurationSourceChange(next: DurationSource): void {
    setDurationSource(next)
    remember(DURATION_SOURCE_KEY, next)
  }

  function handleEntryModeChange(next: EntryMode): void {
    setMode(next)
    remember(ENTRY_MODE_KEY, next)
  }

  // 직접 입력 방식에서 타이머 시간을 넣을 수 있는지 (1분 이상 쟀을 때)
  const canApplyStopwatch = stopwatch.elapsedMs >= 60_000

  function applyStopwatchDuration(): void {
    const totalMinutes = Math.floor(stopwatch.elapsedMs / 60_000)
    setHours(String(Math.floor(totalMinutes / 60)))
    setMinutes(String(totalMinutes % 60))
  }

  // 타이머 방식은 스톱워치 경과 시간을 분 단위로 반올림해 등록한다
  const timerMinutes = Math.round(stopwatch.elapsedMs / 60_000)
  const durationMinutes =
    durationSource === 'timer'
      ? timerMinutes
      : durationSource === 'unit30'
        ? (parseInt(unit30Count || '0', 10) || 0) * UNIT30_MINUTES
        : (parseInt(hours || '0', 10) || 0) * 60 + (parseInt(minutes || '0', 10) || 0)
  const parsedMesoBefore = parseMesoInput(mesoBefore)
  const parsedMesoAfter = parseMesoInput(mesoAfter)
  const parsedSolErdaBefore = parseInt(solErdaBefore || '0', 10)
  const parsedSolErdaAfter = parseInt(solErdaAfter || '0', 10)
  const mesoDiffNegative =
    mesoBefore !== '' && mesoAfter !== '' && parsedMesoAfter < parsedMesoBefore
  const solErdaDiffNegative =
    solErdaBefore !== '' && solErdaAfter !== '' && parsedSolErdaAfter < parsedSolErdaBefore

  const finalMeso =
    mode === 'direct' ? parseMesoInput(meso) : Math.max(0, parsedMesoAfter - parsedMesoBefore)
  const finalSolErda =
    mode === 'direct'
      ? parseInt(solErda || '0', 10)
      : Math.max(0, parsedSolErdaAfter - parsedSolErdaBefore)
  const convertedMeso = convertToTotalMeso(finalMeso, finalSolErda, solErdaFragmentPrice)
  const perHourMeso = durationMinutes > 0 ? Math.round((convertedMeso / durationMinutes) * 60) : 0
  const canSubmit = durationMinutes > 0 && (finalMeso > 0 || finalSolErda > 0) && !isAdding

  async function handleAdd(): Promise<void> {
    if (!canSubmit) return
    setIsAdding(true)
    try {
      // 메인 창 등 다른 곳의 변경을 덮어쓰지 않도록 저장된 최신 데이터를 다시 읽은 뒤 추가한다
      await Promise.all([
        useSettingsStore.getState().load(),
        useLedgerStore.getState().load(),
        usePotionSessionStore.getState().load()
      ])
      const nowIso = new Date().toISOString()
      await addEntry(
        durationMinutes,
        finalMeso,
        finalSolErda,
        selectedCharacterId || undefined,
        memo.trim() || undefined,
        fromDateTimeInput(toDateInputValue(nowIso), toTimeInputValue(nowIso))
      )
      setMessage({ tone: 'ok', text: `기록했습니다 · ${formatMeso(convertedMeso)}` })
      setMeso('')
      setSolErda('')
      setMemo('')
      // 이어서 사냥할 수 있도록 사냥 후 값을 다음 사냥 전 값으로 넘긴다
      if (mode === 'diff') {
        setMesoBefore(mesoAfter)
        setSolErdaBefore(solErdaAfter)
        setMesoAfter('')
        setSolErdaAfter('')
      }
      // 타이머로 잰 사냥은 0부터 다시 잰다 (재고 있었다면 바로 이어서 시작)
      if (durationSource === 'timer') {
        if (stopwatch.running) stopwatch.restart()
        else stopwatch.reset()
      }
    } catch (err) {
      console.error('[HuntingPip] add error:', err)
      setMessage({ tone: 'error', text: '기록하지 못했습니다. 다시 시도해 주세요.' })
    } finally {
      setIsAdding(false)
    }
  }

  const today = toDateInputValue(new Date().toISOString())
  const todaySummary = useMemo(() => {
    const todayEntries = entries.filter((entry) => toDateInputValue(entry.date) === today)
    const totalMeso = todayEntries.reduce((sum, entry) => sum + entry.mesoEarned, 0)
    const totalSolErda = todayEntries.reduce((sum, entry) => sum + entry.solErdaFragmentCount, 0)
    const totalMinutes = todayEntries.reduce((sum, entry) => sum + entry.durationMinutes, 0)
    return { count: todayEntries.length, totalMeso, totalSolErda, totalMinutes }
  }, [entries, today])

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-canvas text-gray-900 dark:bg-gray-900 dark:text-gray-100">
      {/* 축소 시 이 영역만 남는다 (창 높이도 이 높이에 맞춘다) */}
      <div ref={compactRef} className="shrink-0">
        {/* 창 제목줄 (드래그로 이동) */}
        <div
          style={DRAG_REGION}
          className={`flex items-center gap-2 border-b border-gray-200 bg-white px-3 select-none dark:border-gray-700 dark:bg-gray-800 ${
            compact ? 'py-1.5' : 'py-2'
          }`}
        >
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white">
            <ScrollText size={14} />
          </div>
          {compact ? (
            // 접으면 제목 자리에 타이머·알림 탭 (탭 줄이 따로 차지하던 높이를 없앤다)
            <div
              role="tablist"
              aria-label="접은 위젯 보기"
              style={NO_DRAG_REGION}
              className="@container flex min-w-0 flex-1 gap-1 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-700/60"
            >
              <CompactTabButton
                selected={compactTab === 'timer'}
                icon={Clock}
                label="타이머"
                badge={
                  compactTab !== 'timer' && stopwatch.running
                    ? formatStopwatch(stopwatch.elapsedMs)
                    : null
                }
                onClick={() => chooseCompactTab('timer')}
              />
              <CompactTabButton
                selected={compactTab === 'alarm'}
                icon={Bell}
                label="알림"
                badge={alarmStatus.running > 0 ? `${alarmStatus.running}개 켜짐` : null}
                alert={alarmStatus.ringing && compactTab !== 'alarm'}
                onClick={() => chooseCompactTab('alarm')}
              />
            </div>
          ) : (
            <p className="flex-1 text-sm font-bold">사냥 위젯</p>
          )}
          <div style={NO_DRAG_REGION} className="flex items-center gap-1">
            <IconButton
              icon={compact ? ChevronDown : ChevronUp}
              tone="muted"
              iconSize={15}
              aria-label={compact ? '기록 입력 펼치기' : '타이머만 보이게 줄이기'}
              title={compact ? '기록 입력 펼치기' : '타이머만 보이게 줄이기'}
              onClick={toggleCompact}
            />
            <IconButton
              icon={pinned ? Pin : PinOff}
              tone={pinned ? 'violet' : 'muted'}
              iconSize={15}
              aria-label="항상 위에 표시"
              aria-pressed={pinned}
              title={pinned ? '항상 위에 표시 끄기' : '항상 위에 표시'}
              onClick={() => void togglePinned()}
            />
            <IconButton
              icon={X}
              tone="danger"
              iconSize={15}
              aria-label="닫기"
              title="닫기"
              onClick={() => window.close()}
            />
          </div>
        </div>

        {/* 스톱워치·알람. 접으면 탭으로 하나만 보인다 (알람은 숨겨도 계속 세고 울린다) */}
        <div className={compact ? 'space-y-2 p-2' : 'space-y-2 p-3'}>
          <div
            data-pip-section="timer"
            className={`rounded-2xl border border-gray-200 bg-white px-3 dark:border-gray-700 dark:bg-gray-800 ${
              compact ? 'py-1.5' : 'py-2'
            } ${compact && compactTab !== 'timer' ? 'hidden' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <p
                className={`font-mono text-2xl font-bold tabular-nums tracking-tight ${
                  stopwatch.running ? 'text-violet-600 dark:text-violet-300' : ''
                }`}
              >
                {formatStopwatch(stopwatch.elapsedMs)}
              </p>
              <div className="flex items-center gap-1">
                <IconButton
                  variant="solid"
                  tone="violet"
                  size="lg"
                  icon={stopwatch.running ? Pause : Play}
                  aria-label={stopwatch.running ? '일시정지' : '시작'}
                  title={stopwatch.running ? '일시정지' : '시작'}
                  onClick={stopwatch.running ? stopwatch.pause : stopwatch.start}
                />
                {durationSource === 'manual' && (
                  <button
                    type="button"
                    onClick={applyStopwatchDuration}
                    disabled={!canApplyStopwatch}
                    title={
                      canApplyStopwatch
                        ? '타이머 시간을 사냥 시간으로 넣기'
                        : '타이머가 1분 이상이면 사냥 시간으로 넣을 수 있어요'
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                      canApplyStopwatch
                        ? 'border-violet-400 bg-violet-100 text-violet-700 shadow-sm ring-2 ring-violet-400/30 hover:bg-violet-200 cursor-pointer dark:border-violet-300 dark:bg-violet-500/50 dark:text-white dark:ring-violet-400/40 dark:hover:bg-violet-500/65'
                        : 'border-gray-200 bg-gray-100 text-gray-300 cursor-not-allowed dark:border-gray-700 dark:bg-gray-700/40 dark:text-gray-500'
                    }`}
                  >
                    <Clock size={15} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopwatch.reset}
                  title="초기화"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 text-gray-500 transition hover:bg-gray-100 cursor-pointer dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </div>
          </div>
          <div
            data-pip-section="alarm"
            className={compact && compactTab !== 'alarm' ? 'hidden' : undefined}
          >
            <HuntingAlarms onStatusChange={setAlarmStatus} />
          </div>
        </div>
      </div>

      {!compact && (
        <div className="flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
          {/* 기록 입력 */}
          <div className="space-y-2.5 rounded-2xl border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
            <CharacterSelect
              characters={characters}
              selectedId={selectedCharacterId}
              onChange={handleCharacterChange}
              size="sm"
              align="left"
            />

            {/* 사냥 시간 */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                  사냥 시간
                </span>
                <MiniSegment
                  label="사냥 시간 입력 방식"
                  options={DURATION_SOURCE_OPTIONS}
                  value={durationSource}
                  onChange={handleDurationSourceChange}
                />
              </div>
              {durationSource === 'timer' ? (
                <div className="flex items-center justify-between rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-sm dark:border-violet-800/60 dark:bg-violet-900/20">
                  <span className="flex items-center gap-1.5 font-semibold text-violet-700 dark:text-violet-300">
                    <Clock size={14} />
                    {timerMinutes > 0 ? formatDuration(timerMinutes) : '1분 미만'}
                  </span>
                  <span className="text-[11px] text-violet-500 dark:text-violet-400">
                    {stopwatch.running
                      ? '재는 중'
                      : stopwatch.elapsedMs > 0
                        ? '일시정지'
                        : '타이머를 시작하세요'}
                  </span>
                </div>
              ) : durationSource === 'unit30' ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setUnit30Count((prev) =>
                        String(Math.max(1, (parseInt(prev || '0', 10) || 0) - 1))
                      )
                    }
                    title="소재 1개 빼기"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-300 text-gray-500 transition hover:bg-gray-100 cursor-pointer dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    <Minus size={14} />
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={unit30Count}
                    onChange={(event) => setUnit30Count(event.target.value.replace(/[^0-9]/g, ''))}
                    className={`${inputClass} w-16! shrink-0 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setUnit30Count((prev) => String((parseInt(prev || '0', 10) || 0) + 1))
                    }
                    title="소재 1개 더하기"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-300 text-gray-500 transition hover:bg-gray-100 cursor-pointer dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    <Plus size={14} />
                  </button>
                  {/* 환산 문구 길이가 바뀌어도 −/+ 버튼이 움직이지 않도록 남은 공간만 쓴다 */}
                  <span className="min-w-0 flex-1 truncate text-xs text-gray-500 dark:text-gray-400">
                    개 = {formatDuration(durationMinutes)}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    value={hours}
                    onChange={(event) => setHours(event.target.value.replace(/[^0-9]/g, ''))}
                    className={inputClass}
                  />
                  <span className="shrink-0 text-xs text-gray-400">시간</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={minutes}
                    onChange={(event) => setMinutes(event.target.value.replace(/[^0-9]/g, ''))}
                    className={inputClass}
                  />
                  <span className="shrink-0 text-xs text-gray-400">분</span>
                </div>
              )}
            </div>

            {/* 획득량 입력 방식 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                  획득량
                </span>
                {mode === 'direct' && (
                  <OcrOpenButton
                    size="xs"
                    label="스샷"
                    title="스크린샷으로 자동 채움"
                    onClick={() => huntingOcr.open('auto')}
                  />
                )}
              </div>
              <MiniSegment
                label="획득량 입력 방식"
                options={ENTRY_MODE_OPTIONS}
                value={mode}
                onChange={handleEntryModeChange}
              />
            </div>

            {mode === 'direct' ? (
              <div className="grid grid-cols-[1fr_96px] gap-2 pb-3">
                <MesoField label="획득 메소" value={meso} onChange={setMeso} />
                <FragmentField label="솔 에르다 조각" value={solErda} onChange={setSolErda} />
              </div>
            ) : (
              <div className="space-y-2 pb-3">
                <div className="space-y-1 pb-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                      사냥 전
                    </span>
                    <OcrOpenButton
                      size="xs"
                      label="스샷"
                      title="사냥 전 스크린샷으로 자동 채움"
                      onClick={() => huntingOcr.open('before')}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_96px] gap-2">
                    <MesoField label="메소" value={mesoBefore} onChange={setMesoBefore} />
                    <FragmentField label="조각" value={solErdaBefore} onChange={setSolErdaBefore} />
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                      사냥 후
                    </span>
                    <OcrOpenButton
                      size="xs"
                      label="스샷"
                      title="사냥 후 스크린샷으로 자동 채움"
                      onClick={() => huntingOcr.open('after')}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_96px] gap-2">
                    <MesoField
                      label="메소"
                      value={mesoAfter}
                      onChange={setMesoAfter}
                      invalid={mesoDiffNegative}
                    />
                    <FragmentField
                      label="조각"
                      value={solErdaAfter}
                      onChange={setSolErdaAfter}
                      invalid={solErdaDiffNegative}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-gray-50 px-3 py-2 text-xs dark:bg-gray-900/50">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">획득</span>
                <span className="font-semibold">
                  <span className="text-amber-600 dark:text-amber-400">
                    {formatMeso(finalMeso)}
                  </span>
                  {' · '}
                  <span className="text-blue-600 dark:text-blue-400">조각 {finalSolErda}개</span>
                </span>
              </div>
              <div className="mt-0.5 flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">환산 / 시간당</span>
                <span className="font-semibold">
                  {formatMeso(convertedMeso)} / {formatMeso(perHourMeso)}
                </span>
              </div>
              {(mesoDiffNegative || solErdaDiffNegative) && (
                <p className="mt-1 text-red-500">사냥 후 값이 사냥 전보다 작아 0으로 계산됩니다.</p>
              )}
            </div>

            <input
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="메모 (선택)"
              className={inputClass}
            />

            <Button
              tone="violet"
              size="xl"
              weight="bold"
              fullWidth
              icon={Plus}
              iconSize={15}
              onClick={() => void handleAdd()}
              disabled={!canSubmit}
            >
              {isAdding ? '기록 중...' : '사냥 기록 추가'}
            </Button>
            {message && (
              <p
                className={`text-center text-xs font-semibold ${
                  message.tone === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                }`}
              >
                {message.text}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 오늘 합계 (축소 상태에서는 숨긴다) */}
      {!compact && (
        <div className="shrink-0 border-t border-gray-200 bg-white px-3 py-2 text-xs dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-gray-500 dark:text-gray-400">
              오늘 {todaySummary.count}건 · {formatDuration(todaySummary.totalMinutes)}
            </span>
            <span className="font-bold">
              {formatMeso(
                convertToTotalMeso(
                  todaySummary.totalMeso,
                  todaySummary.totalSolErda,
                  solErdaFragmentPrice
                )
              )}
            </span>
          </div>
          <p className="mt-0.5 text-right text-gray-400 dark:text-gray-500">
            메소 {formatMeso(todaySummary.totalMeso)} · 조각 {todaySummary.totalSolErda}개
          </p>
        </div>
      )}

      <OcrCaptureModal {...huntingOcr.modalProps} />
      <NoticeToast />
    </div>
  )
}
