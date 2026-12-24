import React, { useState, useEffect, useCallback, useMemo, useLayoutEffect, useRef } from 'react'
import Collapsible from '../Common/Collapsible'
import { useCharacterStore } from '../../stores/characterStore'
import { useBossMap } from '../../hooks/useBossMap'
import { useWorldIncome, useWorldScope } from '../../hooks/useWorldScope'
import { scopeCharacters, scopeIncomeHistory, scopeRecords } from '../../utils/worldScope'
import { useShallow } from 'zustand/react/shallow'
import { useIncomeStore } from '../../stores/incomeStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { useDropStore } from '../../stores/dropStore'
import { notifySuccess, useNoticeStore } from '../../stores/noticeStore'
import { reportQuestAction, useProgressStore } from '../../stores/progressStore'
import { resolveActivePet, resolveActiveTown } from '@shared/attendance'
import PetHabitat from '../Pet/PetHabitat'
import { usePointRise } from '../Pet/usePointRise'
import AccountLevelCard from './AccountLevelCard'
import ProgressShortcuts from './ProgressShortcuts'
import { pillSkinClassName, pillSkinTone } from './pillSkins'
import { resolveActivePillSkin } from '@shared/profileSkins'
import { pillSkinProgressOf } from '@shared/attendance'
import { useAvatarPicker } from '../../hooks/useAvatarPicker'
import { reportError, reportPersistError } from '../../utils/errorReporting'
import { formatMeso } from '../../utils/incomeCalculator'
import { CUSTOM_CYCLE_AMOUNT_CLASS, type CycleBarColors } from '../../utils/cycleBarColors'
import { resolveDisplayName } from '../../utils/nickname'
import { formatCharacterLabel, formatCharacterMeta } from '../../utils/characterMeta'
import { getCharacterCrystalWarning } from '../../utils/crystalOptimizer'
import { BOSS_MAP } from '../../utils/bossData'
import { getBossRegistryEntry } from '../../registries/boss'
import { useDragScroll } from '../../hooks/useDragScroll'
import { backupApi } from '../../services/bridge'
import { createWeeklyShareImage } from '../../utils/weeklyShareImage'
import { weekMonthNthLabel } from '../../utils/incomePage'
import SharePreviewModal from '../Common/SharePreviewModal'
import WorldIcon from '../Common/WorldIcon'
import { formatRefreshFailureMessage } from './refreshMessage'
import FirstRunGuide from './FirstRunGuide'
import {
  getFirstRunSteps,
  readFirstRunGuideDismissed,
  storeFirstRunGuideDismissed,
  type FirstRunStepId
} from './firstRunSteps'
import { useApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { requestApiKeyInput } from '../../utils/apiKeyInput'
import {
  WORLD_CRYSTAL_LIMIT,
  CHARACTER_CRYSTAL_LIMIT,
  calcExpectedAccountIncomeBreakdown,
  calcExpectedIncomeByCharacter,
  crystalLimitGroupDisplayName,
  sumExpectedIncome
} from '../../utils/crystalOptimizer'
import {
  getEntryClearState,
  getCurrentWeekKey,
  getKstWeeklyStart,
  getNow,
  toKstDateStr
} from '../../utils/resetTracker'
import {
  buildTrendAreaPath,
  buildTrendPath,
  calculateDashboardMetrics,
  calculateSpecGoalQueue,
  formatAchievementPercent,
  formatCountdownLabel,
  formatResetDateLabel,
  getBossSortValue,
  getNextWeeklyReset,
  getClearBarState,
  getWeeklyClearProgress,
  getWeeklyProgress,
  trackedAssetCorrection,
  DAILY_CLEARS_PER_WEEK,
  type ClearCount,
  type GoalProgressMetrics,
  type WeeklyClearProgress
} from '../../utils/dashboard'
import { useNotesStore } from '../../stores/notesStore'
import {
  AlertTriangle,
  Settings,
  Trash2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  UserPlus,
  Clock,
  Ban,
  Check,
  Target,
  Lock,
  Users,
  ImageDown,
  Eye,
  EyeOff,
  Zap,
  HelpCircle,
  X,
  Info,
  Camera,
  Pencil
} from 'lucide-react'
import CharacterImage from '../Common/CharacterImage'
import BossChecklist from '../BossChecklist'
import BossConfigModal from '../BossConfigModal'
import NexonAttribution from '../Common/NexonAttribution'
import AddCharacterModal from '../AddCharacterModal'
import CrystalLimitNameForm from './CrystalLimitNameForm'
import ManualModeConfirmDialog from '../Common/ManualModeConfirmDialog'
import type {
  Character,
  CharacterBossEntry,
  CrystalLimitGroupCount,
  SpecGoalItem
} from '@shared/types'
import { Button, IconButton, ModeSwitch, SUMMARY_CARD_GRADIENT, cx } from '../../design-system'
import RefreshSpinIcon from '../Common/RefreshSpinIcon'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { formatMesoInput, parseMesoInputOrNaN } from '../../utils/koreanNumber'
import { ASSET_CORRECTION_CATEGORY } from '../../utils/ledgerCategories'
import { useRefreshSpin } from '../../hooks/useRefreshSpin'
import NextBossPartyChip from './NextBossPartyChip'
import { userErrorMessage } from '../../utils/ipcErrorMessage'

type ProgressBarStyle = React.CSSProperties & {
  '--target-width': string
}

function WeeklyCountdown(): React.JSX.Element {
  const [label, setLabel] = useState(() => formatCountdownLabel(getNextWeeklyReset(), getNow()))
  const target = getNextWeeklyReset()
  const dateLabel = formatResetDateLabel(target)

  useEffect(() => {
    function update(): void {
      setLabel(formatCountdownLabel(getNextWeeklyReset(), getNow()))
    }
    const timer = setInterval(update, 60 * 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="flex items-center gap-1.5 text-white/70 text-xs pt-1">
      <Clock size={12} />
      <span>{dateLabel}</span>
      <span className="opacity-60">· {label}</span>
    </div>
  )
}

function DeleteConfirmModal({
  name,
  onConfirm,
  onCancel
}: {
  name: string
  onConfirm: () => void
  onCancel: () => void
}): React.JSX.Element {
  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-50"
      onClick={onCancel}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-sm w-full mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center">
            <Trash2 size={18} className="text-red-600" />
          </div>
          <h3 className="font-bold text-base">캐릭터 삭제</h3>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">
          <span className="font-semibold text-gray-800 dark:text-gray-100">{name}</span> 캐릭터를
          삭제하시겠습니까?
          <br />
          <span className="text-red-500 text-xs">이 작업은 되돌릴 수 없습니다.</span>
        </p>
        <div className="flex gap-2 justify-end">
          <Button variant="ghost" size="lg" weight="normal" onClick={onCancel}>
            취소
          </Button>
          <Button tone="red" size="lg" weight="normal" onClick={onConfirm}>
            삭제
          </Button>
        </div>
      </div>
    </div>
  )
}

function ModeGuideModal({ onClose }: { onClose: () => void }): React.JSX.Element {
  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-md w-full border border-gray-200 dark:border-gray-700 animate-scale-in space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-3">
          <div className="flex items-center gap-2 font-bold text-gray-900 dark:text-gray-100 text-base">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <Info size={18} />
            </div>
            <span>보스 추적 모드 안내</span>
          </div>
          <IconButton icon={X} tone="muted" iconSize={16} aria-label="닫기" onClick={onClose} />
        </div>

        {/* 본문 안내 */}
        <div className="space-y-3 text-xs">
          {/* 수동 모드 설명 */}
          <div className="rounded-xl p-3 bg-gray-50 dark:bg-gray-700/50 border border-gray-200/80 dark:border-gray-600/70 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-100 text-sm">
              <span className="px-2 py-0.5 rounded-md bg-gray-200 dark:bg-gray-600 text-xs font-bold text-gray-700 dark:text-gray-200">
                수동 모드
              </span>
              <span>직접 등록 및 체크</span>
            </div>
            <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
              기존 방식대로 캐릭터 카드의 보스 설정에서 보스를 직접 추가하고 클릭하여 클리어를
              체크합니다. 자동 모드로 전환하더라도 주간 초기화 전까지 기존 수동 설정은 안전하게 백업
              및 보존됩니다.
            </p>
          </div>

          {/* 자동 모드 설명 */}
          <div className="rounded-xl p-3 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/70 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-blue-900 dark:text-blue-200 text-sm">
              <span className="px-2 py-0.5 rounded-md bg-blue-600 text-xs font-bold text-white flex items-center gap-1">
                <Zap size={11} className="fill-white" />
                자동 모드
              </span>
              <span>메이플 보스 스케줄러 실시간 연동</span>
            </div>
            <p className="text-blue-800/90 dark:text-blue-300/90 leading-relaxed">
              인게임의 <strong>메이플 보스 스케줄러</strong>에 등록된 보스 리스트와 실제 처치 완료
              기록을 넥슨 OpenAPI를 통해 자동으로 동기화합니다.
            </p>
            <p className="text-[11px] text-blue-700/90 dark:text-blue-400/90 leading-relaxed bg-blue-100/50 dark:bg-blue-900/30 p-2 rounded-lg border border-blue-200/50 dark:border-blue-800/50">
              ※ 넥슨 API 서버 상태나 일시적인 오류로 인해 보스를 처치했더라도{' '}
              <strong>클리어 상태가 즉시 변환되지 않을 가능성</strong>이 있습니다. 동기화가 지연될
              경우 상단 &apos;새로고침·동기화&apos; 버튼을 다시 시도하거나 일시적으로 수동 모드로
              전환해 이용해 주세요.
            </p>
          </div>

          {/* 수동 → 자동 전환 시 보스 목록 정리 규칙 (schedulerBossMapper) */}
          <div
            data-mode-switch-guide
            className="rounded-xl p-3 bg-gray-50 dark:bg-gray-700/50 border border-gray-200/80 dark:border-gray-600/70 space-y-1.5"
          >
            <div className="font-semibold text-gray-900 dark:text-gray-100 text-sm">
              수동 → 자동 전환 시
            </div>
            <ul className="list-disc space-y-1 pl-4 text-gray-600 dark:text-gray-300 leading-relaxed">
              <li>보스 목록은 인게임 스케줄러 등록 기준으로 바뀝니다.</li>
              <li>수동 처치 체크는 스케줄러가 처치로 확인한 것만 남습니다.</li>
              <li>
                스케줄러에 없는 보스라도 이번 주 처치 기록이 있으면 주간 초기화(목)까지 남습니다.
              </li>
              <li>일간 초기화 후 미접속 캐릭터는 접속 전까지 기존 일간 보스가 그대로 남습니다.</li>
            </ul>
          </div>

          {/* ⚠️ 파티 인원수 설정 필수 안내 */}
          <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200 text-sm">
              <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
              <span>자동 모드 시 파티 인원 설정 필수</span>
            </div>
            <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
              넥슨 스케줄러 API는 <strong>클리어 여부만 제공</strong>되며 함께 처치한{' '}
              <strong>파티 인원 수는 제공되지 않습니다</strong>.
            </p>
            <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
              따라서 파티로 격파한 보스는{' '}
              <strong>보스 체크리스트에서 파티 인원수(1~6인)를 직접 설정</strong>해주셔야 정확한 1/N
              결정 메소 수익이 계산됩니다. (기본 1인 솔플로 계산)
            </p>
          </div>
        </div>

        {/* 하단 닫기 버튼 */}
        <div className="flex justify-end pt-1">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white transition shadow-sm cursor-pointer"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  )
}

/** 대시보드 프로필 사진 테두리 링 (px). 알약(54px)보다 크게 두어 위·아래로 조금 튀어나오게 한다 */
const AVATAR_RING_SIZE = 60
const AVATAR_RING_STROKE = 4
/** 링 안쪽과 사진 사이 간격 */
const AVATAR_RING_GAP = 2
const AVATAR_PHOTO_INSET = AVATAR_RING_STROKE + AVATAR_RING_GAP
const AVATAR_RING_RADIUS = (AVATAR_RING_SIZE - AVATAR_RING_STROKE) / 2
const AVATAR_RING_CIRCUMFERENCE = 2 * Math.PI * AVATAR_RING_RADIUS

type AvatarRingStyle = React.CSSProperties & {
  '--ring-offset': string
  '--ring-circumference': string
}

/**
 * 대시보드 프로필 사진 (원형)
 * - 테두리 링: 이번 주 주간(시즌 포함) 보스 클리어 비율. 모두 끝내면 초록색으로 바뀐다
 * - 마우스를 올리면 어두운 오버레이와 카메라 아이콘이 뜨고, 누르면 사진 선택 창이 열린다
 */
function ProfileAvatarButton({
  avatarUrl,
  clearedCount,
  totalCount,
  disabled,
  onClick,
  className = ''
}: {
  avatarUrl: string
  clearedCount: number
  totalCount: number
  disabled: boolean
  onClick: () => void
  /** 놓일 자리에 맞춘 여백 등 */
  className?: string
}): React.JSX.Element {
  const { ratio, percent, isComplete } = getWeeklyProgress(clearedCount, totalCount)
  const progressLabel =
    totalCount > 0
      ? `주간 진행률 ${percent}% (주간 보스 ${clearedCount}/${totalCount})`
      : '주간 진행률: 등록된 주간 보스 없음'
  const center = AVATAR_RING_SIZE / 2

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group relative shrink-0 rounded-full cursor-pointer disabled:cursor-wait ${className}`}
      style={{ width: AVATAR_RING_SIZE, height: AVATAR_RING_SIZE }}
      title={`${progressLabel}\n클릭해서 프로필 사진 바꾸기`}
      aria-label={`프로필 사진 바꾸기, ${progressLabel}`}
    >
      {/* 바닥 원판: 앱 바탕과 같은 색(App 콘텐츠 main과 같은 토큰이라 테마를 따른다). 링과 사진 사이 빈틈으로
          뒤에 깔린 프로필 배경(바탕·흐르는 테두리·그림자)이 비치지 않게 가린다 */}
      <span
        data-avatar-backdrop
        aria-hidden="true"
        // 경계선 없이 은은한 그림자로 링을 바탕·프로필 배경에서 띄운다 (빈 링도 한 단계 진하게)
        className="absolute inset-0 rounded-full bg-canvas shadow-[0_2px_8px_rgb(15_23_42/0.18)] dark:bg-gray-900 dark:shadow-[0_2px_10px_rgb(0_0_0/0.55)]"
      />
      <svg
        className="absolute inset-0"
        width={AVATAR_RING_SIZE}
        height={AVATAR_RING_SIZE}
        viewBox={`0 0 ${AVATAR_RING_SIZE} ${AVATAR_RING_SIZE}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="profileWeeklyRing" x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0%"
              stopColor={isComplete ? 'var(--color-emerald-500)' : 'var(--color-blue-500)'}
            />
            <stop
              offset="100%"
              stopColor={isComplete ? 'var(--color-teal-400)' : 'var(--color-cyan-400)'}
            />
          </linearGradient>
        </defs>
        <circle
          cx={center}
          cy={center}
          r={AVATAR_RING_RADIUS}
          fill="none"
          strokeWidth={AVATAR_RING_STROKE}
          className="stroke-gray-300 dark:stroke-slate-600"
        />
        {/* 12시 방향부터 시계 방향으로 채운다. 빈 구간을 둘레보다 조금 길게 두어 끝에 둥근 점이 남지 않게 한다 */}
        {ratio > 0 && (
          <circle
            cx={center}
            cy={center}
            r={AVATAR_RING_RADIUS}
            fill="none"
            stroke="url(#profileWeeklyRing)"
            strokeWidth={AVATAR_RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={`${AVATAR_RING_CIRCUMFERENCE} ${AVATAR_RING_CIRCUMFERENCE + 1}`}
            transform={`rotate(-90 ${center} ${center})`}
            className="[stroke-dashoffset:var(--ring-offset)] transition-[stroke-dashoffset] duration-700 ease-out starting:[stroke-dashoffset:var(--ring-circumference)]"
            style={
              {
                '--ring-offset': `${AVATAR_RING_CIRCUMFERENCE * (1 - ratio)}px`,
                '--ring-circumference': `${AVATAR_RING_CIRCUMFERENCE}px`
              } as AvatarRingStyle
            }
          />
        )}
      </svg>

      {/* 사진: 링 안쪽에 간격을 두고 원형으로 자른다 */}
      <span
        className="absolute flex items-center justify-center overflow-hidden rounded-full bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-300"
        style={{ inset: AVATAR_PHOTO_INSET }}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Users size={24} />
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Camera size={20} />
        </span>
      </span>
    </button>
  )
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const INCOME_LINE_MAX_PX = 15.5
const INCOME_LINE_MIN_PX = 10
const INCOME_LINE_STEP_PX = 0.5

function getCharacterIncomeLineSizePx(line: string): number {
  if (line.length >= 20) return 11
  if (line.length >= 17) return 12
  if (line.length >= 15) return 13
  if (line.length >= 13) return 14
  return INCOME_LINE_MAX_PX
}

/**
 * 캐릭터 카드 우측 총금액(실현/예상) — 글꼴이나 자릿수가 커져도 말줄임 없이 한 줄에 맞춘다
 */
function FitIncomeLine({
  text,
  title,
  className,
  children
}: {
  text: string
  title: string
  className: string
  children: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLParagraphElement>(null)
  useIsomorphicLayoutEffect(() => {
    let cancelled = false
    const fit = (): void => {
      const el = ref.current
      if (!el || cancelled || el.clientWidth === 0) return
      let size = INCOME_LINE_MAX_PX
      el.style.fontSize = `${size}px`
      while (el.scrollWidth > el.clientWidth && size > INCOME_LINE_MIN_PX) {
        size = Math.max(INCOME_LINE_MIN_PX, size - INCOME_LINE_STEP_PX)
        el.style.fontSize = `${size}px`
      }
    }
    fit()
    void document.fonts?.ready.then(fit)
    // 창 폭에 따라 패널 폭이 바뀌면 다시 맞춘다
    const el = ref.current
    const observer = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null
    if (el) observer?.observe(el)
    return () => {
      cancelled = true
      observer?.disconnect()
    }
  }, [text])
  return (
    <p
      ref={ref}
      title={title}
      className={cx('max-w-full truncate', className)}
      style={{ fontSize: getCharacterIncomeLineSizePx(text) }}
    >
      {children}
    </p>
  )
}

const FIT_LINE_MAX_PX = 10
const FIT_LINE_MIN_PX = 7
const FIT_LINE_STEP_PX = 0.25

/**
 * 폭이 고정된 칸(캐릭터 카드 왼쪽 120px)에 한 줄로 넣는 글. 넘치면 실제 폭을 재서 다 들어갈 때까지 글씨를 줄인다
 * (글자 수로는 한글·괄호·숫자 폭을 맞히지 못해 `엘리시움 · 플레임위자드`가 잘렸다). 최소 크기에서도 넘치면 말줄임
 */
function FitLine({
  text,
  className,
  children
}: {
  /** 글이 바뀌면 다시 잰다 */
  text: string
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    let cancelled = false
    const fit = (): void => {
      const el = ref.current
      if (!el || cancelled) return
      let size = FIT_LINE_MAX_PX
      el.style.fontSize = `${size}px`
      while (el.scrollWidth > el.clientWidth && size > FIT_LINE_MIN_PX) {
        size = Math.max(FIT_LINE_MIN_PX, size - FIT_LINE_STEP_PX)
        el.style.fontSize = `${size}px`
      }
    }
    fit()
    // 웹 글꼴을 다 받은 뒤 폭이 바뀌면 다시 잰다
    void document.fonts?.ready.then(fit)
    return () => {
      cancelled = true
    }
  }, [text])
  return (
    <p
      ref={ref}
      title={text}
      className={cx('max-w-full truncate whitespace-nowrap', className)}
      style={{ fontSize: FIT_LINE_MAX_PX }}
    >
      {children}
    </p>
  )
}

export interface CharacterBossGroups {
  weekly: CharacterBossEntry[]
  daily: CharacterBossEntry[]
  monthly: CharacterBossEntry[]
  seasonal: CharacterBossEntry[]
}

export interface CharacterClearProgress {
  weeklyClearedCount: number
  dailyClearedCount: number
  monthlyClearedCount: number
  isWeeklyCleared: boolean
  isAllCleared: boolean
}

function getSortedBossEntries(
  character: Character,
  resetType: 'weekly' | 'daily' | 'monthly' | 'seasonal'
): CharacterBossEntry[] {
  return [...character.bosses]
    .filter((entry) => BOSS_MAP.get(entry.bossKey)?.resetType === resetType)
    .sort((a, b) => getBossSortValue(a) - getBossSortValue(b))
}

function getCharacterBossGroups(character: Character): CharacterBossGroups {
  return {
    weekly: getSortedBossEntries(character, 'weekly'),
    daily: getSortedBossEntries(character, 'daily'),
    monthly: getSortedBossEntries(character, 'monthly'),
    seasonal: getSortedBossEntries(character, 'seasonal')
  }
}

function getClearedBossCount(
  character: Character,
  resetType: 'weekly' | 'daily' | 'monthly' | 'seasonal'
): number {
  return character.bosses.filter((entry) => {
    const template = BOSS_MAP.get(entry.bossKey)
    if (!template || template.resetType !== resetType) return false
    const clearState = getEntryClearState(entry, template.resetType)
    return resetType === 'monthly'
      ? clearState === 'cleared' || clearState === 'locked'
      : clearState === 'cleared'
  }).length
}

function getCharacterClearProgress(
  character: Character,
  groups: CharacterBossGroups
): CharacterClearProgress {
  const weeklyClearedCount = getClearedBossCount(character, 'weekly')
  const seasonalClearedCount = getClearedBossCount(character, 'seasonal')
  const dailyClearedCount = getClearedBossCount(character, 'daily')
  const monthlyClearedCount = getClearedBossCount(character, 'monthly')
  const totalWeekly = groups.weekly.length + groups.seasonal.length
  const totalWeeklyCleared = weeklyClearedCount + seasonalClearedCount
  const nonDailyTotal = totalWeekly + groups.monthly.length
  const nonDailyClearedCount = totalWeeklyCleared + monthlyClearedCount

  return {
    weeklyClearedCount: totalWeeklyCleared,
    dailyClearedCount,
    monthlyClearedCount,
    isWeeklyCleared: totalWeekly > 0 && totalWeeklyCleared === totalWeekly,
    isAllCleared: nonDailyTotal > 0 && nonDailyClearedCount === nonDailyTotal
  }
}

// 메이플스토리 인게임 공식 보스 난이도 뱃지 색상
const DIFFICULTY_OFFICIAL_COLORS: Record<string, string> = {
  이지: '#8c979d',
  easy: '#8c979d',
  Easy: '#8c979d',
  노멀: '#41a7c3',
  normal: '#41a7c3',
  Normal: '#41a7c3',
  하드: '#d66089',
  hard: '#d66089',
  Hard: '#d66089',
  카오스: '#f59e0b',
  chaos: '#f59e0b',
  Chaos: '#f59e0b',
  익스트림: '#991b1b',
  extreme: '#991b1b',
  Extreme: '#991b1b'
}

/** 판매 한도로 결정이 빠지는 보스 — 잡은 보스(cleared)는 실현 수익, 아직 안 잡은 보스(pending)는 예상 수익 기준 */
interface LimitExcludedBosses {
  cleared: ReadonlySet<string>
  pending: ReadonlySet<string>
}

const BossIconButton = React.memo(function BossIconButton({
  characterId,
  entry,
  onToggle,
  isAutoMode,
  limitExcluded
}: {
  characterId: string
  entry: CharacterBossEntry
  onToggle: (characterId: string, bossKey: string) => void
  isAutoMode?: boolean
  limitExcluded?: LimitExcludedBosses
}): React.JSX.Element | null {
  const bossMap = useBossMap()
  const template = getBossRegistryEntry(entry.bossKey, bossMap)
  if (!template) return null

  const imageUrl = template.imageUrl
  const clearState = getEntryClearState(entry, template.resetType)
  const isCleared = clearState !== 'pending'
  const isLocked = clearState === 'locked'
  // 이번 주에 잡아도(잡았어도) 판매 한도를 넘어 팔 수 없는 결정 (수동 잠금은 처치가 아니라 빼고 본다)
  const isLimitExcluded =
    !isLocked && !!limitExcluded?.[isCleared ? 'cleared' : 'pending'].has(entry.bossKey)

  const difficultyNorm = template.difficulty?.toLowerCase()
  const isChaos = template.difficulty === '카오스' || difficultyNorm === 'chaos'
  const isExtreme = template.difficulty === '익스트림' || difficultyNorm === 'extreme'
  const isTwoTone = isChaos || isExtreme

  // 카오스(골드↔블랙) 및 익스트림(크림슨레드↔블랙) 투톤 그라데이션 림 적용
  const borderBackground = isChaos
    ? 'linear-gradient(135deg, #f59e0b 25%, #27272a 60%, #050505 90%)'
    : isExtreme
      ? 'linear-gradient(135deg, #ef4444 25%, #450a0a 60%, #050505 90%)'
      : (DIFFICULTY_OFFICIAL_COLORS[template.difficulty] ?? '#64748b')

  const containerShadow = isTwoTone
    ? '0 0 0 1px rgba(0,0,0,0.55), 0 2px 4px rgba(0,0,0,0.45)'
    : '0 1px 2px rgba(15,23,42,0.28)'

  return (
    <div
      key={entry.bossKey}
      onClick={(e) => {
        e.stopPropagation()
        if (isAutoMode) return
        if (!isLocked) onToggle(characterId, entry.bossKey)
      }}
      style={{
        background: borderBackground,
        boxShadow: containerShadow
      }}
      className={`relative h-9 w-9 shrink-0 rounded-[10px] p-[2px] transition transform-gpu ${
        isLocked
          ? 'cursor-not-allowed'
          : isAutoMode
            ? isCleared
              ? 'cursor-default opacity-75'
              : 'cursor-default hover:scale-105'
            : isCleared
              ? 'cursor-pointer hover:scale-110 opacity-75'
              : 'cursor-pointer hover:scale-110'
      }`}
      title={isLimitExcluded ? '판매 한도 초과' : undefined}
      data-limit-excluded={isLimitExcluded || undefined}
    >
      <div className="relative w-full h-full rounded-[8px] overflow-hidden bg-slate-900">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={template.name}
            draggable={false}
            className={`w-full h-full object-cover transition duration-150 ${
              isLimitExcluded
                ? 'opacity-30 grayscale'
                : isCleared
                  ? 'opacity-50 grayscale-[35%]'
                  : 'opacity-95'
            }`}
          />
        ) : (
          <div className="w-full h-full bg-gray-200" />
        )}
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-8px_12px_rgba(15,23,42,0.35)]" />
        {isCleared && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            {isLocked ? (
              <Lock size={13} className="text-amber-300" strokeWidth={2.5} />
            ) : (
              <Check
                size={15}
                className={isAutoMode ? 'text-blue-400' : 'text-green-400'}
                strokeWidth={3}
              />
            )}
          </div>
        )}
        {isLimitExcluded && (
          <span className="pointer-events-none absolute bottom-[2px] right-[2px] flex h-3.5 w-3.5 items-center justify-center rounded-full bg-orange-500 text-white shadow-[0_0_0_1.5px_rgba(15,23,42,0.9)]">
            <Ban size={9} strokeWidth={3} />
          </span>
        )}
      </div>
    </div>
  )
})

const BossEntryRow = React.memo(function BossEntryRow({
  label,
  entries,
  characterId,
  onToggle,
  isAutoMode,
  limitExcluded
}: {
  label: string
  entries: CharacterBossEntry[]
  characterId: string
  onToggle: (characterId: string, bossKey: string) => void
  isAutoMode?: boolean
  limitExcluded?: LimitExcludedBosses
}): React.JSX.Element | null {
  // 보스가 많아 카드 폭을 넘치면 아이콘 줄을 마우스로 끌어서 좌우 스크롤
  const {
    ref: scrollRef,
    handlers: dragHandlers,
    canScroll,
    isDragging,
    hasHiddenStart,
    hasHiddenEnd
  } = useDragScroll<HTMLDivElement>(entries.length)

  if (entries.length === 0) return null

  const fadeMask =
    canScroll && (hasHiddenStart || hasHiddenEnd)
      ? `linear-gradient(to right, ${hasHiddenStart ? 'transparent' : 'black'}, black 18px, black calc(100% - 18px), ${hasHiddenEnd ? 'transparent' : 'black'})`
      : undefined

  return (
    <div className="flex items-center gap-[clamp(4px,calc(4px_+_(100cqw_-_540px)_*_0.016),18px)] min-w-0">
      <span className="inline-flex items-center justify-center px-[clamp(6px,calc(6px_+_(100cqw_-_540px)_*_0.012),16px)] py-0.5 rounded-full text-[10px] font-medium text-gray-500 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 shrink-0">
        {label}
      </span>
      <div
        ref={scrollRef}
        {...dragHandlers}
        style={fadeMask ? { maskImage: fadeMask, WebkitMaskImage: fadeMask } : undefined}
        className={`flex min-w-0 items-center gap-[clamp(4px,calc(4px_+_(100cqw_-_540px)_*_0.01),12px)] overflow-x-auto rounded-xl bg-slate-950/20 dark:bg-black/20 px-[clamp(6px,calc(6px_+_(100cqw_-_540px)_*_0.01),14px)] py-1 shadow-[inset_0_1px_1px_rgba(15,23,42,0.18),inset_0_0_0_1px_rgba(148,163,184,0.08)] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
          canScroll ? 'select-none cursor-grab' : ''
        } ${isDragging ? 'cursor-grabbing [&_*]:!cursor-grabbing' : ''}`}
      >
        {entries.map((entry) => (
          <BossIconButton
            key={entry.bossKey}
            characterId={characterId}
            entry={entry}
            onToggle={onToggle}
            isAutoMode={isAutoMode}
            limitExcluded={limitExcluded}
          />
        ))}
      </div>
    </div>
  )
})

const ProgressBar = React.memo(function ProgressBar({
  current,
  excludedRatio = 0,
  total,
  completeClass,
  incompleteClass,
  completeColor,
  incompleteColor
}: {
  current: number
  /** 채워진 구간(current/total) 중 판매 한도 초과로 수익에서 빠진 비율 (0~1) */
  excludedRatio?: number
  total: number
  completeClass: string
  incompleteClass: string
  /** 설정에서 직접 고른 색 (있으면 클래스 대신 쓴다) */
  completeColor?: string
  incompleteColor?: string
}): React.JSX.Element {
  const clampedCurrent = total > 0 ? Math.min(total, Math.max(0, current)) : 0
  const filledPct = total > 0 ? (clampedCurrent / total) * 100 : 0
  const clampedRatio = Math.min(1, Math.max(0, excludedRatio))
  const excludedPct = filledPct * clampedRatio
  const soldPct = filledPct - excludedPct
  const isComplete = clampedCurrent >= total
  const soldColor = isComplete ? completeColor : incompleteColor
  const soldColorClass = soldColor ? '' : isComplete ? completeClass : incompleteClass

  return (
    <div className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-200/90 dark:bg-gray-600/80">
      {soldPct > 0 && (
        <div
          data-progress-sold
          className={`h-full transition-[width] duration-500 ease-out ${soldColorClass} ${
            excludedPct === 0 ? 'rounded-full' : 'rounded-l-full'
          } animate-progress-fill`}
          style={
            {
              width: `${soldPct}%`,
              '--target-width': `${soldPct}%`,
              ...(soldColor ? { backgroundColor: soldColor } : {})
            } as ProgressBarStyle
          }
        />
      )}
      {excludedPct > 0 && (
        <div
          data-progress-excluded
          className={`h-full bg-orange-400 transition-[width] duration-500 ease-out ${
            soldPct > 0
              ? 'border-l border-white/60 dark:border-gray-800/80 rounded-r-full'
              : 'rounded-full'
          } animate-progress-fill`}
          style={
            {
              width: `${excludedPct}%`,
              '--target-width': `${excludedPct}%`
            } as ProgressBarStyle
          }
        />
      )}
    </div>
  )
})

const CycleProgressRow = React.memo(function CycleProgressRow({
  label,
  amount,
  amountClass,
  current,
  excludedRatio = 0,
  excludedAmount = 0,
  overCharLimitCount = 0,
  total,
  incompleteClass,
  color,
  completeColor
}: {
  label: string
  amount: number
  amountClass: string
  current: number
  /** 채워진 구간 중 판매 한도(90개·캐릭터 12개)로 제외된 비율 (0~1) */
  excludedRatio?: number
  excludedAmount?: number
  /** 캐릭터 주간 보스 12개 한도 초과로 판매 후보에서 빠진 수 */
  overCharLimitCount?: number
  total: number
  incompleteClass: string
  /** 설정에서 직접 고른 진행 중 색 (막대·금액 글자에 쓴다) */
  color?: string
  /** 설정에서 직접 고른 완료 색 */
  completeColor?: string
}): React.JSX.Element {
  const amountText = formatMeso(amount)
  const allIncomeExcluded = amount === 0 && excludedAmount > 0
  const titleParts = [
    total > 0
      ? `${label} ${current}/${total} · ${amount.toLocaleString()} 메소`
      : `${label} ${amount.toLocaleString()} 메소`
  ]
  if (excludedAmount > 0) {
    titleParts.push(`판매 한도 ${WORLD_CRYSTAL_LIMIT}개 초과로 ${formatMeso(excludedAmount)} 제외`)
  }
  if (overCharLimitCount > 0) {
    titleParts.push(`캐릭터 주간 한도 ${CHARACTER_CRYSTAL_LIMIT}개 초과 ${overCharLimitCount}개`)
  }
  const rowTitle = titleParts.join(' · ')

  return (
    <div
      data-cycle-progress-row={label}
      title={rowTitle}
      className="flex items-center gap-[3px] tabular-nums"
    >
      <span className="w-5 shrink-0 whitespace-nowrap text-[9px] font-medium leading-none text-gray-400 dark:text-gray-500">
        {label}
      </span>
      {total > 0 ? (
        <>
          <ProgressBar
            current={current}
            excludedRatio={excludedRatio}
            total={total}
            completeClass="bg-emerald-500"
            incompleteClass={incompleteClass}
            completeColor={completeColor}
            incompleteColor={color}
          />
          <span className="w-[24px] shrink-0 text-right text-[9.5px] font-medium leading-none text-gray-500 dark:text-gray-400">
            {current}/{total}
          </span>
        </>
      ) : (
        <span className="min-w-0 flex-1" />
      )}
      <span
        className={`w-[48px] shrink-0 truncate text-right text-[10.5px] font-semibold leading-tight ${
          allIncomeExcluded
            ? 'text-orange-500 dark:text-orange-300'
            : color
              ? CUSTOM_CYCLE_AMOUNT_CLASS
              : amountClass
        }`}
        style={
          color && !allIncomeExcluded
            ? ({ '--cycle-color': color } as React.CSSProperties)
            : undefined
        }
      >
        {amountText}
      </span>
    </div>
  )
})

function countWeeklyClears(
  entries: readonly CharacterBossEntry[],
  excludedKeys: ReadonlySet<string>
): { cleared: number; worldLimitExcluded: number } {
  let cleared = 0
  let worldLimitExcluded = 0
  for (const entry of entries) {
    if (getEntryClearState(entry, 'weekly') !== 'cleared') continue
    cleared++
    if (excludedKeys.has(entry.bossKey)) worldLimitExcluded++
  }
  return { cleared, worldLimitExcluded }
}

/** 다회 처치 가능 주기(일간·월간)의 판매 대비 한도 제외 비율(0~1) */
function calcIncomeExcludedRatio(soldIncome: number, excludedIncome: number): number {
  if (excludedIncome <= 0) return 0
  const gross = Math.max(0, soldIncome) + excludedIncome
  return gross > 0 ? Math.min(1, excludedIncome / gross) : 0
}

const NO_CYCLE_BAR_COLORS: CycleBarColors = {}

export const CharacterIncomePanel = React.memo(function CharacterIncomePanel({
  isWeeklyCleared,
  isAllCleared,
  charIncome,
  expectedIncome,
  groups,
  progress,
  barColors = NO_CYCLE_BAR_COLORS
}: {
  isWeeklyCleared: boolean
  isAllCleared: boolean
  charIncome:
    | NonNullable<ReturnType<typeof useIncomeStore.getState>['income']>['characters'][number]
    | undefined
  /** 월드 90개 한도 적용 후 이 캐릭터의 예상 수익 */
  expectedIncome: number
  groups: CharacterBossGroups
  progress: CharacterClearProgress
  /** 설정에서 직접 고른 진행 막대 색 (없는 항목은 기본 색) */
  barColors?: CycleBarColors
}): React.JSX.Element | null {
  if (!charIncome) return null

  const totalIncomeText = formatMeso(charIncome.totalIncome)
  const expectedIncomeText = formatMeso(expectedIncome)
  const incomeLineText = `${totalIncomeText}/${expectedIncomeText}`
  const weeklyTotal = groups.weekly.length + groups.seasonal.length
  const excludedByCycle = charIncome.excludedByWorldLimitByCycle
  const excludedKeys = new Set(charIncome.limitExcludedBossKeys)

  // 주간 보스는 주차당 1회 처치이므로 보스 수 기준으로 12개 초과분 + 90개 한도 제외분을 합산한다
  // (12개 초과분과 상위 12개 중 90개 한도 제외분은 서로 겹치지 않는다)
  const { cleared: weeklyOnlyCleared, worldLimitExcluded: weeklyWorldExcluded } = countWeeklyClears(
    groups.weekly,
    excludedKeys
  )
  const weeklyOverCharLimit = Math.max(0, weeklyOnlyCleared - CHARACTER_CRYSTAL_LIMIT)
  const clampedWeeklyCurrent = Math.min(weeklyTotal, Math.max(0, progress.weeklyClearedCount))
  const weeklyExcludedCount = Math.min(
    clampedWeeklyCurrent,
    weeklyOverCharLimit + weeklyWorldExcluded
  )
  const weeklyExcludedRatio =
    clampedWeeklyCurrent > 0
      ? weeklyExcludedCount / clampedWeeklyCurrent
      : calcIncomeExcludedRatio(charIncome.weeklyIncome, excludedByCycle.weekly)

  // 일간(다일 처치)·월간(월초 2회 처치·수동 잠금)은 동일 bossKey 부분 제외가 가능하므로 수익 비율로 나눈다
  const dailyExcludedRatio = calcIncomeExcludedRatio(charIncome.dailyIncome, excludedByCycle.daily)
  const monthlyExcludedRatio = calcIncomeExcludedRatio(
    charIncome.monthlyIncome,
    excludedByCycle.monthly
  )

  const showWeekly =
    weeklyTotal > 0 ||
    charIncome.weeklyIncome > 0 ||
    excludedByCycle.weekly > 0 ||
    weeklyOverCharLimit > 0
  const showDaily =
    groups.daily.length > 0 || charIncome.dailyIncome > 0 || excludedByCycle.daily > 0
  const showMonthly =
    groups.monthly.length > 0 || charIncome.monthlyIncome > 0 || excludedByCycle.monthly > 0
  const hasAnyCycleRow = showWeekly || showDaily || showMonthly

  return (
    <div className="flex w-[clamp(158px,calc(168px_+_(100%_-_714px)_*_0.15),300px)] 3xl:w-[158px] shrink-0 self-stretch flex-col justify-center border-l border-gray-200/75 px-2 dark:border-gray-700/75">
      <div className="w-full min-w-0">
        <FitIncomeLine
          text={incomeLineText}
          title={`${charIncome.totalIncome.toLocaleString()} / ${expectedIncome.toLocaleString()} 메소`}
          className={`text-right font-semibold leading-tight tracking-tight tabular-nums transition-colors ${
            isAllCleared
              ? 'text-amber-500 dark:text-amber-300'
              : isWeeklyCleared
                ? 'text-emerald-500 dark:text-emerald-400'
                : 'text-slate-700 dark:text-slate-200'
          }`}
        >
          {totalIncomeText}
          <span className="mx-0.5 font-normal text-gray-300 dark:text-gray-600">/</span>
          <span className="font-semibold text-gray-400">{expectedIncomeText}</span>
        </FitIncomeLine>
        {charIncome.excludedByWorldLimit > 0 && (
          <p
            className="mt-0.5 truncate whitespace-nowrap text-right text-[9.5px] font-medium leading-tight text-orange-500 dark:text-orange-300"
            title={`주간 판매 한도 ${WORLD_CRYSTAL_LIMIT}개 초과 · ${formatMeso(charIncome.excludedByWorldLimit)} 제외`}
          >
            한도 제외 {formatMeso(charIncome.excludedByWorldLimit)}
          </p>
        )}
        {hasAnyCycleRow && (
          <div className="mt-2 space-y-1.5">
            {showWeekly && (
              <CycleProgressRow
                label="주간"
                amount={charIncome.weeklyIncome}
                amountClass="text-violet-500 dark:text-violet-300"
                current={progress.weeklyClearedCount}
                excludedRatio={weeklyExcludedRatio}
                excludedAmount={excludedByCycle.weekly}
                overCharLimitCount={weeklyOverCharLimit}
                total={weeklyTotal}
                incompleteClass="bg-purple-400"
                color={barColors.weekly}
                completeColor={barColors.complete}
              />
            )}
            {showDaily && (
              <CycleProgressRow
                label="일간"
                amount={charIncome.dailyIncome}
                amountClass="text-income-500 dark:text-income-300"
                current={progress.dailyClearedCount}
                excludedRatio={dailyExcludedRatio}
                excludedAmount={excludedByCycle.daily}
                total={groups.daily.length}
                incompleteClass="bg-income-400"
                color={barColors.daily}
                completeColor={barColors.complete}
              />
            )}
            {showMonthly && (
              <CycleProgressRow
                label="월간"
                amount={charIncome.monthlyIncome}
                amountClass="text-amber-500/90 dark:text-yellow-200"
                current={progress.monthlyClearedCount}
                excludedRatio={monthlyExcludedRatio}
                excludedAmount={excludedByCycle.monthly}
                total={groups.monthly.length}
                incompleteClass="bg-yellow-300 dark:bg-yellow-200/90"
                color={barColors.monthly}
                completeColor={barColors.complete}
              />
            )}
          </div>
        )}
      </div>
    </div>
  )
})

const StatProgressBar = React.memo(function StatProgressBar({
  value,
  animate = true,
  className,
  trackClassName = 'bg-black/20',
  heightClass = 'h-3'
}: {
  value: number
  animate?: boolean
  className: string
  trackClassName?: string
  heightClass?: string
}): React.JSX.Element {
  const normalizedValue = Math.min(Math.max(value, 0), 100)
  return (
    <div className={`${heightClass} overflow-hidden rounded-full ${trackClassName}`}>
      <div
        className={`h-full rounded-full transition-[width] duration-500 ease-out ${className} ${animate && normalizedValue > 0 ? 'animate-progress-fill' : ''}`}
        style={
          {
            width: `${normalizedValue}%`,
            '--target-width': `${normalizedValue}%`
          } as ProgressBarStyle
        }
      />
    </div>
  )
})

const GoalProgressBar = React.memo(function GoalProgressBar({
  progressRatio
}: {
  progressRatio: number
}): React.JSX.Element {
  const normalizedProgress = Math.min(Math.max(progressRatio, 0), 100)

  return (
    <div className="bg-black/25 rounded-full h-3 overflow-hidden">
      <div
        className={`h-full rounded-full bg-white/90 transition-[width] duration-500 ease-out ${normalizedProgress > 0 ? 'animate-progress-fill' : ''}`}
        style={
          {
            width: `${normalizedProgress}%`,
            '--target-width': `${normalizedProgress}%`
          } as ProgressBarStyle
        }
      />
    </div>
  )
})

/**
 * 주간 결정 제한 — 판매 한도 90개는 묶음(메이플 ID, 그 전 주차·모르면 월드) 기준이라 묶음마다 따로 보여 준다.
 * 메이플 ID는 화면에 쓸 수 없어 대표 캐릭터(레벨이 가장 높은 캐릭터)로 부르고(`dknice 외 4`), 묶음의 월드 아이콘을 붙인다.
 * 이름을 누르면 줄마다 이름을 바꿀 수 있다 (설정 crystalLimitNames).
 * 묶음이 하나면 이름 없이 한 줄, 여럿이면 두 칸 격자로 줄여 카드가 너무 길어지지 않게 한다.
 * 월드 보기에서는 한도가 묶음 전체로 차므로 게이지를 이 월드 몫(진하게)과 같은 묶음의 다른 월드 몫(옅게)으로 나눠 칠한다
 */
function CrystalLimitGroupBars({
  groups,
  worldLabel
}: {
  groups: CrystalLimitGroupCount[]
  /** 월드 보기에서 지금 보는 월드 이름 (전체 보기면 없음) */
  worldLabel?: string
}): React.JSX.Element {
  const rows: CrystalLimitGroupCount[] =
    groups.length > 0 ? groups : [{ key: '-', worldNames: [], crystalCount: 0, members: [] }]
  const compact = rows.length > 1
  // 사용자가 붙인 메이플 ID 이름 (없으면 대표 캐릭터 이름)
  const mapleIdNames = useSettingsStore((state) => state.mapleIdNames)
  // 줄마다 붙인 이름 (메이플 ID 이름보다 먼저)
  const limitNames = useSettingsStore((state) => state.crystalLimitNames)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  return (
    <div className={compact ? 'grid grid-cols-2 gap-x-3 gap-y-1.5' : ''}>
      {rows.map((group) => {
        const over = group.crystalCount > WORLD_CRYSTAL_LIMIT
        const excludedCount = group.crystalCount - WORLD_CRYSTAL_LIMIT
        const label = crystalLimitGroupDisplayName(group, mapleIdNames, limitNames) || '캐릭터 없음'
        const members = group.members
          .map((member) => `${member.name} ${member.crystalCount}개`)
          .join(' · ')
        // 월드 보기에서 이 묶음에 다른 월드 결정도 있으면 나눠 칠한다
        const scopedCount = group.scopedCrystalCount
        const otherCount = scopedCount === undefined ? 0 : group.crystalCount - scopedCount
        const split = scopedCount !== undefined && otherCount > 0
        const worldName = worldLabel || '이 월드'
        const scopedPercent = Math.min(100, ((scopedCount ?? 0) / WORLD_CRYSTAL_LIMIT) * 100)
        const otherPercent = Math.min(100 - scopedPercent, (otherCount / WORLD_CRYSTAL_LIMIT) * 100)
        return (
          <div
            key={group.key}
            data-crystal-limit-split={split || undefined}
            title={`${compact ? `${label} ` : ''}주간 결정 판매 한도 ${WORLD_CRYSTAL_LIMIT}개 — 주간 보스는 캐릭터당 ${CHARACTER_CRYSTAL_LIMIT}개까지만 셉니다.${
              split ? `\n${worldName} ${scopedCount} · 다른 월드 ${otherCount}` : ''
            }${members ? `\n${members}` : ''}${
              over
                ? `
${WORLD_CRYSTAL_LIMIT}개를 넘은 ${excludedCount}개는 가격이 낮은 결정부터 수익에서 빠집니다.`
                : ''
            }`}
          >
            {compact && editingKey === group.key ? (
              <CrystalLimitNameForm
                limitKey={group.key}
                name={limitNames[group.key] ?? ''}
                defaultName={crystalLimitGroupDisplayName(group, mapleIdNames)}
                // 저장하는 사이 다른 줄을 열었으면 그 입력란은 닫지 않는다
                onClose={() => setEditingKey((key) => (key === group.key ? null : key))}
              />
            ) : (
              <div
                className={`flex items-center justify-between gap-2 font-semibold mb-1 ${compact ? 'text-[11px]' : 'text-xs'} ${over ? 'text-orange-300' : ''}`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {compact &&
                    group.worldNames
                      .filter((worldName) => worldName)
                      .map((worldName) => (
                        <WorldIcon key={worldName} worldName={worldName} size={13} />
                      ))}
                  {compact ? (
                    <button
                      type="button"
                      data-crystal-limit-name
                      onClick={() => setEditingKey(group.key)}
                      aria-label={`${label} 이름 바꾸기`}
                      className="group flex min-w-0 items-center gap-1 cursor-pointer"
                    >
                      <span className="truncate opacity-90 group-hover:opacity-100">{label}</span>
                      <Pencil
                        size={10}
                        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      />
                    </button>
                  ) : (
                    <span className="truncate opacity-90">주간 결정 제한</span>
                  )}
                </span>
                <span className="shrink-0 tabular-nums">
                  {group.crystalCount} / {WORLD_CRYSTAL_LIMIT}
                  {over &&
                    (compact
                      ? ` · ${excludedCount}개 제외`
                      : ` · 한도 초과 ${excludedCount}개 제외`)}
                </span>
              </div>
            )}
            {split ? (
              <>
                <div className="flex h-3 overflow-hidden rounded-full bg-black/20">
                  <div
                    className={`h-full ${over ? 'bg-orange-300' : 'bg-white/80'}`}
                    style={{ width: `${scopedPercent}%` }}
                  />
                  <div
                    className={`h-full ${over ? 'bg-orange-300/40' : 'bg-white/35'}`}
                    style={{ width: `${otherPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between gap-2 text-[10px] font-medium tabular-nums opacity-80">
                  <span className="truncate">
                    {worldName} {scopedCount}
                  </span>
                  <span className="shrink-0">다른 월드 {otherCount}</span>
                </div>
              </>
            ) : (
              <StatProgressBar
                value={(group.crystalCount / WORLD_CRYSTAL_LIMIT) * 100}
                className={over ? 'bg-orange-300' : 'bg-white/80'}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}

const ExpectedIncomeCard = React.memo(function ExpectedIncomeCard({
  expectedIncome,
  weeklyBossIncome,
  monthlyBossIncome,
  dailyIncome = 0,
  clear,
  crystalLimitGroups,
  worldLabel
}: {
  expectedIncome: number
  weeklyBossIncome: number
  monthlyBossIncome: number
  dailyIncome?: number
  /** 이번 주 보스 현황 — 예상 수익에 들어가는 보스 수(잠긴 월간 보스 제외)를 보여 준다 */
  clear: WeeklyClearProgress
  /** 판매 한도 묶음마다 이번 주 결정 수 — 판매 한도는 묶음당 90개 */
  crystalLimitGroups: CrystalLimitGroupCount[]
  /** 월드 보기에서 지금 보는 월드 (게이지를 이 월드·다른 월드로 나눠 칠한다) */
  worldLabel?: string
}): React.JSX.Element {
  return (
    <div
      className={cx(
        SUMMARY_CARD_GRADIENT.forecast,
        'md:col-span-3 rounded-2xl p-5 text-white shadow-lg shadow-slate-900/15 dark:shadow-black/35'
      )}
    >
      <p className="text-sm opacity-80 mb-1">이번 주 예상 수익 (선택 보스 기준)</p>
      <p className="text-3xl font-extrabold tracking-tight">
        {formatMeso(expectedIncome)}
        <span className="text-sm font-normal text-white/60 tabular-nums ml-2">
          {expectedIncome.toLocaleString()} 메소
        </span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1 sm:gap-1.5">
        <div className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white/10 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap">
          <span className="font-medium text-white/75">주간</span>
          <span className="font-bold text-white">{clear.weekly.total}개</span>
          <span className="text-white/30">|</span>
          <span className="font-semibold text-white/95">{formatMeso(weeklyBossIncome)}</span>
        </div>
        <div
          className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white/10 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap"
          title={`이번 주에 잡을 수 있는 월간 보스 ${clear.monthly.total}개의 수익${clear.monthly.locked > 0 ? ` — 이번 달에 이미 잡아 잠긴 ${clear.monthly.locked}개는 이번 주 수익에서 빠집니다` : ''}`}
        >
          <span className="font-medium text-white/75">월간</span>
          <span className="font-bold text-white">{clear.monthly.total}개</span>
          <span className="text-white/30">|</span>
          <span className="font-semibold text-white/95">{formatMeso(monthlyBossIncome)}</span>
        </div>
        {clear.daily.bosses > 0 && (
          <div
            className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white/10 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap"
            title={`선택한 일간 보스 ${clear.daily.bosses}개를 이번 주 ${DAILY_CLEARS_PER_WEEK}일 동안 매일 잡을 때의 수익 (총 ${clear.daily.total}회)`}
          >
            <span className="font-medium text-white/75">일간</span>
            <span className="font-bold text-white">
              {clear.daily.bosses}개×{DAILY_CLEARS_PER_WEEK}일
            </span>
            <span className="text-white/30">|</span>
            <span className="font-semibold text-white/95">{formatMeso(dailyIncome)}</span>
          </div>
        )}
      </div>
      <div className="mt-3 space-y-2">
        <CrystalLimitGroupBars groups={crystalLimitGroups} worldLabel={worldLabel} />
        <WeeklyCountdown />
      </div>
    </div>
  )
})

/** 목표 카드 넘기기 (목표 자산 → 등록한 스펙업 목표들) — 카드가 하나면 그리지 않는다 */
function GoalCardNav({
  index,
  total,
  onMove
}: {
  index: number
  total: number
  onMove: (step: -1 | 1) => void
}): React.JSX.Element | null {
  if (total <= 1) return null
  const arrow =
    'flex h-6 w-6 items-center justify-center rounded-md bg-white/10 text-white transition hover:bg-white/25 cursor-pointer'
  return (
    <div data-goal-card-nav className="ml-auto flex shrink-0 items-center gap-1.5">
      <button type="button" aria-label="이전 목표" onClick={() => onMove(-1)} className={arrow}>
        <ChevronLeft size={14} />
      </button>
      <span className="min-w-8 text-center text-[11px] font-semibold tabular-nums text-white/80">
        {index + 1} / {total}
      </span>
      <button type="button" aria-label="다음 목표" onClick={() => onMove(1)} className={arrow}>
        <ChevronRight size={14} />
      </button>
    </div>
  )
}

/** 남은 기간 · 평균 속도 줄 (목표 자산·스펙업 목표 카드 공용) */
function GoalPaceRow({
  remainingWeeks,
  averageWeeklyProfit,
  estimatedDate
}: {
  remainingWeeks: number
  averageWeeklyProfit: number
  estimatedDate: Date | null
}): React.JSX.Element | null {
  if (remainingWeeks <= 0) return null
  return (
    <div className="flex w-full items-center justify-between gap-1.5 flex-nowrap">
      <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-[11px] border border-white/15 whitespace-nowrap min-w-0">
        <span className="font-medium text-white/75">남은 기간</span>
        <span className="text-white/30">|</span>
        <span className="font-bold text-white">{remainingWeeks}주</span>
        {averageWeeklyProfit > 0 && estimatedDate && (
          <span className="text-[10px] text-white/60">
            ({estimatedDate.getMonth() + 1}/{estimatedDate.getDate()})
          </span>
        )}
      </div>
      <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-[11px] border border-white/15 whitespace-nowrap shrink-0">
        <span className="font-medium text-white/75">평균 속도</span>
        <span className="text-white/30">|</span>
        <span className="font-semibold text-white">
          주 {formatMeso(Math.max(0, Math.round(averageWeeklyProfit)))}
        </span>
      </div>
    </div>
  )
}

/**
 * 목표 카드 맨 아래 한 줄 — 목표 달성 / 남은 기간·평균 속도 / 안내 중 하나.
 * 무엇이 와도 높이가 같아(두 줄 안내까지) 달성해도 카드 크기가 변하지 않는다
 */
function GoalFooter({
  reached,
  remainingWeeks,
  averageWeeklyProfit,
  estimatedDate,
  note
}: {
  reached: boolean
  remainingWeeks: number
  averageWeeklyProfit: number
  estimatedDate: Date | null
  note?: string | null
}): React.JSX.Element {
  return (
    <div data-goal-footer className="mt-2.5 flex h-8 shrink-0 items-center">
      {reached ? (
        <p className="w-full text-center text-sm font-semibold opacity-90">🎉 목표 달성! 🎉</p>
      ) : remainingWeeks > 0 ? (
        <GoalPaceRow
          remainingWeeks={remainingWeeks}
          averageWeeklyProfit={averageWeeklyProfit}
          estimatedDate={estimatedDate}
        />
      ) : note ? (
        <p className="line-clamp-2 text-xs leading-4 text-white/75">{note}</p>
      ) : null}
    </div>
  )
}

/**
 * 노트에서 대시보드 목표로 등록한 스펙업 목표 — 등록한 뒤 모은 수익(보스·드롭·가계부 수입, 지출은 빼지 않음)으로
 * 예상 비용까지의 진행도
 */
const SpecGoalCard = React.memo(function SpecGoalCard({
  goal,
  worldName,
  metrics,
  nav,
  onComplete
}: {
  goal: SpecGoalItem
  /** 목표 캐릭터의 월드 (공통 목표이거나 모르면 빈 문자열) */
  worldName: string
  metrics: GoalProgressMetrics
  nav?: React.ReactNode
  /** 100% 모았을 때 [목표 완료] — 노트에서 완료로 표시하고 대시보드에서 빠진다 */
  onComplete?: (goal: SpecGoalItem) => void
}): React.JSX.Element {
  const cost = goal.estimatedCost ?? 0
  const reached = cost > 0 && metrics.trackedAsset >= cost
  const registered = goal.dashboardGoalAt ? new Date(goal.dashboardGoalAt) : null
  return (
    // 배경은 목표 카드 칸이 고정으로 깐다 (넘길 때 내용만 밀린다)
    <div data-spec-goal-card={goal.id} className="h-full flex flex-col p-5 text-white">
      {/* 목표 자산 카드와 줄 구성을 같게(머리 · 금액 · 칩 · 진행도) 두어 그래프 위치가 같다 */}
      <div className="flex items-center gap-2 mb-1 min-w-0">
        <Target size={16} className="shrink-0" />
        <p className="min-w-0 truncate text-sm opacity-80" title={goal.title}>
          {goal.title}
        </p>
        {nav}
      </div>
      <div className="flex items-center gap-2">
        <p className="shrink-0 text-3xl font-extrabold tracking-tight">{formatMeso(cost)}</p>
        <span
          title={formatCharacterLabel(goal.characterName, worldName)}
          className="ml-auto inline-flex min-w-0 items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 text-[11px] font-semibold"
        >
          {worldName && (
            <>
              <WorldIcon worldName={worldName} size={11} className="shrink-0" />
              <span className="shrink-0 opacity-75">{worldName}</span>
              <span aria-hidden className="h-2.5 w-px shrink-0 bg-current opacity-40" />
            </>
          )}
          <span className="truncate">{goal.characterName}</span>
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-1 sm:gap-1.5">
        <div className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap">
          <span className="font-medium text-white/75">등록</span>
          <span className="font-semibold text-white/95">
            {registered ? `${registered.getMonth() + 1}/${registered.getDate()}` : '-'}
          </span>
        </div>
        <div className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] sm:text-xs border border-white/20 whitespace-nowrap">
          <span className="font-medium text-white/80">모은 수익</span>
          <span className="font-bold text-white">{formatMeso(metrics.trackedAsset)}</span>
        </div>
        {reached ? (
          // 다 모으면 남음 자리에 완료 버튼 (목표 자산 카드의 [목표 설정]과 같은 자리·모양)
          onComplete && (
            <button
              type="button"
              data-spec-goal-complete
              onClick={() => onComplete(goal)}
              className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-[11px] sm:text-xs font-bold text-white whitespace-nowrap transition cursor-pointer hover:bg-white/20"
            >
              <Check size={12} />
              목표 완료
            </button>
          )
        ) : (
          <div className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap">
            <span className="font-medium text-white/75">남음</span>
            <span className="font-semibold text-white/95">
              {formatMeso(metrics.remainingAsset)}
            </span>
          </div>
        )}
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-xs font-semibold mb-1">
          <span className="opacity-90">진행도</span>
          <span>{formatAchievementPercent(metrics.progressRatio)}</span>
        </div>
        <GoalProgressBar progressRatio={metrics.progressRatio} />
      </div>
      <GoalFooter
        reached={reached}
        remainingWeeks={metrics.remainingWeeks}
        averageWeeklyProfit={metrics.averageWeeklyProfit}
        estimatedDate={metrics.estimatedDate}
      />
    </div>
  )
})

/** 목표 카드 넘기기 한 번 — from에서 to로, dir 1은 ▶(다음)·-1은 ◀(이전) */
interface GoalSlide {
  from: number
  to: number
  dir: 1 | -1
  id: number
}

/** 목표 카드 한 장의 자리 — 모든 카드를 같은 칸에 겹치고 지금 카드가 아니면 숨긴다(자리는 차지) */
function GoalCardSlot({
  index,
  activeIndex,
  slide,
  onSlideEnd,
  children
}: {
  index: number
  activeIndex: number
  slide: GoalSlide | null
  onSlideEnd: (slideId: number) => void
  children: React.ReactNode
}): React.JSX.Element {
  const active = index === activeIndex
  // 넘기는 동안 나가는 카드도 보이게 둔다 (끝나면 숨긴다)
  const leaving = !active && slide !== null && slide.from === index && slide.to === activeIndex
  const entering = active && slide !== null && slide.to === index && slide.from !== index
  const direction = slide?.dir === -1 ? 'prev' : 'next'
  return (
    <div
      data-goal-card-slot={active ? 'active' : leaving ? 'leaving' : 'hidden'}
      aria-hidden={!active}
      inert={!active}
      // relative — 칸에 깐 배경(absolute) 위에 그린다
      className={cx('relative col-start-1 row-start-1 min-w-0', !active && !leaving && 'invisible')}
    >
      <div
        className={cx(
          'h-full',
          entering && `animate-goal-in-${direction}`,
          leaving && `animate-goal-out-${direction}`
        )}
        onAnimationEnd={(event) => {
          // 카드 안 진행도 막대 등의 애니메이션 끝과 이전 슬라이드 종료는 거른다
          if (leaving && slide && event.target === event.currentTarget) onSlideEnd(slide.id)
        }}
      >
        {children}
      </div>
    </div>
  )
}

/** 등록한 스펙업 목표가 없을 때의 두 번째 칸 — 노트의 스펙업 목표로 보낸다 */
function EmptySpecGoalCard({
  nav,
  onOpenSpecGoals
}: {
  nav?: React.ReactNode
  onOpenSpecGoals?: () => void
}): React.JSX.Element {
  return (
    <div data-spec-goal-card="empty" className="h-full flex flex-col p-5 text-white">
      <div className="flex items-center gap-2 mb-2">
        <Target size={16} />
        <p className="text-sm text-[#A0A0A0]">스펙업 목표</p>
        {nav}
      </div>
      <p className="text-base font-semibold text-white">등록한 스펙업 목표 없음</p>
      {onOpenSpecGoals && (
        <div className="mt-auto pt-4">
          <button
            type="button"
            onClick={onOpenSpecGoals}
            className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white transition cursor-pointer hover:bg-white/20"
          >
            <Target size={12} />
            등록하러 가기
          </button>
        </div>
      )}
    </div>
  )
}

const GoalAssetCard = React.memo(function GoalAssetCard({
  goalAsset,
  goalStartAsset,
  trackedAsset,
  remainingAsset,
  progressRatio,
  progressBoostIfAllDone = 0,
  remainingWeeks,
  averageWeeklyProfit,
  estimatedDate,
  onOpenSettings,
  onAdjustTrackedAsset,
  nav
}: {
  goalAsset: number
  goalStartAsset: number
  trackedAsset: number
  remainingAsset: number
  progressRatio: number
  progressBoostIfAllDone?: number
  remainingWeeks: number
  averageWeeklyProfit: number
  estimatedDate: Date | null
  /** 설정의 목표 자산 탭을 연다 */
  onOpenSettings?: () => void
  /** [현재]를 눌러 넣은 실제 보유 메소로 현재 금액을 맞춘다 */
  onAdjustTrackedAsset?: (actual: number) => Promise<void>
  /** 등록한 스펙업 목표로 넘기는 화살표 */
  nav?: React.ReactNode
}): React.JSX.Element {
  // [현재]를 누르면 칩 줄이 보유 메소 입력란으로 바뀐다 (칸이 잘려 있어 떠 있는 창 대신 그 자리에서)
  const [adjusting, setAdjusting] = useState(false)
  const [adjustInput, setAdjustInput] = useState('')
  const [adjustSaving, setAdjustSaving] = useState(false)
  const adjustValue = parseMesoInputOrNaN(adjustInput)
  const startAdjust = (): void => {
    setAdjustInput(Math.round(Math.max(trackedAsset, 0)).toLocaleString('ko-KR'))
    setAdjusting(true)
  }
  const submitAdjust = (event: React.FormEvent): void => {
    event.preventDefault()
    if (!onAdjustTrackedAsset || adjustSaving || Number.isNaN(adjustValue)) return
    // 같은 금액이면 저장하지 않고 닫는다
    if (adjustValue === Math.round(trackedAsset)) {
      setAdjusting(false)
      return
    }
    setAdjustSaving(true)
    onAdjustTrackedAsset(adjustValue)
      .then(() => setAdjusting(false))
      .catch(reportPersistError)
      .finally(() => setAdjustSaving(false))
  }
  // 현재 자산이 목표에 닿으면 남은 금액(0)을 숨기고 새 목표를 정하는 버튼을 보여 준다
  const goalReached = goalAsset > 0 && trackedAsset >= goalAsset
  if (goalAsset <= 0) {
    return (
      <div className="h-full p-5 text-white">
        <div className="flex items-center gap-2 mb-2">
          <Target size={16} />
          <p className="text-sm text-[#A0A0A0]">목표 자산</p>
          {nav}
        </div>
        <p className="text-base font-semibold text-white">목표 자산 미설정</p>
        <p className="text-xs text-[#A0A0A0] mt-2">
          설정 페이지에서 목표/현재 자산을 입력하면 예상 달성 기간과 진행도를 확인할 수 있습니다.
        </p>
      </div>
    )
  }

  return (
    // 배경은 목표 카드 칸이 고정으로 깐다 (넘길 때 내용만 밀린다)
    <div className="h-full flex flex-col p-5 text-white">
      <div className="flex items-center gap-2 mb-1">
        <Target size={16} />
        <p className="text-sm opacity-80">목표 자산</p>
        {nav}
      </div>
      <p className="text-3xl font-extrabold tracking-tight">{formatMeso(goalAsset)}</p>
      {adjusting ? (
        <form
          data-goal-asset-adjust
          onSubmit={submitAdjust}
          className="mt-3 flex items-center gap-1 sm:gap-1.5"
        >
          <div className="relative min-w-0 flex-1">
            <input
              autoFocus
              type="text"
              inputMode="numeric"
              aria-label="보유 메소"
              placeholder="보유 메소"
              value={adjustInput}
              onChange={(event) => setAdjustInput(formatMesoInput(event.target.value))}
              onFocus={(event) => event.currentTarget.select()}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setAdjusting(false)
              }}
              className="w-full rounded-lg border border-white/25 bg-white/15 px-2 py-1 text-[11px] sm:text-xs font-bold text-white placeholder:text-white/50 outline-none! focus:border-white/60"
            />
            <KoreanAmountHint
              value={adjustInput}
              className="leading-none !text-white/70 dark:!text-white/70"
            />
          </div>
          <button
            type="submit"
            disabled={adjustSaving || Number.isNaN(adjustValue)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/20 px-2 py-1 text-[11px] sm:text-xs font-bold text-white whitespace-nowrap transition cursor-pointer hover:bg-white/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check size={12} />
            저장
          </button>
          <button
            type="button"
            aria-label="취소"
            onClick={() => setAdjusting(false)}
            className="inline-flex items-center rounded-lg border border-white/15 bg-white/10 p-1 text-white/80 transition cursor-pointer hover:bg-white/20"
          >
            <X size={14} />
          </button>
        </form>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-1 sm:gap-1.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap">
            <span className="font-medium text-white/75">시작</span>
            <span className="font-semibold text-white/95">{formatMeso(goalStartAsset)}</span>
          </div>
          {onAdjustTrackedAsset ? (
            <button
              type="button"
              data-goal-asset-current
              onClick={startAdjust}
              title="보유 메소로 보정"
              className="group inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] sm:text-xs border border-white/20 whitespace-nowrap transition cursor-pointer hover:bg-white/25"
            >
              <span className="font-medium text-white/80">현재</span>
              <span className="font-bold text-white">{formatMeso(trackedAsset)}</span>
              <Pencil size={10} className="text-white/60 group-hover:text-white" />
            </button>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] sm:text-xs border border-white/20 whitespace-nowrap">
              <span className="font-medium text-white/80">현재</span>
              <span className="font-bold text-white">{formatMeso(trackedAsset)}</span>
            </div>
          )}
          {goalReached ? (
            // 목표를 달성하면 남음 자리에 새 목표를 정하는 버튼을 둔다
            onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title="설정의 목표 자산 탭에서 새 목표를 정합니다"
                className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-[11px] sm:text-xs font-bold text-white whitespace-nowrap transition cursor-pointer hover:bg-white/20"
              >
                <Target size={12} />
                목표 설정
              </button>
            )
          ) : (
            <div className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap">
              <span className="font-medium text-white/75">남음</span>
              <span className="font-semibold text-white/95">{formatMeso(remainingAsset)}</span>
            </div>
          )}
        </div>
      )}

      <div className="mt-3">
        <div className="flex justify-between text-xs font-semibold mb-1">
          <span className="opacity-90">진행도</span>
          <span>
            {formatAchievementPercent(progressRatio)}
            {progressBoostIfAllDone > 0 && (
              <span
                className="text-[11px] font-normal text-white/80 ml-1.5"
                title="이번 주 등록된 모든 보스를 처치할 경우 추가 상승 예상치"
              >
                (숙제 완료 시 +{progressBoostIfAllDone.toFixed(1)}%)
              </span>
            )}
          </span>
        </div>
        <GoalProgressBar progressRatio={progressRatio} />
      </div>
      <GoalFooter
        reached={goalReached}
        remainingWeeks={remainingWeeks}
        averageWeeklyProfit={averageWeeklyProfit}
        estimatedDate={estimatedDate}
        note={
          averageWeeklyProfit <= 0 && remainingAsset > 0
            ? '목표 시작 이후 가계부 순이익 기록이 쌓이면 예상 기간을 계산합니다.'
            : null
        }
      />
    </div>
  )
})

const RealizedIncomeCard = React.memo(function RealizedIncomeCard({
  clearedIncome,
  clearedWeeklyBossIncome,
  clearedMonthlyBossIncome,
  clearedDailyIncome = 0,
  expectedIncome,
  expectedWeeklyBossIncome = 0,
  expectedMonthlyBossIncome = 0,
  expectedDailyIncome = 0,
  clear,
  onExportImage,
  exportingImage
}: {
  clearedIncome: number
  clearedWeeklyBossIncome: number
  clearedMonthlyBossIncome: number
  clearedDailyIncome?: number
  expectedIncome: number
  expectedWeeklyBossIncome?: number
  expectedMonthlyBossIncome?: number
  expectedDailyIncome?: number
  /** 이번 주 보스 클리어 현황 (실현 수익과 같은 이번 주 처치 기준) */
  clear: WeeklyClearProgress
  /** 이번 주 수익 이미지 저장 */
  onExportImage: () => void
  exportingImage: boolean
}): React.JSX.Element {
  const incomeProgress = expectedIncome > 0 ? (clearedIncome / expectedIncome) * 100 : 0
  const weeklyIncomeProgress =
    expectedWeeklyBossIncome > 0 ? (clearedWeeklyBossIncome / expectedWeeklyBossIncome) * 100 : 0
  const monthlyIncomeProgress =
    expectedMonthlyBossIncome > 0 ? (clearedMonthlyBossIncome / expectedMonthlyBossIncome) * 100 : 0
  const dailyIncomeProgress =
    expectedDailyIncome > 0 ? (clearedDailyIncome / expectedDailyIncome) * 100 : 0
  const clearBar = getClearBarState(clear, clearedIncome, expectedIncome)
  const clearProgress = clearBar.ratio * 100
  const ratio = (count: ClearCount): number =>
    count.total > 0 ? (count.done / count.total) * 100 : 0
  const clearBreakdownTitle = `주간 보스 ${clear.weekly.done}/${clear.weekly.total}개 · 월간 보스 ${clear.monthly.done}/${clear.monthly.total}개 · 일간 보스 ${clear.daily.done}/${clear.daily.total}회 (일간 보스는 하루 한 번씩, 보스마다 ${DAILY_CLEARS_PER_WEEK}일을 따로 셉니다)`

  return (
    <div
      className={cx(
        SUMMARY_CARD_GRADIENT.realized,
        'md:col-span-3 rounded-2xl p-5 text-white shadow-lg shadow-slate-900/15 dark:shadow-black/35'
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-sm opacity-80">이번 주 실현 수익 (클리어 보스 기준)</p>
        <button
          type="button"
          onClick={onExportImage}
          disabled={exportingImage}
          title="이번 주 수익을 이미지로 저장"
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white transition cursor-pointer hover:bg-white/20 disabled:opacity-50"
        >
          <ImageDown size={13} />
          {exportingImage ? '저장 중...' : '이미지로 저장'}
        </button>
      </div>
      <p className="text-3xl font-extrabold tracking-tight text-[#FFFFFF]">
        {formatMeso(clearedIncome)}
        <span className="text-sm font-normal text-white/60 tabular-nums ml-2">
          {clearedIncome.toLocaleString()} 메소
        </span>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-1 sm:gap-1.5">
        <div className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white/10 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap">
          <span className="font-medium text-white/75">주간</span>
          <span className="font-bold text-white">
            {clear.weekly.done}/{clear.weekly.total}
          </span>
          <span className="text-white/30">|</span>
          <span className="font-semibold text-white/95">{formatMeso(clearedWeeklyBossIncome)}</span>
        </div>
        <div
          className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white/10 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap"
          title={`이번 주에 잡은 월간 보스 / 이번 주에 잡을 수 있는 월간 보스${clear.monthly.locked > 0 ? ` (이번 달에 이미 잡아 잠긴 ${clear.monthly.locked}개는 빠집니다)` : ''}`}
        >
          <span className="font-medium text-white/75">월간</span>
          <span className="font-bold text-white">
            {/* 남은 월간 보스가 없으면 0/0 대신 완료로 표시한다 */}
            {clear.monthly.total === 0 ? '완료' : `${clear.monthly.done}/${clear.monthly.total}`}
          </span>
          <span className="text-white/30">|</span>
          <span className="font-semibold text-white/95">
            {formatMeso(clearedMonthlyBossIncome)}
          </span>
        </div>
        {clear.daily.bosses > 0 && (
          <div
            className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-white/10 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[11px] sm:text-xs border border-white/15 whitespace-nowrap"
            title={`이번 주 일간 보스 처치 횟수 / 최대 횟수 (일간 보스 ${clear.daily.bosses}개 × ${DAILY_CLEARS_PER_WEEK}일)`}
          >
            <span className="font-medium text-white/75">일간</span>
            <span className="font-bold text-white">
              {clear.daily.done}/{clear.daily.total}회
            </span>
            <span className="text-white/30">|</span>
            <span className="font-semibold text-white/95">{formatMeso(clearedDailyIncome)}</span>
          </div>
        )}
      </div>
      <div className="mt-3 space-y-2.5">
        <div>
          <div
            className="flex justify-between text-xs font-semibold mb-1"
            title={clearBreakdownTitle}
          >
            <span className="opacity-90">이번 주 보스 클리어</span>
            <span>
              {clearBar.incomeComplete && clear.done < clear.total ? (
                <span
                  title={`실현 수익이 예상 수익에 도달했습니다. 남은 ${clear.total - clear.done}개(회)를 더 잡아도 이번 주 수익은 늘지 않습니다 (결정 판매 한도 등).`}
                >
                  완료{' '}
                  <span className="font-medium text-white/80">
                    ({clear.done}/{clear.total})
                  </span>
                </span>
              ) : (
                `${clear.done} / ${clear.total}`
              )}
              {clear.monthly.locked > 0 && (
                <span
                  className="ml-1.5 font-medium text-white/80"
                  title={`이번 달에 이미 처치해 잠긴 월간 보스 ${clear.monthly.locked}개 (이번 주 클리어·수익에서 빠집니다)`}
                >
                  • 잠금 {clear.monthly.locked}
                </span>
              )}
            </span>
          </div>
          <StatProgressBar value={clearProgress} className="bg-white/80" />

          {/* 보스 클리어 바 아래 주간 / 월간 / 일간 3등분 서브 바 — 종류마다 이번 주에 몇 개(회) 잡았는지 */}
          <div className="grid grid-cols-3 gap-1.5 mt-1.5" title={clearBreakdownTitle}>
            {(
              [
                ['주간', clear.weekly, '개'],
                ['월간', clear.monthly, '개'],
                ['일간', clear.daily, '회']
              ] as const
            ).map(([label, count, unit]) => (
              <div key={label} className="space-y-0.5">
                <StatProgressBar
                  value={ratio(count)}
                  animate={count.done > 0}
                  className="bg-white/40"
                  trackClassName="bg-black/15"
                  heightClass="h-1"
                />
                <div className="flex justify-between text-[10px] text-white/60 px-0.5">
                  <span>{label}</span>
                  <span className="font-medium text-white/80 tabular-nums">
                    {count.total > 0 ? `${count.done}/${count.total}${unit}` : '-'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="flex justify-between text-xs font-semibold mb-1">
            <span className="opacity-90">수익 달성률</span>
            <span>{expectedIncome > 0 ? formatAchievementPercent(incomeProgress) : '0.0%'}</span>
          </div>
          <StatProgressBar
            value={incomeProgress}
            animate={expectedIncome > 0 && clearedIncome > 0}
            className="bg-white/80"
          />

          {/* 수익 달성률 프로그레스바 바로 아래에 밀착된 주간 / 월간 / 일간 3등분 서브 바 (중립 톤) */}
          <div className="grid grid-cols-3 gap-1.5 mt-1.5">
            <div className="space-y-0.5">
              <StatProgressBar
                value={weeklyIncomeProgress}
                animate={expectedWeeklyBossIncome > 0 && clearedWeeklyBossIncome > 0}
                className="bg-white/40"
                trackClassName="bg-black/15"
                heightClass="h-1"
              />
              <div className="flex justify-between text-[10px] text-white/60 px-0.5">
                <span>주간</span>
                <span className="font-medium text-white/80">
                  {expectedWeeklyBossIncome > 0
                    ? formatAchievementPercent(weeklyIncomeProgress)
                    : '-'}
                </span>
              </div>
            </div>
            <div className="space-y-0.5">
              <StatProgressBar
                value={monthlyIncomeProgress}
                animate={expectedMonthlyBossIncome > 0 && clearedMonthlyBossIncome > 0}
                className="bg-white/40"
                trackClassName="bg-black/15"
                heightClass="h-1"
              />
              <div className="flex justify-between text-[10px] text-white/60 px-0.5">
                <span>월간</span>
                <span className="font-medium text-white/80">
                  {expectedMonthlyBossIncome > 0
                    ? formatAchievementPercent(monthlyIncomeProgress)
                    : '-'}
                </span>
              </div>
            </div>
            <div className="space-y-0.5">
              <StatProgressBar
                value={dailyIncomeProgress}
                animate={expectedDailyIncome > 0 && clearedDailyIncome > 0}
                className="bg-white/40"
                trackClassName="bg-black/15"
                heightClass="h-1"
              />
              <div className="flex justify-between text-[10px] text-white/60 px-0.5">
                <span>일간</span>
                <span className="font-medium text-white/80">
                  {expectedDailyIncome > 0 ? formatAchievementPercent(dailyIncomeProgress) : '-'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
})

const CharacterCard = React.memo(function CharacterCard({
  character,
  index,
  onMoveUp,
  onMoveDown,
  isFirst,
  isLast,
  expectedIncome,
  expectedLimitExcludedBossKeys
}: {
  character: Character
  index: number
  onMoveUp: (index: number) => void
  onMoveDown: (index: number) => void
  isFirst: boolean
  isLast: boolean
  /** 판매 한도 적용 후 이 캐릭터의 예상 수익 */
  expectedIncome: number
  /**
   * 선택한 보스를 다 잡으면 판매 한도로 결정이 빠지는 보스 (줄바꿈으로 이은 bossKey — memo가 깨지지 않게 문자열로 받는다)
   */
  expectedLimitExcludedBossKeys?: string
}): React.JSX.Element {
  const {
    removeCharacter,
    toggleClear,
    setAllCleared,
    setResetTypeCleared,
    setBossTrackingMode,
    syncCharacterScheduler
  } = useCharacterStore(
    useShallow((state) => ({
      removeCharacter: state.removeCharacter,
      toggleClear: state.toggleClear,
      setAllCleared: state.setAllCleared,
      setResetTypeCleared: state.setResetTypeCleared,
      setBossTrackingMode: state.setBossTrackingMode,
      syncCharacterScheduler: state.syncCharacterScheduler
    }))
  )
  const income = useIncomeStore((state) => state.income)
  const cycleBarColors = useSettingsStore((state) => state.cycleBarColors)
  const [expanded, setExpanded] = useState(false)
  const [showConfig, setShowConfig] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const syncSpin = useRefreshSpin(isSyncing)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [showManualConfirm, setShowManualConfirm] = useState(false)

  const isAutoMode = character.bossMode === 'auto'
  const charIncome = income?.characters.find((c) => c.characterId === character.id)
  // 판매 한도로 결정이 빠지는 보스 — 잡은 보스는 이번 주 실현 수익, 아직 안 잡은 보스는 예상 수익 기준
  const realizedLimitExcluded = charIncome?.limitExcludedBossKeys
  const limitExcluded = useMemo<LimitExcludedBosses>(
    () => ({
      cleared: new Set(realizedLimitExcluded ?? []),
      pending: new Set(
        expectedLimitExcludedBossKeys ? expectedLimitExcludedBossKeys.split('\n') : []
      )
    }),
    [realizedLimitExcluded, expectedLimitExcludedBossKeys]
  )
  const warning = getCharacterCrystalWarning(character, BOSS_MAP)
  const groups = getCharacterBossGroups(character)
  const progress = getCharacterClearProgress(character, groups)

  async function handleToggleMode(e: React.MouseEvent): Promise<void> {
    e.stopPropagation()
    // 자동 → 수동은 바뀌는 것을 먼저 보여 주고 [수동으로 전환]을 누르면 바꾼다
    if (isAutoMode) {
      setShowManualConfirm(true)
      return
    }
    await switchMode('auto')
  }

  async function switchMode(targetMode: 'manual' | 'auto'): Promise<void> {
    setIsSyncing(true)
    setSyncMessage(null)
    try {
      const res = await setBossTrackingMode(character.id, targetMode)
      if (!res.success && res.error) {
        setSyncMessage(res.error)
        setTimeout(() => setSyncMessage(null), 3000)
      }
    } finally {
      setIsSyncing(false)
    }
  }

  async function handleSyncScheduler(e: React.MouseEvent): Promise<void> {
    e.stopPropagation()
    if (isSyncing) return
    setIsSyncing(true)
    setSyncMessage(null)
    try {
      const res = await syncCharacterScheduler(character.id)
      if (!res.success && res.error) {
        setSyncMessage(res.error)
        setTimeout(() => setSyncMessage(null), 3000)
      } else {
        setSyncMessage('동기화 완료')
        setTimeout(() => setSyncMessage(null), 2000)
      }
    } finally {
      setIsSyncing(false)
    }
  }

  return (
    <>
      <div
        className={`@container rounded-2xl bg-white dark:bg-gray-800 overflow-hidden transition ${
          progress.isAllCleared
            ? 'border-2 border-amber-400 dark:border-amber-500/70 shadow-[0_0_20px_rgba(217,119,6,0.35)] dark:shadow-[0_0_20px_rgba(217,119,6,0.25)]'
            : progress.isWeeklyCleared
              ? 'border-2 border-emerald-400 dark:border-emerald-500/70 shadow-[0_0_18px_rgba(16,185,129,0.22)] dark:shadow-[0_0_18px_rgba(16,185,129,0.16)]'
              : 'border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md hover:border-gray-300 dark:hover:border-gray-600'
        }`}
      >
        <div
          className="flex items-stretch cursor-pointer select-none hover:bg-gray-50/50 dark:hover:bg-gray-700/30 transition"
          onClick={() => setExpanded((v) => !v)}
        >
          <div className="w-[120px] min-h-[92px] bg-gray-50 dark:bg-gray-700 flex-shrink-0 flex flex-col self-stretch border-r border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="flex-1 min-h-0 flex items-center justify-center relative overflow-hidden">
              {character.avatarUrl ? (
                <CharacterImage
                  src={character.avatarUrl}
                  alt={character.name}
                  className="w-full h-full object-contain scale-[2.2] origin-center translate-y-0.5"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-300 dark:text-gray-600 text-3xl">
                  👤
                </div>
              )}
            </div>
            <div className="min-h-[64px] px-2 py-1.5 bg-white/70 dark:bg-gray-800/75 border-t border-gray-200/80 dark:border-gray-700 flex flex-col items-center justify-center">
              <p className="font-bold text-[15px] leading-tight text-center text-gray-900 dark:text-gray-100 truncate">
                {character.name}
              </p>
              <FitLine
                text={`${character.worldName ?? '서버 미확인'} · ${character.className ?? '직업 미확인'}`}
                className="mt-1 text-center font-medium text-gray-500 dark:text-gray-300"
              >
                {character.worldName && (
                  <WorldIcon
                    worldName={character.worldName}
                    size={12}
                    className="mr-0.5 inline-block align-[-2px]"
                  />
                )}
                {character.worldName ?? '서버 미확인'} · {character.className ?? '직업 미확인'}
              </FitLine>
              <p className="mt-0.5 text-[10px] font-medium text-blue-600 dark:text-blue-300">
                {character.level ? `Lv.${character.level}` : 'Lv.-'}
              </p>
            </div>
          </div>
          {/* 카드 폭(cqw)에 맞춰 좌우 여백이 살짝 넓어진다 */}
          <div className="flex flex-col justify-between pl-[clamp(10px,calc(10px_+_(100cqw_-_860px)_*_0.016),24px)] pr-[clamp(12px,calc(12px_+_(100cqw_-_860px)_*_0.014),24px)] pt-1.5 pb-2.5 flex-1 min-w-0 self-stretch">
            <div className="flex flex-1 items-center gap-2 min-w-0">
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1.5 flex-wrap min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ModeSwitch auto={isAutoMode} onToggle={handleToggleMode} size="sm" />
                    {syncMessage && (
                      <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 animate-fade-in">
                        {syncMessage}
                      </span>
                    )}
                    {warning.over && (
                      <span className="flex items-center gap-0.5 text-xs text-orange-600 bg-orange-50 dark:bg-orange-900/30 px-1.5 py-0.5 rounded-full">
                        <AlertTriangle size={11} />
                        결정 {warning.count}/{CHARACTER_CRYSTAL_LIMIT}
                      </span>
                    )}
                  </div>
                  <div className="p-1 rounded-lg text-gray-400 shrink-0">
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </div>
                </div>
                {character.bosses.length > 0 && (
                  <div className="flex items-start gap-2 mt-0.5">
                    {/* 보스 영역 폭(cqw)에 맞춰 라벨·아이콘 간격·여백이 살짝 넓어진다 (아이콘 크기는 그대로) */}
                    <div className="@container flex-1 min-w-0 space-y-1.5">
                      <BossEntryRow
                        label="주간"
                        entries={groups.weekly}
                        characterId={character.id}
                        onToggle={toggleClear}
                        limitExcluded={limitExcluded}
                        isAutoMode={isAutoMode}
                      />
                      <BossEntryRow
                        label="일간"
                        entries={groups.daily}
                        characterId={character.id}
                        onToggle={toggleClear}
                        limitExcluded={limitExcluded}
                        isAutoMode={isAutoMode}
                      />
                      {(groups.monthly.length > 0 || groups.seasonal.length > 0) && (
                        <div className="flex flex-wrap items-center gap-x-[clamp(12px,calc(12px_+_(100cqw_-_540px)_*_0.02),28px)] gap-y-1.5">
                          <BossEntryRow
                            label="월간"
                            entries={groups.monthly}
                            characterId={character.id}
                            onToggle={toggleClear}
                            limitExcluded={limitExcluded}
                            isAutoMode={isAutoMode}
                          />
                          <BossEntryRow
                            label="시즌"
                            entries={groups.seasonal}
                            characterId={character.id}
                            onToggle={toggleClear}
                            limitExcluded={limitExcluded}
                            isAutoMode={isAutoMode}
                          />
                        </div>
                      )}
                    </div>
                    <CharacterIncomePanel
                      isWeeklyCleared={progress.isWeeklyCleared}
                      isAllCleared={progress.isAllCleared}
                      charIncome={charIncome}
                      expectedIncome={expectedIncome}
                      groups={groups}
                      progress={progress}
                      barColors={cycleBarColors}
                    />
                  </div>
                )}
              </div>
            </div>
            {/* 액션 바 */}
            <div
              className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-gray-100 dark:border-gray-700"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1.5">
                {isAutoMode ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSyncScheduler}
                      disabled={syncSpin.spinning}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition flex items-center gap-1.5"
                    >
                      <RefreshSpinIcon size={11} spin={syncSpin} />
                      <span>스케줄러 동기화</span>
                    </button>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      {character.lastSchedulerSyncedAt
                        ? `최근 동기화: ${new Date(character.lastSchedulerSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : '인게임 스케줄러 자동 연동'}
                    </span>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setResetTypeCleared(character.id, 'weekly', true)
                      }}
                      className="px-2 py-1 rounded-lg text-xs font-medium text-emerald-600 hover:bg-emerald-50 border border-emerald-200 hover:border-emerald-400 transition"
                    >
                      주간 완료
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setAllCleared(character.id, true)
                      }}
                      className="px-2 py-1 rounded-lg text-xs font-medium text-emerald-600 hover:bg-emerald-50 border border-emerald-200 hover:border-emerald-400 transition"
                    >
                      전체 완료
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setAllCleared(character.id, false)
                      }}
                      className="px-2 py-1 rounded-lg text-xs font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500 transition"
                    >
                      전체 취소
                    </button>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowConfig(true)
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-gray-400 dark:text-gray-500 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition"
                  title="보스 설정"
                >
                  <Settings size={13} />
                  <span>보스 설정</span>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowDeleteConfirm(true)
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-gray-400 dark:text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                  title="캐릭터 삭제"
                >
                  <Trash2 size={13} />
                  <span>삭제</span>
                </button>
                <div className="flex items-center gap-0.5 ml-0.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onMoveUp(index)
                    }}
                    disabled={isFirst}
                    className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-xs text-gray-400 dark:text-gray-500 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition disabled:opacity-20 disabled:cursor-not-allowed"
                    title="위로"
                  >
                    <ChevronUp size={13} />
                    <span>위로</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onMoveDown(index)
                    }}
                    disabled={isLast}
                    className="flex items-center gap-0.5 px-1.5 py-1 rounded-lg text-xs text-gray-400 dark:text-gray-500 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition disabled:opacity-20 disabled:cursor-not-allowed"
                    title="아래로"
                  >
                    <ChevronDown size={13} />
                    <span>아래로</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <Collapsible open={expanded}>
          <div className="px-4 pb-4 border-t border-gray-100 dark:border-gray-700 pt-3">
            <BossChecklist character={character} />
          </div>
        </Collapsible>
      </div>
      {showConfig && <BossConfigModal character={character} onClose={() => setShowConfig(false)} />}
      {showDeleteConfirm && (
        <DeleteConfirmModal
          name={character.name}
          onConfirm={() => {
            removeCharacter(character.id)
            notifySuccess(`${character.name} 캐릭터 삭제`)
            setShowDeleteConfirm(false)
          }}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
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
    </>
  )
})

/** 대시보드 실패 안내 (새로고침·동기화, 수익 이미지)는 오른쪽 아래 알림으로 띄운다 */
function showDashboardError(message: string): void {
  useNoticeStore.getState().pushNotice(message)
}

export default function Dashboard({
  onOpenGoalSettings,
  onOpenQuestSettings,
  onOpenAttendanceSettings,
  onOpenBossParties,
  onOpenSpecGoals
}: {
  /** 설정의 목표 자산 탭으로 이동 */
  onOpenGoalSettings?: () => void
  /** 노트의 스펙업 목표 탭으로 이동 (등록한 목표가 없을 때 [등록하러 가기]) */
  onOpenSpecGoals?: () => void
  /** 설정의 퀘스트 탭(퀘스트·업적)으로 이동 */
  onOpenQuestSettings?: () => void
  /** 설정의 출석·펫 탭으로 이동 */
  onOpenAttendanceSettings?: () => void
  /** 보스 > 보스 파티 탭으로 이동 (다음 파티 일정) */
  onOpenBossParties?: () => void
} = {}): React.JSX.Element {
  const {
    characters: allCharacters,
    reorderCharacters,
    refreshCharacters,
    isRefreshingCharacters,
    isSyncingSchedulers
  } = useCharacterStore(
    useShallow((state) => ({
      characters: state.characters,
      reorderCharacters: state.reorderCharacters,
      refreshCharacters: state.refreshCharacters,
      isRefreshingCharacters: state.isRefreshingCharacters,
      isSyncingSchedulers: state.isSyncingSchedulers
    }))
  )
  const accountIncome = useIncomeStore((state) => state.income)
  const {
    goalAsset,
    cashPerHundredMillionWon,
    goalStartAsset,
    goalStartDate,
    userNickname,
    userAvatar,
    font,
    setUserProfile
  } = useSettingsStore(
    useShallow((state) => ({
      goalAsset: state.goalAsset,
      cashPerHundredMillionWon: state.cashPerHundredMillionWon,
      goalStartAsset: state.goalStartAsset,
      goalStartDate: state.goalStartDate,
      userNickname: state.userNickname,
      userAvatar: state.userAvatar,
      font: state.font,
      setUserProfile: state.setUserProfile
    }))
  )
  const allEntries = useLedgerStore((state) => state.entries)
  const {
    items: dropItems,
    records: allRecords,
    history: allHistory
  } = useDropStore(
    useShallow((state) => ({ items: state.items, records: state.records, history: state.history }))
  )
  // 월드 보기: 수익·보스 현황·캐릭터 카드는 고른 월드만 본다. 목표 자산(설정에 하나)과 프로필의 대표 캐릭터,
  // 새로고침·동기화는 모든 월드 기준이다
  const { world, resolve, includeShare, isFiltered, isMapleIdView } = useWorldScope()
  const income = useWorldIncome(world)
  const characters = useMemo(() => scopeCharacters(allCharacters, world), [allCharacters, world])
  const records = useMemo(
    () => scopeRecords(allRecords, world, resolve),
    [allRecords, world, resolve]
  )
  const entries = useMemo(
    () => scopeRecords(allEntries, world, resolve),
    [allEntries, world, resolve]
  )
  const history = useMemo(
    () => scopeIncomeHistory(allHistory, world, resolve, entries),
    [allHistory, world, resolve, entries]
  )
  const [showAdd, setShowAdd] = useState(false)
  // 시작 안내: 캐릭터·설정을 불러오기 전에는 띄우지 않는다. 보스 설정 단계는 맨 위 캐릭터의 보스 설정을 연다
  const charactersLoaded = useCharacterStore((state) => state.loaded)
  const settingsLoaded = useSettingsStore((state) => state.loaded)
  const apiKeyMissing = useApiKeyMissing()
  const [firstRunDismissed, setFirstRunDismissed] = useState(readFirstRunGuideDismissed)
  const firstRunSteps = useMemo(
    () =>
      charactersLoaded && settingsLoaded && !firstRunDismissed
        ? getFirstRunSteps({ hasApiKey: !apiKeyMissing, characters: allCharacters })
        : null,
    [charactersLoaded, settingsLoaded, firstRunDismissed, apiKeyMissing, allCharacters]
  )
  const dismissFirstRunGuide = (): void => {
    storeFirstRunGuideDismissed()
    setFirstRunDismissed(true)
  }
  const [guideBossCharacterId, setGuideBossCharacterId] = useState<string | null>(null)
  const guideBossCharacter = allCharacters.find((c) => c.id === guideBossCharacterId) ?? null
  const handleFirstRunStep = (id: FirstRunStepId): void => {
    if (id === 'apiKey') requestApiKeyInput()
    else if (id === 'character') setShowAdd(true)
    else setGuideBossCharacterId(allCharacters[0]?.id ?? null)
  }
  // 출석 레벨로 해금한 펫과 마을 (설정에서 각각 끌 수 있다)
  const activePet = useProgressStore((state) =>
    state.loaded && state.progress.petEnabled ? resolveActivePet(state.progress) : null
  )
  const activeTown = useProgressStore((state) =>
    state.loaded && state.progress.townEnabled ? resolveActiveTown(state.progress) : null
  )
  // 업적 수·계정 레벨로 연 프로필 배경
  const pillSkin = useProgressStore((state) =>
    resolveActivePillSkin(state.progress.selectedPillSkinId, pillSkinProgressOf(state.progress))
  )
  const [showModeGuide, setShowModeGuide] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [shareSaving, setShareSaving] = useState(false)
  /** 값이 있으면 이미지 미리보기 모달을 띄운다 */
  const [sharePreview, setSharePreview] = useState<{ dataUrl: string; fileName: string } | null>(
    null
  )
  /** 이미지 속 캐릭터명을 캐릭터1, 캐릭터2 … 로 대체할지 */
  const [maskCharacterNames, setMaskCharacterNames] = useState(false)
  const bossMap = useBossMap()
  const crystalLimitGroups = income?.crystalLimitGroups ?? []
  // 캐릭터별 예상 수익(판매 한도 적용 후)과 그 합계 — 캐릭터 카드 합이 계정 예상 수익과 같다.
  // 월드 보기여도 한도는 모든 월드 캐릭터로 적용한다 (메이플 ID당 90개)
  const expectedByCharacter = calcExpectedIncomeByCharacter(
    characters,
    bossMap,
    undefined,
    isFiltered ? allCharacters : undefined
  )
  // 이번 주에 리프한 캐릭터는 카드에 두 월드 몫을 함께(실현 수익과 같게), 위 합계에는 이 월드 몫만 넣는다
  const expectedIncomeBreakdown = isFiltered
    ? calcExpectedAccountIncomeBreakdown(characters, bossMap, allCharacters, includeShare)
    : sumExpectedIncome(expectedByCharacter)
  const expectedIncome = expectedIncomeBreakdown.totalIncome
  const clearedIncome = income?.totalOptimalIncome ?? 0
  const clearedWeeklyBossIncome = income?.totalWeeklyBossIncome ?? 0
  const clearedMonthlyBossIncome = income?.totalMonthlyBossIncome ?? 0
  const clearedDailyIncome = income?.totalDailyIncome ?? 0
  const goalSettings = {
    dropItems,
    goalAsset,
    goalStartAsset,
    goalStartDate,
    cashPerHundredMillionWon,
    bossMap
  }
  const {
    weeklySelectedBosses,
    weeklyClearedBosses,
    monthlySelectedBosses,
    monthlyClearedBosses,
    monthlyLockedBosses,
    dailySelectedBosses,
    weeklyDailyClearedTotalCount,
    weeklyCashValue,
    realizedCashTrend,
    ...worldGoalMetrics
  } = calculateDashboardMetrics({
    ...goalSettings,
    characters,
    records,
    history,
    entries,
    expectedIncome,
    clearedIncome,
    crystalLimitGroups
  })
  // 목표 자산·스펙업 목표는 월드를 골라도 모든 월드 합계로 진행률·예상 달성일을 본다
  const accountGoalInput = isFiltered
    ? {
        dropItems,
        cashPerHundredMillionWon,
        bossMap,
        characters: allCharacters,
        records: allRecords,
        history: allHistory,
        entries: allEntries,
        expectedIncome: sumExpectedIncome(calcExpectedIncomeByCharacter(allCharacters, bossMap))
          .totalIncome,
        clearedIncome: accountIncome?.totalOptimalIncome ?? 0,
        crystalLimitGroups: accountIncome?.crystalLimitGroups ?? []
      }
    : {
        dropItems,
        cashPerHundredMillionWon,
        bossMap,
        characters,
        records,
        history,
        entries,
        expectedIncome,
        clearedIncome,
        crystalLimitGroups
      }
  const {
    progressBoostIfAllDone,
    trackedAsset,
    remainingAsset,
    averageWeeklyProfit,
    remainingWeeks,
    estimatedDate,
    progressRatio
  } = isFiltered
    ? calculateDashboardMetrics({ ...accountGoalInput, goalAsset, goalStartAsset, goalStartDate })
    : worldGoalMetrics
  // 목표 자산 카드의 현재 금액을 실제 보유 메소로 맞춘다 — 계산한 금액과의 차이를 가계부 자산 보정 수입·지출로 남긴다
  const adjustTrackedAsset = async (actual: number): Promise<void> => {
    const correction = trackedAssetCorrection(actual, trackedAsset)
    if (!correction) return
    await useLedgerStore
      .getState()
      .addEntry(
        correction.type,
        ASSET_CORRECTION_CATEGORY,
        correction.amount,
        correction.description
      )
    notifySuccess(
      `가계부 ${correction.type === 'income' ? '자산 보정 수입' : '자산 보정 지출'} 등록 · ${formatMeso(correction.amount)}`
    )
  }
  // 노트에서 대시보드 목표로 등록한 스펙업 목표 — 목표 자산 카드 다음에 화살표로 넘겨 본다.
  // 수익 하나를 채우는 순서대로 앞 목표부터 채운다
  const specGoals = useNotesStore((state) => state.data.specGoals)
  const specGoalCards = calculateSpecGoalQueue(accountGoalInput, specGoals)
  // 다 모은 스펙업 목표를 완료로 표시한다 — 대시보드에서 빠지고 노트에서는 완료 목록으로
  const completeSpecGoal = useCallback((goal: SpecGoalItem): void => {
    useNotesStore
      .getState()
      .updateSpecGoal(goal.id, { completed: true })
      .then(() => notifySuccess(`목표 완료 · ${goal.title}`))
      .catch(reportPersistError)
  }, [])
  const [goalCardChoice, setGoalCardChoice] = useState(0)
  // 등록한 목표가 없어도 두 번째 칸([등록하러 가기])이 있어 화살표는 늘 보인다
  const goalCardTotal = 1 + Math.max(specGoalCards.length, 1)
  // 등록을 풀어 카드가 줄었으면 마지막 카드로
  const goalCardIndex = Math.min(goalCardChoice, goalCardTotal - 1)
  // 넘기는 중인 슬라이드 (나가는 카드를 애니메이션이 끝날 때까지 보이게 둔다)
  const [goalSlide, setGoalSlide] = useState<GoalSlide | null>(null)
  const goalSlideIdRef = useRef(0)
  const endGoalSlide = useCallback(
    (id: number) => setGoalSlide((current) => (current?.id === id ? null : current)),
    []
  )
  // animationend가 오지 않아도(창이 가려진 채 넘김 등) 나가는 카드가 남지 않게 한다
  useEffect(() => {
    if (!goalSlide) return
    const timer = setTimeout(
      () => setGoalSlide((current) => (current?.id === goalSlide.id ? null : current)),
      500
    )
    return () => clearTimeout(timer)
  }, [goalSlide])
  // 목표 카드는 memo라 화살표도 같은 값이면 같은 요소를 넘긴다
  const goalCardNav = useMemo(
    () => (
      <GoalCardNav
        index={goalCardIndex}
        total={goalCardTotal}
        onMove={(step) => {
          const to = (goalCardIndex + step + goalCardTotal) % goalCardTotal
          setGoalCardChoice(to)
          setGoalSlide({ from: goalCardIndex, to, dir: step, id: ++goalSlideIdRef.current })
        }}
      />
    ),
    [goalCardIndex, goalCardTotal]
  )
  // 지금 카드가 회색 카드인지 (목표 자산 미설정 · 등록한 스펙업 목표 없음) — 칸 배경 색을 정한다
  const goalCardGray = goalCardIndex === 0 ? goalAsset <= 0 : specGoalCards.length === 0
  // 카드 머리 줄에는 화살표와 같은 폭의 빈자리만 둔다 — 진짜 화살표는 칸 위에 고정돼 카드와 함께 밀리지 않는다
  const goalCardNavSpace = useMemo(
    () => (
      <span aria-hidden inert className="invisible ml-auto flex shrink-0">
        <GoalCardNav index={goalCardTotal - 1} total={goalCardTotal} onMove={() => undefined} />
      </span>
    ),
    [goalCardTotal]
  )
  // 예상·실현 수익 카드와 공유 이미지가 함께 쓰는 이번 주 보스 현황 (실현 수익과 같은 이번 주 처치 기준)
  const weeklyClear = getWeeklyClearProgress({
    weeklySelectedBosses,
    weeklyClearedBosses,
    monthlySelectedBosses,
    monthlyClearedBosses,
    monthlyLockedBosses,
    dailySelectedBosses,
    weeklyDailyClearedTotalCount
  })
  // 환산 포인트가 오르면 숫자가 톡 튀고 펫이 기뻐서 뛴다 (펫을 끄면 둘 다 반응하지 않는다)
  const pointRise = usePointRise(Math.round(weeklyCashValue), cashPerHundredMillionWon)
  const trendPath = buildTrendPath(realizedCashTrend)
  const trendAreaPath = buildTrendAreaPath(realizedCashTrend)

  const isRefreshingOrSyncing = isRefreshingCharacters || isSyncingSchedulers
  const refreshSpin = useRefreshSpin(isRefreshingOrSyncing)

  // 캐릭터 정보 갱신 후 자동 모드 캐릭터의 스케줄러까지 이어서 동기화한다 (refreshCharacters가 둘 다 한다)
  async function handleRefreshAndSync(): Promise<void> {
    if (isRefreshingOrSyncing || allCharacters.length === 0) return

    // 실패 안내는 오른쪽 아래 알림으로 띄운다 (프로필 옆에 두면 긴 문구가 프로필을 밀어 잘랐다)
    try {
      const message = formatRefreshFailureMessage(await refreshCharacters())
      if (message) showDashboardError(message)
      // 직접 누른 새로고침만 일일 퀘스트 '캐릭터 새로고침'을 채운다 (앱을 켤 때 자동 갱신은 App이 따로 부른다)
      reportQuestAction('refresh')
    } catch (error) {
      showDashboardError(userErrorMessage(error, '캐릭터를 새로고침하지 못했습니다.'))
    }
  }

  // 대시보드에서 사진을 누르면 바로 바꾼다 (파일 선택 → 자르기 → 저장)
  const avatarPicker = useAvatarPicker({
    onPicked: (avatarDataUrl) => {
      setUserProfile({ userAvatar: avatarDataUrl }).catch((err) =>
        reportError('프로필 사진 저장', err, '프로필 사진을 저장하지 못했습니다.')
      )
    },
    onError: (message) => useNoticeStore.getState().pushNotice(message)
  })
  // 닉네임이 없으면 기본 표시명을 쓴다
  const displayName = resolveDisplayName(userNickname)
  // 대표 캐릭터는 캐릭터 목록 맨 위 캐릭터 (위로/아래로 버튼으로 순서를 바꾸면 따라 바뀐다)
  const mainCharacter = allCharacters[0]
  const mainCharacterMeta = mainCharacter ? formatCharacterMeta(mainCharacter) : ''

  // 카드 순서는 보이는 목록 기준이라, 월드를 골랐을 때는 바로 위·아래 카드의 전체 목록 위치로 옮긴다
  // (다른 월드 캐릭터를 건너뛴다)
  const moveVisibleCharacter = useCallback(
    (index: number, targetIndex: number) => {
      const from = allCharacters.indexOf(characters[index])
      const to = allCharacters.indexOf(characters[targetIndex])
      if (from !== -1 && to !== -1) reorderCharacters(from, to)
    },
    [allCharacters, characters, reorderCharacters]
  )
  const handleMoveUp = useCallback(
    (index: number) => moveVisibleCharacter(index, index - 1),
    [moveVisibleCharacter]
  )
  const handleMoveDown = useCallback(
    (index: number) => moveVisibleCharacter(index, index + 1),
    [moveVisibleCharacter]
  )

  /** 이번 주 수익 카드 이미지를 만들어 미리보기 모달에 띄운다 */
  async function handleExportWeeklyImage(options?: { mask?: boolean }): Promise<void> {
    if (shareBusy) return
    const mask = options?.mask ?? maskCharacterNames
    setShareBusy(true)
    try {
      const weekStart = getKstWeeklyStart(getNow())
      const weekEnd = new Date(weekStart.getTime() + 6 * 24 * 60 * 60 * 1000)
      // 주 시작·끝은 KST 날짜로 이름 붙인다 (PC 시간대와 무관)
      const label = (date: Date): string => {
        const [, month, day] = toKstDateStr(date).split('-')
        return `${Number(month)}/${Number(day)}`
      }

      // 주차별 실현 수익 추세 (과거 기록 + 이번 주, 오래된 주차부터)
      const currentWeekKey = getCurrentWeekKey()
      const weeklyTrend = [...history]
        .filter((record) => record.weekKey !== currentWeekKey)
        .sort((left, right) => left.weekKey.localeCompare(right.weekKey))
        .slice(-7)
        .map((record) => ({
          label: label(new Date(`${record.weekKey}T00:00:00+09:00`)),
          income: record.crystalIncome ?? 0
        }))
      weeklyTrend.push({ label: label(weekStart), income: clearedIncome })

      // 캐릭터별 실현 수익 (수익 있는 캐릭터만, 높은 순)
      const characterRows = (income?.characters ?? [])
        .filter((charIncome) => charIncome.totalIncome > 0)
        .map((charIncome) => ({
          name: charIncome.characterName,
          income: charIncome.totalIncome,
          avatarUrl: allCharacters.find((character) => character.id === charIncome.characterId)
            ?.avatarUrl
        }))
        .sort((a, b) => b.income - a.income)
        // 가리기를 켜면 수익 순서대로 캐릭터1, 캐릭터2 … 로 대체한다
        .map((row, index) => (mask ? { name: `캐릭터${index + 1}`, income: row.income } : row))

      const dataUrl = await createWeeklyShareImage({
        displayName,
        avatarDataUrl: userAvatar,
        fontFamily: font,
        weekLabel: `${label(weekStart)}~${label(weekEnd)}`,
        weekNthLabel: weekMonthNthLabel(currentWeekKey),
        clearedIncome,
        expectedIncome,
        clearedWeeklyBossIncome,
        clearedMonthlyBossIncome,
        clearedDailyIncome,
        clear: weeklyClear,
        characters: characterRows,
        weeklyTrend
      })

      setSharePreview({
        dataUrl,
        fileName: `maple-income-${label(weekStart).replace('/', '')}.png`
      })
    } catch (err) {
      showDashboardError(userErrorMessage(err, '이미지를 만들지 못했습니다.'))
    } finally {
      setShareBusy(false)
    }
  }

  /** 미리보기에서 [저장하기]를 눌렀을 때 파일로 저장한다 */
  async function handleSaveSharePreview(): Promise<void> {
    if (!sharePreview) return
    setShareSaving(true)
    try {
      const result = await backupApi.saveImage(sharePreview.dataUrl, sharePreview.fileName)
      if (result.success) {
        // 성공 시에는 별도 안내 없이 모달만 닫는다
        setSharePreview(null)
      } else if (!result.canceled) {
        showDashboardError(result.error ?? '이미지 저장에 실패했습니다.')
      }
    } catch (err) {
      showDashboardError(userErrorMessage(err, '이미지를 저장하지 못했습니다.'))
    } finally {
      setShareSaving(false)
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <ExpectedIncomeCard
          expectedIncome={expectedIncome}
          weeklyBossIncome={expectedIncomeBreakdown.weeklyBossIncome}
          monthlyBossIncome={expectedIncomeBreakdown.monthlyBossIncome}
          dailyIncome={expectedIncomeBreakdown.dailyIncome}
          clear={weeklyClear}
          crystalLimitGroups={crystalLimitGroups}
          worldLabel={isFiltered && !isMapleIdView ? world : undefined}
        />
        {/* 목표 카드들을 한 칸에 겹쳐 두고 지금 카드만 보인다 — 칸 높이가 가장 큰 카드에 맞춰져 넘겨도 크기가 같다.
            넘길 때 옆으로 밀려 나가는 카드가 칸 밖에 보이지 않게 칸을 자른다 (그림자는 칸에) */}
        <div
          data-goal-cards
          className="relative md:col-span-2 grid overflow-hidden rounded-2xl shadow-lg shadow-slate-900/15 dark:shadow-black/35"
        >
          {/* 배경은 칸에 고정 — 내용만 밀려 카드 사이 색 경계가 생기지 않는다. 회색 카드(목표 자산 미설정·빈 칸)로
              넘기면 위층 회색 배경만 부드럽게 여닫혀 전환 중 뒤 배경이 비치지 않는다 */}
          <div aria-hidden className={cx('absolute inset-0', SUMMARY_CARD_GRADIENT.goal)} />
          <div
            aria-hidden
            className={cx(
              'absolute inset-0 rounded-2xl border border-gray-600 bg-gradient-to-br from-gray-700 to-gray-800 transition-opacity duration-300 motion-reduce:transition-none',
              goalCardGray ? 'opacity-100' : 'opacity-0'
            )}
          />
          {/* 화살표는 칸에 고정 — 카드 머리 줄(p-5)과 같은 높이·오른쪽 끝, 카드만 밀린다 */}
          <div className="absolute top-5 right-5 z-10 flex">{goalCardNav}</div>
          <GoalCardSlot
            index={0}
            activeIndex={goalCardIndex}
            slide={goalSlide}
            onSlideEnd={endGoalSlide}
          >
            <GoalAssetCard
              goalAsset={goalAsset}
              goalStartAsset={goalStartAsset}
              trackedAsset={trackedAsset}
              remainingAsset={remainingAsset}
              progressRatio={progressRatio}
              progressBoostIfAllDone={progressBoostIfAllDone}
              remainingWeeks={remainingWeeks}
              averageWeeklyProfit={averageWeeklyProfit}
              estimatedDate={estimatedDate}
              onOpenSettings={onOpenGoalSettings}
              onAdjustTrackedAsset={adjustTrackedAsset}
              nav={goalCardNavSpace}
            />
          </GoalCardSlot>
          {specGoalCards.length > 0 ? (
            specGoalCards.map((card, index) => (
              <GoalCardSlot
                key={card.goal.id}
                index={index + 1}
                activeIndex={goalCardIndex}
                slide={goalSlide}
                onSlideEnd={endGoalSlide}
              >
                <SpecGoalCard
                  goal={card.goal}
                  worldName={resolve(card.goal.characterId, card.goal.worldName)}
                  metrics={card.metrics}
                  nav={goalCardNavSpace}
                  onComplete={completeSpecGoal}
                />
              </GoalCardSlot>
            ))
          ) : (
            <GoalCardSlot
              index={1}
              activeIndex={goalCardIndex}
              slide={goalSlide}
              onSlideEnd={endGoalSlide}
            >
              <EmptySpecGoalCard nav={goalCardNavSpace} onOpenSpecGoals={onOpenSpecGoals} />
            </GoalCardSlot>
          )}
        </div>
        <RealizedIncomeCard
          clearedIncome={clearedIncome}
          clearedWeeklyBossIncome={clearedWeeklyBossIncome}
          clearedMonthlyBossIncome={clearedMonthlyBossIncome}
          clearedDailyIncome={clearedDailyIncome}
          expectedIncome={expectedIncome}
          expectedWeeklyBossIncome={expectedIncomeBreakdown.weeklyBossIncome}
          expectedMonthlyBossIncome={expectedIncomeBreakdown.monthlyBossIncome}
          expectedDailyIncome={expectedIncomeBreakdown.dailyIncome}
          clear={weeklyClear}
          onExportImage={handleExportWeeklyImage}
          exportingImage={shareBusy}
        />
        <div
          className={cx(
            SUMMARY_CARD_GRADIENT.point,
            'relative overflow-hidden rounded-2xl p-5 text-white shadow-lg shadow-slate-900/15 dark:shadow-black/35 md:col-span-2'
          )}
        >
          {/* 마을을 켜면 추세 그래프가 고른 마을이 되고, 펫을 켜면 그 위를 뛰어다닌다 (시세가 없으면 기본 언덕).
              둘 다 끄면 원래 흰색 그래프 */}
          {activePet || activeTown ? (
            <PetHabitat
              values={cashPerHundredMillionWon > 0 ? realizedCashTrend : []}
              town={activeTown}
              petId={activePet?.id ?? null}
              cheer={pointRise}
            />
          ) : cashPerHundredMillionWon > 0 && trendPath ? (
            <svg
              viewBox="0 0 220 56"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full opacity-40"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="realizedWonTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(255, 255, 255, 0.4)" />
                  <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
                </linearGradient>
              </defs>
              {trendAreaPath && <path d={trendAreaPath} fill="url(#realizedWonTrendFill)" />}
              <path
                d={trendPath}
                fill="none"
                stroke="rgba(255, 255, 255, 0.85)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : null}
          <div className="relative z-10">
            <p className="text-sm text-white/80 mb-1">이번 주 실현 수익 메이플포인트 환산</p>
            {cashPerHundredMillionWon > 0 ? (
              <>
                <p className="text-3xl font-extrabold tracking-tight text-[#FFFFFF] pr-2">
                  <span
                    key={pointRise?.id ?? 0}
                    className={pointRise && activePet ? 'point-rise-pop' : undefined}
                  >
                    {Math.round(weeklyCashValue).toLocaleString()}P
                  </span>
                </p>
                <div className="mt-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-0.5 text-xs border border-white/15 text-white/85">
                    <span className="font-medium text-white/70">기준</span>
                    <span className="text-white/30">|</span>
                    <span className="font-bold text-white">
                      1억 = {cashPerHundredMillionWon.toLocaleString()}P
                    </span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <p className="text-lg font-bold text-[#FFFFFF]">시세 미설정</p>
                <p className="text-xs text-white/70 mt-2">
                  설정에서 1억당 메이플포인트 시세를 입력하면 자동으로 환산됩니다.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
      {/* 프로필 알약·퀘스트·업적 단추와 오른쪽 조작 단추. 한 줄에 다 들어가지 않으면 오른쪽 단추가 다음 줄로
          내려간다 (알약을 줄여 이름을 자르지 않는다) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          {/* 유저 프로필 섹터: 주간 진행률 링을 두른 원형 사진 + 표시명 + 계정 레벨 (사진을 누르면 바로 바꾼다) */}
          <div
            data-profile-pill
            data-pill-skin={pillSkin.id}
            // 보상 배경이면 알약 글자색을 배경 밝기에 맞춘 고정 색으로 (index.css data-pill-tone)
            data-pill-tone={pillSkinTone(pillSkin.id) ?? undefined}
            className="relative isolate flex h-[54px] min-w-0 items-center gap-2.5 pr-4 select-none"
          >
            {/* 배경 층 (업적·레벨 보상 배경): 사진 가운데쯤(28px)부터 칠해 왼쪽 끝이 사진의 진행도 원 안에 숨는다.
                알약 자체에 칠하면 두꺼운 흐르는 테두리·그림자가 원 바깥으로 비친다. 테두리 두께가 달라도 배치는 그대로 */}
            <span
              data-pill-skin-layer
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 left-7 -z-10"
            >
              <span
                className={cx('block h-full w-full rounded-full', pillSkinClassName(pillSkin.id))}
              />
            </span>
            {/* 사진(60px)은 알약(54px)보다 커서 위·아래로 조금 튀어나오고, 배경 층의 왼쪽 끝을 덮는다 */}
            <ProfileAvatarButton
              avatarUrl={userAvatar}
              clearedCount={weeklyClearedBosses}
              totalCount={weeklySelectedBosses}
              disabled={avatarPicker.isReading}
              onClick={avatarPicker.openPicker}
            />
            <div className="min-w-[5rem]">
              {/* 창이 좁아 이름이 잘리면 툴팁으로 전체 이름을 보여 준다 */}
              <p
                data-profile-name
                data-pill-text="strong"
                className="truncate text-sm font-bold leading-tight tracking-tight text-gray-900 sm:text-[15px] dark:text-slate-100"
                title={displayName}
              >
                {displayName}
              </p>
              {/* 대표 캐릭터 `월드 │ 이름`. 표시명이 그 캐릭터 이름이면 이름을 또 쓰지 않고
                  `월드 · 직업 · Lv.N` (넥슨 API 정보가 아직 없으면 숨긴다) */}
              {mainCharacter && mainCharacterMeta && (
                <p
                  data-pill-text="muted"
                  className="mt-0.5 truncate text-[11px] font-medium leading-tight text-slate-500 dark:text-slate-400"
                  title={`대표 캐릭터: ${mainCharacter.name}\n${mainCharacterMeta}\n캐릭터 목록 맨 위 캐릭터가 표시됩니다`}
                >
                  {mainCharacter.worldName && (
                    <WorldIcon
                      worldName={mainCharacter.worldName}
                      size={11}
                      className="mr-0.5 inline-block align-[-2px]"
                    />
                  )}
                  {displayName === mainCharacter.name ? (
                    mainCharacterMeta
                  ) : (
                    <>
                      {mainCharacter.worldName && (
                        <>
                          {mainCharacter.worldName}
                          <span
                            aria-hidden
                            className="mx-1 inline-block h-2.5 w-px bg-current align-[-1px] opacity-40"
                          />
                        </>
                      )}
                      <span className="font-semibold">{mainCharacter.name}</span>
                    </>
                  )}
                </p>
              )}
            </div>
            {/* 출석 계정 레벨·다음 레벨까지 진척도 (이름 옆, 구분선으로 나눈다) */}
            <AccountLevelCard />
          </div>
          {/* 연속 출석·오늘의 퀘스트·업적 단추 (알약이 길어지지 않게 알약 밖에 둔다) */}
          <ProgressShortcuts
            onOpenQuests={onOpenQuestSettings}
            onOpenAttendance={onOpenAttendanceSettings}
          />
          {/* 사진 선택 창과 자르기 창 (title이 있는 요소 밖에 두어 툴팁이 번지지 않게 한다) */}
          {avatarPicker.pickerElements}
        </div>
        {/* 다음 파티 칩은 남는 폭에만 들어간다 (basis-0이라 줄바꿈 계산에 넣지 않고, 좁으면 이름부터 줄어들다
            시각도 안 들어가면 숨는다 — 칩 쪽 컨테이너 쿼리) */}
        <div className="@container flex min-w-0 flex-1 basis-0">
          <NextBossPartyChip onOpen={onOpenBossParties} />
        </div>
        <div className="ml-auto flex shrink-0 flex-nowrap items-center gap-2">
          <button
            onClick={handleRefreshAndSync}
            disabled={refreshSpin.spinning || allCharacters.length === 0}
            aria-label="새로고침·동기화"
            className="flex items-center gap-1.5 border border-blue-200/80 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap hover:bg-blue-100/70 dark:hover:bg-blue-900/40 hover:border-blue-300 dark:hover:border-blue-700 shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            title="넥슨 API에서 최신 캐릭터 레벨, 직업, 아바타 이미지를 갱신하고, 자동 모드 캐릭터의 메이플 스케줄러 보스/클리어 현황을 함께 동기화합니다."
          >
            <RefreshSpinIcon size={13} spin={refreshSpin} className="text-blue-500" />
            {/* 좁은 창(1280px 미만)에서는 '새로고침'까지만 보인다 (설명은 툴팁) */}
            <span>
              새로고침<span className="hidden xl:inline">·동기화</span>
            </span>
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shadow-xs shadow-blue-500/20 hover:shadow-sm hover:shadow-blue-500/30 transition-all cursor-pointer"
          >
            <UserPlus size={13} />
            <span>캐릭터 추가</span>
          </button>
          {/* 수동 / 자동 모드 안내 (물음표만) */}
          <button
            onClick={() => setShowModeGuide(true)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-blue-500 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-600 shadow-2xs transition-all cursor-pointer"
            title="보스 추적 모드(수동/자동) 설명 및 인원 설정 안내"
            aria-label="보스 추적 모드 안내"
          >
            <HelpCircle size={15} />
          </button>
        </div>
      </div>
      {firstRunSteps && (
        <FirstRunGuide
          steps={firstRunSteps}
          onSelect={handleFirstRunStep}
          onDismiss={dismissFirstRunGuide}
        />
      )}
      {characters.length === 0 ? (
        firstRunSteps ? null : (
          <div className="text-center py-16 text-gray-400 dark:text-gray-500">
            <p className="font-medium">
              {allCharacters.length > 0
                ? '이 월드에 캐릭터가 없습니다'
                : '등록된 캐릭터가 없습니다'}
            </p>
            {allCharacters.length === 0 && (
              <p className="text-sm mt-1">캐릭터 추가 버튼을 눌러 시작하세요</p>
            )}
          </div>
        )
      ) : (
        // 창이 넓으면(3xl, 1796px 이상) 2열 — 한 칸 폭이 가장 작은 창(960px)의 카드 폭 이상일 때만
        // 왼쪽(짝수 번째)·오른쪽(홀수 번째) 열을 따로 쌓아, 카드를 펼치면 그 열만 아래로 밀린다
        // (한 격자로 두면 펼친 카드 높이만큼 옆 칸이 비었다). 좁은 창에서는 열 상자가 사라지고(contents)
        // order로 원래 순서대로 한 줄씩 놓인다
        <div className="grid grid-cols-1 items-start gap-3 3xl:grid-cols-2">
          {[0, 1].map((column) => (
            <div
              key={column}
              data-character-column={column}
              className="contents 3xl:flex 3xl:min-w-0 3xl:flex-col 3xl:gap-3"
            >
              {characters.map((char, i) =>
                i % 2 === column ? (
                  <div key={char.id} className="min-w-0" style={{ order: i }}>
                    <CharacterCard
                      character={char}
                      index={i}
                      isFirst={i === 0}
                      isLast={i === characters.length - 1}
                      onMoveUp={handleMoveUp}
                      onMoveDown={handleMoveDown}
                      expectedIncome={expectedByCharacter.get(char.id)?.totalIncome ?? 0}
                      expectedLimitExcludedBossKeys={expectedByCharacter
                        .get(char.id)
                        ?.limitExcludedBossKeys?.join('\n')}
                    />
                  </div>
                ) : null
              )}
            </div>
          ))}
        </div>
      )}
      {/* 캐릭터 카드에 넥슨 캐릭터 이미지·레벨을 보여 준다 */}
      {characters.length > 0 && <NexonAttribution />}
      {showAdd && <AddCharacterModal onClose={() => setShowAdd(false)} />}
      {guideBossCharacter && (
        <BossConfigModal
          character={guideBossCharacter}
          onClose={() => setGuideBossCharacterId(null)}
        />
      )}
      {showModeGuide && <ModeGuideModal onClose={() => setShowModeGuide(false)} />}
      {sharePreview && (
        <SharePreviewModal
          imageDataUrl={sharePreview.dataUrl}
          saving={shareSaving}
          extraControls={
            <button
              type="button"
              onClick={() => {
                const next = !maskCharacterNames
                setMaskCharacterNames(next)
                void handleExportWeeklyImage({ mask: next })
              }}
              disabled={shareBusy || shareSaving}
              title="이미지 속 캐릭터명을 가립니다"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                maskCharacterNames
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {maskCharacterNames ? <EyeOff size={14} /> : <Eye size={14} />}
              <span>{shareBusy ? '다시 만드는 중...' : '캐릭터명 가리기'}</span>
            </button>
          }
          onSave={handleSaveSharePreview}
          onClose={() => setSharePreview(null)}
        />
      )}
    </div>
  )
}
