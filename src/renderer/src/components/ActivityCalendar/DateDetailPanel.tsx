import React, { useEffect, useMemo, useState } from 'react'
import Collapsible from '../Common/Collapsible'
import WorldIcon from '../Common/WorldIcon'
import type {
  CalendarBossActivity,
  CalendarDropActivity,
  CalendarLedgerActivity,
  DayActivitySummary
} from '../../utils/calendarData'
import { formatMeso, formatMesoFull } from '../../utils/incomeCalculator'
import { CHARACTER_FACE_CLASS } from '../../utils/characterFace'
import CharacterImage from '../Common/CharacterImage'
import { getDropImage } from '../../utils/dropItemImage'
import { getBossImageUrl } from '../../registries/boss'
import {
  X,
  ChevronDown,
  ChevronUp,
  Gem,
  Package,
  BookOpen,
  ArrowUpRight,
  ArrowDownRight,
  Crown,
  Coins,
  Wallet,
  Sparkles
} from 'lucide-react'
import { DifficultyBadge, PartyBadge } from '../../design-system'
import { storageAmountLabel } from '@shared/dropStorage'

interface DateDetailPanelProps {
  day: DayActivitySummary | null
  onClose: () => void
}

interface CharacterScoreboardGroup {
  characterId: string
  characterName: string
  characterAvatarUrl?: string | null
  characterClass?: string | null
  characterWorldName?: string | null
  isAccountCommon?: boolean
  bossIncome: number
  dropIncome: number
  ledgerIncome: number
  totalIncome: number
  bosses: CalendarBossActivity[]
  drops: CalendarDropActivity[]
  ledgers: CalendarLedgerActivity[]
}

const DAY_OF_WEEK_KO = ['일', '월', '화', '수', '목', '금', '토']

export const DateDetailPanel: React.FC<DateDetailPanelProps> = ({ day, onClose }) => {
  // 열려있는 캐릭터 카드 ID 세트
  const [expandedCharIds, setExpandedCharIds] = useState<Set<string>>(new Set())

  // ESC 키로 모달 닫기
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // 캐릭터별 활동 및 카테고리별 수익 집계
  const characterGroups = useMemo<CharacterScoreboardGroup[]>(() => {
    if (!day) return []
    const map = new Map<string, CharacterScoreboardGroup>()

    for (const item of day.items) {
      const isCommon = !item.characterId || item.characterId === '__account__'
      const charKey: string = isCommon ? '__account__' : (item.characterId as string)

      if (!map.has(charKey)) {
        map.set(charKey, {
          characterId: charKey,
          characterName: isCommon ? '공통 / 계정 활동' : (item.characterName ?? '캐릭터'),
          characterAvatarUrl: isCommon ? undefined : item.characterAvatarUrl,
          characterClass: isCommon ? undefined : item.characterClass,
          characterWorldName: isCommon ? undefined : item.characterWorldName,
          isAccountCommon: isCommon,
          bossIncome: 0,
          dropIncome: 0,
          ledgerIncome: 0,
          totalIncome: 0,
          bosses: [],
          drops: [],
          ledgers: []
        })
      }

      const g = map.get(charKey)!
      if (item.type === 'boss') {
        g.bosses.push(item)
        g.bossIncome += item.income
        g.totalIncome += item.income
      } else if (item.type === 'drop') {
        g.drops.push(item)
        g.dropIncome += item.totalPrice
        g.totalIncome += item.totalPrice
      } else if (item.type === 'ledger') {
        g.ledgers.push(item)
        const net = item.ledgerType === 'income' ? item.amount : -item.amount
        g.ledgerIncome += net
        g.totalIncome += net
      }
    }

    // 정렬: 총 수익 내림차순, 공통 계정은 맨 뒤
    return Array.from(map.values()).sort((a, b) => {
      if (a.isAccountCommon) return 1
      if (b.isAccountCommon) return -1
      return b.totalIncome - a.totalIncome
    })
  }, [day])

  // day 변경 시 모든 캐릭터 카드 기본 펼침
  useEffect(() => {
    if (characterGroups.length > 0) {
      setExpandedCharIds(new Set(characterGroups.map((g) => g.characterId)))
    }
  }, [characterGroups])

  const toggleChar = (charId: string): void => {
    setExpandedCharIds((prev) => {
      const next = new Set(prev)
      if (next.has(charId)) next.delete(charId)
      else next.add(charId)
      return next
    })
  }

  if (!day) return null

  const dayOfWeekStr = DAY_OF_WEEK_KO[day.dayOfWeek]

  return (
    <div
      className="fixed inset-0 bg-black/45 dark:bg-black/65 backdrop-blur-[2px] flex items-center justify-center z-50 p-4 transition-all duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 animate-in fade-in zoom-in-95 duration-150 p-4 sm:p-5 gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── 1. 일간 총 실현 수익 히어로 카드 (좌: 큰 날짜, 우: 일간 수익 텍스트 및 금액) ── */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-4 sm:p-5 text-white shadow-lg shadow-indigo-950/20 dark:shadow-indigo-950/40 border border-blue-400/20 shrink-0">
          <div className="relative z-10 flex items-center justify-between gap-3">
            {/* Left: 년도와 월/일이 분리된 날짜 영역 (타일 제거, 년도 확대) */}
            <div className="min-w-0">
              <span className="text-sm font-extrabold text-blue-200 tracking-wider block mb-0.5">
                {day.year}년
              </span>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-2xl sm:text-3xl font-black text-white tracking-tight drop-shadow-xs">
                  {day.month}월 {day.day}일
                </span>
                <span className="text-xs font-black px-2.5 py-0.5 rounded-lg bg-white/20 backdrop-blur-xs text-white border border-white/25 shadow-2xs">
                  {dayOfWeekStr}요일
                </span>
                {day.isToday && (
                  <span className="text-[10px] bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 px-2.5 py-0.5 rounded-full font-black shadow-xs tracking-tight">
                    오늘
                  </span>
                )}
              </div>
            </div>

            {/* Right: 일간 수익 라벨 & 수익 금액 & 닫기 버튼 */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <span className="text-xs font-bold text-blue-200 uppercase tracking-wider block mb-0.5">
                  일간 총 실현 수익
                </span>
                <div className="flex items-baseline justify-end gap-1.5">
                  <span className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                    {day.totalIncome > 0
                      ? `+${formatMeso(day.totalIncome)}`
                      : formatMeso(day.totalIncome)}
                  </span>
                  <span className="text-xs sm:text-sm text-blue-100 font-bold">메소</span>
                </div>
                <p className="text-[11px] text-blue-200/90 font-medium mt-0.5">
                  {formatMesoFull(day.totalIncome)}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-white/75 hover:text-white hover:bg-white/20 rounded-xl transition ml-1 shrink-0"
                title="닫기"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* 배경 데코레이션 */}
          <div className="absolute -right-8 -bottom-8 w-36 h-36 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        </div>

        {/* ── 2. 모달 본문 (스크롤 영역) ── */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
          {characterGroups.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center text-center text-slate-700 dark:text-slate-300">
              <Sparkles size={44} className="mb-2 opacity-30 text-amber-500" />
              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                기록된 활동 내역이 없습니다.
              </p>
            </div>
          ) : (
            characterGroups.map((cg) => {
              const isExpanded = expandedCharIds.has(cg.characterId)

              return (
                <div
                  key={cg.characterId}
                  className={`rounded-2xl border shadow-sm overflow-hidden transition ${
                    cg.isAccountCommon
                      ? 'border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900'
                      : 'border-indigo-200/80 dark:border-indigo-900/60 bg-white dark:bg-slate-900'
                  }`}
                >
                  {/* ── 캐릭터 헤더 (산뜻한 컬러 톤) ── */}
                  <button
                    type="button"
                    onClick={() => toggleChar(cg.characterId)}
                    className={`w-full p-3.5 flex flex-col gap-2 text-left transition ${
                      cg.isAccountCommon
                        ? 'bg-gradient-to-r from-amber-50/80 via-orange-50/50 to-amber-50/30 dark:from-slate-800 dark:via-amber-950/40 dark:to-slate-800 hover:from-amber-100/80'
                        : 'bg-gradient-to-r from-indigo-50/80 via-blue-50/50 to-indigo-50/30 dark:from-slate-800 dark:via-indigo-950/40 dark:to-slate-800 hover:from-indigo-100/80'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center gap-3 min-w-0">
                        {/* 캐릭터 아바타 (카드 테마와 어울리는 은은한 그라데이션 백플레이트) */}
                        {cg.isAccountCommon ? (
                          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-100 via-orange-50 to-amber-100 dark:from-slate-900 dark:via-amber-950/60 dark:to-slate-900 flex items-center justify-center text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700 shrink-0 shadow-2xs">
                            <Wallet size={20} />
                          </div>
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-100 via-blue-50 to-indigo-100 dark:from-slate-900 dark:via-indigo-950/70 dark:to-slate-900 flex items-center justify-center shrink-0 border border-indigo-200 dark:border-indigo-700/70 overflow-hidden shadow-2xs relative">
                            {cg.characterAvatarUrl ? (
                              <CharacterImage
                                face
                                src={cg.characterAvatarUrl}
                                alt={cg.characterName}
                                className={CHARACTER_FACE_CLASS}
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white font-bold text-base shadow">
                                {(cg.characterName || '?').slice(0, 1)}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {cg.characterName}
                            </span>
                            {cg.characterWorldName && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                <WorldIcon worldName={cg.characterWorldName} size={12} />
                                {cg.characterWorldName}
                              </span>
                            )}
                            {cg.characterClass && (
                              <span className="text-[10px] text-blue-900 dark:text-blue-200 bg-blue-100/90 dark:bg-blue-950/80 border border-blue-200/80 dark:border-blue-800/60 px-1.5 py-0.5 rounded-md font-bold">
                                {cg.characterClass}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 캐릭터 총 수익 */}
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`font-black text-sm block ${
                            cg.totalIncome > 0
                              ? 'text-income-600 dark:text-income-400'
                              : cg.totalIncome < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-700 dark:text-slate-300 font-bold'
                          }`}
                        >
                          {cg.totalIncome > 0
                            ? `+${formatMeso(cg.totalIncome)}`
                            : formatMeso(cg.totalIncome)}
                        </span>
                        <div className="text-slate-500 dark:text-slate-400">
                          {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                        </div>
                      </div>
                    </div>

                    {/* ── 각 카테고리별 수익 요약 칩 바 ── */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {/* 보스 수익 칩 */}
                      {cg.bosses.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold bg-income-50 dark:bg-income-950/70 text-income-700 dark:text-income-300 border border-income-300/80 dark:border-income-800/70 shadow-2xs">
                          <Gem size={12} className="text-income-500" />
                          <span>보스 +{formatMeso(cg.bossIncome)}</span>
                          <span className="text-[10px] font-normal opacity-85">
                            ({cg.bosses.length}회)
                          </span>
                        </span>
                      )}

                      {/* 드롭 수익 칩 */}
                      {cg.drops.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800/70 shadow-2xs">
                          <Package size={12} className="text-emerald-500" />
                          <span>드롭 +{formatMeso(cg.dropIncome)}</span>
                          <span className="text-[10px] font-normal opacity-85">
                            ({cg.drops.length}건)
                          </span>
                        </span>
                      )}

                      {/* 가계부 수익 칩 */}
                      {cg.ledgers.length > 0 && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold border shadow-2xs ${
                            cg.ledgerIncome >= 0
                              ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300/80 dark:border-amber-800/70'
                              : 'bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-300/80 dark:border-rose-800/70'
                          }`}
                        >
                          <BookOpen size={12} className="text-amber-500" />
                          <span>
                            가계부{' '}
                            {cg.ledgerIncome > 0
                              ? `+${formatMeso(cg.ledgerIncome)}`
                              : formatMeso(cg.ledgerIncome)}
                          </span>
                          <span className="text-[10px] font-normal opacity-85">
                            ({cg.ledgers.length}건)
                          </span>
                        </span>
                      )}
                    </div>
                  </button>

                  {/* ── 캐릭터 내부 카테고리별 상세 아코디언 콘텐츠 ── */}
                  <Collapsible open={isExpanded}>
                    <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5 bg-white dark:bg-slate-900/60">
                      {/* 1. 보스 결정 섹션 */}
                      {cg.bosses.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between pb-1 border-b border-income-200 dark:border-slate-700/60">
                            <span className="text-xs font-bold text-income-700 dark:text-income-400 flex items-center gap-1.5">
                              <Crown size={14} /> 보스 결정
                            </span>
                            <span className="text-xs text-income-700 dark:text-income-400 font-black">
                              +{formatMeso(cg.bossIncome)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {cg.bosses.map((boss) => {
                              const bossImg = getBossImageUrl(boss.bossName)
                              return (
                                <div
                                  key={boss.id}
                                  className="flex items-center justify-between p-2 rounded-xl bg-income-50/40 dark:bg-slate-800/90 border border-income-200/80 dark:border-slate-700 shadow-2xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-income-100 to-income-100 dark:from-slate-900 dark:to-income-950 flex items-center justify-center shrink-0 border border-income-200/80 dark:border-income-800/60 overflow-hidden shadow-2xs">
                                      {bossImg ? (
                                        <img
                                          src={bossImg}
                                          alt={boss.bossName}
                                          className="w-full h-full object-contain p-0.5"
                                        />
                                      ) : (
                                        <Crown size={14} className="text-amber-500" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate block">
                                        {boss.bossName}
                                      </span>
                                      <div className="flex items-center gap-1 mt-0.5 flex-nowrap">
                                        {boss.difficulty && (
                                          <DifficultyBadge difficulty={boss.difficulty} size="sm" />
                                        )}
                                        <PartyBadge partySize={boss.partySize} />
                                      </div>
                                    </div>
                                  </div>
                                  <span className="font-bold text-xs text-income-700 dark:text-income-400 shrink-0 ml-1.5">
                                    +{formatMeso(boss.income)}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* 2. 드롭 아이템 섹션 (3열 나열) */}
                      {cg.drops.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between pb-1 border-b border-emerald-200 dark:border-slate-700/60">
                            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                              <Package size={14} /> 드롭 아이템
                            </span>
                            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-black">
                              +{formatMeso(cg.dropIncome)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {cg.drops.map((item) => {
                              const iconSrc = item.iconUrl || getDropImage(item.dropItemName)
                              return (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between p-2 rounded-xl bg-emerald-50/40 dark:bg-slate-800/90 border border-emerald-200/80 dark:border-slate-700 shadow-2xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-slate-900 dark:to-emerald-950 flex items-center justify-center shrink-0 border border-emerald-200/80 dark:border-emerald-800/60 overflow-hidden shadow-2xs">
                                      {iconSrc ? (
                                        <img
                                          src={iconSrc}
                                          alt={item.dropItemName}
                                          className="w-full h-full object-contain p-0.5"
                                        />
                                      ) : (
                                        <div className="w-full h-full bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shrink-0 shadow">
                                          <Coins size={14} />
                                        </div>
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <span className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate block">
                                        {item.dropItemName}
                                      </span>
                                      <div className="flex items-center gap-1 mt-0.5 flex-nowrap">
                                        <PartyBadge partySize={item.partySize} />
                                        {item.memo && (
                                          <span
                                            className="text-[10px] text-slate-600 dark:text-slate-300 font-medium truncate max-w-[60px]"
                                            title={item.memo}
                                          >
                                            {item.memo}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 ml-1.5">
                                    {storageAmountLabel(item.storage) ? (
                                      // 보관함 아이템은 수익이 아니므로 +0 대신 상태를 보여 준다
                                      <span className="font-bold text-xs text-slate-500 dark:text-slate-400 block">
                                        {storageAmountLabel(item.storage)}
                                      </span>
                                    ) : (
                                      <span className="font-bold text-xs text-emerald-700 dark:text-emerald-400 block">
                                        +{formatMeso(item.totalPrice)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {/* 3. 가계부 섹션 (3열 나열) */}
                      {cg.ledgers.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between pb-1 border-b border-amber-200 dark:border-slate-700/60">
                            <span className="text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                              <BookOpen size={14} /> 가계부 활동
                            </span>
                            <span
                              className={`text-xs font-black ${
                                cg.ledgerIncome >= 0
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {cg.ledgerIncome > 0
                                ? `+${formatMeso(cg.ledgerIncome)}`
                                : formatMeso(cg.ledgerIncome)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {cg.ledgers.map((entry) => {
                              const isIncome = entry.ledgerType === 'income'
                              return (
                                <div
                                  key={entry.id}
                                  className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 shadow-2xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div
                                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                                        isIncome
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
                                      }`}
                                    >
                                      {isIncome ? (
                                        <ArrowUpRight size={14} />
                                      ) : (
                                        <ArrowDownRight size={14} />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1">
                                        <span
                                          className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate min-w-0"
                                          title={entry.category}
                                        >
                                          {entry.category}
                                        </span>
                                        <span
                                          className={`text-[8px] px-1 py-0.1 rounded font-bold border whitespace-nowrap shrink-0 ${
                                            isIncome
                                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-800/70'
                                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300/80 dark:border-rose-800/70'
                                          }`}
                                        >
                                          {isIncome ? '수입' : '지출'}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1 mt-0.5 truncate">
                                        {entry.description && (
                                          <span
                                            className="truncate max-w-[65px]"
                                            title={entry.description}
                                          >
                                            {entry.description}
                                          </span>
                                        )}
                                        {entry.description && <span>·</span>}
                                        <span>{entry.kstTime}</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0 ml-1.5">
                                    <span
                                      className={`font-bold text-xs ${
                                        isIncome
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-rose-700 dark:text-rose-400'
                                      }`}
                                    >
                                      {isIncome ? '+' : '-'}
                                      {formatMeso(entry.amount)}
                                    </span>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </Collapsible>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
