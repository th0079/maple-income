import type { Character } from '@shared/types'
import type { ReminderMessage, ReminderSchedule } from '@shared/desktopPreferences'
import { getKstWeeklyStart } from '@shared/kstTime'
import { BOSS_MAP } from './bossData'
import { getNextWeeklyReset } from './dashboard'
import { getEntryClearState } from './resetTracker'

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const KST_OFFSET_MS = 9 * HOUR_MS
/** 알림 시각이 지나고 이 시간 안에 앱을 켜면 늦게라도 알린다 */
export const REMINDER_GRACE_MS = 3 * HOUR_MS

export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const

/** now와 같거나 앞선 가장 최근 알림 시각 (요일·시각은 KST). 7일 안에 없으면 null */
export function getLatestOccurrence(
  reminder: Pick<ReminderSchedule, 'days' | 'hour' | 'minute'>,
  now: Date
): Date | null {
  const kst = new Date(now.getTime() + KST_OFFSET_MS)
  for (let back = 0; back <= 7; back += 1) {
    const candidateKst = Date.UTC(
      kst.getUTCFullYear(),
      kst.getUTCMonth(),
      kst.getUTCDate() - back,
      reminder.hour,
      reminder.minute
    )
    if (!reminder.days.includes(new Date(candidateKst).getUTCDay())) continue
    const occurrence = new Date(candidateKst - KST_OFFSET_MS)
    if (occurrence <= now) return occurrence
  }
  return null
}

export interface DueReminder {
  reminder: ReminderSchedule
  /** 이번 회차 알림 시각 */
  occurrence: Date
}

/**
 * 지금 알릴 알림. 켜져 있고, 가장 최근 알림 시각이 지난 지 REMINDER_GRACE_MS 안이며, 그 회차를 아직 알리지 않았고,
 * 알림을 마지막으로 바꾼 뒤의 회차인 것. 남은 보스 알림은 그 회차가 이번 주(주간 초기화 뒤)일 때만
 */
export function getDueReminders(
  reminders: readonly ReminderSchedule[],
  notified: Readonly<Record<string, string>>,
  now: Date
): DueReminder[] {
  const weekStart = getKstWeeklyStart(now).getTime()
  return reminders.flatMap((reminder) => {
    if (!reminder.enabled) return []
    if (reminder.kind === 'custom' && !reminder.message) return []
    const occurrence = getLatestOccurrence(reminder, now)
    if (!occurrence || now.getTime() - occurrence.getTime() > REMINDER_GRACE_MS) return []
    if (occurrence.getTime() < Date.parse(reminder.updatedAt)) return []
    if (reminder.kind === 'bosses' && occurrence.getTime() < weekStart) return []
    if (notified[reminder.id] === occurrence.toISOString()) return []
    return [{ reminder, occurrence }]
  })
}

export interface RemainingWeeklyBosses {
  characterCount: number
  bossCount: number
  /** 이번 주 주간·시즌 보스 전체 수와 잡은 수 (진행률 막대) */
  totalCount: number
  clearedCount: number
  /** 남은 보스가 있는 캐릭터 — 많이 남은 순 */
  characters: { name: string; remaining: number }[]
}

/** 이번 주에 아직 잡지 않은 주간·시즌 보스가 있는 캐릭터 수와 보스 수, 전체 진행 */
export function countRemainingWeeklyBosses(
  characters: readonly Character[],
  now: Date
): RemainingWeeklyBosses {
  let totalCount = 0
  const remainingByCharacter: { name: string; remaining: number }[] = []
  for (const character of characters) {
    const weekly = character.bosses.filter((entry) => {
      const resetType = BOSS_MAP.get(entry.bossKey)?.resetType
      return resetType === 'weekly' || resetType === 'seasonal'
    })
    const remaining = weekly.filter((entry) => {
      const resetType = BOSS_MAP.get(entry.bossKey)?.resetType ?? 'weekly'
      return getEntryClearState(entry, resetType, now) !== 'cleared'
    }).length
    totalCount += weekly.length
    if (remaining > 0) remainingByCharacter.push({ name: character.name, remaining })
  }
  const bossCount = remainingByCharacter.reduce((sum, entry) => sum + entry.remaining, 0)
  return {
    characterCount: remainingByCharacter.length,
    bossCount,
    totalCount,
    clearedCount: totalCount - bossCount,
    characters: remainingByCharacter.sort((a, b) => b.remaining - a.remaining)
  }
}

/** 알림 셋째 줄에 보여 줄 캐릭터 수 (넘치면 `외 N명`) — 셋이면 Windows 알림 폭을 넘어 `외 1 / 명`처럼 줄이 끊긴다 */
const DETAIL_CHARACTER_LIMIT = 2

/**
 * 주간 초기화까지 남은 시간 (분 단위 반올림): `4시간 30분` · `2일 3시간 15분` · `7일`. 0인 단위는 뺀다
 * (예전에는 시간 단위로 올려 수요일 19:30 알림이 `5시간 전`으로 보였다)
 */
export function formatTimeUntilWeeklyReset(now: Date): string {
  const totalMinutes = Math.max(
    1,
    Math.round((getNextWeeklyReset(now).getTime() - now.getTime()) / MINUTE_MS)
  )
  const days = Math.floor(totalMinutes / (24 * 60))
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60)
  const minutes = totalMinutes % 60
  return [days > 0 && `${days}일`, hours > 0 && `${hours}시간`, minutes > 0 && `${minutes}분`]
    .filter(Boolean)
    .join(' ')
}

/** 알림 시각에서 이만큼 안에 띄우면 남은 시간을 정해 둔 알림 시각 기준으로 센다 (1분 확인 주기로 늦게 확인돼도 `4시간 29분`이 되지 않게) */
const ON_TIME_WINDOW_MS = 5 * MINUTE_MS

/** 남은 보스가 없으면 null (알리지 않는다) */
export function buildBossReminderMessage(
  remaining: RemainingWeeklyBosses,
  now: Date,
  /** 이번 회차 알림 시각 — 제때 띄우면 남은 시간을 이 시각 기준으로 센다 */
  occurrence?: Date
): ReminderMessage | null {
  if (remaining.characterCount === 0) return null
  const countdownFrom =
    occurrence && now.getTime() - occurrence.getTime() <= ON_TIME_WINDOW_MS ? occurrence : now
  const shown = remaining.characters
    .slice(0, DETAIL_CHARACTER_LIMIT)
    .map((character) => `${character.name} ${character.remaining}마리`)
  const hidden = remaining.characters.length - shown.length
  const ratio = remaining.totalCount > 0 ? remaining.clearedCount / remaining.totalCount : 0
  return {
    title: `주간 초기화 ${formatTimeUntilWeeklyReset(countdownFrom)} 전`,
    body: `보스 남은 캐릭터 ${remaining.characterCount}명 · ${remaining.bossCount}마리`,
    detail: [shown.join(' · '), hidden > 0 ? `외 ${hidden}명` : ''].filter(Boolean).join(' '),
    progress: {
      title: '이번 주 보스',
      value: ratio,
      valueLabel: `${remaining.clearedCount}/${remaining.totalCount}`,
      status: `${Math.floor(ratio * 100)}%`
    }
  }
}

/** 직접 쓴 문구 알림 — 문구를 제목으로, 맨 아래 작은 글씨에 알림 시각 */
export function buildCustomReminderMessage(
  reminder: Pick<ReminderSchedule, 'message' | 'hour' | 'minute'>
): ReminderMessage {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return {
    title: reminder.message,
    body: '',
    attribution: `${pad(reminder.hour)}:${pad(reminder.minute)}`
  }
}
