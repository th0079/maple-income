import { useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import type { Character, SymbolSpectrumStat } from '@shared/types'
import { cx } from '../../design-system'
import { formatMeso } from '../../utils/incomeCalculator'
import { formatMesoInput, parseMesoInput } from '../../utils/koreanNumber'
import {
  SPECTRUM_MAX_LEVEL,
  SPECTRUM_TARGET_LEVELS,
  SPECTRUM_TRY_CORES,
  SPECTRUM_TRY_MESO,
  calculateSpectrumExpectation
} from '../../utils/spectrumCalculator'
import KoreanAmountHint from '../Common/KoreanAmountHint'
import {
  Chip,
  CostPart,
  INPUT_CLASS,
  Operator,
  Section
} from '../EnhanceHistory/components/calculatorCommon'
import { digitsOnly, toInt } from '../EnhanceHistory/lib/calculatorInput'
import SpecGoalButton from './SpecGoalButton'

interface StatForm {
  name: string
  level: string
  /** 계산에서 뺀 스탯은 null */
  target: number | null
}

/** 어센틱 스펙트럼 기댓값 계산 — 지금 레벨은 조회한 프라임 어센틱심볼에서 채운다 */
export default function SpectrumCalculator({
  character,
  spectrum
}: {
  character: Character | null
  spectrum: readonly SymbolSpectrumStat[]
}): React.JSX.Element {
  const [stats, setStats] = useState<StatForm[]>(() =>
    spectrum.map((stat) => ({
      name: stat.stat_name,
      level: String(stat.stat_level),
      target: SPECTRUM_MAX_LEVEL
    }))
  )
  const [corePrice, setCorePrice] = useState('')
  const updateStat = (index: number, patch: Partial<StatForm>): void =>
    setStats((prev) => prev.map((stat, i) => (i === index ? { ...stat, ...patch } : stat)))

  const result = useMemo(
    () =>
      calculateSpectrumExpectation(
        stats.map(({ level, target }) => ({ level: toInt(level), target }))
      ),
    [stats]
  )
  const hasInvalidLevel = stats.some(({ level }) => !(toInt(level) <= SPECTRUM_MAX_LEVEL))
  const price = parseMesoInput(corePrice)
  const costOf = (tries: number): number => tries * (SPECTRUM_TRY_MESO + SPECTRUM_TRY_CORES * price)
  const formatCount = (value: number): string => Math.round(value).toLocaleString()

  return (
    <section
      data-spectrum-calculator
      className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      <h2 className="text-base font-bold text-slate-900 dark:text-white">
        어센틱 스펙트럼 기댓값 계산
      </h2>

      <Section title="스탯 레벨">
        <div className="flex flex-wrap gap-1.5">
          {SPECTRUM_TARGET_LEVELS.map((target) => (
            <Chip
              key={target}
              active={stats.every((stat) => stat.target === target)}
              onClick={() => setStats((prev) => prev.map((stat) => ({ ...stat, target })))}
            >
              모두 {target}
            </Chip>
          ))}
        </div>
        <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
          {stats.map((stat, index) => (
            <div key={stat.name} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-gray-600 dark:text-gray-300">
                {stat.name}
              </span>
              <input
                value={stat.level}
                onChange={(event) =>
                  updateStat(index, { level: digitsOnly(event.target.value, 2) })
                }
                inputMode="numeric"
                placeholder={`0~${SPECTRUM_MAX_LEVEL}`}
                aria-label={`${stat.name} 현재 레벨`}
                className={cx(INPUT_CLASS, 'max-w-16 text-center')}
              />
              <ArrowRight size={14} className="shrink-0 text-gray-400" />
              <select
                value={stat.target ?? ''}
                onChange={(event) =>
                  updateStat(index, {
                    target: event.target.value === '' ? null : Number(event.target.value)
                  })
                }
                aria-label={`${stat.name} 목표 레벨`}
                className={cx(INPUT_CLASS, 'max-w-20')}
              >
                <option value="">제외</option>
                {SPECTRUM_TARGET_LEVELS.map((target) => (
                  <option key={target} value={target}>
                    {target}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </Section>

      <Section title="시세">
        <label className="flex max-w-xs flex-col gap-1 pb-3 text-xs font-semibold text-gray-500 dark:text-gray-400">
          어센틱코어 : 울티마 폴리스
          <span className="relative">
            <input
              value={corePrice}
              onChange={(event) => setCorePrice(formatMesoInput(event.target.value))}
              inputMode="numeric"
              placeholder="0"
              className={cx(INPUT_CLASS, 'pr-10')}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
              메소
            </span>
            <KoreanAmountHint value={corePrice} />
          </span>
        </label>
      </Section>

      {result ? (
        <>
          <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
            <CostPart
              label="기댓값"
              value={formatMeso(costOf(result.tries))}
              sub={`${formatCount(result.tries)}회`}
              highlight
            />
            <Operator>=</Operator>
            <CostPart label="강화 비용" value={formatMeso(result.meso)} />
            <Operator>+</Operator>
            <CostPart
              label="어센틱코어"
              value={formatMeso(result.cores * price)}
              sub={`${formatCount(result.cores)}개`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
              {(
                [
                  ['50% 확률', result.medianTries],
                  ['90% 확률', result.p90Tries]
                ] as const
              ).map(([label, tries]) => (
                <div key={label} className="flex gap-2 tabular-nums">
                  <dt className="font-semibold text-gray-500 dark:text-gray-400">{label}</dt>
                  <dd className="text-gray-800 dark:text-gray-200">
                    {tries.toLocaleString()}회 · {formatMeso(costOf(tries))}
                  </dd>
                </div>
              ))}
            </dl>
            <SpecGoalButton
              character={character}
              title="어센틱 스펙트럼"
              cost={costOf(result.tries)}
              memo={`어센틱코어 ${formatCount(result.cores)}개`}
            />
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-xs text-gray-400 dark:border-gray-700 dark:text-gray-500">
          {hasInvalidLevel ? '현재 레벨을 0~50으로 입력하세요' : '남은 강화 없음'}
        </p>
      )}
    </section>
  )
}
