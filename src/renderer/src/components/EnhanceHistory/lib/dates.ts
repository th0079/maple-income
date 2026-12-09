import {
  ENHANCE_HISTORY_FIRST_DATE,
  ENHANCE_HISTORY_RETENTION_YEARS,
  type EnhanceHistoryType
} from '@shared/types'
import type { DateRange, RangePreset } from '../types'
import { addDays, formatKstDate, getPresetDateRange, todayKST } from '../../../utils/kstDate'

export { addDays, formatKstDate, todayKST }

export function buildDateList(range: DateRange): string[] {
  const dates: string[] = []
  let cursor = range.endDate
  while (cursor >= range.startDate) {
    dates.push(cursor)
    cursor = addDays(cursor, -1)
  }
  return dates
}

/**
 * API가 제공하는 최근 N년 범위의 첫 날짜.
 * 경계일은 포함 여부가 불명확해 실패하지 않도록 하루 뒤부터 조회한다.
 */
function getRetentionStartDate(today: string): string {
  const [year, month, day] = today.split('-').map(Number)
  const target = new Date(Date.UTC(year - ENHANCE_HISTORY_RETENTION_YEARS, month - 1, day))
  // 2월 29일 → 평년이면 3월 1일로 넘어가므로 해당 월 말일로 맞춘다
  if (target.getUTCMonth() !== month - 1) target.setUTCDate(0)
  return addDays(target.toISOString().slice(0, 10), 1)
}

/** 이력 종류별 조회 가능 시작일 (고정 시작일과 최근 2년 제한 중 늦은 날) */
export function getHistoryMinDate(type: EnhanceHistoryType, today = todayKST()): string {
  const retentionStart = getRetentionStartDate(today)
  const firstDate = ENHANCE_HISTORY_FIRST_DATE[type]
  return firstDate && firstDate > retentionStart ? firstDate : retentionStart
}

/** 스타포스 30성 확장·하락 삭제 개편 적용일 (이날 이전 강화는 개편 전 확률) */
export const STARFORCE_REVAMP_DATE = '2025-03-20'

/**
 * '전체'는 스타포스 개편(2025.03.20) 이후 기록만 본다. 최근 2년 제한이 더 늦으면 그 날부터.
 * 종류별 시작일은 조회 시 다시 잘라내고, 그 이전 기록은 기간 설정으로 직접 고를 수 있다.
 */
export function getHistoryAllStartDate(today = todayKST()): string {
  const retentionStart = getRetentionStartDate(today)
  return retentionStart > STARFORCE_REVAMP_DATE ? retentionStart : STARFORCE_REVAMP_DATE
}

export function getPresetRange(preset: Exclude<RangePreset, 'custom'>): DateRange {
  const endDate = todayKST()
  return getPresetDateRange(preset, getHistoryAllStartDate(endDate), endDate)
}

/** 이력 종류별 조회 가능 기간으로 잘라낸 날짜 목록 (최신순) */
export function buildHistoryDateList(range: DateRange, type: EnhanceHistoryType): string[] {
  const today = todayKST()
  const minDate = getHistoryMinDate(type, today)
  return buildDateList({
    startDate: range.startDate < minDate ? minDate : range.startDate,
    endDate: range.endDate > today ? today : range.endDate
  })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
