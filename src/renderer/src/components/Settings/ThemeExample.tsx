import React from 'react'
import {
  BookOpen,
  Gem,
  LayoutDashboard,
  Settings as SettingsIcon,
  Sparkles,
  Timer
} from 'lucide-react'
import {
  SUMMARY_CARD_GRADIENT,
  buildThemeVariables,
  cardColorVariables,
  cx,
  type SummaryCard,
  type SummaryCardColors,
  type ThemePalette
} from '../../design-system'

/*
 * 커스텀 테마 예시 화면 — 고르는 중인 4색을 지금 앱 테마와 관계없이 바로 보여 준다.
 * 바깥 요소에 [data-theme-scope] + 계산한 색 변수를 인라인으로 달아, 안쪽 Tailwind 유틸리티
 * (bg-gray-50, bg-blue-600, from-blue-600 …)가 그 값을 읽는다 (CSS 변수는 상속된다).
 * dark: 변형은 쓰지 않는다 — 앱이 다크 테마면 <html class="dark"> 아래 모든 요소에서 켜지기 때문에
 * 팔레트의 밝기(scheme)에 맞는 완성된 클래스 문자열을 고른다.
 */

const EXAMPLE_COLOR = {
  light: {
    frame: 'border-gray-200 bg-canvas text-gray-900',
    sidebar: 'border-gray-200 bg-white',
    navIdle: 'text-gray-400',
    muted: 'text-gray-500',
    card: 'border-gray-200 bg-white',
    track: 'bg-gray-100',
    tabIdle: 'text-gray-500',
    bar: 'bg-gray-200',
    outline: 'border-gray-200 bg-white text-gray-700',
    accentText: 'text-blue-700',
    chips: [
      'bg-emerald-100 text-emerald-700',
      'bg-amber-100 text-amber-700',
      'bg-violet-100 text-violet-700'
    ]
  },
  dark: {
    frame: 'border-gray-700 bg-gray-900 text-gray-100',
    sidebar: 'border-gray-700 bg-gray-800',
    navIdle: 'text-gray-500',
    muted: 'text-gray-400',
    card: 'border-gray-700 bg-gray-800',
    track: 'bg-gray-700',
    tabIdle: 'text-gray-400',
    bar: 'bg-gray-700',
    outline: 'border-gray-600 bg-gray-800 text-gray-200',
    accentText: 'text-blue-300',
    chips: [
      'bg-emerald-900/45 text-emerald-200',
      'bg-amber-900/45 text-amber-200',
      'bg-violet-900/45 text-violet-200'
    ]
  }
} as const

const NAV_ICONS = [LayoutDashboard, Gem, BookOpen, Timer, SettingsIcon]
const CHIP_LABELS = ['수익 65.5억', '드롭 3건', '월간 1/1']

/** 대시보드 요약 카드 4종 (실제 카드와 같은 레시피) */
const SUMMARY_CARDS: Array<[SummaryCard, string, string]> = [
  ['forecast', '예상 수익', '65.5억'],
  ['goal', '목표 자산', '500억'],
  ['realized', '실현 수익', '32.1억'],
  ['point', '포인트 환산', '8,025P']
]

export default function ThemeExample({
  palette,
  cardColors
}: {
  palette: ThemePalette
  /** 대시보드 카드 색을 직접 골랐으면 카드 4종을 그 색으로 (팔레트로 계산한 카드 색 대신) */
  cardColors?: SummaryCardColors | null
}): React.JSX.Element {
  const { scheme, variables } = buildThemeVariables(palette)
  const c = EXAMPLE_COLOR[scheme]
  const style = cardColors ? { ...variables, ...cardColorVariables(cardColors) } : variables
  return (
    <div
      aria-hidden
      data-theme-scope
      style={style as React.CSSProperties}
      className={cx('flex h-52 overflow-hidden rounded-xl border select-none', c.frame)}
    >
      <div
        className={cx(
          'flex w-11 shrink-0 flex-col items-center gap-1.5 border-r py-2.5',
          c.sidebar
        )}
      >
        <div className="mb-1 h-5 w-5 rounded-md bg-gradient-to-br from-amber-400 to-orange-500" />
        {NAV_ICONS.map((Icon, index) => (
          <span
            key={index}
            className={cx(
              'flex h-7 w-7 items-center justify-center rounded-lg',
              index === 0 ? 'bg-blue-600 text-white shadow' : c.navIdle
            )}
          >
            <Icon size={14} />
          </span>
        ))}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-sky-500 text-white">
            <Sparkles size={13} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold leading-tight">대시보드</p>
            <p className={cx('text-[10px] leading-tight', c.muted)}>이번 주 보스 수익</p>
          </div>
          <span
            className={cx(
              'ml-auto rounded-lg border px-2 py-1 text-[10px] font-semibold',
              c.outline
            )}
          >
            취소
          </span>
          <span className="rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white">
            저장
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {SUMMARY_CARDS.map(([card, label, amount]) => (
            <div
              key={card}
              className={cx(SUMMARY_CARD_GRADIENT[card], 'rounded-lg px-2 py-1.5 text-white')}
            >
              <p className="truncate text-[9px] opacity-80">{label}</p>
              <p className="text-xs font-bold leading-tight">{amount}</p>
            </div>
          ))}
        </div>

        <div className={cx('flex-1 rounded-lg border p-2', c.card)}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={cx('flex gap-0.5 rounded-md p-0.5', c.track)}>
              <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                주간
              </span>
              <span className={cx('rounded px-1.5 py-0.5 text-[10px]', c.tabIdle)}>월간</span>
            </span>
            {CHIP_LABELS.map((label, index) => (
              <span
                key={label}
                className={cx('rounded-full px-2 py-0.5 text-[10px] font-semibold', c.chips[index])}
              >
                {label}
              </span>
            ))}
          </div>
          <div className={cx('mt-2.5 h-1.5 overflow-hidden rounded-full', c.bar)}>
            <div className="h-full w-2/3 rounded-full bg-blue-500" />
          </div>
          <p className={cx('mt-1.5 text-[10px]', c.muted)}>
            보스 클리어 8/12 · <span className={cx('font-semibold', c.accentText)}>67%</span>
          </p>
        </div>
      </div>
    </div>
  )
}
