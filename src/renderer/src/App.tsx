import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import NoticeToast from './components/Common/NoticeToast'
import { reportError } from './utils/errorReporting'
import { applyTheme } from './utils/theme'
import { readTitleBarColors } from './utils/titleBarColors'
import { applyFont } from './utils/font'
import { getChangedStoreKeys } from '@shared/storeChanges'
import { useCharacterStore } from './stores/characterStore'
import { useShallow } from 'zustand/react/shallow'
import { useSettingsStore } from './stores/settingsStore'
import { useIncomeStore } from './stores/incomeStore'
import { useDropStore } from './stores/dropStore'
import { usePresetStore } from './stores/presetStore'
import { useLedgerStore } from './stores/ledgerStore'
import { usePotionSessionStore } from './stores/potionSessionStore'
import { useNotesStore } from './stores/notesStore'
import Dashboard from './components/Dashboard'
import Settings, { type SettingsTabId } from './components/Settings'
import IncomePage from './components/IncomePage'
import DropItemSettings from './components/DropItemSettings'
import Ledger from './components/Ledger'
import PotionSession from './components/PotionSession'
import CharacterEquipment from './components/CharacterEquipment'
import CharacterSpec from './components/CharacterSpec'
import CharacterHistoryPage from './components/CharacterHistory/CharacterHistoryPage'
import EnhanceHistory from './components/EnhanceHistory'
import NotesPage, { type NotesTabId } from './components/Notes'
import BossPage, { type BossTabId } from './components/Boss'
import EventsPage from './components/Events'
import DevAdmin from './components/DevAdmin'
import ActivityCalendar from './components/ActivityCalendar'
import Homework from './components/Homework'
import WeeklyScoreboard from './components/WeeklyScoreboard'
import AchievementTracker from './components/Quests/AchievementTracker'
import AuthModal from './components/Auth/AuthModal'
import MigrationConfirmModal from './components/Auth/MigrationConfirmModal'
import SplashScreen from './components/Common/SplashScreen'
import ExitConfirmModal from './components/Common/ExitConfirmModal'
import NexonErrorPopup from './components/Common/NexonErrorPopup'
import BossPartyReminderBanner from './components/Common/BossPartyReminderBanner'
import SundayMapleBanner from './components/Common/SundayMapleBanner'
import ResetNoticeBanner from './components/Common/ResetNoticeBanner'
import TopBannerStack from './components/Common/TopBannerStack'
import WorldSwitcher from './components/Common/WorldSwitcher'
import AccountSwitcher from './components/Common/AccountSwitcher'
import CommandBar, { type CommandItem } from './components/Common/CommandBar'
import { useCommandItems, type CharacterCommandPage } from './hooks/useCommandItems'
import { API_KEY_INPUT_REQUEST_EVENT } from './utils/apiKeyInput'
import ChangelogModal from './components/Common/ChangelogModal'
import UpdateModal, {
  UPDATE_MODAL_PREVIEW_EVENT,
  type UpdateModalStage
} from './components/Common/UpdateModal'
import { useAuthStore } from './stores/authStore'
import { useProfileStore } from './stores/profileStore'
import {
  checkInToday,
  reloadProgressFromOtherWindow,
  reportQuestAction,
  useProgressStore
} from './stores/progressStore'
import { hasNoBossLeftToClear } from './utils/questTriggers'
import {
  getKstDailyStart,
  getNow,
  getVirtualTimeChangedEventName,
  getVirtualNowIso,
  syncVirtualNowFromMain,
  toKstDateStr
} from './utils/resetTracker'
import {
  LayoutDashboard,
  Settings as SettingsIcon,
  TrendingUp,
  Package,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Shirt,
  FlaskConical,
  Swords,
  Star,
  History,
  ScrollText,
  NotebookPen,
  Crown,
  Megaphone,
  KeyRound,
  ShieldAlert,
  type LucideIcon
} from 'lucide-react'
import type { AppSettings, ResetTimestamps, WeeklyIncomeRecord } from '@shared/types'
import { loadTestSnapshot, removeTestSnapshot } from './utils/testSnapshot'
import { dedupeIncomeHistory, getFutureResetTimestampPatch } from './utils/startupRepair'
import { storeApi, updaterApi } from './services/bridge'
import { useReminders } from './hooks/useReminders'
import { useAutoRefresh } from './hooks/useAutoRefresh'

interface BootstrapData {
  settings: AppSettings
  characters: Awaited<ReturnType<typeof storeApi.getCharacters>>
  resetTimestamps: ResetTimestamps
  dropItems: Awaited<ReturnType<typeof storeApi.getDropItems>>
  dropRecords: Awaited<ReturnType<typeof storeApi.getDropRecords>>
  incomeHistory: WeeklyIncomeRecord[]
  bossPresets: Awaited<ReturnType<typeof storeApi.getBossPresets>>
  ledgerEntries: Awaited<ReturnType<typeof storeApi.getLedgerEntries>>
}

async function writeBootstrapData(data: BootstrapData): Promise<void> {
  await storeApi.setBootstrapData({
    settings: data.settings,
    characters: data.characters,
    resetTimestamps: data.resetTimestamps,
    dropItems: data.dropItems,
    dropRecords: data.dropRecords,
    incomeHistory: data.incomeHistory,
    pendingWeeklyResetRecord: null,
    bossPresets: data.bossPresets,
    ledgerEntries: data.ledgerEntries
  })
}

/**
 * 예전 버전 호환: 가상 시간 백업을 Renderer(localStorage)에 두던 버전에서 남은 백업이 있으면 되돌리고 지운다.
 * 지금은 Main이 백업·복원을 맡으므로 새 백업은 만들지 않는다.
 */
async function restoreSnapshotIfNeeded(): Promise<void> {
  if (typeof window === 'undefined') return

  const snapshot = loadTestSnapshot(window.localStorage)
  const virtualNowIso = getVirtualNowIso()
  if (!snapshot) {
    removeTestSnapshot(window.localStorage)
    return
  }
  if (virtualNowIso) return

  await writeBootstrapData({
    // 화면은 API 키를 모른다 — 빈 키를 보내면 Main이 저장된 키를 그대로 둔다
    settings: { ...snapshot.settings, apiKey: '' },
    characters: snapshot.characters,
    resetTimestamps: snapshot.resetTimestamps,
    dropItems: snapshot.dropItems,
    dropRecords: snapshot.dropRecords,
    incomeHistory: snapshot.incomeHistory,
    bossPresets: snapshot.bossPresets,
    ledgerEntries: snapshot.ledgerEntries
  })
  removeTestSnapshot(window.localStorage)
}

/**
 * 미래로 밀린 초기화 시각과 같은 주차 결산 중복만 고친다. 고칠 칸만 따로 저장해 다른 저장값
 * (Main이 시작할 때 만든 결산 팝업 기록 등)은 덮지 않는다
 */
async function sanitizePersistedDataIfNeeded(): Promise<void> {
  if (getVirtualNowIso()) return

  const [resetTimestamps, incomeHistory] = await Promise.all([
    storeApi.getResetTimestamps(),
    storeApi.getIncomeHistory()
  ])
  const timestampPatch = getFutureResetTimestampPatch(resetTimestamps, new Date().toISOString())
  if (Object.keys(timestampPatch).length > 0) {
    await storeApi.patchResetTimestamps(timestampPatch)
  }
  const dedupedHistory = dedupeIncomeHistory(incomeHistory)
  if (dedupedHistory.length !== incomeHistory.length) {
    await storeApi.setIncomeHistory(dedupedHistory)
  }
}

type Page =
  | 'dashboard'
  | 'income'
  | 'drop-settings'
  | 'ledger'
  | 'potion-session'
  | 'calendar'
  | 'homework'
  | 'equipment'
  | 'spec'
  | 'character-history'
  | 'enhance-history'
  | 'notes'
  | 'boss'
  | 'events'
  | 'settings'
  | 'dev-admin'
declare const __APP_VERSION__: string

/** 화면 이름·아이콘 (사이드바 순서) — 사이드바 버튼과 통합 검색(Ctrl+K)이 함께 쓴다 */
const PAGE_META: Record<Page, { label: string; icon: LucideIcon }> = {
  dashboard: { label: '대시보드', icon: LayoutDashboard },
  income: { label: '수익 현황', icon: TrendingUp },
  'drop-settings': { label: '드롭 아이템', icon: Package },
  ledger: { label: '가계부', icon: BookOpen },
  'potion-session': { label: '사냥 기록', icon: ScrollText },
  calendar: { label: '활동 달력', icon: CalendarDays },
  boss: { label: '보스', icon: Crown },
  homework: { label: '스케줄러 컨텐츠', icon: ClipboardCheck },
  notes: { label: '노트', icon: NotebookPen },
  equipment: { label: '장비 확인', icon: Shirt },
  spec: { label: '캐릭터 스펙', icon: Swords },
  'character-history': { label: '캐릭터 히스토리', icon: History },
  'enhance-history': { label: '강화 기록', icon: Star },
  events: { label: '새소식', icon: Megaphone },
  settings: { label: '설정', icon: SettingsIcon },
  'dev-admin': { label: '개발 관리자', icon: ShieldAlert }
}

/** 사이드바 월드 보기(WorldSwitcher)로 거르는 화면(수익 화면·숙제). 캐릭터 한 명을 보는 화면(장비·스펙·히스토리·강화)은 거르지 않는다 */
const WORLD_SCOPED_PAGES: ReadonlySet<Page> = new Set([
  'dashboard',
  'income',
  'drop-settings',
  'ledger',
  'potion-session',
  'calendar',
  'homework'
])

type SidebarUpdateStatus = 'idle' | 'downloading' | 'downloaded' | 'error'

function App(): React.JSX.Element {
  const loadCharacters = useCharacterStore((state) => state.load)
  const {
    load: loadSettings,
    theme,
    customPalette,
    cardStyle,
    cardColors,
    font,
    hasApiKey,
    loaded: settingsLoaded
  } = useSettingsStore(
    useShallow((state) => ({
      load: state.load,
      theme: state.theme,
      customPalette: state.customPalette,
      cardStyle: state.cardStyle,
      cardColors: state.cardColors,
      font: state.font,
      hasApiKey: state.hasApiKey,
      loaded: state.loaded
    }))
  )
  const recalculate = useIncomeStore((state) => state.recalculate)
  const {
    load: loadDrops,
    resetScoreboard,
    dismissScoreboard
  } = useDropStore(
    useShallow((state) => ({
      load: state.load,
      resetScoreboard: state.resetScoreboard,
      dismissScoreboard: state.dismissScoreboard
    }))
  )
  const loadPresets = usePresetStore((state) => state.load)
  const loadLedger = useLedgerStore((state) => state.load)
  const loadPotionSessions = usePotionSessionStore((state) => state.load)
  const [isAppLoading, setIsAppLoading] = useState(true)
  // 설정 > 알림의 Windows 알림 (스토어를 다 불러온 뒤부터)
  useReminders(!isAppLoading)
  // 설정 > 알림의 자동 갱신 (캐릭터 정보·스케줄러를 주기마다)
  useAutoRefresh(!isAppLoading)
  const [page, setPage] = useState<Page>('dashboard')
  /** 다음에 설정을 열 때 보여 줄 탭 (대시보드 [목표 자산 설정]·퀘스트). 설정을 벗어나면 지운다 */
  const [settingsTab, setSettingsTab] = useState<SettingsTabId | undefined>(undefined)
  // 설정을 보던 중 통합 검색으로 다른 설정 탭을 열 때 탭을 옮기도록 요청마다 늘린다
  const [settingsTabRequest, setSettingsTabRequest] = useState(0)
  useEffect(() => {
    if (page !== 'settings') setSettingsTab(undefined)
  }, [page])
  /** 통합 검색으로 고른 캐릭터를 열 화면. 그 화면을 벗어나면 지운다 (다음에 열면 평소처럼 첫 캐릭터) */
  const [characterFocus, setCharacterFocus] = useState<{
    page: CharacterCommandPage
    characterId: string
    seq: number
  } | null>(null)
  useEffect(() => {
    if (characterFocus && page !== characterFocus.page) setCharacterFocus(null)
  }, [page, characterFocus])
  const openSettingsTab = useCallback((tab: SettingsTabId) => {
    setSettingsTab(tab)
    setSettingsTabRequest((n) => n + 1)
    setPage('settings')
  }, [])
  const openCharacter = useCallback((target: CharacterCommandPage, characterId: string) => {
    // 같은 화면을 보던 중이어도 새로 그려 고른 캐릭터로 시작한다
    setCharacterFocus((prev) => ({ page: target, characterId, seq: (prev?.seq ?? 0) + 1 }))
    setPage(target)
  }, [])
  /** 통합 검색으로 연 캐릭터 화면이면 그 캐릭터로 시작한다 (같은 화면이어도 key를 바꿔 새로 그린다) */
  const focusFor = (target: CharacterCommandPage): typeof characterFocus =>
    characterFocus?.page === target ? characterFocus : null
  const pageCommands = useMemo<CommandItem[]>(
    () =>
      (Object.keys(PAGE_META) as Page[])
        .filter((target) => target !== 'dev-admin' || import.meta.env.DEV)
        .map((target) => ({
          id: `page:${target}`,
          group: '화면' as const,
          label: PAGE_META[target].label,
          icon: PAGE_META[target].icon,
          run: () => setPage(target)
        })),
    []
  )
  const commands = useCommandItems({ pages: pageCommands, openSettingsTab, openCharacter })
  const navButtonProps = (
    target: Page
  ): { icon: React.ReactNode; label: string; active: boolean; onClick: () => void } => {
    const Icon = PAGE_META[target].icon
    return {
      icon: <Icon size={20} />,
      label: PAGE_META[target].label,
      active: page === target,
      onClick: () => setPage(target)
    }
  }
  const [bossTab, setBossTab] = useState<BossTabId | undefined>(undefined)
  // 같은 탭을 다시 요청해도(보스 페이지에서 다른 탭을 보던 중) 탭을 바꾸도록 요청마다 늘린다
  const [bossTabRequest, setBossTabRequest] = useState(0)
  useEffect(() => {
    if (page !== 'boss') setBossTab(undefined)
  }, [page])
  /** 다음에 노트를 열 때 보여 줄 탭 (대시보드 [등록하러 가기] → 스펙업 목표). 노트를 벗어나면 지운다 */
  const [notesTab, setNotesTab] = useState<NotesTabId | undefined>(undefined)
  useEffect(() => {
    if (page !== 'notes') setNotesTab(undefined)
  }, [page])
  /** 보스 파티 알림 [보기]·대시보드 다음 파티 칩·드롭 아이템 [파티 등록하기] → 보스 > 보스 파티 */
  const openBossParties = (): void => {
    setBossTab('parties')
    setBossTabRequest((n) => n + 1)
    setPage('boss')
  }
  const [apiKeyFocusRequest, setApiKeyFocusRequest] = useState(0)
  const handleApiKeyFocusHandled = useCallback(() => setApiKeyFocusRequest(0), [])
  const showApiKeyNotice = !isAppLoading && settingsLoaded && !hasApiKey && page !== 'settings'
  // 상단 알약과 페이지 안 API 키 안내(Common/ApiKeyNotice)의 [API 키 입력] — 설정의 API 키 입력란으로 이동
  const openApiKeyInput = useCallback(() => {
    setPage('settings')
    setApiKeyFocusRequest((n) => n + 1)
  }, [])
  useEffect(() => {
    window.addEventListener(API_KEY_INPUT_REQUEST_EVENT, openApiKeyInput)
    return () => window.removeEventListener(API_KEY_INPUT_REQUEST_EVENT, openApiKeyInput)
  }, [openApiKeyInput])
  const [vtActive, setVtActive] = useState(() => !!getVirtualNowIso())
  const [sidebarUpdateStatus, setSidebarUpdateStatus] = useState<SidebarUpdateStatus>('idle')
  const [updateStage, setUpdateStage] = useState<UpdateModalStage | null>(null)
  /** 테스트 옵션 미리보기 여부 (실제 다운로드·설치를 호출하지 않는다) */
  const [isUpdatePreview, setIsUpdatePreview] = useState(false)
  const [updateVersion, setUpdateVersion] = useState('')
  const [updateProgress, setUpdateProgress] = useState<number>(0)
  const [updateReleaseNotes, setUpdateReleaseNotes] = useState<string | null>(null)
  const [updateReleaseDate, setUpdateReleaseDate] = useState<string | null>(null)
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false)
  const sidebarUpdateDoneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startupSyncTriggeredRef = useRef(false)
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const [isDataLoadDelayed, setIsDataLoadDelayed] = useState(false)

  useLayoutEffect(() => {
    applyTheme(theme, { customPalette, cardStyle, cardColors })
  }, [theme, customPalette, cardStyle, cardColors])

  useEffect(() => {
    applyFont(font)
  }, [font])

  useEffect(() => {
    let isMounted = true
    let initDone = false
    async function init(): Promise<void> {
      const minDisplayPromise = new Promise((resolve) => setTimeout(resolve, 800))
      const safetyTimeout = new Promise((resolve) => setTimeout(resolve, 4000))

      const initPromise = (async () => {
        try {
          await useAuthStore.getState().initAuth()
          // 가상 시각은 Main이 주인이다. 데이터를 불러오기 전에 이 창의 시계를 Main에 맞춘다
          await syncVirtualNowFromMain()
          if (isMounted) setVtActive(!!getVirtualNowIso())
          await restoreSnapshotIfNeeded()
          await sanitizePersistedDataIfNeeded()
          await Promise.all([
            loadSettings(),
            loadCharacters(),
            loadDrops(),
            loadPresets(),
            loadLedger(),
            loadPotionSessions(),
            useNotesStore.getState().load(),
            useProfileStore.getState().load(),
            useProgressStore.getState().load()
          ])
          recalculate()
        } catch (err) {
          reportError('App init', err, '데이터를 불러오지 못했습니다. 앱을 다시 시작해 주세요.')
        } finally {
          initDone = true
          if (isMounted) setIsDataLoadDelayed(false)
        }
      })()

      await Promise.race([Promise.all([initPromise, minDisplayPromise]), safetyTimeout])

      if (isMounted) {
        setIsAppLoading(false)
        // 안전 타임아웃으로 스플래시를 먼저 닫았다면 불러오기가 끝날 때까지 안내한다 (스토어는 불러오기 전 저장을 막는다)
        if (!initDone) setIsDataLoadDelayed(true)
      }
    }
    init()
    return () => {
      isMounted = false
    }
  }, [])

  // 앱 실행 시 캐릭터 새로고침 및 스케줄러 동기화 자동 실행
  useEffect(() => {
    if (isAppLoading || !settingsLoaded || isDataLoadDelayed) return
    if (startupSyncTriggeredRef.current) return
    startupSyncTriggeredRef.current = true

    const characters = useCharacterStore.getState().characters

    if (!hasApiKey || characters.length === 0) return

    void useCharacterStore
      .getState()
      .refreshCharacters()
      .catch((error) => {
        console.error('[App] 앱 실행 중 캐릭터 및 스케줄러 동기화 오류:', error)
      })
  }, [isAppLoading, settingsLoaded, isDataLoadDelayed, hasApiKey])

  // 출석 체크: 앱을 켤 때, 창을 다시 보거나 절전에서 돌아올 때, 켜 둔 채 자정(KST)이 지났을 때.
  // 하루 한 번만 경험치를 주는 판정은 Main이 하므로 여러 번 불러도 안전하다 (오늘 이미 출석했으면 부르지 않는다)
  useEffect(() => {
    if (isAppLoading || isDataLoadDelayed) return
    const run = (): void => {
      // 주간 보스를 이미 다 깨 더 깰 보스가 없으면 새 날에도 일일 퀘스트 '보스 클리어 체크'를 채운다
      // (오늘 이미 채웠으면 Main을 부르지 않는다)
      if (hasNoBossLeftToClear(useCharacterStore.getState().characters)) reportQuestAction('boss')
      const { loaded, progress } = useProgressStore.getState()
      if (loaded && progress.lastAttendanceDate === toKstDateStr()) return
      void checkInToday().catch((error) => console.error('[App] 출석 체크 실패:', error))
    }
    let midnightTimer: ReturnType<typeof setTimeout> | undefined
    const scheduleMidnight = (): void => {
      const nextDayStart = getKstDailyStart().getTime() + 24 * 60 * 60 * 1000
      midnightTimer = setTimeout(
        () => {
          run()
          scheduleMidnight()
        },
        Math.max(1_000, nextDayStart - getNow().getTime() + 1_000)
      )
    }
    run()
    scheduleMidnight()
    const offResumed = window.appApi?.onResumed?.(run)
    window.addEventListener('focus', run)
    return () => {
      clearTimeout(midnightTimer)
      offResumed?.()
      window.removeEventListener('focus', run)
    }
  }, [isAppLoading, isDataLoadDelayed])

  // 절전·화면 잠금에서 돌아오거나 창을 다시 볼 때 캐릭터를 다시 불러와 날짜 경계(일간·월간 초기화)를 확인한다.
  // 예전 60초 폴링을 대신하며, 불러오는 동안 사용자가 바꾼 내용은 characterStore가 버리지 않게 지킨다
  useEffect(() => {
    let lastRefreshAt = 0
    const refresh = (): void => {
      const now = Date.now()
      if (now - lastRefreshAt < 30_000) return
      lastRefreshAt = now
      void loadCharacters()
    }
    const offResumed = window.appApi?.onResumed?.(() => {
      lastRefreshAt = 0
      refresh()
    })
    window.addEventListener('focus', refresh)
    return () => {
      offResumed?.()
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    const eventName = getVirtualTimeChangedEventName()
    // 가상 시간을 끄면 Main이 모든 데이터를 켜기 전 상태로 되돌리므로 스토어를 모두 다시 불러온다
    const onVirtualTimeChanged = async (): Promise<void> => {
      await Promise.all([
        loadSettings(),
        loadCharacters(),
        loadDrops(),
        loadPresets(),
        loadLedger(),
        loadPotionSessions(),
        useNotesStore.getState().load()
      ])
      recalculate()
      setVtActive(!!getVirtualNowIso())
    }
    window.addEventListener(eventName, onVirtualTimeChanged)
    return () => window.removeEventListener(eventName, onVirtualTimeChanged)
  }, [])

  useEffect(() => {
    // record가 null이면 보여 줄 결산이 없는 초기화(빈 주차)라 다시 불러오기만 한다
    const handleWeeklyReset = async (record: WeeklyIncomeRecord | null): Promise<void> => {
      await Promise.all([loadCharacters(), loadDrops()])
      recalculate()
      if (record) useDropStore.getState().setResetScoreboard(record)
    }
    // 이 창의 리스너만 해제한다 (예전 removeAllListeners는 다른 리스너까지 지웠다)
    return window.appApi?.onWeeklyResetApplied?.((record) => void handleWeeklyReset(record))
  }, [])

  // 사냥 위젯 등 다른 창에서 저장한 데이터를 다시 불러온다
  useEffect(() => {
    if (!window.pipApi?.onStoreChanged) return
    return window.pipApi.onStoreChanged((channel) => {
      const keys = getChangedStoreKeys(channel)
      if (keys.includes('potionSessionEntries')) void usePotionSessionStore.getState().load()
      if (keys.includes('ledgerEntries')) void useLedgerStore.getState().load()
      if (keys.includes('settings')) void useSettingsStore.getState().load()
      if (keys.includes('notesData')) void useNotesStore.getState().load()
      // 다른 창이 바꿨거나 Main이 고친 캐릭터 (API 키를 넣은 뒤 백업 식별자 되돌리기 등)
      if (keys.includes('characters')) void useCharacterStore.getState().load()
      if (keys.includes('userProgress')) {
        void reloadProgressFromOtherWindow(true).catch((error) =>
          console.error('[App] 출석·퀘스트 정보 다시 불러오기 실패:', error)
        )
      }
      if (keys.includes('potionSessionEntries') || keys.includes('ledgerEntries')) {
        useAuthStore.getState().markDataChanged()
      }
    })
  }, [])

  useEffect(() => {
    if (!window.appApi?.onRequestExit) return
    const unsubscribe = window.appApi.onRequestExit(() => {
      const { isAuthenticated } = useAuthStore.getState()
      if (isAuthenticated) {
        setShowExitConfirm(true)
      } else {
        void window.appApi.confirmExit(true)
      }
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const clearSidebarDoneTimer = (): void => {
      if (!sidebarUpdateDoneTimerRef.current) return
      clearTimeout(sidebarUpdateDoneTimerRef.current)
      sidebarUpdateDoneTimerRef.current = null
    }

    // 테스트 옵션에서 모달 화면만 확인할 때 (실제 업데이트와 무관)
    const handlePreview = (event: Event): void => {
      const stage = (event as CustomEvent<{ stage: UpdateModalStage }>).detail?.stage
      if (!stage) return
      setUpdateVersion('0.0.0-preview')
      setUpdateReleaseNotes(null)
      setUpdateReleaseDate(null)
      setUpdateProgress(stage === 'downloading' ? 68 : 0)
      setIsUpdatePreview(true)
      setUpdateStage(stage)
    }
    window.addEventListener(UPDATE_MODAL_PREVIEW_EVENT, handlePreview)

    const offAvailable = updaterApi.onUpdateAvailable((info) => {
      setIsUpdatePreview(false)
      setUpdateVersion(info.version)
      setUpdateProgress(0)
      setUpdateReleaseNotes(info.releaseNotes ?? null)
      setUpdateReleaseDate(info.releaseDate ?? null)
      setUpdateStage('available')
    })
    const offDownloading = updaterApi.onUpdateDownloading(() => {
      clearSidebarDoneTimer()
      setUpdateProgress(0)
      setSidebarUpdateStatus('downloading')
      setUpdateStage('downloading')
    })
    const offProgress = updaterApi.onUpdateProgress((percent) => {
      setUpdateProgress(percent)
    })
    const offDownloaded = updaterApi.onUpdateDownloaded((info) => {
      setSidebarUpdateStatus('downloading')
      setUpdateProgress(100)
      setUpdateVersion(info.version)
      setUpdateReleaseNotes(info.releaseNotes ?? null)
      setUpdateReleaseDate(info.releaseDate ?? null)
      setUpdateStage('downloaded')
      sidebarUpdateDoneTimerRef.current = setTimeout(() => {
        setSidebarUpdateStatus('downloaded')
      }, 900)
    })
    const offError = updaterApi.onUpdateError(() => {
      clearSidebarDoneTimer()
      setSidebarUpdateStatus('error')
      // 오류 내용은 설정 화면에서 안내하므로 모달은 닫는다
      setUpdateStage(null)
      // 사이드바에 오류 표시가 계속 남지 않도록 잠시 후 되돌린다
      sidebarUpdateDoneTimerRef.current = setTimeout(() => {
        setSidebarUpdateStatus('idle')
      }, 8000)
    })
    const offNotAvailable = updaterApi.onUpdateNotAvailable(() => {
      clearSidebarDoneTimer()
      setSidebarUpdateStatus('idle')
      setUpdateStage(null)
    })

    return () => {
      clearSidebarDoneTimer()
      window.removeEventListener(UPDATE_MODAL_PREVIEW_EVENT, handlePreview)
      offAvailable()
      offDownloading()
      offProgress()
      offDownloaded()
      offError()
      offNotAvailable()
    }
  }, [])

  // 창 버튼 영역(최소화·최대화·닫기)과 시작 화면 바탕을 L자 틀(제목 표시줄·사이드바) 색으로 즉시 맞춘다.
  // 테마 변수는 위 applyTheme 효과가 먼저 달아 두므로 여기서 읽는 색은 바뀐 테마 색이다
  const sidebarRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!sidebarRef.current) return
    const colors = readTitleBarColors(sidebarRef.current)
    if (!colors) return
    window.appApi?.setTitleBarColors?.(colors).catch((error: unknown) => {
      console.error('[App] 제목 표시줄 색을 맞추지 못했습니다:', error)
    })
  }, [theme, customPalette])

  return (
    <>
      <SplashScreen isLoading={isAppLoading} />
      <div
        className={`flex h-screen pt-[var(--title-bar-height)] overflow-hidden bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 transition-opacity duration-500 ${
          isAppLoading ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* 제목 표시줄 가운데 통합 검색 (Ctrl+K) */}
        <CommandBar commands={commands} enabled={!isAppLoading} />
        {/* Sidebar */}
        <nav
          ref={sidebarRef}
          className="w-14 bg-white dark:bg-gray-800 flex flex-col items-center pt-3 pb-4 gap-2 shrink-0 min-h-0 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {vtActive && (
            <div className="mb-2 px-1">
              <div
                className="flex items-center justify-center gap-1 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 rounded-lg py-1 px-1.5"
                title="가상 시간 활성"
              >
                <FlaskConical size={10} />
                <span className="text-[9px] font-bold leading-none">TEST</span>
              </div>
            </div>
          )}
          <AccountSwitcher onManage={() => setPage('settings')} />
          <WorldSwitcher enabled={WORLD_SCOPED_PAGES.has(page)} />
          <NavButton {...navButtonProps('dashboard')} />
          <NavButton {...navButtonProps('income')} />
          <NavButton {...navButtonProps('drop-settings')} />
          <NavButton {...navButtonProps('ledger')} />
          <NavButton {...navButtonProps('potion-session')} />
          <NavButton {...navButtonProps('calendar')} />
          <NavButton {...navButtonProps('boss')} />
          <NavDivider />
          <NavButton {...navButtonProps('homework')} />
          <NavButton {...navButtonProps('notes')} />
          <NavButton {...navButtonProps('equipment')} />
          <NavButton {...navButtonProps('spec')} />
          <NavButton {...navButtonProps('character-history')} />
          <NavButton {...navButtonProps('enhance-history')} />
          <NavDivider />
          <NavButton {...navButtonProps('events')} />
          <NavButton {...navButtonProps('settings')} />
          {import.meta.env.DEV && (
            <NavButton
              {...navButtonProps('dev-admin')}
              icon={<ShieldAlert size={20} className="text-violet-500" />}
            />
          )}

          {/* NEXON Open API 출처 표시 (이용약관 제6조 ④ 준수) */}
          {sidebarUpdateStatus !== 'idle' && (
            <div className="mt-auto mb-2 flex w-10 flex-col items-center gap-1 px-1">
              <div className="h-1 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                  className={`h-full rounded-full ${
                    sidebarUpdateStatus === 'error'
                      ? 'w-full bg-red-400'
                      : sidebarUpdateStatus === 'downloaded'
                        ? 'w-full bg-emerald-400'
                        : 'w-full animate-pulse bg-blue-400'
                  }`}
                />
              </div>
              <span className="text-[7px] leading-none text-gray-400 dark:text-gray-500">
                {sidebarUpdateStatus === 'downloaded'
                  ? 'READY'
                  : sidebarUpdateStatus === 'error'
                    ? 'ERR'
                    : '받는 중'}
              </span>
            </div>
          )}
          <div
            className={`${sidebarUpdateStatus === 'idle' ? 'mt-auto ' : ''}pb-1 flex flex-col items-center gap-0.5`}
          >
            <span className="text-[7px] text-gray-300 dark:text-gray-600 leading-tight text-center">
              Powered by
            </span>
            <span className="text-[7px] text-gray-400 dark:text-gray-500 font-semibold leading-tight text-center">
              NEXON
            </span>
            <span className="text-[7px] text-gray-400 dark:text-gray-500 leading-tight text-center">
              Open API
            </span>
            <span className="mt-1 text-[9px] text-gray-400 dark:text-gray-500 leading-tight text-center tabular-nums">
              v{__APP_VERSION__}
            </span>
          </div>
        </nav>

        {/* Main content — 제목 표시줄·사이드바(같은 색 L자 틀) 안쪽에 둥근 모서리로 파인 면.
            -ml-px: 예전 사이드바 오른쪽 테두리 자리에 왼쪽 테두리를 겹쳐 콘텐츠 폭을 그대로 둔다 */}
        <main className="-ml-px flex-1 overflow-y-auto rounded-tl-2xl border-l border-t border-gray-200 bg-canvas dark:border-gray-700 dark:bg-gray-900">
          {page === 'dashboard' && (
            <Dashboard
              onOpenGoalSettings={() => {
                setSettingsTab('goal')
                setPage('settings')
              }}
              onOpenBossParties={openBossParties}
              onOpenSpecGoals={() => {
                setNotesTab('spec-goals')
                setPage('notes')
              }}
              onOpenQuestSettings={() => {
                setSettingsTab('quest')
                setPage('settings')
              }}
              onOpenAttendanceSettings={() => {
                setSettingsTab('pet')
                setPage('settings')
              }}
            />
          )}
          {page === 'income' && <IncomePage />}
          {page === 'drop-settings' && <DropItemSettings onOpenBossParty={openBossParties} />}
          {page === 'ledger' && <Ledger />}
          {page === 'potion-session' && <PotionSession />}
          {page === 'calendar' && <ActivityCalendar />}
          {page === 'homework' && <Homework />}
          {page === 'equipment' && (
            <CharacterEquipment
              key={focusFor('equipment')?.seq}
              initialCharacterId={focusFor('equipment')?.characterId}
            />
          )}
          {page === 'spec' && (
            <CharacterSpec
              key={focusFor('spec')?.seq}
              initialCharacterId={focusFor('spec')?.characterId}
            />
          )}
          {page === 'character-history' && (
            <CharacterHistoryPage
              key={focusFor('character-history')?.seq}
              initialCharacterId={focusFor('character-history')?.characterId}
            />
          )}
          {page === 'settings' && (
            <Settings
              apiKeyFocusRequest={apiKeyFocusRequest}
              onApiKeyFocusHandled={handleApiKeyFocusHandled}
              onNavigateDevAdmin={() => setPage('dev-admin')}
              onOpenPage={setPage}
              initialTab={settingsTab}
              tabRequest={settingsTabRequest}
            />
          )}
          {page === 'enhance-history' && <EnhanceHistory />}
          {page === 'notes' && <NotesPage initialTab={notesTab} />}
          {page === 'boss' && <BossPage initialTab={bossTab} tabRequest={bossTabRequest} />}
          {page === 'events' && <EventsPage />}
          {page === 'dev-admin' && import.meta.env.DEV && <DevAdmin />}
        </main>

        <NoticeToast />
        {!isAppLoading && (
          <TopBannerStack lowered={showApiKeyNotice || isDataLoadDelayed}>
            <ResetNoticeBanner onOpenHomework={() => setPage('homework')} />
            <BossPartyReminderBanner onOpen={openBossParties} />
            <SundayMapleBanner hasApiKey={hasApiKey} />
          </TopBannerStack>
        )}
        <AchievementTracker enabled={!isAppLoading && !isDataLoadDelayed} />
        {isDataLoadDelayed && (
          <div
            role="status"
            className="fixed left-1/2 top-[calc(var(--title-bar-height)_+_0.75rem)] z-[60] -translate-x-1/2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800 shadow dark:border-amber-500/40 dark:bg-amber-950/80 dark:text-amber-200"
          >
            데이터를 불러오는 중입니다. 끝날 때까지 기록을 추가하거나 바꿀 수 없습니다.
          </div>
        )}

        {/* 주간 초기화 스코어보드 */}
        {!isAppLoading && resetScoreboard && (
          <WeeklyScoreboard
            record={resetScoreboard}
            onClose={dismissScoreboard}
            onNavigateIncome={() => setPage('income')}
          />
        )}

        {/* API 키 미입력 안내: 상단에서 슬라이드되어 나타나며 클릭 시 설정의 API 키 입력란으로 이동 */}
        {showApiKeyNotice && (
          <button
            type="button"
            onClick={openApiKeyInput}
            className="fixed top-[calc(var(--title-bar-height)_+_0.75rem)] left-1/2 z-40 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shadow-lg shadow-amber-500/25 cursor-pointer transition-[translate,background-color] duration-500 ease-out starting:-translate-y-[200%]"
          >
            <KeyRound size={14} />
            API 키를 입력해주세요
          </button>
        )}

        {/* 인증 및 동기화 모달 */}
        <AuthModal />
        <MigrationConfirmModal />
        <ExitConfirmModal isOpen={showExitConfirm} onClose={() => setShowExitConfirm(false)} />
        {/* 넥슨 API가 끝내 실패하면(점검·키 오류 등) 오류 종류별 팝업 */}
        <NexonErrorPopup />
        {updateStage && (
          <UpdateModal
            stage={updateStage}
            version={updateVersion}
            downloadProgress={updateProgress}
            releaseNotes={updateReleaseNotes}
            releaseDate={updateReleaseDate}
            onDownload={() =>
              isUpdatePreview ? setUpdateStage('downloading') : updaterApi.downloadUpdate()
            }
            onInstall={() => (isUpdatePreview ? setUpdateStage(null) : updaterApi.installUpdate())}
            onClose={() => setUpdateStage(null)}
            onShowChangelog={() => setIsChangelogModalOpen(true)}
          />
        )}
        <ChangelogModal
          isOpen={isChangelogModalOpen}
          onClose={() => setIsChangelogModalOpen(false)}
        />
      </div>
    </>
  )
}

/** 사이드바 메뉴 묶음(수익 · 캐릭터 · 설정) 사이 구분선 */
function NavDivider(): React.JSX.Element {
  return <div aria-hidden className="my-1 h-px w-8 shrink-0 bg-gray-200 dark:bg-gray-700" />
}

function NavButton({
  icon,
  label,
  active,
  onClick
}: {
  icon: React.ReactNode
  label: string
  active: boolean
  onClick: () => void
}): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null)
  // 사이드바는 창이 낮으면 세로로 스크롤되어(overflow) 안쪽 absolute 툴팁이 잘린다. 버튼 위치를 재서 fixed로 띄운다
  const [tooltip, setTooltip] = useState<{ left: number; top: number } | null>(null)
  const showTooltip = (): void => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) setTooltip({ left: rect.left, top: rect.bottom + 4 })
  }
  return (
    <div className="relative" onMouseEnter={showTooltip} onMouseLeave={() => setTooltip(null)}>
      <button
        ref={buttonRef}
        aria-label={label}
        onClick={onClick}
        className={`w-10 h-10 flex items-center justify-center rounded-xl transition ${
          active
            ? 'bg-blue-600 text-white shadow'
            : 'text-gray-400 dark:text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200'
        }`}
      >
        {icon}
      </button>
      {tooltip && (
        <span
          aria-hidden
          style={{ left: tooltip.left, top: tooltip.top }}
          className="animate-row-enter pointer-events-none fixed z-[70] whitespace-nowrap rounded-lg bg-gray-900/95 dark:bg-gray-700 px-2 py-1 text-[11px] font-semibold text-white shadow-lg"
        >
          {label}
        </span>
      )}
    </div>
  )
}

export default App
