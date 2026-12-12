import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createEmptyNotesData,
  type AppSettings,
  type BossPreset,
  type Character,
  type LedgerEntry,
  type NotesData,
  type WeeklyIncomeRecord
} from '@shared/types'

const MANUAL_LOCK = '2026-09-30T15:00:00.000Z#locked'

const mockState = vi.hoisted(() => ({
  settings: { apiKey: '' } as AppSettings,
  characters: [] as Character[],
  presets: [] as BossPreset[],
  incomeHistory: [] as WeeklyIncomeRecord[],
  pendingWeeklyResetRecord: null as WeeklyIncomeRecord | null,
  notesData: null as unknown as NotesData,
  ledgerEntries: [] as LedgerEntry[],
  writes: [] as string[],
  backupCount: 0
}))

vi.mock('../store', () => ({
  default: {
    getSettings: () => mockState.settings,
    patchSettings: (partial: Partial<AppSettings>) => {
      mockState.writes.push('patchSettings')
      mockState.settings = { ...mockState.settings, ...partial }
      return mockState.settings
    },
    getCharacters: () => mockState.characters,
    setCharacters: (characters: Character[]) => {
      mockState.writes.push('setCharacters')
      mockState.characters = characters
    },
    getBossPresets: () => mockState.presets,
    setBossPresets: (presets: BossPreset[]) => {
      mockState.writes.push('setBossPresets')
      mockState.presets = presets
    },
    getIncomeHistory: () => mockState.incomeHistory,
    setIncomeHistory: (history: WeeklyIncomeRecord[]) => {
      mockState.writes.push('setIncomeHistory')
      mockState.incomeHistory = history
    },
    getPendingWeeklyResetRecord: () => mockState.pendingWeeklyResetRecord,
    setPendingWeeklyResetRecord: (record: WeeklyIncomeRecord | null) => {
      mockState.writes.push('setPendingWeeklyResetRecord')
      mockState.pendingWeeklyResetRecord = record
    },
    getNotesData: () => mockState.notesData,
    setNotesData: (notesData: NotesData) => {
      mockState.writes.push('setNotesData')
      mockState.notesData = notesData
    },
    getLedgerEntries: () => mockState.ledgerEntries,
    setLedgerEntries: (entries: LedgerEntry[]) => {
      mockState.writes.push('setLedgerEntries')
      mockState.ledgerEntries = entries
    }
  }
}))

vi.mock('./autoBackup', () => ({
  writeAutoBackup: () => {
    mockState.backupCount += 1
    return '/tmp/auto-migration.json'
  }
}))

vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))

const { runStartupMigrations } = await import('./startupMigrations')

beforeEach(() => {
  mockState.settings = { apiKey: '' }
  mockState.characters = []
  mockState.presets = []
  mockState.incomeHistory = []
  mockState.pendingWeeklyResetRecord = null
  mockState.notesData = createEmptyNotesData()
  mockState.ledgerEntries = []
  mockState.writes = []
  mockState.backupCount = 0
})

describe('runStartupMigrations (시즌 보스 + 기존 마이그레이션 합성)', () => {
  it('같은 저장 키의 복수 마이그레이션을 합성해 키마다 한 번만 쓰고, 자동 백업 1회 후 재실행은 멱등하다', () => {
    mockState.settings = {
      apiKey: 'secret',
      seasonBossPrices: { normal: 500_000_000, hard: 1_500_000_000 }
    }
    mockState.characters = [
      {
        id: 'c1',
        name: '본캐',
        ocid: null,
        worldName: '스카니아',
        className: '아델',
        level: 285,
        avatarUrl: null,
        guildName: null,
        bosses: [
          {
            bossKey: '검은 마법사__하드',
            partySize: 1,
            isCleared: true,
            clearedAt: MANUAL_LOCK,
            clearState: 'locked'
          },
          {
            bossKey: '시즌 보스__하드',
            partySize: 3,
            isCleared: true,
            clearedAt: '2026-10-03T12:00:00.000Z',
            clearState: 'cleared'
          }
        ],
        manualBossBackup: {
          weekKey: '2026-10-01',
          savedAt: '2026-10-02T00:00:00.000Z',
          bosses: [
            {
              bossKey: '시즌 보스__노멀',
              partySize: 2,
              isCleared: false,
              clearedAt: null,
              clearState: 'pending'
            }
          ]
        }
      }
    ]
    mockState.presets = [
      {
        id: 'p1',
        name: '기본',
        createdAt: '2026-10-01T00:00:00.000Z',
        bosses: [
          {
            bossKey: '검은 마법사__하드',
            partySize: 1,
            isCleared: true,
            clearedAt: MANUAL_LOCK,
            clearState: 'locked'
          },
          {
            bossKey: '시즌 보스__노멀',
            partySize: 2,
            isCleared: false,
            clearedAt: null,
            clearState: 'pending'
          },
          {
            bossKey: '카이__하드',
            partySize: 2,
            isCleared: false,
            clearedAt: null,
            clearState: 'pending'
          }
        ]
      }
    ]
    mockState.incomeHistory = [
      {
        id: 'w1',
        weekKey: '2026-10-01',
        weekEnd: '2026-10-07',
        crystalIncome: 765_000_000,
        weeklyBossIncome: 300_000_000,
        monthlyBossIncome: 465_000_000,
        dropIncome: 0,
        characterIncomes: [
          {
            characterId: 'c1',
            characterName: '본캐',
            crystalIncome: 765_000_000,
            weeklyBossIncome: 300_000_000,
            monthlyBossIncome: 465_000_000
          }
        ],
        bossIncomes: [
          {
            characterId: 'c1',
            characterName: '본캐',
            bossKey: '검은 마법사__하드',
            resetType: 'monthly',
            clearedAt: MANUAL_LOCK,
            income: 465_000_000,
            partySize: 1
          },
          {
            characterId: 'c1',
            characterName: '본캐',
            bossKey: '시즌 보스__하드',
            resetType: 'seasonal',
            clearedAt: '2026-10-03T12:00:00.000Z',
            income: 300_000_000,
            partySize: 1
          }
        ]
      }
    ]
    mockState.pendingWeeklyResetRecord = {
      id: 'w2',
      weekKey: '2026-10-08',
      weekEnd: '2026-10-14',
      crystalIncome: 300_000_000,
      dropIncome: 0,
      characterIncomes: [],
      bossIncomes: [
        {
          characterId: 'c1',
          characterName: '본캐',
          bossKey: '시즌 보스__하드',
          resetType: 'seasonal',
          clearedAt: '2026-10-09T12:00:00.000Z',
          income: 300_000_000,
          partySize: 1
        }
      ]
    }
    mockState.notesData = {
      ...createEmptyNotesData(),
      bossClearTimes: [
        {
          id: 'ct1',
          characterId: 'c1',
          characterName: '본캐',
          bossKey: '시즌 보스__하드',
          bossName: '시즌 보스',
          difficulty: '하드',
          clearTimeSeconds: 240,
          clearedDate: '2026-10-03',
          createdAt: '2026-10-03T12:00:00.000Z',
          updatedAt: '2026-10-03T12:00:00.000Z'
        }
      ]
    }

    runStartupMigrations()

    // 자동 백업은 1회, 저장 키마다 중복 덮어쓰기 없이 1회씩만 기록
    expect(mockState.backupCount).toBe(1)
    expect(mockState.writes).toEqual([
      'setIncomeHistory',
      'setPendingWeeklyResetRecord',
      'setCharacters',
      'setBossPresets',
      'setNotesData',
      'patchSettings'
    ])

    // 캐릭터: 월간 #locked 변환과 시즌 보스 변환이 모두 보존된다
    expect(mockState.characters[0].bosses[0]).toMatchObject({
      bossKey: '검은 마법사__하드',
      clearedAt: null,
      manualLockMonth: '2026-10',
      clearState: 'locked'
    })
    expect(mockState.characters[0].bosses[1]).toMatchObject({
      bossKey: '메이린__하드',
      partySize: 1,
      clearState: 'cleared'
    })
    expect(mockState.characters[0].manualBossBackup?.bosses).toEqual([
      expect.objectContaining({ bossKey: '메이린__노멀', partySize: 1 })
    ])

    // 프리셋: 월간 잠금 변환 + 시즌 보스 1종·1인 정리
    expect(mockState.presets[0].bosses).toHaveLength(2)
    expect(mockState.presets[0].bosses[0]).toMatchObject({
      bossKey: '검은 마법사__하드',
      manualLockMonth: '2026-10'
    })
    expect(mockState.presets[0].bosses[1]).toMatchObject({
      bossKey: '메이린__노멀',
      partySize: 1
    })

    // 결산 이력: 수동 잠금 월간 수익 제거 + 시즌 보스 키 변환 모두 반영
    expect(mockState.incomeHistory[0].crystalIncome).toBe(300_000_000)
    expect(mockState.incomeHistory[0].bossIncomes?.map((b) => b.bossKey)).toEqual(['메이린__하드'])
    expect(mockState.pendingWeeklyResetRecord?.bossIncomes?.[0].bossKey).toBe('메이린__하드')

    // 노트 & 시즌 가격 설정
    expect(mockState.notesData.bossClearTimes[0]).toMatchObject({
      bossKey: '메이린__하드',
      bossName: '메이린'
    })
    expect(mockState.settings.seasonBossPrices).toEqual({
      byBoss: {
        카이: { normal: 0, hard: 0, extreme: 0 },
        메이린: { normal: 500_000_000, hard: 1_500_000_000, extreme: 0 },
        힐데: { normal: 0, hard: 0, extreme: 0 }
      }
    })

    // 재실행 시 바꿀 것이 없어 백업·쓰기 모두 0회 (멱등성)
    mockState.writes = []
    runStartupMigrations()
    expect(mockState.backupCount).toBe(1)
    expect(mockState.writes).toEqual([])
  })
})
