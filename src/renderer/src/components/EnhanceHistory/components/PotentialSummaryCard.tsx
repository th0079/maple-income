import { ArrowRight, Star } from 'lucide-react'
import type { ItemMetadata } from '../types'
import type { PotentialGradeChange, PotentialSummaryItem } from '../lib/potentialSummary'
import { formatMeso as formatKoreanMeso, formatMesoFull } from '../../../utils/incomeCalculator'
import { gradeColor } from '../lib/format'
import { getCubeImageUrl, getLocalItemImageUrl } from '../lib/itemImages'
import { ItemIconImage } from './common'
import { formatCharacterLabel } from '../../../utils/characterMeta'
import CharacterWorldTag from '../../Common/CharacterWorldTag'

function GradeText({ grade }: { grade: string | null }): React.JSX.Element {
  return (
    <span className={`font-semibold ${grade ? gradeColor(grade) : 'text-slate-400'}`}>
      {grade ?? '없음'}
    </span>
  )
}

function GradeChangeRow({
  label,
  change
}: {
  label: string
  change: PotentialGradeChange
}): React.JSX.Element {
  return (
    <div>
      <p className="flex flex-wrap items-center justify-center gap-1 text-sm">
        <span className="text-slate-500 dark:text-slate-400">{label}</span>
        <GradeText grade={change.startGrade} />
        <ArrowRight size={12} className="text-slate-400" />
        <GradeText grade={change.finalGrade} />
        {change.gradeUpCount > 0 && (
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            ▲{change.gradeUpCount}
          </span>
        )}
      </p>
      {change.finalOptions.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-[13px]" data-potential-summary-options>
          {change.finalOptions.map((option, index) => (
            <li key={index} className={`break-keep ${gradeColor(option.grade)}`}>
              {option.value}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** 잠재능력·소울 잠재능력·큐브 탭의 아이템별 카드 */
export default function PotentialSummaryCard({
  item,
  worldName,
  metadata,
  countLabel,
  mainLabel,
  showTypeCounts,
  onSelect
}: {
  item: PotentialSummaryItem
  /** 캐릭터의 월드 (모르면 이름만) */
  worldName?: string
  metadata?: ItemMetadata
  /** 재설정 또는 사용 */
  countLabel: string
  /** 잠재 또는 소울 */
  mainLabel: string
  showTypeCounts: boolean
  /** 누르면 이 캐릭터·아이템의 목록으로 */
  onSelect: () => void
}): React.JSX.Element {
  const iconUrl =
    getLocalItemImageUrl(item.itemName, item.characterName) ?? metadata?.iconUrl ?? null
  const gradeUpCount = (item.main?.gradeUpCount ?? 0) + (item.additional?.gradeUpCount ?? 0)

  return (
    <button
      type="button"
      onClick={onSelect}
      title={`${item.itemName}\n${formatCharacterLabel(item.characterName, worldName)}`}
      className="flex h-full w-full cursor-pointer flex-col rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm transition hover:border-blue-300 hover:shadow-md dark:border-slate-700 dark:bg-[#2a2d35] dark:hover:border-blue-500/60"
      data-potential-summary-card
    >
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-700">
        <ItemIconImage
          src={iconUrl}
          alt={item.itemName}
          className="h-12 w-12 object-contain"
          fallback={<Star size={22} className="text-gray-400 dark:text-gray-500" />}
        />
      </div>

      <p className="mt-3 truncate px-1 text-base font-bold text-slate-900 dark:text-white">
        {item.itemName}
      </p>
      <p className="mt-0.5 flex min-w-0 justify-center px-1">
        <CharacterWorldTag name={item.characterName} worldName={worldName} />
      </p>

      <div className="mt-3 space-y-2">
        {item.main && <GradeChangeRow label={mainLabel} change={item.main} />}
        {item.additional && <GradeChangeRow label="에디셔널" change={item.additional} />}
      </div>

      {/* 금액은 아래 횟수와 붙여 카드 높이가 달라도 같은 줄에 맞춘다 */}
      <div className="mt-auto pt-3">
        <p className="text-lg font-bold text-slate-900 dark:text-white">
          {formatKoreanMeso(item.totalCost)}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {formatMesoFull(item.totalCost)}
        </p>
      </div>

      <div className="mt-2 space-y-1 text-sm text-slate-500 dark:text-slate-400">
        <p>
          {countLabel} <strong className="text-slate-900 dark:text-white">{item.count}</strong>번
          등급 상승 <strong className="text-slate-900 dark:text-white">{gradeUpCount}</strong>번
          {item.guaranteeCount > 0 && (
            <span className="text-amber-500 dark:text-amber-400">
              {' '}
              · 천장 {item.guaranteeCount}번
            </span>
          )}
        </p>
        {showTypeCounts && item.typeCounts.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
            {item.typeCounts.map(({ label, count }) => {
              const imageUrl = getCubeImageUrl(label)
              return (
                <span
                  key={label}
                  title={`${label} ${count}번`}
                  className="flex items-center gap-0.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {imageUrl ? (
                    <img src={imageUrl} alt={label} className="h-5 w-5 object-contain" />
                  ) : (
                    <span className="font-normal text-slate-500 dark:text-slate-400">{label}</span>
                  )}
                  {count}
                </span>
              )
            })}
          </div>
        )}
        <p className="text-xs">
          {item.startDate.slice(0, 10)} ~ {item.endDate.slice(0, 10)}
        </p>
      </div>
    </button>
  )
}
