import { describe, expect, it } from 'vitest'
import type { CharacterBossEntry } from '@shared/types'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import {
  applySavedPreset,
  changeBossDifficulty,
  mergeEditedBosses,
  toPresetBosses,
  toggleBossSelection
} from './bossEntryEdit'

const templateOf = (key: string): ReturnType<typeof BOSS_MAP.get> => BOSS_MAP.get(key)
const maxParty = (): number => 6

const MAGNUS_HARD = bossKey('매그너스', '하드') // 주간
const MAGNUS_NORMAL = bossKey('매그너스', '노멀') // 일간
const LUCID_NORMAL = bossKey('루시드', '노멀')
const LUCID_HARD = bossKey('루시드', '하드')
const CLEARED = '2026-10-03T12:00:00.000Z'

function entry(key: string, extra: Partial<CharacterBossEntry> = {}): CharacterBossEntry {
  return {
    bossKey: key,
    partySize: 1,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending',
    ...extra
  }
}

describe('보스 선택 (같은 이름의 일간·주간 보스)', () => {
  it('주간 매그너스 하드를 처치한 채 일간 매그너스 노멀을 고르면 둘 다 남는다', () => {
    expect(BOSS_MAP.get(MAGNUS_HARD)?.resetType).toBe('weekly')
    expect(BOSS_MAP.get(MAGNUS_NORMAL)?.resetType).toBe('daily')
    const before = [
      entry(MAGNUS_HARD, { isCleared: true, clearedAt: CLEARED, clearState: 'cleared' })
    ]

    const after = toggleBossSelection(before, MAGNUS_NORMAL, templateOf, maxParty)

    expect(after.map((e) => e.bossKey)).toEqual([MAGNUS_HARD, MAGNUS_NORMAL])
    expect(after[0]).toMatchObject({ isCleared: true, clearedAt: CLEARED })
  })

  it('같은 주기의 다른 난이도는 그 자리에서 바꾸고 파티 인원을 새 난이도 최대 안으로 맞춘다', () => {
    const before = [entry(LUCID_NORMAL, { partySize: 6 })]
    const after = toggleBossSelection(before, LUCID_HARD, templateOf, () => 3)
    expect(after).toEqual([
      entry(LUCID_HARD, { partySize: 3, pendingWeeklySnapshotClearedAt: null })
    ])
  })

  it('난이도를 바꿔도 일간 보스의 이번 주 처치 날짜는 남는다 (체크 목록과 같은 규칙)', () => {
    const dates = ['2026-10-01', '2026-10-02']
    const after = changeBossDifficulty(
      [entry(MAGNUS_NORMAL, { weeklyDailyClearedDates: dates, isCleared: true })],
      MAGNUS_NORMAL,
      bossKey('매그너스', '이지'),
      1
    )
    expect(after[0]).toMatchObject({ isCleared: false, weeklyDailyClearedDates: dates })
  })

  it('시즌 보스(메이린·카이)는 1종만 선택되며, 다른 시즌 보스를 고르면 기존 시즌 보스를 교체하고 1인으로 맞춘다', () => {
    const MEILIN_HARD = bossKey('메이린', '하드')
    const MEILIN_NORMAL = bossKey('메이린', '노멀')
    const KAI_HARD = bossKey('카이', '하드')
    const maxOf = (key: string): number => (BOSS_MAP.get(key)?.resetType === 'seasonal' ? 1 : 6)

    const added = toggleBossSelection([entry(LUCID_HARD)], MEILIN_HARD, templateOf, maxOf)
    expect(added.map((e) => e.bossKey)).toEqual([LUCID_HARD, MEILIN_HARD])

    // 같은 시즌 보스의 다른 난이도로 교체
    const switchedDiff = toggleBossSelection(added, MEILIN_NORMAL, templateOf, maxOf)
    expect(switchedDiff.map((e) => e.bossKey)).toEqual([LUCID_HARD, MEILIN_NORMAL])

    // 다른 시즌 보스(카이)를 고르면 기존 메이린을 교체하고 1인·미처치로 초기화한다
    const withClearedMeilin = [
      entry(LUCID_HARD),
      entry(MEILIN_NORMAL, {
        partySize: 3,
        isCleared: true,
        clearedAt: CLEARED,
        clearState: 'cleared'
      })
    ]
    const switchedBoss = toggleBossSelection(withClearedMeilin, KAI_HARD, templateOf, maxOf)
    expect(switchedBoss).toEqual([
      entry(LUCID_HARD),
      entry(KAI_HARD, { partySize: 1, pendingWeeklySnapshotClearedAt: null })
    ])

    // 이미 고른 시즌 보스를 다시 고르면 해제된다
    const removed = toggleBossSelection(switchedBoss, KAI_HARD, templateOf, maxOf)
    expect(removed.map((e) => e.bossKey)).toEqual([LUCID_HARD])
  })
})

describe('저장 프리셋', () => {
  it('프리셋에는 보스 구성·파티 인원만 남긴다', () => {
    expect(
      toPresetBosses([
        entry(LUCID_HARD, {
          partySize: 2,
          isCleared: true,
          clearedAt: CLEARED,
          weeklyDailyClearedDates: ['2026-10-01'],
          manualLockMonth: '2026-10'
        })
      ])
    ).toEqual([entry(LUCID_HARD, { partySize: 2 })])
  })

  it('적용하면 이미 있던 보스의 이번 주 처치를 지키고, 옛 프리셋의 다른 캐릭터 처치는 옮기지 않는다', () => {
    const base = [entry(LUCID_HARD, { isCleared: true, clearedAt: CLEARED, clearState: 'cleared' })]
    const oldPreset = [
      entry(LUCID_HARD, { partySize: 2 }),
      entry(MAGNUS_HARD, {
        isCleared: true,
        clearedAt: CLEARED,
        clearState: 'cleared',
        weeklyDailyClearedDates: ['2026-10-01']
      })
    ]

    const after = applySavedPreset(base, oldPreset)

    expect(after[0]).toMatchObject({ bossKey: LUCID_HARD, partySize: 2, isCleared: true })
    expect(after[1]).toEqual(entry(MAGNUS_HARD))
  })

  it('저장 프리셋 적용 시 시즌 보스는 1종·1인으로 정리하고 보스별 최대 파티 인원 상한을 지킨다', () => {
    const base = [
      entry('메이린__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: CLEARED,
        clearState: 'cleared'
      })
    ]
    const presetBosses = [
      entry('시즌 보스__하드', { partySize: 3 }),
      entry('카이__노멀', { partySize: 2 }),
      entry('스우__익스트림', { partySize: 6 })
    ]

    const after = applySavedPreset(base, presetBosses, (key) =>
      key === '스우__익스트림' ? 2 : BOSS_MAP.get(key)?.resetType === 'seasonal' ? 1 : 6
    )

    expect(after).toEqual([
      entry('메이린__하드', {
        partySize: 1,
        isCleared: true,
        clearedAt: CLEARED,
        clearState: 'cleared'
      }),
      entry('스우__익스트림', { partySize: 2 })
    ])
  })
})

describe('보스 설정 저장 (열린 동안 바뀐 처치 상태)', () => {
  it('창이 열린 동안 체크한 처치는 저장해도 남고, 창에서 바꾼 파티 인원·선택은 반영된다', () => {
    const latest = [
      entry(LUCID_HARD, { isCleared: true, clearedAt: CLEARED, clearState: 'cleared' }),
      entry(MAGNUS_HARD)
    ]
    const edited = [entry(LUCID_HARD, { partySize: 3 }), entry(LUCID_NORMAL)]

    const saved = mergeEditedBosses(latest, edited, false)

    expect(saved).toEqual([
      entry(LUCID_HARD, {
        partySize: 3,
        isCleared: true,
        clearedAt: CLEARED,
        clearState: 'cleared'
      }),
      entry(LUCID_NORMAL)
    ])
  })

  it('자동 모드는 보스 구성을 스케줄러 최신 목록으로 두고 파티 인원만 반영한다', () => {
    const latest = [
      entry(LUCID_HARD, { isCleared: true, clearState: 'cleared' }),
      entry(MAGNUS_HARD)
    ]
    const edited = [entry(LUCID_HARD, { partySize: 2 })]
    expect(mergeEditedBosses(latest, edited, true)).toEqual([
      entry(LUCID_HARD, { partySize: 2, isCleared: true, clearState: 'cleared' }),
      entry(MAGNUS_HARD)
    ])
  })
})
