import { describe, expect, it } from 'vitest'
import type { CharacterBossEntry, SchedulerBossContent } from '@shared/types'
import {
  mapSchedulerBossesToEntries,
  normalizeSchedulerBossName,
  normalizeSchedulerDifficulty
} from './schedulerBossMapper'
import { ALL_BOSSES, bossKey } from './bossData'

// 실제 API 응답(2026-10-08 주간 초기화 직후): 캐시샵 입장 전 캐릭터는 월간 보스 항목만 온다
const monthlyOnlyResponse: SchedulerBossContent[] = [
  {
    content_name: '검은 마법사',
    difficulty: 'hard',
    cycle: 'bossMonthly',
    list_order_no: 52,
    registration_flag: 'true',
    complete_flag: 'true'
  },
  {
    content_name: '검은 마법사',
    difficulty: 'extreme',
    cycle: 'bossMonthly',
    list_order_no: 53,
    registration_flag: 'false',
    complete_flag: 'false'
  }
]

// 2026-10-10(토) 12:00 KST — 이번 주는 10-08(목)부터
const now = '2026-10-10T03:00:00.000Z'
const thisWeekClear = '2026-10-09T12:00:00.000Z'
const lastWeekClear = '2026-10-06T12:00:00.000Z'

function weeklyBoss(
  name: string,
  flags: { registered: boolean; complete: boolean }
): SchedulerBossContent {
  return {
    content_name: name,
    difficulty: 'hard',
    cycle: 'bossWeekly',
    list_order_no: 1,
    registration_flag: String(flags.registered),
    complete_flag: String(flags.complete)
  }
}

function cleared(bossKey: string, clearedAt: string): CharacterBossEntry {
  return { bossKey, partySize: 2, isCleared: true, clearedAt, clearState: 'cleared' }
}

describe('schedulerBossMapper', () => {
  describe('보스 이름 및 난이도 정규화', () => {
    it('루타비스 괄호 표기를 올바르게 정규화한다', () => {
      expect(normalizeSchedulerBossName('루타비스(벨룸)')).toBe('벨룸')
      expect(normalizeSchedulerBossName('루타비스(피에르)')).toBe('피에르')
      expect(normalizeSchedulerBossName('루타비스(반반)')).toBe('반반')
      expect(normalizeSchedulerBossName('루타비스(블러디퀸)')).toBe('블러디퀸')
    })

    it('시즌 보스(메이린·카이) 별칭을 정규화한다', () => {
      expect(normalizeSchedulerBossName('메이린')).toBe('메이린')
      expect(normalizeSchedulerBossName('시즌 보스 메이린')).toBe('메이린')
      expect(normalizeSchedulerBossName('시즌보스 메이린')).toBe('메이린')
      expect(normalizeSchedulerBossName('시즌 보스')).toBe('메이린')
      expect(normalizeSchedulerBossName('카이')).toBe('카이')
      expect(normalizeSchedulerBossName('시즌 보스 카이')).toBe('카이')
      expect(normalizeSchedulerBossName('시즌보스 카이')).toBe('카이')
      expect(normalizeSchedulerBossName('시간의 방랑자 카이')).toBe('카이')
      expect(normalizeSchedulerBossName('시즌 보스 힐데')).toBe('힐데')
      expect(normalizeSchedulerBossName('단절의 집행자 힐데')).toBe('힐데')
    })

    it('난이도 영문 및 한글 표기를 정규화한다', () => {
      expect(normalizeSchedulerDifficulty('easy')).toBe('이지')
      expect(normalizeSchedulerDifficulty('normal')).toBe('노멀')
      expect(normalizeSchedulerDifficulty('hard')).toBe('하드')
      expect(normalizeSchedulerDifficulty('chaos')).toBe('카오스')
      expect(normalizeSchedulerDifficulty('extreme')).toBe('익스트림')
      expect(normalizeSchedulerDifficulty('하드')).toBe('하드')
    })
  })

  describe('mapSchedulerBossesToEntries', () => {
    it('메이린과 힐데가 함께 와도 등록한 힐데 난이도만 반영한다 (2026-12-17 실제 응답 형식)', () => {
      const season = (
        name: string,
        difficulty: string,
        order: number,
        registered = false
      ): SchedulerBossContent => ({
        content_name: name,
        difficulty,
        cycle: 'bossWeekly',
        list_order_no: order,
        registration_flag: String(registered),
        complete_flag: String(registered)
      })
      const entries = mapSchedulerBossesToEntries([
        season('시즌 보스 메이린', 'normal', 80),
        season('시즌 보스 메이린', 'hard', 81),
        season('시즌 보스 힐데', 'normal', 87),
        season('시즌 보스 힐데', 'hard', 88),
        season('시즌 보스 힐데', 'extreme', 89, true)
      ])
      expect(entries.map((entry) => [entry.bossKey, entry.clearState])).toEqual([
        ['힐데__익스트림', 'cleared']
      ])
    })

    it('지난 시즌 메이린(미션용)이 함께 등록돼 먼저 잡혀 있어도 진행 중인 힐데를 남긴다', () => {
      const season = (name: string, order: number, complete: boolean): SchedulerBossContent => ({
        content_name: name,
        difficulty: 'normal',
        cycle: 'bossWeekly',
        list_order_no: order,
        registration_flag: 'true',
        complete_flag: String(complete)
      })
      const bosses = [season('시즌 보스 메이린', 80, true), season('시즌 보스 힐데', 87, false)]
      const keysAt = (now: string): string[] =>
        mapSchedulerBossesToEntries(bosses, [], now).map((entry) => entry.bossKey)

      expect(keysAt('2026-12-20T03:00:00.000Z')).toEqual(['힐데__노멀'])
      // 힐데 시즌도 끝나면 예전처럼 처치한 쪽을 남긴다
      expect(keysAt('2027-03-18T03:00:00.000Z')).toEqual(['메이린__노멀'])
    })

    it('등록된 보스(registration_flag: true)만 엔트리로 변환하고 정렬한다', () => {
      const schedulerBosses: SchedulerBossContent[] = [
        {
          content_name: '스우',
          difficulty: 'hard',
          cycle: 'weekly',
          list_order_no: 2,
          registration_flag: 'true',
          complete_flag: 'false'
        },
        {
          content_name: '루시드',
          difficulty: 'hard',
          cycle: 'weekly',
          list_order_no: 1,
          registration_flag: 'true',
          complete_flag: 'true'
        },
        {
          content_name: '자쿰',
          difficulty: 'chaos',
          cycle: 'weekly',
          list_order_no: 3,
          registration_flag: 'false',
          complete_flag: 'false'
        }
      ]

      const result = mapSchedulerBossesToEntries(schedulerBosses)
      expect(result).toHaveLength(2)
      // list_order_no 1(루시드) -> 2(스우) 순서
      expect(result[0].bossKey).toBe('루시드__하드')
      expect(result[0].isCleared).toBe(true)
      expect(result[0].clearState).toBe('cleared')
      expect(result[1].bossKey).toBe('스우__하드')
      expect(result[1].isCleared).toBe(false)
      expect(result[1].clearState).toBe('pending')
    })

    it('주간 초기화 후 미접속 상태(registration_flag가 모두 false)인 경우 기존 보스 목록 구성을 유지하고 주간 보스 클리어 상태만 pending으로 리셋한다', () => {
      const existingBosses: CharacterBossEntry[] = [
        {
          bossKey: '스우__하드',
          partySize: 2,
          isCleared: true,
          clearedAt: '2026-09-30T10:00:00.000Z',
          clearState: 'cleared',
          pendingWeeklySnapshotClearedAt: null
        },
        {
          bossKey: '루시드__하드',
          partySize: 1,
          isCleared: true,
          clearedAt: '2026-09-30T11:00:00.000Z',
          clearState: 'cleared',
          pendingWeeklySnapshotClearedAt: null
        },
        {
          bossKey: '검은 마법사__하드',
          partySize: 1,
          isCleared: true,
          clearedAt: '2026-09-25T15:00:00.000Z',
          clearState: 'locked',
          manualLockMonth: '2026-09',
          pendingWeeklySnapshotClearedAt: null
        }
      ]

      // 주간 초기화 후 미접속 시: 모든 보스의 registration_flag가 false로 반환됨
      const schedulerBosses: SchedulerBossContent[] = [
        {
          content_name: '스우',
          difficulty: 'hard',
          cycle: 'weekly',
          list_order_no: 1,
          registration_flag: 'false',
          complete_flag: 'false'
        },
        {
          content_name: '루시드',
          difficulty: 'hard',
          cycle: 'weekly',
          list_order_no: 2,
          registration_flag: 'false',
          complete_flag: 'false'
        },
        {
          content_name: '검은 마법사',
          difficulty: 'hard',
          cycle: 'monthly',
          list_order_no: 3,
          registration_flag: 'false',
          complete_flag: 'false'
        }
      ]

      const result = mapSchedulerBossesToEntries(schedulerBosses, existingBosses)

      // 보스 목록이 지워지지 않고 기존 3개가 유지됨
      expect(result).toHaveLength(3)

      // 주간 보스(스우, 루시드): 클리어 상태가 미처치(pending)로 리셋됨, partySize(2) 유지
      const suu = result.find((b) => b.bossKey === '스우__하드')!
      expect(suu.isCleared).toBe(false)
      expect(suu.clearState).toBe('pending')
      expect(suu.clearedAt).toBeNull()
      expect(suu.partySize).toBe(2)

      const lucid = result.find((b) => b.bossKey === '루시드__하드')!
      expect(lucid.isCleared).toBe(false)
      expect(lucid.clearState).toBe('pending')
      expect(lucid.clearedAt).toBeNull()

      // 월간 보스(검은 마법사): 월간 상태(locked, manualLockMonth) 보존
      const blackMage = result.find((b) => b.bossKey === '검은 마법사__하드')!
      expect(blackMage.clearState).toBe('locked')
      expect(blackMage.manualLockMonth).toBe('2026-09')
    })

    it('스케줄러 보스 배열이 완전히 비어있을 때도 기존 보스 목록이 있으면 유지된다', () => {
      const existingBosses: CharacterBossEntry[] = [
        {
          bossKey: '스우__하드',
          partySize: 1,
          isCleared: true,
          clearedAt: '2026-09-30T10:00:00.000Z',
          clearState: 'cleared'
        }
      ]

      const result = mapSchedulerBossesToEntries([], existingBosses)
      expect(result).toHaveLength(1)
      expect(result[0].bossKey).toBe('스우__하드')
      expect(result[0].isCleared).toBe(false)
      expect(result[0].clearState).toBe('pending')
    })

    it('기존 보스도 없고 스케줄러 등록 보스도 없는 신규 캐릭터는 빈 배열을 반환한다', () => {
      const result = mapSchedulerBossesToEntries([], [])
      expect(result).toEqual([])
    })

    it('주간 초기화 후 월간 보스만 오면 기존 주간·일간 보스 목록을 유지하고 월간 보스는 API 기준으로 반영한다', () => {
      const now = '2026-10-07T16:18:00.000Z' // 2026-10-08(목) 01:18 KST
      const existingBosses: CharacterBossEntry[] = [
        {
          bossKey: '스우__하드',
          partySize: 2,
          isCleared: true,
          clearedAt: '2026-10-05T10:00:00.000Z',
          clearState: 'cleared',
          pendingWeeklySnapshotClearedAt: null
        },
        {
          bossKey: '자쿰__노멀',
          partySize: 1,
          isCleared: false,
          clearedAt: null,
          clearState: 'pending',
          // 10-06(화)은 지난주, 10-08(목)은 이번 주
          weeklyDailyClearedDates: ['2026-10-06', '2026-10-08']
        },
        {
          bossKey: '검은 마법사__하드',
          partySize: 1,
          isCleared: true,
          clearedAt: '2026-10-02T15:00:00.000Z',
          clearState: 'locked',
          manualLockMonth: '2026-10'
        }
      ]

      const result = mapSchedulerBossesToEntries(monthlyOnlyResponse, existingBosses, now)

      expect(result.map((b) => b.bossKey)).toEqual([
        '스우__하드',
        '자쿰__노멀',
        '검은 마법사__하드'
      ])

      const suu = result[0]
      expect(suu.isCleared).toBe(false)
      expect(suu.clearState).toBe('pending')
      expect(suu.clearedAt).toBeNull()
      expect(suu.partySize).toBe(2)

      expect(result[1].weeklyDailyClearedDates).toEqual(['2026-10-08'])

      const blackMage = result[2]
      expect(blackMage.isCleared).toBe(true)
      expect(blackMage.clearState).toBe('locked')
      expect(blackMage.clearedAt).toBe('2026-10-02T15:00:00.000Z')
      expect(blackMage.manualLockMonth).toBe('2026-10')
    })

    it('일간 초기화 후 일간 보스 항목만 통째로 빠지면 기존 일간 보스 등록을 유지한다 (일간 묶음이 오면 API 기준)', () => {
      // 2026-10-30 실제 응답: 그날 접속하지 않은 캐릭터는 bossDaily 없이 주간·월간만 온다
      const zakum: CharacterBossEntry = {
        bossKey: '자쿰__노멀',
        partySize: 1,
        isCleared: false,
        clearedAt: null,
        clearState: 'pending',
        weeklyDailyClearedDates: []
      }
      const weeklyAndMonthly = [
        weeklyBoss('스우', { registered: true, complete: false }),
        ...monthlyOnlyResponse
      ]
      expect(
        mapSchedulerBossesToEntries(weeklyAndMonthly, [zakum], now).map((b) => b.bossKey)
      ).toEqual(['자쿰__노멀', '스우__하드', '검은 마법사__하드'])

      const withDaily: SchedulerBossContent[] = [
        {
          content_name: '자쿰',
          difficulty: 'normal',
          cycle: 'bossDaily',
          list_order_no: 1,
          registration_flag: 'false',
          complete_flag: 'false'
        },
        ...weeklyAndMonthly
      ]
      expect(mapSchedulerBossesToEntries(withDaily, [zakum], now).map((b) => b.bossKey)).toEqual([
        '스우__하드',
        '검은 마법사__하드'
      ])
    })

    it('월간 보스만 올 때 기존 월간 보스는 API에 등록된 난이도로 교체된다', () => {
      const existingBosses: CharacterBossEntry[] = [
        {
          bossKey: '스우__하드',
          partySize: 1,
          isCleared: false,
          clearedAt: null,
          clearState: 'pending'
        },
        {
          bossKey: '검은 마법사__익스트림',
          partySize: 1,
          isCleared: false,
          clearedAt: null,
          clearState: 'pending'
        }
      ]

      const result = mapSchedulerBossesToEntries(monthlyOnlyResponse, existingBosses)

      expect(result.map((b) => b.bossKey)).toEqual(['스우__하드', '검은 마법사__하드'])
    })

    it('주간 보스 항목이 함께 오면 등록 해제된 보스 중 이번 주 처치 기록이 없는 것은 뺀다', () => {
      const now = '2026-10-07T16:18:00.000Z' // 2026-10-08(목) 01:18 KST, 10-05 처치는 지난주
      const existingBosses: CharacterBossEntry[] = [
        {
          bossKey: '스우__하드',
          partySize: 1,
          isCleared: true,
          clearedAt: '2026-10-05T10:00:00.000Z',
          clearState: 'cleared'
        }
      ]
      const schedulerBosses: SchedulerBossContent[] = [
        {
          content_name: '스우',
          difficulty: 'hard',
          cycle: 'bossWeekly',
          list_order_no: 30,
          registration_flag: 'false',
          complete_flag: 'false'
        },
        ...monthlyOnlyResponse
      ]

      const result = mapSchedulerBossesToEntries(schedulerBosses, existingBosses, now)

      // 인게임 스케줄러에서 스우 등록을 해제한 경우이므로 목록에서 빠져야 한다
      expect(result.map((b) => b.bossKey)).toEqual(['검은 마법사__하드'])
    })
  })

  describe('자동 모드 동기화: 이번 주기 처치 기록 보존 (주간 수익)', () => {
    it('API가 미처치여도 이번 주에 처치한 기록은 유지하고 지난주 기록은 미처치로 둔다', () => {
      const result = mapSchedulerBossesToEntries(
        [
          weeklyBoss('스우', { registered: true, complete: false }),
          weeklyBoss('루시드', { registered: true, complete: false })
        ],
        [cleared('스우__하드', thisWeekClear), cleared('루시드__하드', lastWeekClear)],
        now
      )

      expect(result[0]).toMatchObject({
        bossKey: '스우__하드',
        isCleared: true,
        clearedAt: thisWeekClear,
        clearState: 'cleared',
        partySize: 2
      })
      expect(result[1]).toMatchObject({
        bossKey: '루시드__하드',
        isCleared: false,
        clearedAt: null,
        clearState: 'pending'
      })
    })

    it('API가 처치를 주면 기존 처치 시각을 유지하고, 기록이 없으면 동기화 시각으로 남긴다', () => {
      const result = mapSchedulerBossesToEntries(
        [
          weeklyBoss('스우', { registered: true, complete: true }),
          weeklyBoss('루시드', { registered: true, complete: true })
        ],
        [cleared('스우__하드', thisWeekClear)],
        now
      )

      expect(result[0]).toMatchObject({ bossKey: '스우__하드', clearedAt: thisWeekClear })
      expect(result[1]).toMatchObject({ bossKey: '루시드__하드', clearedAt: now })
    })

    it('주중에 등록 해제된 보스도 이번 주 처치 기록이 있으면 남긴다', () => {
      const result = mapSchedulerBossesToEntries(
        [weeklyBoss('스우', { registered: true, complete: false })],
        [cleared('윌__하드', thisWeekClear), cleared('루시드__하드', lastWeekClear)],
        now
      )

      expect(result.map((b) => b.bossKey)).toEqual(['스우__하드', '윌__하드'])
      expect(result[1]).toMatchObject({ clearedAt: thisWeekClear, clearState: 'cleared' })
    })

    it('일간 보스는 API가 미처치여도 오늘을 포함한 이번 주 처치 날짜를 지우지 않는다', () => {
      const result = mapSchedulerBossesToEntries(
        [
          {
            content_name: '자쿰',
            difficulty: 'normal',
            cycle: 'bossDaily',
            list_order_no: 1,
            registration_flag: 'true',
            complete_flag: 'false'
          }
        ],
        [
          {
            bossKey: '자쿰__노멀',
            partySize: 1,
            isCleared: true,
            clearedAt: '2026-10-10T01:00:00.000Z',
            clearState: 'cleared',
            weeklyDailyClearedDates: ['2026-10-07', '2026-10-09', '2026-10-10']
          }
        ],
        now
      )

      expect(result[0]).toMatchObject({
        isCleared: true,
        clearState: 'cleared',
        weeklyDailyClearedDates: ['2026-10-09', '2026-10-10']
      })
    })

    it('월간 보스만 오는 미갱신 응답에서도 이번 주 처치는 지우지 않는다', () => {
      const result = mapSchedulerBossesToEntries(
        monthlyOnlyResponse,
        [cleared('스우__하드', thisWeekClear), cleared('루시드__하드', lastWeekClear)],
        now
      )

      expect(result.find((b) => b.bossKey === '스우__하드')).toMatchObject({
        clearedAt: thisWeekClear,
        clearState: 'cleared'
      })
      expect(result.find((b) => b.bossKey === '루시드__하드')).toMatchObject({
        clearedAt: null,
        clearState: 'pending'
      })
    })

    it('등록 보스가 하나도 없는 응답에서도 이번 주 처치는 지우지 않는다', () => {
      const result = mapSchedulerBossesToEntries(
        [weeklyBoss('스우', { registered: false, complete: false })],
        [cleared('스우__하드', thisWeekClear)],
        now
      )

      expect(result[0]).toMatchObject({ clearedAt: thisWeekClear, clearState: 'cleared' })
    })

    it('API가 미처치여도 이미 기록된 월간 잠금은 유지한다', () => {
      const result = mapSchedulerBossesToEntries(
        [{ ...monthlyOnlyResponse[0], complete_flag: 'false' }],
        [
          {
            bossKey: '검은 마법사__하드',
            partySize: 1,
            isCleared: true,
            clearedAt: '2026-10-03T12:00:00.000Z',
            clearState: 'locked'
          }
        ],
        now
      )

      expect(result[0]).toMatchObject({
        clearedAt: '2026-10-03T12:00:00.000Z',
        clearState: 'locked'
      })
    })
  })

  describe('수동 → 자동 전환: API가 확인한 처치만 인정', () => {
    const manual = { existingIsManual: true }

    it('API가 미처치면 수동으로 체크한 이번 주 처치를 미처치로 되돌린다', () => {
      const result = mapSchedulerBossesToEntries(
        [weeklyBoss('스우', { registered: true, complete: false })],
        [cleared('스우__하드', thisWeekClear)],
        now,
        manual
      )

      expect(result[0]).toMatchObject({
        bossKey: '스우__하드',
        isCleared: false,
        clearedAt: null,
        clearState: 'pending',
        partySize: 2
      })
    })

    it('API가 처치로 확인하면 수동 처치 시각을 그대로 쓴다', () => {
      const result = mapSchedulerBossesToEntries(
        [weeklyBoss('스우', { registered: true, complete: true })],
        [cleared('스우__하드', thisWeekClear)],
        now,
        manual
      )

      expect(result[0]).toMatchObject({ clearedAt: thisWeekClear, clearState: 'cleared' })
    })

    it('인게임 스케줄러에 없는 수동 처치는 남기지 않는다', () => {
      const result = mapSchedulerBossesToEntries(
        [weeklyBoss('스우', { registered: true, complete: false })],
        [cleared('윌__하드', thisWeekClear)],
        now,
        manual
      )

      expect(result.map((b) => b.bossKey)).toEqual(['스우__하드'])
    })

    it('월간 보스만 오는 미갱신 응답이면 주간 목록은 잇되 수동 처치는 인정하지 않는다', () => {
      const result = mapSchedulerBossesToEntries(
        monthlyOnlyResponse,
        [
          cleared('스우__하드', thisWeekClear),
          {
            bossKey: '검은 마법사__하드',
            partySize: 1,
            isCleared: true,
            clearedAt: '2026-10-03T12:00:00.000Z',
            clearState: 'locked'
          }
        ],
        now,
        manual
      )

      expect(result.find((b) => b.bossKey === '스우__하드')).toMatchObject({
        clearedAt: null,
        clearState: 'pending'
      })
      // API가 처치로 확인한 월간 보스는 기록된 처치 시각(지난주)대로 잠금 유지
      expect(result.find((b) => b.bossKey === '검은 마법사__하드')).toMatchObject({
        clearedAt: '2026-10-03T12:00:00.000Z',
        clearState: 'locked'
      })
    })

    it('API가 미처치여도 월간 수동 잠금(수익 제외)은 유지하고, 수동 월간 처치는 되돌린다', () => {
      const result = mapSchedulerBossesToEntries(
        [
          { ...monthlyOnlyResponse[0], complete_flag: 'false' },
          { ...monthlyOnlyResponse[1], registration_flag: 'true' }
        ],
        [
          {
            bossKey: '검은 마법사__하드',
            partySize: 1,
            isCleared: true,
            clearedAt: null,
            clearState: 'locked',
            manualLockMonth: '2026-10'
          },
          cleared('검은 마법사__익스트림', '2026-10-03T12:00:00.000Z')
        ],
        now,
        manual
      )

      expect(result[0]).toMatchObject({ clearState: 'locked', manualLockMonth: '2026-10' })
      expect(result[1]).toMatchObject({
        bossKey: '검은 마법사__익스트림',
        clearedAt: null,
        clearState: 'pending'
      })
    })

    it('일간 보스는 오늘 처치만 API로 확인하고 지난 날짜 기록은 둔다', () => {
      const result = mapSchedulerBossesToEntries(
        [
          {
            content_name: '자쿰',
            difficulty: 'normal',
            cycle: 'bossDaily',
            list_order_no: 1,
            registration_flag: 'true',
            complete_flag: 'false'
          }
        ],
        [
          {
            bossKey: '자쿰__노멀',
            partySize: 1,
            isCleared: true,
            clearedAt: '2026-10-10T01:00:00.000Z',
            clearState: 'cleared',
            weeklyDailyClearedDates: ['2026-10-09', '2026-10-10']
          }
        ],
        now,
        manual
      )

      expect(result[0]).toMatchObject({
        isCleared: false,
        clearState: 'pending',
        weeklyDailyClearedDates: ['2026-10-09']
      })
    })
  })

  describe('시즌 보스(메이린·카이) 1종 유지 및 1인 고정', () => {
    it('스케줄러에 시즌 보스가 2개 등록돼도 1종만 유지하고(처치 우선·미처치면 앞선 항목) 1인으로 고정한다', () => {
      const bothPending = mapSchedulerBossesToEntries(
        [
          {
            ...weeklyBoss('시즌 보스 메이린', { registered: true, complete: false }),
            list_order_no: 1
          },
          {
            ...weeklyBoss('시즌 보스 카이', { registered: true, complete: false }),
            list_order_no: 2
          }
        ],
        [cleared('시즌 보스__하드', lastWeekClear)],
        now
      )
      expect(bothPending.map((b) => b.bossKey)).toEqual(['메이린__하드'])
      expect(bothPending[0].partySize).toBe(1)

      const secondCleared = mapSchedulerBossesToEntries(
        [
          {
            ...weeklyBoss('시즌 보스 메이린', { registered: true, complete: false }),
            list_order_no: 1
          },
          {
            ...weeklyBoss('시즌 보스 카이', { registered: true, complete: true }),
            list_order_no: 2
          }
        ],
        [],
        now
      )
      expect(secondCleared.map((b) => b.bossKey)).toEqual(['카이__하드'])
      expect(secondCleared[0]).toMatchObject({ clearState: 'cleared', partySize: 1 })
    })

    it('이번 주 처치한 기존 시즌 보스가 있으면 새로 등록된 미처치 시즌 보스 대신 처치 보스 1종만 남긴다', () => {
      const result = mapSchedulerBossesToEntries(
        [weeklyBoss('시즌 보스 메이린', { registered: true, complete: false })],
        [cleared('카이__하드', thisWeekClear)],
        now
      )
      expect(result.map((b) => b.bossKey)).toEqual(['카이__하드'])
      expect(result[0]).toMatchObject({
        clearState: 'cleared',
        clearedAt: thisWeekClear,
        partySize: 1
      })
    })
  })
})

describe('지난 주기의 처치 시각이 남은 보스', () => {
  it('새로 잡으면 남아 있던 시각이 아니라 지금 시각으로 처치를 남긴다', () => {
    const daily = ALL_BOSSES.find((boss) => boss.resetType === 'daily')!
    const now = '2026-09-30T11:00:00.000Z'
    const [entry] = mapSchedulerBossesToEntries(
      [
        {
          content_name: daily.name,
          difficulty: daily.difficulty,
          cycle: 'bossDaily',
          list_order_no: 1,
          registration_flag: 'true',
          complete_flag: 'true'
        }
      ],
      [
        {
          bossKey: bossKey(daily.name, daily.difficulty),
          partySize: 1,
          isCleared: false,
          // 자정을 넘겨 온 응답이 남긴 어제(KST) 시각
          clearedAt: '2026-09-29T14:59:50.000Z',
          clearState: 'pending',
          weeklyDailyClearedDates: ['2026-09-29']
        }
      ],
      now
    )
    expect(entry).toMatchObject({
      isCleared: true,
      clearedAt: now,
      clearState: 'cleared',
      weeklyDailyClearedDates: ['2026-09-29', '2026-09-30']
    })
  })
})
