import { useState } from 'react'
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { getCubeImageUrl } from '../lib/itemImages'
import { POTENTIAL_GRADE_ORDER } from '../lib/potential'

function HistoryDetailSection({
  title,
  children,
  className = ''
}: {
  title: string
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 ${className}`.trim()}
    >
      <h3 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function UsageCountGrid({
  items
}: {
  items: Array<{ label: string; count: number }>
}): React.JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => {
        const imageUrl = getCubeImageUrl(item.label)

        return (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/80"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                {imageUrl ? (
                  <img src={imageUrl} alt={item.label} className="h-9 w-9 object-contain" />
                ) : (
                  <Sparkles size={18} className="text-slate-400 dark:text-slate-500" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300 break-words">
                  {item.label}
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {item.count.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ResetCountTable({
  mainCounts,
  additionalCounts,
  mainLabel
}: {
  mainCounts: Record<string, number>
  /** 없으면 에디셔널 열을 그리지 않는다 (소울 잠재능력) */
  additionalCounts: Record<string, number> | null
  mainLabel: string
}): React.JSX.Element {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <tr>
            <th className="px-4 py-3 text-left">등급</th>
            <th className="px-4 py-3 text-right">{mainLabel}</th>
            {additionalCounts && <th className="px-4 py-3 text-right">에디잠재</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900/60">
          {POTENTIAL_GRADE_ORDER.map((grade) => (
            <tr key={grade}>
              <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{grade}</td>
              <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">
                {(mainCounts[grade] ?? 0).toLocaleString()}
              </td>
              {additionalCounts && (
                <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-200">
                  {(additionalCounts[grade] ?? 0).toLocaleString()}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function PotentialSummaryPanel({
  typeLabel,
  typeCounts,
  mainCounts,
  additionalCounts,
  mainLabel = '잠재'
}: {
  typeLabel: string
  typeCounts: Array<{ label: string; count: number }>
  mainCounts: Record<string, number>
  additionalCounts: Record<string, number> | null
  mainLabel?: string
}): React.JSX.Element {
  const [open, setOpen] = useState(false)

  return (
    <section className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-4 text-left"
      >
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">상세 요약</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {typeLabel}, 재설정 횟수 · 등급업 확률은 &apos;확률 비교&apos;에서 확인하세요
          </p>
        </div>
        <span className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
          {open ? '접기' : '펼치기'}
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-slate-200 px-4 py-4 dark:border-slate-800">
          <HistoryDetailSection title={typeLabel}>
            <UsageCountGrid items={typeCounts} />
          </HistoryDetailSection>

          <HistoryDetailSection title="재설정 횟수">
            <ResetCountTable
              mainCounts={mainCounts}
              additionalCounts={additionalCounts}
              mainLabel={mainLabel}
            />
          </HistoryDetailSection>
        </div>
      )}
    </section>
  )
}
