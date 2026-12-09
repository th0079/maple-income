import { cx } from '../cx'
import {
  filterTabClassName,
  filterTabsListClassName,
  type FilterTabsAppearance
} from '../recipes/filterTabs'

export interface FilterTabOption<V extends string> {
  value: V
  label: React.ReactNode
  title?: string
}

export type FilterTabsProps<V extends string> = FilterTabsAppearance & {
  options: ReadonlyArray<FilterTabOption<V>>
  value: V
  onChange: (value: V) => void
  /** 탭 묶음 이름 (화면 낭독기) */
  'aria-label'?: string
  /** 배치용 (여백·정렬) */
  className?: string
}

/**
 * 하나만 고르는 필터 탭 묶음 (모달·패널 툴바의 기간·주기·보기 전환).
 * 각 탭은 aria-pressed 토글 버튼이다.
 */
export function FilterTabs<V extends string>({
  variant,
  size,
  tone,
  options,
  value,
  onChange,
  'aria-label': ariaLabel,
  className
}: FilterTabsProps<V>): React.JSX.Element {
  // props 타입이 변형↔size·tone 짝을 보장하므로, 나눠 받은 값을 다시 묶을 때만 단언한다
  const appearance = { variant, size, tone } as FilterTabsAppearance
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx(filterTabsListClassName(appearance), className)}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={filterTabClassName(appearance, active)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
