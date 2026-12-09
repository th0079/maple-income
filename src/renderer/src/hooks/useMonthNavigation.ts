import { useMemo, useState } from 'react'
import { getMonthKey } from '../utils/dateInput'

interface MonthNavigation {
  months: string[]
  displayMonth: string
  monthIdx: number
  isCurrentMonth: boolean
  goPrevMonth: () => void
  goNextMonth: () => void
  goCurrentMonth: () => void
}

/** 날짜(date)를 가진 항목 목록을 기준으로 월 탐색(이전/다음 달) 상태를 관리한다 */
export function useMonthNavigation<T extends { date: string }>(entries: T[]): MonthNavigation {
  const currentMonth = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  }, [])

  const months = useMemo(() => {
    const set = new Set<string>([currentMonth])
    entries.forEach((e) => set.add(getMonthKey(e.date)))
    return Array.from(set).sort((a, b) => b.localeCompare(a))
  }, [entries, currentMonth])

  const [selectedMonth, setSelectedMonth] = useState(currentMonth)
  const displayMonth = months.includes(selectedMonth) ? selectedMonth : currentMonth
  const monthIdx = months.indexOf(displayMonth)
  const isCurrentMonth = displayMonth === currentMonth

  const goPrevMonth = (): void => {
    if (monthIdx < months.length - 1) setSelectedMonth(months[monthIdx + 1])
  }
  const goNextMonth = (): void => {
    if (monthIdx > 0) setSelectedMonth(months[monthIdx - 1])
  }
  const goCurrentMonth = (): void => {
    setSelectedMonth(currentMonth)
  }

  return {
    months,
    displayMonth,
    monthIdx,
    isCurrentMonth,
    goPrevMonth,
    goNextMonth,
    goCurrentMonth
  }
}
