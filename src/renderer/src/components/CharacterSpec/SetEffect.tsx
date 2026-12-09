import React, { useState } from 'react'
import Collapsible from '../Common/Collapsible'
import type { SetEffectResponse, SetEffect as SetEffectType } from '@shared/types'
import { formatSetEffectStat, formatSetEffectValue, sumSetEffects } from '../../utils/setEffect'

interface Props {
  data: SetEffectResponse | null
}

function getCountColor(count: number): string {
  if (count >= 7) return 'text-red-500   dark:text-red-400   font-extrabold'
  if (count >= 5) return 'text-orange-500 dark:text-orange-400 font-bold'
  if (count >= 3) return 'text-blue-500  dark:text-blue-400  font-semibold'
  return 'text-gray-400'
}

function SetCard({ set }: { set: SetEffectType }): React.JSX.Element {
  const [expanded, setExpanded] = useState(false)
  const count = set.total_set_count

  // 적용 중인 단계를 모두 더한 효과
  const total = sumSetEffects([set])
  const summary = [...total.stats.map(formatSetEffectStat), ...total.others].join(' · ')

  return (
    <div>
      <button
        className="w-full flex items-center gap-3 px-5 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition text-left"
        onClick={() => setExpanded((p) => !p)}
      >
        {/* 착용 수 */}
        <div
          className={`text-lg w-7 text-center shrink-0 leading-none tabular-nums ${getCountColor(count)}`}
        >
          {count}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-semibold text-slate-800 dark:text-gray-100">
            {set.set_name}
          </p>
          {summary && (
            <p className="text-[11px] text-gray-400 mt-0.5 truncate" title={summary}>
              {summary}
            </p>
          )}
        </div>
        <span
          className={`text-gray-300 text-xs transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        >
          ▼
        </span>
      </button>

      <Collapsible open={expanded}>
        <div className="mx-5 mb-2.5 space-y-1 rounded-lg bg-gray-50 px-3 py-2 dark:bg-gray-900/40">
          {(set.set_effect_info ?? []).map((eff, i) => {
            const active = eff.set_count <= count
            return (
              <div
                key={i}
                className={`flex gap-2 text-[13px] ${
                  active ? 'text-slate-700 dark:text-gray-200' : 'text-gray-400 dark:text-gray-500'
                }`}
              >
                <span
                  className={`shrink-0 text-[11px] font-bold w-8 text-center mt-0.5 ${
                    active ? 'text-blue-600 dark:text-blue-400' : 'text-gray-300 dark:text-gray-600'
                  }`}
                >
                  {eff.set_count}셋
                </span>
                <span className="leading-snug">{eff.set_option}</span>
              </div>
            )
          })}
        </div>
      </Collapsible>
    </div>
  )
}

export default function SetEffect({ data }: Props): React.JSX.Element {
  if (!data || (data.set_effect?.length ?? 0) === 0) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-400 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <p className="text-sm">세트 효과 데이터가 없습니다.</p>
      </div>
    )
  }

  const sorted = [...data.set_effect].sort((a, b) => b.total_set_count - a.total_set_count)
  const totalPieces = sorted.reduce((s, e) => s + e.total_set_count, 0)
  const total = sumSetEffects(sorted)

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex items-baseline gap-2 border-b border-gray-100 px-5 py-3 dark:border-gray-700">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">세트 효과</h2>
        <span className="text-xs text-gray-400 dark:text-gray-500">
          {sorted.length}종 · 총 {totalPieces}개
        </span>
      </div>
      {(total.stats.length > 0 || total.others.length > 0) && (
        <div
          data-set-effect-total
          className="border-b border-gray-100 px-5 py-3 dark:border-gray-700"
        >
          <p className="mb-2 text-xs font-semibold text-gray-500 dark:text-gray-400">합산 스탯</p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {total.stats.map((stat) => (
              <div
                key={`${stat.label}${stat.percent ? '%' : ''}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-[13px] dark:bg-gray-900/40"
              >
                <span className="truncate text-gray-500 dark:text-gray-400">{stat.label}</span>
                <span className="shrink-0 font-semibold text-slate-800 tabular-nums dark:text-gray-100">
                  {formatSetEffectValue(stat)}
                </span>
              </div>
            ))}
          </div>
          {total.others.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[12px] text-gray-500 dark:text-gray-400">
              {total.others.map((other) => (
                <li key={other}>{other}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="divide-y divide-gray-100 py-1 dark:divide-gray-700/70">
        {sorted.map((set, i) => (
          <SetCard key={i} set={set} />
        ))}
      </div>
    </div>
  )
}
