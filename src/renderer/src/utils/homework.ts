import type {
  SchedulerCharacterStateResponse,
  SchedulerDailyContent,
  SchedulerWeeklyContent
} from '@shared/types'

/**
 * 숙제 (스케줄러 API `daily_contents`·`weekly_contents`).
 * - registration_flag: 게임 안 스케줄러에 등록했는지 ('true'/'false' 문자열)
 * - type 'quest'는 quest_state("0" 기타 · "1" 진행 중 · "2" 완료)로,
 *   'contents'는 now_count/max_count(완료 횟수 또는 점수)로 판정한다.
 *   max_count가 0이면 최대치가 없는 점수·횟수(지하 수로 점수, 에픽 던전 등)라 한 번이라도 했으면 완료로 본다
 */

export type HomeworkCycle = 'daily' | 'weekly'
/**
 * 숙제를 함께 쓰는 단위. API는 캐릭터마다 따로 응답하지만 공유 숙제는 모든 캐릭터 응답에 같은 값이 온다
 * (2026-10-24~28 날짜별 응답이 캐릭터끼리 늘 같음)
 * - nexon: 넥슨 ID 공통 (에픽 던전, 주 3종)
 * - world: 월드 공통 (몬스터파크 하루 14회, 익스트림 몬스터파크 주에 월드 내 2캐릭터, 유니온 드래곤 퇴치 주 1회)
 * - guild: 같은 길드의 계정 캐릭터끼리 공유 (주간 미션·지하 수로·플래그 레이스) — 기록은 한 캐릭터의 응답에만 온다
 * - character: 캐릭터마다
 */
export type HomeworkShare = 'character' | 'world' | 'guild' | 'nexon'
export type HomeworkStatus = 'done' | 'progress' | 'todo'

export interface HomeworkItem {
  /** 같은 숙제를 캐릭터끼리 맞추는 키 (`주기:이름`) */
  key: string
  cycle: HomeworkCycle
  /** API의 콘텐츠/퀘스트 이름 그대로 */
  name: string
  /** 표 머리에 쓸 짧은 이름 */
  label: string
  /** 표 머리 묶음 이름 */
  group: string
  registered: boolean
  status: HomeworkStatus
  nowCount: number
  maxCount: number
  isQuest: boolean
  /** now_count가 점수인 콘텐츠 (지하 수로·플래그 레이스) — 칸에 점수를 함께 적는다 */
  isScore: boolean
  /** 함께 쓰는 단위 — 공유 숙제는 캐릭터 표가 아니라 공통 줄로 */
  share: HomeworkShare
}

export interface CharacterHomework {
  daily: HomeworkItem[]
  weekly: HomeworkItem[]
}

type SchedulerContent = SchedulerDailyContent | SchedulerWeeklyContent

/** 지역 이름이 들어간 일일 퀘스트 (심볼 일퀘)는 지역 이름만 짧게 쓴다 */
const DAILY_QUEST_REGIONS = [
  '소멸의 여로',
  '츄츄 아일랜드',
  '레헬른',
  '아르카나',
  '모라스',
  '에스페라',
  '문브릿지',
  '고통의 미궁',
  '리멘',
  '세르니움',
  '아르크스',
  '오디움',
  '도원경',
  '아르테리아',
  '카르시온',
  '탈라하트',
  '기어드락',
  '울티마 폴리스'
]

/** 아케인리버 주간 콘텐츠 (이름에 묶음 표시가 없다) */
const ARCANE_WEEKLY_CONTENTS = new Set([
  '에르다 스펙트럼',
  '배고픈 무토',
  '미드나잇 체이서',
  '스피릿 세이비어',
  '엔하임 디펜스',
  '프로텍트 에스페라'
])

/** 묶음 표시를 떼도 긴 이름 */
const SHORT_LABELS: Readonly<Record<string, string>> = {
  '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?': '익스트림 몬스터파크',
  '[메이플 유니온] 주간 드래곤 퇴치': '드래곤 퇴치',
  '[메이플 유니온] PC방 주간 드래곤 퇴치': 'PC방 드래곤 퇴치',
  '[길드] 주간 미션 포인트': '주간 미션',
  // 그란디스 주간 퀘스트는 지역 이름으로 (게임 데이터 제목: [소멸의 여로] 성실한 조사에 대한 보답 등)
  '[주간 퀘스트] 성실한 조사에 대한 보답': '소멸의 여로',
  '[주간 퀘스트] 크리티아스 주간 임무': '크리티아스',
  '[주간 퀘스트] 타락한 세계수 주간 임무': '세계수',
  '[주간 퀘스트] 타락한 세계수 정화에 대한 보답': '세계수 보답',
  '[주간 퀘스트] 헤이븐 주간 임무': '헤이븐',
  '[주간 퀘스트] 꾸준한 의뢰에 대한 보답': '헤이븐 보답'
}

const EPIC_DUNGEON_PREFIX = '에픽 던전 :'

/** now_count가 점수인 콘텐츠 */
const SCORE_CONTENTS = new Set(['[길드] 지하 수로', '[길드] 플래그 레이스'])

/** 넥슨 ID당 한 주에 할 수 있는 에픽 던전 종류 수 */
export const EPIC_DUNGEON_WEEKLY_LIMIT = 3

/** 월드 공통 숙제 (어느 캐릭터가 했는지 API로 알 수 없다) */
const WORLD_SHARED = new Set([
  '몬스터파크',
  '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?',
  '[메이플 유니온] 주간 드래곤 퇴치',
  '[메이플 유니온] PC방 주간 드래곤 퇴치'
])

/** 같은 길드의 계정 캐릭터끼리 공유하는 숙제 */
const GUILD_SHARED = new Set([
  '[길드] 주간 미션 포인트',
  '[길드] 지하 수로',
  '[길드] 플래그 레이스'
])

export function homeworkShare(name: string): HomeworkShare {
  if (name.startsWith(EPIC_DUNGEON_PREFIX)) return 'nexon'
  if (WORLD_SHARED.has(name)) return 'world'
  return GUILD_SHARED.has(name) ? 'guild' : 'character'
}

const MONSTER_PARK = '몬스터파크'
/** 몬스터파크 하루 월드당 입장 횟수 */
const MONSTER_PARK_DAILY_LIMIT = 14

/** 기억한 공유 숙제를 다시 만들 때 쓰는 응답 순서 (2026-11-10 응답, 정하지 않은 숙제는 뒤에) */
const SHARED_RESPONSE_ORDER = [
  MONSTER_PARK,
  '에픽 던전 : 하이마운틴',
  '에픽 던전 : 앵글러 컴퍼니',
  '에픽 던전 : 악몽선경',
  '에픽 던전 : 아우룸 레기스',
  '[메이플 유니온] 주간 드래곤 퇴치',
  '[메이플 유니온] PC방 주간 드래곤 퇴치',
  '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?'
]

/** 공유 숙제를 공통 줄에 놓는 순서 (정하지 않은 숙제는 뒤에 응답 순서대로) */
const SHARED_ORDER = [
  '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?',
  '[메이플 유니온] 주간 드래곤 퇴치',
  '[메이플 유니온] PC방 주간 드래곤 퇴치'
]

/** 표에서 앞에 두는 묶음 (주간: 공통 줄(에픽 던전) 바로 다음에 길드) */
const LEADING_GROUPS = ['길드']

/** 앞의 `[묶음]` 표시를 나눈다 (없으면 묶음은 '') */
function splitBracketPrefix(name: string): { prefix: string; rest: string } {
  const trimmed = name.trim()
  if (!trimmed.startsWith('[')) return { prefix: '', rest: trimmed }
  const end = trimmed.indexOf(']')
  if (end < 0) return { prefix: '', rest: trimmed }
  return { prefix: trimmed.slice(1, end).trim(), rest: trimmed.slice(end + 1).trim() }
}

export function homeworkGroup(name: string, isQuest: boolean): string {
  const trimmed = name.trim()
  if (trimmed.startsWith(EPIC_DUNGEON_PREFIX)) return '에픽 던전'
  if (ARCANE_WEEKLY_CONTENTS.has(trimmed)) return '아케인리버'
  const { prefix } = splitBracketPrefix(trimmed)
  if (prefix) return prefix
  if (trimmed === MONSTER_PARK) return MONSTER_PARK
  return isQuest ? '퀘스트' : '콘텐츠'
}

export function homeworkLabel(name: string): string {
  const trimmed = name.trim()
  if (SHORT_LABELS[trimmed]) return SHORT_LABELS[trimmed]
  if (trimmed.startsWith(EPIC_DUNGEON_PREFIX)) {
    return trimmed.slice(EPIC_DUNGEON_PREFIX.length).trim() || trimmed
  }
  const { prefix, rest } = splitBracketPrefix(trimmed)
  if (prefix === '일일 퀘스트') {
    const region = DAILY_QUEST_REGIONS.find((keyword) => rest.includes(keyword))
    if (region) return region
  }
  return rest || trimmed
}

function toCount(value: unknown): number {
  const count = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
}

export function homeworkStatus(content: {
  type: string
  quest_state: string | null
  now_count: number
  max_count: number
}): HomeworkStatus {
  if (content.type === 'quest') {
    const state = String(content.quest_state ?? '')
    if (state === '2') return 'done'
    return state === '1' ? 'progress' : 'todo'
  }
  const now = toCount(content.now_count)
  const max = toCount(content.max_count)
  if (max > 0) {
    if (now >= max) return 'done'
    return now > 0 ? 'progress' : 'todo'
  }
  return now > 0 ? 'done' : 'todo'
}

function toItems(cycle: HomeworkCycle, contents: unknown): HomeworkItem[] {
  if (!Array.isArray(contents)) return []
  const seen = new Set<string>()
  const items: HomeworkItem[] = []
  for (const raw of contents as SchedulerContent[]) {
    if (!raw || typeof raw.content_name !== 'string' || !raw.content_name.trim()) continue
    const name = raw.content_name.trim()
    const key = `${cycle}:${name}`
    if (seen.has(key)) continue
    seen.add(key)
    const isQuest = raw.type === 'quest'
    items.push({
      key,
      cycle,
      name,
      label: homeworkLabel(name),
      group: homeworkGroup(name, isQuest),
      registered: String(raw.registration_flag) === 'true',
      status:
        name === EXTREME_MONSTER_PARK_QUEST
          ? extremeMonsterParkStatus(raw.quest_state)
          : homeworkStatus(raw),
      nowCount: toCount(raw.now_count),
      maxCount: toCount(raw.max_count),
      isQuest,
      isScore: SCORE_CONTENTS.has(name),
      share: homeworkShare(name)
    })
  }
  return items
}

const STATUS_RANK: Record<HomeworkStatus, number> = { todo: 0, progress: 1, done: 2 }

/**
 * '등록한 컨텐츠' 보기에 남기는 숙제: 스케줄러에 등록했거나, 등록하지 않았어도 이미 했거나 하는 중인 것.
 * 클리어한 컨텐츠의 registration_flag가 false로 바뀌어 오는 일이 있다
 * (에픽 던전 : 아우룸 레기스, 2026-10-28 아침 true → 저녁 false, 클리어 값은 그대로)
 */
export function isTrackedHomework(item: Pick<HomeworkItem, 'registered' | 'status'>): boolean {
  return item.registered || item.status !== 'todo'
}

/** 두 상태 중 더 앞선 것 (미완료 < 진행 중 < 완료) */
export function bestHomeworkStatus(a: HomeworkStatus, b: HomeworkStatus): HomeworkStatus {
  return STATUS_RANK[b] > STATUS_RANK[a] ? b : a
}

/** 익스트림 몬스터파크 보상 퀘스트 (클리어 자체는 스케줄러 정의상 blocked라 API에 오지 않는다) */
export const EXTREME_MONSTER_PARK_QUEST = '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?'
/**
 * 익스트림 몬스터파크를 한 주에 깰 수 있는 월드 내 캐릭터 수.
 * 보상 퀘스트가 진행 중(1)·미완료면 `0 / 2`, 완료(2)면 숫자 없이 체크만 둔다.
 * 완료 신호는 몇 캐릭터가 깼든 같고(월드 내 모든 캐릭터 응답이 같은 값, now/max_count 0 — 2026-11-17 실제 응답),
 * 1캐릭터인지 2캐릭터인지 알 수 없어 `1 / 2`·`2 / 2`를 쓰지 않는다 (사용자 지정 2026-11-17, 이전 `1 / 2` 표시를 바꿈)
 */
export const EXTREME_MONSTER_PARK_WEEKLY_LIMIT = 2

/** 익스트림 몬스터파크 보상 퀘스트 상태 → 숙제 상태 */
function extremeMonsterParkStatus(questState: string | null): HomeworkStatus {
  const state = String(questState ?? '')
  return state === '2' ? 'done' : state === '1' ? 'progress' : 'todo'
}

/**
 * 이번 주(목요일 0시 초기화) 안의 지난 날짜들 — 어제부터 이번 주 목요일까지 최근 순 (KST YYYY-MM-DD).
 * 오늘이 목요일이면 빈 배열
 */
export function weekLookbackDates(todayKst: string): string[] {
  const [year, month, day] = todayKst.split('-').map(Number)
  const today = new Date(Date.UTC(year, month - 1, day))
  const sinceThursday = (today.getUTCDay() - 4 + 7) % 7
  const dates: string[] = []
  for (let back = 1; back <= sinceThursday; back += 1) {
    dates.push(new Date(today.getTime() - back * 86_400_000).toISOString().slice(0, 10))
  }
  return dates
}

/** 어제부터 count일 전까지 최근 순 (KST YYYY-MM-DD) */
export function previousKstDates(todayKst: string, count: number): string[] {
  const [year, month, day] = todayKst.split('-').map(Number)
  const today = Date.UTC(year, month - 1, day)
  return Array.from({ length: count }, (_, index) =>
    new Date(today - (index + 1) * 86_400_000).toISOString().slice(0, 10)
  )
}

/** 이번 주(목요일 0시 초기화)를 가리키는 키 — 이번 주 목요일 날짜 (KST YYYY-MM-DD) */
export function weekStartKst(todayKst: string): string {
  const dates = weekLookbackDates(todayKst)
  return dates[dates.length - 1] ?? todayKst
}

/**
 * 저장해 둔(마지막으로 받은) 숙제를 오늘 기준으로 — 저장한 뒤 일간 초기화(0시)가 지났으면 일간을,
 * 주간 초기화(목요일 0시)가 지났으면 주간을 처음 상태(할 일·0회)로 되돌린다. 등록 목록은 그대로 둔다
 */
export function homeworkAfterResets(
  homework: CharacterHomework,
  savedKst: string,
  todayKst: string
): CharacterHomework {
  const reset = (items: readonly HomeworkItem[]): HomeworkItem[] =>
    items.map((item) => ({ ...item, status: 'todo', nowCount: 0 }))
  return {
    daily: savedKst === todayKst ? homework.daily : reset(homework.daily),
    weekly:
      weekStartKst(savedKst) === weekStartKst(todayKst) ? homework.weekly : reset(homework.weekly)
  }
}

/**
 * share 단위로 함께 쓰는 숙제를 캐릭터들의 응답에서 하나로 합친다 (응답 순서 유지).
 * 같은 단위 안의 캐릭터끼리는 값이 같지만, 한 캐릭터만 새로 받았을 때를 대비해 가장 앞선 값을 쓴다
 * (한 캐릭터라도 끝냈으면 완료, 등록했으면 등록). world는 한 월드의 캐릭터들만 넘긴다
 */
export function mergeSharedHomework(
  lists: readonly (readonly HomeworkItem[])[],
  share: Exclude<HomeworkShare, 'character'>
): HomeworkItem[] {
  const merged = new Map<string, HomeworkItem>()
  for (const list of lists) {
    for (const item of list) {
      if (item.share !== share) continue
      const prev = merged.get(item.key)
      if (!prev) {
        merged.set(item.key, item)
        continue
      }
      merged.set(item.key, {
        ...prev,
        registered: prev.registered || item.registered,
        status: STATUS_RANK[item.status] > STATUS_RANK[prev.status] ? item.status : prev.status,
        nowCount: Math.max(prev.nowCount, item.nowCount),
        maxCount: Math.max(prev.maxCount, item.maxCount)
      })
    }
  }
  const order = (item: HomeworkItem): number => {
    const index = SHARED_ORDER.indexOf(item.name)
    return index < 0 ? SHARED_ORDER.length : index
  }
  // Array.prototype.sort는 안정 정렬이라 순서를 정하지 않은 숙제끼리는 응답 순서가 남는다
  return [...merged.values()].sort((a, b) => order(a) - order(b))
}

/** 캐릭터 줄에 둘 숙제 (공유 숙제 제외 — 길드를 모르는 캐릭터는 길드 숙제를 캐릭터 줄에 둔다) */
export function characterHomework(list: readonly HomeworkItem[], inGuild = false): HomeworkItem[] {
  return list.filter((item) => item.share === 'character' || (item.share === 'guild' && !inGuild))
}

/** 공유 숙제를 한(진행 중 포함) 캐릭터 이름 — 길드 숙제는 한 캐릭터의 응답에만 기록이 온다 */
export function sharedHomeworkDoers(
  rows: readonly { name: string; items: readonly HomeworkItem[] }[],
  key: string
): string[] {
  return rows
    .filter((row) => row.items.some((item) => item.key === key && item.status !== 'todo'))
    .map((row) => row.name)
}

/** 스케줄러 응답에서 일일·주간 숙제를 꺼낸다 */
export function parseSchedulerHomework(
  response: Pick<SchedulerCharacterStateResponse, 'daily_contents' | 'weekly_contents'>
): CharacterHomework {
  return {
    daily: toItems('daily', response.daily_contents),
    weekly: toItems('weekly', response.weekly_contents)
  }
}

/**
 * 캐릭터마다 기록되는 숙제 (캐릭터·길드 단위). 초기화 뒤 아직 접속하지 않은 캐릭터의 응답에서는 그 주기의
 * 이 숙제들이 통째로 빠지고 공유 숙제만 온다 — 주간 초기화 뒤엔 일일·주간 모두(2026-10-29 목: 일일 1·주간 7개),
 * 일간 초기화 뒤엔 일일만(2026-10-30: 일일 1·주간 23개). 보스가 월간만 오는 것과 같은 현상
 */
export function isPerCharacterHomework(item: Pick<HomeworkItem, 'share'>): boolean {
  return item.share === 'character' || item.share === 'guild'
}

export function hasPerCharacterHomework(homework: CharacterHomework): boolean {
  return [...homework.daily, ...homework.weekly].some(isPerCharacterHomework)
}

export const HOMEWORK_CYCLES: readonly HomeworkCycle[] = ['daily', 'weekly']

/** 캐릭터 숙제가 통째로 빠진 주기 (그 주기의 초기화 뒤 아직 접속하지 않음) */
export function missingHomeworkCycles(homework: CharacterHomework): HomeworkCycle[] {
  return HOMEWORK_CYCLES.filter((cycle) => !homework[cycle].some(isPerCharacterHomework))
}

/** 기억해 두는 캐릭터 숙제 등록 목록 (응답 항목을 다시 만들 만큼만) */
export interface SavedHomeworkItem {
  name: string
  type: string
  maxCount: number
}

export interface SavedHomework {
  daily: SavedHomeworkItem[]
  weekly: SavedHomeworkItem[]
}

/**
 * 정상 응답에서 등록한 캐릭터 숙제만 꺼낸다. 클리어하면 등록이 false로 바뀌어 오기도 해서
 * 등록했거나 손댄(isTrackedHomework) 것을 등록한 것으로 본다
 */
export function savedHomeworkOf(homework: CharacterHomework): SavedHomework {
  const pick = (items: readonly HomeworkItem[]): SavedHomeworkItem[] =>
    items
      .filter((item) => isTrackedHomework(item) && isPerCharacterHomework(item))
      .map((item) => ({
        name: item.name,
        type: item.isQuest ? 'quest' : 'contents',
        maxCount: item.maxCount
      }))
  return { daily: pick(homework.daily), weekly: pick(homework.weekly) }
}

/**
 * 기억할 등록 목록: 캐릭터 숙제가 온 주기는 이 응답 기준으로 새로 쓰고, 빠진 주기는 기억한 목록을 그대로 둔다
 */
export function mergeSavedHomework(
  previous: SavedHomework | null | undefined,
  homework: CharacterHomework
): SavedHomework {
  const fresh = savedHomeworkOf(homework)
  const missing = missingHomeworkCycles(homework)
  return {
    daily: missing.includes('daily') ? (previous?.daily ?? []) : fresh.daily,
    weekly: missing.includes('weekly') ? (previous?.weekly ?? []) : fresh.weekly
  }
}

/**
 * 캐릭터 숙제가 통째로 빠진 주기(아직 갱신 전)는 기억해 둔 그 주기의 등록 목록을 미완료로 채운다.
 * 캐릭터 숙제가 온 주기는 그대로 둔다
 */
export function withSavedHomework(
  homework: CharacterHomework,
  saved: SavedHomework | null | undefined
): CharacterHomework {
  const missing = missingHomeworkCycles(homework)
  if (!saved || missing.length === 0) return homework
  const restore = (cycle: HomeworkCycle, items: readonly SavedHomeworkItem[]): HomeworkItem[] =>
    toItems(
      cycle,
      items.map((item) => ({
        content_name: item.name,
        type: item.type,
        registration_flag: 'true',
        now_count: 0,
        max_count: item.maxCount,
        quest_state: '0'
      }))
    )
  const fill = (cycle: HomeworkCycle): HomeworkItem[] =>
    missing.includes(cycle)
      ? [...homework[cycle], ...restore(cycle, saved[cycle])]
      : homework[cycle]
  return { daily: fill('daily'), weekly: fill('weekly') }
}

/** 기억해 두는 공유 숙제 등록: 묶음(`nexon` · `world:<월드>`) → 숙제 키 */
export type SharedRegistrations = Record<string, string[]>

function sharedRegistrationScope(item: Pick<HomeworkItem, 'share'>, world: string): string | null {
  if (item.share === 'nexon') return 'nexon'
  if (item.share === 'world') return `world:${world}`
  return null
}

/** 기억한 공유 숙제 이름 → 미완료 응답 항목 (몬스터파크·에픽 던전은 횟수 콘텐츠, 나머지는 퀘스트) */
function rememberedSharedContent(name: string): SchedulerContent {
  const isQuest = name !== MONSTER_PARK && !name.startsWith(EPIC_DUNGEON_PREFIX)
  return {
    content_name: name,
    type: isQuest ? 'quest' : 'contents',
    registration_flag: 'true',
    now_count: 0,
    max_count: name === MONSTER_PARK ? MONSTER_PARK_DAILY_LIMIT : 0,
    quest_state: isQuest ? '0' : null
  }
}

/**
 * 주기에 공유 숙제가 하나도 오지 않으면(2026-11-12 목 주간 초기화 직후: 모든 캐릭터의 일일·주간이 통째로 빈 응답)
 * 기억한 그 주기의 공유 숙제 등록을 미완료로 앞에 채운다. 공유 숙제가 하나라도 온 주기는 응답 그대로 둔다
 */
function withRestoredShared(
  cycle: HomeworkCycle,
  items: readonly HomeworkItem[],
  world: string,
  remembered: Readonly<SharedRegistrations>
): readonly HomeworkItem[] {
  if (items.some((item) => sharedRegistrationScope(item, world))) return items
  const prefix = `${cycle}:`
  const names = ['nexon', `world:${world}`]
    .flatMap((scope) => remembered[scope] ?? [])
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length))
  if (names.length === 0) return items
  const order = (item: HomeworkItem): number => {
    const index = SHARED_RESPONSE_ORDER.indexOf(item.name)
    return index < 0 ? SHARED_RESPONSE_ORDER.length : index
  }
  const restored = toItems(cycle, names.map(rememberedSharedContent)).sort(
    (a, b) => order(a) - order(b)
  )
  return [...restored, ...items]
}

/**
 * 공유 숙제(넥슨 ID·월드 공통)의 등록은 모든 캐릭터 응답에 마지막으로 접속한 캐릭터의 값이 똑같이 와서
 * (2026-10-29 다섯 캐릭터 모두 아우룸 레기스 true·익스트림 false → 다른 캐릭터 접속 뒤 모두 false·true),
 * 다른 캐릭터로 접속하면 앞 캐릭터가 등록한 컨텐츠가 꺼진다. 한 번이라도 등록했거나 손댄(isTrackedHomework)
 * 공유 숙제를 묶음별로 기억해 등록한 것으로 둔다(캐릭터들의 등록을 OR) — 어느 캐릭터의 값인지 알 수 없어
 * 꺼져 온 등록은 취소로 보지 않는다. 공유 숙제가 통째로 빠진 주기는 기억한 등록으로 채운다(withRestoredShared)
 */
export function withRememberedShared(
  homework: CharacterHomework,
  world: string,
  remembered: Readonly<SharedRegistrations>
): { homework: CharacterHomework; remembered: SharedRegistrations } {
  const scopes = new Map<string, Set<string>>()
  const keysOf = (scope: string): Set<string> => {
    let keys = scopes.get(scope)
    if (!keys) {
      keys = new Set(remembered[scope] ?? [])
      scopes.set(scope, keys)
    }
    return keys
  }
  const apply = (items: readonly HomeworkItem[]): HomeworkItem[] =>
    items.map((item) => {
      const scope = sharedRegistrationScope(item, world)
      if (!scope) return item
      const keys = keysOf(scope)
      if (isTrackedHomework(item)) {
        keys.add(item.key)
        return item
      }
      return keys.has(item.key) ? { ...item, registered: true } : item
    })
  const fill = (cycle: HomeworkCycle): HomeworkItem[] =>
    apply(withRestoredShared(cycle, homework[cycle], world, remembered))
  return {
    homework: { daily: fill('daily'), weekly: fill('weekly') },
    remembered: {
      ...remembered,
      ...Object.fromEntries([...scopes].map(([scope, keys]) => [scope, [...keys]]))
    }
  }
}

/** 응답에 알 수 없는 type이 있으면 그 값들 (판정은 횟수 기준으로 하되 로그로 남긴다) */
export function unknownHomeworkTypes(
  response: Pick<SchedulerCharacterStateResponse, 'daily_contents' | 'weekly_contents'>
): string[] {
  const types = new Set<string>()
  for (const list of [response.daily_contents, response.weekly_contents]) {
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (item && item.type !== 'quest' && item.type !== 'contents') types.add(String(item.type))
    }
  }
  return [...types]
}

export interface HomeworkColumn {
  key: string
  name: string
  label: string
  group: string
  /** 점수 칸 (지하 수로·플래그 레이스) — 점수가 들어가게 칸을 넓힌다 */
  isScore: boolean
}

/** 일일 퀘스트의 지역 순서 (게임 응답 순서와 같다), 그 밖의 숙제는 순서를 정하지 않음 */
function regionOrder(column: HomeworkColumn): number {
  const index = column.group === '일일 퀘스트' ? DAILY_QUEST_REGIONS.indexOf(column.label) : -1
  return index < 0 ? Number.POSITIVE_INFINITY : index
}

/**
 * 캐릭터들의 칸 순서를 하나로 합친다: 각 캐릭터 목록 안의 앞뒤는 지키고(위상 정렬), 앞뒤를 모르는 칸끼리는
 * 일일 퀘스트 지역 순서 → 처음 나온 순서로 고른다. 초기화 뒤 기억한 등록 목록처럼 캐릭터마다 일부만 있으면
 * 처음 나온 순서만으로는 앞 캐릭터의 칸(탈라하트)이 다른 캐릭터의 앞 지역(아르크스)보다 먼저 온다 (2026-11-12)
 */
function mergeColumnOrder(
  lists: readonly (readonly HomeworkItem[])[],
  columns: ReadonlyMap<string, HomeworkColumn>
): HomeworkColumn[] {
  const keys = [...columns.keys()]
  const firstSeen = new Map(keys.map((key, index) => [key, index]))
  const successors = new Map(keys.map((key) => [key, new Set<string>()]))
  const indegree = new Map(keys.map((key) => [key, 0]))
  for (const list of lists) {
    for (let index = 1; index < list.length; index += 1) {
      const before = list[index - 1].key
      const after = list[index].key
      const next = successors.get(before)
      if (before === after || !next || next.has(after)) continue
      next.add(after)
      indegree.set(after, (indegree.get(after) ?? 0) + 1)
    }
  }
  const precedes = (a: string, b: string): boolean => {
    const regionA = regionOrder(columns.get(a)!)
    const regionB = regionOrder(columns.get(b)!)
    if (regionA !== regionB) return regionA < regionB
    return firstSeen.get(a)! < firstSeen.get(b)!
  }
  const remaining = new Set(keys)
  const ordered: HomeworkColumn[] = []
  while (remaining.size > 0) {
    let pick: string | null = null
    let fallback: string | null = null
    for (const key of remaining) {
      if (fallback === null || precedes(key, fallback)) fallback = key
      if ((indegree.get(key) ?? 0) === 0 && (pick === null || precedes(key, pick))) pick = key
    }
    // 앞뒤가 서로 엇갈리면(순환) 남은 칸 중 앞설 칸을 그냥 꺼낸다
    const key = (pick ?? fallback)!
    remaining.delete(key)
    ordered.push(columns.get(key)!)
    for (const after of successors.get(key) ?? []) {
      indegree.set(after, (indegree.get(after) ?? 0) - 1)
    }
  }
  return ordered
}

/**
 * 표의 칸. 캐릭터들의 숙제를 응답 순서대로 합치되(mergeColumnOrder) LEADING_GROUPS(길드)를 맨 앞에 둔다.
 * registeredOnly면 한 캐릭터라도 isTrackedHomework(등록했거나 했거나 하는 중)인 숙제만 둔다
 */
export function buildHomeworkColumns(
  lists: readonly (readonly HomeworkItem[])[],
  registeredOnly: boolean
): HomeworkColumn[] {
  const columns = new Map<string, HomeworkColumn>()
  const registered = new Set<string>()
  for (const list of lists) {
    for (const item of list) {
      if (!columns.has(item.key)) {
        columns.set(item.key, {
          key: item.key,
          name: item.name,
          label: item.label,
          group: item.group,
          isScore: item.isScore
        })
      }
      if (isTrackedHomework(item)) registered.add(item.key)
    }
  }
  const rank = (column: HomeworkColumn): number => {
    const index = LEADING_GROUPS.indexOf(column.group)
    return index < 0 ? LEADING_GROUPS.length : index
  }
  // Array.prototype.sort는 안정 정렬이라 같은 순위끼리는 합친 순서가 남는다
  const all = mergeColumnOrder(lists, columns).sort((a, b) => rank(a) - rank(b))
  return registeredOnly ? all.filter((column) => registered.has(column.key)) : all
}

/**
 * 이어진 같은 묶음의 칸 수 (표 머리 묶음 줄). title은 묶음 줄에 적을 글자로,
 * 한 칸짜리 묶음이 칸 이름과 같으면(몬스터파크) 비운다
 */
export function groupHomeworkColumns(
  columns: readonly HomeworkColumn[]
): { group: string; span: number; title: string }[] {
  const groups: { group: string; span: number; firstLabel: string }[] = []
  for (const column of columns) {
    const last = groups[groups.length - 1]
    if (last && last.group === column.group) last.span += 1
    else groups.push({ group: column.group, span: 1, firstLabel: column.label })
  }
  return groups.map(({ group, span, firstLabel }) => ({
    group,
    span,
    title: span === 1 && firstLabel === group ? '' : group
  }))
}

/**
 * 한 캐릭터의 숙제 중 보이는 칸에 들고 그 캐릭터가 등록했거나 손댄(isTrackedHomework) 것의 끝낸 수 / 전체 수.
 * 칸은 다른 캐릭터가 등록해서 보일 수 있지만, 그 캐릭터가 등록하지 않은 숙제는 세지 않는다
 */
export function countVisibleHomework(
  items: readonly HomeworkItem[],
  visibleKeys: ReadonlySet<string>
): { done: number; total: number } {
  const visible = items.filter((item) => visibleKeys.has(item.key) && isTrackedHomework(item))
  return { done: visible.filter((item) => item.status === 'done').length, total: visible.length }
}

/** 칸에 적을 진행 문구 (완료·미완료 표시 옆이나 툴팁에 쓴다) */
export function homeworkDetail(item: HomeworkItem): string {
  if (item.name === EXTREME_MONSTER_PARK_QUEST) {
    return item.status === 'done' ? '완료' : `0 / ${EXTREME_MONSTER_PARK_WEEKLY_LIMIT}`
  }
  if (item.isQuest) {
    return item.status === 'done' ? '완료' : item.status === 'progress' ? '진행 중' : '미완료'
  }
  if (item.maxCount > 0)
    return `${item.nowCount.toLocaleString()} / ${item.maxCount.toLocaleString()}`
  if (item.isScore) return item.nowCount > 0 ? `${item.nowCount.toLocaleString()}점` : '미완료'
  return item.nowCount > 0 ? item.nowCount.toLocaleString() : '미완료'
}

/** 진행 중 칸에 적을 글자 — 콘텐츠는 횟수, 익스트림 몬스터파크는 `0 / 2`, 그 밖의 퀘스트는 `진행 중` */
export function homeworkProgressText(item: HomeworkItem): string {
  return item.isQuest && item.name !== EXTREME_MONSTER_PARK_QUEST ? '진행 중' : homeworkDetail(item)
}
