// KST(Asia/Seoul) 기준 YYYY-MM-DD 날짜 계산

export function formatKstDate(date: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

export function todayKST(): string {
  return formatKstDate(new Date())
}

export function addDays(base: string, amount: number): string {
  const date = new Date(`${base}T00:00:00+09:00`)
  date.setUTCDate(date.getUTCDate() + amount)
  return formatKstDate(date)
}

export type RangePreset = 'all' | '7d' | '30d' | '1y' | 'custom'

export interface DateRange {
  /** KST YYYY-MM-DD */
  startDate: string
  endDate: string
}

/** 프리셋 기간 (오늘 포함). '전체'는 페이지마다 조회 가능한 첫 날짜가 달라 allStartDate로 받는다 */
export function getPresetDateRange(
  preset: Exclude<RangePreset, 'custom'>,
  allStartDate: string,
  endDate = todayKST()
): DateRange {
  if (preset === 'all') return { startDate: allStartDate, endDate }
  if (preset === '7d') return { startDate: addDays(endDate, -6), endDate }
  if (preset === '30d') return { startDate: addDays(endDate, -29), endDate }
  return { startDate: addDays(endDate, -364), endDate }
}
