import { getWeekKeyFromIso } from './kstTime'

/**
 * 일일·주간 퀘스트 (모든 계정이 함께 쓰는 통합 프로필, userData/profiles.json의 progress.quests).
 * - 앱을 켜기만 하면 받는 출석과 달리, 보스 체크·기록 저장처럼 앱을 실제로 써야 채워진다
 * - 일일 퀘스트는 KST 자정, 주간 퀘스트는 목요일 00:00 KST에 초기화된다
 * - 한 퀘스트는 그 날(주)에 한 번만 경험치를 준다. 같은 행동을 여러 번 해도 더 주지 않는다
 * - 주간 퀘스트는 행동으로 채우거나, 그 주에 일일 퀘스트를 모두 끝낸 날 수·행동한 날 수로 채운다
 * - 퀘스트는 후보(일일 12·주간 10) 중 일일 5개·주간 6개만 보인다. 일일은 날마다, 주간은 주마다 날짜를 씨앗으로
 *   고르므로(같은 날이면 늘 같은 퀘스트) 고른 목록을 저장하지 않는다
 * - 앱의 여러 화면을 써 보는 퀘스트와, 게임에서 한 일(보스·스케줄러 컨텐츠)을 앱에서 확인하는 퀘스트로 이뤄진다
 * Main(저장)과 Renderer(표시)가 같은 계산을 쓰도록 순수 함수만 둔다.
 */

/** 퀘스트를 채우는 사용자 행동 */
export type QuestAction =
  | 'boss'
  | 'bossAll'
  | 'record'
  | 'hunt'
  | 'refresh'
  | 'income'
  | 'settlement'
  | 'spec'
  | 'equipment'
  | 'calendar'
  | 'history'
  | 'enhance'
  /** 스케줄러 컨텐츠로 확인하는 게임 플레이 */
  | 'arcaneDaily'
  | 'monsterPark'
  | 'epicDungeon'
  | 'guildContents'
  | 'mulung'

export const QUEST_ACTIONS: readonly QuestAction[] = [
  'boss',
  'bossAll',
  'record',
  'hunt',
  'refresh',
  'income',
  'settlement',
  'spec',
  'equipment',
  'calendar',
  'history',
  'enhance',
  'arcaneDaily',
  'monsterPark',
  'epicDungeon',
  'guildContents',
  'mulung'
]

/**
 * 주간 퀘스트를 그 주의 기록으로 채우는 조건
 * - fullDays: 그 주에 그 날의 일일 퀘스트를 모두 끝낸 날이 target일
 * - actionDays: 그 주에 action 행동을 한 날이 target일 (그 날 일일 퀘스트로 나왔는지와 상관없이 센다)
 */
export type WeeklyQuestGoal =
  | { kind: 'fullDays'; target: number }
  | { kind: 'actionDays'; action: QuestAction; target: number }

export interface QuestDefinition {
  id: string
  period: 'daily' | 'weekly'
  name: string
  description: string
  xp: number
  /** 이 행동을 하면 채워진다 */
  action?: QuestAction
  /** 주간 퀘스트를 일일 퀘스트 기록으로 채우는 조건 */
  weeklyGoal?: WeeklyQuestGoal
}

/** 하루에 보이는 일일 퀘스트 수 · 한 주에 보이는 주간 퀘스트 수 */
export const DAILY_QUEST_COUNT = 5
export const WEEKLY_QUEST_COUNT = 6

/** 일일 퀘스트 후보 (날마다 DAILY_QUEST_COUNT개가 나온다) */
export const DAILY_QUEST_POOL: readonly QuestDefinition[] = [
  {
    id: 'daily-boss',
    period: 'daily',
    name: '보스 클리어 체크',
    description: '보스를 클리어 표시하기 (자동 추적은 동기화로 새 클리어가 잡히면)',
    xp: 20,
    action: 'boss'
  },
  {
    id: 'daily-arcane-quest',
    period: 'daily',
    name: '일일 퀘스트 완료',
    description: '게임에서 심볼 일일 퀘스트를 끝내고 스케줄러 컨텐츠에서 확인하기',
    xp: 20,
    action: 'arcaneDaily'
  },
  {
    id: 'daily-monster-park',
    period: 'daily',
    name: '몬스터파크',
    description: '게임에서 몬스터파크를 돌고 스케줄러 컨텐츠에서 확인하기',
    xp: 20,
    action: 'monsterPark'
  },
  {
    id: 'daily-hunt',
    period: 'daily',
    name: '사냥 기록',
    description: '사냥 기록을 저장하기',
    xp: 20,
    action: 'hunt'
  },
  {
    id: 'daily-record',
    period: 'daily',
    name: '드롭·가계부 기록',
    description: '드롭 아이템이나 가계부를 기록하기',
    xp: 20,
    action: 'record'
  },
  {
    id: 'daily-refresh',
    period: 'daily',
    name: '캐릭터 새로고침',
    description: '대시보드 [새로고침·동기화]로 캐릭터 정보 갱신하기 (앱을 켤 때 자동 갱신은 제외)',
    xp: 20,
    action: 'refresh'
  },
  {
    id: 'daily-income',
    period: 'daily',
    name: '수익 현황 확인',
    description: '수익 현황 화면을 열어 이번 주 수익 살펴보기',
    xp: 20,
    action: 'income'
  },
  {
    id: 'daily-spec',
    period: 'daily',
    name: '캐릭터 스펙 확인',
    description: '캐릭터 스펙 화면을 열어 스탯 살펴보기',
    xp: 20,
    action: 'spec'
  },
  {
    id: 'daily-equipment',
    period: 'daily',
    name: '장비 확인',
    description: '장비 확인 화면을 열어 장비 살펴보기',
    xp: 20,
    action: 'equipment'
  },
  {
    id: 'daily-calendar',
    period: 'daily',
    name: '활동 달력 확인',
    description: '활동 달력을 열어 기록 살펴보기',
    xp: 20,
    action: 'calendar'
  },
  {
    id: 'daily-history',
    period: 'daily',
    name: '캐릭터 히스토리 확인',
    description: '캐릭터 히스토리를 열어 성장 기록 살펴보기',
    xp: 20,
    action: 'history'
  },
  {
    id: 'daily-enhance',
    period: 'daily',
    name: '강화 기록 확인',
    description: '강화 기록을 열어 스타포스·큐브 기록 살펴보기',
    xp: 20,
    action: 'enhance'
  }
]

/** 주간 퀘스트 후보 (주마다 WEEKLY_QUEST_COUNT개가 나온다) */
export const WEEKLY_QUEST_POOL: readonly QuestDefinition[] = [
  {
    id: 'weekly-settlement',
    period: 'weekly',
    name: '주간 결산 확인',
    description: '주간 결산을 열어 보기',
    xp: 80,
    action: 'settlement'
  },
  {
    id: 'weekly-full-days',
    period: 'weekly',
    name: '오늘의 퀘스트 3일 완료',
    description: '한 주에 오늘의 퀘스트를 모두 끝낸 날 3일',
    xp: 80,
    weeklyGoal: { kind: 'fullDays', target: 3 }
  },
  {
    id: 'weekly-full-days-5',
    period: 'weekly',
    name: '오늘의 퀘스트 5일 완료',
    description: '한 주에 오늘의 퀘스트를 모두 끝낸 날 5일',
    xp: 120,
    weeklyGoal: { kind: 'fullDays', target: 5 }
  },
  {
    id: 'weekly-boss-all',
    period: 'weekly',
    name: '주간 보스 전부 클리어',
    description: '한 캐릭터가 이번 주에 고른 주간 보스(시즌 보스 포함)를 모두 클리어하기',
    xp: 80,
    action: 'bossAll'
  },
  {
    id: 'weekly-record-days',
    period: 'weekly',
    name: '기록 3일',
    description: '한 주에 드롭·가계부를 기록한 날 3일',
    xp: 80,
    weeklyGoal: { kind: 'actionDays', action: 'record', target: 3 }
  },
  {
    id: 'weekly-hunt-days',
    period: 'weekly',
    name: '사냥 3일',
    description: '한 주에 사냥 기록을 저장한 날 3일',
    xp: 80,
    weeklyGoal: { kind: 'actionDays', action: 'hunt', target: 3 }
  },
  {
    id: 'weekly-arcane-days',
    period: 'weekly',
    name: '일일 퀘스트 3일',
    description: '한 주에 게임 심볼 일일 퀘스트를 끝내고 스케줄러 컨텐츠에서 확인한 날 3일',
    xp: 100,
    weeklyGoal: { kind: 'actionDays', action: 'arcaneDaily', target: 3 }
  },
  {
    id: 'weekly-epic-dungeon',
    period: 'weekly',
    name: '에픽 던전',
    description: '게임에서 에픽 던전을 클리어하고 스케줄러 컨텐츠에서 확인하기',
    xp: 100,
    action: 'epicDungeon'
  },
  {
    id: 'weekly-guild',
    period: 'weekly',
    name: '길드 컨텐츠',
    description: '게임에서 지하 수로나 플래그 레이스에 참여하고 스케줄러 컨텐츠에서 확인하기',
    xp: 100,
    action: 'guildContents'
  },
  {
    id: 'weekly-mulung',
    period: 'weekly',
    name: '무릉도장',
    description: '게임에서 무릉도장에 도전하고 스케줄러 컨텐츠에서 확인하기',
    xp: 80,
    action: 'mulung'
  }
]

export const ALL_QUESTS: readonly QuestDefinition[] = [...DAILY_QUEST_POOL, ...WEEKLY_QUEST_POOL]

export function findQuest(id: string): QuestDefinition | undefined {
  return ALL_QUESTS.find((quest) => quest.id === id)
}

/** 문자열 → 32비트 씨앗 (FNV-1a) */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** 씨앗으로 정해지는 의사 난수 0 이상 1 미만 (mulberry32) */
function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 후보에서 씨앗대로 count개를 섞어 고른다. 보이는 순서는 후보 순서를 따른다 */
function pickQuests(
  pool: readonly QuestDefinition[],
  count: number,
  seed: string
): QuestDefinition[] {
  const random = seededRandom(hashSeed(seed))
  const indexes = pool.map((_, index) => index)
  for (let i = indexes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[indexes[i], indexes[j]] = [indexes[j], indexes[i]]
  }
  return indexes
    .slice(0, count)
    .sort((a, b) => a - b)
    .map((index) => pool[index])
}

/** 그 날(KST YYYY-MM-DD)의 일일 퀘스트 — 자정에 바뀐다 */
export function dailyQuestsOn(today: string): QuestDefinition[] {
  return pickQuests(DAILY_QUEST_POOL, DAILY_QUEST_COUNT, `daily:${today}`)
}

/** 그 날이 든 주의 주간 퀘스트 — 목요일 0시에 바뀐다 */
export function weeklyQuestsOn(today: string): QuestDefinition[] {
  return pickQuests(WEEKLY_QUEST_POOL, WEEKLY_QUEST_COUNT, `weekly:${getWeekKeyFromIso(today)}`)
}

/** 그 날 보이는 일일·주간 퀘스트 */
function questsOn(today: string): QuestDefinition[] {
  return [...dailyQuestsOn(today), ...weeklyQuestsOn(today)]
}

export interface QuestState {
  /** 일일 퀘스트를 기록한 날 (KST YYYY-MM-DD), 아직 없으면 '' */
  dayKey: string
  /** 그 날 끝낸 일일 퀘스트 id */
  dailyDone: string[]
  /** 그 날 한 행동 (주간 일수 조건을 하루 한 번만 세고, 같은 행동을 다시 알리지 않는다) */
  dayActions: QuestAction[]
  /** 주간 퀘스트를 기록한 주 (그 주 목요일 KST YYYY-MM-DD), 아직 없으면 '' */
  weekKey: string
  /** 그 주에 끝낸 주간 퀘스트 id */
  weeklyDone: string[]
  /** 그 주에 그 날의 일일 퀘스트를 모두 끝낸 날 수 */
  weekFullDays: number
  /** 그 주에 행동별로 한 날 수 (행동 → 일수) */
  weekActionDays: Partial<Record<QuestAction, number>>
  /** 일일 퀘스트를 모두 끝낸 날 (누적, 업적에 쓴다) */
  totalFullDays: number
  /** 끝낸 퀘스트 수 (누적) */
  totalCompleted: number
}

export const EMPTY_QUEST_STATE: QuestState = {
  dayKey: '',
  dailyDone: [],
  dayActions: [],
  weekKey: '',
  weeklyDone: [],
  weekFullDays: 0,
  weekActionDays: {},
  totalFullDays: 0,
  totalCompleted: 0
}

/** 오늘(KST YYYY-MM-DD) 기준으로 본 상태. 날·주가 바뀌었으면 그 목록을 비운다 (누적 값은 그대로) */
export function currentQuestState(state: QuestState, today: string): QuestState {
  if (!isDateKey(today)) return state
  const weekKey = getWeekKeyFromIso(today)
  const sameDay = state.dayKey === today
  const sameWeek = state.weekKey === weekKey
  if (sameDay && sameWeek) return state
  return {
    ...state,
    dayKey: today,
    dailyDone: sameDay ? state.dailyDone : [],
    dayActions: sameDay ? state.dayActions : [],
    weekKey,
    weeklyDone: sameWeek ? state.weeklyDone : [],
    weekFullDays: sameWeek ? state.weekFullDays : 0,
    weekActionDays: sameWeek ? state.weekActionDays : {}
  }
}

/** 주간 일수 조건의 지금 값 */
function goalValue(
  goal: WeeklyQuestGoal,
  weekFullDays: number,
  weekActionDays: Partial<Record<QuestAction, number>>
): number {
  return goal.kind === 'fullDays' ? weekFullDays : (weekActionDays[goal.action] ?? 0)
}

/** 주간 퀘스트의 이번 주 진행도 (행동으로 채우는 퀘스트는 null) */
export function weeklyQuestProgress(
  state: QuestState,
  quest: QuestDefinition,
  today: string
): { current: number; target: number } | null {
  const goal = quest.weeklyGoal
  if (!goal) return null
  const current = currentQuestState(state, today)
  const value = goalValue(goal, current.weekFullDays, current.weekActionDays)
  return { current: Math.min(value, goal.target), target: goal.target }
}

/** 이 행동을 오늘 이미 알렸고, 이 행동으로 채울 퀘스트가 오늘(이번 주) 남아 있지 않은지 */
export function isQuestActionDone(state: QuestState, action: QuestAction, today: string): boolean {
  const current = currentQuestState(state, today)
  return (
    current.dayActions.includes(action) &&
    questsOn(today)
      .filter((quest) => quest.action === action)
      .every((quest) => isDone(current, quest))
  )
}

export function isQuestDone(state: QuestState, questId: string, today: string): boolean {
  const quest = findQuest(questId)
  return !!quest && isDone(currentQuestState(state, today), quest)
}

/** before 이후 after까지 오늘(이번 주) 새로 끝낸 퀘스트 (다른 창에서 끝낸 퀘스트를 알릴 때 쓴다) */
export function questsDoneSince(
  before: QuestState,
  after: QuestState,
  today: string
): QuestDefinition[] {
  const previous = currentQuestState(before, today)
  const next = currentQuestState(after, today)
  return questsOn(today).filter((quest) => isDone(next, quest) && !isDone(previous, quest))
}

function isDone(current: QuestState, quest: QuestDefinition): boolean {
  return (quest.period === 'daily' ? current.dailyDone : current.weeklyDone).includes(quest.id)
}

export interface QuestActionResult {
  state: QuestState
  /** 이번 행동으로 끝낸 퀘스트 (일수 조건을 채운 주간 퀘스트 포함) */
  completed: QuestDefinition[]
  gainedXp: number
}

/**
 * 오늘(KST YYYY-MM-DD) 한 행동을 반영한다. 오늘 나온 퀘스트만 채우고, 이미 끝낸 퀘스트는 다시 주지 않는다.
 * 행동한 날은 오늘 퀘스트로 나오지 않았어도 주간 일수에 센다. 마지막 기록일보다 이른 날짜(시계를 되돌린 경우)나
 * 잘못된 날짜면 그대로 둔다
 */
export function applyQuestAction(
  state: QuestState,
  action: QuestAction,
  today: string
): QuestActionResult {
  const unchanged: QuestActionResult = { state, completed: [], gainedXp: 0 }
  if (!isDateKey(today) || (state.dayKey && today < state.dayKey)) return unchanged

  const current = currentQuestState(state, today)
  const daily = dailyQuestsOn(today)
  const weekly = weeklyQuestsOn(today)
  const firstToday = !current.dayActions.includes(action)
  const completed = [...daily, ...weekly].filter(
    (quest) => quest.action === action && !isDone(current, quest)
  )
  if (!firstToday && completed.length === 0) return unchanged

  const dayActions = firstToday ? [...current.dayActions, action] : current.dayActions
  const weekActionDays = firstToday
    ? { ...current.weekActionDays, [action]: (current.weekActionDays[action] ?? 0) + 1 }
    : current.weekActionDays
  const dailyDone = [
    ...current.dailyDone,
    ...completed.filter((quest) => quest.period === 'daily').map((quest) => quest.id)
  ]
  const weeklyDone = [
    ...current.weeklyDone,
    ...completed.filter((quest) => quest.period === 'weekly').map((quest) => quest.id)
  ]
  // 이번 행동으로 오늘의 일일 퀘스트를 모두 끝냈으면 그 날을 센다
  const allDone = (done: readonly string[]): boolean =>
    daily.every((quest) => done.includes(quest.id))
  const finishedDay = !allDone(current.dailyDone) && allDone(dailyDone)
  const weekFullDays = current.weekFullDays + (finishedDay ? 1 : 0)

  // 일수 조건을 채운 이번 주 주간 퀘스트
  for (const quest of weekly) {
    const goal = quest.weeklyGoal
    if (!goal || weeklyDone.includes(quest.id)) continue
    if (goalValue(goal, weekFullDays, weekActionDays) >= goal.target) {
      completed.push(quest)
      weeklyDone.push(quest.id)
    }
  }

  return {
    state: {
      ...current,
      dailyDone,
      dayActions,
      weeklyDone,
      weekFullDays,
      weekActionDays,
      totalFullDays: current.totalFullDays + (finishedDay ? 1 : 0),
      totalCompleted: current.totalCompleted + completed.length
    },
    completed,
    gainedXp: completed.reduce((sum, quest) => sum + quest.xp, 0)
  }
}

// ─── 저장 값 검사 ─────────────────────────────────────

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && DATE_KEY_PATTERN.test(value)
}

function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function isQuestAction(value: unknown): value is QuestAction {
  return QUEST_ACTIONS.includes(value as QuestAction)
}

/** 알려진 퀘스트 id만 중복 없이 남긴다 */
function parseQuestIds(value: unknown, period: QuestDefinition['period']): string[] {
  if (!Array.isArray(value)) return []
  const known = new Set(ALL_QUESTS.filter((quest) => quest.period === period).map((q) => q.id))
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && known.has(id)))]
}

/** 알려진 행동만 중복 없이 남긴다 */
function parseActions(value: unknown): QuestAction[] {
  return Array.isArray(value) ? [...new Set(value.filter(isQuestAction))] : []
}

/** 행동별 주간 일수: 알려진 행동만, 0~7일 */
function parseWeekActionDays(value: unknown): Partial<Record<QuestAction, number>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const days: Partial<Record<QuestAction, number>> = {}
  for (const [action, count] of Object.entries(value as Record<string, unknown>)) {
    const value = Math.min(7, nonNegativeInt(count))
    if (isQuestAction(action) && value > 0) days[action] = value
  }
  return days
}

/** 예전 저장 값(일일 퀘스트 id → 일수, v2.60.1까지)을 행동별 일수로 옮긴다 */
function legacyWeekActionDays(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const days: Record<string, unknown> = {}
  for (const [id, count] of Object.entries(value as Record<string, unknown>)) {
    const action = findQuest(id)?.action
    if (action) days[action] = count
  }
  return days
}

/** 파일에서 읽은 값을 저장할 수 있는 모양으로 맞춘다 (잘못된 항목은 기본값) */
export function parseQuestState(value: unknown): QuestState {
  const record = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const dayKey = isDateKey(record.dayKey) ? record.dayKey : ''
  const weekKey = isDateKey(record.weekKey) ? record.weekKey : ''
  const totalFullDays = nonNegativeInt(record.totalFullDays)
  const dailyDone = dayKey ? parseQuestIds(record.dailyDone, 'daily') : []
  return {
    dayKey,
    dailyDone,
    // 예전 저장 값에는 그 날 한 행동이 없어 끝낸 일일 퀘스트의 행동으로 채운다
    dayActions: dayKey
      ? parseActions(
          record.dayActions ?? dailyDone.map((id) => findQuest(id)?.action).filter(Boolean)
        )
      : [],
    weekKey,
    weeklyDone: weekKey ? parseQuestIds(record.weeklyDone, 'weekly') : [],
    weekFullDays: weekKey ? Math.min(7, nonNegativeInt(record.weekFullDays)) : 0,
    weekActionDays: weekKey
      ? parseWeekActionDays(record.weekActionDays ?? legacyWeekActionDays(record.weekDailyDays))
      : {},
    totalFullDays,
    totalCompleted: nonNegativeInt(record.totalCompleted)
  }
}
