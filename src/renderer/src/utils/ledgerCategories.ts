import type { ExpenseCategory, IncomeCategory, LedgerCategory } from '@shared/types'
import { RENAMED_LEDGER_CATEGORIES, migrateLedgerCategoryName } from '@shared/ledgerMigration'

// 가계부 카테고리: 앱 기본 카테고리 + 사용자가 만든 카테고리 (설정 ledgerCategories, 수입·지출별)

export type LedgerType = 'income' | 'expense'

/** 사용자가 만든 카테고리 (수입·지출별, 만든 순서) */
export interface LedgerCategoryLists {
  income: string[]
  expense: string[]
}

export const EMPTY_LEDGER_CATEGORIES: LedgerCategoryLists = { income: [], expense: [] }

/** 수입·지출 모두 맨 끝에 두는 카테고리 (만든 카테고리를 지우면 그 기록이 여기로 옮겨진다) */
export const OTHER_CATEGORY = '기타'

/**
 * 자산 보정 수입·지출 (대시보드 목표 자산 보정이 계산한 금액과 실제 보유 메소의 차이로 만든다, 직접 고르는 목록에는 없다).
 * 수입·지출 모두 만든 카테고리 뒤, '기타' 바로 앞에 두고 고정 색을 써서 다른 카테고리의 자리·색을 밀지 않는다
 */
export const ASSET_CORRECTION_CATEGORY = '자산 보정'

// ── 수입 카테고리 ──────────────────────────────────────
export const INCOME_CATEGORIES: IncomeCategory[] = [
  '사냥',
  '아이템 판매',
  '주화 판매',
  '솔 에르다 조각 판매',
  '메이플포인트 환전',
  ASSET_CORRECTION_CATEGORY,
  OTHER_CATEGORY
]

// ── 지출 카테고리 ──────────────────────────────────────
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  '스타포스 강화',
  '잠재능력 재설정',
  '어빌리티 재설정',
  '주문서 강화',
  '아이템 구매',
  '심볼 업그레이드',
  '솔 에르다 조각 구매',
  '메이플포인트 환전',
  ASSET_CORRECTION_CATEGORY,
  OTHER_CATEGORY
]

/** 만든 카테고리 이름 최대 글자 수 (기본 카테고리 중 가장 긴 '솔 에르다 조각 판매'보다 조금 길게) */
export const LEDGER_CATEGORY_NAME_MAX_LENGTH = 12

/** 저장된 카테고리 이름을 지금 이름으로 (불러올 때 쓴다) */
export function currentCategoryName(category: LedgerCategory, type?: LedgerType): LedgerCategory {
  return migrateLedgerCategoryName(category, type)
}

/** 아주 예전 카테고리 → 집계·목록에서 묶을 지금 카테고리 (기록은 바꾸지 않는다) */
const LEGACY_CATEGORIES: Readonly<Record<string, LedgerCategory>> = {
  ...RENAMED_LEDGER_CATEGORIES,
  // 레거시 수입
  '보스 재획': '사냥',
  '보스 결정석': '사냥',
  '사냥 메소': '사냥',
  '경매장 수익': '아이템 판매',
  '이벤트 보상': OTHER_CATEGORY,
  // 레거시 지출
  강화: '스타포스 강화',
  '잠재능력 세공': '잠재능력 재설정',
  작: '주문서 강화',
  코디: '아이템 구매',
  '코디 구매': '아이템 구매',
  소모품: OTHER_CATEGORY,
  '소모품 구매': OTHER_CATEGORY,
  '큐브 구매': '잠재능력 재설정'
}

/** 집계·목록에 쓸 카테고리 이름 (예전 이름은 지금 카테고리로 묶는다, 지출의 '사냥'·'아이템 판매'도) */
export function displayCategoryName(category: LedgerCategory, type: LedgerType): LedgerCategory {
  if (type === 'expense' && category === '아이템 판매') return '아이템 구매'
  if (type === 'expense' && category === '사냥') return OTHER_CATEGORY
  return LEGACY_CATEGORIES[category] ?? category
}

function builtInCategoriesOf(type: LedgerType): readonly string[] {
  return type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
}

/**
 * 만든 카테고리로 쓸 수 없는 이름: 수입·지출 기본 카테고리와 예전 이름
 * (예전 이름은 다른 카테고리로 묶여 보이므로 — 지출 '사냥'은 '기타'로 보인다)
 */
const RESERVED_NAMES: ReadonlySet<string> = new Set([
  ...INCOME_CATEGORIES,
  ...EXPENSE_CATEGORIES,
  ...Object.keys(LEGACY_CATEGORIES),
  '보스 결정'
])

/** 카테고리 자리·색 순서: 기본 카테고리 뒤에 만든 카테고리, 그 뒤 '자산 보정'·'기타' (고르는 목록은 selectableLedgerCategoriesOf) */
export function ledgerCategoriesOf(
  type: LedgerType,
  custom: LedgerCategoryLists
): LedgerCategory[] {
  const builtIn = builtInCategoriesOf(type).filter(
    (name) => name !== OTHER_CATEGORY && name !== ASSET_CORRECTION_CATEGORY
  )
  return [...builtIn, ...custom[type], ASSET_CORRECTION_CATEGORY, OTHER_CATEGORY]
}

/** 새 항목·프리셋에서 고르는 카테고리 — 자산 보정은 목표 자산 보정만 만들므로 뺀다 */
export function selectableLedgerCategoriesOf(
  type: LedgerType,
  custom: LedgerCategoryLists
): LedgerCategory[] {
  return ledgerCategoriesOf(type, custom).filter((name) => name !== ASSET_CORRECTION_CATEGORY)
}

/**
 * 라이트 모드 색상(°)마다 채도 — 그 밝기(+0.02 여유)에서 화면(sRGB)이 낼 수 있는 가장 진한 채도의 95%(최대 0.21).
 * 16색이 같은 비율로 진해 한 벌로 어울리고 물빠져 보이지 않는다. 예전에는 모두 0.13으로 맞춰
 * 낼 수 있는 채도가 가장 낮은 청록(0.11~0.13)에 끌려 빨강·보라·자두까지 흐려 보였다(2026-11-18)
 */
const CHART_CHROMA: Readonly<Record<number, number>> = {
  2.5: 0.21,
  25: 0.21,
  47.5: 0.139,
  70: 0.158,
  92.5: 0.149,
  115: 0.165,
  137.5: 0.21,
  160: 0.165,
  182.5: 0.13,
  205: 0.124,
  227.5: 0.141,
  250: 0.166,
  272.5: 0.194,
  295: 0.21,
  317.5: 0.21,
  340: 0.21
}

/**
 * 다크 모드 색상(°)마다 채도 — 다크 밝기(CHART_LIGHTNESS.dark)에서 낼 수 있는 가장 진한 채도의 95%(최대 0.2).
 * 테마가 밝기를 +0.02 올려도 화면 색 범위 안에 들도록 0.02 더 밝은 기준으로 잡았다
 */
const CHART_CHROMA_DARK: Readonly<Record<number, number>> = {
  2.5: 0.2,
  25: 0.197,
  47.5: 0.118,
  70: 0.154,
  92.5: 0.155,
  115: 0.172,
  137.5: 0.2,
  160: 0.171,
  182.5: 0.135,
  205: 0.129,
  227.5: 0.124,
  250: 0.166,
  272.5: 0.16,
  295: 0.18,
  317.5: 0.2,
  340: 0.2
}

/**
 * 밝기 두 단계 [짙은 쪽, 밝은 쪽]. 라이트는 Tailwind 500 정도, 다크는 어두운 카드 위에서 가라앉지 않게 더 밝게
 * (Tailwind 400 정도). 예전 라이트 밝기(0.52·0.66)는 빨강·파랑·보라가 칙칙했고, 다크에서는 더 탁해 보였다 (2026-11-18)
 */
const CHART_LIGHTNESS = { light: [0.6, 0.75], dark: [0.66, 0.78] } as const

const round3 = (value: number): number => Math.round(value * 1000) / 1000

/**
 * 카테고리 색 한 칸: OKLCH 색상(°)과 밝기 단계. 밝기는 두 단계 — 노랑·초록·청록 쪽(45°~235°)은 밝게,
 * 빨강·파랑·보라·자두 쪽은 짙게(노랑을 짙게 하면 갈색·올리브로 탁해진다). 밝기는 CHART_LIGHTNESS,
 * 채도는 CHART_CHROMA(라이트)·CHART_CHROMA_DARK(다크).
 * 기본 8색은 색상환을 45°씩, 더 쓰는 8색은 그 사이(22.5°씩 비켜)를 채운다.
 * 테마마다 채도 배율·밝기 이동(--chart-c·--chart-l, themes.css·커스텀은 themePalette.ts)으로 톤을 맞춘다
 */
function chartColor(hue: number): string {
  const step = hue >= 45 && hue <= 235 ? 1 : 0
  const light = CHART_LIGHTNESS.light[step]
  const lightToDark = round3(CHART_LIGHTNESS.dark[step] - light)
  const chroma = CHART_CHROMA[hue]
  const chromaToDark = round3(CHART_CHROMA_DARK[hue] - chroma)
  // --chart-dark는 다크 모드에서 1(index.css) — 라이트 값에서 다크 값으로 넘어간다
  return `oklch(calc(${light} + ${lightToDark} * var(--chart-dark, 0) + var(--chart-l, 0)) calc((${chroma} + ${chromaToDark} * var(--chart-dark, 0)) * var(--chart-c, 1)) ${hue})`
}

/**
 * 카테고리 색 (도넛 조각·범례 점·타임라인 아이콘). 카테고리마다 고정 — 금액 순위가 바뀌어도 같은 색이고,
 * 한 도넛 안에서 같은 색이 두 번 나오지 않는다(만든 카테고리 최대 LEDGER_CUSTOM_CATEGORY_MAX개까지 색이 모자라지 않는다).
 * 고를 수 있는 순서(ledgerCategoriesOf)의 n번째 카테고리가 n번째 색이고, 기타는 회색이다. 도넛도 카테고리 순서로
 * 그리므로 이 순서가 곧 이웃 조각 색이다 — 만든 카테고리를 다 채운 고리(마지막 → 처음 포함)의 이웃 색 거리를
 * dataviz 검증 스크립트로 확인했다 — 라이트 색은 화이트 표면(색각 이상 ΔE 14.7·정상 시각 ΔE 25.8),
 * 다크 색은 다크 표면(색각 이상 ΔE 12.3·정상 시각 ΔE 24.2) (2026-11-18).
 * 수입: 사냥 초록·아이템 판매 파랑·주화 금색·솔 에르다 보라·메이플포인트 청록, 지출: 스타포스 금색(별)·잠재능력 자두·
 * 어빌리티 라임·주문서 빨강·아이템 구매 파랑·심볼 초록·솔 에르다 조각 구매 보라·메이플포인트 청록. 순서를 바꾸면 검증을 다시 한다
 */
const LEDGER_CATEGORY_HUES: Readonly<Record<LedgerType, readonly number[]>> = {
  income: [160, 250, 70, 295, 205, 25, 115, 340, 92.5, 2.5, 227.5, 47.5, 272.5],
  expense: [
    70, 340, 115, 25, 250, 160, 295, 205, 47.5, 227.5, 92.5, 2.5, 137.5, 272.5, 182.5, 317.5
  ]
}

export const LEDGER_CATEGORY_PALETTE: Readonly<Record<LedgerType, readonly string[]>> = {
  income: LEDGER_CATEGORY_HUES.income.map(chartColor),
  expense: LEDGER_CATEGORY_HUES.expense.map(chartColor)
}

/** 종류마다 만들 수 있는 카테고리 수 — 기본 카테고리와 합쳐도 카테고리 색(수입 13·지출 16)이 겹치지 않게 */
export const LEDGER_CUSTOM_CATEGORY_MAX = 8

/** 기타·알 수 없는 카테고리 색 */
export const OTHER_CATEGORY_COLOR = 'var(--color-slate-400)'

/** 자산 보정 카테고리 색 — 카테고리 색 자리를 쓰지 않는 고정 색 (기타보다 짙은 회색) */
export const ASSET_CORRECTION_CATEGORY_COLOR = 'var(--color-slate-600)'

/** 카테고리의 고정 자리 (고를 수 있는 순서, 기타·알 수 없는 이름은 맨 뒤) */
export function ledgerCategoryOrder(
  type: LedgerType,
  category: string,
  custom: LedgerCategoryLists
): number {
  const order = ledgerCategoriesOf(type, custom)
  const index = category === OTHER_CATEGORY ? -1 : order.indexOf(category)
  return index >= 0 ? index : order.length
}

/** 카테고리 색 — 자리 순서대로 그 종류의 색을 쓰고, 자산 보정은 고정 색, 기타·알 수 없는 이름은 회색 */
export function ledgerCategoryColor(
  type: LedgerType,
  category: string,
  custom: LedgerCategoryLists
): string {
  if (category === ASSET_CORRECTION_CATEGORY) return ASSET_CORRECTION_CATEGORY_COLOR
  const order = ledgerCategoryOrder(type, category, custom)
  if (order >= ledgerCategoriesOf(type, custom).length - 2) return OTHER_CATEGORY_COLOR
  // 만든 카테고리는 최대 LEDGER_CUSTOM_CATEGORY_MAX개라 색이 모자라지 않는다 (예전에 더 만들어 둔 목록만 회색)
  return LEDGER_CATEGORY_PALETTE[type][order] ?? OTHER_CATEGORY_COLOR
}

/**
 * 작은 카테고리 아이콘 색 — 라이트 모드에서는 카테고리 색에 검정을 18% 섞어 짙게 한다.
 * 도넛 밝기(노랑·청록 0.75)를 그대로 쓰면 옅은 뱃지 위 13px 아이콘이 흐려(대비 약 2:1) 3:1 이상이 되게 한다
 * (25%는 너무 짙어 18%로 — 최소 3.2:1).
 * 다크 모드(--chart-dark: 1)는 섞지 않는다
 */
export function ledgerCategoryIconColor(
  type: LedgerType,
  category: string,
  custom: LedgerCategoryLists
): string {
  const color = ledgerCategoryColor(type, category, custom)
  return `color-mix(in oklab, ${color} calc(82% + 18% * var(--chart-dark, 0)), black)`
}

/** 사용자가 만든 카테고리인지 */
export function isCustomCategory(
  type: LedgerType,
  category: string,
  custom: LedgerCategoryLists
): boolean {
  return custom[type].includes(category)
}

/**
 * 만들 카테고리 이름을 확인한다. 쓸 수 없으면 화면에 띄울 문구, 쓸 수 있으면 null.
 * 이름 바꾸기면 바꾸기 전 이름(except)과 같은 이름은 허용한다
 */
export function ledgerCategoryNameError(
  name: string,
  type: LedgerType,
  custom: LedgerCategoryLists,
  except?: string
): string | null {
  const trimmed = name.trim()
  if (!trimmed) return '이름을 입력하세요'
  if (trimmed.length > LEDGER_CATEGORY_NAME_MAX_LENGTH)
    return `${LEDGER_CATEGORY_NAME_MAX_LENGTH}자까지`
  if (trimmed === except) return null
  return RESERVED_NAMES.has(trimmed) || custom[type].includes(trimmed) ? '이미 있는 이름' : null
}

/** 저장된 만든 카테고리 목록에서 잘못된 값(문자열 아님·빈 이름·기본 카테고리와 겹침·중복)을 뺀다 */
export function normalizeLedgerCategories(value: unknown): LedgerCategoryLists {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const listOf = (type: LedgerType): string[] => {
    const raw = Array.isArray(source[type]) ? (source[type] as unknown[]) : []
    const names: string[] = []
    for (const item of raw) {
      if (typeof item !== 'string') continue
      const name = item.trim().slice(0, LEDGER_CATEGORY_NAME_MAX_LENGTH)
      if (!name || RESERVED_NAMES.has(name) || names.includes(name)) continue
      names.push(name)
    }
    return names
  }
  return { income: listOf('income'), expense: listOf('expense') }
}

/** 만든 카테고리 목록에 이름을 더한다 (쓸 수 없는 이름이면 그대로) */
export function withAddedCategory(
  lists: LedgerCategoryLists,
  type: LedgerType,
  name: string
): LedgerCategoryLists {
  if (!canAddLedgerCategory(type, lists)) return lists
  if (ledgerCategoryNameError(name, type, lists) !== null) return lists
  return { ...lists, [type]: [...lists[type], name.trim()] }
}

/** 그 종류에 카테고리를 더 만들 수 있는지 (최대 LEDGER_CUSTOM_CATEGORY_MAX개) */
export function canAddLedgerCategory(type: LedgerType, lists: LedgerCategoryLists): boolean {
  return lists[type].length < LEDGER_CUSTOM_CATEGORY_MAX
}

/** 만든 카테고리 이름을 바꾼다 (자리는 그대로, 쓸 수 없는 이름이거나 없는 카테고리면 그대로) */
export function withRenamedCategory(
  lists: LedgerCategoryLists,
  type: LedgerType,
  from: string,
  to: string
): LedgerCategoryLists {
  if (!lists[type].includes(from)) return lists
  if (ledgerCategoryNameError(to, type, lists, from) !== null) return lists
  const name = to.trim()
  return { ...lists, [type]: lists[type].map((item) => (item === from ? name : item)) }
}

/** 만든 카테고리를 목록에서 뺀다 */
export function withRemovedCategory(
  lists: LedgerCategoryLists,
  type: LedgerType,
  name: string
): LedgerCategoryLists {
  if (!lists[type].includes(name)) return lists
  return { ...lists, [type]: lists[type].filter((item) => item !== name) }
}
