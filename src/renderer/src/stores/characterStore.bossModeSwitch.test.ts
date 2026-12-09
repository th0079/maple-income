import { resetFakeWindow, setVirtualNow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  Character,
  CharacterBossEntry,
  ResetTimestamps,
  SchedulerCharacterStateResponse
} from '@shared/types'
import { getCurrentWeekKey } from '../utils/resetTracker'
import { useCharacterStore } from './characterStore'

// 2026-10-08(목) 01:30 KST, 주간 초기화 직후
const NOW = '2026-10-07T16:30:00.000Z'
// 이번 달 지난주(10-05)에 잡아 지난주 결산에 이미 들어간 검은 마법사
const LAST_WEEK_CLEAR = '2026-10-05T08:52:38.823Z'

const suu: CharacterBossEntry = {
  bossKey: '스우__하드',
  partySize: 1,
  isCleared: false,
  clearedAt: null,
  clearState: 'pending'
}

// 실제 API 응답(2026-10-08): 캐시샵 입장 전이라 월간 보스만 온다
const monthlyOnlyResponse: SchedulerCharacterStateResponse = {
  date: '2026-10-08T00:00+09:00',
  character_name: '히어로',
  world_name: '스카니아',
  character_level: 285,
  character_class: '히어로',
  weekly_boss_clear_count: 0,
  weekly_boss_clear_limit_count: 0,
  boss_contents: [
    {
      content_name: '검은 마법사',
      difficulty: 'hard',
      cycle: 'bossMonthly',
      list_order_no: 52,
      registration_flag: 'true',
      complete_flag: 'true'
    }
  ]
}

function autoCharacter(): Character {
  return {
    id: 'char-1',
    name: '히어로',
    ocid: 'ocid-1',
    worldName: '스카니아',
    className: '히어로',
    level: 285,
    avatarUrl: null,
    guildName: null,
    bossMode: 'auto',
    bosses: [
      { ...suu },
      {
        bossKey: '검은 마법사__하드',
        partySize: 1,
        isCleared: true,
        clearedAt: LAST_WEEK_CLEAR,
        clearState: 'locked'
      }
    ],
    // 자동으로 바꾸던 때(검은 마법사를 잡기 전)의 수동 목록
    manualBossBackup: {
      weekKey: getCurrentWeekKey(),
      savedAt: '2026-10-07T15:00:00.353Z',
      bosses: [
        { ...suu },
        {
          bossKey: '검은 마법사__하드',
          partySize: 1,
          isCleared: false,
          clearedAt: null,
          clearState: 'pending',
          manualLockMonth: '2026-09'
        }
      ]
    }
  }
}

function findBoss(bossKey: string): CharacterBossEntry | undefined {
  return useCharacterStore
    .getState()
    .characters[0].bosses.find((entry) => entry.bossKey === bossKey)
}

function blackMage(): CharacterBossEntry | undefined {
  return findBoss('검은 마법사__하드')
}

async function reloadWith(character: Character): Promise<void> {
  stubApi('getCharacters', () => [character])
  useCharacterStore.setState({ characters: [], loaded: false })
  await useCharacterStore.getState().load()
}

beforeEach(async () => {
  resetFakeWindow()
  setVirtualNow(NOW)
  useCharacterStore.setState({ characters: [], loaded: false })
  const timestamps: ResetTimestamps = {
    lastDailyReset: NOW,
    lastWeeklyReset: NOW,
    lastMonthlyReset: NOW
  }
  stubApi('getResetTimestamps', () => timestamps)
  stubApi('getCharacters', () => [autoCharacter()])
  stubApi('setCharacters', () => ({ applied: true }))
  stubApi('getSchedulerCharacterState', () => monthlyOnlyResponse)
  await useCharacterStore.getState().load()
})

describe('보스 추적 모드 전환 시 월간 보스 잠금 유지', () => {
  it('자동 → 수동 복원 때 이번 달 처치 기록을 오래된 백업으로 덮어쓰지 않는다', async () => {
    await useCharacterStore.getState().setBossTrackingMode('char-1', 'manual')

    expect(blackMage()).toMatchObject({ clearState: 'locked', clearedAt: LAST_WEEK_CLEAR })
  })

  it('자동 → 수동 → 자동으로 돌아와도 스케줄러 처치 표시가 잠금을 이번 주 처치로 바꾸지 않는다', async () => {
    const { setBossTrackingMode } = useCharacterStore.getState()
    await setBossTrackingMode('char-1', 'manual')
    await setBossTrackingMode('char-1', 'auto')

    expect(blackMage()).toMatchObject({ clearState: 'locked', clearedAt: LAST_WEEK_CLEAR })
    expect(useCharacterStore.getState().characters[0].bosses.map((entry) => entry.bossKey)).toEqual(
      ['스우__하드', '검은 마법사__하드']
    )
  })

  it('수동 잠금은 모드를 오가도 유지된다', async () => {
    const character = autoCharacter()
    character.bosses[1] = {
      bossKey: '검은 마법사__하드',
      partySize: 1,
      isCleared: true,
      clearedAt: null,
      clearState: 'locked',
      manualLockMonth: '2026-10'
    }
    await reloadWith(character)

    const { setBossTrackingMode } = useCharacterStore.getState()
    await setBossTrackingMode('char-1', 'manual')
    expect(blackMage()).toMatchObject({ clearState: 'locked', manualLockMonth: '2026-10' })
    await setBossTrackingMode('char-1', 'auto')
    expect(blackMage()).toMatchObject({
      clearState: 'locked',
      clearedAt: null,
      manualLockMonth: '2026-10'
    })
  })
})

describe('보스 추적 모드 전환 시 이번 주 처치 유지', () => {
  // 2026-10-08(목) 01:00 KST — NOW와 같은 주
  const THIS_WEEK_CLEAR = '2026-10-07T16:00:00.000Z'

  it('자동 → 수동 복원 때 자동 모드에서 쌓인 이번 주 처치를 이어받는다', async () => {
    const character = autoCharacter()
    character.bosses[0] = {
      ...suu,
      isCleared: true,
      clearedAt: THIS_WEEK_CLEAR,
      clearState: 'cleared'
    }
    await reloadWith(character)

    await useCharacterStore.getState().setBossTrackingMode('char-1', 'manual')

    expect(findBoss('스우__하드')).toMatchObject({
      isCleared: true,
      clearedAt: THIS_WEEK_CLEAR,
      clearState: 'cleared'
    })
  })

  it('지난주 백업을 복원할 때도 주간 리셋 뒤에 이번 주 처치를 얹는다', async () => {
    const character = autoCharacter()
    character.bosses[0] = {
      ...suu,
      isCleared: true,
      clearedAt: THIS_WEEK_CLEAR,
      clearState: 'cleared'
    }
    character.manualBossBackup = {
      weekKey: '2026-10-01',
      savedAt: '2026-10-02T00:00:00.000Z',
      bosses: [
        {
          ...suu,
          partySize: 3,
          isCleared: true,
          clearedAt: '2026-10-05T10:00:00.000Z',
          clearState: 'cleared'
        }
      ]
    }
    await reloadWith(character)

    await useCharacterStore.getState().setBossTrackingMode('char-1', 'manual')

    // 목록·파티 인원은 백업, 처치 기록은 지금의 이번 주 처치
    expect(useCharacterStore.getState().characters[0].bosses).toHaveLength(1)
    expect(findBoss('스우__하드')).toMatchObject({
      partySize: 3,
      clearedAt: THIS_WEEK_CLEAR,
      clearState: 'cleared'
    })
  })
})

describe('수동 → 자동 전환 시 API가 확인한 처치만 인정', () => {
  // 2026-10-08(목) 01:00 KST — NOW와 같은 주
  const THIS_WEEK_CLEAR = '2026-10-07T16:00:00.000Z'

  // 수동 모드에서 스우를 처치로 체크했고, 검은 마법사는 수동 잠금(수익 제외)을 건 캐릭터
  async function loadManualCharacter(): Promise<void> {
    const character = autoCharacter()
    character.bossMode = 'manual'
    character.manualBossBackup = null
    character.bosses = [
      { ...suu, isCleared: true, clearedAt: THIS_WEEK_CLEAR, clearState: 'cleared' },
      {
        bossKey: '검은 마법사__하드',
        partySize: 1,
        isCleared: true,
        clearedAt: null,
        clearState: 'locked',
        manualLockMonth: '2026-10'
      }
    ]
    await reloadWith(character)
  }

  function respondSuu(complete: boolean): void {
    stubApi('getSchedulerCharacterState', () => ({
      ...monthlyOnlyResponse,
      weekly_boss_clear_limit_count: 12,
      boss_contents: [
        {
          content_name: '스우',
          difficulty: 'hard',
          cycle: 'bossWeekly',
          list_order_no: 30,
          registration_flag: 'true',
          complete_flag: String(complete)
        },
        { ...monthlyOnlyResponse.boss_contents[0], complete_flag: 'false' }
      ]
    }))
  }

  it('API가 미처치면 수동으로 체크한 처치를 인정하지 않는다 (수동 잠금은 유지)', async () => {
    await loadManualCharacter()
    respondSuu(false)

    await useCharacterStore.getState().setBossTrackingMode('char-1', 'auto')

    expect(useCharacterStore.getState().characters[0].bossMode).toBe('auto')
    expect(findBoss('스우__하드')).toMatchObject({
      isCleared: false,
      clearedAt: null,
      clearState: 'pending'
    })
    expect(blackMage()).toMatchObject({ clearState: 'locked', manualLockMonth: '2026-10' })
    // 수동 처치는 백업에 남아 수동으로 돌아가면 복원된다
    await useCharacterStore.getState().setBossTrackingMode('char-1', 'manual')
    expect(findBoss('스우__하드')).toMatchObject({ clearedAt: THIS_WEEK_CLEAR })
  })

  it('API가 처치로 확인하면 수동 처치 시각을 그대로 인정한다', async () => {
    await loadManualCharacter()
    respondSuu(true)

    await useCharacterStore.getState().setBossTrackingMode('char-1', 'auto')

    expect(findBoss('스우__하드')).toMatchObject({
      clearedAt: THIS_WEEK_CLEAR,
      clearState: 'cleared'
    })
  })

  it.each([
    ['데이터 없음', () => null],
    [
      '조회 오류',
      () => {
        throw new Error('네트워크 오류')
      }
    ]
  ])(
    '스케줄러를 불러오지 못하면(%s) 자동 모드로 바꾸지 않고 수동 기록을 그대로 둔다',
    async (_label, respond) => {
      await loadManualCharacter()
      stubApi('getSchedulerCharacterState', respond)

      const result = await useCharacterStore.getState().setBossTrackingMode('char-1', 'auto')

      expect(result.success).toBe(false)
      expect(result.error).toBeTruthy()
      const character = useCharacterStore.getState().characters[0]
      expect(character.bossMode).toBe('manual')
      expect(character.manualBossBackup).toBeNull()
      expect(findBoss('스우__하드')).toMatchObject({
        clearedAt: THIS_WEEK_CLEAR,
        clearState: 'cleared'
      })
    }
  )

  it('미마이그레이션 수동 백업(시즌 보스__하드)을 가진 자동 모드 캐릭터를 수동으로 전환해도 이번 주 메이린 처치를 유지한다', async () => {
    const legacyBackupChar: Character = {
      ...autoCharacter(),
      bosses: [
        { ...suu },
        {
          bossKey: '메이린__하드',
          partySize: 1,
          isCleared: true,
          clearedAt: THIS_WEEK_CLEAR,
          clearState: 'cleared'
        }
      ],
      manualBossBackup: {
        weekKey: getCurrentWeekKey(),
        savedAt: '2026-10-07T15:00:00.353Z',
        bosses: [
          { ...suu },
          {
            bossKey: '시즌 보스__하드',
            partySize: 3,
            isCleared: false,
            clearedAt: null,
            clearState: 'pending'
          }
        ]
      }
    }

    await reloadWith(legacyBackupChar)
    expect(useCharacterStore.getState().characters[0].manualBossBackup?.bosses[1]).toMatchObject({
      bossKey: '메이린__하드',
      partySize: 1
    })

    // load()를 거치지 않은 미마이그레이션 백업이 직접 남아 있는 경우에도 복구 시 처치를 유지해야 한다
    useCharacterStore.setState({ characters: [legacyBackupChar], loaded: true })
    await useCharacterStore.getState().setBossTrackingMode('char-1', 'manual')

    expect(findBoss('메이린__하드')).toMatchObject({
      partySize: 1,
      isCleared: true,
      clearedAt: THIS_WEEK_CLEAR,
      clearState: 'cleared'
    })
  })
})
