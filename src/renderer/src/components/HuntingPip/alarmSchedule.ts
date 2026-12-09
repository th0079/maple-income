/** 사냥 위젯 반복 알람의 시간 계산과 저장 (화면·소리와 분리한 순수 로직) */

export type AlarmId = 'buff' | 'custom'

export interface AlarmsState {
  /** 버프 리필 알람을 켠 시각 (ms, 꺼져 있으면 null) */
  buffStartedAt: number | null
  /** 원하는 간격 알람을 켠 시각 (ms, 꺼져 있으면 null) */
  customStartedAt: number | null
  /** 원하는 간격 — 분 (입력 중인 문자열 그대로) */
  customMinutes: string
  /** 원하는 간격 — 초 (입력 중인 문자열 그대로) */
  customSeconds: string
  /** 알람 소리 크기 (0~100%, 0이면 소리 없이 깜빡이기만 한다) */
  volume: number
}

export const ALARMS_STORAGE_KEY = 'huntingPip.alarms'
/** 버프 리필 주기 */
export const BUFF_INTERVAL_MS = 30 * 60_000
/** 너무 잦은 알람을 막는 최소 간격 */
export const MIN_CUSTOM_INTERVAL_MS = 5_000
export const MAX_CUSTOM_MINUTES = 180
/** 처음 소리 크기 (예전 고정 크기와 거의 같게 들린다) */
export const DEFAULT_ALARM_VOLUME = 70

export const INITIAL_ALARMS: AlarmsState = {
  buffStartedAt: null,
  customStartedAt: null,
  customMinutes: '1',
  customSeconds: '0',
  volume: DEFAULT_ALARM_VOLUME
}

/** 분 입력: 숫자만, 최대 180분 */
export function clampMinutesInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return ''
  return String(Math.min(Number(digits), MAX_CUSTOM_MINUTES))
}

/** 초 입력: 숫자만, 최대 59초 */
export function clampSecondsInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '')
  if (!digits) return ''
  return String(Math.min(Number(digits), 59))
}

/** 소리 크기: 0~100 사이 정수 (숫자가 아니면 기본값) */
export function clampVolume(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return DEFAULT_ALARM_VOLUME
  return Math.min(100, Math.max(0, Math.round(numeric)))
}

/** 원하는 간격 (ms). 최소 간격보다 짧으면 0 (켤 수 없음) */
export function customIntervalMs(minutes: string, seconds: string): number {
  const total =
    ((parseInt(minutes || '0', 10) || 0) * 60 + (parseInt(seconds || '0', 10) || 0)) * 1000
  return total >= MIN_CUSTOM_INTERVAL_MS ? total : 0
}

/** 켠 뒤 몇 번째 주기에 있는지 (0 = 첫 알람 전) */
export function alarmCycle(startedAt: number, intervalMs: number, now: number): number {
  if (intervalMs <= 0) return 0
  return Math.floor(Math.max(0, now - startedAt) / intervalMs)
}

/** 다음 알람까지 남은 시간 (ms, 1 ~ intervalMs) */
export function alarmRemainingMs(startedAt: number, intervalMs: number, now: number): number {
  if (intervalMs <= 0) return 0
  return intervalMs - (Math.max(0, now - startedAt) % intervalMs)
}

/** 남은 시간 표시 — 초 단위 올림, 1시간 이상이면 시:분:초 */
export function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number): string => String(value).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}

function readStartedAt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

/** 저장된 값을 검증해 되살린다 (깨졌거나 없으면 기본값) */
export function parseAlarmsState(raw: string | null): AlarmsState {
  if (!raw) return INITIAL_ALARMS
  try {
    const parsed = JSON.parse(raw) as Partial<Record<keyof AlarmsState, unknown>>
    const customMinutes =
      typeof parsed.customMinutes === 'string'
        ? clampMinutesInput(parsed.customMinutes)
        : INITIAL_ALARMS.customMinutes
    const customSeconds =
      typeof parsed.customSeconds === 'string'
        ? clampSecondsInput(parsed.customSeconds)
        : INITIAL_ALARMS.customSeconds
    // 간격이 너무 짧아 켤 수 없는 값이면 꺼진 상태로 되살린다
    const customStartedAt =
      customIntervalMs(customMinutes, customSeconds) > 0
        ? readStartedAt(parsed.customStartedAt)
        : null
    return {
      buffStartedAt: readStartedAt(parsed.buffStartedAt),
      customStartedAt,
      customMinutes,
      customSeconds,
      volume: parsed.volume === undefined ? DEFAULT_ALARM_VOLUME : clampVolume(parsed.volume)
    }
  } catch {
    return INITIAL_ALARMS
  }
}

export function readAlarmsState(): AlarmsState {
  try {
    return parseAlarmsState(localStorage.getItem(ALARMS_STORAGE_KEY))
  } catch {
    return INITIAL_ALARMS
  }
}

export function writeAlarmsState(state: AlarmsState): void {
  try {
    localStorage.setItem(ALARMS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 저장하지 못해도 알람은 동작한다
  }
}
