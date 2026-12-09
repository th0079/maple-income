/**
 * KST(UTC+9) 기준 시각 계산 (Main/Renderer 공용).
 * 모든 함수는 기준 시각을 인자로 받는다. 가상 시간 적용은 호출하는 쪽이 한다.
 * OS 시간대와 무관하게 동작하도록 로컬 시간 API(getHours, setDate 등)는 쓰지 않는다.
 */

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000
export const DAY_MS = 24 * 60 * 60 * 1000
export const WEEK_MS = 7 * DAY_MS

function toKstDate(date: Date): Date {
  return new Date(date.getTime() + KST_OFFSET_MS)
}

function fromKstDate(kstDate: Date): Date {
  return new Date(kstDate.getTime() - KST_OFFSET_MS)
}

/** 기준 시각이 속한 날의 00:00 KST */
export function getKstDailyStart(base: Date): Date {
  const kst = toKstDate(base)
  kst.setUTCHours(0, 0, 0, 0)
  return fromKstDate(kst)
}

/** 기준 시각이 속한 주의 시작 (목요일 00:00 KST) */
export function getKstWeeklyStart(base: Date): Date {
  const kst = toKstDate(base)
  const dayOfWeek = kst.getUTCDay() // 0=일 4=목
  const daysSinceThursday = (dayOfWeek - 4 + 7) % 7
  kst.setUTCDate(kst.getUTCDate() - daysSinceThursday)
  kst.setUTCHours(0, 0, 0, 0)
  return fromKstDate(kst)
}

/** 기준 시각이 속한 달의 1일 00:00 KST */
export function getKstMonthlyStart(base: Date): Date {
  const kst = toKstDate(base)
  kst.setUTCDate(1)
  kst.setUTCHours(0, 0, 0, 0)
  return fromKstDate(kst)
}

/** KST 기준 날짜 문자열 (YYYY-MM-DD) */
export function toKstDateStr(date: Date): string {
  const kst = toKstDate(date)
  return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(2, '0')}-${String(kst.getUTCDate()).padStart(2, '0')}`
}

/** 기준 시각이 속한 달 (KST 'YYYY-MM') */
export function toKstMonthKey(date: Date): string {
  return toKstDateStr(date).slice(0, 7)
}

/** 기준 시각이 속한 주차 키 (그 주 목요일의 KST 날짜, YYYY-MM-DD) */
export function toWeekKey(base: Date): string {
  return toKstDateStr(getKstWeeklyStart(base))
}

/**
 * ISO 시각(월간 잠금 접미사 허용) 또는 YYYY-MM-DD가 속한 주차 키. 해석할 수 없으면 ''.
 * YYYY-MM-DD는 그 날짜의 09:00 KST로 해석되므로 그 날짜가 속한 주차가 된다.
 */
export function getWeekKeyFromIso(value: string): string {
  // 월간 잠금 접미사(#locked)를 뗀다 (bossLock.ts와의 순환 import를 피하려고 직접 처리)
  const date = new Date(value.split('#')[0])
  if (Number.isNaN(date.getTime())) return ''
  return toWeekKey(date)
}

/** from과 to 사이에 목요일 00:00 KST(주간 초기화)가 지났는지 */
export function hasWeeklyResetPassed(from: Date, to: Date): boolean {
  return getKstWeeklyStart(to).getTime() > getKstWeeklyStart(from).getTime()
}

/** YYYY-MM-DD 날짜에 일수를 더한 날짜 (시간대 무관한 달력 계산) */
export function addDaysToDateStr(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}
