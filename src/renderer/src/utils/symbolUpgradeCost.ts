import type {
  ExpenseCategory,
  LedgerEntry,
  SymbolEquipment,
  SymbolEquipmentResponse
} from '@shared/types'
import { formatKstDate } from './kstDate'

export const SYMBOL_UPGRADE_CATEGORY: ExpenseCategory = '심볼 업그레이드'

export type SymbolKind = 'arcane' | 'authentic' | 'grand-authentic' | 'prime-authentic'

export interface SymbolCatalogItem {
  name: string
  region: string
  kind: SymbolKind
  maxLevel: number
}

const MESO_SERNIUM = [
  36_500_000, 91_200_000, 160_700_000, 241_900_000, 331_500_000, 426_200_000, 522_900_000,
  618_200_000, 709_000_000, 792_000_000
]
const MESO_ARKUS = [
  41_700_000, 104_800_000, 186_100_000, 282_200_000, 390_000_000, 506_100_000, 627_400_000,
  750_700_000, 872_600_000, 990_000_000
]
const MESO_ODIUM = [
  46_900_000, 118_500_000, 211_500_000, 322_500_000, 448_500_000, 586_000_000, 732_000_000,
  883_200_000, 1_036_200_000, 1_188_000_000
]
const MESO_DOWON = [
  52_200_000, 132_200_000, 236_800_000, 362_800_000, 507_000_000, 666_000_000, 836_600_000,
  1_015_600_000, 1_199_800_000, 1_386_000_000
]
const MESO_ARTERIA = [
  57_400_000, 145_900_000, 262_200_000, 403_200_000, 565_500_000, 745_900_000, 941_200_000,
  1_148_100_000, 1_363_500_000, 1_584_000_000
]
const MESO_CARSION = [
  62_600_000, 159_600_000, 287_600_000, 443_500_000, 624_000_000, 825_800_000, 1_045_800_000,
  1_280_600_000, 1_527_100_000, 1_782_000_000
]
const MESO_TALA = [
  113_600_000, 293_300_000, 535_800_000, 837_700_000, 1_196_000_000, 1_607_200_000, 2_068_300_000,
  2_576_000_000, 3_126_900_000, 3_718_000_000
]
const MESO_GEAR = [
  139_700_000, 361_700_000, 662_700_000, 1_039_300_000, 1_488_500_000, 2_006_800_000, 2_591_200_000,
  3_238_400_000, 3_945_000_000, 4_708_000_000
]
const MESO_SOYOL = [
  1_690_000, 2_130_000, 2_860_000, 3_880_000, 5_220_000, 6_860_000, 8_820_000, 11_100_000,
  13_700_000, 16_650_000, 19_930_000, 23_560_000, 27_540_000, 31_870_000, 36_580_000, 41_650_000,
  47_100_000, 52_930_000, 59_140_000
]

/** 레벨 N → N+1에 필요한 심볼 개수 (N = 1부터) */
const AUTHENTIC_GROWTH = [29, 76, 141, 224, 325, 444, 581, 736, 909, 1100]
const ARCANE_GROWTH = [
  12, 15, 20, 27, 36, 47, 60, 75, 92, 111, 132, 155, 180, 207, 236, 267, 300, 335, 372
]

export const SYMBOL_CATALOG: readonly SymbolCatalogItem[] = [
  { name: '아케인심볼 : 소멸의 여로', region: '소멸의 여로', kind: 'arcane', maxLevel: 20 },
  { name: '아케인심볼 : 츄츄 아일랜드', region: '츄츄 아일랜드', kind: 'arcane', maxLevel: 20 },
  { name: '아케인심볼 : 레헬른', region: '레헬른', kind: 'arcane', maxLevel: 20 },
  { name: '아케인심볼 : 아르카나', region: '아르카나', kind: 'arcane', maxLevel: 20 },
  { name: '아케인심볼 : 모라스', region: '모라스', kind: 'arcane', maxLevel: 20 },
  { name: '아케인심볼 : 에스페라', region: '에스페라', kind: 'arcane', maxLevel: 20 },
  { name: '어센틱심볼 : 세르니움', region: '세르니움', kind: 'authentic', maxLevel: 11 },
  { name: '어센틱심볼 : 아르크스', region: '아르크스', kind: 'authentic', maxLevel: 11 },
  { name: '어센틱심볼 : 오디움', region: '오디움', kind: 'authentic', maxLevel: 11 },
  { name: '어센틱심볼 : 도원경', region: '도원경', kind: 'authentic', maxLevel: 11 },
  { name: '어센틱심볼 : 아르테리아', region: '아르테리아', kind: 'authentic', maxLevel: 11 },
  { name: '어센틱심볼 : 카르시온', region: '카르시온', kind: 'authentic', maxLevel: 11 },
  {
    name: '그랜드 어센틱심볼 : 탈라하트',
    region: '탈라하트',
    kind: 'grand-authentic',
    maxLevel: 11
  },
  {
    name: '그랜드 어센틱심볼 : 기어드락',
    region: '기어드락',
    kind: 'grand-authentic',
    maxLevel: 11
  }
  // 프라임 어센틱심볼은 업그레이드 메소 비용 확인 전까지 빠른 등록 카탈로그에 넣지 않는다
]

export function isGrandAuthenticSymbolName(name: string): boolean {
  return name.includes('탈라하트') || name.includes('기어드락')
}

export function isPrimeAuthenticSymbolName(name: string): boolean {
  return name.includes('프라임') && name.includes('어센틱')
}

/** 어센틱 스펙트럼에서 %로 오르는 능력치 (공격력·마력·주스탯은 고정 수치) */
const SPECTRUM_PERCENT_STATS = new Set([
  '크리티컬 데미지',
  '보스 몬스터 데미지',
  '방어율 무시',
  '데미지'
])

/**
 * 강화한 어센틱 스펙트럼 능력치 이름과 수치 (0레벨은 뺀다, 예: `보스 몬스터 데미지`, `+0.25%`).
 * 심볼을 여러 개 주면 같은 능력치끼리 더한다.
 */
export function authenticSpectrumEffects(
  symbols: readonly Pick<SymbolEquipment, 'symbol_authentic_spectrum'>[]
): { name: string; value: string }[] {
  const totals = new Map<string, number>()
  for (const stat of symbols.flatMap((symbol) => symbol.symbol_authentic_spectrum ?? [])) {
    if (stat.stat_level <= 0) continue
    totals.set(stat.stat_name, (totals.get(stat.stat_name) ?? 0) + (Number(stat.stat_value) || 0))
  }
  return [...totals].map(([name, total]) => ({
    name,
    value: SPECTRUM_PERCENT_STATS.has(name) ? `+${total.toFixed(2)}%` : `+${total.toLocaleString()}`
  }))
}

/** 어센틱 계열 전체(어센틱·그랜드 어센틱·프라임 어센틱) */
export function isAuthenticSymbolName(name: string): boolean {
  return name.includes('어센틱') || isGrandAuthenticSymbolName(name)
}

export function isArcaneSymbolName(name: string): boolean {
  return name.includes('아케인')
}

export function getSymbolMaxLevel(name: string): number {
  return isAuthenticSymbolName(name) ? 11 : 20
}

/** `아케인심볼 : 소멸의 여로` → `소멸의 여로` */
export function symbolRegionName(name: string): string {
  const index = name.indexOf(':')
  return index >= 0 ? name.slice(index + 1).trim() : name
}

function getArcaneMult(symbolName: string): number {
  if (symbolName.includes('츄츄') || symbolName.includes('아르카나')) return 1_930_000 / 1_690_000
  if (symbolName.includes('레헬른') || symbolName.includes('모라스')) return 2_170_000 / 1_690_000
  if (symbolName.includes('에스페라')) return 2_430_000 / 1_690_000
  return 1
}

function getAuthMesoTable(symbolName: string): number[] {
  if (symbolName.includes('기어드락')) return MESO_GEAR
  if (symbolName.includes('탈라하트')) return MESO_TALA
  if (symbolName.includes('카르시온')) return MESO_CARSION
  if (symbolName.includes('아르테리아')) return MESO_ARTERIA
  if (symbolName.includes('도원경')) return MESO_DOWON
  if (symbolName.includes('오디움')) return MESO_ODIUM
  if (symbolName.includes('아르크스')) return MESO_ARKUS
  return MESO_SERNIUM
}

/** 현재 레벨(`level`)에서 다음 레벨(`level + 1`)로 올리는 데 필요한 메소 */
export function calcSymbolNextLevelMeso(level: number, symbolName: string): number {
  const maxLevel = getSymbolMaxLevel(symbolName)
  if (!Number.isInteger(level) || level < 1 || level >= maxLevel) return 0
  // 프라임 어센틱심볼은 업그레이드 메소 비용이 확인되지 않아 임의 테이블로 계산하지 않는다
  if (isPrimeAuthenticSymbolName(symbolName)) return 0
  const idx = level - 1
  if (isAuthenticSymbolName(symbolName)) {
    const table = getAuthMesoTable(symbolName)
    return table[idx] ?? 0
  }
  const base = MESO_SOYOL[idx]
  if (base === undefined) return 0
  return Math.round(base * getArcaneMult(symbolName))
}

/** `fromLevel` → `toLevel` 구간 심볼 업그레이드 정가 메소 합계 (신규 0→1 획득 비용은 0원) */
export function calcSymbolRangeMeso(
  symbolName: string,
  fromLevel: number,
  toLevel: number
): number {
  const maxLevel = getSymbolMaxLevel(symbolName)
  const start = Math.max(1, Math.floor(fromLevel))
  const end = Math.min(maxLevel, Math.floor(toLevel))
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return 0
  let total = 0
  for (let lv = start; lv < end; lv += 1) {
    total += calcSymbolNextLevelMeso(lv, symbolName)
  }
  return total
}

/** 현재 레벨에서 다음 레벨로 올리는 데 필요한 심볼 개수 (만렙이면 0) */
export function getSymbolRequiredGrowth(level: number, symbolName: string): number {
  // 프라임 어센틱심볼은 레벨별 필요 개수가 확인되지 않아 어센틱 표로 계산하지 않는다
  if (isPrimeAuthenticSymbolName(symbolName)) return 0
  const table = isAuthenticSymbolName(symbolName) ? AUTHENTIC_GROWTH : ARCANE_GROWTH
  return table[level - 1] ?? 0
}

/** 지금 모은 심볼 개수(`growth`)로 올릴 수 있는 가장 높은 레벨 (못 올리면 현재 레벨) */
export function getSymbolReachableLevel(symbolName: string, level: number, growth: number): number {
  const maxLevel = getSymbolMaxLevel(symbolName)
  let reachable = level
  let remaining = growth
  while (reachable < maxLevel) {
    const required = getSymbolRequiredGrowth(reachable, symbolName)
    if (required <= 0 || remaining < required) break
    remaining -= required
    reachable += 1
  }
  return reachable
}

export function formatSymbolUpgradeMemo(
  symbolName: string,
  fromLevel: number,
  toLevel: number
): string {
  const start = Math.max(1, Math.floor(fromLevel))
  const end = Math.floor(toLevel)
  return `${symbolName} ${start}→${end}레벨`
}

export interface SymbolUpgradeDraft {
  key: string
  symbolName: string
  symbolIcon?: string
  characterName: string
  fromLevel: number
  toLevel: number
  /** 전날 스냅샷에 없던 심볼(신규 장착·재장착 가능성) — 기본 체크 해제 */
  isNewEquip: boolean
  baseCost: number
  description: string
  date: string
}

/**
 * 넥슨 Open API 심볼 응답에서 심볼 배열을 추출한다.
 * 데이터가 없는 날짜에 HTTP 200으로 `{ character_class: null, symbol: [] }`가 오면 null을 반환한다.
 */
export function parseSymbolEquipmentResponse(raw: unknown): SymbolEquipment[] | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const { character_class: characterClass, symbol } = raw as Partial<SymbolEquipmentResponse>
  if (!Array.isArray(symbol)) return null
  if (!characterClass && symbol.length === 0) return null
  return symbol
}

/** 전날 vs 당일 심볼 레벨을 비교해 업그레이드 비용이 발생한 초안 목록을 만든다 */
export function buildSymbolUpgradeDrafts(
  beforeSymbols: readonly SymbolEquipment[],
  afterSymbols: readonly SymbolEquipment[],
  characterName: string,
  dateIso: string
): SymbolUpgradeDraft[] {
  // 전날 비교 기준 심볼이 하나도 없으면 전체 심볼을 신규 장착(0→N)으로 오탐하지 않는다
  if (beforeSymbols.length === 0) return []

  const beforeLevelByName = new Map<string, number>()
  for (const symbol of beforeSymbols) {
    beforeLevelByName.set(
      symbol.symbol_name,
      Math.max(beforeLevelByName.get(symbol.symbol_name) ?? 0, symbol.symbol_level)
    )
  }

  const drafts: SymbolUpgradeDraft[] = []
  for (const after of afterSymbols) {
    const beforeLevel = beforeLevelByName.get(after.symbol_name) ?? 0
    if (after.symbol_level <= beforeLevel) continue
    const baseCost = calcSymbolRangeMeso(after.symbol_name, beforeLevel, after.symbol_level)
    if (baseCost <= 0) continue
    const startLevel = Math.max(1, beforeLevel)
    drafts.push({
      key: `symbol::${characterName}::${after.symbol_name}::${startLevel}::${after.symbol_level}`,
      symbolName: after.symbol_name,
      symbolIcon: after.symbol_icon || undefined,
      characterName,
      fromLevel: startLevel,
      toLevel: after.symbol_level,
      isNewEquip: beforeLevel === 0,
      baseCost,
      description: formatSymbolUpgradeMemo(after.symbol_name, beforeLevel, after.symbol_level),
      date: dateIso
    })
  }
  return drafts.sort((a, b) => b.baseCost - a.baseCost)
}

/** 같은 날·캐릭터·심볼 업그레이드 메모가 이미 가계부에 등록됐는지 확인한다 (할인 금액 수정도 중복 차단) */
export function isSymbolDraftRegistered(
  draft: SymbolUpgradeDraft,
  characterId: string | undefined,
  entries: readonly LedgerEntry[],
  dateKst: string
): boolean {
  return entries.some(
    (entry) =>
      entry.type === 'expense' &&
      entry.category === SYMBOL_UPGRADE_CATEGORY &&
      (entry.characterId || undefined) === characterId &&
      entry.description === draft.description &&
      formatKstDate(new Date(entry.date)) === dateKst
  )
}
