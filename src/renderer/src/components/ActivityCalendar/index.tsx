import React, { useEffect, useMemo, useState } from 'react'
import { reportQuestAction } from '../../stores/progressStore'
import { useCharacterStore } from '../../stores/characterStore'
import { useBossMap } from '../../hooks/useBossMap'
import { useWorldScope } from '../../hooks/useWorldScope'
import { scopeCharacters, scopeIncomeHistory, scopeRecords } from '../../utils/worldScope'
import { useShallow } from 'zustand/react/shallow'
import { useDropStore } from '../../stores/dropStore'
import { useLedgerStore } from '../../stores/ledgerStore'
import {
  buildCalendarActivity,
  getNowKstInfo,
  type DayActivitySummary
} from '../../utils/calendarData'
import { formatMeso } from '../../utils/incomeCalculator'
import { DayCell } from './DayCell'
import { DateDetailPanel } from './DateDetailPanel'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Crown,
  Gift,
  Coins,
  BookOpen
} from 'lucide-react'
import PageHeader from '../Common/PageHeader'
import CharacterSelect from '../Common/CharacterSelect'

const DAY_HEADERS = [
  { label: '일', color: 'text-red-500 dark:text-red-400' },
  { label: '월', color: 'text-gray-600 dark:text-gray-300' },
  { label: '화', color: 'text-gray-600 dark:text-gray-300' },
  { label: '수', color: 'text-gray-600 dark:text-gray-300' },
  { label: '목', color: 'text-gray-600 dark:text-gray-300' },
  { label: '금', color: 'text-gray-600 dark:text-gray-300' },
  { label: '토', color: 'text-blue-500 dark:text-blue-400' }
]

export default function ActivityCalendar(): React.JSX.Element {
  useEffect(() => reportQuestAction('calendar'), [])
  const bossMap = useBossMap()
  // 월드 보기: 고른 월드의 캐릭터·기록만 달력에 넣는다 (이름·아바타는 모든 캐릭터에서 찾는다)
  const { world, resolve, includeShare } = useWorldScope()
  const allCharacters = useCharacterStore((state) => state.characters)
  // 결산 기록도 드롭 스토어에서 읽는다 — 주간 초기화·다시 불러오기 때 함께 갱신된다
  const {
    records: allDropRecords,
    items: dropItems,
    history: allIncomeHistory
  } = useDropStore(
    useShallow((state) => ({ records: state.records, items: state.items, history: state.history }))
  )
  const allLedgerEntries = useLedgerStore((state) => state.entries)
  const characters = useMemo(() => scopeCharacters(allCharacters, world), [allCharacters, world])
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
  // 오늘 날짜: 화면을 켜 둔 채 날짜가 바뀌어도 맞도록 1분마다·창으로 돌아올 때 다시 본다
  const [nowInfo, setNowInfo] = useState(getNowKstInfo)
  useEffect(() => {
    const refresh = (): void => {
      const next = getNowKstInfo()
      setNowInfo((current) => (current.dateStr === next.dateStr ? current : next))
    }
    const timer = setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const [currentYear, setCurrentYear] = useState(nowInfo.year)
  const [currentMonth, setCurrentMonth] = useState(nowInfo.month)
  const [selectedDateKey, setSelectedDateKey] = useState<string>('')
  // 상세 창은 고른 날짜만 기억하고 내용은 매번 최신 달력에서 찾는다 (열린 동안 기록이 바뀌어도 맞게)
  const [modalDateKey, setModalDateKey] = useState<string | null>(null)

  const [pickedCharacterId, setSelectedCharacterId] = useState<string>('all')
  // 다른 월드를 고르면 그 월드에 없는 캐릭터 보기는 전체 캐릭터로 돌아간다
  const selectedCharacterId = characters.some((character) => character.id === pickedCharacterId)
    ? pickedCharacterId
    : 'all'
  const [activityType, setActivityType] = useState<'all' | 'boss' | 'drop' | 'ledger'>('all')

  // 드롭 스토어(드롭 기록·결산 기록)를 아직 불러오지 않았으면 불러온다
  useEffect(() => {
    if (useDropStore.getState().loaded) return
    useDropStore
      .getState()
      .load()
      .catch((err) => console.error('[ActivityCalendar] Failed to load drop data:', err))
  }, [])

  // 달력 데이터 및 통계 집계 (보스, 드롭, 가계부 4대 내역 통합)
  const { days, stats } = useMemo(() => {
    return buildCalendarActivity({
      year: currentYear,
      month: currentMonth,
      characters,
      lookupCharacters: allCharacters,
      includeShare,
      incomeHistory,
      dropRecords,
      dropItems,
      ledgerEntries,
      selectedCharacterId,
      activityType,
      bossMap
    })
  }, [
    bossMap,
    currentYear,
    currentMonth,
    characters,
    allCharacters,
    includeShare,
    incomeHistory,
    dropRecords,
    dropItems,
    ledgerEntries,
    selectedCharacterId,
    activityType
  ])

  // 월 이동 핸들러
  const handlePrevMonth = (): void => {
    if (currentMonth === 1) {
      setCurrentYear((y) => y - 1)
      setCurrentMonth(12)
    } else {
      setCurrentMonth((m) => m - 1)
    }
  }

  const handleNextMonth = (): void => {
    if (currentMonth === 12) {
      setCurrentYear((y) => y + 1)
      setCurrentMonth(1)
    } else {
      setCurrentMonth((m) => m + 1)
    }
  }

  const isCurrentMonth = currentYear === nowInfo.year && currentMonth === nowInfo.month

  const handleGoCurrentMonth = (): void => {
    setCurrentYear(nowInfo.year)
    setCurrentMonth(nowInfo.month)
  }

  // 날짜 클릭 시 팝업 모달 열기
  const handleDayClick = (day: DayActivitySummary): void => {
    setSelectedDateKey(day.dateKey)
    setModalDateKey(day.dateKey)
  }

  const weekRowsCount = Math.ceil(days.length / 7)

  return (
    <div className="flex flex-col h-full bg-canvas dark:bg-gray-900 p-3.5 gap-2.5 overflow-auto">
      {/* ── 1. 페이지 제목 (다른 페이지와 같은 PageHeader, 오른쪽에 월 이동·캐릭터 드롭다운) ── */}
      <PageHeader
        icon={CalendarIcon}
        tone="cyan"
        title="활동 달력"
        description="날짜별 보스 처치·드롭·가계부 손익"
        keepActionsInline
        className="shrink-0 min-w-[650px]"
        actions={
          <>
            {/* 월 이동 캡슐 */}
            <div className="w-72 xl:w-80">
              <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100 px-2 py-1.5 rounded-xl shadow-2xs">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-lg transition-all shrink-0 active:scale-95"
                  title="이전 달"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="min-w-0 flex-1 truncate text-sm xl:text-base font-black text-gray-800 dark:text-gray-100 text-center tracking-tight select-none">
                  {currentYear}년 {currentMonth}월
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!isCurrentMonth && (
                    <button
                      type="button"
                      onClick={handleGoCurrentMonth}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-900/30 dark:hover:bg-teal-900/50 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/30 transition shadow-2xs whitespace-nowrap active:scale-95"
                      title="이번 달로 이동"
                    >
                      이번 달로
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1.5 text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-lg transition-all shrink-0 active:scale-95"
                    title="다음 달"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>

            {/* 캐릭터 드롭다운 */}
            <div className="shrink-0">
              <CharacterSelect
                characters={characters}
                selectedId={selectedCharacterId}
                onChange={setSelectedCharacterId}
                allOption={{
                  label: '전체 캐릭터',
                  description: `${characters.length}명 모두 보기`
                }}
              />
            </div>
          </>
        }
      />

      {/* ── 2. 슬림 미니 4대 통계 바 (보스·드롭·가계부 클릭 시 필터 선택 토글, 월간 총 수익 제외) ── */}
      <div className="grid grid-cols-4 gap-2 shrink-0 min-w-[650px]">
        {/* 1) 보스 결정 */}
        <button
          type="button"
          onClick={() => setActivityType((prev) => (prev === 'boss' ? 'all' : 'boss'))}
          title={activityType === 'boss' ? '보스 필터 해제 (전체 보기)' : '보스 내역만 보기'}
          className={`flex items-center justify-between px-3 py-1.5 rounded-xl border transition-all text-left select-none cursor-pointer active:scale-[0.99] ${
            activityType === 'boss'
              ? 'ring-2 ring-income-500 bg-income-100/90 dark:bg-income-900/60 border-income-400 dark:border-income-500 shadow-xs scale-[1.01]'
              : activityType !== 'all'
                ? 'opacity-40 hover:opacity-80 bg-income-50/50 dark:bg-income-950/20 border-income-200/50 dark:border-income-800/40'
                : 'bg-income-50/70 dark:bg-income-950/30 border-income-200/70 dark:border-income-800/50 hover:bg-income-100/70 dark:hover:bg-income-900/40'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs text-income-700 dark:text-income-300 font-bold min-w-0">
            <Crown size={14} className="shrink-0 text-income-500" />
            <span className="truncate">보스 ({stats.totalBossCount}회)</span>
          </div>
          <span className="text-xs font-black text-income-600 dark:text-income-400 truncate ml-1">
            +{formatMeso(stats.totalBossIncome)}
          </span>
        </button>

        {/* 2) 드롭 아이템 */}
        <button
          type="button"
          onClick={() => setActivityType((prev) => (prev === 'drop' ? 'all' : 'drop'))}
          title={activityType === 'drop' ? '드롭 필터 해제 (전체 보기)' : '드롭 내역만 보기'}
          className={`flex items-center justify-between px-3 py-1.5 rounded-xl border transition-all text-left select-none cursor-pointer active:scale-[0.99] ${
            activityType === 'drop'
              ? 'ring-2 ring-emerald-500 bg-emerald-100/90 dark:bg-emerald-900/60 border-emerald-400 dark:border-emerald-500 shadow-xs scale-[1.01]'
              : activityType !== 'all'
                ? 'opacity-40 hover:opacity-80 bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/50 dark:border-emerald-800/40'
                : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/70 dark:border-emerald-800/50 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-bold min-w-0">
            <Gift size={14} className="shrink-0 text-emerald-500" />
            <span className="truncate">드롭 ({stats.totalDropCount}건)</span>
          </div>
          <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 truncate ml-1">
            +{formatMeso(stats.totalDropIncome)}
          </span>
        </button>

        {/* 3) 가계부 순수익 */}
        <button
          type="button"
          onClick={() => setActivityType((prev) => (prev === 'ledger' ? 'all' : 'ledger'))}
          title={activityType === 'ledger' ? '가계부 필터 해제 (전체 보기)' : '가계부 내역만 보기'}
          className={`flex items-center justify-between px-3 py-1.5 rounded-xl border transition-all text-left select-none cursor-pointer active:scale-[0.99] ${
            activityType === 'ledger'
              ? 'ring-2 ring-amber-500 bg-amber-100/90 dark:bg-amber-900/60 border-amber-400 dark:border-amber-500 shadow-xs scale-[1.01]'
              : activityType !== 'all'
                ? 'opacity-40 hover:opacity-80 bg-amber-50/50 dark:bg-amber-950/20 border-amber-200/50 dark:border-amber-800/40'
                : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-800/50 hover:bg-amber-100/70 dark:hover:bg-amber-900/40'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 font-bold min-w-0">
            <BookOpen size={14} className="shrink-0 text-amber-500" />
            <span className="truncate">가계부 ({stats.totalLedgerCount}건)</span>
          </div>
          <span
            className={`text-xs font-black truncate ml-1 ${
              stats.totalLedgerNet >= 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {stats.totalLedgerNet > 0
              ? `+${formatMeso(stats.totalLedgerNet)}`
              : formatMeso(stats.totalLedgerNet)}
          </span>
        </button>

        {/* 4) 월간 총 수익 (선택 기능 제외, 정적 요약) */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-income-50/70 dark:bg-income-950/30 border border-income-200/70 dark:border-income-800/50 rounded-xl">
          <div className="flex items-center gap-1.5 text-xs text-income-700 dark:text-income-300 font-bold min-w-0">
            <Coins size={14} className="shrink-0 text-income-500" />
            <span className="truncate">월간 총 수익</span>
          </div>
          <span className="text-xs font-black text-income-600 dark:text-income-400 truncate ml-1">
            {stats.totalIncome > 0
              ? `+${formatMeso(stats.totalIncome)}`
              : formatMeso(stats.totalIncome)}
          </span>
        </div>
      </div>

      {/* ── 3. 핏-투-스크린(Fit-to-Screen) 가변 달력 그리드 (최소 크기 122px 보장 및 잘림 방지) ── */}
      <div className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-2.5 sm:p-3 shadow-xs overflow-auto min-w-[700px]">
        {/* 요일 헤더 */}
        <div className="grid grid-cols-7 gap-1.5 mb-1.5 shrink-0">
          {DAY_HEADERS.map((header) => (
            <div
              key={header.label}
              className={`text-center py-1 text-xs font-black uppercase tracking-wider ${header.color}`}
            >
              {header.label}
            </div>
          ))}
        </div>

        {/* 핏-투-스크린 가변 일자별 셀 그리드 (최소 높이 126px로 6인 캐릭터+도트 완벽 표시) */}
        <div
          className="grid grid-cols-7 gap-1.5 flex-1 min-h-0"
          style={{ gridTemplateRows: `repeat(${weekRowsCount}, minmax(126px, 1fr))` }}
        >
          {days.map((day) => (
            <DayCell
              key={day.dateKey}
              day={day}
              isSelected={day.dateKey === selectedDateKey}
              onClick={() => handleDayClick(day)}
            />
          ))}
        </div>
      </div>

      {/* ── 달력 날짜 클릭 시 출력되는 상세 타임라인 모달 팝업 ── */}
      <DateDetailPanel
        day={modalDateKey ? (days.find((day) => day.dateKey === modalDateKey) ?? null) : null}
        onClose={() => setModalDateKey(null)}
      />
    </div>
  )
}
