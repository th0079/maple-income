/**
 * 이 PC 설정 — 트레이 상주·Windows 시작 시 실행·알림 (Main이 userData/desktop-preferences.json에 둔다).
 * 계정 데이터가 아니라 백업에 싣지 않는다. 알림 요일·시각은 게임 기준 시간(KST)이다
 */

/** 남은 보스(주간 초기화 전까지 잡지 않은 주간·시즌 보스) · 직접 쓴 문구 */
export type ReminderKind = 'bosses' | 'custom'

export interface ReminderSchedule {
  id: string
  kind: ReminderKind
  enabled: boolean
  /** 알릴 요일 (0 일요일 ~ 6 토요일, KST). 하나 이상 */
  days: number[]
  hour: number
  minute: number
  /** 직접 쓴 문구 (kind가 custom일 때) */
  message: string
  /** 마지막으로 바꾼 시각 — 이보다 앞선 알림 시각은 늦게라도 알리지 않는다(만들자마자 알리지 않게) */
  updatedAt: string
}

/** 자동 갱신 주기(분) — 0은 끔. 앱을 켜 둔 동안(트레이 포함) 캐릭터 정보·스케줄러를 새로고침 버튼처럼 받아 온다 */
export const AUTO_REFRESH_MINUTES = [0, 15, 30, 60] as const
export const DEFAULT_AUTO_REFRESH_MINUTES = 30

/** 보스 처치 확인 간격(분) — 0은 끔. 자동 갱신 사이에 보스가 남은 자동 모드 캐릭터의 스케줄러만 확인한다 */
export const BOSS_CHECK_MINUTES = [0, 5, 10, 15, 30] as const
export const DEFAULT_BOSS_CHECK_MINUTES = 5

/** 보스 파티 시작 몇 분 전에 알릴지 */
export const BOSS_PARTY_REMINDER_LEAD_MINUTES = [5, 10, 30] as const

/** 보스 > 보스 파티 시작 알림 (앱 상단 알림·Windows 알림·알림 시점) */
export interface BossPartyReminderPreference {
  banner: boolean
  windows: boolean
  leadMinutes: number
}

export const DEFAULT_BOSS_PARTY_REMINDER: BossPartyReminderPreference = {
  banner: true,
  windows: true,
  leadMinutes: 10
}

/** 보스 파티 알림의 회차 기록 id 앞머리 (`party:<파티 id>`) — 예약 알림 목록과 섞이지 않는다 */
export const BOSS_PARTY_REMINDER_ID_PREFIX = 'party:'

/** 썬데이 메이플 공지 상단 알림 (넥슨 이벤트 공지에서 찾는다) */
export interface SundayMapleNoticePreference {
  enabled: boolean
  /** ✕로 닫은 공지 (다음 주 공지는 새로 뜬다) */
  dismissedNoticeId: number | null
}

export const DEFAULT_SUNDAY_MAPLE_NOTICE: SundayMapleNoticePreference = {
  enabled: true,
  dismissedNoticeId: null
}

export const MAX_REMINDERS = 10
export const REMINDER_MESSAGE_MAX_LENGTH = 60

/** 알림 파일이 없을 때 — 수요일 21시 남은 보스 알림 하나 */
export const DEFAULT_REMINDERS: ReminderSchedule[] = [
  {
    id: 'weekly-reset',
    kind: 'bosses',
    enabled: true,
    days: [3],
    hour: 21,
    minute: 0,
    message: '',
    updatedAt: new Date(0).toISOString()
  }
]

export interface DesktopPreferencesFile {
  /** 창을 닫으면 종료하지 않고 트레이로 숨긴다 */
  closeToTray: boolean
  autoRefreshMinutes: number
  bossCheckMinutes: number
  reminders: ReminderSchedule[]
  bossPartyReminder: BossPartyReminderPreference
  sundayMapleNotice: SundayMapleNoticePreference
  /** 계정 id → 알림 id → 마지막으로 알린 알림 시각(ISO). 같은 회차를 다시 알리지 않는다 */
  reminderNotified: Record<string, Record<string, string>>
}

/** Renderer가 받는 설정 */
export interface DesktopPreferences {
  closeToTray: boolean
  /** Windows 시작 시 실행 (Windows 시작 프로그램 등록 상태) */
  launchAtLogin: boolean
  /** 설치한 앱에서만 시작 프로그램에 등록할 수 있다 (개발 모드는 불가) */
  canLaunchAtLogin: boolean
  autoRefreshMinutes: number
  bossCheckMinutes: number
  reminders: ReminderSchedule[]
  bossPartyReminder: BossPartyReminderPreference
  sundayMapleNotice: SundayMapleNoticePreference
  /** 지금 계정에서 알림 id → 마지막으로 알린 알림 시각 */
  reminderNotified: Record<string, string>
}

export type DesktopPreferencesPatch = Partial<
  Pick<
    DesktopPreferences,
    | 'closeToTray'
    | 'launchAtLogin'
    | 'autoRefreshMinutes'
    | 'bossCheckMinutes'
    | 'reminders'
    | 'bossPartyReminder'
    | 'sundayMapleNotice'
  >
>

/** Windows 알림의 진행률 막대 (예: 이번 주 보스 45/57) */
export interface ReminderProgress {
  title: string
  /** 0~1 */
  value: number
  /** 막대 오른쪽 위 (예: 45/57) */
  valueLabel: string
  /** 막대 왼쪽 아래 (예: 79%) */
  status: string
}

export interface ReminderMessage {
  title: string
  body: string
  /** 셋째 줄 (예: 캐릭터별 남은 보스) */
  detail?: string
  /** 맨 아래 작은 글씨 (예: 알림 시각) */
  attribution?: string
  progress?: ReminderProgress
}

function isAutoRefreshMinutes(value: unknown): value is number {
  return (AUTO_REFRESH_MINUTES as readonly unknown[]).includes(value)
}

function isBossCheckMinutes(value: unknown): value is number {
  return (BOSS_CHECK_MINUTES as readonly unknown[]).includes(value)
}

/** 보스 파티 알림 설정 — 모르는 값은 기본값으로 */
export function parseBossPartyReminder(value: unknown): BossPartyReminderPreference {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  return {
    banner: typeof record.banner === 'boolean' ? record.banner : DEFAULT_BOSS_PARTY_REMINDER.banner,
    windows:
      typeof record.windows === 'boolean' ? record.windows : DEFAULT_BOSS_PARTY_REMINDER.windows,
    leadMinutes: (BOSS_PARTY_REMINDER_LEAD_MINUTES as readonly unknown[]).includes(
      record.leadMinutes
    )
      ? (record.leadMinutes as number)
      : DEFAULT_BOSS_PARTY_REMINDER.leadMinutes
  }
}

/** 썬데이 메이플 공지 설정 — 모르는 값은 기본값으로 */
export function parseSundayMapleNotice(value: unknown): SundayMapleNoticePreference {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const dismissed = record.dismissedNoticeId
  return {
    enabled:
      typeof record.enabled === 'boolean' ? record.enabled : DEFAULT_SUNDAY_MAPLE_NOTICE.enabled,
    dismissedNoticeId:
      typeof dismissed === 'number' && Number.isSafeInteger(dismissed) && dismissed > 0
        ? dismissed
        : null
  }
}

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function parseReminder(value: unknown): ReminderSchedule | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || !record.id || record.id.length > 64) return null
  if (record.kind !== 'bosses' && record.kind !== 'custom') return null
  if (!isIntegerIn(record.hour, 0, 23) || !isIntegerIn(record.minute, 0, 59)) return null
  const days = Array.isArray(record.days)
    ? [...new Set(record.days.filter((day): day is number => isIntegerIn(day, 0, 6)))].sort(
        (a, b) => a - b
      )
    : []
  if (days.length === 0) return null
  const message =
    typeof record.message === 'string'
      ? record.message.trim().slice(0, REMINDER_MESSAGE_MAX_LENGTH)
      : ''
  const updatedAt =
    typeof record.updatedAt === 'string' && !Number.isNaN(Date.parse(record.updatedAt))
      ? record.updatedAt
      : new Date(0).toISOString()
  return {
    id: record.id,
    kind: record.kind,
    enabled: record.enabled !== false,
    days,
    hour: record.hour,
    minute: record.minute,
    message,
    updatedAt
  }
}

/** 알림 목록 — 잘못된 항목·같은 id는 버리고 최대 MAX_REMINDERS개 */
export function parseReminders(value: unknown): ReminderSchedule[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const reminders: ReminderSchedule[] = []
  for (const item of value) {
    const reminder = parseReminder(item)
    if (!reminder || seen.has(reminder.id)) continue
    seen.add(reminder.id)
    reminders.push(reminder)
    if (reminders.length >= MAX_REMINDERS) break
  }
  return reminders
}

export function parseDesktopPreferencesFile(value: unknown): DesktopPreferencesFile {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const notified: Record<string, Record<string, string>> = {}
  if (record.reminderNotified && typeof record.reminderNotified === 'object') {
    for (const [profileId, byReminder] of Object.entries(record.reminderNotified)) {
      if (!byReminder || typeof byReminder !== 'object') continue
      const entries = Object.entries(byReminder).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
      notified[profileId] = Object.fromEntries(entries)
    }
  }
  return {
    closeToTray: record.closeToTray === true,
    autoRefreshMinutes: isAutoRefreshMinutes(record.autoRefreshMinutes)
      ? record.autoRefreshMinutes
      : DEFAULT_AUTO_REFRESH_MINUTES,
    bossCheckMinutes: isBossCheckMinutes(record.bossCheckMinutes)
      ? record.bossCheckMinutes
      : DEFAULT_BOSS_CHECK_MINUTES,
    reminders: Array.isArray(record.reminders)
      ? parseReminders(record.reminders)
      : DEFAULT_REMINDERS,
    bossPartyReminder: parseBossPartyReminder(record.bossPartyReminder),
    sundayMapleNotice: parseSundayMapleNotice(record.sundayMapleNotice),
    reminderNotified: notified
  }
}

/** Renderer가 보낸 변경 요청에서 알맞은 값만 남긴다 */
export function parseDesktopPreferencesPatch(value: unknown): DesktopPreferencesPatch {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const patch: DesktopPreferencesPatch = {}
  if (typeof record.closeToTray === 'boolean') patch.closeToTray = record.closeToTray
  if (typeof record.launchAtLogin === 'boolean') patch.launchAtLogin = record.launchAtLogin
  if (isAutoRefreshMinutes(record.autoRefreshMinutes)) {
    patch.autoRefreshMinutes = record.autoRefreshMinutes
  }
  if (isBossCheckMinutes(record.bossCheckMinutes)) {
    patch.bossCheckMinutes = record.bossCheckMinutes
  }
  if (Array.isArray(record.reminders)) patch.reminders = parseReminders(record.reminders)
  if (record.bossPartyReminder && typeof record.bossPartyReminder === 'object') {
    patch.bossPartyReminder = parseBossPartyReminder(record.bossPartyReminder)
  }
  if (record.sundayMapleNotice && typeof record.sundayMapleNotice === 'object') {
    patch.sundayMapleNotice = parseSundayMapleNotice(record.sundayMapleNotice)
  }
  return patch
}

function parseReminderProgress(value: unknown): ReminderProgress | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { title, value: ratio, valueLabel, status } = value as Record<string, unknown>
  if (
    typeof title !== 'string' ||
    typeof ratio !== 'number' ||
    !Number.isFinite(ratio) ||
    typeof valueLabel !== 'string' ||
    typeof status !== 'string'
  ) {
    return undefined
  }
  return {
    title: title.slice(0, 40),
    value: Math.min(1, Math.max(0, ratio)),
    valueLabel: valueLabel.slice(0, 40),
    status: status.slice(0, 40)
  }
}

export function parseReminderMessage(value: unknown): ReminderMessage | null {
  if (!value || typeof value !== 'object') return null
  const { title, body, detail, attribution, progress } = value as Record<string, unknown>
  if (typeof title !== 'string' || typeof body !== 'string') return null
  const parsedProgress = parseReminderProgress(progress)
  return {
    title: title.slice(0, 100),
    body: body.slice(0, 200),
    ...(typeof detail === 'string' && detail && { detail: detail.slice(0, 200) }),
    ...(typeof attribution === 'string' &&
      attribution && { attribution: attribution.slice(0, 60) }),
    ...(parsedProgress && { progress: parsedProgress })
  }
}
