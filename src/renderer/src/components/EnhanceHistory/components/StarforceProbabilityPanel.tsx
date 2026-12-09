import { useMemo, useState } from 'react'
import type { StarforceHistoryItem } from '@shared/types'
import { FilterTabs, type FilterTabOption } from '../../../design-system'
import { isShiningStarforceAttempt } from '../lib/starforce'
import {
  CURRENT_STARFORCE_RATES,
  SHINING_STARFORCE_RATES,
  STARCATCH_REMOVAL_DATE,
  STARFORCE_REVAMP_DATE,
  buildStarforceComparison,
  type StarforceRate,
  type StarforceStageComparison
} from '../lib/probability'
import { formatRate } from '../lib/format'
import { ProbabilitySection, RateDiff } from './probabilityCommon'

function OfficialStarforceTable({ rates }: { rates: readonly StarforceRate[] }): React.JSX.Element {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <tr>
            <th className="px-3 py-2.5 text-left">단계</th>
            <th className="px-3 py-2.5 text-right">성공</th>
            <th className="px-3 py-2.5 text-right">실패(유지)</th>
            <th className="px-3 py-2.5 text-right">파괴</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900/60">
          {rates.map((rate) => (
            <tr key={rate.fromStar}>
              <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">
                {rate.fromStar} → {rate.fromStar + 1}
              </td>
              <td className="px-3 py-2 text-right text-success-600 dark:text-success-300">
                {formatRate(rate.success)}
              </td>
              <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">
                {formatRate(100 - rate.success - rate.destroy)}
              </td>
              <td className="px-3 py-2 text-right text-rose-600 dark:text-rose-300">
                {formatRate(rate.destroy)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// 성공률·파괴율 묶음이 시작하는 칸의 세로 구분선
const GROUP_START = 'border-l border-slate-200 dark:border-slate-700'

function StageRow({ stage }: { stage: StarforceStageComparison }): React.JSX.Element {
  const mySuccess = (stage.successCount / stage.attemptCount) * 100
  const expectedSuccess = (stage.expectedSuccessCount / stage.attemptCount) * 100
  const myDestroy = (stage.destroyCount / stage.attemptCount) * 100
  const expectedDestroy = (stage.expectedDestroyCount / stage.attemptCount) * 100

  return (
    <tr>
      <td className="px-3 py-2 font-semibold whitespace-nowrap text-slate-900 dark:text-white">
        {stage.fromStar} → {stage.fromStar + 1}
      </td>
      <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">
        {stage.attemptCount.toLocaleString()}
      </td>
      <td className={`${GROUP_START} px-3 py-2 text-right text-slate-900 dark:text-white`}>
        {formatRate(mySuccess, 2)}
        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
          {stage.successCount.toLocaleString()}회 / 기대 {stage.expectedSuccessCount.toFixed(1)}회
        </span>
      </td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
        {formatRate(expectedSuccess, 2)}
      </td>
      <td className="px-3 py-2 text-right">
        <RateDiff diff={mySuccess - expectedSuccess} higherIsBetter />
      </td>
      <td className={`${GROUP_START} px-3 py-2 text-right text-slate-900 dark:text-white`}>
        {formatRate(myDestroy, 2)}
        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
          {stage.destroyCount.toLocaleString()}회 / 기대 {stage.expectedDestroyCount.toFixed(1)}회
        </span>
      </td>
      <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
        {formatRate(expectedDestroy, 2)}
      </td>
      <td className="px-3 py-2 text-right">
        <RateDiff diff={myDestroy - expectedDestroy} higherIsBetter={false} />
      </td>
    </tr>
  )
}

function MyStarforceTable({ stages }: { stages: StarforceStageComparison[] }): React.JSX.Element {
  const legacyAttemptCount = stages.reduce((sum, stage) => sum + stage.legacyAttemptCount, 0)

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-[760px] table-fixed text-sm">
          <colgroup>
            <col className="w-[11%]" />
            <col className="w-[8%]" />
            <col className="w-[15%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[15%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
          </colgroup>
          <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <tr>
              <th rowSpan={2} className="px-3 py-2 text-left align-bottom">
                단계
              </th>
              <th rowSpan={2} className="px-3 py-2 text-right align-bottom">
                시도
              </th>
              <th
                colSpan={3}
                className={`${GROUP_START} border-b bg-success-50 px-3 py-2 text-center text-success-600 dark:bg-success-950/40 dark:text-success-300`}
              >
                성공률
              </th>
              <th
                colSpan={3}
                className={`${GROUP_START} border-b bg-rose-50 px-3 py-2 text-center text-rose-600 dark:bg-rose-950/40 dark:text-rose-300`}
              >
                파괴율
              </th>
            </tr>
            <tr className="text-xs">
              <th className={`${GROUP_START} px-3 py-2 text-right`}>나의 확률</th>
              <th className="px-3 py-2 text-right">기대 확률</th>
              <th className="px-3 py-2 text-right">차이</th>
              <th className={`${GROUP_START} px-3 py-2 text-right`}>나의 확률</th>
              <th className="px-3 py-2 text-right">기대 확률</th>
              <th className="px-3 py-2 text-right">차이</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900/60">
            {stages.map((stage) => (
              <StageRow key={stage.fromStar} stage={stage} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        기대 확률은 강화마다 실제 적용된 조건(스타캐치 성공 확률 1.05배 — 2026.03.19 스타캐치 삭제
        이후는 항상 적용, 그 전은 스타캐치 성공 시, 파괴 방지, 파괴 확률 감소·5/10/15성 100% 이벤트,
        찬스 타임)을 반영한 확률의 평균입니다. 강화권·펄스 인핸서·슈페리얼 장비는 제외하며, 시도
        횟수가 적은 단계는 차이가 크게 보일 수 있습니다.
        {legacyAttemptCount > 0 &&
          ` ${STARFORCE_REVAMP_DATE.replace(/-/g, '.')} 개편 전 강화 ${legacyAttemptCount.toLocaleString()}회는 개편 전 확률로 계산했습니다.`}
      </p>
    </div>
  )
}

type EventMode = 'normal' | 'shining'

const EVENT_MODE_OPTIONS: Array<FilterTabOption<EventMode>> = [
  { value: 'normal', label: '일반' },
  { value: 'shining', label: '샤이닝 스타포스' }
]

export default function StarforceProbabilityPanel({
  items
}: {
  items: StarforceHistoryItem[]
}): React.JSX.Element {
  const stagesByMode = useMemo(() => {
    const shining: StarforceHistoryItem[] = []
    const normal: StarforceHistoryItem[] = []
    for (const item of items) (isShiningStarforceAttempt(item) ? shining : normal).push(item)
    return {
      normal: buildStarforceComparison(normal),
      shining: buildStarforceComparison(shining)
    }
  }, [items])
  // 고르기 전에는 일반, 일반 기록이 없고 샤이닝 스타포스 기록만 있으면 샤이닝 스타포스
  const [pickedMode, setPickedMode] = useState<EventMode | null>(null)
  const mode: EventMode =
    pickedMode ??
    (stagesByMode.normal.length === 0 && stagesByMode.shining.length > 0 ? 'shining' : 'normal')
  const stages = stagesByMode[mode]

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <FilterTabs
          options={EVENT_MODE_OPTIONS}
          value={mode}
          onChange={setPickedMode}
          aria-label="이벤트 구분"
        />
        <div aria-hidden="true" className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
      </div>
      <ProbabilitySection
        title="현재 스타포스 확률표"
        description={`15성 이상 · ${STARCATCH_REMOVAL_DATE.replace(/-/g, '.')}부터 항상 적용되는 스타캐치 효과 포함 · ${
          mode === 'shining'
            ? '샤이닝 스타포스 파괴 확률 30% 감소(21성 이하) 적용'
            : '이벤트 미적용 기준'
        }`}
      >
        <OfficialStarforceTable
          rates={mode === 'shining' ? SHINING_STARFORCE_RATES : CURRENT_STARFORCE_RATES}
        />
      </ProbabilitySection>

      <ProbabilitySection
        title="나의 스타포스 확률표"
        description="15성 이상에서 강화한 기록을 단계별로 기대 확률과 비교합니다."
      >
        {stages.length > 0 ? (
          <MyStarforceTable stages={stages} />
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            선택한 기간에 {mode === 'shining' ? '샤이닝 스타포스' : '일반'} 15성 이상 메소 강화
            기록이 없습니다.
          </p>
        )}
      </ProbabilitySection>
    </div>
  )
}
