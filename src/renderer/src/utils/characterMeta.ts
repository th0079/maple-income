import type { Character } from '@shared/types'

/**
 * 캐릭터 한 줄 요약 `월드 · 직업 · Lv.N`
 * - 넥슨 API로 아직 받지 못한 항목은 빼고, 모두 없으면 빈 문자열을 돌려준다
 * - 캐릭터 선택 드롭다운과 대시보드 대표 캐릭터 요약이 같은 표기를 쓴다
 */
export function formatCharacterMeta(
  character: Pick<Character, 'worldName' | 'className' | 'level'>
): string {
  return [
    character.worldName,
    character.className,
    character.level ? `Lv.${character.level}` : null
  ]
    .filter(Boolean)
    .join(' · ')
}
