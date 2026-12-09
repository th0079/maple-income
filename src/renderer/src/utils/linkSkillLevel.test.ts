import { describe, expect, it } from 'vitest'
import { isEnhancedLinkSkill, linkSkillMasterLevel } from './linkSkillLevel'

const skill = (
  level: number,
  master: number | null
): { skill_level: number; skill_description: string } => ({
  skill_level: level,
  skill_description: master != null ? `[마스터 레벨 : ${master}] 설명` : '설명'
})

describe('강화한 링크 스킬', () => {
  it('설명의 마스터 레벨을 읽는다', () => {
    expect(linkSkillMasterLevel('[마스터 레벨 : 9] 꺾이지 않는 신념')).toBe(9)
    expect(linkSkillMasterLevel('설명')).toBeNull()
    expect(linkSkillMasterLevel(null)).toBeNull()
  })

  it('직업 하나 링크(마스터 3)는 3레벨, 모험가 공통(마스터 9)은 7레벨 이상, 제로(마스터 6)는 6레벨이 강화', () => {
    expect(isEnhancedLinkSkill(skill(3, 3))).toBe(true)
    expect(isEnhancedLinkSkill(skill(2, 3))).toBe(false)
    expect(isEnhancedLinkSkill(skill(7, 9))).toBe(true)
    expect(isEnhancedLinkSkill(skill(6, 9))).toBe(false)
    expect(isEnhancedLinkSkill(skill(6, 6))).toBe(true)
    expect(isEnhancedLinkSkill(skill(5, 6))).toBe(false)
  })

  it('마스터 레벨을 모르면 강화로 보지 않는다', () => {
    expect(isEnhancedLinkSkill(skill(3, null))).toBe(false)
    expect(isEnhancedLinkSkill(skill(5, 5))).toBe(false)
  })
})
