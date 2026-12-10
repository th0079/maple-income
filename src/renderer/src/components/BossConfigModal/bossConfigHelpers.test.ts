import { describe, expect, it } from 'vitest'
import { toKstMonthKey } from '@shared/kstTime'
import type { CharacterBossEntry } from '@shared/types'
import { BOSS_MAP, bossKey } from '../../utils/bossData'
import { calcCrystalIncome } from '../../utils/incomeCalculator'
import {
  DIFFICULTY_ACCENT_BAR,
  filterBossNames,
  filterPresetItems,
  hasClearedOrLockedMonthlyBoss,
  serializeSelection,
  summarizeSelectedBosses
} from './bossConfigHelpers'

function makeEntry(
  name: string,
  difficulty: '이지' | '노멀' | '하드' | '카오스' | '익스트림',
  partySize = 1,
  overrides: Partial<CharacterBossEntry> = {}
): CharacterBossEntry {
  return {
    bossKey: bossKey(name, difficulty),
    partySize,
    isCleared: false,
    clearedAt: null,
    clearState: 'pending',
    ...overrides
  }
}

describe('보스 설정 필터·요약 헬퍼', () => {
  it('보스 검색(초성 지원)과 선택만 보기 조건을 함께 적용한다', () => {
    const names = ['유피테르', '카링', '선택받은 세렌', '스우', '데미안']
    const selected = new Set(['카링', '스우'])

    expect(filterBossNames(names, 'ㅋㄹ', false, selected)).toEqual(['카링'])
    expect(filterBossNames(names, 'ㄷㅁㅇ', false, selected)).toEqual(['데미안'])
    expect(filterBossNames(names, 'ㅅㅇ', false, selected)).toEqual(['선택받은 세렌', '스우'])
    expect(filterBossNames(names, '', true, selected)).toEqual(['카링', '스우'])
    expect(filterBossNames(names, 'ㅅㅇ', true, selected)).toEqual(['스우'])
    expect(filterBossNames(names, '유피', true, selected)).toEqual([])
  })

  it('선택한 보스를 주기 순서(주간→월간→시즌→일간)와 1인 수익 내림차순으로 요약한다', () => {
    const entries: CharacterBossEntry[] = [
      makeEntry('자쿰', '노멀', 1), // 일간
      makeEntry('스우', '하드', 2), // 주간 (2인)
      makeEntry('선택받은 세렌', '하드', 1), // 주간 (1인, 스우보다 비쌈)
      makeEntry('검은 마법사', '하드', 6), // 월간 (6인)
      makeEntry('메이린', '노멀', 1), // 시즌 (1인)
      {
        bossKey: '없는보스__노멀',
        partySize: 1,
        isCleared: false,
        clearedAt: null,
        clearState: 'pending'
      }
    ]

    const summary = summarizeSelectedBosses(
      entries,
      (key) => BOSS_MAP.get(key),
      (boss) => (boss.resetType === 'seasonal' ? 12_0000_0000 : boss.price)
    )

    expect(summary.totalCount).toBe(5)
    expect(summary.weeklyCount).toBe(2)
    expect(summary.groups.map((g) => g.cycle)).toEqual(['weekly', 'monthly', 'seasonal', 'daily'])

    const weeklyGroup = summary.groups[0]
    expect(weeklyGroup.items.map((item) => item.boss.name)).toEqual(['선택받은 세렌', '스우'])

    const expectedSeren = calcCrystalIncome(BOSS_MAP.get('선택받은 세렌__하드')!.price, 1)
    const expectedLotus = calcCrystalIncome(BOSS_MAP.get('스우__하드')!.price, 2)
    const expectedBm = calcCrystalIncome(BOSS_MAP.get('검은 마법사__하드')!.price, 6)
    const expectedSeasonal = calcCrystalIncome(12_0000_0000, 1)
    const expectedZakum = calcCrystalIncome(BOSS_MAP.get('자쿰__노멀')!.price, 1)

    expect(summary.weeklyIncome).toBe(expectedSeren + expectedLotus)
    expect(summary.monthlyIncome).toBe(expectedBm)
    expect(summary.seasonalIncome).toBe(expectedSeasonal)
    expect(summary.dailyIncome).toBe(expectedZakum)
    expect(summary.totalIncome).toBe(
      expectedSeren + expectedLotus + expectedBm + expectedSeasonal + expectedZakum
    )
    // 시즌 보스도 주마다 초기화되므로 4주에 넣고, 일간은 넣지 않는다
    expect(summary.estimatedMonthlyTotal).toBe(
      (expectedSeren + expectedLotus + expectedSeasonal) * 4 + expectedBm
    )
  })

  it('프리셋 검색은 이름·환산 구간·포함 보스 초성을 모두 매칭한다', () => {
    const presets = [
      { name: '하벨솔', cut: '4만', bosses: [{ name: '벨룸' }, { name: '스우' }] },
      { name: '하스데 + 검마', cut: '7만', bosses: [{ name: '데미안' }, { name: '검은 마법사' }] }
    ]
    expect(filterPresetItems(presets, '7만').map((p) => p.name)).toEqual(['하스데 + 검마'])
    expect(filterPresetItems(presets, 'ㅂㄹ').map((p) => p.name)).toEqual(['하벨솔'])
    expect(filterPresetItems(presets, 'ㄱㅇㅁㅂㅅ').map((p) => p.name)).toEqual(['하스데 + 검마'])
    expect(filterPresetItems(presets, '').length).toBe(2)
  })

  it('선택 직렬화는 순서에 무관하고 파티 인원 변경을 감지하며 월간 클리어를 판정한다', () => {
    const a = [makeEntry('스우', '하드', 1), makeEntry('데미안', '하드', 2)]
    const b = [makeEntry('데미안', '하드', 2), makeEntry('스우', '하드', 1)]
    const c = [makeEntry('스우', '하드', 2), makeEntry('데미안', '하드', 2)]

    expect(serializeSelection(a)).toBe(serializeSelection(b))
    expect(serializeSelection(a)).not.toBe(serializeSelection(c))

    expect(hasClearedOrLockedMonthlyBoss([makeEntry('검은 마법사', '하드', 6)])).toBe(false)
    expect(
      hasClearedOrLockedMonthlyBoss([
        makeEntry('검은 마법사', '하드', 6, { isCleared: true, clearState: 'cleared' })
      ])
    ).toBe(true)
    expect(
      hasClearedOrLockedMonthlyBoss([
        makeEntry('검은 마법사', '하드', 6, {
          isCleared: false,
          clearState: 'locked',
          manualLockMonth: toKstMonthKey(new Date())
        })
      ])
    ).toBe(true)
  })

  it('5개 난이도 모두 선택 포인트 바 색상 토큰이 정의되어 있다', () => {
    for (const difficulty of ['이지', '노멀', '하드', '카오스', '익스트림'] as const) {
      expect(DIFFICULTY_ACCENT_BAR[difficulty]).toBeTruthy()
    }
  })
})
