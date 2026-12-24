/**
 * 캐릭터 표시 규칙 (2026-12-25)
 * - 두 줄: 첫 줄은 이름만 굵게, 둘째 줄은 `[월드 아이콘] 월드 · 직업 · Lv.N` (Common/CharacterMetaLine)
 * - 한 줄: `[월드 아이콘] 월드 │ 이름` (Common/CharacterWorldTag, 글자만 넣는 목록·차트는 formatCharacterLabel)
 * - 이름 뒤에 개수를 붙일 때는 이름 끝 숫자와 섞이지 않게 단위까지 쓴다 (`아델12 3마리`)
 */
export interface CharacterMeta {
  worldName?: string | null
  className?: string | null
  level?: number | null
}

/** 이름을 뺀 요약 `월드 · 직업 · Lv.N` — 받지 못한 항목은 빼고, 모두 없으면 빈 문자열 */
export function formatCharacterMeta(character: CharacterMeta): string {
  return [
    character.worldName,
    character.className,
    character.level ? `Lv.${character.level}` : null
  ]
    .filter(Boolean)
    .join(' · ')
}

/** 한 줄 표시 `월드 │ 이름` — 월드를 모르면 이름만 */
export function formatCharacterLabel(name: string, worldName?: string | null): string {
  return worldName ? `${worldName} │ ${name}` : name
}
