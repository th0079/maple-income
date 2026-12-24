import type { Character, HexaMatrixResponse, SymbolEquipmentResponse } from '@shared/types'
import { useSettingsStore } from '../../stores/settingsStore'
import { formatMeso } from '../../utils/incomeCalculator'
import { calcHexaRemainingMeso, calcSymbolRemainingMeso } from '../../utils/specUpgradeCost'
import SpecGoalButton from './SpecGoalButton'

interface CostRow {
  label: string
  goalTitle: string
  /** 조각 시세를 정하지 않아 메소로 바꿀 수 없으면 null */
  meso: number | null
  sub?: string
}

/** 심볼·헥사 만렙까지 남은 비용과 그 합계 (헥사·심볼 탭 맨 위) */
export default function RemainingCostCard({
  character,
  symbol,
  hexaMatrix
}: {
  character: Character | null
  symbol: SymbolEquipmentResponse | null
  hexaMatrix: HexaMatrixResponse | null
}): React.JSX.Element | null {
  const fragmentPrice = useSettingsStore((state) => state.solErdaFragmentPrice)
  const symbolMeso = calcSymbolRemainingMeso(symbol?.symbol)
  const hexa = calcHexaRemainingMeso(hexaMatrix?.character_hexa_core_equipment, fragmentPrice)

  const rows: CostRow[] = []
  if (symbolMeso > 0) rows.push({ label: '심볼', goalTitle: '심볼 만렙', meso: symbolMeso })
  if (hexa.frag > 0) {
    rows.push({
      label: '헥사 코어',
      goalTitle: '헥사 코어 만렙',
      meso: hexa.meso,
      sub: `솔 에르다 조각 ${hexa.frag.toLocaleString()}개${
        hexa.meso === null ? ' · 조각 시세 미설정' : ` × ${formatMeso(fragmentPrice)}`
      }`
    })
  }
  if (rows.length === 0) return null
  // 메소로 바꾸지 못한 줄이 있으면 합계를 내지 않는다 (남은 비용이 실제보다 작아 보인다)
  const total = rows.some((row) => row.meso === null)
    ? null
    : rows.reduce((sum, row) => sum + (row.meso ?? 0), 0)

  return (
    <section
      data-remaining-cost
      className="rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">만렙까지 남은 비용</h2>
        <p className="text-xl font-bold text-amber-600 tabular-nums dark:text-amber-300">
          {total === null ? '–' : formatMeso(total)}
        </p>
      </div>
      <dl className="mt-2 divide-y divide-gray-100 dark:divide-gray-700">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-3 py-2 last:pb-0">
            <dt className="min-w-0 flex-1 text-[13px] font-semibold text-slate-700 dark:text-gray-200">
              {row.label}
              {row.sub ? (
                <span className="ml-2 text-xs font-normal text-gray-400 tabular-nums dark:text-gray-500">
                  {row.sub}
                </span>
              ) : null}
            </dt>
            <dd className="flex shrink-0 items-center gap-3">
              <span className="text-[13px] font-bold text-slate-800 tabular-nums dark:text-gray-100">
                {row.meso === null ? '–' : formatMeso(row.meso)}
              </span>
              <SpecGoalButton
                character={character}
                title={row.goalTitle}
                cost={row.meso ?? 0}
                memo={row.sub}
              />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
