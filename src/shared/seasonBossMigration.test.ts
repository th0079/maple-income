import { describe, expect, it } from 'vitest'
import {
  createEmptyNotesData,
  type BossPreset,
  type Character,
  type CharacterBossEntry,
  type NotesData,
  type WeeklyIncomeRecord
} from './types'
import {
  migrateCharacterBossEntries,
  migrateCharactersSeasonBoss,
  migrateIncomeHistorySeasonBoss,
  migrateNotesDataSeasonBoss,
  migratePresetsSeasonBoss,
  migrateSeasonBossKey,
  migrateSeasonBossName,
  migrateSeasonBossPricesSetting,
  migrateWeeklyRecordSeasonBoss
} from './seasonBossMigration'

function entry(key: string, overrides: Partial<CharacterBossEntry> = {}): CharacterBossEntry {
  return {
    bossKey: key,
    partySize: 1,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending',
    ...overrides
  }
}

function makeCharacter(
  bosses: CharacterBossEntry[],
  backupBosses?: CharacterBossEntry[]
): Character {
  return {
    id: 'c1',
    name: '테스트',
    ocid: null,
    worldName: '스카니아',
    className: '아델',
    level: 280,
    avatarUrl: null,
    guildName: null,
    bosses,
    ...(backupBosses && {
      manualBossBackup: {
        weekKey: '2026-11-26',
        savedAt: '2026-11-27T00:00:00.000Z',
        bosses: backupBosses
      }
    })
  }
}

describe('seasonBossMigration', () => {
  it('예전 단일 시즌 보스 이름·키를 메이린으로 변환하고 다른 보스는 그대로 둔다', () => {
    expect(migrateSeasonBossName('시즌 보스')).toBe('메이린')
    expect(migrateSeasonBossName('카이')).toBe('카이')
    expect(migrateSeasonBossKey('시즌 보스__노멀')).toBe('메이린__노멀')
    expect(migrateSeasonBossKey('시즌 보스__하드')).toBe('메이린__하드')
    expect(migrateSeasonBossKey('카이__하드')).toBe('카이__하드')
    expect(migrateSeasonBossKey('스우__하드')).toBe('스우__하드')
  })

  it('캐릭터 보스·수동 백업의 시즌 보스를 메이린으로 변환하고 1인 고정으로 맞춘다', () => {
    const characters = [
      makeCharacter(
        [
          entry('스우__하드', { partySize: 2 }),
          entry('시즌 보스__하드', {
            partySize: 3,
            isCleared: true,
            clearedAt: '2026-11-27T10:00:00.000Z',
            clearState: 'cleared'
          })
        ],
        [entry('시즌 보스__노멀', { partySize: 2 })]
      )
    ]

    const migrated = migrateCharactersSeasonBoss(characters)
    expect(migrated).not.toBe(characters)
    expect(migrated[0].bosses).toEqual([
      entry('스우__하드', { partySize: 2 }),
      entry('메이린__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-11-27T10:00:00.000Z',
        clearState: 'cleared'
      })
    ])
    expect(migrated[0].manualBossBackup?.bosses).toEqual([entry('메이린__노멀', { partySize: 1 })])

    // 다시 실행하면 바뀔 것이 없어 같은 참조를 돌려준다 (멱등성)
    expect(migrateCharactersSeasonBoss(migrated)).toBe(migrated)
  })

  it('이미 메이린이 있는 목록에 예전 시즌 보스가 겹치면 처치 기록이 있는 쪽을 남긴다', () => {
    const entries = [
      entry('메이린__하드', { partySize: 1, isCleared: false, clearState: 'pending' }),
      entry('시즌 보스__하드', {
        partySize: 2,
        isCleared: true,
        clearedAt: '2026-11-27T10:00:00.000Z',
        clearState: 'cleared'
      })
    ]
    const migrated = migrateCharacterBossEntries(entries)
    expect(migrated).toEqual([
      entry('메이린__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-11-27T10:00:00.000Z',
        clearState: 'cleared'
      })
    ])
  })

  it('서로 다른 시즌 보스·난이도가 2개 이상 섞여 있으면 1종만 남기고 처치 기록을 우선한다', () => {
    const legacyPlusNew = migrateCharacterBossEntries([
      entry('시즌 보스__노멀', { partySize: 2, isCleared: false, clearState: 'pending' }),
      entry('메이린__하드', {
        partySize: 2,
        isCleared: true,
        clearedAt: '2026-11-27T10:00:00.000Z',
        clearState: 'cleared'
      })
    ])
    expect(legacyPlusNew).toEqual([
      entry('메이린__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-11-27T10:00:00.000Z',
        clearState: 'cleared'
      })
    ])

    const meilinPlusKai = migrateCharacterBossEntries([
      entry('메이린__노멀', { partySize: 1, isCleared: false, clearState: 'pending' }),
      entry('카이__하드', {
        partySize: 3,
        isCleared: true,
        clearedAt: '2026-11-27T12:00:00.000Z',
        clearState: 'cleared'
      })
    ])
    expect(meilinPlusKai).toEqual([
      entry('카이__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-11-27T12:00:00.000Z',
        clearState: 'cleared'
      })
    ])

    // 둘 다 처치 완료면 더 최근 처치 시각을 남긴다
    const bothCleared = migrateCharacterBossEntries([
      entry('메이린__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-11-27T09:00:00.000Z',
        clearState: 'cleared'
      }),
      entry('카이__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: '2026-11-27T11:00:00.000Z',
        clearState: 'cleared'
      })
    ])
    expect(bothCleared.map((e) => e.bossKey)).toEqual(['카이__하드'])
  })

  it('프리셋의 시즌 보스는 1종·1인으로 정리하고, 바뀐 게 없으면 원본 참조를 유지한다', () => {
    const presets: BossPreset[] = [
      {
        id: 'p1',
        name: '프리셋1',
        createdAt: '2026-11-27T00:00:00.000Z',
        bosses: [entry('시즌 보스__노멀', { partySize: 2 }), entry('카이__하드', { partySize: 3 })]
      },
      {
        id: 'p2',
        name: '프리셋2',
        createdAt: '2026-11-27T00:00:00.000Z',
        bosses: [entry('카이__하드', { partySize: 3 })]
      }
    ]
    const migrated = migratePresetsSeasonBoss(presets)
    expect(migrated[0].bosses).toEqual([entry('메이린__노멀', { partySize: 1 })])
    expect(migrated[1].bosses).toEqual([entry('카이__하드', { partySize: 1 })])
    expect(migratePresetsSeasonBoss(migrated)).toBe(migrated)
  })

  it('주간 결산 기록의 시즌 보스 키만 메이린으로 바꾸고 과거 수익·인원은 유지한다', () => {
    const history: WeeklyIncomeRecord[] = [
      {
        id: 'w1',
        weekKey: '2026-11-19',
        weekEnd: '2026-11-25',
        crystalIncome: 500_000_000,
        dropIncome: 0,
        characterIncomes: [],
        bossIncomes: [
          {
            characterId: 'c1',
            characterName: '테스트',
            bossKey: '시즌 보스__하드',
            resetType: 'seasonal',
            clearedAt: '2026-11-20T10:00:00.000Z',
            income: 500_000_000,
            partySize: 2
          }
        ]
      }
    ]

    const { history: migrated, changedWeekKeys } = migrateIncomeHistorySeasonBoss(history)
    expect(changedWeekKeys).toEqual(['2026-11-19'])
    expect(migrated[0].bossIncomes?.[0]).toMatchObject({
      bossKey: '메이린__하드',
      income: 500_000_000,
      partySize: 2
    })
    expect(migrateWeeklyRecordSeasonBoss(migrated[0])).toBe(migrated[0])
    expect(migrateIncomeHistorySeasonBoss(migrated).changedWeekKeys).toEqual([])
  })

  it('노트(클리어 타임·보스 파티)의 예전 시즌 보스를 메이린으로 변환한다', () => {
    const notes: NotesData = {
      ...createEmptyNotesData(),
      bossClearTimes: [
        {
          id: 'ct1',
          characterId: 'c1',
          characterName: '테스트',
          bossKey: '시즌 보스__하드',
          bossName: '시즌 보스',
          difficulty: '하드',
          clearTimeSeconds: 300,
          clearedDate: '2026-11-27',
          createdAt: '2026-11-27T00:00:00.000Z',
          updatedAt: '2026-11-27T00:00:00.000Z'
        }
      ],
      bossParties: [
        {
          id: 'bp1',
          title: '시즌 파티',
          bossKey: '시즌 보스__노멀',
          bossName: '시즌 보스',
          difficulty: '노멀',
          bosses: [
            { bossKey: '시즌 보스__노멀', bossName: '시즌 보스', difficulty: '노멀' },
            { bossKey: '스우__하드', bossName: '스우', difficulty: '하드' }
          ],
          members: [],
          createdAt: '2026-11-27T00:00:00.000Z',
          updatedAt: '2026-11-27T00:00:00.000Z'
        }
      ]
    }

    const migrated = migrateNotesDataSeasonBoss(notes)
    expect(migrated.bossClearTimes[0]).toMatchObject({
      bossKey: '메이린__하드',
      bossName: '메이린'
    })
    expect(migrated.bossParties[0]).toMatchObject({
      bossKey: '메이린__노멀',
      bossName: '메이린',
      bosses: [
        { bossKey: '메이린__노멀', bossName: '메이린', difficulty: '노멀' },
        { bossKey: '스우__하드', bossName: '스우', difficulty: '하드' }
      ]
    })
    expect(migrateNotesDataSeasonBoss(migrated)).toBe(migrated)
  })

  it('예전 단일 시즌 보스 가격 설정을 보스별 형식으로 변환하고 이미 변환된 설정은 그대로 둔다', () => {
    expect(migrateSeasonBossPricesSetting(undefined)).toBeUndefined()
    const legacy = { normal: 500_000_000, hard: 1_500_000_000 }
    const migrated = migrateSeasonBossPricesSetting(legacy)
    expect(migrated).toEqual({
      byBoss: {
        카이: { normal: 0, hard: 0, extreme: 0 },
        메이린: { normal: 500_000_000, hard: 1_500_000_000, extreme: 0 },
        힐데: { normal: 0, hard: 0, extreme: 0 }
      }
    })
    expect(migrateSeasonBossPricesSetting(migrated)).toBe(migrated)
  })
})
