import { cx } from '../cx'
import { FIELD_COLOR } from '../tokens/colors'
import { TRANSITION } from '../tokens/interaction'
import { RADIUS } from '../tokens/spacing'
import { FONT_SIZE } from '../tokens/typography'

/*
 * 선택·입력 필드 표면 (Common/CharacterSelect, Common/DateRangeFilter에서 추출).
 * 위치·크기(absolute, 폭, 아바타 크기 등)는 각 컴포넌트가 정한다.
 * 드롭다운 항목은 기존처럼 손가락 커서를 쓴다.
 */

/** 드롭다운 트리거 — 열리면 파란 테두리 + 링 */
export function selectTriggerClassName(open: boolean): string {
  return cx(
    RADIUS.panel,
    'border cursor-pointer',
    FIELD_COLOR.trigger,
    TRANSITION,
    open ? FIELD_COLOR.triggerOpen : FIELD_COLOR.triggerIdle
  )
}

/** 드롭다운 목록 */
export const SELECT_PANEL_CLASS = cx(RADIUS.panel, 'border p-1 shadow-xl', FIELD_COLOR.panel)

/** 드롭다운 항목 — active는 키보드·마우스로 가리킨 항목, selected는 현재 값 */
export function selectOptionClassName(active: boolean, selected: boolean): string {
  return cx(
    RADIUS.control,
    'px-2 py-1.5 cursor-pointer',
    TRANSITION,
    active && FIELD_COLOR.optionActive,
    selected ? FIELD_COLOR.optionSelected : FIELD_COLOR.optionIdle
  )
}

/** 날짜 입력 */
export const DATE_INPUT_CLASS = cx(
  RADIUS.control,
  'border px-2 py-1',
  FONT_SIZE['12px'],
  FIELD_COLOR.dateInput
)
