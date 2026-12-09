export const GRADE_COLOR: Record<string, string> = {
  레어: 'text-blue-500 dark:text-blue-400',
  에픽: 'text-purple-500 dark:text-purple-400',
  유니크: 'text-amber-500 dark:text-amber-400',
  레전드리: 'text-emerald-500 dark:text-emerald-400'
}

export function formatMesoPlain(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '-'
  return `${value.toLocaleString()} 메소`
}

export function formatMeso(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '-'
  return `${formatMesoPlain(value)}`
}

const PULSE_ENHANCER_NAME_PATTERN = /펄스\s*인핸서/

/**
 * 어센던트 펄스 링 강화 재료인 펄스 인핸서인지 판별한다 (2026-09-17 API 업데이트로 조회 추가).
 * 스타포스는 upgrade_item, 큐브는 cube_type에 사용 재화 명으로 기록된다.
 */
export function isPulseEnhancerName(name: string | null | undefined): boolean {
  return PULSE_ENHANCER_NAME_PATTERN.test(name ?? '')
}

export function gradeColor(grade: string): string {
  return GRADE_COLOR[grade] ?? 'text-gray-500 dark:text-gray-400'
}

export function sortByLatest<T extends { date_create: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => new Date(b.date_create).getTime() - new Date(a.date_create).getTime()
  )
}

export function buildFilterDescription(
  selectedCharacter: string,
  selectedItem: string,
  typeLabel?: string
): string {
  const parts = [
    selectedCharacter !== 'all' ? `${selectedCharacter} 캐릭터의` : null,
    selectedItem !== 'all' ? selectedItem : null,
    typeLabel ?? null
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : '선택한 기간에'
}

export function getHistoryCharacterNames(
  ...lists: Array<Array<{ character_name: string }>>
): string[] {
  return Array.from(new Set(lists.flatMap((list) => list.map((item) => item.character_name)))).sort(
    (a, b) => a.localeCompare(b, 'ko')
  )
}

/** 확률(%) 표기. 공식 확률은 소수 넷째 자리까지 그대로, 기록 확률은 digits 자리로 맞춘다 */
export function formatRate(percent: number, digits?: number): string {
  if (!Number.isFinite(percent)) return '-'
  if (digits != null) return `${percent.toFixed(digits)}%`
  return `${Number(percent.toFixed(4)).toString()}%`
}
