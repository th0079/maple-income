/**
 * 링크 스킬이 기본 최대 레벨을 넘어 강화됐는지.
 * API에는 강화 여부가 오지 않아 설명 첫머리의 `[마스터 레벨 : N]`과 레벨로 판단한다 (2026-11-19 실제 응답 확인):
 * - 마스터 3 (직업 하나 링크): 기본 최대 2, 3이면 강화
 * - 마스터 9 (모험가 공통 링크, 세 직업 합): 기본 최대 6, 7 이상이면 강화
 * - 마스터 6 (제로 륀느의 축복): 기본 최대 5, 6이면 강화
 * 그 밖의 마스터 레벨은 모르는 값이라 강화로 보지 않는다
 */
const BASIC_MAX_BY_MASTER: Record<number, number> = { 3: 2, 6: 5, 9: 6 }

const MASTER_LEVEL_PATTERN = /\[마스터 레벨\s*:\s*(\d+)\]/

/** 설명의 마스터 레벨 (없으면 null) */
export function linkSkillMasterLevel(description: string | null | undefined): number | null {
  const match = MASTER_LEVEL_PATTERN.exec(description ?? '')
  return match ? Number(match[1]) : null
}

/** 기본 최대 레벨을 넘어 강화한 링크 스킬인지 */
export function isEnhancedLinkSkill(skill: {
  skill_level: number
  skill_description: string | null | undefined
}): boolean {
  const master = linkSkillMasterLevel(skill.skill_description)
  const basicMax = master != null ? BASIC_MAX_BY_MASTER[master] : undefined
  return basicMax != null && skill.skill_level > basicMax
}
