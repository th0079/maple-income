import { describe, expect, it } from 'vitest'
import { linkSkillClass } from './linkSkillClass'

describe('링크 스킬 직업', () => {
  it('모험가 계열은 직업 이름 대신 공통 이름', () => {
    expect(linkSkillClass('인빈서블 빌리프')).toBe('모험가 전사')
    expect(linkSkillClass('임피리컬 널리지')).toBe('모험가 마법사')
    expect(linkSkillClass('시프 커닝')).toBe('모험가 도적')
    expect(linkSkillClass('파이렛 블레스')).toBe('모험가 해적')
    expect(linkSkillClass('어드벤쳐러 큐리어스')).toBe('모험가 궁수')
  })

  it('본인 링크의 괄호(직업·계열)를 떼고 찾는다', () => {
    // 2026-11-02 실제 응답의 character_owned_link_skill 이름
    expect(linkSkillClass('인빈서블 빌리프(히어로)')).toBe('모험가 전사')
    expect(linkSkillClass('임피리컬 널리지(아크메이지 불, 독)')).toBe('모험가 마법사')
    expect(linkSkillClass('시그너스 블레스(궁수)')).toBe('시그너스 기사단')
    expect(linkSkillClass('스피릿 오브 프리덤(해적)')).toBe('레지스탕스')
  })

  it('직업 하나의 링크는 그 직업, 띄어쓰기가 달라도 찾는다', () => {
    expect(linkSkillClass('콤보킬 어드밴티지')).toBe('아란')
    expect(linkSkillClass('구사 일생')).toBe('은월')
    expect(linkSkillClass('구사일생')).toBe('은월')
    expect(linkSkillClass('커버넌트')).toBe('레테')
  })

  it('모르는 링크는 null', () => {
    expect(linkSkillClass('새 링크 스킬')).toBeNull()
  })
})
