import type { LinkSkill, LinkSkillResponse } from '@shared/types'

export type LinkSkillPresetNo = 1 | 2 | 3
export const LINK_SKILL_PRESET_NOS: readonly LinkSkillPresetNo[] = [1, 2, 3]

const PRESET_FIELD = {
  1: ['character_link_skill_preset_1', 'character_owned_link_skill_preset_1'],
  2: ['character_link_skill_preset_2', 'character_owned_link_skill_preset_2'],
  3: ['character_link_skill_preset_3', 'character_owned_link_skill_preset_3']
} as const satisfies Record<
  LinkSkillPresetNo,
  readonly [keyof LinkSkillResponse, keyof LinkSkillResponse]
>

export interface LinkSkillSet {
  skills: LinkSkill[]
  owned: LinkSkill | null
}

/** 지금 장착한 링크 스킬 */
export function currentLinkSkills(data: LinkSkillResponse): LinkSkillSet {
  return { skills: data.character_link_skill ?? [], owned: data.character_owned_link_skill ?? null }
}

/** 프리셋 N의 링크 스킬 */
export function linkSkillPreset(
  data: LinkSkillResponse,
  presetNo: LinkSkillPresetNo
): LinkSkillSet {
  const [skillsField, ownedField] = PRESET_FIELD[presetNo]
  return { skills: data[skillsField] ?? [], owned: data[ownedField] ?? null }
}

/** 프리셋 목록이 하나라도 왔는지 (오지 않으면 프리셋 탭을 숨긴다) */
export function hasLinkSkillPresets(data: LinkSkillResponse): boolean {
  return LINK_SKILL_PRESET_NOS.some((no) => Array.isArray(data[PRESET_FIELD[no][0]]))
}

const setKey = (skills: readonly LinkSkill[]): string =>
  skills
    .map((skill) => `${skill.skill_name}@${skill.skill_level}`)
    .sort()
    .join('|')

/**
 * 지금 장착한 링크와 같은 프리셋 번호들. 적용 중인 프리셋 번호가 오지 않아 내용(이름·레벨)으로 맞춘다
 * — 같은 내용의 프리셋이 여럿이면 모두 돌려준다. 빈 프리셋은 맞추지 않는다
 */
export function matchingLinkSkillPresets(data: LinkSkillResponse): LinkSkillPresetNo[] {
  const current = setKey(data.character_link_skill ?? [])
  if (!current) return []
  return LINK_SKILL_PRESET_NOS.filter((no) => setKey(linkSkillPreset(data, no).skills) === current)
}
