import { useEffect, useState } from 'react'
import { ArrowRight, Plus, RotateCcw, X } from 'lucide-react'
import type { PotentialOptionTable } from '@shared/types'
import { Button, cx } from '../../../design-system'
import { useSettingsStore } from '../../../stores/settingsStore'
import { getCubeUnitPrice } from '../../../utils/cubePrices'
import { formatMeso } from '../../../utils/incomeCalculator'
import { nexonApi } from '../../../services/bridge'
import type { EquipItem } from '../../CharacterEquipment/types'
import {
  POTENTIAL_GRADE_COLOR,
  POTENTIAL_GRADE_LETTER
} from '../../CharacterEquipment/lib/equipment'
import { POTENTIAL_GRADE_ORDER, getPotentialAppraisalCost } from '../lib/potential'
import {
  EMPTY_LINE_TARGETS,
  POTENTIAL_CALC_METHODS,
  POTENTIAL_PARTS,
  POTENTIAL_TARGET_OPTIONS,
  calculatePotentialExpectation,
  getLineTargetProbability,
  getOptionContribution,
  getOptionTargetProbability,
  getPotentialPartId,
  isFixedFirstLineMethod,
  isSoulPotentialMethod,
  matchEquipmentOptionToTable,
  pruneLineTargetsForTable,
  type PotentialCalcMethod,
  type PotentialCalcResult,
  type PotentialGrade,
  type PotentialLineTargets,
  type PotentialStatKey
} from '../lib/potentialCalculator'
import {
  decimalOnly,
  digitsOnly,
  formatCount,
  getBaseEquipmentLevel,
  isSpecialSkillRing,
  toInt
} from '../lib/calculatorInput'
import { formatRate } from '../lib/format'
import { getCubeImageUrl } from '../lib/itemImages'
import { CostPart, Chip, Field, INPUT_CLASS, Operator, Section } from './calculatorCommon'
import EquipmentWindowPicker from './EquipmentWindowPicker'
import SoulAmplificationSections from './SoulAmplificationSections'
import { getItemAmplification, useSoulAmplification } from '../hooks/useSoulAmplification'
import type { SoulAmplificationResult } from '../lib/soulAmplification'

/** 옵션 목표는 세 줄에 동시에 걸 수 있는 만큼 */
const MAX_CONDITIONS = 3
/** 장비 레벨을 입력하는 동안 확률표를 매번 받지 않도록 잠깐 기다린다 */
const TABLE_FETCH_DELAY_MS = 350
const TABLE_LOAD_FAILED = '공식 홈페이지에서 옵션 확률을 불러오지 못했습니다'
const NO_OPTION_DATA = '이 장비 분류·레벨의 옵션 확률이 없습니다'

interface ConditionInput {
  id: number
  key: PotentialStatKey
  min: string
}

interface TableState {
  key: string
  table: PotentialOptionTable | null
  error: string | null
}

function isGrade(value: string | null | undefined): value is PotentialGrade {
  return (POTENTIAL_GRADE_ORDER as readonly string[]).includes(value ?? '')
}

function gradeIndex(grade: PotentialGrade): number {
  return POTENTIAL_GRADE_ORDER.indexOf(grade)
}

function clampGrade(
  grade: PotentialGrade,
  min: PotentialGrade,
  max: PotentialGrade
): PotentialGrade {
  if (gradeIndex(grade) < gradeIndex(min)) return min
  if (gradeIndex(grade) > gradeIndex(max)) return max
  return grade
}

/** 장비창에서 고른 장비의 이름·레벨·지금 붙은 잠재능력(에디셔널 방식이면 에디셔널) */
function PickedItemCard({
  item,
  variant
}: {
  item: EquipItem | null
  variant: 'main' | 'additional' | 'soul'
}): React.JSX.Element {
  if (!item) {
    return <p className="py-2 text-center text-xs text-gray-400 dark:text-gray-500">없음</p>
  }
  const grade =
    variant === 'additional'
      ? item.additional_potential_option_grade
      : variant === 'soul'
        ? item.soul_potential_grade
        : item.potential_option_grade
  const options = (
    variant === 'additional'
      ? [
          item.additional_potential_option_1,
          item.additional_potential_option_2,
          item.additional_potential_option_3
        ]
      : variant === 'soul'
        ? [item.soul_potential_option_1, item.soul_potential_option_2, item.soul_potential_option_3]
        : [item.potential_option_1, item.potential_option_2, item.potential_option_3]
  ).filter((option): option is string => !!option)
  const variantLabel = variant === 'additional' ? '에디셔널 ' : variant === 'soul' ? '소울 ' : ''
  return (
    <div className="flex gap-3" data-picked-item>
      <img src={item.item_icon} alt="" className="h-10 w-10 shrink-0 object-contain" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
          {item.item_name}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Lv.{getBaseEquipmentLevel(item)}
          {isGrade(grade) && (
            <span className="ml-1.5 font-semibold" style={{ color: POTENTIAL_GRADE_COLOR[grade] }}>
              {variantLabel}
              {grade}
            </span>
          )}
        </p>
        {options.length > 0 && (
          <ul className="space-y-0.5 text-xs text-gray-700 dark:text-gray-200">
            {options.map((option, index) => (
              <li key={index}>{option}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/** 증폭 단계 이름 (0은 증폭 전) */
function amplificationLabel(level: number): string {
  return level === 0 ? '증폭 전' : `증폭 ${level}단계`
}

function ResultPanel({
  result,
  isCube,
  status,
  amplification = null,
  missingEtherPrice = false,
  primeCost = null
}: {
  result: PotentialCalcResult | null
  isCube: boolean
  status: string | null
  /** 소울 기댓값 계산: 증폭 결과 (증폭하지 않으면 null) — 기댓값에 더하고 표 앞에 단계를 붙인다 */
  amplification?: SoulAmplificationResult | null
  missingEtherPrice?: boolean
  /** 프라임 큐브 계열(등급 상승 없음): 기댓값 = 큐브 비용 + 감정 비용 분해용 단가 */
  primeCost?: {
    unitCubePrice: number
    appraisalUnitCost: number
  } | null
}): React.JSX.Element {
  const gradeStages = result?.stages.filter((stage) => stage.fromGrade !== null) ?? []
  const optionStage = result?.stages.find((stage) => stage.fromGrade === null) ?? null
  const gradeMeso = gradeStages.reduce((sum, stage) => sum + stage.meso, 0)
  const ampStages = amplification?.stages ?? []
  const ampTotal = amplification?.total ?? 0
  const cumulative = [
    ...ampStages.map((stage) => stage.total),
    ...(result?.stages.map((stage) => stage.meso) ?? [])
  ].reduce<number[]>((sums, meso) => [...sums, (sums[sums.length - 1] ?? 0) + meso], [])
  const hasStages = ampStages.length > 0 || (result?.stages.length ?? 0) > 0
  const totalMeso = ampTotal + (result?.meso ?? 0)
  const countUnit = isCube ? '개' : '회'
  const gradeAttempts = gradeStages.reduce((sum, stage) => sum + stage.attempts, 0)
  const primeAttempts = result?.attempts ?? 0
  const primeCubeMeso = primeCost ? primeAttempts * primeCost.unitCubePrice : 0
  const primeAppraisalMeso = primeCost ? primeAttempts * primeCost.appraisalUnitCost : 0
  // 큐브는 대부분 거래할 수 없어 개수를 크게, 감정 메소를 아래에 둔다 (잠재능력 재설정은 메소가 크게)
  const main = (attempts: number, meso: number): string =>
    isCube ? `${formatCount(attempts)}개` : formatMeso(meso)
  const sub = (attempts: number, meso: number): string =>
    isCube ? `감정 비용 ${formatMeso(meso)}` : `재설정 ${formatCount(attempts)}${countUnit}`

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h3 className="mb-3 text-sm font-bold text-gray-900 dark:text-white">결과</h3>
      {hasStages ? (
        <>
          <div
            className={cx(
              'mb-3 grid grid-cols-1 items-stretch gap-2',
              amplification
                ? 'md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]'
                : 'md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]'
            )}
            data-potential-calc-summary
          >
            {primeCost ? (
              <>
                <CostPart
                  label="기댓값"
                  value={formatMeso(result?.meso ?? 0)}
                  sub={`큐브 ${formatCount(primeAttempts)}개`}
                  highlight
                />
                <Operator>=</Operator>
                <CostPart
                  label="큐브 비용"
                  value={formatMeso(primeCubeMeso)}
                  sub={
                    primeCost.unitCubePrice > 0
                      ? `개당 ${formatMeso(primeCost.unitCubePrice)}`
                      : '큐브 가격 미등록'
                  }
                />
                <Operator>+</Operator>
                <CostPart
                  label="감정 비용"
                  value={formatMeso(primeAppraisalMeso)}
                  sub={`회당 ${formatMeso(primeCost.appraisalUnitCost)}`}
                />
              </>
            ) : (
              <>
                {amplification ? (
                  <CostPart
                    label="기댓값"
                    value={formatMeso(totalMeso)}
                    sub={`증폭 최대 ${formatMeso(amplification.worstTotal)}`}
                    highlight
                  />
                ) : (
                  <CostPart
                    label="기댓값"
                    value={main(result?.attempts ?? 0, result?.meso ?? 0)}
                    sub={sub(result?.attempts ?? 0, result?.meso ?? 0)}
                    highlight
                  />
                )}
                <Operator>=</Operator>
                {amplification && (
                  <>
                    <CostPart
                      label="증폭"
                      value={formatMeso(ampTotal)}
                      sub={
                        missingEtherPrice
                          ? '소울 에테르 시세 미입력'
                          : `${formatCount(amplification.attempts)}회 · 에테르 ${formatMeso(amplification.etherMeso)}`
                      }
                    />
                    <Operator>+</Operator>
                  </>
                )}
                <CostPart
                  label="등급 상승"
                  value={main(gradeAttempts, gradeMeso)}
                  sub={sub(gradeAttempts, gradeMeso)}
                />
                <Operator>+</Operator>
                <CostPart
                  label="옵션"
                  value={main(optionStage?.attempts ?? 0, optionStage?.meso ?? 0)}
                  sub={sub(optionStage?.attempts ?? 0, optionStage?.meso ?? 0)}
                />
              </>
            )}
          </div>
          <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
            <table className="w-full text-xs" data-potential-calc-table>
              <thead className="bg-gray-100 text-gray-700 dark:bg-gray-900/60 dark:text-gray-200">
                <tr>
                  <th className="px-2.5 py-2 text-left">단계</th>
                  <th className="px-2.5 py-2 text-right">1회 확률</th>
                  <th className="px-2.5 py-2 text-right">
                    {isCube ? '큐브' : amplification ? '횟수' : '재설정'}
                  </th>
                  <th className="px-2.5 py-2 text-right">기댓값</th>
                  <th className="px-2.5 py-2 text-right">누적</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {ampStages.map((stage, index) => (
                  <tr key={`amp-${stage.level}`} data-amplification-row={stage.level}>
                    <td className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-gray-900 dark:text-white">
                      {amplificationLabel(stage.level - 1)} → {stage.level}단계
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-600 tabular-nums dark:text-gray-300">
                      {formatRate(stage.firstRate * 100)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-600 tabular-nums dark:text-gray-300">
                      {formatCount(stage.attempts)} (최대 {stage.maxAttempts})
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-800 tabular-nums dark:text-gray-100">
                      {formatMeso(stage.total)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-600 tabular-nums dark:text-gray-300">
                      {formatMeso(cumulative[index])}
                    </td>
                  </tr>
                ))}
                {(result?.stages ?? []).map((stage, index) => (
                  <tr key={stage.fromGrade ?? 'option'}>
                    <td className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-gray-900 dark:text-white">
                      {stage.fromGrade
                        ? `${stage.fromGrade} → ${POTENTIAL_GRADE_ORDER[gradeIndex(stage.fromGrade) + 1]}`
                        : '옵션 목표'}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-600 tabular-nums dark:text-gray-300">
                      {formatRate(stage.probability * 100)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-600 tabular-nums dark:text-gray-300">
                      {formatCount(stage.attempts)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-800 tabular-nums dark:text-gray-100">
                      {formatMeso(stage.meso)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-gray-600 tabular-nums dark:text-gray-300">
                      {formatMeso(cumulative[ampStages.length + index])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-gray-200 py-8 text-center text-xs text-gray-400 dark:border-gray-700 dark:text-gray-500">
          {status ?? '장비 정보와 목표 등급·옵션을 입력하세요'}
        </p>
      )}
    </section>
  )
}

type PotentialTargetMode = 'sum' | 'lines'

interface PotentialForm {
  methodId: string
  partId: number | null
  level: string
  currentGrade: PotentialGrade
  targetGrade: PotentialGrade
  miracleTime: boolean
  /** 프라임 큐브 고정 첫 번째 줄 옵션 (null이면 선택한 장비의 1번째 줄 자동 매칭, ''이면 선택 안 함) */
  fixedFirstOption: string | null
  targetMode: PotentialTargetMode
  conditions: ConditionInput[]
  /** 줄별 옵션 목표 (1·2·3번째 줄, ''이면 무관) */
  lineTargets: PotentialLineTargets
}

function defaultForm(methods: readonly PotentialCalcMethod[]): PotentialForm {
  const method = methods[0]
  return {
    methodId: method?.id ?? '',
    partId: null,
    level: '',
    currentGrade: method?.minGrade ?? '레어',
    targetGrade: method?.maxGrade ?? '레전드리',
    miracleTime: false,
    fixedFirstOption: null,
    targetMode: 'sum',
    conditions: [{ id: 0, key: POTENTIAL_TARGET_OPTIONS[0].key, min: '' }],
    lineTargets: [...EMPTY_LINE_TARGETS]
  }
}

/** 소울 잠재능력 탭은 소울 잠재능력 재설정만, 잠재능력·큐브 탭은 그 밖의 방식 */
const SOUL_CALC_METHODS = POTENTIAL_CALC_METHODS.filter((candidate) =>
  isSoulPotentialMethod(candidate)
)
const EQUIPMENT_CALC_METHODS = POTENTIAL_CALC_METHODS.filter(
  (candidate) => !isSoulPotentialMethod(candidate)
)

/**
 * 잠재능력 기댓값 계산기 (강화 기록 > 잠재능력·큐브 > 기댓값 계산 — 두 탭이 같은 화면·입력을 쓴다).
 * 재설정 방식에 메소 재설정과 큐브를 함께 보여 준다.
 * 소울 잠재능력 탭(mode soul)은 소울 증폭 + 소울 잠재능력 재설정을 한 화면에서: 옵션 확률표는 증폭 목표 단계로 찾고,
 * 결과는 증폭 기댓값을 더한다
 */
export default function PotentialCalculator({
  mode = 'equipment'
}: {
  mode?: 'equipment' | 'soul'
}): React.JSX.Element {
  const methods = mode === 'soul' ? SOUL_CALC_METHODS : EQUIPMENT_CALC_METHODS
  const cubePrices = useSettingsStore((state) => state.cubePrices)
  const [form, setForm] = useState<PotentialForm>(() => defaultForm(methods))
  // 소울 증폭 (잠재능력·큐브 탭에서는 쓰지 않고, 드롭 시세도 불러오지 않는다)
  const amplification = useSoulAmplification(mode === 'soul')
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  // 장비창에서 고른 장비 (분류·레벨을 직접 바꾸면 pickedKey가 비면서 카드도 비운다)
  const [pickedItem, setPickedItem] = useState<EquipItem | null>(null)
  const [tableState, setTableState] = useState<TableState | null>(null)
  const [nextConditionId, setNextConditionId] = useState(1)
  const update = (patch: Partial<PotentialForm>): void => setForm((prev) => ({ ...prev, ...patch }))

  const method = methods.find((candidate) => candidate.id === form.methodId) ?? methods[0]
  // 소울 잠재능력은 장비 분류·레벨 대신 증폭 단계로 확률표를 찾고, 비용이 레벨과 상관없다
  const soul = !!method && isSoulPotentialMethod(method)
  const level = soul ? 0 : toInt(form.level)
  const levelValid = soul || (Number.isInteger(level) && level >= 0 && level <= 250)
  const partReady = soul || !!form.partId
  const targetGradeNo = gradeIndex(form.targetGrade) + 1

  // 목표 등급의 옵션 확률표 — 고를 수 있는 옵션을 정하려고 옵션 목표가 없어도 받는다
  const tableQuery =
    method && !soul && form.partId && levelValid
      ? {
          cubeItemId: method.optionTableId,
          grade: targetGradeNo,
          partsType: form.partId,
          level
        }
      : null
  // 소울 잠재능력 옵션 수치는 증폭 단계를 따르므로 증폭이 끝난 단계의 확률표를 본다
  const soulTableQuery = soul
    ? { grade: targetGradeNo, amplification: amplification.levelAfter }
    : null
  const tableKey = soulTableQuery
    ? `soul:${soulTableQuery.grade}:${soulTableQuery.amplification}`
    : tableQuery
      ? `${tableQuery.cubeItemId}:${tableQuery.grade}:${tableQuery.partsType}:${tableQuery.level}`
      : null

  // 목표 등급의 옵션 확률표를 받는다 (조건이 바뀌면 늦게 온 응답은 버린다)
  useEffect(() => {
    if (!tableKey || (!tableQuery && !soulTableQuery)) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      const request = soulTableQuery
        ? nexonApi.getSoulPotentialOptionTable(soulTableQuery)
        : nexonApi.getPotentialOptionTable(tableQuery!)
      request
        .then((table) => {
          if (!cancelled) {
            setTableState({ key: tableKey, table, error: null })
            if (table.lines.length > 0) {
              setForm((prev) => {
                const currentMethod =
                  methods.find((candidate) => candidate.id === prev.methodId) ?? methods[0]
                const isFixed = !!currentMethod && isFixedFirstLineMethod(currentMethod)
                const pruned = pruneLineTargetsForTable(prev.lineTargets, table, isFixed)
                const unchanged = pruned.every((value, index) => value === prev.lineTargets[index])
                return unchanged ? prev : { ...prev, lineTargets: pruned }
              })
            }
          }
        })
        .catch(() => {
          // Main의 오류 문구에는 Electron이 붙이는 영문 머리말이 섞이므로 화면 문구를 따로 쓴다
          if (!cancelled) setTableState({ key: tableKey, table: null, error: TABLE_LOAD_FAILED })
        })
    }, TABLE_FETCH_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // tableQuery는 tableKey가 같으면 같은 조건이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableKey])

  const currentTable = tableState && tableState.key === tableKey ? tableState : null
  const readyTable = currentTable?.table ?? null
  // 그 분류·레벨에는 옵션 확률이 없다 (예: 201레벨 이상 엠블렘·벨트)
  const noOptionData = !!readyTable && readyTable.lines.length === 0
  const fixedFirstLine = !!method && isFixedFirstLineMethod(method)
  const lineOptionChoices = [0, 1, 2].map((index) =>
    readyTable?.lines[index]
      ? Array.from(new Map(readyTable.lines[index].map((option) => [option.name, option])).values())
      : []
  )
  const firstLineOptions = lineOptionChoices[0]
  const autoMatchedFirstOption =
    fixedFirstLine && pickedKey && pickedItem && firstLineOptions.length > 0
      ? matchEquipmentOptionToTable(
          getItemGrade(pickedItem) === '레전드리'
            ? method.variant === 'additional'
              ? pickedItem.additional_potential_option_1
              : pickedItem.potential_option_1
            : null,
          firstLineOptions
        )
      : null
  const resolvedFixedFirstOption = (() => {
    if (!fixedFirstLine || firstLineOptions.length === 0) return ''
    if (form.fixedFirstOption !== null) {
      return firstLineOptions.some((option) => option.name === form.fixedFirstOption)
        ? form.fixedFirstOption
        : ''
    }
    return autoMatchedFirstOption ?? ''
  })()
  const optionSourceLines = readyTable
    ? fixedFirstLine
      ? [
          ...(resolvedFixedFirstOption ? [[{ name: resolvedFixedFirstOption, rate: 100 }]] : []),
          ...readyTable.lines.slice(1)
        ]
      : readyTable.lines
    : null
  // 이 분류·레벨·등급에서 나올 수 있는 옵션만 고를 수 있다 (표를 받기 전에는 null)
  const availableOptions = optionSourceLines
    ? POTENTIAL_TARGET_OPTIONS.filter((option) =>
        optionSourceLines.some((line) =>
          line.some((candidate) => getOptionContribution(candidate.name, option.key) > 0)
        )
      )
    : null
  /** 분류를 바꿔 나올 수 없게 된 옵션은 나올 수 있는 첫 옵션으로 본다 */
  const resolveKey = (key: PotentialStatKey): PotentialStatKey =>
    !availableOptions || availableOptions.some((option) => option.key === key)
      ? key
      : (availableOptions[0]?.key ?? key)
  const editableLineIndices = fixedFirstLine ? [1, 2] : [0, 1, 2]
  const resolvedLineTargets =
    readyTable && !noOptionData
      ? pruneLineTargetsForTable(form.lineTargets, readyTable, fixedFirstLine)
      : EMPTY_LINE_TARGETS
  const probabilityOptions = fixedFirstLine
    ? { fixedFirstLine: true, fixedFirstOption: resolvedFixedFirstOption || null }
    : undefined
  const activeConditions = form.conditions
    .map((condition) => ({ key: resolveKey(condition.key), min: toInt(condition.min) }))
    .filter((condition) => Number.isFinite(condition.min) && condition.min > 0)
  const rawActiveLineTargets = editableLineIndices
    .map((index) => form.lineTargets[index])
    .filter((name) => name.trim() !== '')
  const activeLineTargets = editableLineIndices
    .map((index) => resolvedLineTargets[index])
    .filter((name) => name !== '')
  const hasOptionTarget =
    form.targetMode === 'sum'
      ? activeConditions.length > 0
      : !currentTable?.table || noOptionData
        ? rawActiveLineTargets.length > 0
        : activeLineTargets.length > 0
  const optionProbability = (() => {
    if (!hasOptionTarget) return null
    if (form.targetMode === 'sum') {
      return currentTable?.table
        ? getOptionTargetProbability(currentTable.table, activeConditions, probabilityOptions)
        : undefined
    }
    if (!currentTable?.table) return undefined
    if (noOptionData) return 0
    return getLineTargetProbability(currentTable.table, activeLineTargets, probabilityOptions)
  })()

  const cubeUnitPrice = method?.tab === 'cube' ? getCubeUnitPrice(method.label, cubePrices) : 0
  const result =
    method && levelValid && (!hasOptionTarget || partReady) && optionProbability !== undefined
      ? calculatePotentialExpectation({
          method,
          level,
          currentGrade: form.currentGrade,
          targetGrade: form.targetGrade,
          // 미라클 타임은 소울 잠재능력 재설정에도 적용된다
          miracleTime: fixedFirstLine ? false : form.miracleTime,
          optionProbability,
          cubeUnitPrice
        })
      : null

  const status = !method
    ? null
    : !levelValid || (hasOptionTarget && !partReady)
      ? null
      : hasOptionTarget && !currentTable
        ? '옵션 확률을 불러오는 중'
        : currentTable?.error
          ? currentTable.error
          : hasOptionTarget && noOptionData
            ? NO_OPTION_DATA
            : optionProbability === 0
              ? '목표 옵션이 나올 수 없습니다'
              : result && result.stages.length === 0
                ? fixedFirstLine
                  ? '옵션 목표를 입력하세요'
                  : '목표 등급이나 옵션을 입력하세요'
                : null

  function handleMethodChange(next: PotentialCalcMethod): void {
    // 소울 잠재능력은 무기만 고를 수 있어, 소울 ↔ 다른 방식으로 바꾸면 고른 장비를 비운다
    if (isSoulPotentialMethod(next) !== soul) setPickedKey(null)
    const variantChanged =
      method != null && (next.variant !== method.variant || isSoulPotentialMethod(next) !== soul)
    setForm((prev) => {
      const currentGrade = clampGrade(prev.currentGrade, next.minGrade, next.maxGrade)
      const target = clampGrade(prev.targetGrade, next.minGrade, next.maxGrade)
      const nextTargetGrade = gradeIndex(target) < gradeIndex(currentGrade) ? currentGrade : target
      const nextLineTargets: PotentialLineTargets =
        variantChanged || nextTargetGrade !== prev.targetGrade
          ? [...EMPTY_LINE_TARGETS]
          : isFixedFirstLineMethod(next)
            ? ['', prev.lineTargets[1], prev.lineTargets[2]]
            : prev.lineTargets
      return {
        ...prev,
        methodId: next.id,
        currentGrade,
        targetGrade: nextTargetGrade,
        miracleTime: isFixedFirstLineMethod(next) ? false : prev.miracleTime,
        fixedFirstOption: null,
        lineTargets: nextLineTargets
      }
    })
  }

  function setCurrentGrade(grade: PotentialGrade): void {
    setForm((prev) => {
      const nextTargetGrade =
        gradeIndex(prev.targetGrade) < gradeIndex(grade) ? grade : prev.targetGrade
      return {
        ...prev,
        currentGrade: grade,
        targetGrade: nextTargetGrade,
        lineTargets: nextTargetGrade !== prev.targetGrade ? ['', '', ''] : prev.lineTargets
      }
    })
  }

  function getItemGrade(item: EquipItem): string | null {
    if (soul) return item.soul_potential_grade ?? null
    return method?.variant === 'additional'
      ? item.additional_potential_option_grade
      : item.potential_option_grade
  }

  /** 소울 잠재능력은 무기에만 붙는다 */
  function isSoulTarget(item: EquipItem): boolean {
    return item.item_equipment_slot === '무기'
  }

  function handlePick(item: EquipItem, key: string): void {
    if (soul) {
      if (!method || !isSoulTarget(item)) return
      const grade = getItemGrade(item)
      setPickedKey(key)
      setPickedItem(item)
      amplification.setCurrentLevel(getItemAmplification(item))
      setForm((prev) => {
        const currentGrade = isGrade(grade)
          ? clampGrade(grade, method.minGrade, method.maxGrade)
          : clampGrade(prev.currentGrade, method.minGrade, method.maxGrade)
        const target = clampGrade(prev.targetGrade, method.minGrade, method.maxGrade)
        const nextTargetGrade =
          gradeIndex(target) < gradeIndex(currentGrade) ? currentGrade : target
        return {
          ...prev,
          currentGrade,
          targetGrade: nextTargetGrade,
          lineTargets: nextTargetGrade !== prev.targetGrade ? ['', '', ''] : prev.lineTargets
        }
      })
      return
    }
    const partId = getPotentialPartId(item.item_equipment_slot, item.item_equipment_part)
    const itemLevel = getBaseEquipmentLevel(item)
    if (!partId || itemLevel <= 0 || !method || isSpecialSkillRing(item)) return
    const grade = getItemGrade(item)
    setPickedKey(key)
    setPickedItem(item)
    setForm((prev) => {
      const currentGrade = isGrade(grade)
        ? clampGrade(grade, method.minGrade, method.maxGrade)
        : clampGrade(prev.currentGrade, method.minGrade, method.maxGrade)
      const target = clampGrade(prev.targetGrade, method.minGrade, method.maxGrade)
      const nextTargetGrade = gradeIndex(target) < gradeIndex(currentGrade) ? currentGrade : target
      return {
        ...prev,
        partId,
        level: String(itemLevel),
        currentGrade,
        targetGrade: nextTargetGrade,
        fixedFirstOption: null,
        lineTargets:
          partId !== prev.partId || nextTargetGrade !== prev.targetGrade
            ? ['', '', '']
            : prev.lineTargets
      }
    })
  }

  // 현재 등급이 이 방식으로 오를 수 있는 최고 등급이면 목표는 현재 등급뿐이라 고를 것이 없다
  const atMaxGrade = !!method && form.currentGrade === method.maxGrade
  const grades = POTENTIAL_GRADE_ORDER.filter(
    (grade) =>
      !method ||
      (gradeIndex(grade) >= gradeIndex(method.minGrade) &&
        gradeIndex(grade) <= gradeIndex(method.maxGrade))
  )

  return (
    <div className="space-y-4" data-potential-calculator>
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">
          {mode === 'soul' ? '소울 기댓값 계산' : '잠재능력 기댓값 계산'}
        </h3>

        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <div className="shrink-0 space-y-4">
            <Section title="내 장비">
              <EquipmentWindowPicker
                selectedKey={pickedKey}
                describe={(item) => {
                  const partId = getPotentialPartId(
                    item.item_equipment_slot,
                    item.item_equipment_part
                  )
                  const itemLevel = getBaseEquipmentLevel(item)
                  if (soul ? !isSoulTarget(item) : !partId || itemLevel <= 0) return null
                  if (isSpecialSkillRing(item)) return null
                  const grade = getItemGrade(item)
                  return {
                    title: `${item.item_name} · Lv.${itemLevel}${isGrade(grade) ? ` · ${soul ? '소울 ' : ''}${grade}` : ''}`,
                    badge: isGrade(grade) ? (
                      <span
                        className="absolute -right-1.5 -bottom-1.5 flex h-4 w-4 items-center justify-center rounded-full text-[10px] leading-none font-bold text-white shadow ring-2 ring-white dark:ring-gray-800"
                        style={{ backgroundColor: POTENTIAL_GRADE_COLOR[grade] }}
                      >
                        {POTENTIAL_GRADE_LETTER[grade]}
                      </span>
                    ) : undefined
                  }
                }}
                onPick={handlePick}
              />
            </Section>
            <Section title="선택한 장비">
              <PickedItemCard
                item={pickedKey ? pickedItem : null}
                variant={soul ? 'soul' : (method?.variant ?? 'main')}
              />
            </Section>
          </div>

          <div className="min-w-0 flex-1 space-y-4">
            {soul ? (
              <SoulAmplificationSections
                amplification={amplification}
                onManualChange={() => setPickedKey(null)}
              />
            ) : (
              <Section title="장비 정보">
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    장비 분류
                    <select
                      value={form.partId ?? ''}
                      onChange={(event) => {
                        setPickedKey(null)
                        update({
                          partId: event.target.value ? Number(event.target.value) : null,
                          fixedFirstOption: null,
                          lineTargets: ['', '', '']
                        })
                      }}
                      className={INPUT_CLASS}
                    >
                      <option value="">선택</option>
                      {POTENTIAL_PARTS.map((part) => (
                        <option key={part.id} value={part.id}>
                          {part.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400">
                    장비 레벨
                    <input
                      value={form.level}
                      onChange={(event) => {
                        setPickedKey(null)
                        update({ level: digitsOnly(event.target.value, 3) })
                      }}
                      inputMode="numeric"
                      placeholder="0~250"
                      className={INPUT_CLASS}
                    />
                  </label>
                </div>
              </Section>
            )}

            {methods.length > 1 && (
              <Section title="재설정 방식">
                <div className="flex flex-wrap gap-1.5">
                  {methods.map((candidate) => {
                    const iconUrl = getCubeImageUrl(candidate.label)
                    return (
                      <Chip
                        key={candidate.id}
                        active={candidate.id === method?.id}
                        onClick={() => handleMethodChange(candidate)}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {iconUrl && (
                            <img src={iconUrl} alt="" className="h-5 w-5 shrink-0 object-contain" />
                          )}
                          {candidate.label}
                        </span>
                      </Chip>
                    )
                  })}
                </div>
              </Section>
            )}

            {!fixedFirstLine && (
              <Section title="이벤트">
                <div className="flex flex-wrap gap-1.5">
                  <Chip active={!form.miracleTime} onClick={() => update({ miracleTime: false })}>
                    없음
                  </Chip>
                  <Chip active={form.miracleTime} onClick={() => update({ miracleTime: true })}>
                    미라클 타임
                  </Chip>
                </div>
              </Section>
            )}

            <Section title="등급">
              <Field label="현재">
                {grades.map((grade) => (
                  <Chip
                    key={grade}
                    active={form.currentGrade === grade}
                    onClick={() => setCurrentGrade(grade)}
                  >
                    {grade}
                  </Chip>
                ))}
              </Field>
              <Field label="목표">
                {grades.map((grade) => (
                  <Chip
                    key={grade}
                    active={form.targetGrade === grade}
                    disabled={atMaxGrade || gradeIndex(grade) < gradeIndex(form.currentGrade)}
                    onClick={() =>
                      update({
                        targetGrade: grade,
                        lineTargets: grade !== form.targetGrade ? ['', '', ''] : form.lineTargets
                      })
                    }
                  >
                    {grade}
                  </Chip>
                ))}
              </Field>
            </Section>

            {fixedFirstLine && (
              <Section title="첫 번째 줄 (고정)">
                <select
                  value={resolvedFixedFirstOption}
                  disabled={firstLineOptions.length === 0}
                  onChange={(event) => update({ fixedFirstOption: event.target.value })}
                  aria-label="고정할 첫 번째 줄 옵션"
                  data-prime-first-option
                  className={INPUT_CLASS}
                >
                  <option value="">선택 안 함</option>
                  {firstLineOptions.map((option) => (
                    <option key={option.name} value={option.name}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </Section>
            )}

            <Section title="옵션 목표">
              <div className="flex flex-wrap gap-1.5">
                <Chip
                  active={form.targetMode === 'sum'}
                  onClick={() => update({ targetMode: 'sum' })}
                >
                  합계
                </Chip>
                <Chip
                  active={form.targetMode === 'lines'}
                  onClick={() => update({ targetMode: 'lines' })}
                >
                  줄별 선택
                </Chip>
              </div>
              {form.targetMode === 'sum' ? (
                <div className="space-y-2">
                  {form.conditions.map((condition) => {
                    const key = resolveKey(condition.key)
                    const sumOptionUnavailable = !availableOptions || availableOptions.length === 0
                    const rowDisabled = sumOptionUnavailable && condition.min === ''
                    const choices = !sumOptionUnavailable
                      ? availableOptions
                      : POTENTIAL_TARGET_OPTIONS.filter((option) => option.key === condition.key)
                    const unit =
                      POTENTIAL_TARGET_OPTIONS.find((option) => option.key === key)?.unit ?? '%'
                    return (
                      <div key={condition.id} className="flex items-center gap-2">
                        <select
                          value={key}
                          disabled={sumOptionUnavailable}
                          onChange={(event) =>
                            update({
                              conditions: form.conditions.map((item) =>
                                item.id === condition.id
                                  ? { ...item, key: event.target.value as PotentialStatKey }
                                  : item
                              )
                            })
                          }
                          aria-label="옵션"
                          className={cx(INPUT_CLASS, 'max-w-56')}
                        >
                          {choices.map((option) => (
                            <option key={option.key} value={option.key}>
                              {option.label} {option.unit}
                            </option>
                          ))}
                        </select>
                        <ArrowRight
                          size={14}
                          className={cx('shrink-0 text-gray-400', rowDisabled && 'opacity-40')}
                        />
                        <span className="relative w-24">
                          <input
                            value={condition.min}
                            disabled={rowDisabled}
                            onChange={(event) =>
                              update({
                                conditions: form.conditions.map((item) =>
                                  item.id === condition.id
                                    ? { ...item, min: decimalOnly(event.target.value, 5) }
                                    : item
                                )
                              })
                            }
                            inputMode="decimal"
                            placeholder="0"
                            aria-label="합계 이상"
                            className={cx(INPUT_CLASS, 'pr-12 text-right')}
                          />
                          <span
                            className={cx(
                              'pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400',
                              rowDisabled && 'opacity-50'
                            )}
                          >
                            {unit} 이상
                          </span>
                        </span>
                        <button
                          type="button"
                          aria-label="옵션 목표 빼기"
                          disabled={rowDisabled}
                          onClick={() =>
                            update({
                              conditions: form.conditions.filter((item) => item.id !== condition.id)
                            })
                          }
                          className="cursor-pointer rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200 dark:disabled:hover:bg-transparent dark:disabled:hover:text-gray-400"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )
                  })}
                  {form.conditions.length < MAX_CONDITIONS && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!availableOptions || availableOptions.length === 0}
                      className="disabled:!cursor-default"
                      onClick={() => {
                        if (!availableOptions?.[0]) return
                        update({
                          conditions: [
                            ...form.conditions,
                            { id: nextConditionId, key: availableOptions[0].key, min: '' }
                          ]
                        })
                        setNextConditionId((id) => id + 1)
                      }}
                    >
                      <Plus size={14} />
                      옵션 추가
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2" data-potential-line-targets>
                  {editableLineIndices.map((lineIndex) => {
                    const choices = lineOptionChoices[lineIndex] ?? []
                    const rawSelected = form.lineTargets[lineIndex]
                    const showPending = (!readyTable || noOptionData) && rawSelected !== ''
                    const value = showPending ? rawSelected : resolvedLineTargets[lineIndex]
                    return (
                      <select
                        key={lineIndex}
                        value={value}
                        disabled={choices.length === 0 && rawSelected === ''}
                        onChange={(event) => {
                          const next: PotentialLineTargets =
                            readyTable && !noOptionData
                              ? [
                                  resolvedLineTargets[0],
                                  resolvedLineTargets[1],
                                  resolvedLineTargets[2]
                                ]
                              : [...form.lineTargets]
                          next[lineIndex] = event.target.value
                          update({ lineTargets: next })
                        }}
                        aria-label={`${lineIndex + 1}번째 줄 목표 옵션`}
                        data-potential-line-target={lineIndex + 1}
                        className={INPUT_CLASS}
                      >
                        <option value="">-</option>
                        {showPending && <option value={rawSelected}>{rawSelected}</option>}
                        {choices.map((option) => (
                          <option key={option.name} value={option.name}>
                            {option.name}
                          </option>
                        ))}
                      </select>
                    )
                  })}
                </div>
              )}
              {(noOptionData || currentTable?.error) && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {currentTable?.error ?? NO_OPTION_DATA}
                </p>
              )}
            </Section>
          </div>
        </div>

        <Button
          variant="outline"
          onClick={() => {
            setForm(defaultForm(methods))
            amplification.reset()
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
        isCube={method?.tab === 'cube'}
        status={status}
        amplification={soul ? amplification.result : null}
        missingEtherPrice={soul && amplification.missingPrice}
        primeCost={
          fixedFirstLine
            ? {
                unitCubePrice:
                  Number.isFinite(cubeUnitPrice) && cubeUnitPrice > 0
                    ? Math.floor(cubeUnitPrice)
                    : 0,
                appraisalUnitCost: levelValid ? getPotentialAppraisalCost(level) : 0
              }
            : null
        }
      />
    </div>
  )
}
