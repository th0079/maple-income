import { cx } from '../../../design-system'

/** 스타포스·잠재능력 기댓값 계산기가 같이 쓰는 입력·결과 조각 */

export const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm tabular-nums text-gray-900 disabled:cursor-default disabled:border-gray-200 disabled:bg-gray-100 disabled:text-gray-400 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:disabled:border-gray-700 dark:disabled:bg-gray-800 dark:disabled:text-gray-500'

export function Chip({
  active,
  disabled,
  onClick,
  children
}: {
  active: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50',
        active
          ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
          : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700/60'
      )}
    >
      {children}
    </button>
  )
}

export function LabeledSwitch({
  label,
  checked,
  onToggle
}: {
  label: string
  checked: boolean
  onToggle: () => void
}): React.JSX.Element {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={cx(
          'relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors',
          checked ? 'bg-amber-500' : 'bg-gray-200 dark:bg-gray-600'
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0'
          )}
        />
      </button>
      {label}
    </label>
  )
}

export function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <span className="w-16 shrink-0 pt-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">{children}</div>
    </div>
  )
}

export function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <fieldset className="space-y-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
      <legend className="px-1 text-xs font-bold text-amber-600 dark:text-amber-400">{title}</legend>
      {children}
    </fieldset>
  )
}

/** 합계를 이루는 기댓값 하나 (네 칸 모두 같은 크기, 합계 칸만 강조) */
export function CostPart({
  label,
  value,
  sub,
  highlight = false
}: {
  label: string
  value: string
  sub?: string
  highlight?: boolean
}): React.JSX.Element {
  return (
    <div
      className={cx(
        'flex h-full min-w-0 flex-col justify-center rounded-xl border px-3 py-2.5',
        highlight
          ? 'border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10'
          : 'border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900/40'
      )}
    >
      <p
        className={cx(
          'text-[11px]',
          highlight
            ? 'font-semibold text-amber-700 dark:text-amber-300'
            : 'text-gray-500 dark:text-gray-400'
        )}
      >
        {label}
      </p>
      <p
        className={cx(
          'truncate text-lg font-bold tabular-nums',
          highlight ? 'text-amber-600 dark:text-amber-300' : 'text-gray-900 dark:text-white'
        )}
      >
        {value}
      </p>
      <p className="truncate text-[11px] text-gray-500 tabular-nums dark:text-gray-400">
        {sub ?? '\u00a0'}
      </p>
    </div>
  )
}

export function Operator({ children }: { children: string }): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="self-center text-center text-base font-bold text-gray-400 dark:text-gray-500"
    >
      {children}
    </span>
  )
}
