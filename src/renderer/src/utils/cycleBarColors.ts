import { isHexColor } from '../design-system'

/**
 * 대시보드 캐릭터 카드의 주간·일간·월간 진행 막대 색 (기기별 localStorage, 설정 DB·백업 대상 아님).
 * 직접 고른 색만 저장하고, 없는 항목은 테마 톤이 걸린 기본 색(Tailwind 클래스)을 쓴다
 */
export const CYCLE_BAR_COLORS_STORAGE_KEY = 'cycleBarColors'

export const CYCLE_BAR_KEYS = ['weekly', 'daily', 'monthly', 'complete'] as const
export type CycleBarKey = (typeof CYCLE_BAR_KEYS)[number]

/** 직접 고른 막대 색 (#rrggbb 소문자). 없는 항목은 기본 색 */
export type CycleBarColors = Partial<Record<CycleBarKey, string>>

/** 기본 막대 색의 hex (색 선택기 시작 값 — 실제 화면은 테마 톤이 걸린 클래스) */
export const DEFAULT_CYCLE_BAR_COLORS: Record<CycleBarKey, string> = {
  weekly: '#c084fc', // purple-400
  daily: '#60a5fa', // income-400 (blue-400)
  monthly: '#fde047', // yellow-300
  complete: '#10b981' // emerald-500
}

/** #rrggbb인 항목만 소문자로 받는다 (알 수 없는 항목·깨진 색은 버림) */
export function parseCycleBarColors(value: unknown): CycleBarColors {
  const colors: CycleBarColors = {}
  if (!value || typeof value !== 'object') return colors
  const record = value as Record<string, unknown>
  for (const key of CYCLE_BAR_KEYS) {
    const color = record[key]
    if (isHexColor(color)) colors[key] = color.toLowerCase()
  }
  return colors
}

/** 저장된 막대 색. 없거나 깨졌으면 빈 값(모두 기본 색) */
export function readStoredCycleBarColors(storage?: Pick<Storage, 'getItem'>): CycleBarColors {
  try {
    const raw = (storage ?? localStorage).getItem(CYCLE_BAR_COLORS_STORAGE_KEY)
    return raw ? parseCycleBarColors(JSON.parse(raw)) : {}
  } catch {
    // 읽지 못하거나 JSON이 깨졌으면 기본 색
    return {}
  }
}

export function storeCycleBarColors(
  colors: CycleBarColors,
  storage?: Pick<Storage, 'setItem' | 'removeItem'>
): void {
  try {
    const writer = storage ?? localStorage
    if (Object.keys(colors).length === 0) writer.removeItem(CYCLE_BAR_COLORS_STORAGE_KEY)
    else writer.setItem(CYCLE_BAR_COLORS_STORAGE_KEY, JSON.stringify(colors))
  } catch {
    // 기억하지 못해도 이번 실행에는 적용된다
  }
}

/** 편집 중인 4색 → 저장할 값. 기본 색과 같은 항목은 빼서 기본(테마 톤) 색으로 돌아가게 한다 */
export function cycleBarColorsToSave(draft: Record<CycleBarKey, string>): CycleBarColors {
  const colors: CycleBarColors = {}
  for (const key of CYCLE_BAR_KEYS) {
    const color = draft[key].toLowerCase()
    if (color !== DEFAULT_CYCLE_BAR_COLORS[key]) colors[key] = color
  }
  return colors
}

/** 저장값을 기본 색으로 채운 4색 (편집기·미리보기용) */
export function resolveCycleBarColors(colors: CycleBarColors): Record<CycleBarKey, string> {
  return { ...DEFAULT_CYCLE_BAR_COLORS, ...colors }
}

export function isSameCycleBarColors(a: CycleBarColors, b: CycleBarColors): boolean {
  return CYCLE_BAR_KEYS.every((key) => (a[key] ?? null) === (b[key] ?? null))
}

/**
 * 직접 고른 막대 색의 금액 글자 클래스 (`--cycle-color`에 색을 단다).
 * 화이트는 조금 어둡게, 다크는 조금 밝게 섞어 막대와 같은 색 계열로 읽히게 한다
 */
export const CUSTOM_CYCLE_AMOUNT_CLASS =
  'text-[color-mix(in_oklab,var(--cycle-color)_78%,black)] dark:text-[color-mix(in_oklab,var(--cycle-color)_72%,white)]'
