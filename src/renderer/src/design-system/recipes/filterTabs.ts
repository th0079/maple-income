import { cx } from '../cx'
import {
  FILTER_TABS_COLOR,
  FILTER_TABS_JOINED_COLOR,
  type FilterTabsVariant,
  type JoinedTabsTone
} from '../tokens/colors'
import { DESKTOP_CONTROL, TRANSITION } from '../tokens/interaction'
import { GAP, RADIUS } from '../tokens/spacing'
import { FONT_SIZE, FONT_WEIGHT } from '../tokens/typography'

/**
 * 필터 탭 변형과 크기. 변형마다 실제 화면에 있는 크기만 고를 수 있다.
 * - raised (기본): 예전 Common/SegmentedControl 모양 — sm·md
 * - solid: BossConfigModal 주기 탭 — md
 * - outlined: DropManagementPanel 주간/월간/전체 — sm
 * - joined: 테두리 안에 붙은 입력 방식 토글, 선택 탭을 tone으로 채움 — sm(HuntingPip)·md(PotionSession)
 */
export type FilterTabsAppearance =
  | { variant?: 'raised'; size?: 'sm' | 'md'; tone?: never }
  | { variant: 'solid'; size?: 'md'; tone?: never }
  | { variant: 'outlined'; size?: 'sm'; tone?: never }
  | { variant: 'joined'; size?: 'sm' | 'md'; tone: JoinedTabsTone }

const LIST_GEOMETRY: Record<FilterTabsVariant, string> = {
  solid: cx('inline-flex p-1', GAP.tight, RADIUS.control),
  raised: cx('inline-flex flex-wrap p-1', GAP.tight, RADIUS.panel),
  outlined: cx('inline-flex p-1', RADIUS.card)
}

const TAB_SM = cx('px-2.5 py-1', FONT_SIZE['12px'])
const TAB_MD = cx('px-3.5 py-1.5', FONT_SIZE['14px'])

/** 변형별 탭 모양 (raised 탭만 예전 SegmentedControl처럼 손가락 커서) */
const TAB_GEOMETRY = {
  solid: { md: cx(RADIUS.tab, TAB_MD, FONT_WEIGHT.medium) },
  raised: {
    sm: cx(RADIUS.control, TAB_SM, FONT_WEIGHT.semibold, 'cursor-pointer'),
    md: cx(RADIUS.control, TAB_MD, FONT_WEIGHT.semibold, 'cursor-pointer')
  },
  outlined: { sm: cx(RADIUS.panel, 'px-3 py-1.5', FONT_SIZE['12px'], FONT_WEIGHT.semibold) }
} as const

/** 붙은 토글: 바깥 테두리 곡률은 크기를 따른다 (sm 6px · md 8px) */
const JOINED_LIST = {
  sm: cx('inline-flex shrink-0 overflow-hidden', RADIUS.tab),
  md: cx('inline-flex shrink-0 overflow-hidden', RADIUS.control)
} as const

const JOINED_TAB = {
  sm: cx('px-2 py-0.5', FONT_SIZE['11px'], FONT_WEIGHT.semibold),
  md: cx('px-2 py-1.5', FONT_SIZE['12px'], FONT_WEIGHT.normal)
} as const

export function filterTabsListClassName(appearance: FilterTabsAppearance): string {
  if (appearance.variant === 'joined') {
    return cx(JOINED_LIST[appearance.size ?? 'md'], FILTER_TABS_JOINED_COLOR.list)
  }
  const variant = appearance.variant ?? 'raised'
  return cx(LIST_GEOMETRY[variant], FILTER_TABS_COLOR[variant].list)
}

export function filterTabClassName(appearance: FilterTabsAppearance, active: boolean): string {
  if (appearance.variant === 'joined') {
    return cx(
      JOINED_TAB[appearance.size ?? 'md'],
      TRANSITION,
      DESKTOP_CONTROL,
      active ? FILTER_TABS_JOINED_COLOR.active[appearance.tone] : FILTER_TABS_JOINED_COLOR.idle
    )
  }
  const variant = appearance.variant ?? 'raised'
  const color = FILTER_TABS_COLOR[variant]
  let geometry: string
  switch (appearance.variant) {
    case 'solid':
      geometry = TAB_GEOMETRY.solid[appearance.size ?? 'md']
      break
    case 'outlined':
      geometry = TAB_GEOMETRY.outlined[appearance.size ?? 'sm']
      break
    default:
      geometry = TAB_GEOMETRY.raised[appearance.size ?? 'md']
  }
  return cx(geometry, TRANSITION, DESKTOP_CONTROL, active ? color.active : color.idle)
}
