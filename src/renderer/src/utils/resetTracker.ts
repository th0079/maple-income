import type { BossClearState, CharacterBossEntry, ResetTimestamps, ResetType } from '@shared/types'
import { hasLockSuffix, isManualLockActive, stripLockSuffix } from '@shared/bossLock'
import * as kst from '@shared/kstTime'

const VIRTUAL_NOW_KEY = 'msi.virtualNowIso'
const VIRTUAL_TIME_CHANGED_EVENT = 'msi:virtual-time-changed'

type VirtualTimeApi = {
  getVirtualNow?: () => Promise<string | null>
  setVirtualNow: (iso: string | null) => Promise<void>
}

function getWindowApi(): VirtualTimeApi | null {
  if (typeof window === 'undefined') return null
  return (window as Window & { api?: VirtualTimeApi }).api ?? null
}

function readVirtualNowIso(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(VIRTUAL_NOW_KEY)
  } catch {
    return null
  }
}

function emitVirtualTimeChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(VIRTUAL_TIME_CHANGED_EVENT))
}

export function getVirtualTimeChangedEventName(): string {
  return VIRTUAL_TIME_CHANGED_EVENT
}

export function getVirtualNowIso(): string | null {
  return readVirtualNowIso()
}

export async function setVirtualNowIso(iso: string): Promise<boolean> {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return false
  if (typeof window === 'undefined') return false
  const api = getWindowApi()
  if (!api) return false

  // 가상 시각의 주인은 Main이다 (파일에 저장해 재시작해도 유지). Main이 받은 뒤에 이 창의 캐시를 바꾼다
  await api.setVirtualNow(parsed.toISOString())
  window.localStorage.setItem(VIRTUAL_NOW_KEY, parsed.toISOString())
  emitVirtualTimeChanged()
  return true
}

export async function clearVirtualNowIso(): Promise<void> {
  if (typeof window === 'undefined') return
  const api = getWindowApi()
  // Main이 가상 시간을 끄면서 백업한 실제 데이터로 되돌린다
  await api?.setVirtualNow(null)
  window.localStorage.removeItem(VIRTUAL_NOW_KEY)
  emitVirtualTimeChanged()
}

/**
 * Main의 가상 시각을 이 창의 캐시(localStorage)에 맞춘다. 창이 시작할 때 데이터를 불러오기 전에 부른다.
 * (getNow()는 동기라 캐시를 읽는다. 예전 버전처럼 캐시만 남고 Main은 실제 시간인 상태를 바로잡는다)
 */
export async function syncVirtualNowFromMain(): Promise<void> {
  if (typeof window === 'undefined') return
  const api = getWindowApi()
  if (!api?.getVirtualNow) return
  let iso: string | null
  try {
    iso = await api.getVirtualNow()
  } catch (error) {
    // Main이 시계를 알려 주지 못하면(시작 결산 실패 등) 남아 있는 캐시나 실제 시각으로 계속한다 — 앱이 뜨는 것이 먼저다
    console.error('[resetTracker] 가상 시각을 받지 못했습니다:', error)
    return
  }
  try {
    if (iso) window.localStorage.setItem(VIRTUAL_NOW_KEY, iso)
    else window.localStorage.removeItem(VIRTUAL_NOW_KEY)
  } catch {
    // localStorage를 쓸 수 없으면 캐시 없이 실제 시각을 쓴다
  }
}

export function getNow(): Date {
  const virtualIso = readVirtualNowIso()
  if (virtualIso) {
    const parsed = new Date(virtualIso)
    if (!Number.isNaN(parsed.getTime())) return parsed
  }
  return new Date()
}

/** KST 기준 날짜 문자열 (YYYY-MM-DD) */
export function toKstDateStr(d: Date = getNow()): string {
  return kst.toKstDateStr(d)
}

/** KST 날짜 문자열(YYYY-MM-DD)이 현재 주차(목요일 00:00 ~ 다음주 목요일 00:00 KST)에 속하는지 검사 */
export function isDateInCurrentWeekKst(dateStr: string, now: Date = getNow()): boolean {
  if (!dateStr) return false
  const target = new Date(`${dateStr.trim()}T12:00:00+09:00`)
  if (Number.isNaN(target.getTime())) return false
  return getKstWeeklyStart(target).getTime() === getKstWeeklyStart(now).getTime()
}

/**
 * 두 시점 사이에 KST 기준 매월 1일 0시가 경과했는지 검사
 */
function hasMonthStartPassed(from: Date, to: Date): boolean {
  // from과 to의 KST 연-월이 다르면 1일 0시가 지난 것
  return kst.getKstMonthlyStart(from).getTime() !== kst.getKstMonthlyStart(to).getTime()
}

/** 두 시점 사이에 목요일 자정(KST 기준)이 경과했는지 검사 (OS 시간대와 무관) */
function hasThursdayPassed(from: Date, to: Date): boolean {
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return false
  return kst.hasWeeklyResetPassed(from, to)
}

export interface ResetStatus {
  dailyReset: boolean
  weeklyReset: boolean
  monthlyReset: boolean
}

export function computeResetStatus(timestamps: ResetTimestamps, now: Date = getNow()): ResetStatus {
  const lastDaily = new Date(timestamps.lastDailyReset)
  const lastWeekly = new Date(timestamps.lastWeeklyReset)
  const lastMonthly = new Date(timestamps.lastMonthlyReset)

  return {
    dailyReset: toKstDateStr(now) !== toKstDateStr(lastDaily),
    weeklyReset: hasThursdayPassed(lastWeekly, now),
    monthlyReset: hasMonthStartPassed(lastMonthly, now)
  }
}

export function nowIso(): string {
  return getNow().toISOString()
}

export function getKstDailyStart(base: Date = getNow()): Date {
  return kst.getKstDailyStart(base)
}

export function getKstWeeklyStart(base: Date = getNow()): Date {
  return kst.getKstWeeklyStart(base)
}

export function getKstMonthlyStart(base: Date = getNow()): Date {
  return kst.getKstMonthlyStart(base)
}

export function isInCurrentWeekKst(iso: string, now: Date = getNow()): boolean {
  if (hasLockSuffix(iso)) return false
  const rawIso = stripLockSuffix(iso)
  const target = new Date(rawIso)
  if (Number.isNaN(target.getTime())) return false
  return getKstWeeklyStart(target).getTime() === getKstWeeklyStart(now).getTime()
}

export function isInCurrentMonthKst(iso: string, now: Date = getNow()): boolean {
  const rawIso = iso.split('#')[0]
  const target = new Date(rawIso)
  if (Number.isNaN(target.getTime())) return false
  return getKstMonthlyStart(target).getTime() === getKstMonthlyStart(now).getTime()
}

export function isInCurrentResetCycle(
  clearedAt: string | null,
  resetType: ResetType,
  now: Date = getNow()
): boolean {
  if (!clearedAt) return false
  const rawIso = clearedAt.split('#')[0]
  const target = new Date(rawIso)
  if (Number.isNaN(target.getTime())) return false

  if (resetType === 'daily') {
    return getKstDailyStart(target).getTime() === getKstDailyStart(now).getTime()
  }
  if (resetType === 'weekly' || resetType === 'seasonal') {
    return getKstWeeklyStart(target).getTime() === getKstWeeklyStart(now).getTime()
  }
  return getKstMonthlyStart(target).getTime() === getKstMonthlyStart(now).getTime()
}

export function getBossClearState(
  isCleared: boolean,
  clearedAt: string | null,
  resetType: ResetType,
  now: Date = getNow()
): BossClearState {
  if (!isCleared || !clearedAt) return 'pending'

  if (resetType === 'monthly') {
    if (!isInCurrentMonthKst(clearedAt, now)) return 'pending'
    return isInCurrentWeekKst(clearedAt, now) ? 'cleared' : 'locked'
  }

  return isInCurrentResetCycle(clearedAt, resetType, now) ? 'cleared' : 'pending'
}

/**
 * 보스 기록의 현재 상태. 월간 보스는 수동 잠금(manualLockMonth)을 먼저 보고, 나머지는 처치 시각으로 판정한다.
 * 보스 기록이 있는 곳에서는 getBossClearState 대신 이 함수를 쓴다.
 */
export function getEntryClearState(
  entry: Pick<CharacterBossEntry, 'isCleared' | 'clearedAt' | 'manualLockMonth'>,
  resetType: ResetType,
  now: Date = getNow()
): BossClearState {
  if (resetType === 'monthly' && isManualLockActive(entry, now)) return 'locked'
  return getBossClearState(entry.isCleared, entry.clearedAt, resetType, now)
}

/**
 * 현재 주의 weekKey 반환 (목요일 KST 기준, YYYY-MM-DD 형식)
 */
export function getCurrentWeekKey(): string {
  return kst.toWeekKey(getNow())
}
