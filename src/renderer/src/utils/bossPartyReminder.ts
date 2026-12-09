import type { BossPartyDay, BossPartyMemo, Difficulty } from '@shared/types'
import { DAY_MS, KST_OFFSET_MS, getKstDailyStart } from '@shared/kstTime'
import { DEFAULT_BOSS_PARTY_REMINDER, type ReminderMessage } from '@shared/desktopPreferences'
import { getPartyDays, normalizePartyTime } from './bossParty'

/** 보스 파티 시작 몇 분 전부터 알림을 띄울지 (설정 > 알림에서 바꾼다) */
export const BOSS_PARTY_REMINDER_LEAD_MS = DEFAULT_BOSS_PARTY_REMINDER.leadMinutes * 60 * 1000

/** KST 요일 번호 (Date.getUTCDay 기준 0=일) */
const KST_WEEKDAY: Record<BossPartyDay, number> = {
  일: 0,
  월: 1,
  화: 2,
  수: 3,
  목: 4,
  금: 5,
  토: 6
}

export interface BossPartyReminder {
  /** 파티 한 번의 시작마다 다른 키 (닫은 알림을 다시 띄우지 않는 데 쓴다) */
  key: string
  partyId: string
  title: string
  bossName: string
  difficulty: Difficulty
  /** HH:mm (KST) */
  time: string
  /** 시작 시각 (epoch ms) */
  startAt: number
}

/**
 * 지금 뒤로 horizonMs 안에 시작하는 파티 회차 (시작 시각 KST 기준, 이미 시작한 회차는 뺀다).
 * 요일이 없으면 매일, 있으면 고른 요일들에만 시작한다
 */
function upcomingOccurrences(
  parties: readonly BossPartyMemo[],
  nowMs: number,
  horizonMs: number
): BossPartyReminder[] {
  const todayStart = getKstDailyStart(new Date(nowMs)).getTime()
  const lastDayOffset = Math.ceil(horizonMs / DAY_MS)
  const occurrences: BossPartyReminder[] = []
  for (const party of parties) {
    const time = normalizePartyTime(party.time)
    if (!time) continue
    const [hours, minutes] = time.split(':').map(Number)
    const minuteOfDayMs = (hours * 60 + minutes) * 60 * 1000
    const weekdays = new Set(getPartyDays(party).map((day) => KST_WEEKDAY[day]))
    // 오늘부터 horizon이 닿는 날까지 (자정 바로 전에는 다음 날 00:0x 회차가 들어온다)
    for (let dayOffset = 0; dayOffset <= lastDayOffset; dayOffset++) {
      const startAt = todayStart + dayOffset * DAY_MS + minuteOfDayMs
      if (startAt <= nowMs || startAt - nowMs > horizonMs) continue
      if (weekdays.size > 0 && !weekdays.has(new Date(startAt + KST_OFFSET_MS).getUTCDay())) {
        continue
      }
      occurrences.push({
        key: `${party.id}@${startAt}`,
        partyId: party.id,
        title: party.title.trim() || party.bossName,
        bossName: party.bossName,
        difficulty: party.difficulty,
        time,
        startAt
      })
    }
  }
  return occurrences.sort((a, b) => a.startAt - b.startAt)
}

/** 지금부터 leadMs 안에 시작하는 보스 파티 (알림 대상) */
export function dueBossPartyReminders(
  parties: readonly BossPartyMemo[],
  nowMs: number,
  leadMs: number = BOSS_PARTY_REMINDER_LEAD_MS
): BossPartyReminder[] {
  return upcomingOccurrences(parties, nowMs, leadMs)
}

/** 7일 안에 가장 먼저 시작하는 보스 파티 회차 (시각을 넣은 파티만). 없으면 null */
export function nextBossParty(
  parties: readonly BossPartyMemo[],
  nowMs: number
): BossPartyReminder | null {
  return upcomingOccurrences(parties, nowMs, 7 * DAY_MS)[0] ?? null
}

/** 시작 날 표시 — KST 기준 오늘·내일, 그 뒤는 요일 */
export function partyStartDayLabel(startAt: number, nowMs: number): string {
  const todayStart = getKstDailyStart(new Date(nowMs)).getTime()
  const dayDiff = Math.floor((startAt - todayStart) / DAY_MS)
  if (dayDiff <= 0) return '오늘'
  if (dayDiff === 1) return '내일'
  return ['일', '월', '화', '수', '목', '금', '토'][new Date(startAt + KST_OFFSET_MS).getUTCDay()]
}

/** 시작까지 남은 분 (올림, 최소 1분) */
export function minutesUntilStart(startAt: number, nowMs: number): number {
  return Math.max(1, Math.ceil((startAt - nowMs) / 60_000))
}

/** 보스 파티 Windows 알림 문구 — 파티 이름, 시작 시각·남은 분, 보스 */
export function buildBossPartyReminderMessage(
  reminder: BossPartyReminder,
  nowMs: number
): ReminderMessage {
  return {
    title: reminder.title,
    body: `${reminder.time} · ${minutesUntilStart(reminder.startAt, nowMs)}분 후 시작`,
    detail: `${reminder.bossName} ${reminder.difficulty}`
  }
}
