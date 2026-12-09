/** 기대(공식) 대비 차이 %p. 나에게 유리하면 초록, 불리하면 빨강 */
export function RateDiff({
  diff,
  higherIsBetter
}: {
  diff: number
  higherIsBetter: boolean
}): React.JSX.Element {
  if (!Number.isFinite(diff)) return <span className="text-slate-400">-</span>
  const rounded = Math.round(diff * 100) / 100
  if (rounded === 0) return <span className="text-slate-500 dark:text-slate-400">±0.00%p</span>
  const favorable = higherIsBetter ? rounded > 0 : rounded < 0
  return (
    <span
      className={`font-semibold ${
        favorable ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
      }`}
    >
      {rounded > 0 ? '+' : ''}
      {rounded.toFixed(2)}%p
    </span>
  )
}

export function ProbabilitySection({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
      {description && (
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  )
}
