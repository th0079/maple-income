import React, { useEffect, useRef, useState } from 'react'
import { changeBossDifficulty } from '../../utils/bossEntryEdit'
import { useCharacterStore } from '../../stores/characterStore'
import { useBossMap } from '../../hooks/useBossMap'
import { useShallow } from 'zustand/react/shallow'
import { BOSS_MAP, ALL_BOSSES, bossKey } from '../../utils/bossData'
import {
  getBossEntriesByName,
  getBossMaxPartySize,
  getBossRegistryEntry
} from '../../registries/boss'
import type { Character, CharacterBossEntry, ResetType } from '@shared/types'
import { formatMeso, calcCrystalIncome } from '../../utils/incomeCalculator'
import { getEntryClearState, getNow } from '../../utils/resetTracker'
import { isSeasonBossOver } from '@shared/bossRegistry'
import { toKstDateStr } from '@shared/kstTime'
import { sideBySideSections } from './sections'
import { Check, Lock, RefreshCw, AlertTriangle } from 'lucide-react'
import BossRewardBubble from './BossRewardBubble'
import { getBossRewardSummary } from '../../utils/bossRewardData'
import {
  Button,
  Callout,
  DIFFICULTY_FILL,
  DIFFICULTY_TEXT_SHADOW,
  isDifficulty
} from '../../design-system'

/** 카드 난이도 라벨 색 (알 수 없는 난이도는 진한 회색) */
function difficultyLabelClass(difficulty: string): string {
  return isDifficulty(difficulty) ? DIFFICULTY_FILL[difficulty] : 'bg-slate-700 text-white'
}

function getBossNameClass(name: string): string {
  if (name.length >= 10) return 'text-xs'
  if (name.length >= 8) return 'text-[13px]'
  return 'text-sm'
}

function BossCard({
  entry,
  character,
  onRequestRemove,
  onRequestCycleDifficulty,
  onRequestToggleLock
}: {
  entry: CharacterBossEntry
  character: Character
  onRequestRemove: (entry: CharacterBossEntry) => void
  onRequestCycleDifficulty: (
    entry: CharacterBossEntry,
    nextBossKey: string,
    nextPartySize: number
  ) => void
  /** 잠금·해제 확인 팝업을 띄운다 (확인하면 onConfirm) */
  onRequestToggleLock: (bossKey: string, onConfirm: () => void) => void
}): React.JSX.Element {
  const { toggleClear, toggleBossLock, setPartySize } = useCharacterStore(
    useShallow((state) => ({
      toggleClear: state.toggleClear,
      toggleBossLock: state.toggleBossLock,
      setPartySize: state.setPartySize
    }))
  )
  // 시즌 보스 가격을 반영한 맵 (가격이 바뀌면 다시 그려진다)
  const bossMap = useBossMap()
  // 인장 애니메이션은 사용자가 직접 클리어/잠금했을 때만 재생한다 (카드를 펼칠 때 재마운트되면 생략)
  const [playStampAnimation, setPlayStampAnimation] = useState(false)
  // 마우스를 올린 카드 위에 보상 말풍선을 띄운다
  const [hoverAnchor, setHoverAnchor] = useState<HTMLElement | null>(null)
  // 카드 위를 지나가기만 할 때는 띄우지 않게 잠깐 머물러야 띄운다
  const hoverTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])
  const isAutoMode = character.bossMode === 'auto'
  const template = getBossRegistryEntry(entry.bossKey, bossMap)
  if (!template) return <></>

  const income = calcCrystalIncome(template.price, entry.partySize)
  const imageUrl = template.imageUrl
  const maxParty = template.maxPartySize
  const clearState = getEntryClearState(entry, template.resetType)
  const isCleared = clearState !== 'pending'
  const isLocked = clearState === 'locked'
  const isMonthly = template.resetType === 'monthly'
  const siblingDifficulties = getBossEntriesByName(template.name, bossMap, template.resetType)
  const currentDifficultyIndex = siblingDifficulties.findIndex(
    (boss) => boss.difficulty === template.difficulty
  )
  const hasDifficultyOptions =
    siblingDifficulties.length > 1 && currentDifficultyIndex >= 0 && !isAutoMode

  function handleCycleDifficulty(e: React.MouseEvent<HTMLButtonElement>): void {
    e.stopPropagation()
    if (!hasDifficultyOptions || isAutoMode) return

    const nextBoss = siblingDifficulties[(currentDifficultyIndex + 1) % siblingDifficulties.length]
    const nextBossKey = bossKey(nextBoss.name, nextBoss.difficulty)
    const nextPartySize = Math.min(
      entry.partySize,
      getBossMaxPartySize(nextBoss.name, nextBoss.difficulty)
    )

    onRequestCycleDifficulty(entry, nextBossKey, nextPartySize)
  }

  function handleRemoveBoss(e: React.MouseEvent<HTMLButtonElement>): void {
    e.stopPropagation()
    if (isAutoMode) return
    onRequestRemove(entry)
  }

  return (
    <div
      onMouseEnter={(e) => {
        const card = e.currentTarget
        window.clearTimeout(hoverTimer.current)
        hoverTimer.current = window.setTimeout(() => setHoverAnchor(card), 350)
      }}
      onMouseLeave={() => {
        window.clearTimeout(hoverTimer.current)
        setHoverAnchor(null)
      }}
      onClick={() => {
        if (isAutoMode) return
        if (isLocked) return
        setPlayStampAnimation(true)
        toggleClear(character.id, entry.bossKey)
      }}
      className={`group relative rounded-xl border select-none overflow-hidden h-32 bg-slate-950 transition-all duration-200 ${
        isAutoMode ? 'cursor-default' : 'cursor-pointer'
      } ${
        isLocked
          ? 'glass-card border-amber-500/40 bg-amber-950/30 shadow-md'
          : isCleared
            ? isAutoMode
              ? 'glass-card border-blue-500/40 shadow-sm'
              : 'glass-card border-green-500/30 shadow-sm'
            : 'glass-card border-white/10 dark:border-white/10 hover:border-indigo-400/50 hover:shadow-lg'
      }`}
    >
      {/* 1. 배경 보스 이미지 레이어 (클리어 시 배경 이미지만 흑백/어두움 처리) */}
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={template.name}
          className={`absolute -inset-0.5 w-[calc(100%+4px)] h-[calc(100%+4px)] object-cover object-center pointer-events-none transition-all duration-300 ${
            isCleared
              ? 'filter grayscale-[85%] brightness-[0.4] opacity-65'
              : 'group-hover:brightness-105'
          }`}
          onError={(e) => (e.currentTarget.style.display = 'none')}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-700 to-slate-900" />
      )}

      {/* 2. 클리어 이전 보스 카드 하단 약한 음영 레이어 (가독성 향상) */}
      {!isCleared && !isLocked && (
        <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/60 via-black/20 to-transparent pointer-events-none z-10" />
      )}

      {/* 3. 하단 정보 영역 */}
      <div className="absolute bottom-0 left-0 right-0 z-20 p-2 pt-1">
        {/* 상단 행: 보스명 + 난이도 뱃지 */}
        <div className="flex items-center justify-between gap-1 mb-1">
          <span
            className={`min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap font-bold text-white tracking-tight ${getBossNameClass(
              template.name
            )}`}
            style={{
              textShadow:
                '0 1px 2px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,1)'
            }}
          >
            {template.name}
          </span>
          <button
            type="button"
            onClick={handleCycleDifficulty}
            disabled={!hasDifficultyOptions || isCleared}
            title={hasDifficultyOptions && !isCleared ? '클릭해서 난이도 변경' : undefined}
            className={`btn-tactile badge-rimlight group inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 border border-white/20 transition-all ${difficultyLabelClass(
              template.difficulty
            )} ${
              isCleared
                ? 'cursor-default opacity-85'
                : hasDifficultyOptions
                  ? 'cursor-pointer hover:brightness-110 active:scale-95'
                  : 'cursor-default opacity-95'
            }`}
            style={{ textShadow: DIFFICULTY_TEXT_SHADOW[template.difficulty] }}
          >
            {template.difficulty}
            {hasDifficultyOptions && !isCleared && (
              <RefreshCw
                size={9}
                className="opacity-75 transition-transform duration-200 group-hover:rotate-180 group-hover:opacity-100"
              />
            )}
          </button>
        </div>

        {/* 하단 행: 메소 수익 (좌측 단독) + 파티원 수 (우측 컨트롤러) */}
        <div className="flex items-center justify-between" onClick={(e) => e.stopPropagation()}>
          <span
            className="text-sm font-black text-[#fde047] tracking-tight"
            style={{
              textShadow:
                '0 1px 2px rgba(0,0,0,0.95), 0 2px 6px rgba(0,0,0,0.9), 0 0 5px rgba(253,224,71,0.4)'
            }}
          >
            {isSeasonBossOver(template.name, toKstDateStr(getNow()))
              ? '지난 시즌'
              : formatMeso(income)}
          </span>

          {template.resetType === 'seasonal' && maxParty <= 1 && (
            <span
              className="rounded-lg border border-white/15 bg-black/60 px-2.5 py-0.5 text-[11px] font-bold text-white"
              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
            >
              1인
            </span>
          )}
          {maxParty > 1 && (!isLocked || isAutoMode) && (
            <div className="flex items-center gap-1 bg-black/60 px-1.5 py-0.5 rounded-lg border border-white/15">
              {!isCleared || isAutoMode ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPartySize(character.id, entry.bossKey, Math.max(1, entry.partySize - 1))
                    }
                    disabled={entry.partySize <= 1}
                    className="btn-tactile w-4 h-4 rounded flex items-center justify-center text-white/90 hover:text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-bold leading-none"
                  >
                    −
                  </button>
                  <span
                    className="text-[11px] font-bold text-white w-5 text-center"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
                  >
                    {entry.partySize}인
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPartySize(
                        character.id,
                        entry.bossKey,
                        Math.min(maxParty, entry.partySize + 1)
                      )
                    }
                    disabled={entry.partySize >= maxParty}
                    className="btn-tactile w-4 h-4 rounded flex items-center justify-center text-white/90 hover:text-white hover:bg-white/20 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-bold leading-none"
                  >
                    +
                  </button>
                </>
              ) : (
                <span
                  className="text-[11px] font-bold text-white px-1"
                  style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}
                >
                  {entry.partySize}인
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. 상단 버튼 컨트롤 (z-30) */}
      {isMonthly && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onRequestToggleLock(entry.bossKey, () => {
              setPlayStampAnimation(true)
              toggleBossLock(character.id, entry.bossKey)
            })
          }}
          title={isLocked ? '월간 보스 잠금 해제' : '월간 보스 잠금'}
          className={`btn-tactile absolute top-1.5 left-1.5 z-30 flex h-6 w-6 items-center justify-center rounded-lg border transition-all ${
            isLocked
              ? 'bg-gradient-to-b from-amber-400 to-amber-600 border-amber-300 text-amber-950 shadow-md ring-2 ring-amber-400/50'
              : 'bg-black/60 border-white/20 text-white/75 hover:text-amber-300 hover:border-amber-400/50 hover:bg-black/80'
          }`}
        >
          <Lock size={12} strokeWidth={2.6} />
        </button>
      )}

      {!isAutoMode && (
        <button
          type="button"
          onClick={handleRemoveBoss}
          title="보스 제거"
          className="btn-tactile absolute top-1.5 right-1.5 z-30 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 border border-white/20 text-xs font-bold leading-none text-white/80 transition-all hover:bg-red-500 hover:border-red-400 hover:text-white"
        >
          ×
        </button>
      )}

      {/* 4. 스큐어모피즘 초록색 클리어 인장 도장 (상단 중앙 배치 - 텍스트 겹침 없음) */}
      {isCleared && !isLocked && (
        <div className="absolute inset-0 z-50 flex items-start justify-center pt-4 pointer-events-none">
          <div
            className={`clear-stamp-seal ${playStampAnimation ? 'animate-clear-stamp' : 'stamp-rest'} flex items-center gap-1.5 px-3.5 py-1 rounded-lg text-[13px] font-black uppercase`}
          >
            <Check size={16} strokeWidth={3.5} className="text-green-400" />
            CLEAR
          </div>
        </div>
      )}

      {/* 월간 보스 잠금 인장 (상단 중앙 배치 - 텍스트 겹침 없음) */}
      {isLocked && (
        <div className="absolute inset-0 z-50 flex items-start justify-center pt-4 pointer-events-none">
          <div
            className={`locked-stamp-seal ${playStampAnimation ? 'animate-clear-stamp' : 'stamp-rest'} flex items-center gap-1.5 px-3.5 py-1 rounded-lg text-[13px] font-black uppercase`}
          >
            <Lock size={15} strokeWidth={3} className="text-amber-400" />
            LOCKED
          </div>
        </div>
      )}
      {hoverAnchor && getBossRewardSummary(template.name, template.difficulty).length > 0 && (
        <BossRewardBubble
          bossName={template.name}
          difficulty={template.difficulty}
          anchor={hoverAnchor}
        />
      )}
    </div>
  )
}

const SECTION_LABEL_CLASS =
  'text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide'
const CARD_GRID_CLASS = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2'

const RESET_LABEL: Record<ResetType, string> = {
  daily: '일간',
  weekly: '주간',
  monthly: '월간',
  seasonal: '시즌'
}

export default function BossChecklist({ character }: { character: Character }): React.JSX.Element {
  const setBosses = useCharacterStore((state) => state.setBosses)
  const [pendingRemove, setPendingRemove] = useState<CharacterBossEntry | null>(null)
  const [pendingDifficultyChange, setPendingDifficultyChange] = useState<{
    entry: CharacterBossEntry
    nextBossKey: string
    nextPartySize: number
  } | null>(null)
  const [pendingLock, setPendingLock] = useState<{
    bossKey: string
    onConfirm: () => void
  } | null>(null)
  // 팝업이 떠 있는 동안 동기화로 상태가 바뀌어도 문구와 동작이 어긋나지 않게 지금 상태를 읽는다
  const pendingLockEntry = pendingLock
    ? character.bosses.find((entry) => entry.bossKey === pendingLock.bossKey)
    : undefined
  const pendingLockState = pendingLockEntry
    ? getEntryClearState(pendingLockEntry, 'monthly')
    : 'pending'
  const isUnlocking = pendingLockState === 'locked'
  // 잠그거나 해제하면 실제 처치 시각을 비운다 (수동 잠금은 원래 처치 시각이 없다)
  const losesClearRecord = pendingLockState !== 'pending' && !!pendingLockEntry?.clearedAt

  function applyDifficultyChange(
    targetEntry: CharacterBossEntry,
    nextBossKey: string,
    nextPartySize: number
  ): void {
    setBosses(
      character.id,
      changeBossDifficulty(character.bosses, targetEntry.bossKey, nextBossKey, nextPartySize)
    )
  }

  function handleRequestCycleDifficulty(
    targetEntry: CharacterBossEntry,
    nextBossKey: string,
    nextPartySize: number
  ): void {
    const template = BOSS_MAP.get(targetEntry.bossKey)
    const isMonthly = template?.resetType === 'monthly'
    const clearState = getEntryClearState(targetEntry, template?.resetType ?? 'weekly')
    const hasHistory = clearState === 'cleared' || clearState === 'locked' || targetEntry.isCleared

    if (isMonthly && hasHistory) {
      setPendingDifficultyChange({
        entry: targetEntry,
        nextBossKey,
        nextPartySize
      })
      return
    }

    applyDifficultyChange(targetEntry, nextBossKey, nextPartySize)
  }

  const grouped: Record<ResetType, CharacterBossEntry[]> = {
    weekly: [],
    daily: [],
    monthly: [],
    seasonal: []
  }

  for (const b of character.bosses) {
    const t = BOSS_MAP.get(b.bossKey)
    if (t) grouped[t.resetType].push(b)
  }

  // 보스 이름별 최저 난이도 가격 캐싱
  const bossMinPrice = new Map<string, number>()
  for (const t of ALL_BOSSES) {
    const cur = bossMinPrice.get(t.name) ?? Infinity
    if (t.price < cur) bossMinPrice.set(t.name, t.price)
  }

  for (const r of Object.keys(grouped) as ResetType[]) {
    grouped[r].sort((a, b) => {
      const nameA = BOSS_MAP.get(a.bossKey)?.name ?? ''
      const nameB = BOSS_MAP.get(b.bossKey)?.name ?? ''
      return (bossMinPrice.get(nameA) ?? 0) - (bossMinPrice.get(nameB) ?? 0)
    })
  }

  const tabs = (['weekly', 'daily', 'monthly', 'seasonal'] as ResetType[]).filter(
    (r) => grouped[r].length > 0
  )

  // 월간·시즌은 합쳐 가장 좁은 화면(2칸)에 들어가면 한 줄에 나란히 놓는다
  const sections = sideBySideSections(tabs, (tab) => grouped[tab].length)

  const renderCard = (entry: CharacterBossEntry): React.JSX.Element => (
    <BossCard
      key={entry.bossKey}
      entry={entry}
      character={character}
      onRequestRemove={setPendingRemove}
      onRequestCycleDifficulty={handleRequestCycleDifficulty}
      onRequestToggleLock={(bossKey, onConfirm) => setPendingLock({ bossKey, onConfirm })}
    />
  )

  if (tabs.length === 0) {
    return (
      <p className="text-sm text-gray-400 py-4 text-center">
        등록된 보스가 없습니다. 보스 설정을 눌러 추가하세요.
      </p>
    )
  }

  return (
    <>
      <div className="space-y-4">
        {sections.map((section) =>
          section.length === 1 ? (
            <div key={section[0]}>
              <p className={SECTION_LABEL_CLASS + ' mb-2'}>{RESET_LABEL[section[0]]}</p>
              <div className={CARD_GRID_CLASS}>{grouped[section[0]].map(renderCard)}</div>
            </div>
          ) : (
            // 월간·시즌은 한 줄에 나란히 — 칸 폭은 위 줄 카드와 같게(subgrid)
            <div
              key={section.join('-')}
              data-boss-row="monthly-seasonal"
              className={CARD_GRID_CLASS}
            >
              {section.map((tab) => (
                <div
                  key={tab}
                  className="grid grid-cols-subgrid gap-y-2"
                  style={{
                    gridColumn: `span ${grouped[tab].length} / span ${grouped[tab].length}`
                  }}
                >
                  <p className={SECTION_LABEL_CLASS + ' col-span-full'}>{RESET_LABEL[tab]}</p>
                  {grouped[tab].map(renderCard)}
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* 보스 제거 확인 모달 */}
      {pendingRemove && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs"
          onClick={() => setPendingRemove(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">보스 제거</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                {BOSS_MAP.get(pendingRemove.bossKey)?.name ?? '보스'}
              </span>
              를 캐릭터 목록에서 제거할까요?
            </p>
            {BOSS_MAP.get(pendingRemove.bossKey)?.resetType === 'monthly' && (
              <Callout tone="warning" size="sm" icon={AlertTriangle} className="mt-3">
                월간 보스 삭제 시 클리어 기록 및 잠금 상태가 초기화됩니다.
              </Callout>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="normal"
                onClick={() => setPendingRemove(null)}
              >
                취소
              </Button>
              <Button
                tone="red"
                size="lg"
                weight="medium"
                onClick={() => {
                  setBosses(
                    character.id,
                    character.bosses.filter(
                      (bossEntry) => bossEntry.bossKey !== pendingRemove.bossKey
                    )
                  )
                  setPendingRemove(null)
                }}
              >
                제거
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 월간 보스 잠금·해제 확인 모달 */}
      {pendingLock && pendingLockEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs"
          onClick={() => setPendingLock(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="boss-lock-title"
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="boss-lock-title"
              className="text-base font-bold text-gray-900 dark:text-gray-100"
            >
              {isUnlocking ? '월간 보스 잠금 해제' : '월간 보스 잠금'}
            </h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                {BOSS_MAP.get(pendingLock.bossKey)?.name ?? '월간 보스'}
              </span>
              {isUnlocking ? '의 잠금을 해제할까요?' : '를 잠글까요?'}
            </p>
            <Callout tone="warning" size="sm" icon={AlertTriangle} className="mt-3">
              {isUnlocking
                ? losesClearRecord
                  ? '처치 기록이 지워지고 미처치 상태로 바뀝니다.'
                  : '미처치 상태로 바뀝니다.'
                : losesClearRecord
                  ? '처치 기록이 지워져 이번 주 수익에서도 제외됩니다.'
                  : '잡은 주 외에는 수익 계산에서 제외됩니다.'}
            </Callout>
            {!isUnlocking && (
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                처치한 보스는 주간 초기화 시 자동으로 잠깁니다.
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="normal"
                onClick={() => setPendingLock(null)}
              >
                취소
              </Button>
              <Button
                tone="amber"
                size="lg"
                weight="medium"
                onClick={() => {
                  pendingLock.onConfirm()
                  setPendingLock(null)
                }}
              >
                {isUnlocking ? '잠금 해제' : '잠금'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 월간 보스 난이도 변경 확인 모달 */}
      {pendingDifficultyChange && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs"
          onClick={() => setPendingDifficultyChange(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-base mb-2">
              <AlertTriangle size={18} />
              <span>월간 보스 난이도 변경</span>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                {BOSS_MAP.get(pendingDifficultyChange.entry.bossKey)?.name ?? '월간 보스'}
              </span>
              의 난이도를 변경하면 기존 클리어 기록 및 잠금 상태가 초기화됩니다.
              <br />
              계속 진행하시겠습니까?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="ghost"
                size="lg"
                weight="normal"
                onClick={() => setPendingDifficultyChange(null)}
              >
                취소
              </Button>
              <Button
                tone="amber"
                size="lg"
                weight="medium"
                onClick={() => {
                  applyDifficultyChange(
                    pendingDifficultyChange.entry,
                    pendingDifficultyChange.nextBossKey,
                    pendingDifficultyChange.nextPartySize
                  )
                  setPendingDifficultyChange(null)
                }}
              >
                변경
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
