import { describe, expect, it } from 'vitest'
import {
  getArtifactCrystalImage,
  getChampionClassGroup,
  getChampionGradeImage,
  getChampionInsigniaImage,
  getChampionStatueImage
} from './unionArtAssets'

describe('유니온 챔피언 이미지', () => {
  it('직업군을 찾는다', () => {
    expect(getChampionClassGroup('아란')).toBe('warrior')
    expect(getChampionClassGroup('아크메이지(불,독)')).toBe('magician')
    expect(getChampionClassGroup('보우마스터')).toBe('bowman')
    expect(getChampionClassGroup('호영')).toBe('thief')
    expect(getChampionClassGroup('아크')).toBe('pirate')
    expect(getChampionClassGroup('없는 직업')).toBeNull()
  })

  it('직업군·등급에 맞는 석상, C등급이나 모르는 직업은 빈 받침', () => {
    expect(getChampionStatueImage('아란', 'SSS')).toContain('statue-warrior-5')
    expect(getChampionStatueImage('보우마스터', 'SS')).toContain('statue-bowman-4')
    expect(getChampionStatueImage('아란', 'B')).toContain('statue-warrior-1')
    expect(getChampionStatueImage('아란', 'C')).toContain('statue-base')
    expect(getChampionStatueImage('없는 직업', 'S')).toContain('statue-base')
    expect(getChampionStatueImage('아란', '미등록')).toBeNull()
  })

  it('등급·휘장 이미지 (SS와 SSS를 구분한다)', () => {
    expect(getChampionGradeImage('SS')).toContain('grade-ss.')
    expect(getChampionGradeImage('SSS')).toContain('grade-sss.')
    expect(getChampionGradeImage('?')).toBeNull()
    expect(getChampionInsigniaImage(0)).toContain('insignia-0')
    expect(getChampionInsigniaImage(4)).toContain('insignia-4')
    expect(getChampionInsigniaImage(5)).toBeNull()
  })
})

describe('아티팩트 크리스탈 이미지', () => {
  it('이름과 레벨에 맞는 이미지, 모르면 null', () => {
    expect(getArtifactCrystalImage('크리스탈 : 주황버섯', 5)).toContain('orange-mushroom-5')
    expect(getArtifactCrystalImage('크리스탈 : 핑크빈', 4)).toContain('pink-bean-4')
    expect(getArtifactCrystalImage('크리스탈 : 파풀라투스', 1)).toContain('papulatus-1')
    expect(getArtifactCrystalImage('크리스탈 : 새 크리스탈', 1)).toBeNull()
    expect(getArtifactCrystalImage('크리스탈 : 슬라임', 6)).toBeNull()
  })
})
