import { resetFakeWindow, setVirtualNow } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character } from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import { buildCalendarActivity } from './calendarData'

/* 이번 주 보스 활동은 대시보드 실현 수익과 같은 기준(collectWeekClears)으로 모은다 (OPUS-7) */

const DAILY = bossKey('시그너스', '노멀')
const MONTHLY = bossKey('검은 마법사', '하드')

function character(): Character {
  return {
    id: 'a',
    name: '캐릭터',
    ocid: null,
    worldName: '스카니아',
    className: null,
    level: null,
    avatarUrl: null,
    guildName: null,
    bosses: [
      {
        // 금·토·일 처치, 일요일 체크는 아직 clearedAt에 남아 있다 (금·토는 일간 초기화로 비워졌다)
        bossKey: DAILY,
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-10-04T11:30:00.000Z', // 10/4(일) 20:30 KST
        clearState: 'cleared',
        weeklyDailyClearedDates: ['2026-10-02', '2026-10-03', '2026-10-04']
      },
      {
        // 달이 주 중간에 바뀌어 결산용으로 옮겨 둔 지난 달 처치
        bossKey: MONTHLY,
        partySize: 1,
        isCleared: false,
        clearedAt: null,
        clearState: 'pending',
        pendingWeeklySnapshotClearedAt: '2026-09-30T03:00:00.000Z' // 9/30(화)... 10/1 주차 밖
      }
    ]
  }
}

function bossDates(characters: Character[]): string[] {
  const { allActivities } = buildCalendarActivity({
    year: 2026,
    month: 10,
    characters,
    incomeHistory: [],
    dropRecords: [],
    dropItems: [],
    ledgerEntries: [],
    bossMap: BOSS_MAP
  })
  return allActivities
    .filter((activity) => activity.type === 'boss' && activity.bossKey === DAILY)
    .map((activity) => activity.kstDate)
    .sort()
}

beforeEach(() => {
  resetFakeWindow()
  setVirtualNow('2026-10-04T12:00:00.000Z') // 10/4(일) 21:00 KST, 이번 주 10/1
})

describe('달력 이번 주 보스 활동', () => {
  it('일간 초기화로 clearedAt이 비워진 앞선 날의 일간 처치도 보인다', () => {
    expect(bossDates([character()])).toEqual(['2026-10-02', '2026-10-03', '2026-10-04'])
  })

  it('그날 체크한 시각이 있으면 그 시각을 쓴다', () => {
    const { allActivities } = buildCalendarActivity({
      year: 2026,
      month: 10,
      characters: [character()],
      incomeHistory: [],
      dropRecords: [],
      dropItems: [],
      ledgerEntries: [],
      bossMap: BOSS_MAP
    })
    const sunday = allActivities.find(
      (activity) =>
        activity.type === 'boss' && activity.bossKey === DAILY && activity.kstDate === '2026-10-04'
    )
    expect(sunday?.kstTime).toBe('20:30')
  })

  it('이번 주에 처치했다가 결산용으로 옮겨 둔 처치도 보인다', () => {
    const moved = character()
    moved.bosses[1] = {
      ...moved.bosses[1],
      pendingWeeklySnapshotClearedAt: '2026-10-01T03:00:00.000Z' // 10/1(목) 12:00 KST
    }
    const { allActivities } = buildCalendarActivity({
      year: 2026,
      month: 10,
      characters: [moved],
      incomeHistory: [],
      dropRecords: [],
      dropItems: [],
      ledgerEntries: [],
      bossMap: BOSS_MAP
    })
    expect(
      allActivities.some(
        (activity) =>
          activity.type === 'boss' &&
          activity.bossKey === MONTHLY &&
          activity.kstDate === '2026-10-01'
      )
    ).toBe(true)
  })

  it('리프한 주에는 처치마다 잡은 월드를 적고, 월드 보기는 그 월드에서 잡은 처치만 담는다', () => {
    const leaped: Character = {
      ...character(),
      worldName: '루나',
      previousWorlds: [{ worldName: '챌린저스', until: '2026-10-03T03:00:00.000Z' }]
    }
    const worldsOf = (world?: string): (string | null | undefined)[] =>
      buildCalendarActivity({
        year: 2026,
        month: 10,
        // 지난 월드를 고르면 그 월드에 캐릭터가 없다
        characters: world === '챌린저스' ? [] : [leaped],
        lookupCharacters: [leaped],
        ...(world && { includeShare: (_id: string, name: string) => name === world }),
        incomeHistory: [],
        dropRecords: [],
        dropItems: [],
        ledgerEntries: [],
        bossMap: BOSS_MAP
      }).allActivities.map((activity) =>
        activity.type === 'boss' ? activity.characterWorldName : null
      )
    expect(worldsOf().sort()).toEqual(['루나', '챌린저스', '챌린저스'])
    expect(worldsOf('챌린저스')).toEqual(['챌린저스', '챌린저스'])
    expect(worldsOf('루나')).toEqual(['루나'])
  })
})
