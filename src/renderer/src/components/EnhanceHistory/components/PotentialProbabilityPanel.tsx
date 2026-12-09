import {
  POTENTIAL_METHODS,
  type PotentialComparison,
  type PotentialMethod,
  type PotentialMethodComparison
} from '../lib/probability'
import { POTENTIAL_GRADE_ORDER } from '../lib/potential'
import { formatRate } from '../lib/format'
import { ProbabilitySection, RateDiff } from './probabilityCommon'

const TRANSITIONS = POTENTIAL_GRADE_ORDER.slice(0, -1).map(
  (grade, index) => `${grade} → ${POTENTIAL_GRADE_ORDER[index + 1]}`
)

function MethodName({ method }: { method: PotentialMethod }): React.JSX.Element {
  const aliases = method.names.filter((name) => name !== method.label)
  return (
    <>
      <span className="font-semibold text-slate-900 dark:text-white">{method.label}</span>
      {aliases.length > 0 && (
        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
          {aliases.join(' · ')} 포함
        </span>
      )}
    </>
  )
}

function OfficialGradeTable({ tab }: { tab: 'potential' | 'soul' | 'cube' }): React.JSX.Element {
  const methods = POTENTIAL_METHODS.filter((method) => method.tab === tab)
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <tr>
              <th className="px-3 py-2.5 text-left">{tab === 'cube' ? '큐브' : '재설정'}</th>
              {TRANSITIONS.map((label) => (
                <th key={label} className="px-3 py-2.5 text-right whitespace-nowrap">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900/60">
            {methods.map((method) => (
              <tr key={method.id}>
                <td className="px-3 py-2">
                  <MethodName method={method} />
                </td>
                {method.rates.map((rate, index) => (
                  <td key={index} className="px-3 py-2 text-right">
                    {rate == null ? (
                      <span className="text-slate-400 dark:text-slate-500">-</span>
                    ) : (
                      <>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatRate(rate)}
                        </span>
                        {method.guarantee?.[index] != null && (
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            천장 {method.guarantee[index]}회
                          </span>
                        )}
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        메이플스토리 공식 확률 정보 기준입니다. 카르마·대적자의·메멘토·이벤트 링 전용 큐브는 같은
        종류의 확률을 따릅니다. &apos;-&apos;는 그 등급으로 올릴 수 없는 구간입니다.
      </p>
    </div>
  )
}

function MyMethodTable({
  comparison
}: {
  comparison: PotentialMethodComparison
}): React.JSX.Element {
  const usedNames = comparison.typeNames.filter((name) => name !== comparison.method.label)
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
      <div className="flex flex-wrap items-baseline gap-x-2 px-3 py-2.5">
        <h4 className="font-bold text-slate-900 dark:text-white">{comparison.method.label}</h4>
        {usedNames.length > 0 && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {usedNames.join(' · ')}
          </span>
        )}
      </div>
      <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-700">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <tr>
              <th className="px-3 py-2 text-left">등급</th>
              <th className="px-3 py-2 text-right">시도</th>
              <th className="px-3 py-2 text-right">상승</th>
              <th className="px-3 py-2 text-right">나의 확률</th>
              <th className="px-3 py-2 text-right">공식 확률</th>
              <th className="px-3 py-2 text-right">차이</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white dark:divide-slate-800 dark:bg-slate-900/60">
            {comparison.rows
              .filter((row) => row.attemptCount > 0)
              .map((row) => {
                const myRate =
                  row.attemptCount > 0 ? (row.successCount / row.attemptCount) * 100 : null
                return (
                  <tr key={row.fromGrade}>
                    <td className="px-3 py-2 font-semibold whitespace-nowrap text-slate-900 dark:text-white">
                      {row.fromGrade} → {row.toGrade}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">
                      {row.attemptCount > 0 ? row.attemptCount.toLocaleString() : '-'}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700 dark:text-slate-200">
                      {row.attemptCount > 0 ? (
                        <>
                          {row.successCount.toLocaleString()}
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            기대 {((row.attemptCount * row.officialRate) / 100).toFixed(1)}
                          </span>
                        </>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900 dark:text-white">
                      {myRate == null ? '-' : formatRate(myRate, 2)}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600 dark:text-slate-300">
                      {formatRate(row.officialRate)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {myRate == null ? (
                        <span className="text-slate-400">-</span>
                      ) : (
                        <RateDiff diff={myRate - row.officialRate} higherIsBetter />
                      )}
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function PotentialProbabilityPanel({
  tab,
  comparison
}: {
  tab: 'potential' | 'soul' | 'cube'
  comparison: PotentialComparison
}): React.JSX.Element {
  const notes = [
    comparison.excludedCount > 0
      ? `미라클 타임·등급 상승 보장(천장)·펄스 인핸서 기록 ${comparison.excludedCount.toLocaleString()}건은 일반 확률과 달라 제외했습니다.`
      : null,
    comparison.unknownTypeNames.length > 0
      ? `공식 확률을 알 수 없어 제외: ${comparison.unknownTypeNames.join(', ')}`
      : null,
    '시도 횟수가 적으면 차이가 크게 보일 수 있습니다.'
  ].filter(Boolean)

  return (
    <div className="space-y-4">
      <ProbabilitySection
        title="현재 등급업 확률표"
        description={tab === 'cube' ? '큐브 종류별 공식 확률' : '재설정 방식별 공식 확률'}
      >
        <OfficialGradeTable tab={tab} />
      </ProbabilitySection>

      <ProbabilitySection
        title="나의 등급업 확률표"
        description={
          tab === 'soul'
            ? '선택한 기간·필터의 기록을 공식 확률과 비교합니다.'
            : '선택한 기간·필터의 기록을 공식 확률과 비교합니다. 에디셔널 방식은 에디셔널 잠재능력 등급만 봅니다.'
        }
      >
        {comparison.methods.length > 0 ? (
          <div className="space-y-3">
            {comparison.methods.map((method) => (
              <MyMethodTable key={method.method.id} comparison={method} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            공식 확률과 비교할 수 있는 등급 상승 기록이 없습니다.
          </p>
        )}
        <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      </ProbabilitySection>
    </div>
  )
}
