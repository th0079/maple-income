import { describe, expect, it } from 'vitest'
import type { BossClearState, Character, SchedulerDailyContent } from '@shared/types'
import {
  hasNewBossClear,
  hasNewWeeklyFullClear,
  hasNoBossLeftToClear,
  homeworkQuestActions,
  weeklyBossProgress
} from './questTriggers'
import { parseSchedulerHomework } from './homework'

function character(id: string, bosses: Array<[string, BossClearState]>): Character {
  return {
    id,
    name: id,
    ocid: null,
    worldName: null,
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses: bosses.map(([bossKey, clearState]) => ({
      bossKey,
      partySize: 1,
      isCleared: clearState !== 'pending',
      clearedAt: null,
      clearState
    }))
  }
}

describe('새 보스 클리어 찾기', () => {
  it('있던 캐릭터의 보스가 클리어 전에서 클리어로 바뀌면 센다', () => {
    const before = [character('a', [['카링__노멀', 'pending']])]
    const after = [character('a', [['카링__노멀', 'cleared']])]
    expect(hasNewBossClear(before, after)).toBe(true)
  })

  it('불러오기·계정 전환(이전에 없던 캐릭터)은 세지 않는다', () => {
    expect(hasNewBossClear([], [character('a', [['카링__노멀', 'cleared']])])).toBe(false)
    expect(
      hasNewBossClear(
        [character('a', [['카링__노멀', 'pending']])],
        [character('b', [['카링__노멀', 'cleared']])]
      )
    ).toBe(false)
  })

  it('클리어 취소·잠금·초기화, 이미 클리어였던 보스, 새로 추가한 보스는 세지 않는다', () => {
    const cleared = [character('a', [['카링__노멀', 'cleared']])]
    expect(hasNewBossClear(cleared, [character('a', [['카링__노멀', 'pending']])])).toBe(false)
    expect(
      hasNewBossClear(
        [character('a', [['검은 마법사__하드', 'pending']])],
        [character('a', [['검은 마법사__하드', 'locked']])]
      )
    ).toBe(false)
    expect(hasNewBossClear(cleared, [character('a', [['카링__노멀', 'cleared']])])).toBe(false)
    expect(
      hasNewBossClear(cleared, [
        character('a', [
          ['카링__노멀', 'cleared'],
          ['림보__노멀', 'cleared']
        ])
      ])
    ).toBe(false)
  })
})

describe('주간 보스 전부 클리어 찾기', () => {
  // 주간 보스 둘(카링·림보) + 시즌 보스 + 일간·월간 보스 (일간·월간은 세지 않는다)
  const bosses = (states: [BossClearState, BossClearState, BossClearState]): Character =>
    character('a', [
      ['카링__노멀', states[0]],
      ['림보__노멀', states[1]],
      ['메이린__노멀', states[2]],
      ['자쿰__노멀', 'pending'],
      ['검은 마법사__하드', 'pending']
    ])

  it('주간·시즌 보스만 센다 (일간·월간은 빼고)', () => {
    expect(weeklyBossProgress(bosses(['cleared', 'pending', 'cleared']))).toEqual({
      cleared: 2,
      total: 3
    })
  })

  it('있던 캐릭터가 주간 보스를 모두 클리어하게 되면 센다', () => {
    expect(
      hasNewWeeklyFullClear(
        [bosses(['cleared', 'pending', 'cleared'])],
        [bosses(['cleared', 'cleared', 'cleared'])]
      )
    ).toBe(true)
  })

  it('불러오기·계정 전환, 이미 다 깬 상태, 아직 남은 보스, 주간 보스가 없는 캐릭터는 세지 않는다', () => {
    const all = bosses(['cleared', 'cleared', 'cleared'])
    expect(hasNewWeeklyFullClear([], [all])).toBe(false)
    expect(hasNewWeeklyFullClear([{ ...all, id: 'b' }], [all])).toBe(false)
    expect(hasNewWeeklyFullClear([all], [{ ...all, bosses: [...all.bosses] }])).toBe(false)
    expect(
      hasNewWeeklyFullClear(
        [bosses(['pending', 'pending', 'cleared'])],
        [bosses(['cleared', 'pending', 'cleared'])]
      )
    ).toBe(false)
    const dailyOnly = character('a', [['자쿰__노멀', 'pending']])
    expect(hasNewWeeklyFullClear([dailyOnly], [character('a', [['자쿰__노멀', 'cleared']])])).toBe(
      false
    )
  })
})

describe('더 클리어할 보스가 남지 않았는지', () => {
  // 2026-10-10(토) 12:00 KST — 이번 주는 2026-10-08(목)부터
  const NOW = new Date('2026-10-10T03:00:00.000Z')
  const TODAY = '2026-10-10T02:00:00.000Z'
  const YESTERDAY = '2026-10-09T02:00:00.000Z'
  const LAST_WEEK = '2026-10-06T02:00:00.000Z'
  const entry = (bossKey: string, clearedAt: string | null): Character['bosses'][number] => ({
    bossKey,
    partySize: 1,
    isCleared: clearedAt !== null,
    clearedAt,
    clearState: clearedAt ? 'cleared' : 'pending'
  })
  const withBosses = (...bosses: Character['bosses']): Pick<Character, 'bosses'> => ({ bosses })

  it('보스가 있고 모두 이번 주기에 클리어했으면 남은 보스가 없다', () => {
    expect(
      hasNoBossLeftToClear(
        [withBosses(entry('카링__노멀', YESTERDAY)), withBosses(entry('림보__노멀', TODAY))],
        NOW
      )
    ).toBe(true)
  })

  it('하나라도 남았거나, 지난 주에 깬 주간 보스·어제 깬 일간 보스가 있으면 아직 깰 보스가 있다', () => {
    expect(
      hasNoBossLeftToClear([withBosses(entry('카링__노멀', TODAY), entry('림보__노멀', null))], NOW)
    ).toBe(false)
    expect(hasNoBossLeftToClear([withBosses(entry('카링__노멀', LAST_WEEK))], NOW)).toBe(false)
    // 저장된 상태는 cleared여도 일간 보스는 오늘 다시 깰 수 있다
    expect(
      hasNoBossLeftToClear(
        [withBosses(entry('카링__노멀', TODAY), entry('자쿰__노멀', YESTERDAY))],
        NOW
      )
    ).toBe(false)
  })

  it('월간 보스 잠금은 깬 것으로 보고, 보스가 하나도 없으면 남은 보스가 없다고 하지 않는다', () => {
    const locked = { ...entry('검은 마법사__하드', null), manualLockMonth: '2026-10' }
    expect(hasNoBossLeftToClear([withBosses(entry('카링__노멀', TODAY), locked)], NOW)).toBe(true)
    expect(hasNoBossLeftToClear([withBosses()], NOW)).toBe(false)
    expect(hasNoBossLeftToClear([], NOW)).toBe(false)
  })
})

describe('스케줄러 컨텐츠로 채우는 퀘스트 행동', () => {
  const content = (
    content_name: string,
    type: string,
    now_count: number,
    max_count: number,
    quest_state: string | null
  ): SchedulerDailyContent => ({
    content_name,
    type,
    registration_flag: 'true',
    now_count,
    max_count,
    quest_state
  })

  it('한 캐릭터라도 해낸 게임 플레이만 행동으로 (진행 중·미완료는 빼고)', () => {
    const played = parseSchedulerHomework({
      daily_contents: [
        content('몬스터파크', 'contents', 2, 14, null),
        content('[일일 퀘스트] 세르니움 조사', 'quest', 0, 0, '2')
      ],
      weekly_contents: [
        content('에픽 던전 : 악몽선경', 'contents', 5, 0, null),
        content('[길드] 지하 수로', 'contents', 119755, 0, null),
        content('[주간 퀘스트] 헤이븐 주간 임무', 'quest', 0, 0, '1'),
        content('에르다 스펙트럼', 'contents', 1, 1, null),
        content('무릉도장', 'contents', 0, 0, null)
      ]
    })
    const other = parseSchedulerHomework({
      weekly_contents: [content('무릉도장', 'contents', 52, 0, null)]
    })
    expect(homeworkQuestActions([played])).toEqual([
      'arcaneDaily',
      'monsterPark',
      'epicDungeon',
      'guildContents'
    ])
    expect(homeworkQuestActions([played, other])).toContain('mulung')
    expect(homeworkQuestActions([])).toEqual([])
  })
})
