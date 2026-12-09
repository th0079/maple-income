import React, { useEffect, useRef, useState } from 'react'
import { useSettingsStore } from '../../stores/settingsStore'
import { useShallow } from 'zustand/react/shallow'
import { useAuthStore, reloadAllStores } from '../../stores/authStore'
import { useNoticeStore } from '../../stores/noticeStore'
import { CLOUD_SYNC_ENABLED } from '../../config/features'
import { appApi, backupApi, storeApi, syncApi, updaterApi } from '../../services/bridge'
import {
  KeyRound,
  Save,
  Eye,
  EyeOff,
  Info,
  Palette,
  Tag,
  Target,
  Banknote,
  FlaskConical,
  Play,
  RotateCcw,
  RefreshCw,
  FileText,
  Search,
  Cloud,
  CheckCircle2,
  Camera,
  LogOut,
  User,
  UserPen,
  ChevronDown,
  CloudUpload,
  CloudDownload,
  MonitorSmartphone,
  Download,
  Upload,
  FileUp,
  FolderOpen,
  Settings as SettingsIcon,
  ShieldAlert,
  Type
} from 'lucide-react'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import DataOverwriteConfirmModal from '../Common/DataOverwriteConfirmModal'
import AutoBackupSettings from './AutoBackupSettings'
import DesktopSettings from './DesktopSettings'
import { formatMesoInput, parseMesoInputOrNaN } from '../../utils/koreanNumber'
import { resolveDisplayName } from '../../utils/nickname'
import ProfileEditModal from './ProfileEditModal'
import ProgramInfoModal from './ProgramInfoModal'
import ChangelogModal from '../Common/ChangelogModal'
import DevSampleDataPanel from './DevSampleDataPanel'
import PetLevelTestPanel from './PetLevelTestPanel'
import SundayMapleTestPanel from './SundayMapleTestPanel'
import UserManual from './UserManual'
import type { ManualPageId } from './userManualContent'
import ResetNoticeTestPanel from './ResetNoticeTestPanel'
import ThemeSelector from './ThemeSelector'
import CustomThemeEditor from './CustomThemeEditor'
import CardColorSettings from './CardColorSettings'
import FontSelector from './FontSelector'
import { SETTINGS_TABS, type SettingsTabId } from './settingsTabs'
import PetSettings from './PetSettings'
import QuestSettings from './QuestSettings'
import AchievementSettings from './AchievementSettings'
import AccountSettings, { CurrentAccountHeading } from './AccountSettings'
import ProfileProgressStats from './ProfileProgressStats'
import { useProfileStore } from '../../stores/profileStore'
import { UPDATE_MODAL_PREVIEW_EVENT, type UpdateModalStage } from '../Common/UpdateModal'
import {
  clearVirtualNowIso,
  getVirtualNowIso,
  setVirtualNowIso,
  getVirtualTimeChangedEventName
} from '../../utils/resetTracker'
import type { SqliteDebugRecord } from '@shared/dbDebug'
import PageHeader from '../Common/PageHeader'
import { Button, Callout, defaultCardColors, type ThemeId } from '../../design-system'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

declare const __APP_VERSION__: string

const TEST_OPTIONS_ENABLED_KEY = 'msi.testOptionsEnabled'
/**
 * 테스트 옵션(가상 시간·SQLite 레코드 검색·업데이트 모달 미리보기)은 개발 모드(npm run dev)에서만 연다.
 * 배포판에서는 화면에서 숨기고, Main도 가상 시간 켜기와 DB 검색을 거부한다 (lib/devOnly.ts)
 */
const TEST_OPTIONS_AVAILABLE = import.meta.env.DEV
/** 대시보드 표시명 최대 길이 */
export type { SettingsTabId } from './settingsTabs'

type DbSearchTable = 'all' | 'app_state' | 'app_meta'
type DataActionNotice = { tone: 'success' | 'error'; text: string }
type CloudLoadDialogState =
  | { status: 'closed' }
  | { status: 'checking' }
  | { status: 'ready'; savedAt: string | null }
  | { status: 'error'; message: string }

function formatSavedAt(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR')
}

interface SettingsProps {
  /** 0보다 크면 API 키 입력란으로 스크롤 후 포커스한다 (값이 바뀔 때마다 재요청) */
  apiKeyFocusRequest?: number
  onApiKeyFocusHandled?: () => void
  onNavigateDevAdmin?: () => void
  /** 사용설명서의 [이 화면 열기] */
  onOpenPage?: (page: ManualPageId) => void
  /** 처음 열 탭 (없으면 계정) — 대시보드의 [목표 자산 설정]은 goal로 연다 */
  initialTab?: SettingsTabId
  /** 바뀔 때마다 initialTab으로 다시 옮긴다 (설정을 보던 중 통합 검색으로 다른 탭을 열 때) */
  tabRequest?: number
}

export default function Settings({
  apiKeyFocusRequest = 0,
  onApiKeyFocusHandled,
  onNavigateDevAdmin,
  onOpenPage,
  initialTab = 'account',
  tabRequest = 0
}: SettingsProps): React.JSX.Element {
  const {
    hasApiKey,
    apiKeyHint,
    userNickname,
    userAvatar,
    save,
    theme,
    setTheme,
    customPalette,
    setCustomPalette,
    cardStyle,
    setCardStyle,
    cardColors,
    setThemeCardColors,
    font,
    setFont,
    goalAsset,
    goalStartAsset,
    cashPerHundredMillionWon,
    goalStartDate,
    setGoalAsset,
    setCashPerHundredMillionWon,
    setGoalTracking
  } = useSettingsStore(
    useShallow((state) => ({
      hasApiKey: state.hasApiKey,
      apiKeyHint: state.apiKeyHint,
      userNickname: state.userNickname,
      userAvatar: state.userAvatar,
      save: state.save,
      theme: state.theme,
      setTheme: state.setTheme,
      customPalette: state.customPalette,
      setCustomPalette: state.setCustomPalette,
      cardStyle: state.cardStyle,
      setCardStyle: state.setCardStyle,
      cardColors: state.cardColors,
      setThemeCardColors: state.setThemeCardColors,
      font: state.font,
      setFont: state.setFont,
      goalAsset: state.goalAsset,
      // 시작 자산 칸은 대시보드 진행도가 쓰는 목표 시작 자산을 보여 준다
      goalStartAsset: state.goalStartAsset,
      cashPerHundredMillionWon: state.cashPerHundredMillionWon,
      goalStartDate: state.goalStartDate,
      setGoalAsset: state.setGoalAsset,
      setCashPerHundredMillionWon: state.setCashPerHundredMillionWon,
      setGoalTracking: state.setGoalTracking
    }))
  )
  // 저장된 키는 화면에 오지 않는다 — 입력란은 새 키를 넣을 때만 쓴다
  const [input, setInput] = useState('')
  const apiKeyInputRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<SettingsTabId>(initialTab)
  useEffect(() => {
    if (tabRequest > 0) setTab(initialTab)
  }, [initialTab, tabRequest])

  /** 저장된 키가 있으면 요약만 보여주고, 변경을 누르거나 포커스 요청이 오면 입력란을 연다 */
  const [isEditingApiKey, setIsEditingApiKey] = useState(false)

  useEffect(() => {
    if (apiKeyFocusRequest <= 0) return
    // API 키 입력란은 계정 탭에 있으므로 다른 탭을 보고 있으면 계정 탭부터 연다
    if (tab !== 'account') {
      setTab('account')
      return
    }
    // 요약 상태면 먼저 입력란을 연 뒤 다음 렌더에서 포커스한다
    if (!isEditingApiKey) {
      setIsEditingApiKey(true)
      return
    }
    const inputEl = apiKeyInputRef.current
    if (inputEl) {
      inputEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
      inputEl.focus({ preventScroll: true })
    }
    onApiKeyFocusHandled?.()
  }, [apiKeyFocusRequest, isEditingApiKey, onApiKeyFocusHandled, tab])
  /** 프로필 이미지·닉네임은 프로필 설정창에서만 바꾼다 */
  const [isProfileEditOpen, setIsProfileEditOpen] = useState(false)
  const [isProgramInfoOpen, setIsProgramInfoOpen] = useState(false)
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false)
  const [show, setShow] = useState(false)
  const [saved, setSaved] = useState(false)
  const [goalInput, setGoalInput] = useState(goalAsset.toLocaleString())
  const [currentInput, setCurrentInput] = useState(goalStartAsset.toLocaleString('ko-KR'))
  const [cashRateInput, setCashRateInput] = useState(
    cashPerHundredMillionWon > 0 ? cashPerHundredMillionWon.toLocaleString() : ''
  )
  const [goalSaved, setGoalSaved] = useState(false)
  const [rateSaved, setRateSaved] = useState(false)
  const [goalSaveMode, setGoalSaveMode] = useState<'keep' | 'reset'>('keep')
  const [testOptionsEnabled, setTestOptionsEnabled] = useState(
    () => TEST_OPTIONS_AVAILABLE && localStorage.getItem(TEST_OPTIONS_ENABLED_KEY) === 'true'
  )

  // ── 업데이트 확인 ────────────────────────────────────────
  type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'done' | 'latest' | 'error'
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>('idle')
  const updateSpin = useRefreshSpin(updateStatus === 'checking')
  const [downloadPercent, setDownloadPercent] = useState<number>(0)
  const [updateError, setUpdateError] = useState('')
  const updateDoneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setGoalInput(goalAsset > 0 ? goalAsset.toLocaleString() : '')
  }, [goalAsset])

  /** 테스트용: 실제 업데이트 없이 업데이트 모달만 띄운다 (App이 이벤트를 받는다) */
  function previewUpdateModal(stage: UpdateModalStage): void {
    window.dispatchEvent(new CustomEvent(UPDATE_MODAL_PREVIEW_EVENT, { detail: { stage } }))
  }

  useEffect(() => {
    setCurrentInput(goalStartAsset > 0 ? goalStartAsset.toLocaleString('ko-KR') : '0')
  }, [goalStartAsset])

  // 클라우드/백업 불러오기로 설정이 교체되면 입력란도 새 값으로 맞춘다
  useEffect(() => {
    setInput('')
  }, [hasApiKey, apiKeyHint])

  useEffect(() => {
    setCashRateInput(cashPerHundredMillionWon > 0 ? cashPerHundredMillionWon.toLocaleString() : '')
  }, [cashPerHundredMillionWon])

  useEffect(() => {
    const clearUpdateDoneTimer = (): void => {
      if (!updateDoneTimerRef.current) return
      clearTimeout(updateDoneTimerRef.current)
      updateDoneTimerRef.current = null
    }

    const offDownloading = updaterApi.onUpdateDownloading(() => {
      clearUpdateDoneTimer()
      setUpdateStatus('downloading')
      setDownloadPercent(0)
      setUpdateError('')
    })
    const offNotAvailable = updaterApi.onUpdateNotAvailable(() => {
      clearUpdateDoneTimer()
      setUpdateStatus('latest')
    })
    const offAvailable = updaterApi.onUpdateAvailable(() => {
      clearUpdateDoneTimer()
      setUpdateStatus('idle') // 다이얼로그가 뜨므로 버튼 스피너는 해제
    })
    const offProgress = updaterApi.onUpdateProgress((percent) => {
      clearUpdateDoneTimer()
      setUpdateStatus('downloading')
      setDownloadPercent(percent)
      setUpdateError('')
    })
    const offDownloaded = updaterApi.onUpdateDownloaded(() => {
      setUpdateStatus('downloading')
      setDownloadPercent(100)
      updateDoneTimerRef.current = setTimeout(() => {
        setUpdateStatus('done')
      }, 900)
    })
    const offError = updaterApi.onUpdateError((msg) => {
      clearUpdateDoneTimer()
      setUpdateStatus('error')
      setUpdateError(msg)
    })
    return () => {
      clearUpdateDoneTimer()
      offDownloading()
      offNotAvailable()
      offAvailable()
      offProgress()
      offDownloaded()
      offError()
    }
  }, [])
  // ────────────────────────────────────────────────────────
  const [showEnableGuide, setShowEnableGuide] = useState(false)
  const [testBusy, setTestBusy] = useState(false)
  const [testMessage, setTestMessage] = useState('')
  const [dbSearchQuery, setDbSearchQuery] = useState('')
  const [dbSearchTable, setDbSearchTable] = useState<DbSearchTable>('all')
  const [dbSearchBusy, setDbSearchBusy] = useState(false)
  const [dbSearchError, setDbSearchError] = useState('')
  const [dbSearchDatabasePath, setDbSearchDatabasePath] = useState('')
  const [dbSearchTotal, setDbSearchTotal] = useState(0)
  const [dbSearchTruncated, setDbSearchTruncated] = useState(false)
  const [dbSearchResults, setDbSearchResults] = useState<SqliteDebugRecord[]>([])

  // ── 테스트 모드 (가상 시간) ──────────────────────────────
  function isoToKstLocal(iso: string): string {
    const d = new Date(iso)
    const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000)
    const y = kst.getUTCFullYear()
    const mo = String(kst.getUTCMonth() + 1).padStart(2, '0')
    const dy = String(kst.getUTCDate()).padStart(2, '0')
    const h = String(kst.getUTCHours()).padStart(2, '0')
    const mi = String(kst.getUTCMinutes()).padStart(2, '0')
    return `${y}-${mo}-${dy}T${h}:${mi}`
  }

  function kstLocalToIso(kstLocal: string): string {
    return new Date(kstLocal + ':00+09:00').toISOString()
  }

  const [vtInput, setVtInput] = useState(() => {
    const v = getVirtualNowIso()
    return isoToKstLocal(v ?? new Date().toISOString())
  })
  const [vtActive, setVtActive] = useState(() => !!getVirtualNowIso())

  // 콘솔에서 변경해도 UI에 반영
  useEffect(() => {
    const handler = (): void => {
      const v = getVirtualNowIso()
      setVtActive(!!v)
      if (v) setVtInput(isoToKstLocal(v))
    }
    window.addEventListener(getVirtualTimeChangedEventName(), handler)
    return () => window.removeEventListener(getVirtualTimeChangedEventName(), handler)
  }, [])

  async function applyVirtualTime(): Promise<void> {
    if (!testOptionsEnabled) return
    setTestBusy(true)
    setTestMessage('')
    try {
      // 처음 켤 때 Main이 실제 데이터 전체를 백업하고, 끌 때 되돌린다
      const ok = await setVirtualNowIso(kstLocalToIso(vtInput))
      if (!ok) {
        setTestMessage('유효한 가상 시간을 입력해주세요.')
        return
      }
      setVtActive(true)
      // 가상시간 기준으로 리셋 즉시 적용 (UI 즉시 갱신)
      setTestMessage(
        '가상 시간이 적용되었습니다. (클라우드 동기화 자동 차단 및 실시간 복귀 시 기존 데이터 복원)'
      )
    } catch (err) {
      setTestMessage(userErrorMessage(err, '가상 시간을 적용하지 못했습니다.'))
    } finally {
      setTestBusy(false)
    }
  }

  async function clearVirtualTime(): Promise<void> {
    setTestBusy(true)
    setTestMessage('')
    try {
      // Main이 가상 시간을 끄면서 켜기 전 데이터로 되돌리고, 화면은 모든 스토어를 다시 불러온다
      await clearVirtualNowIso()
      setVtActive(false)
      setVtInput(isoToKstLocal(new Date().toISOString()))
      setTestMessage('실시간으로 복귀했으며, 가상 시간을 켜기 전 데이터로 되돌렸습니다.')
    } catch (err) {
      setTestMessage(userErrorMessage(err, '실시간으로 복귀하지 못했습니다.'))
    } finally {
      setTestBusy(false)
    }
  }

  /** 배포판에 남은 가상 시간을 끈다. 성공하면 안내 카드가 사라지므로 결과는 알림으로 알린다 */
  async function exitLeftoverVirtualTime(): Promise<void> {
    await clearVirtualTime()
    if (!getVirtualNowIso()) {
      useNoticeStore
        .getState()
        .pushNotice('실시간으로 복귀했으며, 가상 시간을 켜기 전 데이터로 되돌렸습니다.', 'info')
    }
  }

  async function handleToggleTestOptions(next: boolean): Promise<void> {
    localStorage.setItem(TEST_OPTIONS_ENABLED_KEY, String(next))
    setTestOptionsEnabled(next)

    if (next) {
      setShowEnableGuide(true)
      setTimeout(() => setShowEnableGuide(false), 4000)
      return
    }

    setShowEnableGuide(false)
    setUpdateStatus('idle')
    setUpdateError('')
    resetDbSearch()
    if (vtActive) {
      await clearVirtualTime()
    }
  }

  async function applyPreset(makeDate: (realNow: Date) => Date): Promise<void> {
    if (!testOptionsEnabled) return
    setTestBusy(true)
    setTestMessage('')
    const target = makeDate(new Date())
    const local = isoToKstLocal(target.toISOString())
    setVtInput(local)
    try {
      await setVirtualNowIso(target.toISOString())
      setVtActive(true)
      // 가상시간 기준으로 리셋 즉시 적용 (UI 즉시 갱신)
      setTestMessage('프리셋 가상 시간이 적용되었습니다. (실시간 복귀 시 기존 데이터 복원)')
    } finally {
      setTestBusy(false)
    }
  }

  const PRESETS: { label: string; desc: string; make: (n: Date) => Date }[] = [
    {
      label: '내일 일간 리셋',
      desc: '내일 KST 00:01',
      make: (n) => {
        const kst = new Date(n.getTime() + 9 * 60 * 60 * 1000)
        kst.setUTCDate(kst.getUTCDate() + 1)
        kst.setUTCHours(0, 1, 0, 0)
        return new Date(kst.getTime() - 9 * 60 * 60 * 1000)
      }
    },
    {
      label: '주간 리셋 직후',
      desc: '다음 목요일 KST 00:01',
      make: (n) => {
        const kst = new Date(n.getTime() + 9 * 60 * 60 * 1000)
        const day = kst.getUTCDay()
        const daysUntil = day < 4 ? 4 - day : 7 - day + 4
        kst.setUTCDate(kst.getUTCDate() + daysUntil)
        kst.setUTCHours(0, 1, 0, 0)
        return new Date(kst.getTime() - 9 * 60 * 60 * 1000)
      }
    },
    {
      label: '+7일 (월간 잠금)',
      desc: '현재 시각 + 7일',
      make: (n) => new Date(n.getTime() + 7 * 24 * 60 * 60 * 1000)
    },
    {
      label: '월간 리셋 직후',
      desc: '다음 달 1일 KST 00:01',
      make: (n) => {
        const kst = new Date(n.getTime() + 9 * 60 * 60 * 1000)
        kst.setUTCMonth(kst.getUTCMonth() + 1, 1)
        kst.setUTCHours(0, 1, 0, 0)
        return new Date(kst.getTime() - 9 * 60 * 60 * 1000)
      }
    }
  ]
  // ────────────────────────────────────────────────────────

  function formatDbUpdatedAt(isoText: string): string {
    const parsed = new Date(isoText)
    if (Number.isNaN(parsed.getTime())) {
      return isoText
    }

    return parsed.toLocaleString('ko-KR')
  }

  function formatDbValue(record: SqliteDebugRecord): string {
    try {
      return JSON.stringify(JSON.parse(record.value), null, 2)
    } catch {
      return record.value
    }
  }

  async function runDbSearch(nextQuery: string = dbSearchQuery): Promise<void> {
    setDbSearchBusy(true)
    setDbSearchError('')

    try {
      const result = await storeApi.searchDbRecords({
        query: nextQuery,
        table: dbSearchTable,
        limit: 20
      })

      setDbSearchDatabasePath(result.databasePath)
      setDbSearchTotal(result.total)
      setDbSearchTruncated(result.truncated)
      setDbSearchResults(result.records)
    } catch (error) {
      setDbSearchResults([])
      setDbSearchTotal(0)
      setDbSearchTruncated(false)
      setDbSearchDatabasePath('')
      setDbSearchError(userErrorMessage(error, 'DB를 검색하지 못했습니다.'))
    } finally {
      setDbSearchBusy(false)
    }
  }

  function resetDbSearch(): void {
    setDbSearchQuery('')
    setDbSearchTable('all')
    setDbSearchError('')
    setDbSearchDatabasePath('')
    setDbSearchTotal(0)
    setDbSearchTruncated(false)
    setDbSearchResults([])
  }

  /** 저장된 키가 있고 편집 중이 아니면 요약만 보여준다 */
  const isApiKeySaved = hasApiKey && !isEditingApiKey

  async function handleSave(): Promise<void> {
    const nextKey = input.trim()
    await save(nextKey)
    setSaved(true)
    setShow(false)
    if (nextKey) setIsEditingApiKey(false)
    setTimeout(() => setSaved(false), 2000)
  }

  const startAssetLocked = goalSaveMode === 'keep' && !!goalStartDate

  async function handleGoalSave(): Promise<void> {
    const goalVal = parseMesoInputOrNaN(goalInput)
    const currentVal = parseMesoInputOrNaN(currentInput)
    if (!isNaN(goalVal) && goalVal > 0) {
      await setGoalTracking(
        goalVal,
        !isNaN(currentVal) && currentVal >= 0 ? currentVal : 0,
        goalSaveMode
      )
    } else {
      // 목표를 비우거나 0이면 목표만 지운다 (시작일·시작 자산은 그대로)
      await setGoalAsset(0)
    }
    setGoalSaved(true)
    setTimeout(() => setGoalSaved(false), 2000)
  }

  async function handleRateSave(): Promise<void> {
    const cashVal = parseMesoInputOrNaN(cashRateInput)
    if (!isNaN(cashVal) && cashVal >= 0) {
      await setCashPerHundredMillionWon(cashVal)
    }
    setRateSaved(true)
    setTimeout(() => setRateSaved(false), 2000)
  }

  const {
    isAuthenticated,
    user,
    syncNow,
    signOut,
    openAuthModal,
    pullCloudDataToLocal,
    markDataChanged,
    lastSyncedAt
  } = useAuthStore(
    useShallow((state) => ({
      isAuthenticated: state.isAuthenticated,
      user: state.user,
      syncNow: state.syncNow,
      signOut: state.signOut,
      openAuthModal: state.openAuthModal,
      pullCloudDataToLocal: state.pullCloudDataToLocal,
      markDataChanged: state.markDataChanged,
      lastSyncedAt: state.lastSyncedAt
    }))
  )
  // 대시보드와 같은 기준으로 표시명을 정한다
  const displayName = resolveDisplayName(userNickname, isAuthenticated ? user?.email : null)
  // 통합 프로필 요약 — 모든 계정의 수와 캐릭터 합계
  const accountSummary = useProfileStore((state) =>
    state.loaded
      ? `계정 ${state.profiles.length}개 · 캐릭터 ${state.profiles.reduce(
          (sum, profile) => sum + profile.characterCount,
          0
        )}명`
      : ''
  )
  const [dataAction, setDataAction] = useState<
    'cloud-save' | 'cloud-load' | 'backup-export' | 'backup-import' | null
  >(null)
  const [cloudNotice, setCloudNotice] = useState<DataActionNotice | null>(null)
  const [backupNotice, setBackupNotice] = useState<DataActionNotice | null>(null)
  // 백업 파일을 가져오면 Main이 복원 전 자동 백업을 남기므로 자동 백업 목록을 다시 불러온다
  const [autoBackupListVersion, setAutoBackupListVersion] = useState(0)
  const [cloudLoadDialog, setCloudLoadDialog] = useState<CloudLoadDialogState>({
    status: 'closed'
  })
  const [isBackupImportConfirmOpen, setIsBackupImportConfirmOpen] = useState(false)

  const handleCloudSave = async (): Promise<void> => {
    setDataAction('cloud-save')
    setCloudNotice(null)
    const res = await syncNow()
    setDataAction(null)
    if (res.success && !res.skipped) {
      setCloudNotice({ tone: 'success', text: '클라우드에 저장했습니다.' })
    } else {
      setCloudNotice({ tone: 'error', text: res.error ?? '클라우드 저장에 실패했습니다.' })
    }
  }

  const openCloudLoadDialog = async (): Promise<void> => {
    setCloudNotice(null)
    setCloudLoadDialog({ status: 'checking' })
    try {
      const res = await syncApi.getCloudSavedAt()
      setCloudLoadDialog((prev) =>
        prev.status === 'closed'
          ? prev
          : res.success
            ? { status: 'ready', savedAt: res.savedAt }
            : { status: 'error', message: res.error ?? '저장 정보를 확인하지 못했습니다.' }
      )
    } catch {
      setCloudLoadDialog((prev) =>
        prev.status === 'closed'
          ? prev
          : { status: 'error', message: '저장 정보를 확인하지 못했습니다.' }
      )
    }
  }

  const handleCloudLoad = async (): Promise<void> => {
    setDataAction('cloud-load')
    const res = await pullCloudDataToLocal()
    setDataAction(null)
    setCloudLoadDialog({ status: 'closed' })
    setCloudNotice(
      res.success && !res.skipped
        ? { tone: 'success', text: '클라우드에서 데이터를 불러왔습니다.' }
        : { tone: 'error', text: res.error ?? '클라우드에서 불러오지 못했습니다.' }
    )
  }

  const handleBackupExport = async (): Promise<void> => {
    setDataAction('backup-export')
    setBackupNotice(null)
    try {
      const res = await backupApi.exportBackup()
      if (res.success) {
        setBackupNotice({ tone: 'success', text: `백업 파일을 저장했습니다. (${res.filePath})` })
      } else if (!res.canceled) {
        setBackupNotice({ tone: 'error', text: res.error ?? '백업 파일 저장에 실패했습니다.' })
      }
    } catch {
      setBackupNotice({ tone: 'error', text: '백업 파일 저장에 실패했습니다.' })
    } finally {
      setDataAction(null)
    }
  }

  const handleBackupImport = async (): Promise<void> => {
    setDataAction('backup-import')
    setBackupNotice(null)
    try {
      const res = await backupApi.importBackup()
      if (res.success) {
        await reloadAllStores()
        markDataChanged()
        setAutoBackupListVersion((version) => version + 1)
        const exportedText = res.exportedAt ? ` (${formatSavedAt(res.exportedAt)} 백업)` : ''
        setBackupNotice({
          tone: 'success',
          text: `백업 파일에서 데이터를 불러왔습니다.${exportedText}`
        })
      } else if (!res.canceled) {
        setBackupNotice({ tone: 'error', text: res.error ?? '백업 파일을 불러오지 못했습니다.' })
      }
    } catch {
      setBackupNotice({ tone: 'error', text: '백업 파일을 불러오지 못했습니다.' })
    } finally {
      setDataAction(null)
      setIsBackupImportConfirmOpen(false)
    }
  }

  const handleAutoBackupRestored = async (exportedAt?: string): Promise<void> => {
    await reloadAllStores()
    markDataChanged()
    const exportedText = exportedAt ? ` (${formatSavedAt(exportedAt)} 백업)` : ''
    setBackupNotice({
      tone: 'success',
      text: `자동 백업에서 데이터를 불러왔습니다.${exportedText}`
    })
  }

  const renderNotice = (notice: DataActionNotice | null): React.JSX.Element | null =>
    notice ? (
      <p
        className={`text-[11px] break-all ${
          notice.tone === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-rose-500 dark:text-rose-400'
        }`}
      >
        {notice.text}
      </p>
    ) : null

  return (
    <div className="p-6">
      <PageHeader
        className="mb-6"
        icon={SettingsIcon}
        tone="slate"
        title="설정"
        description="프로필과 계정, 계정별 API 키·데이터 백업·목표 자산을 관리합니다."
      />

      {/* 배포판에서는 테스트 옵션을 숨기되, 예전 버전에서 켜 둔 가상 시간은 여기서 끌 수 있게 남긴다 */}
      {!TEST_OPTIONS_AVAILABLE && vtActive && (
        <div className="mb-6 rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 dark:bg-amber-900/20">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
            <FlaskConical size={16} className="text-amber-500" />
            가상 시간 테스트 모드가 켜져 있습니다
          </h3>
          <p className="break-keep text-xs leading-relaxed text-amber-700 dark:text-amber-300">
            테스트 옵션은 이제 개발 모드에서만 사용할 수 있습니다. 실시간으로 복귀하면 가상 시간을
            켜기 전 데이터로 되돌립니다.
            {CLOUD_SYNC_ENABLED && ' 클라우드 저장도 다시 사용할 수 있습니다.'}
          </p>
          {testMessage && (
            <p className="mt-3 rounded-lg bg-blue-100 px-3 py-2 text-xs leading-relaxed text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
              {testMessage}
            </p>
          )}
          <button
            type="button"
            onClick={() => void exitLeftoverVirtualTime()}
            disabled={testBusy}
            className="mt-3 flex items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-4 py-2 text-sm font-semibold text-amber-700 transition cursor-pointer hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-transparent dark:text-amber-300 dark:hover:bg-amber-900/30"
          >
            <RotateCcw size={13} />
            {testBusy ? '되돌리는 중...' : '실시간 복귀'}
          </button>
        </div>
      )}

      {/* 설정 항목 탭: 고른 항목만 보여 준다 (다른 탭의 입력 중인 값은 그대로 유지) */}
      <div
        role="tablist"
        aria-label="설정 항목"
        className="mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xs dark:border-gray-700 dark:bg-gray-800"
      >
        {SETTINGS_TABS.map((tabItem) => {
          const TabIcon = tabItem.icon
          return (
            <button
              key={tabItem.id}
              type="button"
              role="tab"
              id={`settings-tab-${tabItem.id}`}
              aria-selected={tab === tabItem.id}
              aria-controls={`settings-panel-${tabItem.id}`}
              onClick={() => setTab(tabItem.id)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                tab === tabItem.id
                  ? 'bg-blue-50 text-blue-700 ring-1 ring-blue-200/80 dark:bg-gray-700 dark:text-gray-100 dark:ring-0'
                  : 'text-gray-500 hover:bg-gray-100/80 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-gray-300'
              }`}
            >
              <TabIcon className={`h-4 w-4 ${tabItem.iconClassName}`} />
              {tabItem.label}
            </button>
          )
        })}
      </div>

      <div
        role="tabpanel"
        id="settings-panel-account"
        aria-labelledby="settings-tab-account"
        hidden={tab !== 'account'}
      >
        {/* 계정 탭: 통합 프로필과 계정 목록을 한 카드에, 지금 계정의 API 키·데이터 백업을 다음 카드에 둔다
            (이미지·닉네임은 프로필 설정창에서 변경) */}
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 dark:border-gray-700">
            <div className="flex items-center gap-4 p-5">
              <button
                type="button"
                onClick={() => setIsProfileEditOpen(true)}
                className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-100 text-slate-400 shadow-sm ring-1 ring-slate-200 transition cursor-pointer hover:ring-cyan-400 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700 dark:hover:ring-cyan-500/70"
                aria-label="프로필 설정 열기"
                title="프로필 설정"
              >
                {userAvatar ? (
                  <img src={userAvatar} alt="" className="h-full w-full object-cover" />
                ) : (
                  <User size={28} />
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Camera size={18} />
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-400">
                  통합 프로필
                </p>
                <p className="truncate text-lg font-extrabold leading-tight tracking-tight text-slate-900 dark:text-slate-50">
                  {displayName}
                </p>
                {accountSummary && (
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {accountSummary}
                  </p>
                )}
                {/* 기본은 이 PC에 저장하므로 따로 표시하지 않고, 선택 기능인 클라우드 계정을 연결했을 때만 알린다 */}
                {isAuthenticated && (
                  <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px]">
                    <Cloud size={12} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="shrink-0 font-medium text-emerald-600 dark:text-emerald-400">
                      클라우드 연동
                    </span>
                    {user?.email && (
                      <span className="truncate text-slate-500 dark:text-slate-400">
                        · {user.email}
                      </span>
                    )}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                tone="slate"
                size="sm"
                icon={UserPen}
                onClick={() => setIsProfileEditOpen(true)}
                className="shrink-0"
              >
                프로필 편집
              </Button>
            </div>
            <ProfileProgressStats />
            <AccountSettings />
          </section>

          {/* 지금 계정의 설정: API 키와 데이터 백업은 이 계정에만 적용된다 */}
          <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:bg-gray-800 dark:border-gray-700">
            <CurrentAccountHeading />
            <div className="divide-y divide-gray-200 border-t border-gray-200 dark:divide-gray-700 dark:border-gray-700">
              {/* API 키 설정 (미입력 시 강조, 저장 후에는 완료 요약만 표시) */}
              {isApiKeySaved ? (
                <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="rounded-lg bg-emerald-500/10 p-1.5 text-emerald-600 dark:text-emerald-400">
                      <KeyRound size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        API 키
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={12} />
                        저장 완료{apiKeyHint ? ` · …${apiKeyHint}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditingApiKey(true)}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition cursor-pointer hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    변경
                  </button>
                </div>
              ) : (
                <div className="border-l-[3px] border-l-blue-500 bg-gradient-to-br from-blue-500/10 to-indigo-500/5 py-4 pr-5 pl-[17px]">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-slate-50">
                      <KeyRound size={16} className="text-blue-600 dark:text-blue-400" />
                      API 키 설정
                    </h3>
                    <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-blue-600 text-white">
                      필수
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 mb-3">
                    <a
                      href="https://openapi.nexon.com"
                      className="text-blue-600 dark:text-blue-400 font-semibold underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      openapi.nexon.com
                    </a>
                    에서 무료로 발급받은 키를 입력하세요.
                  </p>

                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        ref={apiKeyInputRef}
                        type={show ? 'text' : 'password'}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="API 키를 입력하세요"
                        className="w-full border border-blue-300 dark:border-blue-700 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white dark:bg-gray-800 dark:text-gray-100"
                      />
                      <button
                        onClick={() => setShow((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400"
                        aria-label="토글 표시"
                      >
                        {show ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <Button size="lg" weight="bold" icon={Save} iconSize={14} onClick={handleSave}>
                      {saved ? '저장됨 ✓' : '저장'}
                    </Button>
                    {hasApiKey && (
                      <button
                        type="button"
                        onClick={() => {
                          setInput('')
                          setShow(false)
                          setIsEditingApiKey(false)
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition cursor-pointer hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      >
                        취소
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* 데이터 백업 (백업 파일이 기본, 클라우드 계정은 선택 · 로컬 전용 모드에서는 백업 파일만) */}
              <div className="px-5 py-4">
                <div className="mb-3 flex items-center gap-2.5">
                  <div className="shrink-0 rounded-lg bg-slate-500/10 p-1.5 text-slate-500 dark:text-slate-400">
                    <Download size={16} />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    데이터 백업
                  </p>
                </div>

                {/* 백업 파일 (로그인 없이 사용 가능) */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      tone="slate"
                      icon={Download}
                      onClick={handleBackupExport}
                      disabled={dataAction !== null}
                    >
                      {dataAction === 'backup-export' ? '내보내는 중...' : '파일로 내보내기'}
                    </Button>
                    <Button
                      variant="outline"
                      tone="slate"
                      icon={Upload}
                      onClick={() => {
                        setBackupNotice(null)
                        setIsBackupImportConfirmOpen(true)
                      }}
                      disabled={dataAction !== null}
                    >
                      파일에서 가져오기
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    API 키는 {CLOUD_SYNC_ENABLED ? '백업·클라우드에' : '백업에'} 포함되지 않습니다.
                  </p>
                  {renderNotice(backupNotice)}
                </div>

                {/* 자동 백업 (켜기·폴더는 이 PC 공통, 목록은 지금 계정) */}
                <AutoBackupSettings
                  key={autoBackupListVersion}
                  disabled={dataAction !== null}
                  onRestored={handleAutoBackupRestored}
                />

                {/* 클라우드 계정 (선택 사항, 기본 접힘) — 로컬 전용 모드에서는 숨긴다 */}
                {CLOUD_SYNC_ENABLED && (
                  <details
                    className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700"
                    open={isAuthenticated}
                  >
                    <summary className="flex items-center justify-between gap-2 cursor-pointer text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition">
                      <span className="flex items-center gap-2">
                        <Cloud size={14} className="text-slate-400" />
                        클라우드 계정으로 저장 (선택)
                      </span>
                      {isAuthenticated && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          연결됨
                        </span>
                      )}
                    </summary>
                    <div className="mt-3">
                      {isAuthenticated ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between p-3 rounded-xl bg-white/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                                <User size={16} />
                              </div>
                              <div>
                                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                  {user?.email}
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => signOut()}
                              className="px-3 py-1.5 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-lg font-medium transition cursor-pointer flex items-center gap-1.5"
                            >
                              <LogOut size={14} />
                              로그아웃
                            </button>
                          </div>

                          {/* 다른 기기에서 이어하기: 마우스를 올리면 저장/불러오기 버튼 노출 */}
                          <div className="group p-3 rounded-xl bg-white/70 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-amber-500/50 focus-within:border-amber-500/50 transition-colors">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                                  <MonitorSmartphone size={16} />
                                </div>
                                <div>
                                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                    다른 기기에서 이어하기
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {lastSyncedAt
                                      ? `마지막 저장: ${formatSavedAt(lastSyncedAt)}`
                                      : '아직 저장한 적 없음'}
                                  </p>
                                </div>
                              </div>
                              <ChevronDown
                                size={16}
                                className="text-slate-400 transition-transform group-hover:rotate-180 group-focus-within:rotate-180"
                              />
                            </div>
                            <div
                              className={`grid transition-[grid-template-rows] duration-200 group-hover:grid-rows-[1fr] group-focus-within:grid-rows-[1fr] ${
                                dataAction === 'cloud-save' ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                              }`}
                            >
                              <div className="overflow-hidden">
                                <div className="grid grid-cols-2 gap-2 pt-3">
                                  <Button
                                    variant="glow"
                                    tone="amber"
                                    weight="bold"
                                    icon={CloudUpload}
                                    onClick={handleCloudSave}
                                    disabled={dataAction !== null}
                                  >
                                    {dataAction === 'cloud-save' ? '저장 중...' : '클라우드에 저장'}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    tone="slate"
                                    icon={CloudDownload}
                                    onClick={openCloudLoadDialog}
                                    disabled={dataAction !== null}
                                  >
                                    클라우드에서 불러오기
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                          {renderNotice(cloudNotice)}
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mb-3 leading-relaxed">
                            로그인하면 지금 데이터를 클라우드에 저장해 두고, 다른 기기에서 불러와
                            그대로 이어서 사용할 수 있습니다.
                          </p>
                          <Button
                            variant="outline"
                            tone="slate"
                            fullWidth
                            icon={Cloud}
                            onClick={() => openAuthModal('login')}
                          >
                            로그인 / 회원가입하기
                          </Button>
                        </div>
                      )}
                    </div>
                  </details>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      <div
        role="tabpanel"
        id="settings-panel-goal"
        aria-labelledby="settings-tab-goal"
        hidden={tab !== 'goal'}
      >
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-start">
          {/* 목표 자산 설정 */}
          <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <Target size={16} className="text-purple-600" />
              목표 자산 설정
            </h3>
            <div className="space-y-5">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-500">목표 자산</label>
                <div className="relative">
                  <input
                    type="text"
                    value={goalInput}
                    onChange={(e) => setGoalInput(formatMesoInput(e.target.value))}
                    inputMode="numeric"
                    placeholder="예: 200억"
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white dark:bg-gray-700 dark:text-gray-100"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">
                    메소
                  </span>
                  <KoreanAmountHint value={goalInput} />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-500">
                  시작 자산 (목표 설정 시점 보유 메소)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={currentInput}
                    onChange={(e) => setCurrentInput(formatMesoInput(e.target.value))}
                    // 진행도 유지는 기존 시작 자산을 그대로 쓰므로 바꿀 수 없다
                    disabled={startAssetLocked}
                    inputMode="numeric"
                    placeholder="0"
                    className="w-full disabled:opacity-60 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 bg-white dark:bg-gray-700 dark:text-gray-100"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">
                    메소
                  </span>
                  <KoreanAmountHint value={currentInput} />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-xs text-gray-500">목표 저장 방식</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGoalSaveMode('keep')}
                    className={`text-left px-3 py-2 rounded-lg border text-xs transition ${
                      goalSaveMode === 'keep'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-200'
                        : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    진행도 유지
                  </button>
                  <button
                    type="button"
                    onClick={() => setGoalSaveMode('reset')}
                    className={`text-left px-3 py-2 rounded-lg border text-xs transition ${
                      goalSaveMode === 'reset'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-200'
                        : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    새 목표로 리셋
                  </button>
                </div>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {goalSaveMode === 'keep'
                    ? '기존 목표 시작일과 시작 자산을 유지한 채 목표 금액만 변경합니다.'
                    : '현재 입력한 시작 자산과 오늘 날짜로 진행도를 새로 시작합니다.'}
                </p>
              </div>

              <Button
                tone="purple"
                size="lg"
                weight="normal"
                fullWidth
                icon={Save}
                iconSize={14}
                onClick={handleGoalSave}
              >
                {goalSaved ? '저장됨 ✓' : '목표 저장'}
              </Button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
              목표 저장 시 현재 보유 메소와 오늘 날짜를 시작점으로 고정하고, 이후 가계부 순이익
              누적으로 진행도를 계산합니다.
            </p>
            {goalStartDate && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                현재 목표 시작일: {new Date(goalStartDate).toLocaleDateString('ko-KR')}
              </p>
            )}
          </div>

          <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
            <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
              <Banknote size={16} className="text-cyan-600" />
              메소 시세 설정
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              시세를 입력하면 대시보드에서 주간 수익의 메이플포인트 환산가를 표시합니다.
            </p>
            <div className="space-y-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-500">1억당 메이플포인트 시세 (P)</label>
                <div className="relative">
                  <input
                    type="text"
                    value={cashRateInput}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '')
                      setCashRateInput(raw ? Number(raw).toLocaleString() : '')
                    }}
                    inputMode="numeric"
                    placeholder="예: 2,000"
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-400 bg-white dark:bg-gray-700 dark:text-gray-100"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 pointer-events-none">
                    P
                  </span>
                </div>
              </div>
              <Button
                tone="cyan"
                size="lg"
                weight="normal"
                fullWidth
                icon={Save}
                iconSize={14}
                onClick={handleRateSave}
              >
                {rateSaved ? '저장됨 ✓' : '시세 저장'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div
        role="tabpanel"
        id="settings-panel-display"
        aria-labelledby="settings-tab-display"
        hidden={tab !== 'display'}
      >
        {/* 테마 */}
        <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
          <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
            <Palette size={16} className="text-blue-500" />
            테마
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
            앱 전체 색을 바꿉니다. 사냥 위젯에도 함께 적용됩니다. 커스텀을 고르면 네 가지 색으로
            팔레트를 직접 만들 수 있고, 세부 설정에서 테마마다 대시보드 카드 4종의 색을 고를 수
            있습니다.
          </p>
          <ThemeSelector
            value={theme}
            customPalette={customPalette}
            onChange={setTheme}
            cardStyle={cardStyle}
            onCardStyleChange={(style, styleTheme) => {
              // 신규/기존을 고르면 그 테마에서 직접 고른 카드 색을 지워 고른 방식이 보이게 한다
              setCardStyle(style)
              setThemeCardColors(styleTheme, null)
            }}
            cardColorThemes={Object.keys(cardColors) as ThemeId[]}
          />
          {theme === 'custom' && (
            <CustomThemeEditor
              // 적용해 저장된 팔레트가 바뀌면 편집기를 새로 그려 초안을 저장값에 맞춘다
              key={Object.values(customPalette).join()}
              value={customPalette}
              onApply={setCustomPalette}
              cardColors={cardColors.custom}
            />
          )}
          <CardColorSettings
            theme={theme}
            defaults={defaultCardColors(theme, { customPalette, cardStyle })}
            value={cardColors[theme] ?? null}
            onApply={(colors) => setThemeCardColors(theme, colors)}
            onReset={() => setThemeCardColors(theme, null)}
          />
        </div>

        {/* 글꼴 */}
        <div className="mt-6 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
          <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
            <Type size={16} className="text-blue-500" />
            글꼴
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
            앱 전체 글꼴을 바꿉니다. 사냥 위젯에도 함께 적용됩니다. 이 PC에 설치된 글꼴을 검색해
            고르면 바로 적용됩니다.
          </p>
          <FontSelector value={font} onChange={setFont} />
        </div>
      </div>

      <div
        role="tabpanel"
        id="settings-panel-notification"
        aria-labelledby="settings-tab-notification"
        hidden={tab !== 'notification'}
      >
        <DesktopSettings />
      </div>

      <div
        role="tabpanel"
        id="settings-panel-pet"
        aria-labelledby="settings-tab-pet"
        hidden={tab !== 'pet'}
      >
        <PetSettings />
      </div>

      <div
        role="tabpanel"
        id="settings-panel-quest"
        aria-labelledby="settings-tab-quest"
        hidden={tab !== 'quest'}
      >
        <QuestSettings />
      </div>

      <div
        role="tabpanel"
        id="settings-panel-achievement"
        aria-labelledby="settings-tab-achievement"
        hidden={tab !== 'achievement'}
      >
        <AchievementSettings />
      </div>

      <div
        role="tabpanel"
        id="settings-panel-manual"
        aria-labelledby="settings-tab-manual"
        hidden={tab !== 'manual'}
      >
        {tab === 'manual' && <UserManual onOpenPage={onOpenPage} />}
      </div>

      <div
        role="tabpanel"
        id="settings-panel-info"
        aria-labelledby="settings-tab-info"
        hidden={tab !== 'info'}
      >
        {/* 비공식 프로그램 안내: 넥슨 공식 프로그램이 아님을 맨 위에 밝힌다 */}
        <Callout
          tone="warning"
          icon={ShieldAlert}
          title="넥슨 공식 프로그램이 아닙니다"
          className="mb-4"
        >
          Maple Income은 개인이 만든 비공식 팬메이드 프로그램으로, (주)넥슨코리아(NEXON Korea)가
          만들거나 제휴·후원·보증한 프로그램이 아닙니다. 메이플스토리(MapleStory)와 관련
          이름·이미지·게임 데이터의 권리는 (주)넥슨코리아에 있습니다.
        </Callout>

        {/* 오픈 API 출처 안내 */}
        <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
          <div className="flex items-center gap-2 mb-2">
            <Info size={15} className="text-blue-500 shrink-0" />
            <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              데이터 출처 안내
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
            이 앱은 캐릭터 정보 조회에{' '}
            <span className="font-semibold text-gray-700 dark:text-gray-300">NEXON Open API</span>를
            사용합니다.
            <br />
            MapleStory 게임 데이터 및 캐릭터 이미지의 저작권은{' '}
            <span className="font-semibold text-gray-700 dark:text-gray-300">NEXON Korea</span>에
            있습니다.
          </p>
          <a
            href="https://openapi.nexon.com"
            target="_blank"
            rel="noreferrer"
            className="inline-block mt-2 text-xs text-blue-500 underline hover:text-blue-700 transition"
          >
            openapi.nexon.com
          </a>
        </div>

        {/* 프로그램 안내 및 법적 고지 */}
        <div className="mt-4 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 flex items-center justify-between gap-4 bg-white shadow-sm dark:bg-gray-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="rounded-xl bg-blue-500/10 dark:bg-blue-500/15 p-2.5 text-blue-600 dark:text-blue-400 shrink-0">
              <Info size={18} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-medium text-gray-800 dark:text-gray-200">
                  프로그램 안내
                </h3>
                <span className="rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 px-2 py-0.5 text-[10.5px] font-medium">
                  정책 & 법적 고지
                </span>
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            tone="blue"
            size="sm"
            className="shrink-0"
            onClick={() => setIsProgramInfoOpen(true)}
            icon={FileText}
          >
            안내 보기
          </Button>
        </div>

        {/* 앱 버전 & 업데이트 */}
        <div className="mt-4 border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tag size={15} className="text-gray-400" />
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">앱 버전</span>
            </div>
            <span className="text-sm text-gray-500 dark:text-gray-400">v{__APP_VERSION__}</span>
          </div>

          {/* 업데이트 진행률 바 */}
          {(updateStatus === 'downloading' || updateStatus === 'done') && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                <div className="flex items-center gap-2">
                  <span>다운로드 중</span>
                  {updateStatus === 'downloading' && (
                    <div className="flex items-center gap-1" aria-label="다운로드 중">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:-0.2s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:-0.1s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce" />
                    </div>
                  )}
                </div>
                <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                  {updateStatus === 'done' ? '100%' : `${downloadPercent}%`}
                </span>
              </div>
              <div className="w-full h-2.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden shadow-inner">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${updateStatus === 'done' ? 100 : downloadPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* 상태 메시지 */}
          {updateStatus === 'latest' && (
            <p className="mt-2 text-xs text-green-600 dark:text-green-400">✓ 최신 버전입니다.</p>
          )}
          {updateStatus === 'done' && (
            <p className="mt-2 text-xs text-blue-600 dark:text-blue-400">
              ✓ 다운로드 완료. 앱을 재시작하면 설치됩니다.
            </p>
          )}
          {updateStatus === 'error' && (
            <p className="mt-2 text-xs text-red-500 dark:text-red-400">오류: {updateError}</p>
          )}

          <Button
            onClick={() => {
              setUpdateStatus('checking')
              setDownloadPercent(0)
              setUpdateError('')
              updaterApi.checkForUpdates().catch((err) => {
                setUpdateStatus('error')
                setUpdateError(userErrorMessage(err, '업데이트를 확인하지 못했습니다.'))
              })
              // 10초 내 이벤트가 없으면 최신 버전으로 간주
              setTimeout(() => {
                setUpdateStatus((prev) => (prev === 'checking' ? 'latest' : prev))
              }, 10000)
            }}
            disabled={updateSpin.spinning || updateStatus === 'downloading'}
            variant="outline"
            size="lg"
            weight="normal"
            fullWidth
            className="mt-3"
          >
            <RefreshSpinIcon spin={updateSpin} />
            {updateStatus === 'downloading'
              ? `다운로드 중... (${downloadPercent}%)`
              : '업데이트 확인'}
          </Button>

          <Button
            onClick={() => {
              setIsChangelogModalOpen(true)
            }}
            variant="outline"
            tone="blue"
            size="lg"
            weight="normal"
            fullWidth
            icon={FileText}
            iconSize={14}
            className="mt-2"
          >
            패치내역 보기
          </Button>

          {/* 문제가 생겼을 때 로그 파일을 찾아 보낼 수 있게 한다 */}
          <Button
            onClick={() => {
              appApi.openLogsFolder().catch((err) => {
                setUpdateStatus('error')
                setUpdateError(userErrorMessage(err, '로그 폴더를 열지 못했습니다.'))
              })
            }}
            variant="outline"
            size="lg"
            weight="normal"
            fullWidth
            icon={FolderOpen}
            iconSize={14}
            className="mt-2"
          >
            로그 폴더 열기
          </Button>
        </div>
      </div>

      {TEST_OPTIONS_AVAILABLE && (
        <div
          role="tabpanel"
          id="settings-panel-test"
          aria-labelledby="settings-tab-test"
          hidden={tab !== 'test'}
        >
          {/* 테스트 옵션 토글 (개발 모드 전용) */}
          {TEST_OPTIONS_AVAILABLE && (
            <div className="border border-gray-200 dark:border-gray-700 rounded-2xl p-5 bg-white shadow-sm dark:bg-gray-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FlaskConical
                    size={16}
                    className={testOptionsEnabled ? 'text-amber-500' : 'text-gray-400'}
                  />
                  <span className="text-sm font-medium">테스트 옵션 활성화</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    개발 모드
                  </span>
                </div>
                <button
                  onClick={() => void handleToggleTestOptions(!testOptionsEnabled)}
                  className={`relative w-11 h-6 rounded-full transition-colors ${
                    testOptionsEnabled ? 'bg-amber-500' : 'bg-gray-200 dark:bg-gray-600'
                  }`}
                  aria-label="테스트 옵션 토글"
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      testOptionsEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              {showEnableGuide && (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/30 rounded-lg px-3 py-2">
                  테스트 옵션이 활성화되었습니다. 아래 가상 시간 패널이 표시되며, 적용 시 기존
                  데이터를 백업한 뒤 테스트가 진행됩니다.
                </p>
              )}
            </div>
          )}

          {/* 개발자 관리자 (Dev Admin) 바로가기 배너 */}
          {testOptionsEnabled && onNavigateDevAdmin && (
            <div className="mt-6 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 p-5 dark:border-violet-800/60 dark:from-violet-950/40 dark:to-indigo-950/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-violet-900 dark:text-violet-200">
                    <ShieldAlert size={16} className="text-violet-500" />
                    개발자 관리자 (Dev Admin) 페이지
                  </h3>
                  <p className="mt-0.5 text-xs text-violet-700 dark:text-violet-300">
                    메이플 오픈 API 공지 자동 수집, 영향도 분석, DiffSpec 내보내기 및 데이터 자동
                    패치 도구를 제공합니다.
                  </p>
                </div>
                <Button
                  variant="outline"
                  tone="blue"
                  size="sm"
                  onClick={onNavigateDevAdmin}
                  className="shrink-0"
                >
                  관리자 페이지 열기
                </Button>
              </div>
            </div>
          )}

          {/* 샘플 데이터 채우기/지우기 (테스트 옵션) */}
          {testOptionsEnabled && <DevSampleDataPanel />}

          {/* 출석 레벨 올리기·내리기 (테스트 옵션) */}
          {testOptionsEnabled && <PetLevelTestPanel />}

          {/* 업데이트 모달 미리보기 (테스트 옵션) */}
          {testOptionsEnabled && (
            <div className="mt-6 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-2xl p-5">
              <h3 className="text-sm font-semibold mb-1 flex items-center gap-2">
                <RefreshCw size={16} className="text-amber-500" />
                업데이트 모달 미리보기
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                실제 업데이트 없이 모달 화면만 확인합니다. 버튼을 눌러도 다운로드나 설치는 일어나지
                않습니다.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['available', '새 버전 발견'],
                    ['downloading', '다운로드 중'],
                    ['downloaded', '설치 준비 완료']
                  ] as const
                ).map(([stage, label]) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => previewUpdateModal(stage)}
                    className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 썬데이 메이플 상단 공지 띄우기 (테스트 옵션) */}
          {testOptionsEnabled && <SundayMapleTestPanel />}

          {/* 일간·월간 초기화 상단 알림 띄우기 (테스트 옵션) */}
          {testOptionsEnabled && <ResetNoticeTestPanel />}

          {/* 테스트 모드 */}
          {testOptionsEnabled && (
            <div
              className={`mt-6 border-2 rounded-2xl p-5 ${
                vtActive
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/20'
                  : 'border-dashed border-gray-300 dark:border-gray-600'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <FlaskConical
                    size={16}
                    className={vtActive ? 'text-amber-500' : 'text-gray-400'}
                  />
                  <span
                    className={
                      vtActive
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-gray-500 dark:text-gray-400'
                    }
                  >
                    테스트 모드 (가상 시간)
                  </span>
                </h3>
                {vtActive && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-amber-950">
                    활성
                  </span>
                )}
              </div>

              {vtActive && (
                <div className="mb-3 text-xs text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/40 rounded-lg px-3 py-2 leading-relaxed">
                  ⚠️ 가상 시간이 활성화되어 있습니다. 리셋 판정·수익 계산이 모두 아래 가상 시각
                  기준으로 동작합니다.
                </div>
              )}

              {testMessage && (
                <div className="mb-3 text-xs text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/30 rounded-lg px-3 py-2 leading-relaxed">
                  {testMessage}
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-gray-500 dark:text-gray-400">
                    가상 현재 시각 (KST 기준)
                  </label>
                  <input
                    type="datetime-local"
                    value={vtInput}
                    onChange={(e) => setVtInput(e.target.value)}
                    className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white dark:bg-gray-700 dark:text-gray-100"
                  />
                </div>

                <div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mb-1.5">
                    빠른 프리셋 (실제 현재 시각 기준)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => void applyPreset(p.make)}
                        disabled={testBusy}
                        className="flex flex-col items-start px-2.5 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/30 transition text-left disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-200">
                          {p.label}
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5">
                          {p.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <Button
                    tone="amber"
                    size="lg"
                    weight="normal"
                    icon={Play}
                    iconSize={13}
                    onClick={() => void applyVirtualTime()}
                    disabled={testBusy}
                    className="flex-1"
                  >
                    가상 시간 적용
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    weight="normal"
                    icon={RotateCcw}
                    iconSize={13}
                    onClick={() => void clearVirtualTime()}
                    disabled={!vtActive || testBusy}
                  >
                    실시간 복귀
                  </Button>
                </div>

                <div className="border-t border-gray-200 dark:border-gray-700 pt-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                      SQLite 레코드 검색
                    </p>
                    {dbSearchDatabasePath && (
                      <span className="text-[10px] text-gray-400 dark:text-gray-500 truncate max-w-44">
                        {dbSearchDatabasePath}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={dbSearchQuery}
                      onChange={(e) => setDbSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void runDbSearch()
                        }
                      }}
                      placeholder="key 또는 JSON 내용 검색"
                      className="flex-1 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white dark:bg-gray-700 dark:text-gray-100"
                    />
                    <select
                      value={dbSearchTable}
                      onChange={(e) => setDbSearchTable(e.target.value as DbSearchTable)}
                      className="w-28 border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-2 text-sm bg-white dark:bg-gray-700 dark:text-gray-100"
                    >
                      <option value="all">전체</option>
                      <option value="app_state">상태</option>
                      <option value="app_meta">메타</option>
                    </select>
                  </div>

                  <div className="flex gap-2 mt-2">
                    <Button
                      tone="slate"
                      size="lg"
                      weight="normal"
                      icon={Search}
                      iconSize={13}
                      onClick={() => void runDbSearch()}
                      disabled={dbSearchBusy}
                      className="flex-1"
                    >
                      {dbSearchBusy ? '검색 중...' : '검색'}
                    </Button>
                    <Button
                      variant="outline"
                      size="lg"
                      weight="normal"
                      icon={RotateCcw}
                      iconSize={13}
                      onClick={resetDbSearch}
                      disabled={dbSearchBusy}
                    >
                      초기화
                    </Button>
                  </div>

                  {dbSearchError && (
                    <div className="mt-2 text-xs text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
                      {dbSearchError}
                    </div>
                  )}

                  {!dbSearchError && (dbSearchResults.length > 0 || dbSearchTotal > 0) && (
                    <div className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
                      {dbSearchTotal}건 검색됨
                      {dbSearchTruncated ? ' (상위 20건만 표시)' : ''}
                    </div>
                  )}

                  {!dbSearchError &&
                    !dbSearchBusy &&
                    dbSearchTotal === 0 &&
                    dbSearchDatabasePath && (
                      <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                        검색 결과가 없습니다.
                      </div>
                    )}

                  <div className="mt-3 space-y-2 max-h-96 overflow-y-auto pr-1">
                    {dbSearchResults.map((record) => (
                      <details
                        key={`${record.table}:${record.key}`}
                        className="rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800"
                      >
                        <summary className="cursor-pointer list-none px-3 py-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200 px-1.5 py-0.5">
                                  {record.table}
                                </span>
                                <span className="font-semibold text-gray-700 dark:text-gray-200 break-all">
                                  {record.key}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400 break-all">
                                {record.valuePreview || '(빈 값)'}
                              </p>
                            </div>
                            <div className="shrink-0 text-right text-[10px] text-gray-400 dark:text-gray-500">
                              <div>{record.valueType}</div>
                              <div>
                                {record.itemCount !== null ? `${record.itemCount} items` : 'single'}
                              </div>
                              <div>{formatDbUpdatedAt(record.updatedAt)}</div>
                            </div>
                          </div>
                        </summary>
                        <pre className="px-3 pb-3 text-[11px] text-gray-700 dark:text-gray-200 overflow-x-auto whitespace-pre-wrap break-all">
                          {formatDbValue(record)}
                        </pre>
                      </details>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {isProfileEditOpen && <ProfileEditModal onClose={() => setIsProfileEditOpen(false)} />}
      {isProgramInfoOpen && <ProgramInfoModal onClose={() => setIsProgramInfoOpen(false)} />}
      <ChangelogModal
        isOpen={isChangelogModalOpen}
        onClose={() => setIsChangelogModalOpen(false)}
      />

      <DataOverwriteConfirmModal
        isOpen={cloudLoadDialog.status !== 'closed'}
        title="클라우드에서 불러오기"
        icon={<CloudDownload size={20} />}
        confirmLabel={dataAction === 'cloud-load' ? '불러오는 중...' : '불러오기'}
        isProcessing={dataAction === 'cloud-load'}
        confirmDisabled={cloudLoadDialog.status !== 'ready' || !cloudLoadDialog.savedAt}
        onConfirm={handleCloudLoad}
        onClose={() => setCloudLoadDialog({ status: 'closed' })}
      >
        {cloudLoadDialog.status === 'checking' && <p>클라우드 저장 정보를 확인하는 중...</p>}
        {cloudLoadDialog.status === 'error' && (
          <p className="text-rose-300">{cloudLoadDialog.message}</p>
        )}
        {cloudLoadDialog.status === 'ready' &&
          (cloudLoadDialog.savedAt ? (
            <>
              <p>
                클라우드에 저장된 시간:{' '}
                <span className="font-bold text-amber-300">
                  {formatSavedAt(cloudLoadDialog.savedAt)}
                </span>
              </p>
              <p>이 시점에 저장된 데이터를 현재 기기로 불러옵니다.</p>
            </>
          ) : (
            <p>클라우드에 저장된 데이터가 없습니다. 먼저 다른 기기에서 클라우드에 저장해 주세요.</p>
          ))}
      </DataOverwriteConfirmModal>

      <DataOverwriteConfirmModal
        isOpen={isBackupImportConfirmOpen}
        title="백업 파일에서 가져오기"
        icon={<FileUp size={20} />}
        confirmLabel={dataAction === 'backup-import' ? '가져오는 중...' : '파일 선택'}
        isProcessing={dataAction === 'backup-import'}
        onConfirm={handleBackupImport}
        onClose={() => setIsBackupImportConfirmOpen(false)}
      >
        <p>선택한 백업 파일의 내용으로 현재 기기의 데이터를 교체합니다.</p>
      </DataOverwriteConfirmModal>
    </div>
  )
}
