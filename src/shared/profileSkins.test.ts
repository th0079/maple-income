import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS } from './achievements'
import { MAX_LEVEL } from './attendance'
import {
  PILL_SKINS,
  isPillSkinUnlocked,
  nextPillSkin,
  pillSkinRequirementLabel,
  pillSkinsUnlockedBetween,
  resolveActivePillSkin,
  unlockedAchievementCount
} from './profileSkins'

const at = (achievements: number, level = 1): { achievements: number; level: number } => ({
  achievements,
  level
})

describe('프로필 배경', () => {
  it('기본은 0개부터 열려 있고, 갈래마다 기준이 오름차순이며 업적 수·최고 레벨을 넘지 않는다', () => {
    expect(PILL_SKINS[0]).toMatchObject({
      id: 'plain',
      requirement: { kind: 'achievements', value: 0 }
    })
    expect(new Set(PILL_SKINS.map((skin) => skin.id)).size).toBe(PILL_SKINS.length)
    for (const kind of ['achievements', 'level'] as const) {
      const values = PILL_SKINS.filter((skin) => skin.requirement.kind === kind).map(
        (skin) => skin.requirement.value
      )
      expect(values).toEqual([...values].sort((a, b) => a - b))
      expect(new Set(values).size).toBe(values.length)
      expect(Math.max(...values)).toBeLessThanOrEqual(
        kind === 'level' ? MAX_LEVEL : ACHIEVEMENTS.length
      )
    }
  })

  it('업적 보상과 계정 레벨 보상이 모두 있다', () => {
    expect(PILL_SKINS.filter((skin) => skin.requirement.kind === 'achievements').length).toBe(18)
    expect(PILL_SKINS.filter((skin) => skin.requirement.kind === 'level').length).toBe(15)
  })

  it('기존 17종 배경의 id·해금 기준이 유지되어 저장된 선택값이 호환된다', () => {
    const legacy: ReadonlyArray<[string, 'achievements' | 'level', number]> = [
      ['plain', 'achievements', 0],
      ['rare', 'achievements', 10],
      ['spring', 'level', 5],
      ['epic', 'achievements', 30],
      ['summer', 'level', 10],
      ['unique', 'achievements', 60],
      ['autumn', 'level', 20],
      ['legendary', 'achievements', 100],
      ['winter', 'level', 30],
      ['arcane', 'achievements', 140],
      ['authentic', 'achievements', 180],
      ['aurora', 'level', 50],
      ['pitch', 'achievements', 230],
      ['starlight', 'level', 70],
      ['radiance', 'achievements', 280],
      ['maple', 'achievements', 320],
      ['golden', 'level', 99]
    ]
    for (const [id, kind, value] of legacy) {
      expect(PILL_SKINS.find((skin) => skin.id === id)?.requirement, id).toEqual({ kind, value })
    }
  })

  it('달성 기록은 알려진 업적만 센다', () => {
    expect(unlockedAchievementCount({ 'streak-3': 'x', 'streak-7': 'x', nope: 'x' })).toBe(2)
  })

  it('고른 배경이 없거나 잠겨 있으면 열린 배경 중 가장 높은 등급(목록의 가장 뒤)', () => {
    expect(resolveActivePillSkin('', at(0)).id).toBe('plain')
    expect(resolveActivePillSkin('', at(5)).id).toBe('retro-pixel')
    expect(resolveActivePillSkin('', at(0, 2)).id).toBe('pastel-cloud')
    expect(resolveActivePillSkin('', at(35)).id).toBe('epic')
    // 업적 30개(에픽)와 Lv10(여름 바다)이면 등급이 더 높은 여름 바다
    expect(resolveActivePillSkin('', at(35, 10)).id).toBe('summer')
    expect(resolveActivePillSkin('', at(0, 90)).id).toBe('eclipse')
    expect(resolveActivePillSkin('', at(0, 99)).id).toBe('golden')
    expect(resolveActivePillSkin('rare', at(35)).id).toBe('rare')
    expect(resolveActivePillSkin('maple', at(35)).id).toBe('epic')
    expect(resolveActivePillSkin('spring', at(35, 4)).id).toBe('epic')
    expect(resolveActivePillSkin('nope', at(10)).id).toBe('rare')
  })

  it('갈래별 해금 여부, 새로 열린 배경, 다음 배경, 조건 문구', () => {
    expect(isPillSkinUnlocked('epic', at(29))).toBe(false)
    expect(isPillSkinUnlocked('epic', at(30))).toBe(true)
    expect(isPillSkinUnlocked('autumn', at(999, 19))).toBe(false)
    expect(isPillSkinUnlocked('autumn', at(0, 20))).toBe(true)
    expect(isPillSkinUnlocked('neon-cyber', at(0, 59))).toBe(false)
    expect(isPillSkinUnlocked('neon-cyber', at(0, 60))).toBe(true)
    expect(isPillSkinUnlocked('nope', at(999, 99))).toBe(false)
    expect(pillSkinsUnlockedBetween('achievements', 9, 61).map((skin) => skin.id)).toEqual([
      'rare',
      'blueprint',
      'epic',
      'desert-gold',
      'unique'
    ])
    expect(pillSkinsUnlockedBetween('level', 4, 10).map((skin) => skin.id)).toEqual([
      'spring',
      'sakura',
      'summer'
    ])
    expect(pillSkinsUnlockedBetween('achievements', 10, 10)).toEqual([])
    expect(nextPillSkin('achievements', 0)?.id).toBe('retro-pixel')
    expect(nextPillSkin('achievements', 30)?.id).toBe('desert-gold')
    expect(nextPillSkin('achievements', 1000)).toBeNull()
    expect(nextPillSkin('level', 1)?.id).toBe('pastel-cloud')
    expect(nextPillSkin('level', 99)).toBeNull()
    expect(pillSkinRequirementLabel(PILL_SKINS.find((s) => s.id === 'epic')!)).toBe('업적 30개')
    expect(pillSkinRequirementLabel(PILL_SKINS.find((s) => s.id === 'autumn')!)).toBe('Lv.20')
  })
})
