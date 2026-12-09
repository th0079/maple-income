import { cx } from '../cx'
import { CALLOUT_COLOR, type CalloutTone } from '../tokens/colors'
import { GAP, RADIUS } from '../tokens/spacing'
import { FONT_SIZE, FONT_WEIGHT } from '../tokens/typography'

/** 안내 배너 크기 — md 모달·패널 본문 (BossConfigModal), sm 확인 창 안 (BossChecklist 보스 제거) */
export type CalloutSize = 'sm' | 'md'

const CALLOUT_GEOMETRY: Record<CalloutSize, string> = {
  sm: cx('flex items-start border p-2.5', GAP.control, RADIUS.control, FONT_SIZE['12px']),
  md: cx('flex items-start border p-3', GAP.item, RADIUS.panel, FONT_SIZE['12px'])
}

/** 앞 아이콘 크기(px) */
export const CALLOUT_ICON_PX: Record<CalloutSize, number> = { sm: 15, md: 16 }

export function calloutClassName(tone: CalloutTone, size: CalloutSize = 'md'): string {
  return cx(CALLOUT_GEOMETRY[size], CALLOUT_COLOR[tone].box)
}

/** 아이콘은 첫 줄 글자 높이에 맞춰 조금 내린다 */
export function calloutIconClassName(tone: CalloutTone): string {
  return cx('mt-0.5 shrink-0', CALLOUT_COLOR[tone].icon)
}

export const CALLOUT_TITLE_CLASS = FONT_WEIGHT.semibold

/** 제목 줄 오른쪽 보조 글자 (시즌 가격의 "주간 12마리 제한 제외") */
export function calloutAsideClassName(tone: CalloutTone): string {
  return cx('shrink-0', FONT_SIZE['11px'], FONT_WEIGHT.medium, CALLOUT_COLOR[tone].body)
}

/** 제목이 있을 때 그 아래 본문 */
export function calloutBodyClassName(tone: CalloutTone): string {
  return cx('mt-0.5', CALLOUT_COLOR[tone].body)
}
