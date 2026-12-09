import { describe, expect, it } from 'vitest'
import type { SchedulerDailyContent } from '@shared/types'
import {
  buildHomeworkColumns,
  characterHomework,
  countVisibleHomework,
  groupHomeworkColumns,
  homeworkDetail,
  homeworkGroup,
  homeworkLabel,
  homeworkStatus,
  mergeSharedHomework,
  homeworkShare,
  hasPerCharacterHomework,
  savedHomeworkOf,
  withSavedHomework,
  withRememberedShared,
  mergeSavedHomework,
  missingHomeworkCycles,
  previousKstDates,
  isTrackedHomework,
  weekLookbackDates,
  weekStartKst,
  bestHomeworkStatus,
  homeworkProgressText,
  sharedHomeworkDoers,
  EPIC_DUNGEON_WEEKLY_LIMIT,
  parseSchedulerHomework,
  unknownHomeworkTypes,
  type CharacterHomework,
  type HomeworkItem
} from './homework'

/** 실제 응답(2026-10-28)과 같은 모양 */
function content(
  content_name: string,
  type: string,
  registration_flag: string,
  now_count: number,
  max_count: number,
  quest_state: string | null
): SchedulerDailyContent {
  return { content_name, type, registration_flag, now_count, max_count, quest_state }
}

const response = {
  daily_contents: [
    content('몬스터파크', 'contents', 'true', 2, 14, null),
    content('[일일 퀘스트] 소멸의 여로 조사', 'quest', 'false', 0, 0, '0'),
    content('[일일 퀘스트] 세르니움 조사', 'quest', 'true', 0, 0, '2'),
    content('[일일 퀘스트] 호텔 아르크스 주변 청소', 'quest', 'true', 0, 0, '1'),
    content('[일일 퀘스트] 탈라하트 고대신의 힘 조사', 'quest', 'true', 0, 0, '0')
  ],
  weekly_contents: [
    content('에픽 던전 : 하이마운틴', 'contents', 'true', 0, 0, null),
    content('에픽 던전 : 악몽선경', 'contents', 'true', 5, 0, null),
    content('[메이플 유니온] 주간 드래곤 퇴치', 'quest', 'true', 0, 0, '0'),
    content('에르다 스펙트럼', 'contents', 'false', 0, 1, null),
    content('[길드] 주간 미션 포인트', 'contents', 'true', 10, 10, null),
    content('[길드] 지하 수로', 'contents', 'true', 119755, 0, null)
  ]
}

describe('숙제 판정', () => {
  it('퀘스트는 quest_state("2" 완료 · "1" 진행 중), 콘텐츠는 횟수·점수로 판정한다', () => {
    expect(homeworkStatus(content('q', 'quest', 'true', 0, 0, '2'))).toBe('done')
    expect(homeworkStatus(content('q', 'quest', 'true', 0, 0, '1'))).toBe('progress')
    expect(homeworkStatus(content('q', 'quest', 'true', 0, 0, '0'))).toBe('todo')
    expect(homeworkStatus(content('q', 'quest', 'true', 0, 0, null))).toBe('todo')
    expect(homeworkStatus(content('c', 'contents', 'true', 2, 14, null))).toBe('progress')
    expect(homeworkStatus(content('c', 'contents', 'true', 14, 14, null))).toBe('done')
    expect(homeworkStatus(content('c', 'contents', 'true', 0, 1, null))).toBe('todo')
    // 최대치가 없는 점수·횟수는 한 번이라도 했으면 완료
    expect(homeworkStatus(content('c', 'contents', 'true', 119755, 0, null))).toBe('done')
    expect(homeworkStatus(content('c', 'contents', 'true', 0, 0, null))).toBe('todo')
  })

  it('짧은 이름과 묶음', () => {
    expect(homeworkLabel('[일일 퀘스트] 호텔 아르크스 주변 청소')).toBe('아르크스')
    expect(homeworkLabel('[일일 퀘스트] 소멸의 여로 조사')).toBe('소멸의 여로')
    expect(homeworkLabel('[일일 퀘스트] 새 지역 조사')).toBe('새 지역 조사')
    expect(homeworkLabel('에픽 던전 : 앵글러 컴퍼니')).toBe('앵글러 컴퍼니')
    expect(homeworkLabel('[메이플 유니온] 주간 드래곤 퇴치')).toBe('드래곤 퇴치')
    expect(homeworkLabel('[길드] 지하 수로')).toBe('지하 수로')
    expect(homeworkLabel('무릉도장')).toBe('무릉도장')
    expect(homeworkGroup('에픽 던전 : 하이마운틴', false)).toBe('에픽 던전')
    expect(homeworkGroup('[주간 퀘스트] 헤이븐 주간 임무', true)).toBe('주간 퀘스트')
    expect(homeworkGroup('배고픈 무토', false)).toBe('아케인리버')
    expect(homeworkGroup('몬스터파크', false)).toBe('몬스터파크')
    expect(homeworkGroup('무릉도장', false)).toBe('콘텐츠')
  })

  it('응답에서 일일·주간 숙제를 꺼내고, 이름이 없거나 겹치는 항목은 버린다', () => {
    const { daily, weekly } = parseSchedulerHomework({
      ...response,
      daily_contents: [
        ...response.daily_contents,
        content('몬스터파크', 'contents', 'true', 0, 14, null),
        content('  ', 'quest', 'true', 0, 0, '2')
      ]
    })
    expect(daily.map((item) => item.label)).toEqual([
      '몬스터파크',
      '소멸의 여로',
      '세르니움',
      '아르크스',
      '탈라하트'
    ])
    expect(daily[0]).toMatchObject({
      key: 'daily:몬스터파크',
      registered: true,
      status: 'progress',
      nowCount: 2,
      maxCount: 14
    })
    expect(daily[1].registered).toBe(false)
    expect(weekly.map((item) => item.status)).toEqual([
      'todo',
      'done',
      'todo',
      'todo',
      'done',
      'done'
    ])
    expect(
      parseSchedulerHomework({ daily_contents: undefined, weekly_contents: undefined })
    ).toEqual({ daily: [], weekly: [] })
  })

  it('알 수 없는 type은 따로 알려 준다', () => {
    expect(unknownHomeworkTypes(response)).toEqual([])
    expect(
      unknownHomeworkTypes({ daily_contents: [content('x', 'event', 'true', 0, 0, null)] })
    ).toEqual(['event'])
  })
})

describe('숙제 표', () => {
  const first = parseSchedulerHomework(response).daily
  const second = parseSchedulerHomework({
    daily_contents: [
      content('[일일 퀘스트] 소멸의 여로 조사', 'quest', 'true', 0, 0, '2'),
      content('[일일 퀘스트] 기어드락 크로노스의 잔재 수집', 'quest', 'true', 0, 0, '0')
    ]
  }).daily

  it('칸은 캐릭터들의 숙제를 순서대로 합치고, 등록한 숙제만 보기면 한 캐릭터라도 등록한 것만 남긴다', () => {
    expect(buildHomeworkColumns([first, second], false).map((column) => column.label)).toEqual([
      '몬스터파크',
      '소멸의 여로',
      '세르니움',
      '아르크스',
      '탈라하트',
      '기어드락'
    ])
    // 소멸의 여로는 첫 캐릭터가 등록하지 않았지만 둘째 캐릭터가 등록했다
    expect(buildHomeworkColumns([first, second], true).map((column) => column.label)).toEqual([
      '몬스터파크',
      '소멸의 여로',
      '세르니움',
      '아르크스',
      '탈라하트',
      '기어드락'
    ])
    expect(buildHomeworkColumns([first], true).map((column) => column.label)).not.toContain(
      '소멸의 여로'
    )
  })

  it('이어진 같은 묶음을 합치고, 한 칸짜리 묶음이 칸 이름과 같으면 묶음 글자를 비운다', () => {
    expect(groupHomeworkColumns(buildHomeworkColumns([first], true))).toEqual([
      { group: '몬스터파크', span: 1, title: '' },
      { group: '일일 퀘스트', span: 3, title: '일일 퀘스트' }
    ])
  })

  it('등록한 숙제만 세고, 진행 문구를 만든다', () => {
    // 소멸의 여로 칸은 둘째 캐릭터가 등록해 보이지만, 첫 캐릭터는 등록하지 않아 세지 않는다
    const visible = new Set(buildHomeworkColumns([first, second], true).map((column) => column.key))
    expect(countVisibleHomework(first, visible)).toEqual({ done: 1, total: 4 })
    expect(countVisibleHomework(second, visible)).toEqual({ done: 1, total: 2 })
    const weekly = parseSchedulerHomework(response).weekly
    expect(homeworkDetail(first[0])).toBe('2 / 14')
    expect(homeworkDetail(first[2])).toBe('완료')
    expect(homeworkDetail(first[3])).toBe('진행 중')
    expect(homeworkDetail(weekly[5])).toBe('119,755점')
    expect(homeworkDetail(weekly[0])).toBe('미완료')
  })
})

describe('공유 숙제와 칸 순서', () => {
  const weeklyOf = (contents: SchedulerDailyContent[]): HomeworkItem[] =>
    parseSchedulerHomework({ weekly_contents: contents }).weekly

  it('에픽 던전은 넥슨 ID 공통, 몬스터파크·익스트림 몬스터파크·유니온 드래곤은 월드 공통, 나머지는 캐릭터 단위', () => {
    expect(homeworkShare('에픽 던전 : 하이마운틴')).toBe('nexon')
    expect(homeworkShare('몬스터파크')).toBe('world')
    expect(homeworkShare('[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?')).toBe('world')
    expect(homeworkShare('[메이플 유니온] 주간 드래곤 퇴치')).toBe('world')
    expect(homeworkShare('[메이플 유니온] PC방 주간 드래곤 퇴치')).toBe('world')
    expect(homeworkShare('[길드] 지하 수로')).toBe('guild')
    expect(homeworkShare('[길드] 주간 미션 포인트')).toBe('guild')
    expect(homeworkShare('[길드] 플래그 레이스')).toBe('guild')
    expect(homeworkShare('[일일 퀘스트] 세르니움 조사')).toBe('character')
    expect(EPIC_DUNGEON_WEEKLY_LIMIT).toBe(3)

    const { daily, weekly } = parseSchedulerHomework(response)
    expect(weekly.filter((item) => item.share === 'nexon').map((item) => item.label)).toEqual([
      '하이마운틴',
      '악몽선경'
    ])
    expect(weekly.filter((item) => item.isScore).map((item) => item.label)).toEqual(['지하 수로'])
    // 캐릭터 표에는 공유 숙제가 없다
    expect(characterHomework(daily).map((item) => item.label)).not.toContain('몬스터파크')
    expect(characterHomework(weekly, true).every((item) => item.share === 'character')).toBe(true)
    // 길드를 모르는 캐릭터는 길드 숙제를 캐릭터 줄에 둔다
    expect(characterHomework(weekly).map((item) => item.label)).toEqual([
      '에르다 스펙트럼',
      '주간 미션',
      '지하 수로'
    ])
  })

  it('길드 공통 숙제는 기록이 온 캐릭터를 한 캐릭터로 적는다', () => {
    const doer = weeklyOf([
      content('[길드] 주간 미션 포인트', 'contents', 'true', 10, 10, null),
      content('[길드] 지하 수로', 'contents', 'true', 119755, 0, null),
      content('[길드] 플래그 레이스', 'contents', 'true', 0, 0, null)
    ])
    const other = weeklyOf([
      content('[길드] 주간 미션 포인트', 'contents', 'true', 0, 0, null),
      content('[길드] 지하 수로', 'contents', 'true', 0, 0, null),
      content('[길드] 플래그 레이스', 'contents', 'true', 0, 0, null)
    ])
    const rows = [
      { name: '윤새리정혁', items: other },
      { name: 'dknice', items: doer }
    ]
    const merged = mergeSharedHomework(
      rows.map((row) => row.items),
      'guild'
    )
    expect(merged.map((item) => [item.label, item.status, item.nowCount])).toEqual([
      ['주간 미션', 'done', 10],
      ['지하 수로', 'done', 119755],
      ['플래그 레이스', 'todo', 0]
    ])
    expect(merged.map((item) => sharedHomeworkDoers(rows, item.key))).toEqual([
      ['dknice'],
      ['dknice'],
      []
    ])
  })

  it('공유 숙제는 단위별로 합쳐 한 캐릭터라도 끝냈거나 등록했으면 그렇게 본다', () => {
    const first = weeklyOf([
      content('에픽 던전 : 하이마운틴', 'contents', 'false', 0, 0, null),
      content('에픽 던전 : 악몽선경', 'contents', 'true', 0, 0, null),
      content('[메이플 유니온] 주간 드래곤 퇴치', 'quest', 'true', 0, 0, '1')
    ])
    const second = weeklyOf([
      content('에픽 던전 : 하이마운틴', 'contents', 'true', 5, 0, null),
      content('[메이플 유니온] 주간 드래곤 퇴치', 'quest', 'true', 0, 0, '2'),
      content('[길드] 지하 수로', 'contents', 'true', 0, 0, null)
    ])
    expect(
      mergeSharedHomework([first, second], 'nexon').map((item) => [
        item.label,
        item.registered,
        item.status,
        item.nowCount
      ])
    ).toEqual([
      ['하이마운틴', true, 'done', 5],
      ['악몽선경', true, 'todo', 0]
    ])
    expect(
      mergeSharedHomework([first, second], 'world').map((item) => [item.label, item.status])
    ).toEqual([['드래곤 퇴치', 'done']])
    expect(mergeSharedHomework([], 'nexon')).toEqual([])
    // 월드 공통은 익스트림 몬스터파크 → 드래곤 퇴치 → PC방 드래곤 퇴치 순서 (응답 순서와 상관없이)
    const world = weeklyOf([
      content('[메이플 유니온] 주간 드래곤 퇴치', 'quest', 'true', 0, 0, '1'),
      content('[메이플 유니온] PC방 주간 드래곤 퇴치', 'quest', 'false', 0, 0, '0'),
      content('[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?', 'quest', 'true', 0, 0, '2')
    ])
    expect(mergeSharedHomework([world], 'world').map((item) => item.label)).toEqual([
      '익스트림 몬스터파크',
      '드래곤 퇴치',
      'PC방 드래곤 퇴치'
    ])
  })

  it('표 칸은 길드 묶음을 맨 앞에 두고 나머지는 응답 순서를 지킨다', () => {
    const weekly = characterHomework(parseSchedulerHomework(response).weekly)
    expect(buildHomeworkColumns([weekly], false).map((column) => column.label)).toEqual([
      '주간 미션',
      '지하 수로',
      '에르다 스펙트럼'
    ])
  })
})

describe('등록한 컨텐츠 보기와 이번 주 날짜', () => {
  it('등록하지 않았어도 했거나 하는 중인 컨텐츠는 남기고, 미완료만 숨긴다', () => {
    expect(isTrackedHomework({ registered: true, status: 'todo' })).toBe(true)
    expect(isTrackedHomework({ registered: false, status: 'done' })).toBe(true)
    expect(isTrackedHomework({ registered: false, status: 'progress' })).toBe(true)
    expect(isTrackedHomework({ registered: false, status: 'todo' })).toBe(false)
    // 클리어한 에픽 던전의 등록 여부가 false로 와도 칸이 사라지지 않는다 (2026-10-28 아우룸 레기스)
    const weekly = parseSchedulerHomework({
      weekly_contents: [
        content('에픽 던전 : 아우룸 레기스', 'contents', 'false', 5, 0, null),
        content('에르다 스펙트럼', 'contents', 'false', 0, 1, null)
      ]
    }).weekly
    expect(buildHomeworkColumns([weekly], true).map((column) => column.label)).toEqual([
      '아우룸 레기스'
    ])
    const visible = new Set(buildHomeworkColumns([weekly], true).map((column) => column.key))
    expect(countVisibleHomework(weekly, visible)).toEqual({ done: 1, total: 1 })
  })

  it('이번 주(목요일 초기화) 지난 날짜는 어제부터 목요일까지 최근 순', () => {
    expect(weekLookbackDates('2026-10-28')).toEqual([
      '2026-10-27',
      '2026-10-26',
      '2026-10-25',
      '2026-10-24',
      '2026-10-23',
      '2026-10-22'
    ])
    expect(weekLookbackDates('2026-10-29')).toEqual([])
    expect(weekLookbackDates('2026-10-30')).toEqual(['2026-10-29'])
    expect(weekLookbackDates('2026-11-01')).toEqual(['2026-10-31', '2026-10-30', '2026-10-29'])
  })
})

describe('익스트림 몬스터파크 표시', () => {
  const extreme = (state: string): HomeworkItem =>
    parseSchedulerHomework({
      weekly_contents: [
        content('[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?', 'quest', 'true', 4, 5, state)
      ]
    }).weekly[0]

  it('미완료(0)·진행 중(1)은 0 / 2, 완료(2)는 몇 캐릭터가 깼는지 알 수 없어 숫자 없이 완료, 그 밖의 퀘스트 진행 중은 그대로', () => {
    expect(extreme('0').status).toBe('todo')
    expect(extreme('1').status).toBe('progress')
    expect(extreme('2').status).toBe('done')
    expect(homeworkDetail(extreme('0'))).toBe('0 / 2')
    expect(homeworkProgressText(extreme('1'))).toBe('0 / 2')
    expect(homeworkDetail(extreme('2'))).toBe('완료')
    const other = parseSchedulerHomework({
      weekly_contents: [content('[주간 퀘스트] 헤이븐 주간 임무', 'quest', 'true', 0, 0, '1')]
    }).weekly[0]
    expect(homeworkProgressText(other)).toBe('진행 중')
  })

  it('이번 주 키는 이번 주 목요일, 상태는 더 앞선 쪽', () => {
    expect(weekStartKst('2026-10-28')).toBe('2026-10-22')
    expect(weekStartKst('2026-10-29')).toBe('2026-10-29')
    expect(bestHomeworkStatus('todo', 'progress')).toBe('progress')
    expect(bestHomeworkStatus('done', 'progress')).toBe('done')
  })
})

describe('주간 초기화 뒤 아직 접속하지 않은 캐릭터', () => {
  const full = parseSchedulerHomework({
    daily_contents: [
      content('몬스터파크', 'contents', 'true', 2, 14, null),
      content('[일일 퀘스트] 세르니움 조사', 'quest', 'true', 0, 0, '2'),
      content('[일일 퀘스트] 소멸의 여로 조사', 'quest', 'false', 0, 0, '0')
    ],
    weekly_contents: [
      content('에픽 던전 : 악몽선경', 'contents', 'true', 5, 0, null),
      content('[길드] 지하 수로', 'contents', 'true', 119755, 0, null),
      content('에르다 스펙트럼', 'contents', 'true', 1, 1, null)
    ]
  })
  // 2026-10-29 실제 응답처럼 공유 숙제만 온다
  const stale = parseSchedulerHomework({
    daily_contents: [content('몬스터파크', 'contents', 'true', 0, 14, null)],
    weekly_contents: [content('에픽 던전 : 악몽선경', 'contents', 'true', 0, 0, null)]
  })

  it('지난 날짜는 어제부터 최근 순', () => {
    expect(previousKstDates('2026-10-29', 3)).toEqual(['2026-10-28', '2026-10-27', '2026-10-26'])
    expect(previousKstDates('2026-11-01', 2)).toEqual(['2026-10-31', '2026-10-30'])
  })

  it('캐릭터 숙제(캐릭터·길드)가 있는 응답인지 가린다', () => {
    expect(hasPerCharacterHomework(full)).toBe(true)
    expect(hasPerCharacterHomework(stale)).toBe(false)
  })

  it('정상 응답에서는 등록한 캐릭터 숙제만 기억한다 (공유 숙제·등록 안 한 숙제는 빼고)', () => {
    // 클리어해 등록이 꺼져 온 숙제도 등록한 것으로 기억한다
    const cleared = parseSchedulerHomework({
      weekly_contents: [content('에르다 스펙트럼', 'contents', 'false', 1, 1, null)]
    })
    expect(savedHomeworkOf(cleared).weekly).toEqual([
      { name: '에르다 스펙트럼', type: 'contents', maxCount: 1 }
    ])
    expect(savedHomeworkOf(full)).toEqual({
      daily: [{ name: '[일일 퀘스트] 세르니움 조사', type: 'quest', maxCount: 0 }],
      weekly: [
        { name: '[길드] 지하 수로', type: 'contents', maxCount: 0 },
        { name: '에르다 스펙트럼', type: 'contents', maxCount: 1 }
      ]
    })
  })

  it('일간 초기화 뒤처럼 한 주기만 캐릭터 숙제가 빠지면 그 주기만 채우고, 기억은 빠진 주기만 이어 쓴다', () => {
    // 2026-10-30 실제 응답처럼 일일은 공유 숙제(몬스터파크)만, 주간은 그대로 온다
    const dailyReset = parseSchedulerHomework({
      daily_contents: [content('몬스터파크', 'contents', 'true', 0, 14, null)],
      weekly_contents: [content('에르다 스펙트럼', 'contents', 'true', 0, 1, null)]
    })
    expect(missingHomeworkCycles(dailyReset)).toEqual(['daily'])
    expect(missingHomeworkCycles(full)).toEqual([])
    expect(missingHomeworkCycles(stale)).toEqual(['daily', 'weekly'])

    const saved = savedHomeworkOf(full)
    const filled = withSavedHomework(dailyReset, saved)
    expect(filled.daily.map((item) => item.label)).toEqual(['몬스터파크', '세르니움'])
    expect(filled.weekly.map((item) => item.label)).toEqual(['에르다 스펙트럼'])

    expect(mergeSavedHomework(saved, dailyReset)).toEqual({
      daily: saved.daily,
      weekly: [{ name: '에르다 스펙트럼', type: 'contents', maxCount: 1 }]
    })
  })

  it('캐릭터 숙제가 빠진 응답이면 기억한 등록 목록을 미완료로 채우고, 정상 응답이면 그대로 둔다', () => {
    const filled = withSavedHomework(stale, savedHomeworkOf(full))
    expect(filled.daily.map((item) => [item.label, item.registered, item.status])).toEqual([
      ['몬스터파크', true, 'todo'],
      ['세르니움', true, 'todo']
    ])
    expect(filled.weekly.map((item) => [item.label, item.status, item.share])).toEqual([
      ['악몽선경', 'todo', 'nexon'],
      ['지하 수로', 'todo', 'guild'],
      ['에르다 스펙트럼', 'todo', 'character']
    ])
    expect(withSavedHomework(full, savedHomeworkOf(full))).toBe(full)
    expect(withSavedHomework(stale, null)).toBe(stale)
  })
})

describe('공유 숙제 등록 기억 (캐릭터들의 등록을 OR)', () => {
  // 공유 숙제 등록은 모든 캐릭터 응답에 마지막으로 접속한 캐릭터의 값이 똑같이 온다
  const snapshot = (aurum: string, extreme: string): CharacterHomework =>
    parseSchedulerHomework({
      daily_contents: [content('[일일 퀘스트] 세르니움 조사', 'quest', 'false', 0, 0, '0')],
      weekly_contents: [
        content('에픽 던전 : 아우룸 레기스', 'contents', aurum, 0, 0, null),
        content('[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?', 'quest', extreme, 0, 0, '0')
      ]
    })
  const registered = (homework: CharacterHomework): boolean[] =>
    [...homework.daily, ...homework.weekly].map((item) => item.registered)

  it('다른 캐릭터로 접속해 등록이 꺼져 와도, 한 번 등록한 공유 숙제는 등록한 것으로 둔다', () => {
    const first = withRememberedShared(snapshot('true', 'false'), '엘리시움', {})
    expect(first.remembered).toEqual({
      nexon: ['weekly:에픽 던전 : 아우룸 레기스'],
      'world:엘리시움': []
    })
    const second = withRememberedShared(snapshot('false', 'true'), '엘리시움', first.remembered)
    // 캐릭터 숙제(세르니움)는 응답 그대로
    expect(registered(second.homework)).toEqual([false, true, true])
    expect(second.remembered).toEqual({
      nexon: ['weekly:에픽 던전 : 아우룸 레기스'],
      'world:엘리시움': ['weekly:[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?']
    })
  })

  it('월드 공통은 월드마다 따로 기억하고, 넥슨 ID 공통은 모든 월드에 적용한다', () => {
    const { remembered } = withRememberedShared(snapshot('true', 'true'), '엘리시움', {})
    const other = withRememberedShared(snapshot('false', 'false'), '루나', remembered)
    expect(registered(other.homework)).toEqual([false, true, false])
  })

  // 2026-11-12(목) 주간 초기화 직후 실제 응답: 모든 캐릭터의 일일·주간 콘텐츠가 공유 숙제까지 통째로 빈 배열
  const remembered = {
    nexon: ['weekly:에픽 던전 : 아우룸 레기스', 'weekly:에픽 던전 : 하이마운틴'],
    'world:엘리시움': [
      'daily:몬스터파크',
      'weekly:[몬스터파크] 익스트림 몬스터파커에 도전해보겠나?',
      'weekly:[메이플 유니온] 주간 드래곤 퇴치'
    ]
  }
  const afterReset = withSavedHomework(
    parseSchedulerHomework({ daily_contents: [], weekly_contents: [] }),
    {
      daily: [{ name: '[일일 퀘스트] 탈라하트 고대신의 힘 조사', type: 'quest', maxCount: 100 }],
      weekly: [{ name: '무릉도장', type: 'contents', maxCount: 0 }]
    }
  )

  it('공유 숙제까지 빠진 주기는 기억한 공유 등록을 응답 순서대로 미완료로 앞에 채운다', () => {
    const { homework, remembered: next } = withRememberedShared(afterReset, '엘리시움', remembered)
    expect(
      homework.daily.map((item) => [item.label, item.share, item.status, homeworkDetail(item)])
    ).toEqual([
      ['몬스터파크', 'world', 'todo', '0 / 14'],
      ['탈라하트', 'character', 'todo', '미완료']
    ])
    expect(
      homework.weekly.map((item) => [item.label, item.isQuest, item.registered, item.status])
    ).toEqual([
      ['하이마운틴', false, true, 'todo'],
      ['아우룸 레기스', false, true, 'todo'],
      ['드래곤 퇴치', true, true, 'todo'],
      ['익스트림 몬스터파크', true, true, 'todo'],
      ['무릉도장', false, true, 'todo']
    ])
    expect(next).toEqual(remembered)
  })

  it('공유 숙제가 하나라도 온 주기와 다른 월드의 기억은 채우지 않는다', () => {
    // 2026-10-29처럼 공유 숙제는 오는 응답 — 오지 않은 공유 숙제(하이마운틴)를 덧붙이지 않는다
    const partial = withRememberedShared(snapshot('true', 'true'), '엘리시움', remembered)
    expect(partial.homework.weekly.map((item) => item.label)).toEqual([
      '아우룸 레기스',
      '익스트림 몬스터파크'
    ])
    const otherWorld = withRememberedShared(afterReset, '루나', remembered)
    expect(otherWorld.homework.daily.map((item) => item.label)).toEqual(['탈라하트'])
    expect(otherWorld.homework.weekly.map((item) => item.label)).toEqual([
      '하이마운틴',
      '아우룸 레기스',
      '무릉도장'
    ])
  })
})

describe('기억한 목록이 캐릭터마다 일부일 때의 칸 순서', () => {
  const dailyOf = (...names: string[]): HomeworkItem[] =>
    parseSchedulerHomework({
      daily_contents: names.map((name) =>
        content(`[일일 퀘스트] ${name}`, 'quest', 'true', 0, 0, '0')
      )
    }).daily

  it('일일 퀘스트는 처음 나온 캐릭터와 상관없이 지역 순서를 지킨다', () => {
    const columns = buildHomeworkColumns(
      [
        dailyOf('탈라하트 고대신의 힘 조사'),
        dailyOf('호텔 아르크스 주변 청소', '오디움 일대 탐사', '카르시온 복구 지원'),
        dailyOf('세르니움 조사', '호텔 아르크스 주변 청소', '기어드락 크로노스의 잔재 수집')
      ],
      true
    )
    expect(columns.map((column) => column.label)).toEqual([
      '세르니움',
      '아르크스',
      '오디움',
      '카르시온',
      '탈라하트',
      '기어드락'
    ])
  })

  it('순서를 정하지 않은 칸은 각 캐릭터 목록의 앞뒤를 지킨다', () => {
    const weeklyOf = (...names: string[]): HomeworkItem[] =>
      parseSchedulerHomework({
        weekly_contents: names.map((name) => content(name, 'contents', 'true', 0, 1, null))
      }).weekly
    const columns = buildHomeworkColumns(
      [weeklyOf('스피릿 세이비어'), weeklyOf('에르다 스펙트럼', '스피릿 세이비어', '무릉도장')],
      false
    )
    expect(columns.map((column) => column.label)).toEqual([
      '에르다 스펙트럼',
      '스피릿 세이비어',
      '무릉도장'
    ])
  })
})
