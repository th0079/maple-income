import { useMemo, useState } from 'react'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { Button, cx } from '../../../design-system'
import KoreanAmountHint from '../../Common/KoreanAmountHint'
import { formatMesoInput, parseMesoInput } from '../../../utils/koreanNumber'
import { formatMeso } from '../../../utils/incomeCalculator'
import {
  RECOVERY_STARS,
  SAFEGUARD_STARS,
  calculateStarforceExpectation,
  getStarforceMaxStar,
  type MvpGrade,
  type StarforceCalcEvent,
  type StarforceCalcResult,
  type StarforceStageResult
} from '../lib/starforceCalculator'
import StarforceEquipmentPicker, { type PickedEquipment } from './StarforceEquipmentPicker'
import { INPUT_CLASS, Chip, Field, Section, CostPart, Operator } from './calculatorCommon'
import {
  digitsOnly,
  formatCount,
  getBaseEquipmentLevel,
  toInt,
  toggle
} from '../lib/calculatorInput'
import type { EquipItem } from '../../CharacterEquipment/types'
import { toNumber } from '../../CharacterEquipment/lib/equipment'

const MVP_OPTIONS: Array<{ value: MvpGrade; label: string }> = [
  { value: 'bronze', label: '없음/브론즈' },
  { value: 'silver', label: '실버' },
  { value: 'gold', label: '골드' },
  { value: 'diamond', label: '다이아/레드/블랙' }
]

const EVENT_OPTIONS: Array<{ value: StarforceCalcEvent; label: string }> = [
  { value: 'none', label: '없음' },
  { value: 'recoveryDiscount', label: '흔적 복구 비용 20% 할인' },
  { value: 'costDiscount', label: '스타포스 강화 비용 30% 할인' },
  { value: 'destroyDecrease', label: '파괴 확률 30% 감소' },
  { value: 'shining', label: '샤이닝 스타포스' }
]

/** 기대 합계를 앞에 두고, 기대 강화·복구·노작 비용이 더해져 나온 값임을 보여 준다 */
function CostSummary({
  result,
  spareCost
}: {
  result: StarforceCalcResult
  spareCost: number
}): React.JSX.Element {
  const spareValue = result.spares * spareCost
  return (
    <div
      className="mb-3 grid grid-cols-1 items-stretch gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]"
      data-starforce-calc-summary
    >
      <CostPart
        label="기댓값"
        value={formatMeso(result.total)}
        sub={`파괴 ${formatCount(result.destroys)}회`}
        highlight
      />
      <Operator>=</Operator>
      <CostPart label="강화 비용" value={formatMeso(result.meso - result.recoveryMeso)} />
      <Operator>+</Operator>
      <CostPart label="복구 비용" value={formatMeso(result.recoveryMeso)} />
      <Operator>+</Operator>
      <CostPart
        label="노작 비용"
        value={formatMeso(spareValue)}
        sub={
          spareCost > 0
            ? `${formatCount(result.spares)}개 × ${formatMeso(spareCost)}`
            : `${formatCount(result.spares)}개`
        }
      />
    </div>
  )
}

function ResultPanel({
  result,
  spareCost,
  optimize,
  onToggleOptimize
}: {
  result: StarforceCalcResult | null
  spareCost: number
  optimize: boolean
  onToggleOptimize: () => void
}): React.JSX.Element {
  const safeguardLabels =
    result?.reachableStages
      .filter((stage) => stage.plan.safeguard)
      .map((stage) => `${stage.fromStar}>${stage.fromStar + 1}`) ?? []
  const traceLabels = [
    ...new Set(
      result?.reachableStages
        .filter((stage) => stage.plan.trace)
        .map((stage) => `${Math.min(stage.fromStar, 22)}성`) ?? []
    )
  ]
  const runningSum = (pick: (stage: StarforceStageResult) => number): number[] =>
    result?.stages.reduce<number[]>(
      (sums, stage) => [...sums, (sums[sums.length - 1] ?? 0) + pick(stage)],
      []
    ) ?? []
  const cumulative = runningSum((stage) => stage.total)
  // 그 단계에 도달할 때까지 생기는 파괴 횟수·드는 노작 개수 (아래로 갈수록 더한다)
  const cumulativeDestroys = runningSum((stage) => stage.destroys)
  const cumulativeSpares = runningSum((stage) => stage.spares)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">결과</h3>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200">
          <button
            type="button"
            role="switch"
            aria-checked={optimize}
            aria-label="최적화"
            onClick={onToggleOptimize}
            className={cx(
              'relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors',
              optimize ? 'bg-amber-500' : 'bg-gray-200 dark:bg-gray-600'
            )}
          >
            <span
              className={cx(
                'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform',
                optimize ? 'translate-x-4' : 'translate-x-0'
              )}
            />
          </button>
          최적화
        </label>
      </div>

      <dl className="mb-3 space-y-1 text-xs">
        <div className="flex gap-2">
          <dt className="w-14 shrink-0 font-semibold text-gray-500 dark:text-gray-400">파괴방지</dt>
          <dd className="text-gray-800 dark:text-gray-200">
            {safeguardLabels.length > 0 ? safeguardLabels.join(' · ') : '없음'}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="w-14 shrink-0 font-semibold text-gray-500 dark:text-gray-400">흔적복구</dt>
          <dd className="text-gray-800 dark:text-gray-200">
            {traceLabels.length > 0 ? traceLabels.join(' · ') : '없음'}
          </dd>
        </div>
      </dl>

      {result ? (
        <>
          <CostSummary result={result} spareCost={spareCost} />
          <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
            <table className="w-full text-xs" data-starforce-calc-table>
              <thead className="bg-gray-100 text-gray-700 dark:bg-gray-900/60 dark:text-gray-200">
                <tr>
                  <th className="px-2.5 py-2 text-left">강화 단계</th>
                  <th className="px-2.5 py-2 text-right">기댓값</th>
                  <th className="px-2.5 py-2 text-right">노작 개수</th>
                  <th className="px-2.5 py-2 text-right">파괴</th>
                  <th className="px-2.5 py-2 text-right">누적</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {result.stages.map((stage, index) => {
                  return (
                    <tr key={stage.fromStar}>
                      <td className="px-2.5 py-1.5 whitespace-nowrap font-semibold text-gray-900 dark:text-white">
                        {stage.fromStar} → {stage.fromStar + 1}
                        {stage.plan.safeguard && (
                          <span className="ml-1.5 rounded bg-sky-100 px-1 text-[10px] text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                            파방
                          </span>
                        )}
                        {stage.plan.trace && (
                          <span className="ml-1.5 rounded bg-violet-100 px-1 text-[10px] text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                            {Math.min(stage.fromStar, 22)}성 복구
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-gray-800 dark:text-gray-100">
                        {formatMeso(stage.total)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-gray-600 dark:text-gray-300">
                        {formatCount(cumulativeSpares[index])}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-rose-600 dark:text-rose-300">
                        {formatCount(cumulativeDestroys[index])}
                      </td>
                      <td className="px-2.5 py-1.5 text-right tabular-nums text-gray-600 dark:text-gray-300">
                        {formatMeso(cumulative[index])}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-xs text-gray-400 dark:border-gray-700 dark:text-gray-500">
          장비 레벨과 스타포스를 입력하세요
        </p>
      )}
    </section>
  )
}

const DEFAULT_FORM = {
  level: '',
  currentStar: '',
  targetStar: '',
  spareCost: '',
  mvp: 'bronze' as MvpGrade,
  pcRoom: false,
  event: 'none' as StarforceCalcEvent,
  safeguardStars: [] as number[],
  recoveryStars: [] as number[]
}

/** 장비창에서 고른 장비의 이름·레벨·지금 별 */
function PickedStarforceItem({ item }: { item: EquipItem | null }): React.JSX.Element {
  if (!item) {
    return <p className="py-2 text-center text-xs text-gray-400 dark:text-gray-500">없음</p>
  }
  const level = getBaseEquipmentLevel(item)
  return (
    <div className="flex items-center gap-3" data-picked-item>
      <img src={item.item_icon} alt="" className="h-10 w-10 shrink-0 object-contain" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
          {item.item_name}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Lv.{level}
          <span className="ml-1.5 font-semibold text-amber-600 tabular-nums dark:text-amber-300">
            ★ {toNumber(item.starforce)} / {getStarforceMaxStar(level)}
          </span>
        </p>
      </div>
    </div>
  )
}

/** 스타포스 기댓값 계산기 (강화 기록 > 스타포스 > 기댓값 계산) */
export default function StarforceCalculator(): React.JSX.Element {
  const [form, setForm] = useState(DEFAULT_FORM)
  const [optimize, setOptimize] = useState(false)
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  // 장비창에서 고른 장비 (레벨·현재 별을 직접 바꾸면 pickedKey가 비면서 카드도 비운다)
  const [pickedItem, setPickedItem] = useState<EquipItem | null>(null)
  const update = (patch: Partial<typeof DEFAULT_FORM>): void =>
    setForm((prev) => ({ ...prev, ...patch }))

  const level = toInt(form.level)
  const maxStar = Number.isFinite(level) && level > 0 ? getStarforceMaxStar(level) : 30

  const result = useMemo(
    () =>
      calculateStarforceExpectation({
        level,
        currentStar: toInt(form.currentStar),
        targetStar: toInt(form.targetStar),
        spareCost: parseMesoInput(form.spareCost),
        mvp: form.mvp,
        pcRoom: form.pcRoom,
        event: form.event,
        safeguardStars: form.safeguardStars,
        recoveryStars: form.recoveryStars,
        optimize
      }),
    [form, level, optimize]
  )

  function handlePick(picked: PickedEquipment): void {
    const pickedMax = getStarforceMaxStar(picked.level)
    const current = Math.min(picked.star, pickedMax)
    setPickedKey(picked.key)
    setPickedItem(picked.item)
    setForm((prev) => {
      const target = toInt(prev.targetStar)
      const keepTarget = Number.isFinite(target) && target > current && target <= pickedMax
      return {
        ...prev,
        level: String(picked.level),
        currentStar: String(current),
        targetStar: keepTarget ? prev.targetStar : current < pickedMax ? String(current + 1) : ''
      }
    })
  }

  return (
    <div className="space-y-4" data-starforce-calculator>
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">스타포스 기댓값 계산</h3>

        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <div className="shrink-0 space-y-4">
            <Section title="내 장비">
              <StarforceEquipmentPicker selectedKey={pickedKey} onPick={handlePick} />
            </Section>
            <Section title="선택한 장비">
              <PickedStarforceItem item={pickedKey ? pickedItem : null} />
            </Section>
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <Section title="장비 정보">
              <div className="grid grid-cols-2 gap-3 pb-3">
                <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                  장비 레벨
                  <input
                    value={form.level}
                    onChange={(event) => {
                      setPickedKey(null)
                      update({ level: digitsOnly(event.target.value, 3) })
                    }}
                    inputMode="numeric"
                    placeholder="1~250"
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                  노작 가격
                  <span className="relative">
                    <input
                      value={form.spareCost}
                      onChange={(event) =>
                        update({ spareCost: formatMesoInput(event.target.value) })
                      }
                      inputMode="numeric"
                      placeholder="0"
                      className={cx(INPUT_CLASS, 'pr-10')}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400">
                      메소
                    </span>
                    <KoreanAmountHint value={form.spareCost} />
                  </span>
                </label>
              </div>
            </Section>

            <Section title="스타포스">
              <div className="flex items-end justify-center gap-3">
                <label className="flex w-24 flex-col gap-1 text-center text-xs font-semibold text-gray-500 dark:text-gray-400">
                  현재
                  <input
                    value={form.currentStar}
                    onChange={(event) => {
                      setPickedKey(null)
                      update({ currentStar: digitsOnly(event.target.value, 2) })
                    }}
                    inputMode="numeric"
                    placeholder={`0~${maxStar - 1}`}
                    className={cx(INPUT_CLASS, 'text-center')}
                  />
                </label>
                <ArrowRight size={16} className="mb-2 shrink-0 text-gray-400" />
                <label className="flex w-24 flex-col gap-1 text-center text-xs font-semibold text-gray-500 dark:text-gray-400">
                  목표
                  <input
                    value={form.targetStar}
                    onChange={(event) => update({ targetStar: digitsOnly(event.target.value, 2) })}
                    inputMode="numeric"
                    placeholder={`1~${maxStar}`}
                    className={cx(INPUT_CLASS, 'text-center')}
                  />
                </label>
              </div>
            </Section>

            <Section title="할인">
              <Field label="MVP">
                {MVP_OPTIONS.map((option) => (
                  <Chip
                    key={option.value}
                    active={form.mvp === option.value}
                    onClick={() => update({ mvp: option.value })}
                  >
                    {option.label}
                  </Chip>
                ))}
              </Field>
              <Field label="PC방">
                <Chip active={!form.pcRoom} onClick={() => update({ pcRoom: false })}>
                  해제
                </Chip>
                <Chip active={form.pcRoom} onClick={() => update({ pcRoom: true })}>
                  적용
                </Chip>
              </Field>
              <Field label="이벤트">
                {EVENT_OPTIONS.map((option) => (
                  <Chip
                    key={option.value}
                    active={form.event === option.value}
                    onClick={() => update({ event: option.value })}
                  >
                    {option.label}
                  </Chip>
                ))}
              </Field>
            </Section>

            <Section title="파괴">
              <Field label="파괴방지">
                {SAFEGUARD_STARS.map((star) => (
                  <Chip
                    key={star}
                    active={form.safeguardStars.includes(star)}
                    disabled={optimize}
                    onClick={() => update({ safeguardStars: toggle(form.safeguardStars, star) })}
                  >
                    {star}&gt;{star + 1}
                  </Chip>
                ))}
              </Field>
              <Field label="흔적복구">
                {RECOVERY_STARS.map((star) => (
                  <Chip
                    key={star}
                    active={form.recoveryStars.includes(star)}
                    disabled={optimize}
                    onClick={() => update({ recoveryStars: toggle(form.recoveryStars, star) })}
                  >
                    {star}성
                  </Chip>
                ))}
              </Field>
            </Section>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => {
            setForm(DEFAULT_FORM)
            setPickedKey(null)
          }}
          className="w-full justify-center"
        >
          <RotateCcw size={14} />
          입력 초기화
        </Button>
      </section>

      <ResultPanel
        result={result}
        spareCost={parseMesoInput(form.spareCost)}
        optimize={optimize}
        onToggleOptimize={() => setOptimize((prev) => !prev)}
      />
    </div>
  )
}
