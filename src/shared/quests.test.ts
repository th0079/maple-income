import { describe, expect, it } from 'vitest'
import {
  DAILY_QUEST_COUNT,
  DAILY_QUEST_POOL,
  EMPTY_QUEST_STATE,
  QUEST_ACTIONS,
  WEEKLY_QUEST_COUNT,
  WEEKLY_QUEST_POOL,
  applyQuestAction,
  currentQuestState,
  dailyQuestsOn,
  findQuest,
  isQuestActionDone,
  isQuestDone,
  parseQuestState,
  questsDoneSince,
  weeklyQuestProgress,
  weeklyQuestsOn,
  type QuestAction,
  type QuestState
} from './quests'

/** 2026-10-08(목)부터 보는 첫 날 */
const START = '2026-10-08'

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const ids = (quests: readonly { id: string }[]): string[] => quests.map((quest) => quest.id)

/** START부터 하루씩 보며 조건에 맞는 첫 날 */
function findDay(match: (day: string) => boolean): string {
  for (let offset = 0; offset < 400; offset += 1) {
    const day = addDays(START, offset)
    if (match(day)) return day
  }
  throw new Error('조건에 맞는 날이 없습니다')
}

/** 그 일일 퀘스트들이 모두 나오는 날 */
const dayWith = (...questIds: string[]): string =>
  findDay((day) => questIds.every((id) => ids(dailyQuestsOn(day)).includes(id)))

/** 그 주간 퀘스트들이 모두 나오는 주의 목요일 */
const weekWith = (...questIds: string[]): string =>
  findDay(
    (day) =>
      new Date(`${day}T00:00:00Z`).getUTCDay() === 4 &&
      questIds.every((id) => ids(weeklyQuestsOn(day)).includes(id))
  )

function act(
  actions: Array<[QuestAction, string]>,
  start: QuestState = EMPTY_QUEST_STATE
): QuestState {
  return actions.reduce((state, [action, day]) => applyQuestAction(state, action, day).state, start)
}

/** 그 날 나온 일일 퀘스트를 모두 끝낸다 */
function fullDay(day: string): Array<[QuestAction, string]> {
  return dailyQuestsOn(day).map((quest) => [quest.action!, day])
}

describe('퀘스트 정의', () => {
  it('후보는 일일 12개·주간 10개(하루 5개·한 주 6개가 나온다)이고 id가 겹치지 않는다', () => {
    expect(DAILY_QUEST_POOL).toHaveLength(12)
    expect(WEEKLY_QUEST_POOL).toHaveLength(10)
    expect([DAILY_QUEST_COUNT, WEEKLY_QUEST_COUNT]).toEqual([5, 6])
    const all = ids([...DAILY_QUEST_POOL, ...WEEKLY_QUEST_POOL])
    expect(new Set(all).size).toBe(all.length)
  })

  it('모든 퀘스트는 행동이나 주간 조건 하나로 채워지고, 모든 행동은 어떤 퀘스트에 쓰인다', () => {
    const used = new Set<QuestAction>()
    for (const quest of [...DAILY_QUEST_POOL, ...WEEKLY_QUEST_POOL]) {
      expect(!!quest.action !== !!quest.weeklyGoal).toBe(true)
      if (quest.action) used.add(quest.action)
      const goal = quest.weeklyGoal
      if (goal?.kind === 'actionDays') used.add(goal.action)
      if (goal) expect(goal.target).toBeLessThanOrEqual(7)
    }
    for (const quest of DAILY_QUEST_POOL) expect(quest.action).toBeTruthy()
    expect([...used].sort()).toEqual([...QUEST_ACTIONS].sort())
  })
})

describe('퀘스트 로테이션', () => {
  it('일일 퀘스트는 날마다 후보에서 5개를 고르고, 같은 날이면 늘 같으며 후보 순서로 보인다', () => {
    const day = '2026-10-30'
    const today = dailyQuestsOn(day)
    expect(today).toHaveLength(DAILY_QUEST_COUNT)
    expect(ids(dailyQuestsOn(day))).toEqual(ids(today))
    const order = today.map((quest) => DAILY_QUEST_POOL.indexOf(quest))
    expect(order.every((index) => index >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)

    // 한 달이면 모든 후보가 한 번 이상 나오고, 날마다 같은 목록이 아니다
    const month = Array.from({ length: 30 }, (_, offset) =>
      ids(dailyQuestsOn(addDays(day, offset)))
    )
    expect(new Set(month.flat()).size).toBe(DAILY_QUEST_POOL.length)
    expect(new Set(month.map((list) => list.join())).size).toBeGreaterThan(1)
  })

  it('주간 퀘스트는 한 주(목요일~수요일) 동안 같고, 목요일에 바뀐다', () => {
    const thu = '2026-10-29'
    const week = ids(weeklyQuestsOn(thu))
    expect(week).toHaveLength(WEEKLY_QUEST_COUNT)
    for (let offset = 1; offset < 7; offset += 1) {
      expect(ids(weeklyQuestsOn(addDays(thu, offset)))).toEqual(week)
    }
    const weeks = Array.from({ length: 20 }, (_, index) =>
      ids(weeklyQuestsOn(addDays(thu, index * 7)))
    )
    expect(new Set(weeks.flat()).size).toBe(WEEKLY_QUEST_POOL.length)
    expect(new Set(weeks.map((list) => list.join())).size).toBeGreaterThan(1)
  })
})

describe('퀘스트 채우기', () => {
  it('오늘 나온 일일 퀘스트를 끝내고 경험치를 준다', () => {
    const day = dayWith('daily-boss')
    const result = applyQuestAction(EMPTY_QUEST_STATE, 'boss', day)
    expect(ids(result.completed)).toEqual(['daily-boss'])
    expect(result.gainedXp).toBe(20)
    expect(result.state).toMatchObject({
      dayKey: day,
      dailyDone: ['daily-boss'],
      dayActions: ['boss'],
      weekActionDays: { boss: 1 },
      totalCompleted: 1
    })
  })

  it('오늘 나오지 않은 퀘스트는 채우지 않지만, 그 날 한 행동은 기록해 주간 일수에 센다', () => {
    const day = findDay((d) => !ids(dailyQuestsOn(d)).includes('daily-record'))
    const result = applyQuestAction(EMPTY_QUEST_STATE, 'record', day)
    expect(result.completed).toEqual([])
    expect(result.gainedXp).toBe(0)
    expect(result.state).toMatchObject({ dayActions: ['record'], weekActionDays: { record: 1 } })
    expect(result.state.dailyDone).toEqual([])
  })

  it('같은 날 같은 행동을 다시 해도 경험치·일수를 더 주지 않는다', () => {
    const day = dayWith('daily-record')
    const once = applyQuestAction(EMPTY_QUEST_STATE, 'record', day).state
    const again = applyQuestAction(once, 'record', day)
    expect(again.completed).toEqual([])
    expect(again.gainedXp).toBe(0)
    expect(again.state).toBe(once)
  })

  it('결산을 열면 이번 주에 나온 주간 퀘스트를 한 주에 한 번 채운다', () => {
    const thu = weekWith('weekly-settlement')
    const first = applyQuestAction(EMPTY_QUEST_STATE, 'settlement', thu)
    expect(ids(first.completed)).toEqual(['weekly-settlement'])
    expect(first.gainedXp).toBe(80)
    expect(applyQuestAction(first.state, 'settlement', addDays(thu, 3)).gainedXp).toBe(0)
  })

  it('기록한 날이 3일이면(그 날 일일 퀘스트로 나왔는지와 상관없이) 주간 퀘스트를 채운다', () => {
    const thu = weekWith('weekly-record-days')
    const twoDays = act([
      ['record', thu],
      ['record', addDays(thu, 1)]
    ])
    expect(twoDays.weekActionDays.record).toBe(2)
    expect(twoDays.weeklyDone).toEqual([])
    const third = applyQuestAction(twoDays, 'record', addDays(thu, 2))
    expect(ids(third.completed)).toContain('weekly-record-days')
    expect(weeklyQuestProgress(twoDays, findQuest('weekly-record-days')!, addDays(thu, 1))).toEqual(
      { current: 2, target: 3 }
    )
  })

  it('한 캐릭터가 주간 보스를 모두 클리어하면 주간 퀘스트를 채운다 (일일 보스 클리어 체크와 따로)', () => {
    const thu = weekWith('weekly-boss-all')
    const first = applyQuestAction(EMPTY_QUEST_STATE, 'bossAll', thu)
    expect(ids(first.completed)).toEqual(['weekly-boss-all'])
    expect(weeklyQuestProgress(first.state, findQuest('weekly-boss-all')!, thu)).toBeNull()
    expect(applyQuestAction(first.state, 'bossAll', addDays(thu, 4)).completed).toEqual([])
  })

  it('그 날 나온 일일 퀘스트를 모두 끝낸 날이 3일·5일이면 주간 퀘스트를 채운다', () => {
    const thu = weekWith('weekly-full-days', 'weekly-full-days-5')
    const twoDays = act([...fullDay(thu), ...fullDay(addDays(thu, 1))])
    expect(twoDays.weekFullDays).toBe(2)
    const third = act(fullDay(addDays(thu, 2)), twoDays)
    expect(third).toMatchObject({ weekFullDays: 3, totalFullDays: 3 })
    expect(third.weeklyDone).toContain('weekly-full-days')
    const fiveDays = act([...fullDay(addDays(thu, 3)), ...fullDay(addDays(thu, 4))], third)
    expect(fiveDays.weekFullDays).toBe(5)
    expect(fiveDays.weeklyDone).toEqual(
      expect.arrayContaining(['weekly-full-days', 'weekly-full-days-5'])
    )
  })

  it('다 끝낸 날은 하루에 한 번만 세고, 주가 바뀌면 그 주 일수만 다시 센다 (누적은 남는다)', () => {
    const thu = '2026-10-29'
    const state = act([...fullDay(thu), ...fullDay(thu)])
    expect(state).toMatchObject({ weekFullDays: 1, totalFullDays: 1 })
    const nextWeek = act(fullDay(addDays(thu, 7)), state)
    expect(nextWeek).toMatchObject({ weekFullDays: 1, totalFullDays: 2 })
  })

  it('마지막 기록일보다 이른 날짜(시계를 되돌림)나 잘못된 날짜는 무시한다', () => {
    const state = act([['boss', '2026-10-30']])
    expect(applyQuestAction(state, 'record', '2026-10-29').state).toBe(state)
    expect(applyQuestAction(state, 'record', 'today').state).toBe(state)
  })
})

describe('오늘 기준 상태', () => {
  it('날·주가 바뀌면 목록·행동·일수를 비우고 누적 값은 남긴다', () => {
    const thu = '2026-10-29'
    const state = act([...fullDay(thu), ['record', thu]])
    expect(currentQuestState(state, thu)).toBe(state)
    expect(currentQuestState(state, addDays(thu, 1))).toMatchObject({
      dailyDone: [],
      dayActions: [],
      weekFullDays: 1
    })
    expect(currentQuestState(state, addDays(thu, 7))).toMatchObject({
      dailyDone: [],
      weeklyDone: [],
      weekFullDays: 0,
      weekActionDays: {},
      totalFullDays: 1
    })
  })

  it('오늘 이 행동을 알렸고 채울 퀘스트가 남지 않았는지, 퀘스트를 끝냈는지 본다', () => {
    const day = dayWith('daily-boss')
    const state = act([['boss', day]])
    expect(isQuestActionDone(state, 'boss', day)).toBe(true)
    expect(isQuestActionDone(state, 'boss', addDays(day, 1))).toBe(false)
    expect(isQuestActionDone(state, 'record', day)).toBe(false)
    expect(isQuestDone(state, 'daily-boss', day)).toBe(true)
    expect(isQuestDone(state, 'unknown', day)).toBe(false)

    // 오늘 퀘스트로 나오지 않은 행동도 한 번은 알려 주간 일수에 센다
    const without = findDay((d) => !ids(dailyQuestsOn(d)).includes('daily-hunt'))
    expect(isQuestActionDone(EMPTY_QUEST_STATE, 'hunt', without)).toBe(false)
    expect(isQuestActionDone(act([['hunt', without]]), 'hunt', without)).toBe(true)
  })
})

describe('저장 값 검사', () => {
  it('잘못된 값은 기본값으로 바꾸고, 모르는 퀘스트 id·행동과 중복은 뺀다', () => {
    expect(parseQuestState(null)).toEqual(EMPTY_QUEST_STATE)
    expect(
      parseQuestState({
        dayKey: '2026-10-29',
        dailyDone: ['daily-boss', 'daily-boss', 'weekly-settlement', 'nope', 3],
        dayActions: ['boss', 'boss', 'nope'],
        weekKey: 'week',
        weeklyDone: ['weekly-settlement'],
        weekFullDays: 2,
        weekActionDays: { boss: 2 },
        totalFullDays: -1,
        totalCompleted: 4.5
      })
    ).toEqual({
      ...EMPTY_QUEST_STATE,
      dayKey: '2026-10-29',
      dailyDone: ['daily-boss'],
      dayActions: ['boss'],
      totalCompleted: 4
    })
    expect(
      parseQuestState({
        weekKey: '2026-10-29',
        weekActionDays: { boss: 9, hunt: -1, nope: 3, record: 2 }
      }).weekActionDays
    ).toEqual({ boss: 7, record: 2 })
  })

  it('올바른 값은 그대로 두고, 예전 저장 값(일일 퀘스트별 일수)은 행동별 일수로 옮긴다', () => {
    const thu = '2026-10-29'
    const state = act([...fullDay(thu), ['record', thu]])
    expect(parseQuestState(JSON.parse(JSON.stringify(state)))).toEqual(state)

    const legacy = parseQuestState({
      dayKey: thu,
      dailyDone: ['daily-boss', 'daily-hunt'],
      weekKey: thu,
      weekDailyDays: { 'daily-boss': 2, 'daily-record': 9, nope: 1 }
    })
    expect(legacy.dayActions).toEqual(['boss', 'hunt'])
    expect(legacy.weekActionDays).toEqual({ boss: 2, record: 7 })
  })
})

describe('새로 끝낸 퀘스트 찾기', () => {
  it('오늘(이번 주) 기준으로 before에는 없고 after에 있는 퀘스트만', () => {
    const day = findDay(
      (d) =>
        ids(dailyQuestsOn(d)).includes('daily-hunt') &&
        ids(weeklyQuestsOn(d)).includes('weekly-settlement')
    )
    const before = act([['boss', day]])
    const after = act(
      [
        ['hunt', day],
        ['settlement', day]
      ],
      before
    )
    expect(ids(questsDoneSince(before, after, day))).toEqual(['daily-hunt', 'weekly-settlement'])
    // 어제 끝낸 퀘스트는 오늘 새로 끝낸 것이 아니다
    expect(questsDoneSince(EMPTY_QUEST_STATE, before, addDays(day, 1))).toEqual([])
  })
})
