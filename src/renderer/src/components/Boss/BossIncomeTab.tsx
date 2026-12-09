import React, { useMemo, useState } from 'react'
import { collectWeekClears } from '@shared/crystalIncome'
import { toWeekKey } from '@shared/kstTime'
import { FilterTabs } from '../../design-system'
import { useCharacterStore } from '../../stores/characterStore'
import { useDropStore } from '../../stores/dropStore'
import { useBossMap } from '../../hooks/useBossMap'
import { getNow } from '../../utils/resetTracker'
import { buildBossIncomeRanking, rankFromWeekKey } from '../../utils/bossPage'
import { formatMeso } from '../../utils/incomeCalculator'
import BossLabel from './BossLabel'

type Range = 'all' | '12' | '4'

const RANGE_TABS: { value: Range; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: '12', label: '최근 12주' },
  { value: '4', label: '최근 4주' }
]

/** 합계 대비 비율 '12.3%' (0.1% 미만은 '<0.1%') */
function formatShare(income: number, total: number): string {
  if (total <= 0) return '0%'
  const percent = (income / total) * 100
  if (percent > 0 && percent < 0.1) return '<0.1%'
  return `${percent.toFixed(1)}%`
}

/** 보스별 수익 — 결산 기록과 이번 주 처치로 보스마다 번 결정 합계 순위 */
export default function BossIncomeTab(): React.JSX.Element {
  const history = useDropStore((state) => state.history)
  const characters = useCharacterStore((state) => state.characters)
  const bossMap = useBossMap()
  const [range, setRange] = useState<Range>('all')

  const rows = useMemo(() => {
    const now = getNow()
    const weekKey = toWeekKey(now)
    const currentClears = collectWeekClears(characters, bossMap, weekKey)
    const from = rankFromWeekKey(now, range === 'all' ? null : Number(range))
    return buildBossIncomeRanking(history, weekKey, currentClears, from)
  }, [history, characters, bossMap, range])
  const max = rows[0]?.income ?? 0
  const total = rows.reduce((sum, row) => sum + row.income, 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-2.5 shadow-xs dark:border-gray-700 dark:bg-gray-800">
        <FilterTabs
          variant="solid"
          aria-label="기간"
          value={range}
          onChange={setRange}
          options={RANGE_TABS}
        />
        {rows.length > 0 && (
          <p className="ml-auto text-sm text-gray-500 dark:text-gray-400">
            합계{' '}
            <span className="font-bold text-amber-600 tabular-nums dark:text-amber-400">
              {formatMeso(total)}
            </span>
            <span className="ml-1 text-xs">· 판매 한도 적용 전</span>
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
          보스 처치 기록이 없습니다
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:divide-gray-700/70 dark:border-gray-700 dark:bg-gray-800">
          {rows.map((row, index) => (
            <li
              key={row.bossKey}
              data-boss-income-row={row.bossKey}
              className="flex items-center gap-3 px-4 py-2.5"
            >
              <span className="w-6 shrink-0 text-center text-sm font-extrabold text-gray-400 tabular-nums">
                {index + 1}
              </span>
              <BossLabel
                name={row.name}
                difficulty={row.difficulty}
                resetType={bossMap.get(row.bossKey)?.resetType}
                className="w-56 shrink-0"
              />
              <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div
                  className="h-full rounded-full bg-amber-400"
                  style={{ width: `${max > 0 ? Math.max(2, (row.income / max) * 100) : 0}%` }}
                />
              </div>
              <span className="w-24 shrink-0 text-right text-sm font-bold text-gray-900 tabular-nums dark:text-gray-50">
                {formatMeso(row.income)}
              </span>
              <span
                data-boss-income-share
                className="w-14 shrink-0 text-right text-xs font-semibold text-amber-600 tabular-nums dark:text-amber-400"
              >
                {formatShare(row.income, total)}
              </span>
              <span className="w-14 shrink-0 text-right text-xs text-gray-500 tabular-nums dark:text-gray-400">
                {row.clears}회
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
