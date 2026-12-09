import { compile } from 'tailwindcss'
import tailwindCss from 'tailwindcss/index.css?raw'
import { describe, expect, it } from 'vitest'
import appCss from '../index.css?raw'
import themeCss from './theme.css?raw'
import themesCss from './themes.css?raw'
import {
  BADGE_LEADING_LAYOUT,
  BADGE_STAT,
  BADGE_TINT,
  BOSS_CYCLE_CAPSULE,
  BOSS_CYCLE_DOT,
  BOSS_CYCLE_ICON,
  BOSS_CYCLE_TAG,
  BUTTON_GHOST,
  BUTTON_GLOW,
  BUTTON_OUTLINE,
  BUTTON_SOLID,
  CALLOUT_COLOR,
  CALLOUT_TITLE_CLASS,
  CONTROL_PADDING,
  CURRENCY_TEXT,
  DATE_INPUT_CLASS,
  DESKTOP_CONTROL,
  DIFFICULTY_CHIP_FALLBACK,
  DIFFICULTY_FILL,
  DIFFICULTY_FILL_BORDER,
  DIFFICULTY_TAG,
  DIFFICULTY_TAG_FALLBACK,
  DISABLED,
  ENHANCE_CHIP_TONE,
  FIELD_COLOR,
  FILTER_TABS_COLOR,
  FILTER_TABS_JOINED_COLOR,
  FONT_SIZE,
  FONT_WEIGHT,
  GAP,
  ICON_BUTTON_GHOST,
  ICON_BUTTON_OUTLINE,
  ICON_CONTROL_SIZE,
  MODAL_BAR_PADDING,
  MODE_SWITCH_COLOR,
  NUMERIC,
  PAGE_TONE_GRADIENT,
  PARTY_TAG,
  RADIUS,
  SELECT_PANEL_CLASS,
  SHINING_CHIP,
  SOFT,
  SUMMARY_CARD_GRADIENT,
  SURFACE,
  TRANSITION,
  badgeClassName,
  bossCycleBadgeClassName,
  bossCycleDotClassName,
  bossCycleTagClassName,
  buttonClassName,
  calloutAsideClassName,
  calloutBodyClassName,
  calloutClassName,
  calloutIconClassName,
  difficultyTagClassName,
  enhanceChipClassName,
  filterTabClassName,
  filterTabsListClassName,
  iconButtonClassName,
  modalBarClassName,
  modeSwitchIconClassName,
  modeSwitchLabelClassName,
  modeSwitchThumbClassName,
  modeSwitchTrackClassName,
  partyBadgeClassName,
  selectOptionClassName,
  selectTriggerClassName,
  type CalloutTone,
  type EnhanceChipKind,
  type FilterTabsAppearance,
  type JoinedTabsTone
} from './index'

/*
 * 디자인 시스템이 만드는 모든 클래스가 이 저장소의 Tailwind v4에서 실제 CSS를 만드는지 확인한다.
 * 기존 화면에는 CSS가 생성되지 않는 클래스(py-0.2, bg-slate-850)가 섞여 있었다 — 토큰에는 그런 클래스가 없어야 한다.
 * 앱과 같은 입력(src/renderer/src/index.css → tailwindcss + design-system/theme.css)으로 컴파일한다.
 */

type Compiler = Awaited<ReturnType<typeof compile>>

/** index.css가 @import하는 스타일시트 (?raw로 읽어 파일 시스템 없이 컴파일한다) */
const IMPORTED_SHEETS: Record<string, string> = {
  tailwindcss: tailwindCss,
  './design-system/theme.css': themeCss,
  './design-system/themes.css': themesCss
}

async function compileAppStylesheet(): Promise<Compiler> {
  return compile(appCss, {
    base: '/',
    loadStylesheet: async (id) => {
      const content = IMPORTED_SHEETS[id]
      if (content === undefined) throw new Error(`테스트에 등록되지 않은 @import: ${id}`)
      return { path: id, base: '/', content }
    }
  })
}

/**
 * CSS를 하나도 만들지 않는 클래스. build()는 컴파일러마다 누적되므로 새 클래스가 출력을 바꾸지 않으면
 * 죽은 클래스다. 앞선 검사의 누적 결과가 섞이지 않게 매번 새 컴파일러를 만든다
 */
async function findDeadClasses(classes: string[]): Promise<string[]> {
  const compiler = await compileAppStylesheet()
  const dead: string[] = []
  let previous = compiler.build([])
  for (const candidate of new Set(classes)) {
    const next = compiler.build([candidate])
    if (next === previous) dead.push(candidate)
    previous = next
  }
  return dead
}

function splitClasses(value: string): string[] {
  return value.split(/\s+/).filter(Boolean)
}

/** 토큰 객체 안의 모든 클래스 문자열 (중첩 객체 포함) */
function collectClasses(value: unknown): string[] {
  if (typeof value === 'string') return splitClasses(value)
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectClasses)
  return []
}

function keysOf<T extends object>(value: T): Array<keyof T> {
  return Object.keys(value) as Array<keyof T>
}

/** 토큰 + 모든 레시피 조합이 만드는 클래스 */
function allDesignSystemClasses(): string[] {
  const classes = collectClasses([
    PAGE_TONE_GRADIENT,
    CURRENCY_TEXT,
    SURFACE,
    BUTTON_SOLID,
    BUTTON_OUTLINE,
    BUTTON_GHOST,
    BUTTON_GLOW,
    SOFT,
    SUMMARY_CARD_GRADIENT,
    ICON_BUTTON_GHOST,
    ICON_BUTTON_OUTLINE,
    BADGE_STAT,
    BADGE_TINT,
    PARTY_TAG,
    BOSS_CYCLE_CAPSULE,
    BOSS_CYCLE_DOT,
    BOSS_CYCLE_ICON,
    BOSS_CYCLE_TAG,
    DIFFICULTY_FILL,
    DIFFICULTY_FILL_BORDER,
    DIFFICULTY_CHIP_FALLBACK,
    DIFFICULTY_TAG,
    DIFFICULTY_TAG_FALLBACK,
    SHINING_CHIP,
    FILTER_TABS_COLOR,
    FILTER_TABS_JOINED_COLOR,
    CALLOUT_COLOR,
    CALLOUT_TITLE_CLASS,
    MODE_SWITCH_COLOR,
    FIELD_COLOR,
    FONT_SIZE,
    FONT_WEIGHT,
    NUMERIC,
    CONTROL_PADDING,
    ICON_CONTROL_SIZE,
    RADIUS,
    GAP,
    MODAL_BAR_PADDING,
    DESKTOP_CONTROL,
    TRANSITION,
    DISABLED,
    BADGE_LEADING_LAYOUT,
    SELECT_PANEL_CLASS,
    DATE_INPUT_CLASS
  ])
  const add = (value: string): void => void classes.push(...splitClasses(value))

  for (const size of keysOf(CONTROL_PADDING)) {
    for (const tone of keysOf(BUTTON_SOLID)) add(buttonClassName({ tone, size }))
    for (const tone of keysOf(SOFT)) add(buttonClassName({ variant: 'soft', tone, size }))
    for (const tone of keysOf(BUTTON_OUTLINE))
      add(buttonClassName({ variant: 'outline', tone, size }))
    for (const tone of keysOf(BUTTON_GHOST)) add(buttonClassName({ variant: 'ghost', tone, size }))
    for (const tone of keysOf(BUTTON_GLOW)) add(buttonClassName({ variant: 'glow', tone, size }))
    add(buttonClassName({ size, fullWidth: true }))
  }
  for (const size of keysOf(ICON_CONTROL_SIZE)) {
    for (const tone of keysOf(ICON_BUTTON_GHOST)) add(iconButtonClassName({ tone, size }))
    for (const tone of keysOf(ICON_BUTTON_OUTLINE)) {
      add(iconButtonClassName({ variant: 'outline', tone, size }))
    }
    for (const tone of keysOf(BUTTON_SOLID))
      add(iconButtonClassName({ variant: 'solid', tone, size }))
  }
  for (const tone of keysOf(SOFT)) {
    for (const size of ['sm', 'md'] as const) add(badgeClassName({ variant: 'soft', tone, size }))
  }
  for (const tone of keysOf(BADGE_STAT)) {
    for (const size of ['sm', 'md', 'lg'] as const)
      add(badgeClassName({ variant: 'stat', tone, size }))
  }
  for (const tone of keysOf(BADGE_TINT)) add(badgeClassName({ variant: 'tint', tone }))

  add(partyBadgeClassName(1))
  add(partyBadgeClassName(4))
  for (const state of keysOf(BOSS_CYCLE_CAPSULE)) add(bossCycleBadgeClassName(state))
  for (const state of keysOf(BOSS_CYCLE_DOT)) add(bossCycleDotClassName(state))
  for (const cycle of keysOf(BOSS_CYCLE_TAG)) add(bossCycleTagClassName(cycle))
  for (const difficulty of [...keysOf(DIFFICULTY_TAG), '알 수 없음']) {
    add(difficultyTagClassName(difficulty))
    add(difficultyTagClassName(difficulty, 'sm'))
  }
  const chipKinds: EnhanceChipKind[] = [...keysOf(ENHANCE_CHIP_TONE), 'shining']
  for (const kind of chipKinds) {
    for (const size of ['sm', 'md'] as const) add(enhanceChipClassName(kind, size))
  }

  const tabs: FilterTabsAppearance[] = [
    { variant: 'raised', size: 'sm' },
    { variant: 'raised', size: 'md' },
    { variant: 'solid' },
    { variant: 'outlined' },
    ...keysOf(FILTER_TABS_JOINED_COLOR.active).flatMap((tone: JoinedTabsTone) =>
      (['sm', 'md'] as const).map((size) => ({ variant: 'joined' as const, tone, size }))
    )
  ]
  for (const appearance of tabs) {
    add(filterTabsListClassName(appearance))
    add(filterTabClassName(appearance, true))
    add(filterTabClassName(appearance, false))
  }
  for (const placement of ['header', 'toolbar', 'footer'] as const) {
    add(modalBarClassName(placement))
    add(modalBarClassName(placement, true))
  }
  for (const tone of keysOf(CALLOUT_COLOR) as CalloutTone[]) {
    for (const size of ['sm', 'md'] as const) add(calloutClassName(tone, size))
    add(calloutIconClassName(tone))
    add(calloutAsideClassName(tone))
    add(calloutBodyClassName(tone))
  }
  add(modeSwitchTrackClassName())
  for (const auto of [true, false]) {
    add(modeSwitchThumbClassName(auto))
    add(modeSwitchIconClassName(auto))
    for (const size of ['sm', 'md'] as const) {
      for (const slot of ['manual', 'auto'] as const)
        add(modeSwitchLabelClassName(size, slot, auto))
    }
  }
  for (const open of [true, false]) add(selectTriggerClassName(open))
  for (const active of [true, false]) {
    for (const selected of [true, false]) add(selectOptionClassName(active, selected))
  }
  return classes
}

describe('디자인 시스템 클래스 → Tailwind v4 CSS', () => {
  it('CSS를 만들지 않는 클래스를 찾아낸다 (검사 방법 자체 확인)', async () => {
    expect(await findDeadClasses(['py-0.2', 'bg-slate-850', 'py-0.5'])).toEqual([
      'py-0.2',
      'bg-slate-850'
    ])
  })

  // Tailwind로 CSS를 만들어 보는 무거운 테스트라, 전체를 함께 돌리면 기본 5초를 넘길 때가 있다
  it('토큰과 모든 레시피 조합의 클래스가 CSS를 만든다', { timeout: 30_000 }, async () => {
    const classes = allDesignSystemClasses()
    expect(classes.length).toBeGreaterThan(200)
    expect(await findDeadClasses(classes)).toEqual([])
  })

  it('theme.css의 난이도 색(@theme inline: 값을 직접 씀)과 창 끌기 유틸리티가 앱 스타일시트에 들어 있다', async () => {
    const compiler = await compileAppStylesheet()
    const css = compiler.build(['bg-difficulty-hard', 'app-no-drag', 'app-drag'])
    // var()가 아니라 값이 들어가야 빌드가 기존 bg-[#d03070]과 같은 CSS를 만든다
    expect(css).toContain('background-color: #d03070')
    expect(css).not.toContain('var(--color-difficulty-hard)')
    expect(css).toContain('-webkit-app-region: no-drag')
    expect(css).toContain('-webkit-app-region: drag')
  })

  it('themes.css의 팔레트 테마가 앱 스타일시트에 들어 있고 --theme()이 Tailwind 기본값으로 풀린다', async () => {
    const compiler = await compileAppStylesheet()
    const css = compiler.build(['bg-gray-50', 'bg-red-500'])
    for (const theme of ['sage', 'coral', 'midnight', 'linen', 'custom']) {
      expect(css).toContain(`:root[data-theme='${theme}']`)
    }
    // 설정 화면 커스텀 예시 화면도 나머지 유채색을 요소 단위로 다시 계산한다
    expect(css).toContain('[data-theme-scope] {')
    // 유틸리티는 변수를 읽으므로(@theme inline 아님) 테마가 바꿔 끼운 값을 따른다
    expect(css).toContain('background-color: var(--color-gray-50)')
    expect(css).toContain(
      '--color-red-500: oklch(from oklch(63.7% 0.237 25.331) calc(l + var(--tone-red-l, 0) * min(1, (1 - l) * 3)) calc(c * var(--tone-red-c, 1)) calc(h + var(--tone-red-h, 0)))'
    )
    expect(css).not.toContain('--theme(')
  })

  it('앱 바탕 bg-canvas는 --color-canvas를 읽고, 다크 화면은 gray-900으로 덮어쓴다', async () => {
    const compiler = await compileAppStylesheet()
    const css = compiler.build(['bg-canvas'])
    expect(css).toContain('background-color: var(--color-canvas)')
    expect(css).toMatch(/--color-canvas: #f9fafb;/)
    expect(css).toMatch(/html\.dark\s*\{\s*--color-canvas: var\(--color-gray-900\);/)
  })
})
