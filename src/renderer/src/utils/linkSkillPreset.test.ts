import { describe, expect, it } from 'vitest'
import type { LinkSkill, LinkSkillResponse } from '@shared/types'
import {
  currentLinkSkills,
  hasLinkSkillPresets,
  linkSkillPreset,
  matchingLinkSkillPresets
} from './linkSkillPreset'

function skill(name: string, level = 2): LinkSkill {
  return { skill_name: name, skill_level: level } as LinkSkill
}

function response(overrides: Partial<LinkSkillResponse> = {}): LinkSkillResponse {
  return {
    date: null,
    character_class: '아란',
    character_link_skill: [skill('무아'), skill('판단')],
    character_owned_link_skill: skill('콤보킬 어드밴티지'),
    ...overrides
  } as LinkSkillResponse
}

describe('링크 스킬 프리셋', () => {
  it('장착한 링크와 이름·레벨이 같은 프리셋을 모두 찾는다 (순서는 상관없음)', () => {
    const data = response({
      character_link_skill_preset_1: [skill('판단'), skill('무아')],
      character_link_skill_preset_2: [skill('판단'), skill('무아')],
      character_link_skill_preset_3: []
    })
    expect(matchingLinkSkillPresets(data)).toEqual([1, 2])
  })

  it('레벨이 다르면 다른 프리셋, 빈 프리셋은 맞추지 않는다', () => {
    const data = response({
      character_link_skill_preset_1: [skill('판단'), skill('무아', 1)],
      character_link_skill_preset_2: [],
      character_link_skill_preset_3: null
    })
    expect(matchingLinkSkillPresets(data)).toEqual([])
    expect(matchingLinkSkillPresets(response({ character_link_skill: [] }))).toEqual([])
  })

  it('프리셋의 링크와 본인 링크를 돌려준다', () => {
    const owned = skill('콤보킬 어드밴티지', 3)
    const data = response({
      character_link_skill_preset_2: [skill('자신감')],
      character_owned_link_skill_preset_2: owned
    })
    expect(linkSkillPreset(data, 2)).toEqual({ skills: [skill('자신감')], owned })
    expect(linkSkillPreset(data, 3)).toEqual({ skills: [], owned: null })
    expect(currentLinkSkills(data).skills.map((item) => item.skill_name)).toEqual(['무아', '판단'])
  })

  it('프리셋 목록이 오지 않으면 프리셋이 없는 것으로 본다', () => {
    expect(hasLinkSkillPresets(response())).toBe(false)
    expect(hasLinkSkillPresets(response({ character_link_skill_preset_1: [] }))).toBe(true)
  })
})
