import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyNotesData, type AppSettings, type BackupData } from '@shared/types'
import type { AppStateSnapshot } from './appRepository'

const mockState = vi.hoisted(() => ({
  currentSettings: { apiKey: 'live_local_key' } as AppSettings,
  replacedState: null as AppStateSnapshot | null,
  notifiedChannels: [] as string[]
}))

vi.mock('electron', () => ({
  app: { getVersion: () => '2.78.2' }
}))

vi.mock('../store', () => ({
  default: {
    getSettings: () => mockState.currentSettings,
    replaceAppState: (state: AppStateSnapshot) => {
      mockState.replacedState = state
    }
  }
}))

vi.mock('../ipc/storeNotifications', () => ({
  notifyStoreChanged: (channel: string) => {
    mockState.notifiedChannels.push(channel)
  }
}))

vi.mock('../lib/profiles', () => ({
  getUserProfile: () => ({ nickname: '기존닉', avatar: '' }),
  setUserProfileRecord: vi.fn()
}))

const { applySnapshotData } = await import('./snapshotData')

beforeEach(() => {
  mockState.currentSettings = {
    apiKey: 'live_local_key',
    userAvatar: 'data:image/webp;base64,LOCAL'
  }
  mockState.replacedState = null
  mockState.notifiedChannels = []
})

describe('applySnapshotData (구버전 시즌 보스 백업 복원)', () => {
  it('구버전 백업의 단일 시즌 보스 설정·캐릭터·프리셋·결산·노트를 모두 메이린(1인·1종)으로 변환해 복원한다', () => {
    const legacySnapshot: BackupData = {
      settings: {
        apiKey: '',
        seasonBossPrices: { normal: 400_000_000, hard: 1_200_000_000 }
      },
      characters: [
        {
          id: 'c1',
          name: '본캐',
          ocid: null,
          worldName: '스카니아',
          className: '아델',
          level: 280,
          avatarUrl: null,
          guildName: null,
          bosses: [
            {
              bossKey: '시즌 보스__하드',
              partySize: 4,
              isCleared: true,
              clearedAt: '2026-11-27T10:00:00.000Z',
              clearState: 'cleared'
            }
          ],
          manualBossBackup: {
            weekKey: '2026-11-26',
            savedAt: '2026-11-26T00:00:00.000Z',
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
      ],
      resetTimestamps: {
        lastDailyReset: '2026-11-27T00:00:00.000Z',
        lastWeeklyReset: '2026-11-26T00:00:00.000Z',
        lastMonthlyReset: '2026-11-01T00:00:00.000Z'
      },
      dropItems: [],
      dropRecords: [],
      incomeHistory: [
        {
          id: 'w1',
          weekKey: '2026-11-19',
          weekEnd: '2026-11-25',
          crystalIncome: 1_200_000_000,
          dropIncome: 0,
          characterIncomes: [],
          bossIncomes: [
            {
              characterId: 'c1',
              characterName: '본캐',
              bossKey: '시즌 보스__하드',
              resetType: 'seasonal',
              clearedAt: '2026-11-20T10:00:00.000Z',
              income: 1_200_000_000,
              partySize: 1
            }
          ]
        }
      ],
      pendingWeeklyResetRecord: {
        id: 'w2',
        weekKey: '2026-11-26',
        weekEnd: '2026-12-02',
        crystalIncome: 400_000_000,
        dropIncome: 0,
        characterIncomes: [],
        bossIncomes: [
          {
            characterId: 'c1',
            characterName: '본캐',
            bossKey: '시즌 보스__노멀',
            resetType: 'seasonal',
            clearedAt: '2026-11-27T10:00:00.000Z',
            income: 400_000_000,
            partySize: 1
          }
        ]
      },
      bossPresets: [
        {
          id: 'p1',
          name: '저장 프리셋',
          createdAt: '2026-11-20T00:00:00.000Z',
          bosses: [
            {
              bossKey: '시즌 보스__하드',
              partySize: 3,
              isCleared: false,
              clearedAt: null,
              clearState: 'pending'
            },
            {
              bossKey: '카이__노멀',
              partySize: 2,
              isCleared: false,
              clearedAt: null,
              clearState: 'pending'
            }
          ]
        }
      ],
      ledgerEntries: [],
      characterProgressHistory: [],
      potionSessionEntries: [],
      dropStorage: [],
      notesData: {
        ...createEmptyNotesData(),
        bossClearTimes: [
          {
            id: 'ct1',
            characterId: 'c1',
            characterName: '본캐',
            bossKey: '시즌 보스__하드',
            bossName: '시즌 보스',
            difficulty: '하드',
            clearTimeSeconds: 180,
            clearedDate: '2026-11-27',
            createdAt: '2026-11-27T10:00:00.000Z',
            updatedAt: '2026-11-27T10:00:00.000Z'
          }
        ],
        bossParties: [
          {
            id: 'bp1',
            title: '시즌 파티',
            bossKey: '시즌 보스__노멀',
            bossName: '시즌 보스',
            difficulty: '노멀',
            bosses: [{ bossKey: '시즌 보스__노멀', bossName: '시즌 보스', difficulty: '노멀' }],
            members: [],
            createdAt: '2026-11-27T10:00:00.000Z',
            updatedAt: '2026-11-27T10:00:00.000Z'
          }
        ]
      }
    }

    applySnapshotData(legacySnapshot)

    const replaced = mockState.replacedState!
    expect(replaced).not.toBeNull()
    expect(replaced.settings.apiKey).toBe('live_local_key')
    expect(replaced.settings.seasonBossPrices).toEqual({
      byBoss: {
        카이: { normal: 0, hard: 0, extreme: 0 },
        메이린: { normal: 400_000_000, hard: 1_200_000_000, extreme: 0 },
        힐데: { normal: 0, hard: 0, extreme: 0 }
      }
    })
    expect(replaced.characters[0].bosses).toEqual([
      expect.objectContaining({ bossKey: '메이린__하드', partySize: 1, clearState: 'cleared' })
    ])
    expect(replaced.characters[0].manualBossBackup?.bosses).toEqual([
      expect.objectContaining({ bossKey: '메이린__노멀', partySize: 1 })
    ])
    expect(replaced.bossPresets[0].bosses).toEqual([
      expect.objectContaining({ bossKey: '메이린__하드', partySize: 1 })
    ])
    expect(replaced.incomeHistory[0].bossIncomes?.[0].bossKey).toBe('메이린__하드')
    expect(replaced.pendingWeeklyResetRecord?.bossIncomes?.[0].bossKey).toBe('메이린__노멀')
    expect(replaced.notesData.bossClearTimes[0]).toMatchObject({
      bossKey: '메이린__하드',
      bossName: '메이린'
    })
    expect(replaced.notesData.bossParties[0]).toMatchObject({
      bossKey: '메이린__노멀',
      bossName: '메이린',
      bosses: [{ bossKey: '메이린__노멀', bossName: '메이린', difficulty: '노멀' }]
    })
    expect(mockState.notifiedChannels).toEqual(['store:replace-app-state'])
  })
})
