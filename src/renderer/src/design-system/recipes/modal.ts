import { cx } from '../cx'
import { SURFACE } from '../tokens/colors'
import { GAP, MODAL_BAR_PADDING } from '../tokens/spacing'

/** 모달 띠 위치: 헤더(아래 구분선) · 툴바(아래 구분선, 얇게) · 푸터(위 구분선) */
export type ModalBarPlacement = 'header' | 'toolbar' | 'footer'

/**
 * 모달 헤더·툴바·푸터 띠. 양끝 정렬 + 12px 간격.
 * compact는 헤더·푸터를 py-3.5로 줄인다 (BossConfigModal). 툴바는 항상 py-2.5.
 */
export function modalBarClassName(placement: ModalBarPlacement, compact = false): string {
  return cx(
    'flex items-center justify-between',
    GAP.bar,
    placement === 'footer' ? 'border-t' : 'border-b',
    SURFACE.divider,
    placement === 'toolbar'
      ? MODAL_BAR_PADDING.toolbar
      : compact
        ? MODAL_BAR_PADDING.compact
        : MODAL_BAR_PADDING.regular
  )
}
