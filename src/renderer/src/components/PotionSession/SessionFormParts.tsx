import React from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { cx } from '../../design-system'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import { steppedValue, type StepperRange } from './stepper'

/**
 * 새 사냥 기록 추가의 입력 한 줄 (사냥 시간 · 획득량이 같은 틀): 제목 · 입력 방식 탭 | 입력 칸 | 결과.
 * 세 칸 모두 라벨 줄(24px) 아래에 36px 칸이 와서 나란히 맞는다. 아래 여백은 조·억·만 힌트 자리
 */
export function SessionFormRow({
  title,
  titleAction,
  tabs,
  result,
  warning,
  children
}: {
  title: string
  /** 제목 오른쪽 단추 (스샷 입력) */
  titleAction?: React.ReactNode
  tabs: React.ReactNode
  /** 오른쪽 끝 결과 (1시간 30분, 획득 메소 · 조각) */
  result: React.ReactNode
  warning?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section data-session-form-row={title} className="pt-3 pb-5">
      <div className="flex items-end gap-3">
        <div className="flex w-38 shrink-0 flex-col gap-1">
          <div className="flex h-6 items-center justify-between gap-2">
            <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{title}</p>
            {titleAction}
          </div>
          <div className="flex h-9 items-center">{tabs}</div>
        </div>
        <div className="min-w-0 flex-1">{children}</div>
        <div className="flex min-h-9 w-24 shrink-0 flex-col items-end justify-center leading-tight whitespace-nowrap tabular-nums">
          {result}
        </div>
      </div>
      {warning && <p className="mt-5 text-xs text-red-500">{warning}</p>}
    </section>
  )
}

/**
 * 단위가 칸 안 오른쪽에 붙는 숫자 입력 (시간·분·소재·메소·개). 메소 칸은 아래에 조·억·만 힌트를 둔다
 * (부모가 relative라 힌트가 칸 바로 아래 오른쪽에 붙는다). stepper를 주면 오른쪽에 위아래 화살표가 붙고
 * ↑·↓ 키로도 1씩 바뀐다
 */
export function UnitInput({
  label,
  labelClassName,
  value,
  onChange,
  unit,
  widthClassName,
  invalid = false,
  mesoHint = false,
  hideLabel = false,
  className,
  stepper,
  ...rest
}: {
  label: string
  /**
   * 머리줄에 라벨을 한 번만 적는 표(사냥 전/후)에서는 칸 위 라벨을 그리지 않고 입력 칸 이름(aria-label)으로만 둔다.
   * (숨긴 라벨을 sr-only로 두면 기준 위치가 없어 문서 전체에 스크롤바가 하나 더 생겼다)
   */
  hideLabel?: boolean
  /** 라벨 색 (메소는 금색, 조각은 수익색 — 결과 줄과 같은 색) */
  labelClassName?: string
  value: string
  onChange: (value: string) => void
  unit: string
  widthClassName: string
  /** 사냥 후 값이 사냥 전보다 작을 때 빨간 테두리 */
  invalid?: boolean
  mesoHint?: boolean
  /** 라벨까지 감싼 바깥 칸 (줄 안에서 늘어나는 칸) */
  className?: string
  stepper?: StepperRange
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>): React.JSX.Element {
  const step = (delta: number): void => {
    if (stepper) onChange(steppedValue(value, delta, stepper))
  }
  return (
    <label className={cx('flex flex-col gap-1', className)}>
      {!hideLabel && (
        <span
          className={cx(
            'flex h-6 items-center text-xs',
            labelClassName ?? 'text-gray-500 dark:text-gray-400'
          )}
        >
          {label}
        </span>
      )}
      <span className={cx('relative block', widthClassName)}>
        <input
          {...rest}
          aria-label={hideLabel ? label : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (!stepper || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
            event.preventDefault()
            step(event.key === 'ArrowUp' ? 1 : -1)
          }}
          inputMode="numeric"
          placeholder="0"
          className={cx(
            'h-9 w-full rounded-lg border bg-white px-2.5 text-sm tabular-nums dark:bg-gray-700 dark:text-gray-100',
            stepper ? 'pr-14' : 'pr-9',
            invalid ? 'border-red-400' : 'border-gray-300 dark:border-gray-600'
          )}
        />
        <span
          className={cx(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 text-xs text-gray-400',
            stepper ? 'right-7' : 'right-2.5'
          )}
        >
          {unit}
        </span>
        {stepper && (
          <span className="absolute top-1 right-1 bottom-1 flex w-5 flex-col overflow-hidden rounded-md">
            {(
              [
                [1, ChevronUp, '올리기'],
                [-1, ChevronDown, '내리기']
              ] as const
            ).map(([delta, Icon, word]) => (
              <button
                key={delta}
                type="button"
                tabIndex={-1}
                aria-label={`${label} ${word}`}
                data-step={delta > 0 ? 'up' : 'down'}
                onClick={() => step(delta)}
                className="flex flex-1 items-center justify-center text-gray-400 transition hover:bg-purple-50 hover:text-purple-600 dark:hover:bg-purple-500/15 dark:hover:text-purple-300"
              >
                <Icon size={11} />
              </button>
            ))}
          </span>
        )}
        {mesoHint && <KoreanAmountHint value={value} />}
      </span>
    </label>
  )
}

/**
 * 입력 방식별 화면을 같은 자리에 겹쳐 두고 고른 것만 보인다 — 칸 크기가 늘 가장 큰 방식에 맞춰져
 * 방식을 바꿔도 카드 높이가 바뀌지 않는다(페이지 길이가 흔들려 스크롤바가 생겼다 사라지지 않게).
 * 고르지 않은 쪽은 보이지 않고 누르거나 탭으로 갈 수 없다(inert)
 */
export function ModeStack<M extends string>({
  mode,
  views
}: {
  mode: M
  views: ReadonlyArray<{ mode: M; content: React.ReactNode }>
}): React.JSX.Element {
  return (
    <div className="grid">
      {views.map((view) => {
        const active = view.mode === mode
        return (
          <div
            key={view.mode}
            data-mode-view={view.mode}
            aria-hidden={!active}
            inert={!active}
            className={cx(
              'col-start-1 row-start-1 flex flex-wrap content-start items-end gap-3',
              !active && 'invisible'
            )}
          >
            {view.content}
          </div>
        )
      })}
    </div>
  )
}
