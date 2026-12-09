import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CharacterProgressSnapshot } from '@shared/types'

const mockGetHistory = vi.fn<() => CharacterProgressSnapshot[]>()
const mockSetHistory = vi.fn<(history: CharacterProgressSnapshot[]) => void>()
const mockGetSettings = vi.fn(() => ({ apiKey: 'live_key' }))
const mockGetDated = vi.fn<(path: string, query: { ocid: string; date: string }) => unknown>()
const mockProfileId = vi.fn(() => 'default')

vi.mock('../store', () => ({
  default: {
    getCharacterProgressHistory: () => mockGetHistory(),
    setCharacterProgressHistory: (history: CharacterProgressSnapshot[]) => mockSetHistory(history),
    getSettings: () => mockGetSettings()
  }
}))
vi.mock('../ipc/storeNotifications', () => ({ notifyStoreChanged: vi.fn() }))
vi.mock('./logger', () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
}))
vi.mock('./nexonClient', () => ({
  getDatedCharacterResource: (path: string, query: { ocid: string; date: string }) =>
    Promise.resolve(mockGetDated(path, query))
}))
vi.mock('./profiles', () => ({ getActiveProfileId: () => mockProfileId() }))
vi.mock('./virtualTime', () => ({ isVirtualTimeActive: () => false }))

import {
  PROGRESS_REFRESH_MS,
  applyRefreshPatches,
  buildRefreshPatch,
  needsProgressRefresh,
  refreshStaleProgressSnapshots,
  selectSnapshotsToRefresh,
  snapshotKstDate
} from './progressRefresh'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-11-05T03:00:00.000Z')

function snapshot(overrides: Partial<CharacterProgressSnapshot> = {}): CharacterProgressSnapshot {
  return {
    id: 's1',
    characterId: 'c1',
    characterName: '나',
    ocid: 'ocid-1',
    recordedAt: new Date(NOW - 40 * DAY).toISOString(),
    level: 280,
    expRate: 10,
    characterExp: 100,
    combatPower: 5_000_000,
    unionLevel: 9000,
    unionArtifactLevel: 50,
    ...overrides
  }
}

describe('성장 기록 30일 갱신', () => {
  beforeEach(() => {
    mockGetHistory.mockReset()
    mockSetHistory.mockReset()
    mockGetDated.mockReset()
    mockProfileId.mockReturnValue('default')
  })

  it('스냅샷 날짜는 KST로 센다 (UTC 15시 이후는 다음 날)', () => {
    expect(snapshotKstDate('2026-10-01T14:59:00.000Z')).toBe('2026-10-01')
    expect(snapshotKstDate('2026-10-01T15:00:00.000Z')).toBe('2026-10-02')
    expect(snapshotKstDate('not-a-date')).toBeNull()
  })

  it('받은 지(갱신한 지) 29일이 지난 것만 고르고, 하루 안에 시도한 것은 건너뛴다', () => {
    expect(needsProgressRefresh(snapshot(), NOW)).toBe(true)
    expect(
      needsProgressRefresh(snapshot({ recordedAt: new Date(NOW - 10 * DAY).toISOString() }), NOW)
    ).toBe(false)
    expect(
      needsProgressRefresh(
        snapshot({ refreshedAt: new Date(NOW - PROGRESS_REFRESH_MS + DAY).toISOString() }),
        NOW
      )
    ).toBe(false)
    expect(
      needsProgressRefresh(
        snapshot({ refreshCheckedAt: new Date(NOW - 2 * 60 * 60 * 1000).toISOString() }),
        NOW
      )
    ).toBe(false)
    expect(needsProgressRefresh(snapshot({ ocid: '' }), NOW)).toBe(false)
    // 날짜별 조회가 데이터를 주기 전 날짜는 다시 받을 수 없다
    expect(needsProgressRefresh(snapshot({ recordedAt: '2023-06-01T03:00:00.000Z' }), NOW)).toBe(
      false
    )
  })

  it('오래된 것부터 limit개까지 고른다', () => {
    const older = snapshot({ id: 'old', recordedAt: new Date(NOW - 90 * DAY).toISOString() })
    const newer = snapshot({ id: 'new', recordedAt: new Date(NOW - 35 * DAY).toISOString() })
    expect(selectSnapshotsToRefresh([newer, older], NOW, 1).map((item) => item.id)).toEqual(['old'])
  })

  it('기본 정보 레벨이 비면(그날 데이터 없음) 갱신 값이 없다', () => {
    expect(buildRefreshPatch({ basic: null, stat: null, union: null }, 'now')).toBeNull()
    expect(
      buildRefreshPatch(
        {
          basic: { character_level: null } as never,
          stat: null,
          union: null
        },
        'now'
      )
    ).toBeNull()
  })

  it('받지 못한 능력치·유니온 값은 원래 값을 둔다', () => {
    const patch = buildRefreshPatch(
      {
        basic: { character_level: 281, character_exp_rate: '12.345', character_exp: 200 } as never,
        stat: { final_stat: null } as never,
        union: null
      },
      'now'
    )
    expect(patch).toEqual({
      level: 281,
      expRate: 12.345,
      characterExp: 200,
      refreshedAt: 'now',
      refreshCheckedAt: 'now'
    })
    const [next] = applyRefreshPatches([snapshot()], new Map([['s1', patch!]]))!
    expect(next).toMatchObject({ level: 281, combatPower: 5_000_000, unionLevel: 9000 })
  })

  it('그 사이 지워진 스냅샷에는 쓰지 않는다', () => {
    expect(applyRefreshPatches([snapshot({ id: 'other' })], new Map([['s1', {}]]))).toBeNull()
  })

  it('그날 날짜로 다시 받아 저장하고, 받지 못한 스냅샷은 지우지 않고 시도 시각만 남긴다', async () => {
    const ok = snapshot({ id: 'ok', ocid: 'ocid-ok' })
    const missing = snapshot({ id: 'missing', ocid: 'ocid-missing' })
    mockGetHistory.mockReturnValue([ok, missing])
    mockGetDated.mockImplementation((path, query) => {
      if (query.ocid === 'ocid-missing') return null
      if (path === 'character/basic') return { character_level: 282, character_exp_rate: '1.000' }
      if (path === 'character/stat') {
        return { final_stat: [{ stat_name: '전투력', stat_value: '6,000,000' }] }
      }
      return { union_level: 9100, union_artifact_level: 51 }
    })

    await refreshStaleProgressSnapshots()

    expect(mockGetDated).toHaveBeenCalledWith('character/basic', {
      ocid: 'ocid-ok',
      date: snapshotKstDate(ok.recordedAt)
    })
    const saved = mockSetHistory.mock.calls.at(-1)![0]
    expect(saved).toHaveLength(2)
    expect(saved.find((item) => item.id === 'ok')).toMatchObject({
      level: 282,
      combatPower: 6_000_000,
      unionLevel: 9100,
      unionArtifactLevel: 51
    })
    expect(saved.find((item) => item.id === 'ok')?.refreshedAt).toBeTruthy()
    const missed = saved.find((item) => item.id === 'missing')
    expect(missed).toMatchObject({ level: 280, combatPower: 5_000_000 })
    expect(missed?.refreshedAt).toBeUndefined()
    expect(missed?.refreshCheckedAt).toBeTruthy()
  })

  it('조회 중 계정(프로필)을 바꾸면 다른 계정의 기록에 쓰지 않는다', async () => {
    mockGetHistory.mockReturnValue([snapshot()])
    mockGetDated.mockImplementation(() => {
      mockProfileId.mockReturnValue('other')
      return { character_level: 282 }
    })

    await refreshStaleProgressSnapshots()

    expect(mockSetHistory).not.toHaveBeenCalled()
  })
})
