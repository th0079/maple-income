import { describe, expect, it } from 'vitest'
import {
  EMPTY_LEDGER_CATEGORIES,
  LEDGER_CATEGORY_NAME_MAX_LENGTH,
  LEDGER_CATEGORY_PALETTE,
  LEDGER_CUSTOM_CATEGORY_MAX,
  canAddLedgerCategory,
  ledgerCategoryIconColor,
  OTHER_CATEGORY_COLOR,
  ASSET_CORRECTION_CATEGORY_COLOR,
  currentCategoryName,
  ledgerCategoryColor,
  ledgerCategoryOrder,
  displayCategoryName,
  ledgerCategoriesOf,
  selectableLedgerCategoriesOf,
  ledgerCategoryNameError,
  normalizeLedgerCategories,
  withAddedCategory,
  withRemovedCategory,
  withRenamedCategory,
  type LedgerCategoryLists
} from './ledgerCategories'

const lists = (income: string[] = [], expense: string[] = []): LedgerCategoryLists => ({
  income,
  expense
})

describe('예전 카테고리 이름', () => {
  it("'기타 수입'·'기타 지출'은 '기타'로, '스킬코어 강화'는 '솔 에르다 조각 구매'로 바꿔 불러온다 (그 밖의 이름은 그대로)", () => {
    expect(currentCategoryName('기타 수입')).toBe('기타')
    expect(currentCategoryName('기타 지출')).toBe('기타')
    expect(currentCategoryName('스킬코어 강화')).toBe('솔 에르다 조각 구매')
    expect(currentCategoryName('스킬코어 강화', 'expense')).toBe('솔 에르다 조각 구매')
    expect(currentCategoryName('스킬코어 강화', 'income')).toBe('스킬코어 강화')
    expect(currentCategoryName('사냥')).toBe('사냥')
    expect(currentCategoryName('레이드 보상')).toBe('레이드 보상')
  })

  it('집계에서는 아주 예전 이름도 지금 카테고리로 묶는다 (지출의 사냥·아이템 판매·스킬코어 강화 포함)', () => {
    expect(displayCategoryName('이벤트 보상', 'income')).toBe('기타')
    expect(displayCategoryName('소모품', 'expense')).toBe('기타')
    expect(displayCategoryName('강화', 'expense')).toBe('스타포스 강화')
    expect(displayCategoryName('스킬코어 강화', 'expense')).toBe('솔 에르다 조각 구매')
    expect(displayCategoryName('사냥', 'income')).toBe('사냥')
    expect(displayCategoryName('사냥', 'expense')).toBe('기타')
    expect(displayCategoryName('아이템 판매', 'expense')).toBe('아이템 구매')
    expect(displayCategoryName('기타', 'expense')).toBe('기타')
    expect(displayCategoryName('레이드 보상', 'income')).toBe('레이드 보상')
  })
})

describe('고를 수 있는 카테고리', () => {
  it('만든 카테고리는 자산 보정·기타 앞에, 만든 순서대로', () => {
    const custom = lists(['레이드 보상', '이벤트 상자'], ['코인샵'])
    expect(ledgerCategoriesOf('income', custom)).toEqual([
      '사냥',
      '아이템 판매',
      '주화 판매',
      '솔 에르다 조각 판매',
      '메이플포인트 환전',
      '레이드 보상',
      '이벤트 상자',
      '자산 보정',
      '기타'
    ])
    const expenseCategories = ledgerCategoriesOf('expense', custom)
    expect(expenseCategories).not.toContain('스킬코어 강화')
    expect(expenseCategories).toContain('솔 에르다 조각 구매')
    expect(expenseCategories.slice(-3)).toEqual(['코인샵', '자산 보정', '기타'])
    expect(ledgerCategoriesOf('expense', EMPTY_LEDGER_CATEGORIES).at(-1)).toBe('기타')
  })
})

describe('카테고리 색·자리', () => {
  const hueOf = (color: string): number => Number(color.match(/ (\d+(?:\.\d+)?)\)$/)?.[1])
  const none = EMPTY_LEDGER_CATEGORIES
  const full = lists(
    Array.from({ length: LEDGER_CUSTOM_CATEGORY_MAX }, (_, i) => `수입${i + 1}`),
    Array.from({ length: LEDGER_CUSTOM_CATEGORY_MAX }, (_, i) => `지출${i + 1}`)
  )

  it('뜻 있는 카테고리 색: 사냥 초록·아이템 판매 파랑·주화 금색·솔 에르다 보라, 스타포스 금색, 메이플포인트는 수입·지출 같은 색', () => {
    expect(hueOf(ledgerCategoryColor('income', '사냥', none))).toBe(160)
    expect(hueOf(ledgerCategoryColor('income', '아이템 판매', none))).toBe(250)
    expect(hueOf(ledgerCategoryColor('income', '주화 판매', none))).toBe(70)
    expect(hueOf(ledgerCategoryColor('income', '솔 에르다 조각 판매', none))).toBe(295)
    expect(hueOf(ledgerCategoryColor('expense', '스타포스 강화', none))).toBe(70)
    expect(hueOf(ledgerCategoryColor('expense', '아이템 구매', none))).toBe(250)
    expect(hueOf(ledgerCategoryColor('expense', '심볼 업그레이드', none))).toBe(160)
    expect(hueOf(ledgerCategoryColor('expense', '솔 에르다 조각 구매', none))).toBe(295)
    expect(hueOf(ledgerCategoryColor('expense', '메이플포인트 환전', none))).toBe(205)
    expect(ledgerCategoryColor('income', '솔 에르다 조각 판매', none)).toBe(
      ledgerCategoryColor('expense', '솔 에르다 조각 구매', none)
    )
    expect(ledgerCategoryColor('income', '메이플포인트 환전', none)).toBe(
      ledgerCategoryColor('expense', '메이플포인트 환전', none)
    )
    expect(ledgerCategoryColor('income', '기타', none)).toBe(OTHER_CATEGORY_COLOR)
    expect(ledgerCategoryColor('income', '모르는 이름', none)).toBe(OTHER_CATEGORY_COLOR)
    expect(ledgerCategoryOrder('income', '사냥', none)).toBe(0)
    expect(ledgerCategoryOrder('income', '기타', none)).toBeGreaterThan(
      ledgerCategoryOrder('income', '메이플포인트 환전', none)
    )
  })

  it('만든 카테고리를 최대로 채워도 한 도넛 안에서 같은 색이 두 번 나오지 않는다', () => {
    for (const type of ['income', 'expense'] as const) {
      // 자산 보정·기타는 고정 색이라 카테고리 색 자리를 쓰지 않는다
      const names = ledgerCategoriesOf(type, full).slice(0, -2)
      const colors = names.map((name) => ledgerCategoryColor(type, name, full))
      expect(colors).not.toContain(OTHER_CATEGORY_COLOR)
      expect(colors).not.toContain(ASSET_CORRECTION_CATEGORY_COLOR)
      expect(new Set(colors).size, type).toBe(names.length)
      expect(LEDGER_CATEGORY_PALETTE[type]).toHaveLength(names.length)
    }
  })

  it('자산 보정은 직접 고르는 목록에는 없다 (자리·색 순서는 그대로)', () => {
    const custom = lists(['레이드 보상'], ['코인샵'])
    for (const type of ['income', 'expense'] as const) {
      expect(selectableLedgerCategoriesOf(type, custom)).toEqual(
        ledgerCategoriesOf(type, custom).filter((name) => name !== '자산 보정')
      )
      expect(selectableLedgerCategoriesOf(type, custom).at(-1)).toBe('기타')
    }
  })

  it('자산 보정은 만든 카테고리 뒤·기타 앞 자리이고, 직접 만든 같은 이름은 불러올 때 뺀다', () => {
    const custom = lists(['레이드 보상'], [])
    expect(ledgerCategoryOrder('income', '자산 보정', custom)).toBe(
      ledgerCategoryOrder('income', '레이드 보상', custom) + 1
    )
    expect(ledgerCategoryOrder('income', '자산 보정', custom)).toBeLessThan(
      ledgerCategoryOrder('income', '기타', custom)
    )
    expect(
      normalizeLedgerCategories({ income: ['자산 보정', '레이드 보상'], expense: [] })
    ).toEqual(custom)
  })

  it('자산 보정은 만든 카테고리 수와 상관없이 고정 색이고, 만든 카테고리 색을 밀지 않는다', () => {
    for (const type of ['income', 'expense'] as const) {
      expect(ledgerCategoryColor(type, '자산 보정', none)).toBe(ASSET_CORRECTION_CATEGORY_COLOR)
      expect(ledgerCategoryColor(type, '자산 보정', full)).toBe(ASSET_CORRECTION_CATEGORY_COLOR)
      expect(ledgerCategoryColor(type, '기타', none)).toBe(OTHER_CATEGORY_COLOR)
    }
    expect(ledgerCategoryNameError('자산 보정', 'income', none)).toBe('이미 있는 이름')
  })

  it('밝기는 두 단계 (노랑·초록·청록 쪽만 밝게), 채도는 색마다 낼 수 있는 만큼 진하게, 테마 톤 변수를 읽는다', () => {
    // oklch(calc(L + dL * var(--chart-dark, 0) + var(--chart-l, 0)) calc((C + dC * var(--chart-dark, 0)) * var(--chart-c, 1)) H)
    const parse = (color: string): { light: number[]; dark: number[] } => {
      const m = color.match(
        /^oklch\(calc\(([\d.]+) \+ (-?[\d.]+) \* var\(--chart-dark, 0\) \+ var\(--chart-l, 0\)\) calc\(\(([\d.]+) \+ (-?[\d.]+) \* var\(--chart-dark, 0\)\) \* var\(--chart-c, 1\)\) [\d.]+\)$/
      )
      expect(m, color).not.toBeNull()
      const [l, dl, c, dc] = m!.slice(1, 5).map(Number)
      return {
        light: [l, c],
        dark: [Math.round((l + dl) * 1000) / 1000, Math.round((c + dc) * 1000) / 1000]
      }
    }
    for (const color of [...LEDGER_CATEGORY_PALETTE.income, ...LEDGER_CATEGORY_PALETTE.expense]) {
      const hue = hueOf(color)
      const bright = hue >= 45 && hue <= 235
      const { light, dark } = parse(color)
      expect(light[0], `${hue}`).toBe(bright ? 0.75 : 0.6)
      expect(light[1], `${hue}`).toBeGreaterThanOrEqual(0.1)
      expect(light[1], `${hue}`).toBeLessThanOrEqual(0.21)
      // 다크 모드는 어두운 카드 위에서 가라앉지 않게 밝게 (Tailwind 400 정도)
      expect(dark[0], `${hue}`).toBe(bright ? 0.78 : 0.66)
      expect(dark[1], `${hue}`).toBeGreaterThanOrEqual(0.1)
      expect(dark[1], `${hue}`).toBeLessThanOrEqual(0.2)
    }
    // 예전처럼 모두 0.13으로 흐리지 않다 — 빨강·보라·자두는 진하게
    for (const hue of ['25', '295', '340']) {
      const color = LEDGER_CATEGORY_PALETTE.expense.find((c) => c.endsWith(` ${hue})`))!
      expect(parse(color).light[1], hue).toBeGreaterThanOrEqual(0.2)
    }
  })

  it('작은 아이콘 색은 라이트 모드에서만 검정을 섞어 짙게 (다크 모드는 카테고리 색 그대로)', () => {
    const color = ledgerCategoryColor('income', '주화 판매', none)
    expect(ledgerCategoryIconColor('income', '주화 판매', none)).toBe(
      `color-mix(in oklab, ${color} calc(82% + 18% * var(--chart-dark, 0)), black)`
    )
  })

  it('만든 카테고리는 종류마다 최대 개수까지만', () => {
    expect(canAddLedgerCategory('income', full)).toBe(false)
    expect(withAddedCategory(full, 'income', '하나 더')).toBe(full)
    expect(canAddLedgerCategory('income', none)).toBe(true)
  })
})

describe('만들 카테고리 이름 확인', () => {
  const custom = lists(['레이드 보상'], [])

  it('빈 이름·너무 긴 이름·이미 있는 이름은 쓸 수 없다', () => {
    expect(ledgerCategoryNameError('  ', 'income', custom)).toBe('이름을 입력하세요')
    expect(
      ledgerCategoryNameError('가'.repeat(LEDGER_CATEGORY_NAME_MAX_LENGTH + 1), 'income', custom)
    ).toBe(`${LEDGER_CATEGORY_NAME_MAX_LENGTH}자까지`)
    expect(ledgerCategoryNameError('사냥', 'income', custom)).toBe('이미 있는 이름')
    expect(ledgerCategoryNameError(' 레이드 보상 ', 'income', custom)).toBe('이미 있는 이름')
    expect(ledgerCategoryNameError('기타', 'expense', custom)).toBe('이미 있는 이름')
  })

  it('다른 쪽 기본 카테고리·예전 이름도 쓸 수 없다 (예전 기록이 다른 카테고리로 묶여 보이므로)', () => {
    expect(ledgerCategoryNameError('사냥', 'expense', custom)).toBe('이미 있는 이름')
    expect(ledgerCategoryNameError('기타 수입', 'income', custom)).toBe('이미 있는 이름')
    expect(ledgerCategoryNameError('소모품', 'expense', custom)).toBe('이미 있는 이름')
    expect(ledgerCategoryNameError('스킬코어 강화', 'expense', custom)).toBe('이미 있는 이름')
  })

  it('다른 쪽에서 만든 이름은 쓸 수 있고, 이름 바꾸기는 지금 이름을 허용한다', () => {
    expect(ledgerCategoryNameError('레이드 보상', 'expense', custom)).toBeNull()
    expect(ledgerCategoryNameError('코인샵', 'expense', custom)).toBeNull()
    expect(ledgerCategoryNameError('레이드 보상', 'income', custom, '레이드 보상')).toBeNull()
  })
})

describe('만든 카테고리 목록 바꾸기', () => {
  it('더하기는 앞뒤 공백을 빼고 끝에, 쓸 수 없는 이름이면 같은 목록', () => {
    const custom = lists(['레이드 보상'])
    expect(withAddedCategory(custom, 'income', ' 이벤트 상자 ').income).toEqual([
      '레이드 보상',
      '이벤트 상자'
    ])
    expect(withAddedCategory(custom, 'income', '사냥')).toBe(custom)
  })

  it('이름 바꾸기는 자리를 지키고, 없는 카테고리·쓸 수 없는 이름이면 같은 목록', () => {
    const custom = lists(['A', 'B', 'C'])
    expect(withRenamedCategory(custom, 'income', 'B', 'D').income).toEqual(['A', 'D', 'C'])
    expect(withRenamedCategory(custom, 'income', 'Z', 'D')).toBe(custom)
    expect(withRenamedCategory(custom, 'income', 'B', 'A')).toBe(custom)
  })

  it('빼기는 그 이름만, 없으면 같은 목록', () => {
    const custom = lists(['A', 'B'], ['A'])
    expect(withRemovedCategory(custom, 'income', 'A')).toEqual(lists(['B'], ['A']))
    expect(withRemovedCategory(custom, 'expense', 'Z')).toBe(custom)
  })

  it('저장된 목록에서 잘못된 값·겹치는 이름을 뺀다', () => {
    expect(
      normalizeLedgerCategories({
        income: [' 레이드 보상 ', '레이드 보상', '', 3, '사냥', '기타 수입'],
        expense: 'oops'
      })
    ).toEqual(lists(['레이드 보상'], []))
    expect(
      normalizeLedgerCategories({
        income: [],
        expense: ['코인샵', '스킬코어 강화', '기타 지출']
      })
    ).toEqual(lists([], ['코인샵']))
    expect(normalizeLedgerCategories(undefined)).toEqual(EMPTY_LEDGER_CATEGORIES)
  })
})
