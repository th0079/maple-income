import React, { useEffect, useState, useMemo } from 'react'
import Collapsible from '../Common/Collapsible'
import WorldIcon from '../Common/WorldIcon'
import CharacterWorldTag from '../Common/CharacterWorldTag'
import {
  Trophy,
  X,
  ChevronDown,
  ChevronUp,
  Gem,
  Package,
  BookOpen,
  ArrowUpRight,
  ArrowDownRight,
  Coins,
  TrendingUp,
  Swords,
  Crown,
  Sparkles
} from 'lucide-react'
import type { WeeklyIncomeRecord } from '@shared/types'
import { getWeekClearedAts } from '@shared/crystalIncome'
import { formatMeso, formatMesoFull } from '../../utils/incomeCalculator'
import { useCharacterStore } from '../../stores/characterStore'
import { useShallow } from 'zustand/react/shallow'
import { useDropStore } from '../../stores/dropStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import { reportQuestAction } from '../../stores/progressStore'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from '../Common/CharacterImage'
import { getDropImage } from '../../utils/dropItemImage'
import { getKstMonthFromIso, getMonthKey, getWeekRangeMs, weekLabel } from '../../utils/incomePage'
import { getCurrentWeekKey } from '../../utils/resetTracker'
import { useBossMap } from '../../hooks/useBossMap'
import { useWorldScope } from '../../hooks/useWorldScope'
import {
  collectScopedWeekClears,
  latestWorldByCharacter,
  scopeIncomeHistory,
  scopeRecords,
  scopeWeeklyRecord
} from '../../utils/worldScope'
import { getBossImageUrl } from '../../registries/boss'
import { migrateSeasonBossKey } from '@shared/seasonBossMigration'
import { isStorageIncomeExcluded, storageAmountLabel } from '@shared/dropStorage'
import {
  Badge,
  BossCycleBadge,
  BossCycleTag,
  DifficultyBadge,
  IconButton,
  PartyBadge
} from '../../design-system'

interface WeeklyScoreboardProps {
  record: WeeklyIncomeRecord
  /**
   * 이미 지금 보는 월드 몫으로 줄인 기록 (수익 현황에서 열 때). 다시 줄이면 다른 월드 처치가 빠진 채
   * 판매 한도를 다시 적용해 금액이 커진다
   */
  isScoped?: boolean
  onClose: () => void
  onNavigateIncome?: () => void
}

function formatLedgerEntryTime(dateStr: string): { date: string; time: string } {
  try {
    const parsed = new Date(dateStr)
    if (isNaN(parsed.getTime())) return { date: dateStr, time: '' }
    // KST로 옮긴 시각의 UTC 필드를 읽는다 (PC 시간대와 무관)
    const d = new Date(parsed.getTime() + 9 * 60 * 60 * 1000)
    const month = String(d.getUTCMonth() + 1).padStart(2, '0')
    const day = String(d.getUTCDate()).padStart(2, '0')
    const hours = String(d.getUTCHours()).padStart(2, '0')
    const minutes = String(d.getUTCMinutes()).padStart(2, '0')
    return {
      date: `${month}.${day}`,
      time: `${hours}:${minutes}`
    }
  } catch {
    return { date: dateStr, time: '' }
  }
}

type SectionKey = 'crystal' | 'drop' | 'ledger'

export default function WeeklyScoreboard({
  record: recordProp,
  isScoped = false,
  onClose,
  onNavigateIncome
}: WeeklyScoreboardProps): React.JSX.Element {
  // 결산을 열어 보면 주간 퀘스트 '주간 결산 확인'을 채운다 (한 주에 한 번만 경험치)
  useEffect(() => reportQuestAction('settlement'), [])
  // 월드 보기: 결산 기록과 캐릭터·기록을 고른 월드 몫으로 줄인다. 수익 현황은 이미 줄인 기록을 주고(isScoped),
  // 주간 초기화 직후 팝업은 모든 월드 기록을 주므로 여기서 줄인다
  const { world, resolve } = useWorldScope()
  const allCharacters = useCharacterStore((state) => state.characters)
  const {
    items: dropItems,
    records: allDropRecords,
    history: allIncomeHistory
  } = useDropStore(
    useShallow((state) => ({ items: state.items, records: state.records, history: state.history }))
  )
  const allLedgerEntries = useLedgerStore((state) => state.entries)
  const dropRecords = useMemo(
    () => scopeRecords(allDropRecords, world, resolve),
    [allDropRecords, world, resolve]
  )
  const ledgerEntries = useMemo(
    () => scopeRecords(allLedgerEntries, world, resolve),
    [allLedgerEntries, world, resolve]
  )
  const incomeHistory = useMemo(
    () => scopeIncomeHistory(allIncomeHistory, world, resolve, ledgerEntries),
    [allIncomeHistory, world, resolve, ledgerEntries]
  )
  const record = useMemo(
    () => (isScoped ? recordProp : scopeWeeklyRecord(recordProp, world, resolve, ledgerEntries)),
    [isScoped, recordProp, world, resolve, ledgerEntries]
  )
  // 시즌 보스 가격을 반영한 보스 맵
  const bossMap = useBossMap()

  // 카테고리 아코디언 상태
  const [expandedSection, setExpandedSection] = useState<SectionKey | null>('crystal')
  // 캐릭터별 상세 보스 목록 아코디언 상태 (다중 또는 단일 토글)
  const [expandedCharId, setExpandedCharId] = useState<string | null>(null)

  const toggleSection = (section: SectionKey): void => {
    setExpandedSection((prev) => (prev === section ? null : section))
  }

  const toggleCharDetails = (characterId: string, e: React.MouseEvent): void => {
    e.stopPropagation()
    setExpandedCharId((prev) => (prev === characterId ? null : characterId))
  }

  // 1. 가계부 내역 집계 (해당 주차 범위)
  const { startMs, endMs } = getWeekRangeMs(record.weekKey)
  const weekLedgerEntries = ledgerEntries
    .filter((entry) => {
      const entryMs = new Date(entry.date).getTime()
      return entryMs >= startMs && entryMs < endMs
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

  const totalLedgerIncome = weekLedgerEntries
    .filter((e) => e.type === 'income')
    .reduce((sum, e) => sum + e.amount, 0)
  const totalLedgerExpense = weekLedgerEntries
    .filter((e) => e.type === 'expense')
    .reduce((sum, e) => sum + e.amount, 0)
  const calculatedLedgerNet = totalLedgerIncome - totalLedgerExpense

  // 2. 계산된 금액들 (record.ledgerNet이 0이거나 없을 경우 실제 집계된 calculatedLedgerNet 적용)
  const ledgerNet =
    record.ledgerNet !== undefined && record.ledgerNet !== 0
      ? record.ledgerNet
      : calculatedLedgerNet
  const weeklyBossIncome = record.weeklyBossIncome ?? record.crystalIncome
  const monthlyBossIncome = record.monthlyBossIncome ?? 0
  const totalIncome = record.crystalIncome + record.dropIncome + ledgerNet

  // 3. 캐릭터 맵 (아바타 및 정보 조회용)
  const charMap = new Map(allCharacters.map((c) => [c.id, c]))

  const effectiveBossIncomes = useMemo(() => {
    if (record.bossIncomes && record.bossIncomes.length > 0) {
      return record.bossIncomes
    }
    // 처치 목록이 없는 옛 결산은 현재 캐릭터 기록에서 같은 공용 규칙으로 다시 뽑는다
    return collectScopedWeekClears(allCharacters, world, bossMap, record.weekKey)
  }, [record.bossIncomes, record.weekKey, allCharacters, world, bossMap])

  // 결산한 주의 캐릭터 월드: 처치 기록에 남은 그때 월드, 없으면(예전 결산) 캐릭터의 지금 월드
  const recordedWorlds = latestWorldByCharacter(effectiveBossIncomes)
  const characterWorldOf = (characterId: string): string =>
    resolve(characterId, recordedWorlds.get(characterId))

  const effectiveCharacterIncomes = useMemo(() => {
    if (record.characterIncomes && record.characterIncomes.length > 0) {
      return record.characterIncomes
    }
    if (effectiveBossIncomes.length > 0) {
      const charMapIncomes = new Map<
        string,
        {
          characterId: string
          characterName: string
          crystalIncome: number
          weeklyBossIncome: number
          monthlyBossIncome: number
        }
      >()
      for (const bi of effectiveBossIncomes) {
        const existing = charMapIncomes.get(bi.characterId) ?? {
          characterId: bi.characterId,
          characterName: bi.characterName,
          crystalIncome: 0,
          weeklyBossIncome: 0,
          monthlyBossIncome: 0
        }
        existing.crystalIncome += bi.income
        if (bi.resetType === 'monthly') {
          existing.monthlyBossIncome += bi.income
        } else {
          existing.weeklyBossIncome += bi.income
        }
        charMapIncomes.set(bi.characterId, existing)
      }
      return Array.from(charMapIncomes.values())
    }
    return []
  }, [record.characterIncomes, effectiveBossIncomes])

  // 전체 처치한 총 보스 수 계산
  const isCurrentWeek = record.weekKey === getCurrentWeekKey()
  const totalClearedBossCount =
    effectiveBossIncomes.length > 0
      ? effectiveBossIncomes.length
      : isCurrentWeek
        ? effectiveCharacterIncomes.reduce((sum, ci) => {
            const char = charMap.get(ci.characterId)
            return (
              sum +
              (char?.bosses?.filter((b) => b.isCleared || b.clearState === 'cleared').length ?? 0)
            )
          }, 0)
        : 0

  // 4. 드롭 아이템 내역 집계
  const weekDropRecords = dropRecords.filter((dr) => dr.weekKey === record.weekKey)
  const dropDetails = (
    record.dropItems && record.dropItems.length > 0
      ? record.dropItems.map((di) => {
          const item = dropItems.find((i) => i.id === di.dropItemId)
          const char = charMap.get(di.characterId)
          let partySize = di.partySize
          if (!partySize || partySize <= 1) {
            const unitPrice = item?.price
            if (unitPrice && di.totalPrice > 0 && unitPrice > di.totalPrice) {
              const inferred = Math.round((unitPrice * di.quantity) / di.totalPrice)
              if (
                inferred > 1 &&
                Math.abs(Math.floor((unitPrice * di.quantity) / inferred) - di.totalPrice) < 100
              ) {
                partySize = inferred
              }
            }
          }
          return {
            id: `${di.characterId}-${di.dropItemId}-${di.quantity}-${di.storage ?? ''}`,
            name: di.dropItemName,
            characterName: char?.name ?? '캐릭터',
            worldName: resolve(di.characterId, di.worldName),
            quantity: di.quantity,
            totalPrice: di.totalPrice,
            partySize: Math.max(1, partySize ?? 1),
            memo: di.memo,
            storage: di.storage,
            item
          }
        })
      : weekDropRecords.map((dr) => {
          const item = dropItems.find((i) => i.id === dr.dropItemId)
          const char = charMap.get(dr.characterId)
          const price = isStorageIncomeExcluded(dr.storage)
            ? 0
            : (dr.snapshotPrice ?? item?.price ?? 0)
          const total = Math.floor((price * dr.quantity) / Math.max(1, dr.partySize ?? 1))
          return {
            id: dr.id,
            name: dr.dropItemName ?? item?.name ?? '드롭 아이템',
            characterName: char?.name ?? '캐릭터',
            worldName: resolve(dr.characterId, dr.worldName),
            quantity: dr.quantity,
            totalPrice: total,
            partySize: dr.partySize ?? 1,
            memo: dr.memo,
            storage: dr.storage,
            item
          }
        })
  ).sort((a, b) => b.totalPrice - a.totalPrice)

  // 주차 라벨
  const formattedWeekLabel = weekLabel(record.weekKey)

  return (
    <div
      className="fixed inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 transition-all duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden text-gray-900 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 모달 헤더 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30">
              <Trophy size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base text-gray-900 dark:text-slate-100 flex items-center gap-2">
                수익 결산
                <span className="text-xs font-normal text-gray-600 dark:text-slate-300 bg-gray-200/80 dark:bg-slate-800 px-2.5 py-0.5 rounded-full border border-gray-300/60 dark:border-slate-700">
                  {formattedWeekLabel}
                </span>
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                주간 초기화가 완료되어 결산을 집계했습니다.
              </p>
            </div>
          </div>
          <IconButton icon={X} tone="muted" aria-label="닫기" title="닫기" onClick={onClose} />
        </div>

        {/* 모달 본문 (스크롤 영역) */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 custom-scrollbar">
          {/* 총 수익 히어로 카드 */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-5 text-white shadow-lg shadow-indigo-950/20 dark:shadow-indigo-950/40 border border-blue-400/20">
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-blue-200 uppercase tracking-wider">
                  총 실현 수익
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-black tracking-tight">
                    {formatMeso(totalIncome)}
                  </span>
                  <span className="text-sm text-blue-100 font-medium">메소</span>
                </div>
                <p className="text-[11px] text-blue-200/90 mt-0.5">{formatMesoFull(totalIncome)}</p>
              </div>

              <div className="flex items-center gap-2 bg-black/20 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 self-start sm:self-auto">
                <TrendingUp size={14} className="text-blue-300" />
                <span className="text-xs font-medium text-blue-100">결산 집계 완료</span>
              </div>
            </div>

            {/* 배경 데코레이션 */}
            <div className="absolute -right-8 -bottom-8 w-36 h-36 bg-white/10 rounded-full blur-2xl pointer-events-none" />
          </div>

          {/* 카테고리별 그라데이션 아코디언 카드 3종 */}
          <div className="space-y-3">
            {/* 1. 보스 결정 수익 카드 */}
            <div className="rounded-xl border border-income-200/70 dark:border-income-500/30 bg-gradient-to-r from-income-500/10 via-indigo-500/5 to-income-600/15 dark:from-income-950/40 dark:via-indigo-950/20 dark:to-income-900/30 overflow-hidden shadow-sm transition">
              <button
                type="button"
                onClick={() => toggleSection('crystal')}
                className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-income-500/10 dark:hover:bg-income-500/10 transition text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-income-500/15 text-income-600 dark:text-income-400 border border-income-500/30 shadow-sm">
                    <Gem size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-income-950 dark:text-income-100">
                        결정 수익
                      </span>
                      <Badge variant="tint" tone="blue" leading={<Swords size={11} />}>
                        {effectiveCharacterIncomes.length}개 캐릭터 · 총 {totalClearedBossCount}개
                        처치
                      </Badge>
                    </div>
                    <div className="text-[11px] text-income-700/80 dark:text-income-300/80 flex items-center gap-2 mt-0.5">
                      <span>주간: {formatMeso(weeklyBossIncome)}</span>
                      <span>·</span>
                      <span>월간: {formatMeso(monthlyBossIncome)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="font-extrabold text-sm text-income-600 dark:text-income-400">
                      {formatMeso(record.crystalIncome)}
                    </span>
                    <p className="text-[10px] text-income-700/70 dark:text-income-300/60">
                      {formatMesoFull(record.crystalIncome)}
                    </p>
                  </div>
                  <div className="text-income-500 dark:text-income-400">
                    {expandedSection === 'crystal' ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </div>
                </div>
              </button>

              {/* 결정 세부사항 아코디언 */}
              {expandedSection === 'crystal' && (
                <div className="px-4 pb-4 pt-2 border-t border-income-200/60 dark:border-income-500/20 bg-white/60 dark:bg-slate-900/50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-income-700 dark:text-income-300">
                      캐릭터별 결정 수익 및 보스 처치 현황 (클릭하여 보스 목록 확인)
                    </p>
                    <span className="text-[10px] text-slate-400">
                      총 {totalClearedBossCount}개 보스 처치
                    </span>
                  </div>

                  {effectiveCharacterIncomes.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-slate-400 py-3 text-center">
                      클리어한 보스 결정이 없습니다.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {effectiveCharacterIncomes
                        .slice()
                        .sort((a, b) => b.crystalIncome - a.crystalIncome)
                        .map((ci) => {
                          const char = charMap.get(ci.characterId)
                          const pct =
                            record.crystalIncome > 0
                              ? Math.round((ci.crystalIncome / record.crystalIncome) * 100)
                              : 0

                          // 캐릭터별 처치한 보스 목록 집계 (스냅샷 우선)
                          const charBossIncomes = effectiveBossIncomes.filter(
                            (b) =>
                              b.characterId === ci.characterId ||
                              (Boolean(b.characterName) && b.characterName === ci.characterName)
                          )

                          let weeklyCleared = 0
                          let seasonalCleared = 0
                          let seasonalTotal = 0
                          let monthlyCleared = 0
                          let monthlyLocked = 0
                          let monthlyTotal = 1
                          let charWeeklyIncome = ci.weeklyBossIncome ?? ci.crystalIncome
                          let charMonthlyIncome = ci.monthlyBossIncome ?? 0

                          if (!isCurrentWeek) {
                            // 과거 주차 레코드: 오직 스냅샷 데이터만 참조 (실시간 char.bosses 오염 완전 차단)
                            weeklyCleared = charBossIncomes.filter(
                              (b) => b.resetType === 'weekly'
                            ).length
                            seasonalCleared = charBossIncomes.filter(
                              (b) => b.resetType === 'seasonal'
                            ).length
                            monthlyCleared = charBossIncomes.filter(
                              (b) => b.resetType === 'monthly'
                            ).length

                            seasonalTotal = seasonalCleared > 0 ? seasonalCleared : 0

                            if (monthlyCleared > 0) {
                              monthlyTotal = 1
                            } else {
                              const recordMonth = getMonthKey(record.weekKey)
                              const priorMonthlyCleared = incomeHistory.some((r) => {
                                if (r.weekKey >= record.weekKey) return false
                                return r.bossIncomes?.some((b) => {
                                  const isSameChar =
                                    b.characterId === ci.characterId ||
                                    (Boolean(b.characterName) &&
                                      b.characterName === ci.characterName)
                                  if (!isSameChar || b.resetType !== 'monthly') return false
                                  // 실제 처치 일시(clearedAt)의 KST 월과 기준 월을 정밀 비교
                                  const clearedMonth = b.clearedAt
                                    ? getKstMonthFromIso(b.clearedAt)
                                    : getMonthKey(r.weekKey)
                                  return clearedMonth === recordMonth
                                })
                              })
                              if (priorMonthlyCleared) {
                                monthlyLocked = 1
                                monthlyTotal = 1
                              } else {
                                monthlyTotal = 1
                              }
                            }

                            if (charBossIncomes.length > 0) {
                              // 결산의 주간 보스 수익과 같이 일간 보스도 주간 값에 넣는다 (Main summarizeBossIncomes)
                              charWeeklyIncome = charBossIncomes
                                .filter((b) => b.resetType !== 'monthly')
                                .reduce((sum, b) => sum + b.income, 0)
                              charMonthlyIncome = charBossIncomes
                                .filter((b) => b.resetType === 'monthly')
                                .reduce((sum, b) => sum + b.income, 0)
                            }
                          } else {
                            // 현재 진행 중인 주차 레코드: 실시간 char.bosses 반영
                            if (char?.bosses) {
                              for (const b of char.bosses) {
                                const template = bossMap.get(b.bossKey)
                                if (!template) continue

                                if (template.resetType === 'seasonal') {
                                  seasonalTotal++
                                  if (b.isCleared || b.clearState === 'cleared') seasonalCleared++
                                } else if (template.resetType === 'monthly') {
                                  // 달이 주 중간에 바뀌면 한 주에 지난 달·이번 달 두 번 잡을 수 있어 처치 시각으로 센다
                                  const weekClears = getWeekClearedAts(b, record.weekKey).length
                                  const isLocked =
                                    b.clearState === 'locked' ||
                                    (typeof b.clearedAt === 'string' &&
                                      b.clearedAt.includes('#locked'))
                                  if (weekClears > 0) {
                                    monthlyCleared += weekClears
                                  } else if (isLocked) {
                                    monthlyLocked++
                                  }
                                } else {
                                  if (b.isCleared || b.clearState === 'cleared') weeklyCleared++
                                }
                              }
                            }
                            monthlyTotal = 1
                          }

                          // 캐릭터가 처치한 보스 상세 목록 추출
                          const clearedBossItems = !isCurrentWeek
                            ? charBossIncomes.map((bi) => {
                                const migratedKey = migrateSeasonBossKey(bi.bossKey)
                                const template = bossMap.get(migratedKey)
                                const name = template?.name ?? migratedKey.replace(/\([^)]+\)/, '')
                                const difficulty =
                                  template?.difficulty ??
                                  migratedKey.match(/\(([^)]+)\)/)?.[1] ??
                                  ''

                                let partySize = bi.partySize
                                if (!partySize || partySize <= 0) {
                                  if (template && template.price > 0 && bi.income > 0) {
                                    const inferred = Math.round(template.price / bi.income)
                                    if (
                                      inferred >= 1 &&
                                      inferred <= 6 &&
                                      Math.abs(Math.floor(template.price / inferred) - bi.income) <
                                        100
                                    ) {
                                      partySize = inferred
                                    }
                                  }
                                }
                                if (!partySize || partySize <= 0) {
                                  const charBoss = char?.bosses.find(
                                    (b) => b.bossKey === migratedKey
                                  )
                                  partySize = charBoss?.partySize ?? 1
                                }

                                return {
                                  id: `${migratedKey}__${bi.clearedAt}`,
                                  key: migratedKey,
                                  name,
                                  difficulty,
                                  imageUrl: getBossImageUrl(name),
                                  income: bi.income,
                                  partySize: Math.max(1, partySize),
                                  resetType: bi.resetType
                                }
                              })
                            : (char?.bosses ?? []).flatMap((b) => {
                                const template = bossMap.get(b.bossKey)
                                // 월간 보스는 이번 주 처치 시각마다 넣는다 (지난 주에 잡은 잠금 기록은 이번 주 수익이 아니다)
                                const clearedAts =
                                  template?.resetType === 'monthly'
                                    ? getWeekClearedAts(b, record.weekKey)
                                    : b.isCleared || b.clearState === 'cleared'
                                      ? [b.clearedAt ?? '']
                                      : []
                                const name = template?.name ?? b.bossKey.replace(/\([^)]+\)/, '')
                                const difficulty = template?.difficulty ?? ''
                                const price = template?.price ?? 0
                                const partySize = Math.max(1, b.partySize ?? 1)
                                const income = Math.floor(price / partySize)
                                return clearedAts.map((clearedAt) => ({
                                  id: `${b.bossKey}__${clearedAt}`,
                                  key: b.bossKey,
                                  name,
                                  difficulty,
                                  imageUrl: getBossImageUrl(name),
                                  income,
                                  partySize,
                                  resetType: template?.resetType ?? 'weekly'
                                }))
                              })

                          // 1열: 주간·일간 보스, 2열: 월간 보스 | 시즌 보스 (일간 보스도 합계에 들어가므로 목록에 보인다)
                          const weeklyClearedList = clearedBossItems
                            .filter((b) => b.resetType === 'weekly' || b.resetType === 'daily')
                            .sort((a, b) => b.income - a.income)
                          const specialClearedList = clearedBossItems
                            .filter((b) => b.resetType === 'monthly' || b.resetType === 'seasonal')
                            .sort((a, b) => b.income - a.income)

                          const isCharExpanded = expandedCharId === ci.characterId

                          return (
                            <div
                              key={ci.characterId}
                              className={`rounded-xl border transition-all duration-150 overflow-hidden ${
                                isCharExpanded
                                  ? 'bg-income-50/50 dark:bg-slate-800 border-income-300 dark:border-income-500/50 shadow-md'
                                  : 'bg-white dark:bg-slate-800/90 border-income-100 dark:border-income-500/20 shadow-sm hover:border-income-300 dark:hover:border-income-500/40 cursor-pointer'
                              }`}
                              onClick={(e) => toggleCharDetails(ci.characterId, e)}
                            >
                              {/* 캐릭터 헤더 카드 */}
                              <div className="flex items-center justify-between p-3 select-none">
                                <div className="flex items-center gap-3 min-w-0">
                                  {/* 캐릭터 얼굴 */}
                                  <div className="w-12 h-12 rounded-xl bg-slate-850 dark:bg-slate-950 flex items-center justify-center shrink-0 border border-income-200/80 dark:border-income-500/30 overflow-hidden shadow-inner relative">
                                    {char?.avatarUrl ? (
                                      <CharacterImage
                                        face
                                        src={char.avatarUrl}
                                        alt={ci.characterName}
                                        className={CHARACTER_FACE_CLASS}
                                      />
                                    ) : (
                                      <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-base shadow">
                                        {(ci.characterName || '?').slice(0, 1)}
                                      </div>
                                    )}
                                  </div>

                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-sm text-gray-900 dark:text-slate-100 truncate">
                                        {ci.characterName ||
                                          charMap.get(ci.characterId)?.name ||
                                          '알 수 없는 캐릭터'}
                                      </span>
                                      <WorldLabel worldName={characterWorldOf(ci.characterId)} />

                                      {/* 1. 주간 보스 처치 캡슐 (클리어 기록이 있을 때만 분모 12로 표시) */}
                                      {weeklyCleared > 0 && (
                                        <BossCycleBadge
                                          cycle="weekly"
                                          cleared={weeklyCleared}
                                          total={12}
                                        />
                                      )}
                                      {/* 2. 시즌 보스 처치 캡슐 */}
                                      {seasonalTotal > 0 && (
                                        <BossCycleBadge
                                          cycle="seasonal"
                                          cleared={seasonalCleared}
                                          total={seasonalTotal}
                                        />
                                      )}
                                      {/* 3. 월간 보스 처치 캡슐 (달이 주 중간에 바뀌어 두 번 잡은 주는 2/2, 이전 주 처치로 잠긴 월간은 회색 1/1, 미처치는 흐린 0/1) */}
                                      {monthlyTotal > 0 &&
                                        (monthlyCleared > 0 ? (
                                          <BossCycleBadge
                                            cycle="monthly"
                                            cleared={monthlyCleared}
                                            total={monthlyCleared}
                                          />
                                        ) : (
                                          <BossCycleBadge
                                            cycle="monthly"
                                            cleared={monthlyLocked > 0 ? 1 : 0}
                                            total={1}
                                            carryover={monthlyLocked > 0}
                                          />
                                        ))}
                                    </div>
                                    <div className="text-[11px] text-gray-500 dark:text-slate-400 flex items-center gap-1.5 mt-1">
                                      <span>주간 {formatMeso(charWeeklyIncome)}</span>
                                      {charMonthlyIncome > 0 ? (
                                        <span>· 월간 {formatMeso(charMonthlyIncome)}</span>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2.5 shrink-0">
                                  <div className="text-right">
                                    <span className="font-extrabold text-sm text-income-600 dark:text-income-400">
                                      {formatMeso(ci.crystalIncome)}
                                    </span>
                                    <span className="text-[11px] font-medium text-income-600/80 dark:text-income-400/80 block">
                                      {pct}%
                                    </span>
                                  </div>
                                  <div className="text-slate-400">
                                    {isCharExpanded ? (
                                      <ChevronUp size={16} />
                                    ) : (
                                      <ChevronDown size={16} />
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* 캐릭터별 처치 보스 사진 행별 나열 (주간 보스 / 월간·시즌 보스) */}
                              <Collapsible open={isCharExpanded}>
                                <div className="px-3 pb-3.5 pt-2 border-t border-income-200/50 dark:border-slate-700/60 bg-income-50/30 dark:bg-slate-900/60 space-y-3.5">
                                  {/* 주간 보스 */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between pb-1 border-b border-income-200/50 dark:border-slate-700/60">
                                      <span className="text-[11px] font-bold text-income-600 dark:text-income-400 flex items-center gap-1">
                                        <Crown size={13} /> 주간·일간 보스 (
                                        {weeklyClearedList.length}개)
                                      </span>
                                      <span className="text-[10px] text-income-600/90 dark:text-income-400/90 font-bold">
                                        {formatMeso(
                                          weeklyClearedList.reduce((sum, b) => sum + b.income, 0)
                                        )}
                                      </span>
                                    </div>

                                    {weeklyClearedList.length === 0 ? (
                                      charWeeklyIncome > 0 ? (
                                        <p className="text-[11px] text-income-700/80 dark:text-income-300/80 py-2 px-3 text-center bg-income-500/10 dark:bg-income-950/40 rounded-lg border border-income-200/60 dark:border-income-500/20 font-medium">
                                          과거 기록으로 상세 보스 목록이 저장되지 않았습니다 (주간
                                          수익: {formatMeso(charWeeklyIncome)})
                                        </p>
                                      ) : (
                                        <p className="text-[11px] text-slate-400 py-1.5 text-center">
                                          처치한 주간 보스가 없습니다.
                                        </p>
                                      )
                                    ) : (
                                      <div className="grid grid-cols-2 gap-2">
                                        {weeklyClearedList.map((boss) => (
                                          <div
                                            key={boss.id}
                                            className="flex items-center justify-between p-2 rounded-lg bg-white/95 dark:bg-slate-800/95 border border-income-100 dark:border-slate-700/80 shadow-2xs"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <div className="w-7 h-7 rounded-md bg-slate-850 dark:bg-slate-950 flex items-center justify-center shrink-0 border border-income-200/60 dark:border-income-500/30 overflow-hidden">
                                                {boss.imageUrl ? (
                                                  <img
                                                    src={boss.imageUrl}
                                                    alt={boss.name}
                                                    className="w-full h-full object-contain p-0.5"
                                                  />
                                                ) : (
                                                  <Crown size={13} className="text-amber-400" />
                                                )}
                                              </div>
                                              <div className="min-w-0">
                                                <span className="font-semibold text-xs text-gray-900 dark:text-slate-100 truncate block">
                                                  {boss.name}
                                                </span>
                                                <div className="flex items-center gap-1 mt-0.5 flex-nowrap">
                                                  {boss.difficulty && (
                                                    <DifficultyBadge difficulty={boss.difficulty} />
                                                  )}
                                                  <PartyBadge partySize={boss.partySize} />
                                                </div>
                                              </div>
                                            </div>
                                            <span className="font-bold text-[11px] text-income-600 dark:text-income-400 shrink-0 ml-1.5">
                                              {formatMeso(boss.income)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  {/* 월간 보스 | 시즌 보스 */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between pb-1 border-b border-purple-200/50 dark:border-slate-700/60">
                                      <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1">
                                        <Sparkles size={13} /> 월간 / 시즌 보스 (
                                        {specialClearedList.length}개)
                                      </span>
                                      <span className="text-[10px] text-purple-600/90 dark:text-purple-400/90 font-bold">
                                        {formatMeso(
                                          specialClearedList.reduce((sum, b) => sum + b.income, 0)
                                        )}
                                      </span>
                                    </div>

                                    {specialClearedList.length === 0 ? (
                                      <p className="text-[11px] text-slate-400 py-1.5 text-center">
                                        처치한 월간/시즌 보스가 없습니다.
                                      </p>
                                    ) : (
                                      <div className="grid grid-cols-2 gap-2">
                                        {specialClearedList.map((boss) => (
                                          <div
                                            key={boss.id}
                                            className="flex items-center justify-between p-2 rounded-lg bg-white/95 dark:bg-slate-800/95 border border-purple-100 dark:border-slate-700/80 shadow-2xs"
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <div className="w-7 h-7 rounded-md bg-slate-850 dark:bg-slate-950 flex items-center justify-center shrink-0 border border-purple-200/60 dark:border-purple-500/30 overflow-hidden">
                                                {boss.imageUrl ? (
                                                  <img
                                                    src={boss.imageUrl}
                                                    alt={boss.name}
                                                    className="w-full h-full object-contain p-0.5"
                                                  />
                                                ) : (
                                                  <Crown size={13} className="text-purple-400" />
                                                )}
                                              </div>
                                              <div className="min-w-0">
                                                <div className="flex items-center gap-1.5 flex-nowrap">
                                                  <span className="font-semibold text-xs text-gray-900 dark:text-slate-100 truncate block">
                                                    {boss.name}
                                                  </span>
                                                  <BossCycleTag
                                                    cycle={
                                                      boss.resetType === 'monthly'
                                                        ? 'monthly'
                                                        : 'seasonal'
                                                    }
                                                  />
                                                </div>
                                                <div className="flex items-center gap-1 mt-0.5 flex-nowrap">
                                                  {boss.difficulty && (
                                                    <DifficultyBadge difficulty={boss.difficulty} />
                                                  )}
                                                  <PartyBadge partySize={boss.partySize} />
                                                </div>
                                              </div>
                                            </div>
                                            <span className="font-bold text-[11px] text-purple-600 dark:text-purple-400 shrink-0 ml-1.5">
                                              {formatMeso(boss.income)}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </Collapsible>
                            </div>
                          )
                        })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. 드롭 아이템 수익 카드 */}
            <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-emerald-600/15 dark:from-emerald-950/40 dark:via-teal-950/20 dark:to-emerald-900/30 overflow-hidden shadow-sm transition">
              <button
                type="button"
                onClick={() => toggleSection('drop')}
                className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-emerald-500/10 dark:hover:bg-emerald-500/10 transition text-left"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shadow-sm">
                    <Package size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-emerald-950 dark:text-emerald-100">
                        드롭 아이템 수익
                      </span>
                      <Badge variant="tint" tone="emerald">
                        {dropDetails.length}건 획득
                      </Badge>
                    </div>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
                      파티원 수 분배가 반영된 정산 금액입니다.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                      {formatMeso(record.dropIncome)}
                    </span>
                    <p className="text-[10px] text-emerald-700/70 dark:text-emerald-300/60">
                      {formatMesoFull(record.dropIncome)}
                    </p>
                  </div>
                  <div className="text-emerald-500 dark:text-emerald-400">
                    {expandedSection === 'drop' ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </div>
                </div>
              </button>

              {/* 드롭 세부사항 아코디언 */}
              {expandedSection === 'drop' && (
                <div className="px-4 pb-4 pt-2 border-t border-emerald-200/60 dark:border-emerald-500/20 bg-white/60 dark:bg-slate-900/50 space-y-2.5">
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    획득 드롭 아이템 목록
                  </p>
                  {dropDetails.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-slate-400 py-3 text-center">
                      등록된 드롭 아이템이 없습니다.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {dropDetails.map((item) => {
                        const iconSrc = getDropImage(item.name)
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-800/90 border border-emerald-100 dark:border-emerald-500/20 shadow-sm hover:border-emerald-300 dark:hover:border-emerald-500/40 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 h-11 rounded-xl bg-slate-850 dark:bg-slate-950 flex items-center justify-center shrink-0 border border-emerald-200/80 dark:border-emerald-500/30 overflow-hidden shadow-inner">
                                {iconSrc ? (
                                  <img
                                    src={iconSrc}
                                    alt={item.name}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shrink-0 shadow">
                                    <Coins size={18} />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-sm text-gray-900 dark:text-slate-100 truncate">
                                    {item.name}
                                  </span>
                                  {item.quantity > 1 && (
                                    <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.2 rounded-md font-bold border border-emerald-300/60 dark:border-emerald-500/30">
                                      x{item.quantity}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 flex items-center gap-1.5 mt-0.5">
                                  <CharacterWorldTag
                                    name={item.characterName}
                                    worldName={item.worldName}
                                  />
                                  <span>{item.partySize}인 분배</span>
                                  {item.memo && <span>({item.memo})</span>}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              {storageAmountLabel(item.storage) ? (
                                // 보관함 아이템은 수익이 아니므로 0 대신 상태를 보여 준다
                                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                  {storageAmountLabel(item.storage)}
                                </span>
                              ) : (
                                <>
                                  <span className="font-extrabold text-sm text-emerald-600 dark:text-emerald-400">
                                    {formatMeso(item.totalPrice)}
                                  </span>
                                  <span className="text-[10px] text-emerald-700/70 dark:text-emerald-300/60 block">
                                    {formatMesoFull(item.totalPrice)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. 가계부 순수익 카드 (주황색 / 앰버 테마) */}
            <div className="rounded-xl border border-amber-200/70 dark:border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-amber-600/15 dark:from-amber-950/40 dark:via-orange-950/20 dark:to-amber-900/30 overflow-hidden shadow-sm transition">
              <button
                type="button"
                onClick={() => toggleSection('ledger')}
                className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-amber-500/10 dark:hover:bg-amber-500/10 transition text-left"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2.5 rounded-xl border shadow-sm ${
                      ledgerNet >= 0
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                    }`}
                  >
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-amber-950 dark:text-amber-100">
                        가계부 순수익
                      </span>
                      <Badge variant="tint" tone="amber">
                        {weekLedgerEntries.length}건 기록
                      </Badge>
                    </div>
                    <div className="text-[11px] text-amber-700/80 dark:text-amber-300/80 flex items-center gap-2 mt-0.5">
                      <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5 font-medium">
                        <ArrowUpRight size={13} /> 수입 {formatMeso(totalLedgerIncome)}
                      </span>
                      <span>·</span>
                      <span className="text-rose-600 dark:text-rose-400 flex items-center gap-0.5 font-medium">
                        <ArrowDownRight size={13} /> 지출 {formatMeso(totalLedgerExpense)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span
                      className={`font-extrabold text-sm ${
                        ledgerNet > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : ledgerNet < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-700 dark:text-slate-300'
                      }`}
                    >
                      {ledgerNet > 0 ? `+${formatMeso(ledgerNet)}` : formatMeso(ledgerNet)}
                    </span>
                    <p className="text-[10px] text-amber-700/70 dark:text-amber-300/60">
                      {formatMesoFull(ledgerNet)}
                    </p>
                  </div>
                  <div className="text-amber-500 dark:text-amber-400">
                    {expandedSection === 'ledger' ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </div>
                </div>
              </button>

              {/* 가계부 세부사항 아코디언 */}
              {expandedSection === 'ledger' && (
                <div className="px-4 pb-4 pt-2 border-t border-amber-200/60 dark:border-amber-500/20 bg-white/60 dark:bg-slate-900/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      카테고리별 타임라인 내역
                    </p>
                    <span className="text-[10px] text-amber-700/80 dark:text-amber-300/70">
                      총 {weekLedgerEntries.length}건 기록
                    </span>
                  </div>

                  {weekLedgerEntries.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-slate-400 py-3 text-center">
                      등록된 가계부 내역이 없습니다.
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                      {(() => {
                        // 1. 카테고리별 그룹화 (수입/지출 분리)
                        interface CategoryGroup {
                          key: string
                          category: string
                          type: 'income' | 'expense'
                          totalAmount: number
                          entries: typeof weekLedgerEntries
                        }

                        const categoryGroupsMap = new Map<string, CategoryGroup>()
                        for (const entry of weekLedgerEntries) {
                          const key = `${entry.type}-${entry.category}`
                          const existing = categoryGroupsMap.get(key)
                          if (existing) {
                            existing.totalAmount += entry.amount
                            existing.entries.push(entry)
                          } else {
                            categoryGroupsMap.set(key, {
                              key,
                              category: entry.category,
                              type: entry.type,
                              totalAmount: entry.amount,
                              entries: [entry]
                            })
                          }
                        }

                        const categoryGroups = Array.from(categoryGroupsMap.values()).sort(
                          (a, b) => b.totalAmount - a.totalAmount
                        )

                        return categoryGroups.map((group) => {
                          const isIncome = group.type === 'income'
                          return (
                            <div
                              key={group.key}
                              className="p-3 rounded-xl bg-white dark:bg-slate-800/95 border border-amber-200/80 dark:border-amber-500/25 shadow-xs space-y-2.5"
                            >
                              {/* 카테고리 카드 헤더 */}
                              <div className="flex items-center justify-between pb-1.5 border-b border-amber-100 dark:border-slate-700/60">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                      isIncome
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                    }`}
                                  >
                                    {isIncome ? '수입' : '지출'}
                                  </span>
                                  <span className="font-bold text-xs text-gray-900 dark:text-slate-100">
                                    {group.category}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-medium ml-1">
                                    {group.entries.length}건
                                  </span>
                                </div>

                                <span
                                  className={`font-extrabold text-xs ${
                                    isIncome
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {isIncome ? '+' : '-'}
                                  {formatMeso(group.totalAmount)}
                                </span>
                              </div>

                              {/* 카테고리 내 타임라인 (시간 -> 캐릭터이름 -> 메모) */}
                              <div className="relative pl-3.5 ml-1 border-l-2 border-amber-200/80 dark:border-slate-700 space-y-2">
                                {group.entries.map((entry) => {
                                  const char = entry.characterId
                                    ? charMap.get(entry.characterId)
                                    : undefined
                                  return (
                                    <div
                                      key={entry.id}
                                      className="relative flex items-center justify-between text-xs py-0.5"
                                    >
                                      {/* 타임라인 점 */}
                                      <div
                                        className={`absolute -left-[18px] w-2 h-2 rounded-full border border-white dark:border-slate-800 ${
                                          isIncome ? 'bg-emerald-500' : 'bg-rose-500'
                                        }`}
                                      />

                                      <div className="flex items-center gap-1.5 min-w-0 pr-2 flex-wrap">
                                        {/* 1. 날짜 및 시간 구분 (동일 베이스라인 인라인 정렬) */}
                                        {(() => {
                                          const { date, time } = formatLedgerEntryTime(entry.date)
                                          return (
                                            <span className="text-[10.5px] leading-none shrink-0 inline-flex items-baseline">
                                              <span className="font-bold text-amber-950 dark:text-amber-200">
                                                {date}
                                              </span>
                                              {time && (
                                                <span className="ml-1 text-amber-700/60 dark:text-amber-400/60 font-normal">
                                                  {time}
                                                </span>
                                              )}
                                            </span>
                                          )
                                        })()}
                                        {/* 2. 캐릭터 이름 */}
                                        {char?.name && (
                                          <CharacterWorldTag
                                            name={char.name}
                                            worldName={resolve(entry.characterId, entry.worldName)}
                                          />
                                        )}
                                        {/* 3. 메모 */}
                                        {entry.description && (
                                          <span className="text-gray-800 dark:text-slate-200 font-medium truncate max-w-[200px] text-[11px]">
                                            {entry.description}
                                          </span>
                                        )}
                                      </div>

                                      <span
                                        className={`font-bold text-[11px] shrink-0 ${
                                          isIncome
                                            ? 'text-emerald-600/90 dark:text-emerald-400/90'
                                            : 'text-rose-600/90 dark:text-rose-400/90'
                                        }`}
                                      >
                                        {isIncome ? '+' : '-'}
                                        {formatMeso(entry.amount)}
                                      </span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 모달 하단 푸터 액션 */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-gray-100 dark:border-slate-800 bg-gray-50/90 dark:bg-slate-900/90">
          {onNavigateIncome ? (
            <button
              type="button"
              onClick={() => {
                onClose()
                onNavigateIncome()
              }}
              className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline flex items-center gap-1.5 transition font-semibold"
            >
              <Coins size={14} />
              수익 분석 페이지로 이동
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold shadow-md shadow-blue-600/20 dark:shadow-blue-900/30 transition active:scale-95"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  )
}

/** 캐릭터 이름 옆 월드 표시 (아이콘 + 월드 이름, 월드를 모르면 보이지 않는다) */
function WorldLabel({ worldName }: { worldName: string }): React.JSX.Element | null {
  if (!worldName) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-gray-500 dark:text-slate-400">
      <WorldIcon worldName={worldName} size={11} />
      {worldName}
    </span>
  )
}
