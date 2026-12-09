import { apiCalls, resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character } from '@shared/types'
import type { HomeworkItem } from '../utils/homework'
import { HOMEWORK_STALE_MS, lastHomeworkFor, useHomeworkStore } from './homeworkStore'

function character(id: string, ocid: string | null): Character {
  return {
    id,
    name: id,
    ocid,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses: []
  }
}

const quest = (state: string): Record<string, unknown> => ({
  content_name: '[일일 퀘스트] 세르니움 조사',
  type: 'quest',
  registration_flag: 'true',
  now_count: 0,
  max_count: 0,
  quest_state: state
})

/** 캐릭터마다 오는 주간 숙제 (실제 응답처럼 주간에도 캐릭터 숙제가 있어 지난 날짜에서 등록 목록을 찾지 않는다) */
const weeklyQuest: Record<string, unknown> = {
  content_name: '[주간 퀘스트] 헤이븐 주간 임무',
  type: 'quest',
  registration_flag: 'false',
  now_count: 0,
  max_count: 0,
  quest_state: '0'
}

/** 오늘 응답 호출 수 (지난 날짜 조회는 빼고) */
const schedulerCalls = (): number =>
  apiCalls.filter((call) => call.method === 'getSchedulerCharacterState' && !call.args[1]).length

beforeEach(() => {
  resetFakeWindow()
  useHomeworkStore.setState({ entries: {}, loadingIds: [], extremeWeek: {}, recoveryTriedOn: {} })
})

describe('숙제 스토어', () => {
  it('캐릭터마다 상태를 나눠 담는다 (성공·빈 응답·데이터 없음·오류·식별자 없음)', async () => {
    stubApi('getSchedulerCharacterState', (ocid) => {
      if (ocid === 'ok') return { daily_contents: [quest('2')], weekly_contents: [] }
      if (ocid === 'empty') return { daily_contents: [], weekly_contents: [], boss_contents: [] }
      if (ocid === 'none') return null
      throw new Error('API 호출량을 넘었습니다.')
    })
    await useHomeworkStore
      .getState()
      .loadAll([
        character('a', 'ok'),
        character('b', 'empty'),
        character('c', 'none'),
        character('d', 'fail'),
        character('e', null)
      ])
    const { entries, loadingIds } = useHomeworkStore.getState()
    expect(entries.a).toMatchObject({ state: 'ok' })
    expect(entries.a.state === 'ok' && entries.a.daily[0]).toMatchObject({
      label: '세르니움',
      status: 'done'
    })
    expect(entries.b.state).toBe('empty')
    expect(entries.c.state).toBe('unavailable')
    expect(entries.d).toMatchObject({ state: 'error', message: 'API 호출량을 넘었습니다.' })
    expect(entries.e.state).toBe('no-ocid')
    expect(loadingIds).toEqual([])
    // 식별자가 없는 캐릭터는 부르지 않는다
    expect(schedulerCalls()).toBe(4)
  })

  it('오래되지 않은 기록은 다시 부르지 않고, force면 다시 부른다', async () => {
    let state = '0'
    stubApi('getSchedulerCharacterState', () => ({ daily_contents: [quest(state)] }))
    const characters = [character('a', 'ok')]
    await useHomeworkStore.getState().loadAll(characters)
    await useHomeworkStore.getState().loadAll(characters)
    expect(schedulerCalls()).toBe(1)

    state = '2'
    await useHomeworkStore.getState().loadAll(characters, { force: true })
    expect(schedulerCalls()).toBe(2)
    const entry = useHomeworkStore.getState().entries.a
    expect(entry.state === 'ok' && entry.daily[0].status).toBe('done')

    // 오래된 기록은 페이지를 열 때 다시 받는다
    useHomeworkStore.setState({
      entries: { a: { ...entry, fetchedAt: Date.now() - HOMEWORK_STALE_MS } }
    })
    await useHomeworkStore.getState().loadAll(characters)
    expect(schedulerCalls()).toBe(3)
  })

  it('불러오는 중인 캐릭터는 겹쳐 부르지 않는다', async () => {
    let release: () => void = () => {}
    stubApi(
      'getSchedulerCharacterState',
      () =>
        new Promise(
          (resolve) =>
            (release = () =>
              resolve({ daily_contents: [quest('0')], weekly_contents: [weeklyQuest] }))
        )
    )
    const characters = [character('a', 'ok')]
    const first = useHomeworkStore.getState().loadAll(characters)
    expect(useHomeworkStore.getState().loadingIds).toEqual(['a'])
    await useHomeworkStore.getState().loadAll(characters, { force: true })
    release()
    await first
    expect(schedulerCalls()).toBe(1)
    expect(useHomeworkStore.getState().loadingIds).toEqual([])
  })
})

describe('익스트림 몬스터파크 이번 주 기록', () => {
  const extreme = (state: string): Record<string, unknown> => ({
    content_name: '[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?',
    type: 'quest',
    registration_flag: 'true',
    now_count: 0,
    max_count: 0,
    quest_state: state
  })
  const worldCharacter = (id: string, ocid: string, worldName: string): Character => ({
    ...character(id, ocid),
    worldName
  })

  it('지금은 완료가 아니어도 이번 주 지난 날짜에 완료였으면 완료로 본다 (월드마다 한 캐릭터만 거슬러 본다)', async () => {
    // 2026-10-28(수) — 이번 주는 10-22(목)부터
    setVirtualNow('2026-10-28T12:00:00+09:00')
    stubApi('getSchedulerCharacterState', (_ocid, date) => {
      if (date === '2026-10-26')
        return { daily_contents: [quest('2')], weekly_contents: [extreme('2'), weeklyQuest] }
      if (date)
        return { daily_contents: [quest('2')], weekly_contents: [extreme('0'), weeklyQuest] }
      return { daily_contents: [quest('2')], weekly_contents: [extreme('0'), weeklyQuest] }
    })
    await useHomeworkStore
      .getState()
      .loadAll([worldCharacter('a', 'a', '엘리시움'), worldCharacter('b', 'b', '엘리시움')])
    const { entries } = useHomeworkStore.getState()
    const status = (id: string): string | undefined =>
      entries[id].state === 'ok' ? entries[id].weekly[0].status : undefined
    expect(status('a')).toBe('done')
    // 같은 월드의 다른 캐릭터는 다시 부르지 않는다 (화면에서 월드 공통으로 합친다)
    expect(status('b')).toBe('todo')
    const pastCalls = apiCalls.filter(
      (call) => call.method === 'getSchedulerCharacterState' && call.args[1]
    )
    expect(pastCalls.map((call) => call.args[1])).toEqual(['2026-10-27', '2026-10-26'])
  })

  it('지금 응답이 완료면 지난 날짜를 부르지 않는다', async () => {
    setVirtualNow('2026-10-28T12:00:00+09:00')
    stubApi('getSchedulerCharacterState', () => ({
      daily_contents: [quest('2')],
      weekly_contents: [extreme('2'), weeklyQuest]
    }))
    await useHomeworkStore.getState().loadAll([worldCharacter('a', 'a', '엘리시움')])
    expect(
      apiCalls.filter((call) => call.method === 'getSchedulerCharacterState' && call.args[1])
    ).toEqual([])
  })

  it('새로고침하면 이번 주에 찾은 상태를 받자마자 적용하고, 지난 날짜는 하루 한 번만 본다', async () => {
    setVirtualNow('2026-10-28T12:00:00+09:00')
    stubApi('getSchedulerCharacterState', (_ocid, date) =>
      date === '2026-10-25'
        ? { daily_contents: [quest('2')], weekly_contents: [extreme('2'), weeklyQuest] }
        : { daily_contents: [quest('2')], weekly_contents: [extreme('1'), weeklyQuest] }
    )
    const characters = [worldCharacter('a', 'a', '엘리시움')]
    await useHomeworkStore.getState().loadAll(characters)
    const statusOf = (): string | undefined => {
      const entry = useHomeworkStore.getState().entries.a
      return entry.state === 'ok' ? entry.weekly[0].status : undefined
    }
    // 지금은 진행 중(1, 0 / 2)이고 10-25에 완료(2) — 그 날에서 멈춰 완료
    expect(statusOf()).toBe('done')
    const pastCalls = (): number =>
      apiCalls.filter((call) => call.method === 'getSchedulerCharacterState' && call.args[1]).length
    expect(pastCalls()).toBe(3)

    // 새로고침: 지금 응답은 진행 중이지만 받는 순간부터 완료로 보이고, 지난 날짜는 다시 보지 않는다
    const seen: (string | undefined)[] = []
    const unsubscribe = useHomeworkStore.subscribe(() => seen.push(statusOf()))
    await useHomeworkStore.getState().loadAll(characters, { force: true })
    unsubscribe()
    expect(seen.every((status) => status === 'done')).toBe(true)
    expect(pastCalls()).toBe(3)
  })

  it('등록했거나 손댄 공유 숙제는 기억해, 등록이 꺼져 와도(주간 초기화 뒤·다른 캐릭터 접속) 등록한 것으로 둔다', async () => {
    // 2026-10-29(목) 주간 초기화 날 — 지난 날짜는 보지 않는다
    setVirtualNow('2026-10-29T12:00:00+09:00')
    let registered = 'true'
    stubApi('getSchedulerCharacterState', () => ({
      daily_contents: [quest('2')],
      weekly_contents: [{ ...extreme('0'), registration_flag: registered }, weeklyQuest]
    }))
    const registeredOf = (id: string): boolean | undefined => {
      const entry = useHomeworkStore.getState().entries[id]
      return entry.state === 'ok' ? entry.weekly[0].registered : undefined
    }
    await useHomeworkStore.getState().loadAll([worldCharacter('a', 'a', '엘리시움')])
    expect(registeredOf('a')).toBe(true)

    registered = 'false'
    await useHomeworkStore
      .getState()
      .loadAll([worldCharacter('a', 'a', '엘리시움'), worldCharacter('b', 'b', '루나')], {
        force: true
      })
    expect(registeredOf('a')).toBe(true)
    // 등록하거나 손댄 적 없는 월드는 응답 그대로
    expect(registeredOf('b')).toBe(false)
  })
})

describe('주간 초기화 뒤 등록 유지', () => {
  const item = (
    content_name: string,
    type: string,
    registration_flag: string,
    now_count: number
  ): Record<string, unknown> => ({
    content_name,
    type,
    registration_flag,
    now_count,
    max_count: 0,
    quest_state: type === 'quest' ? '2' : null
  })

  it('정상 응답의 등록 목록을 기억했다가, 캐릭터 숙제가 빠진 응답에서 미완료로 채운다', async () => {
    let stale = false
    stubApi('getSchedulerCharacterState', () =>
      stale
        ? { daily_contents: [item('몬스터파크', 'contents', 'true', 0)], weekly_contents: [] }
        : {
            daily_contents: [
              item('몬스터파크', 'contents', 'true', 2),
              item('[일일 퀘스트] 세르니움 조사', 'quest', 'true', 0)
            ],
            weekly_contents: [item('[길드] 지하 수로', 'contents', 'true', 119755)]
          }
    )
    const characters = [character('a', 'a')]
    await useHomeworkStore.getState().loadAll(characters)
    stale = true
    await useHomeworkStore.getState().loadAll(characters, { force: true })
    const entry = useHomeworkStore.getState().entries.a
    expect(entry.state).toBe('ok')
    if (entry.state !== 'ok') return
    expect(entry.daily.map((x) => [x.label, x.status])).toEqual([
      ['몬스터파크', 'todo'],
      ['세르니움', 'todo']
    ])
    expect(entry.weekly.map((x) => [x.label, x.registered, x.status])).toEqual([
      ['지하 수로', true, 'todo']
    ])
  })

  it('일간 초기화 뒤 일일 캐릭터 숙제만 빠진 응답이면 일일 등록 목록을 채우고, 기억도 덮어쓰지 않는다', async () => {
    let dailyReset = false
    stubApi('getSchedulerCharacterState', () => ({
      daily_contents: dailyReset
        ? [item('몬스터파크', 'contents', 'true', 0)]
        : [
            item('몬스터파크', 'contents', 'true', 2),
            item('[일일 퀘스트] 세르니움 조사', 'quest', 'true', 0)
          ],
      weekly_contents: [item('에르다 스펙트럼', 'contents', 'true', 0)]
    }))
    const characters = [character('a', 'a')]
    const dailyOf = (): (string | boolean)[][] | undefined => {
      const entry = useHomeworkStore.getState().entries.a
      return entry.state === 'ok'
        ? entry.daily.map((x) => [x.label, x.registered, x.status])
        : undefined
    }
    await useHomeworkStore.getState().loadAll(characters)
    dailyReset = true
    for (let i = 0; i < 2; i += 1) {
      await useHomeworkStore.getState().loadAll(characters, { force: true })
      expect(dailyOf()).toEqual([
        ['몬스터파크', true, 'todo'],
        ['세르니움', true, 'todo']
      ])
    }
    // 지난 날짜는 부르지 않는다
    expect(
      apiCalls.filter((call) => call.method === 'getSchedulerCharacterState' && call.args[1])
    ).toEqual([])
  })

  it('기억한 목록이 없으면 지난 날짜(준비 중인 날은 건너뜀)에서 등록 목록을 찾아 채우고 기억한다', async () => {
    setVirtualNow('2026-10-29T03:00:00+09:00')
    stubApi('getSchedulerCharacterState', (_ocid, date) => {
      if (!date) return { daily_contents: [item('몬스터파크', 'contents', 'true', 0)] }
      if (date === '2026-10-28') return null
      return {
        daily_contents: [item('[일일 퀘스트] 세르니움 조사', 'quest', 'true', 0)],
        weekly_contents: []
      }
    })
    await useHomeworkStore.getState().loadAll([character('c', 'c')])
    const entry = useHomeworkStore.getState().entries.c
    expect(entry.state === 'ok' && entry.daily.map((x) => [x.label, x.status])).toEqual([
      ['몬스터파크', 'todo'],
      ['세르니움', 'todo']
    ])
    const pastDates = apiCalls
      .filter((call) => call.method === 'getSchedulerCharacterState' && call.args[1])
      .map((call) => call.args[1])
    expect(pastDates).toEqual(['2026-10-28', '2026-10-27'])
    // 한 번 찾으면 기억해서 다음에는 지난 날짜를 다시 부르지 않는다
    await useHomeworkStore.getState().loadAll([character('c', 'c')], { force: true })
    expect(
      apiCalls.filter((call) => call.method === 'getSchedulerCharacterState' && call.args[1])
    ).toHaveLength(2)
  })

  it('기억한 목록도 지난 기록도 없으면 응답 그대로 둔다', async () => {
    stubApi('getSchedulerCharacterState', () => ({
      daily_contents: [item('몬스터파크', 'contents', 'true', 0)],
      weekly_contents: []
    }))
    await useHomeworkStore.getState().loadAll([character('b', 'b')])
    const entry = useHomeworkStore.getState().entries.b
    expect(entry.state === 'ok' && entry.daily.map((x) => x.label)).toEqual(['몬스터파크'])
  })
})

describe('조회 실패 때 마지막으로 받은 목록', () => {
  it('받은 적 있는 캐릭터는 실패해도 마지막 목록과 실패 사유(IPC 접두어 뗌)를, 없으면 오류를', async () => {
    let fail = false
    stubApi('getSchedulerCharacterState', () => {
      if (fail) {
        throw new Error(
          "Error invoking remote method 'api:get-scheduler-character-state': NexonApiError: 넥슨 API 점검 중입니다."
        )
      }
      return { daily_contents: [quest('2')], weekly_contents: [weeklyQuest] }
    })
    await useHomeworkStore.getState().loadAll([character('a', 'ok')])
    fail = true
    await useHomeworkStore
      .getState()
      .loadAll([character('a', 'ok'), character('b', 'new')], { force: true })
    const { entries } = useHomeworkStore.getState()
    expect(entries.a).toMatchObject({
      state: 'ok',
      cached: { reason: '넥슨 API 점검 중입니다.' }
    })
    expect(entries.a.state === 'ok' && entries.a.daily[0]).toMatchObject({
      label: '세르니움',
      status: 'done'
    })
    expect(entries.b).toMatchObject({ state: 'error', message: '넥슨 API 점검 중입니다.' })
  })

  it('저장 뒤 일간 초기화가 지났으면 일간만, 주간 초기화(목 0시)가 지났으면 주간도 처음 상태로', () => {
    const item = (cycle: 'daily' | 'weekly'): HomeworkItem => ({
      key: `${cycle}:x`,
      cycle,
      name: 'x',
      label: 'x',
      group: 'x',
      registered: true,
      status: 'done' as const,
      nowCount: 3,
      maxCount: 3,
      isQuest: false,
      isScore: false,
      share: 'character' as const
    })
    // 2026-11-17(화) 12:00 KST에 저장
    const saved = {
      savedAt: Date.parse('2026-11-17T03:00:00Z'),
      daily: [item('daily')],
      weekly: [item('weekly')]
    }
    const sameDay = lastHomeworkFor(saved, Date.parse('2026-11-17T10:00:00Z'))!
    expect(sameDay.daily[0].status).toBe('done')
    // 수요일: 일간만 초기화
    const nextDay = lastHomeworkFor(saved, Date.parse('2026-11-18T03:00:00Z'))!
    expect(nextDay.daily[0]).toMatchObject({ status: 'todo', nowCount: 0 })
    expect(nextDay.weekly[0].status).toBe('done')
    // 목요일: 주간도 초기화
    const thursday = lastHomeworkFor(saved, Date.parse('2026-11-19T03:00:00Z'))!
    expect(thursday.weekly[0]).toMatchObject({ status: 'todo', nowCount: 0 })
    expect(thursday.savedAt).toBe(saved.savedAt)
    // 30일이 지나면 쓰지 않는다
    expect(lastHomeworkFor(saved, saved.savedAt + 31 * 24 * 60 * 60 * 1000)).toBeNull()
    expect(lastHomeworkFor(undefined, Date.now())).toBeNull()
  })
})
