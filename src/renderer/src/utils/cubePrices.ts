import { MAX_MESO_AMOUNT } from './koreanNumber'
import { revertListChange } from './undoMerge'

/** 큐브 가격 등록 모달 분류 */
export type CubePriceGroup = 'main' | 'additional' | 'karma' | 'memento' | 'special'

export interface CubeCatalogItem {
  name: string
  group: CubePriceGroup
}

export const CUBE_PRICE_GROUPS: ReadonlyArray<{ id: CubePriceGroup; label: string }> = [
  { id: 'main', label: '잠재능력' },
  { id: 'additional', label: '에디셔널' },
  { id: 'karma', label: '카르마' },
  { id: 'memento', label: '메멘토' },
  { id: 'special', label: '대적자 · 이벤트' }
]

/** 메이플스토리 큐브 전체 목록 (앱에 등록된 기본 큐브·파생 큐브) */
export const CUBE_CATALOG: readonly CubeCatalogItem[] = [
  // 잠재능력 (일반)
  { name: '블랙 큐브', group: 'main' },
  { name: '레드 큐브', group: 'main' },
  { name: '명장의 큐브', group: 'main' },
  { name: '장인의 큐브', group: 'main' },
  { name: '수상한 큐브', group: 'main' },
  { name: '프라임 큐브', group: 'main' },
  // 에디셔널 (일반)
  { name: '화이트 에디셔널 큐브', group: 'additional' },
  { name: '에디셔널 큐브', group: 'additional' },
  { name: '수상한 에디셔널 큐브', group: 'additional' },
  { name: '브론즈 에디셔널 큐브', group: 'additional' },
  { name: '프라임 에디셔널 큐브', group: 'additional' },
  // 카르마
  { name: '카르마 블랙 큐브', group: 'karma' },
  { name: '카르마 화이트 에디셔널 큐브', group: 'karma' },
  { name: '카르마 골드 큐브', group: 'karma' },
  { name: '카르마 실버 큐브', group: 'karma' },
  { name: '카르마 브론즈 에디셔널 큐브', group: 'karma' },
  { name: '카르마 명장의 큐브', group: 'karma' },
  { name: '카르마 장인의 큐브', group: 'karma' },
  { name: '카르마 수상한 에디셔널 큐브', group: 'karma' },
  // 메멘토
  { name: '메멘토 골드 큐브', group: 'memento' },
  { name: '메멘토 실버 큐브', group: 'memento' },
  { name: '메멘토 브론즈 에디셔널 큐브', group: 'memento' },
  // 대적자 · 이벤트
  { name: '대적자의 블랙 큐브', group: 'special' },
  { name: '대적자의 화이트 에디셔널 큐브', group: 'special' },
  { name: '이벤트 링 전용 골드 큐브', group: 'special' },
  { name: '이벤트 링 전용 명장의 큐브', group: 'special' }
]

const CUBE_CATALOG_NAME_SET = new Set(CUBE_CATALOG.map((cube) => cube.name))
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const PULSE_ENHANCER_PATTERN = /펄스\s*인핸서/
const MAX_CUBE_NAME_LENGTH = 80

/** 큐브 이름 비교·저장 키 정규화 (앞뒤·연속 공백 정리) */
export function normalizeCubePriceKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_CUBE_NAME_LENGTH)
}

/** 괄호 부가 표기 제거 (예: "메멘토 골드 큐브 (200제)" → "메멘토 골드 큐브") */
export function stripCubeParenSuffix(name: string): string {
  return normalizeCubePriceKey(name)
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim()
}

function isNonCubeSpecialItem(name: string): boolean {
  return PULSE_ENHANCER_PATTERN.test(name)
}

/**
 * 기록의 큐브 이름을 카탈로그 키로 맞춘다.
 * 괄호 설명(예: "(200제)")만 붙은 카탈로그 큐브면 기본 카탈로그 이름으로 합친다
 */
export function resolveCubeCatalogKey(cubeType: string): string {
  const normalized = normalizeCubePriceKey(cubeType)
  if (!normalized) return ''
  if (CUBE_CATALOG_NAME_SET.has(normalized)) return normalized
  const stripped = stripCubeParenSuffix(normalized)
  if (stripped && CUBE_CATALOG_NAME_SET.has(stripped)) return stripped
  return stripped || normalized
}

/** 저장된 큐브 가격 맵에서 잘못된 키·0 이하·특수 재화를 걸러 정수 메소 맵으로 정리한다 */
export function normalizeCubePrices(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result: Record<string, number> = {}
  for (const [rawKey, rawValue] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeCubePriceKey(rawKey)
    if (!key || DANGEROUS_KEYS.has(key) || isNonCubeSpecialItem(key)) continue
    if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) continue
    const price = Math.min(Math.floor(rawValue), MAX_MESO_AMOUNT)
    if (price <= 0) continue
    result[key] = price
  }
  return result
}

/**
 * 큐브 이름에 등록된 개당 가격(메소)을 찾는다.
 * 1) 정확히 같은 이름 2) 뒤 괄호("(200제)" 등)를 뗀 이름 순으로 찾고, 없으면 0
 */
export function getCubeUnitPrice(
  cubeType: string | null | undefined,
  cubePrices?: Record<string, number>
): number {
  if (!cubeType || !cubePrices) return 0
  const normalized = normalizeCubePriceKey(cubeType)
  if (!normalized || DANGEROUS_KEYS.has(normalized) || isNonCubeSpecialItem(normalized)) return 0

  if (Object.hasOwn(cubePrices, normalized)) {
    const exact = cubePrices[normalized]
    if (typeof exact === 'number' && Number.isFinite(exact) && exact > 0) {
      return Math.min(Math.floor(exact), MAX_MESO_AMOUNT)
    }
  }

  const stripped = stripCubeParenSuffix(normalized)
  if (
    stripped &&
    stripped !== normalized &&
    !DANGEROUS_KEYS.has(stripped) &&
    Object.hasOwn(cubePrices, stripped)
  ) {
    const fallback = cubePrices[stripped]
    if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback > 0) {
      return Math.min(Math.floor(fallback), MAX_MESO_AMOUNT)
    }
  }

  return 0
}

/** 기본 카탈로그에 없는 큐브 이름(불러온 기록 또는 저장된 가격에서 발견된 이름) */
export function collectExtraCubeNames(
  historyCubeTypes: readonly string[],
  savedPrices: Record<string, number>
): string[] {
  const extras = new Set<string>()
  for (const raw of historyCubeTypes) {
    const key = resolveCubeCatalogKey(raw)
    if (!key || DANGEROUS_KEYS.has(key) || isNonCubeSpecialItem(key)) continue
    if (!CUBE_CATALOG_NAME_SET.has(key)) extras.add(key)
  }
  for (const rawKey of Object.keys(savedPrices)) {
    const key = normalizeCubePriceKey(rawKey)
    if (!key || DANGEROUS_KEYS.has(key) || isNonCubeSpecialItem(key)) continue
    if (!CUBE_CATALOG_NAME_SET.has(key)) extras.add(key)
  }
  return Array.from(extras).sort((a, b) => a.localeCompare(b, 'ko'))
}

/** before → after로 바뀐 큐브 가격만 되돌린다 (같은 큐브 가격이 또 바뀌었으면 null) */
export function revertCubePrices(
  before: Record<string, number>,
  after: Record<string, number>,
  current: Record<string, number>
): Record<string, number> | null {
  const prices = revertListChange(
    Object.entries(before),
    Object.entries(after),
    Object.entries(current),
    ([name]) => name
  )
  return prices && Object.fromEntries(prices)
}

/** 두 큐브 가격 맵이 동일한지 비교한다 */
export function areCubePricesEqual(a: Record<string, number>, b: Record<string, number>): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => Object.hasOwn(b, key) && a[key] === b[key])
}
