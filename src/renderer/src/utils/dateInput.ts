const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']

/** ISO 날짜를 "M월 D일 (요일)" 형식으로 표시한다 */
export function formatDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAY_LABELS[d.getDay()]})`
}

/** ISO 날짜를 <input type="date"> 값(YYYY-MM-DD)으로 변환한다 */
export function toDateInputValue(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** ISO 날짜를 <input type="time"> 값(HH:mm)으로 변환한다 */
export function toTimeInputValue(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** date/time input 값을 하나의 ISO 문자열로 합친다 */
export function fromDateTimeInput(dateStr: string, timeStr: string): string {
  return new Date(`${dateStr}T${timeStr}:00`).toISOString()
}

/**
 * 날짜만 고른 기록의 시각: 오늘(이후)이면 지금 시각, 지난 날짜면 그날 23:59.
 * 자정을 넘겨 어제 날짜로 등록해도 그날 가장 이른 시각이 되지 않게 한다 (가계부·사냥 기록 등, PC 시각 기준)
 */
export function fromDateWithRegisterTime(dateStr: string, now: Date = new Date()): string {
  const nowIso = now.toISOString()
  return dateStr < toDateInputValue(nowIso)
    ? fromDateTimeInput(dateStr, '23:59')
    : fromDateTimeInput(dateStr, toTimeInputValue(nowIso))
}

/** ISO 날짜에서 "YYYY-MM" 월 키를 추출한다 */
export function getMonthKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** "YYYY-MM" 월 키를 "YYYY년 M월" 형식으로 표시한다 */
export function monthLabel(mk: string): string {
  const [y, m] = mk.split('-')
  return `${y}년 ${Number(m)}월`
}

/** 분 단위 시간을 "N시간 M분" 형식으로 표시한다 (예: 90 -> "1시간 30분") */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest}분`
  if (rest === 0) return `${hours}시간`
  return `${hours}시간 ${rest}분`
}

export interface DateGroup<T> {
  key: string
  dateLabel: string
  entries: T[]
}

/** 날짜 문자열을 가진 항목 목록을 일자별로 그룹화하고 최신 날짜순으로 정렬한다 */
export function groupByDate<T extends { date: string }>(list: T[]): DateGroup<T>[] {
  const groups = new Map<string, T[]>()
  list.forEach((item) => {
    const key = toDateInputValue(item.date)
    const bucket = groups.get(key)
    if (bucket) bucket.push(item)
    else groups.set(key, [item])
  })
  return Array.from(groups.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, groupEntries]) => ({
      key,
      dateLabel: formatDate(groupEntries[0].date),
      entries: groupEntries
    }))
}
