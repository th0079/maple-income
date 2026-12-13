import { Plus, Trash2, X } from 'lucide-react'
import { Button, cx } from '../../../design-system'
import {
  describeTargetKey,
  type PotentialTargetKey,
  type PotentialTargetOption
} from '../lib/potentialCalculator'
import {
  emptyConditionGroup,
  type ConditionGroupInput,
  type ConditionInput
} from '../lib/potentialTargets'
import { decimalOnly } from '../lib/calculatorInput'
import { INPUT_CLASS, LabeledSwitch } from './calculatorCommon'

/** 한 묶음의 조건은 잠재능력 줄 수만큼 */
const MAX_CONDITIONS = 3
/** 또는으로 이을 수 있는 묶음 수 */
const MAX_GROUPS = 5

const ICON_BUTTON_CLASS =
  'flex shrink-0 cursor-pointer items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-600 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200 dark:disabled:hover:bg-transparent dark:disabled:hover:text-gray-400'
const ROW_BUTTON_CLASS = cx(
  ICON_BUTTON_CLASS,
  'w-9 self-stretch border border-gray-300 dark:border-gray-600'
)

function nextId(items: readonly { id: number }[]): number {
  return Math.max(-1, ...items.map((item) => item.id)) + 1
}

function replaceById<T extends { id: number }>(items: readonly T[], next: T): T[] {
  return items.map((item) => (item.id === next.id ? next : item))
}

function optionLabel({ label, unit }: PotentialTargetOption): string {
  return unit ? `${label} ${unit}` : label
}

/** 조건 한 줄: 옵션 · 최소값 · 첫 줄은 추가, 나머지는 빼기 */
function ConditionRow({
  condition,
  availableOptions,
  onChange,
  action
}: {
  condition: ConditionInput
  availableOptions: readonly PotentialTargetOption[]
  onChange: (next: ConditionInput) => void
  action: React.ReactNode
}): React.JSX.Element {
  const selected = condition.key === '' ? null : describeTargetKey(condition.key)
  // 고른 옵션은 지금 확률표에 없어도(받는 중·다른 장비로 바꿈) 목록에 남긴다
  const missing = !!selected && !availableOptions.some((option) => option.key === selected.key)
  const choices = missing ? [...availableOptions, selected] : availableOptions
  const hasValue = selected?.hasValue ?? false
  return (
    <div className="flex items-center gap-1.5" data-potential-condition>
      <select
        value={condition.key}
        disabled={choices.length === 0}
        onChange={(event) => {
          const key = event.target.value as PotentialTargetKey | ''
          const keepMin = key !== '' && describeTargetKey(key).hasValue
          onChange({ ...condition, key, min: keepMin ? condition.min : '' })
        }}
        aria-label="옵션"
        aria-invalid={missing && availableOptions.length > 0}
        className={cx(
          INPUT_CLASS,
          'min-w-0 flex-1 aria-invalid:border-rose-400 dark:aria-invalid:border-rose-500'
        )}
      >
        <option value="">선택 안 함</option>
        {choices.map((option) => (
          <option key={option.key} value={option.key}>
            {optionLabel(option)}
          </option>
        ))}
      </select>
      <input
        value={condition.min}
        disabled={!hasValue}
        onChange={(event) => onChange({ ...condition, min: decimalOnly(event.target.value, 5) })}
        inputMode="decimal"
        placeholder="최소값"
        aria-label="최소값"
        className={cx(INPUT_CLASS, '!w-20 shrink-0')}
      />
      {action}
    </div>
  )
}

function ConditionGroup({
  title,
  group,
  availableOptions,
  onChange
}: {
  title: string
  group: ConditionGroupInput
  availableOptions: readonly PotentialTargetOption[]
  onChange: (next: ConditionGroupInput) => void
}): React.JSX.Element {
  const setConditions = (conditions: ConditionInput[]): void => onChange({ ...group, conditions })
  return (
    <div className="space-y-1.5" data-potential-target-group>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{title}</span>
        <LabeledSwitch
          label="합산"
          checked={group.sum}
          onToggle={() => onChange({ ...group, sum: !group.sum })}
        />
      </div>
      {group.conditions.map((condition, index) => (
        <ConditionRow
          key={condition.id}
          condition={condition}
          availableOptions={availableOptions}
          onChange={(next) => setConditions(replaceById(group.conditions, next))}
          action={
            index === 0 ? (
              <button
                type="button"
                aria-label="옵션 추가"
                disabled={group.conditions.length >= MAX_CONDITIONS}
                onClick={() =>
                  setConditions([
                    ...group.conditions,
                    { id: nextId(group.conditions), key: '', min: '' }
                  ])
                }
                className={ROW_BUTTON_CLASS}
              >
                <Plus size={16} />
              </button>
            ) : (
              <button
                type="button"
                aria-label="옵션 빼기"
                onClick={() =>
                  setConditions(group.conditions.filter((item) => item.id !== condition.id))
                }
                className={ROW_BUTTON_CLASS}
              >
                <Trash2 size={16} />
              </button>
            )
          }
        />
      ))}
    </div>
  )
}

/**
 * 기댓값 계산기의 옵션 목표 입력 — 메이플 옥션의 잠재능력 검색 조건처럼 옵션·최소값을 고르고 합산을 켜고 끈다.
 * 묶음 안의 조건은 모두, 묶음끼리는 하나만(또는) 채우면 된다
 */
export default function PotentialOptionTargets({
  title,
  groups,
  availableOptions,
  onChange
}: {
  title: string
  groups: ConditionGroupInput[]
  /** 확률표를 받기 전에는 null */
  availableOptions: readonly PotentialTargetOption[] | null
  onChange: (groups: ConditionGroupInput[]) => void
}): React.JSX.Element {
  return (
    <div className="space-y-3">
      {groups.map((group, index) => (
        <div key={group.id} className="space-y-3">
          {index > 0 && (
            <div className="flex items-center gap-2" data-potential-or>
              <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">또는</span>
              <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
              <button
                type="button"
                aria-label="또는 조건 빼기"
                onClick={() => onChange(groups.filter((item) => item.id !== group.id))}
                className={cx(ICON_BUTTON_CLASS, 'p-1.5')}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <ConditionGroup
            title={title}
            group={group}
            availableOptions={availableOptions ?? []}
            onChange={(next) => onChange(replaceById(groups, next))}
          />
        </div>
      ))}
      {groups.length < MAX_GROUPS && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...groups, emptyConditionGroup(nextId(groups))])}
        >
          <Plus size={14} />
          또는 추가
        </Button>
      )}
    </div>
  )
}
