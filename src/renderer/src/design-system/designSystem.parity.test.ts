import { describe, expect, it } from 'vitest'
import themeCss from './theme.css?raw'
import {
  BADGE_LEADING_LAYOUT,
  DATE_INPUT_CLASS,
  DIFFICULTY_CHIP_FALLBACK,
  DIFFICULTY_FILL,
  DIFFICULTY_FILL_BORDER,
  PAGE_TONE_GRADIENT,
  SELECT_PANEL_CLASS,
  badgeClassName,
  bossCycleBadgeClassName,
  bossCycleDotClassName,
  bossCycleTagClassName,
  buttonClassName,
  cx,
  difficultyTagClassName,
  enhanceChipClassName,
  filterTabClassName,
  filterTabsListClassName,
  iconButtonClassName,
  modalBarClassName,
  partyBadgeClassName,
  selectOptionClassName,
  selectTriggerClassName
} from './index'

/*
 * 외형 유지 검증: 디자인 시스템 레시피가 만드는 클래스 집합이 추출 원본(기존 화면 코드, main 1617e17)과 같은지 본다.
 * 원본과 다른 점은 아래 사유가 붙은 add/remove로만 허용하며, remove는 원본에 실제로 있어야 한다.
 *
 * 허용하는 차이
 * - DEAD: Tailwind v4에서 CSS가 생성되지 않는 클래스 (designSystem.tailwind.test.ts 확인)
 * - flex → inline-flex: 모든 원본 위치가 flex 부모 안이라 어느 쪽이든 flex 아이템으로 블록화되어 같다
 * - BUTTON_FRAME: 버튼 공통 정렬 — 글자만 있는 버튼은 익명 flex 아이템 하나라 상자·글자 위치가 같다
 * - DESKTOP: select-none·app-no-drag는 외형에 영향이 없다
 * - DISABLED: 비활성화되지 않는 버튼에 붙는 disabled: 변형은 그려지지 않는다
 * - 난이도 hex 클래스 → theme.css 변수 유틸리티 (같은 색, 아래 hex 대조 테스트)
 */

const DEAD = ['py-0.2']
const FLEX_TO_INLINE = { remove: ['flex'], add: ['inline-flex'] }
const BUTTON_FRAME = ['inline-flex', 'items-center', 'justify-center']
const DESKTOP = ['select-none', 'app-no-drag']
const DISABLED_CONTROL = ['disabled:cursor-not-allowed', 'disabled:opacity-40']
const DISABLED_ICON = ['disabled:cursor-not-allowed', 'disabled:opacity-30']

/** 원본 hex 클래스 → theme.css 변수 유틸리티 */
const HEX_TO_THEME: Record<string, string> = {
  'bg-[#555555]': 'bg-difficulty-easy',
  'border-[#555555]': 'border-difficulty-easy',
  'border-[#666666]/60': 'border-difficulty-easy-rim/60',
  'bg-[#10a8b8]': 'bg-difficulty-normal',
  'border-[#10a8b8]': 'border-difficulty-normal',
  'border-[#10a8b8]/60': 'border-difficulty-normal/60',
  'bg-[#0e9aa7]': 'bg-difficulty-normal-tag',
  'bg-[#d03070]': 'bg-difficulty-hard',
  'border-[#d03070]': 'border-difficulty-hard',
  'border-[#e04080]/60': 'border-difficulty-hard-rim/60',
  'bg-[#1a1408]': 'bg-difficulty-chaos',
  'border-[#1a1408]': 'border-difficulty-chaos',
  'text-[#c8a030]': 'text-difficulty-chaos-gold',
  'border-[#c8a030]/60': 'border-difficulty-chaos-gold/60',
  'text-[#f0c040]': 'text-difficulty-chaos-gold-tag',
  'bg-[#0a0505]': 'bg-difficulty-extreme',
  'border-[#3a0505]': 'border-difficulty-extreme-rim',
  'bg-[#1f0808]': 'bg-difficulty-extreme-tag',
  'text-[#ff5555]': 'text-difficulty-extreme-red-tag'
}

function classSet(value: string): string[] {
  return [...new Set(value.split(/\s+/).filter(Boolean))].sort()
}

/** 원본 클래스에 허용된 차이를 적용한 기대 집합 */
function legacy(value: string, edit: { add?: string[]; remove?: string[] } = {}): string[] {
  const set = new Set(
    classSet(value)
      .filter((name) => !DEAD.includes(name))
      .map((name) => HEX_TO_THEME[name] ?? name)
  )
  for (const name of edit.remove ?? []) {
    expect(set.has(name), `원본에 없는 클래스를 빼려고 함: ${name}`).toBe(true)
    set.delete(name)
  }
  for (const name of edit.add ?? []) set.add(name)
  return [...set].sort()
}

function merge(...edits: Array<{ add?: string[]; remove?: string[] }>): {
  add: string[]
  remove: string[]
} {
  return {
    add: edits.flatMap((edit) => edit.add ?? []),
    remove: edits.flatMap((edit) => edit.remove ?? [])
  }
}

describe('BossConfigModal (이전 예시)', () => {
  it('헤더·툴바·푸터 띠는 원본과 같다', () => {
    expect(classSet(modalBarClassName('header', true))).toEqual(
      legacy(
        'flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5 dark:border-gray-700'
      )
    )
    expect(classSet(modalBarClassName('toolbar'))).toEqual(
      legacy(
        'flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-2.5 dark:border-gray-700'
      )
    )
    expect(classSet(modalBarClassName('footer', true))).toEqual(
      legacy(
        'flex items-center justify-between gap-3 border-t border-gray-200 px-5 py-3.5 dark:border-gray-700'
      )
    )
  })

  it('닫기 버튼 = IconButton muted xs', () => {
    expect(classSet(iconButtonClassName({ tone: 'muted', size: 'xs' }))).toEqual(
      legacy(
        'shrink-0 rounded-lg p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 dark:text-gray-500 dark:hover:bg-gray-700 dark:hover:text-gray-200',
        { add: [...BUTTON_FRAME, ...DESKTOP, ...DISABLED_ICON] }
      )
    )
  })

  it('주기 탭 = FilterTabs solid', () => {
    expect(classSet(filterTabsListClassName({ variant: 'solid' }))).toEqual(
      legacy('flex gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-700', FLEX_TO_INLINE)
    )
    const tab = 'rounded-md px-3.5 py-1.5 text-sm font-medium transition'
    expect(classSet(filterTabClassName({ variant: 'solid' }, true))).toEqual(
      legacy(`${tab} bg-blue-600 text-white shadow`, { add: DESKTOP })
    )
    expect(classSet(filterTabClassName({ variant: 'solid' }, false))).toEqual(
      legacy(
        `${tab} text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200`,
        { add: DESKTOP }
      )
    )
  })

  it('요약 칩 = Badge stat (선택 수 semibold, 예상 수익 bold)', () => {
    expect(classSet(badgeClassName({ variant: 'stat', tone: 'neutral' }))).toEqual(
      legacy(
        'rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-gray-600 dark:bg-gray-700 dark:text-gray-200'
      )
    )
    expect(classSet(badgeClassName({ variant: 'stat', tone: 'emerald', weight: 'bold' }))).toEqual(
      legacy(
        'rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-900/45 dark:text-emerald-200'
      )
    )
  })

  it('프리셋 토글 = Button sm (열림 soft indigo / 닫힘 ghost muted)', () => {
    const base =
      'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition'
    const edit = merge(FLEX_TO_INLINE, { add: ['justify-center', ...DESKTOP, ...DISABLED_CONTROL] })
    expect(classSet(buttonClassName({ variant: 'soft', tone: 'indigo', size: 'sm' }))).toEqual(
      legacy(
        `${base} bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300`,
        edit
      )
    )
    expect(classSet(buttonClassName({ variant: 'ghost', tone: 'muted', size: 'sm' }))).toEqual(
      legacy(
        `${base} text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700`,
        edit
      )
    )
  })

  it('푸터·확인 창 버튼 = Button lg (취소 normal, 저장 semibold, 경고 확인 medium)', () => {
    const frame = { add: [...BUTTON_FRAME, 'gap-1.5', ...DESKTOP] }
    expect(classSet(buttonClassName({ variant: 'ghost', size: 'lg', weight: 'normal' }))).toEqual(
      legacy(
        'rounded-lg px-4 py-2 text-sm text-gray-600 transition hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700',
        merge(frame, { add: ['font-normal', ...DISABLED_CONTROL] })
      )
    )
    expect(classSet(buttonClassName({ size: 'lg' }))).toEqual(
      legacy(
        'rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40',
        frame
      )
    )
    expect(classSet(buttonClassName({ tone: 'amber', size: 'lg', weight: 'medium' }))).toEqual(
      legacy(
        'rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 transition',
        merge(frame, { add: DISABLED_CONTROL })
      )
    )
  })

  it('난이도 선택 칩 색 = DIFFICULTY_FILL_BORDER + DIFFICULTY_FILL (hex → theme)', () => {
    const original: Record<string, string> = {
      이지: 'border-[#555555] bg-[#555555] text-white',
      노멀: 'border-[#10a8b8] bg-[#10a8b8] text-white',
      하드: 'border-[#d03070] bg-[#d03070] text-white',
      카오스: 'border-[#1a1408] bg-[#1a1408] text-[#c8a030]',
      익스트림: 'border-[#3a0505] bg-[#0a0505] text-red-500'
    }
    for (const [difficulty, classes] of Object.entries(original)) {
      const key = difficulty as keyof typeof DIFFICULTY_FILL
      expect(classSet(cx(DIFFICULTY_FILL_BORDER[key], DIFFICULTY_FILL[key]))).toEqual(
        legacy(classes)
      )
    }
    expect(DIFFICULTY_CHIP_FALLBACK).toBe('border-blue-400 bg-blue-50 text-blue-700')
  })
})

describe('도메인 뱃지 (WeeklyScoreboard·DateDetailPanel 원본)', () => {
  it('파티 인원: 1인 스카이블루 / N인 퍼플, 0·미지정은 1인', () => {
    const solo =
      'text-[8px] font-extrabold px-1.5 py-0.2 rounded bg-sky-100 dark:bg-sky-950/90 text-sky-800 dark:text-sky-200 border border-sky-300 dark:border-sky-700 shadow-2xs whitespace-nowrap shrink-0'
    const group =
      'text-[8px] font-black px-1.5 py-0.2 rounded bg-purple-100 dark:bg-purple-950/90 text-purple-800 dark:text-purple-200 border border-purple-300 dark:border-purple-700 shadow-2xs whitespace-nowrap shrink-0'
    expect(classSet(partyBadgeClassName(1))).toEqual(legacy(solo))
    expect(classSet(partyBadgeClassName(0))).toEqual(legacy(solo))
    expect(classSet(partyBadgeClassName(undefined))).toEqual(legacy(solo))
    expect(classSet(partyBadgeClassName(2))).toEqual(legacy(group))
    expect(classSet(partyBadgeClassName(6))).toEqual(legacy(group))
  })

  it('보스 주기 캡슐: 주간·시즌·월간·이전 주 월간·미처치', () => {
    const shape = 'text-[10px] px-2 py-0.5 rounded-full border flex items-center gap-1'
    const cases = {
      weekly: `${shape} font-bold text-blue-600 dark:text-blue-300 bg-blue-500/15 dark:bg-blue-950/70 border-blue-300/80 dark:border-blue-500/40 shadow-xs`,
      seasonal: `${shape} font-bold text-amber-600 dark:text-amber-300 bg-amber-500/15 dark:bg-amber-950/70 border-amber-300/80 dark:border-amber-500/40 shadow-xs`,
      monthly: `${shape} font-bold text-purple-600 dark:text-purple-300 bg-purple-500/15 dark:bg-purple-950/70 border-purple-400/70 dark:border-purple-500/50 shadow-xs`,
      carryover: `${shape} font-bold text-slate-600 dark:text-slate-300 bg-slate-500/15 dark:bg-slate-800/80 border-slate-300/80 dark:border-slate-600/50 shadow-xs`,
      pending: `${shape} font-medium text-slate-400 dark:text-slate-500 bg-slate-100/90 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/60 shadow-2xs`
    } as const
    for (const [state, classes] of Object.entries(cases)) {
      expect(classSet(bossCycleBadgeClassName(state as keyof typeof cases))).toEqual(
        legacy(classes, FLEX_TO_INLINE)
      )
    }
    expect(classSet(bossCycleDotClassName('weekly'))).toEqual(
      legacy('w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0')
    )
    expect(classSet(bossCycleDotClassName('monthly'))).toEqual(
      legacy('w-1.5 h-1.5 rounded-full bg-purple-500 shrink-0 shadow-xs')
    )
    expect(classSet(bossCycleDotClassName('pending'))).toEqual(
      legacy('w-1.5 h-1.5 rounded-full bg-slate-400/70 dark:bg-slate-500/70 shrink-0')
    )
  })

  it('월간/시즌 구분 꼬리표', () => {
    const base = 'text-[8px] font-bold px-1 py-0.2 rounded whitespace-nowrap shrink-0'
    expect(classSet(bossCycleTagClassName('monthly'))).toEqual(
      legacy(
        `${base} bg-purple-100 dark:bg-purple-950/80 text-purple-600 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30`
      )
    )
    expect(classSet(bossCycleTagClassName('seasonal'))).toEqual(
      legacy(
        `${base} bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30`
      )
    )
  })

  it('난이도 꼬리표 (hex → theme, 알 수 없는 난이도는 회색)', () => {
    const base =
      'text-[8.5px] font-bold px-1.5 py-0.2 rounded tracking-tight shadow-2xs whitespace-nowrap shrink-0 inline-block'
    const original: Record<string, string> = {
      이지: 'bg-[#555555] text-white border border-[#666666]/60',
      노멀: 'bg-[#0e9aa7] text-white border border-[#10a8b8]/60',
      하드: 'bg-[#d03070] text-white border border-[#e04080]/60',
      카오스: 'bg-[#1a1408] text-[#f0c040] border border-[#c8a030]/60',
      익스트림: 'bg-[#1f0808] text-[#ff5555] border border-red-500/60',
      '???': 'bg-slate-600 text-white border border-slate-500'
    }
    for (const [difficulty, classes] of Object.entries(original)) {
      expect(classSet(difficultyTagClassName(difficulty))).toEqual(legacy(`${base} ${classes}`))
    }
    // DateDetailPanel은 8px이고 inline-block이 없다 (flex 부모 안이라 inline-block과 같음)
    const calendarBase =
      'text-[8px] font-bold px-1.5 py-0.2 rounded tracking-tight shadow-2xs whitespace-nowrap shrink-0'
    for (const [difficulty, classes] of Object.entries(original)) {
      expect(classSet(difficultyTagClassName(difficulty, 'sm'))).toEqual(
        legacy(`${calendarBase} ${classes}`, { add: ['inline-block'] })
      )
    }
  })

  it('결산 섹션 집계 뱃지 = Badge tint (아이콘이 있으면 정렬 추가)', () => {
    expect(classSet(badgeClassName({ variant: 'tint', tone: 'emerald' }))).toEqual(
      legacy(
        'text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30'
      )
    )
    expect(
      classSet(cx(badgeClassName({ variant: 'tint', tone: 'blue' }), BADGE_LEADING_LAYOUT))
    ).toEqual(
      legacy(
        'text-[11px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-500/15 px-2 py-0.5 rounded-full border border-blue-500/30 flex items-center gap-1',
        FLEX_TO_INLINE
      )
    )
  })
})

describe('강화 기록 칩 (StarforceHistoryCard·PotentialCard 원본)', () => {
  const flag = 'rounded-full px-2.5 py-0.5 text-xs font-semibold'
  const chip = 'rounded-full px-2 py-0.5 text-xs font-semibold'

  it('스타포스 상태 칩 (md)', () => {
    const cases = {
      scroll: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
      safeguard: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
      chanceTime: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
      starCatch: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
    } as const
    for (const [kind, colors] of Object.entries(cases)) {
      expect(classSet(enhanceChipClassName(kind as keyof typeof cases, 'md'))).toEqual(
        legacy(`${flag} ${colors}`)
      )
    }
    // 펄스 인핸서는 아이콘이 있어 정렬 클래스가 붙는다
    expect(classSet(cx(enhanceChipClassName('pulseEnhancer', 'md'), BADGE_LEADING_LAYOUT))).toEqual(
      legacy(
        `inline-flex items-center gap-1 ${flag} bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300`
      )
    )
    expect(classSet(badgeClassName({ variant: 'soft', tone: 'slate', size: 'md' }))).toEqual(
      legacy(`${flag} bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200`)
    )
  })

  it('스타포스 이벤트·샤이닝 스타포스 칩 (sm)', () => {
    expect(classSet(enhanceChipClassName('event'))).toEqual(
      legacy(`${chip} bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300`)
    )
    expect(classSet(enhanceChipClassName('shining'))).toEqual(
      legacy(
        `${chip} bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-700 ring-1 ring-amber-300 dark:from-amber-900/50 dark:to-yellow-900/40 dark:text-amber-200 dark:ring-amber-700/60`
      )
    )
  })

  it('잠재능력 칩 (sm, PotentialCard Chip은 항상 inline-flex — 글자만 있으면 정렬 클래스 생략)', () => {
    const potentialChip =
      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold'
    const textOnly = { remove: ['inline-flex', 'items-center', 'gap-1'] }
    const cases = {
      additional: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
      soulPotential: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
      miracleTime: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300',
      guarantee: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
    } as const
    for (const [kind, colors] of Object.entries(cases)) {
      expect(classSet(enhanceChipClassName(kind as keyof typeof cases))).toEqual(
        legacy(`${potentialChip} ${colors}`, textOnly)
      )
    }
    // 재설정 종류 칩은 큐브 아이콘이 있어 원본 그대로
    expect(classSet(cx(enhanceChipClassName('potential'), BADGE_LEADING_LAYOUT))).toEqual(
      legacy(`${potentialChip} bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300`)
    )
  })
})

describe('공통 컨트롤 원본', () => {
  it('SegmentedControl = FilterTabs raised', () => {
    expect(classSet(filterTabsListClassName({}))).toEqual(
      legacy('inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-900/60')
    )
    const tab = 'rounded-lg font-semibold transition cursor-pointer'
    const active = 'bg-white text-blue-600 shadow-sm dark:bg-gray-700 dark:text-blue-300'
    const idle = 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100'
    expect(classSet(filterTabClassName({ size: 'sm' }, true))).toEqual(
      legacy(`${tab} px-2.5 py-1 text-xs ${active}`, { add: DESKTOP })
    )
    expect(classSet(filterTabClassName({ size: 'md' }, false))).toEqual(
      legacy(`${tab} px-3.5 py-1.5 text-sm ${idle}`, { add: DESKTOP })
    )
  })

  it('DropManagementPanel 주간/월간/전체 = FilterTabs outlined, 상단 바 합계 칩 = Badge stat', () => {
    expect(classSet(filterTabsListClassName({ variant: 'outlined' }))).toEqual(
      legacy(
        'inline-flex justify-self-center rounded-2xl border border-gray-200 bg-gray-50 p-1 md:justify-self-start dark:border-gray-700 dark:bg-gray-900/60',
        // 배치 클래스는 className으로 준다
        { remove: ['justify-self-center', 'md:justify-self-start'] }
      )
    )
    expect(classSet(filterTabClassName({ variant: 'outlined' }, true))).toEqual(
      legacy('rounded-xl px-3 py-1.5 text-xs font-semibold transition bg-blue-600 text-white', {
        add: DESKTOP
      })
    )
    expect(
      classSet(badgeClassName({ variant: 'stat', tone: 'emerald', size: 'lg', weight: 'bold' }))
    ).toEqual(
      legacy(
        'truncate rounded-full bg-emerald-100 px-2.5 py-1 text-[13px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-900/45 dark:text-emerald-200',
        { remove: ['truncate'] }
      )
    )
    expect(classSet(badgeClassName({ variant: 'stat', tone: 'amber', size: 'md' }))).toEqual(
      legacy(
        'shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-700 dark:bg-amber-900/45 dark:text-amber-200',
        { remove: ['shrink-0'] }
      )
    )
  })

  it('이동·삭제 아이콘 버튼 = IconButton', () => {
    expect(classSet(iconButtonClassName({ variant: 'outline', size: 'lg' }))).toEqual(
      legacy(
        'flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30 dark:border-gray-700 dark:hover:bg-gray-800',
        merge(FLEX_TO_INLINE, { add: ['shrink-0', ...DESKTOP] })
      )
    )
    expect(
      classSet(iconButtonClassName({ variant: 'outline', tone: 'danger', size: 'md' }))
    ).toEqual(
      legacy(
        'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-500 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/30',
        { add: ['shrink-0', ...DESKTOP, ...DISABLED_ICON] }
      )
    )
    expect(classSet(iconButtonClassName({ size: 'md' }))).toEqual(
      legacy(
        'w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed text-gray-500 transition',
        merge(FLEX_TO_INLINE, { add: ['shrink-0', ...DESKTOP] })
      )
    )
  })

  it('확인 창·인라인 삭제·테스트 옵션 버튼 = Button (3차 이전)', () => {
    const frame = { add: [...BUTTON_FRAME, ...DESKTOP] }
    // Dashboard 캐릭터 삭제 확인
    expect(classSet(buttonClassName({ tone: 'red', size: 'lg', weight: 'normal' }))).toEqual(
      legacy(
        'px-4 py-2 rounded-lg text-sm bg-red-600 text-white hover:bg-red-700 transition',
        merge(frame, { add: ['gap-1.5', 'font-normal', ...DISABLED_CONTROL] })
      )
    )
    // Common/InlineDeleteConfirm 삭제·취소 (whitespace-nowrap은 className)
    expect(classSet(buttonClassName({ tone: 'red', size: 'xs', weight: 'normal' }))).toEqual(
      legacy(
        'px-2 py-1 rounded-lg text-xs bg-red-600 text-white hover:bg-red-700 transition whitespace-nowrap',
        merge(frame, {
          add: ['gap-1', 'font-normal', ...DISABLED_CONTROL],
          remove: ['whitespace-nowrap']
        })
      )
    )
    expect(
      classSet(buttonClassName({ variant: 'ghost', tone: 'muted', size: 'xs', weight: 'normal' }))
    ).toEqual(
      legacy(
        'px-2 py-1 rounded-lg text-xs text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 transition whitespace-nowrap',
        merge(frame, {
          add: ['gap-1', 'font-normal', ...DISABLED_CONTROL],
          remove: ['whitespace-nowrap']
        })
      )
    )
    // Settings 테스트 옵션 (실시간 복귀·초기화 / 검색)
    const flexEdit = merge(FLEX_TO_INLINE, {
      add: ['justify-center', 'font-normal', ...DESKTOP]
    })
    expect(classSet(buttonClassName({ variant: 'outline', size: 'lg', weight: 'normal' }))).toEqual(
      legacy(
        'flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition disabled:opacity-40 disabled:cursor-not-allowed',
        flexEdit
      )
    )
    expect(classSet(buttonClassName({ tone: 'slate', size: 'lg', weight: 'normal' }))).toEqual(
      legacy(
        'flex-1 flex items-center justify-center gap-1.5 bg-slate-700 text-white px-4 py-2 rounded-lg text-sm hover:bg-slate-800 transition disabled:opacity-40 disabled:cursor-not-allowed',
        merge(FLEX_TO_INLINE, { add: ['font-normal', ...DESKTOP], remove: ['flex-1'] })
      )
    )
  })

  it('CharacterSelect·DateRangeFilter 필드 표면', () => {
    const trigger =
      'rounded-xl border bg-white text-gray-800 transition cursor-pointer dark:bg-gray-800 dark:text-gray-100'
    expect(classSet(selectTriggerClassName(true))).toEqual(
      legacy(
        `${trigger} border-blue-400 ring-2 ring-blue-100 dark:border-blue-500 dark:ring-blue-900/40`
      )
    )
    expect(classSet(selectTriggerClassName(false))).toEqual(
      legacy(
        `${trigger} border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600`
      )
    )
    expect(classSet(SELECT_PANEL_CLASS)).toEqual(
      legacy(
        'rounded-xl border border-gray-200 bg-white p-1 shadow-xl dark:border-gray-700 dark:bg-gray-800'
      )
    )
    const option = 'rounded-lg px-2 py-1.5 transition cursor-pointer'
    expect(classSet(selectOptionClassName(true, true))).toEqual(
      legacy(`${option} bg-gray-100 dark:bg-gray-700/70 text-blue-600 dark:text-blue-400`)
    )
    expect(classSet(selectOptionClassName(false, false))).toEqual(
      legacy(`${option} text-gray-800 dark:text-gray-100`)
    )
    expect(classSet(DATE_INPUT_CLASS)).toEqual(
      legacy(
        'rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-white'
      )
    )
  })

  it('PageHeader 아이콘 타일 그라데이션', () => {
    expect(PAGE_TONE_GRADIENT).toEqual({
      blue: 'from-blue-500 to-sky-500 shadow-blue-500/15',
      emerald: 'from-emerald-500 to-teal-500 shadow-emerald-500/15',
      amber: 'from-amber-500 to-orange-500 shadow-amber-500/15',
      yellow: 'from-yellow-400 to-amber-500 shadow-yellow-500/15',
      violet: 'from-violet-500 to-fuchsia-500 shadow-violet-500/15',
      cyan: 'from-cyan-500 to-sky-500 shadow-cyan-500/15',
      indigo: 'from-indigo-500 to-blue-500 shadow-indigo-500/15',
      slate: 'from-slate-500 to-slate-700 shadow-slate-500/15'
    })
  })
})

describe('theme.css 난이도 색 = 원본 hex', () => {
  it('hex 클래스를 바꾼 theme 유틸리티가 같은 색을 가리킨다', () => {
    for (const [hexClass, themeClass] of Object.entries(HEX_TO_THEME)) {
      const hex = hexClass.match(/#[0-9a-f]{6}/i)?.[0]
      const variable = themeClass.replace(/^(bg|border|text)-/, '').replace(/\/\d+$/, '')
      expect(themeCss, `${themeClass} ← ${hexClass}`).toContain(`--color-${variable}: ${hex};`)
    }
  })
})
