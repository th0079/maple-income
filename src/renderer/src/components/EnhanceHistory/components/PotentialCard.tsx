import { ArrowRight, Sparkles, Star } from 'lucide-react'
import type { PotentialOption } from '@shared/types'
import type { ItemMetadata, PotentialLikeHistoryItem } from '../types'
import { formatDateTime } from '../lib/dates'
import { formatMeso, gradeColor } from '../lib/format'
import { getCubeImageUrl, getLocalItemImageUrl } from '../lib/itemImages'
import {
  POTENTIAL_GRADE_ORDER,
  getRepresentativeOptionGrade,
  isCubePulseEnhancerUse,
  isMiracleTimeApplied,
  isSoulPotentialListItem
} from '../lib/potential'
import { Badge, EnhanceChip } from '../../../design-system'
import { ItemIconImage } from './common'
import HistoryCharacterFace from './HistoryCharacterFace'

function gradeRank(grade: string | null): number {
  return grade ? POTENTIAL_GRADE_ORDER.indexOf(grade as (typeof POTENTIAL_GRADE_ORDER)[number]) : -1
}

function GradeText({ grade }: { grade: string | null }): React.JSX.Element {
  return (
    <span className={`font-semibold ${grade ? gradeColor(grade) : 'text-slate-400'}`}>
      {grade ?? '없음'}
    </span>
  )
}

/** 잠재/에디셔널 한 구역: 등급 변화 + 이전 → 이후 옵션을 줄 단위로 비교 */
function OptionCompareSection({
  label,
  beforeOptions,
  afterOptions,
  fallbackAfterGrade
}: {
  label: string
  beforeOptions: PotentialOption[]
  afterOptions: PotentialOption[]
  fallbackAfterGrade?: string
}): React.JSX.Element {
  const beforeGrade = getRepresentativeOptionGrade(beforeOptions)
  const afterGrade =
    getRepresentativeOptionGrade(afterOptions) ??
    (fallbackAfterGrade && fallbackAfterGrade !== '없음' ? fallbackAfterGrade : null)
  const gradeUp = gradeRank(beforeGrade) >= 0 && gradeRank(afterGrade) > gradeRank(beforeGrade)
  const rowCount = Math.max(beforeOptions.length, afterOptions.length)

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold text-slate-800 dark:text-slate-100">{label}</span>
        <span className="flex items-center gap-1 text-xs">
          <GradeText grade={beforeGrade} />
          <ArrowRight size={12} className="text-slate-400" />
          <GradeText grade={afterGrade} />
        </span>
        {gradeUp && (
          <Badge variant="soft" tone="emerald" size="sm">
            ▲ 등급 상승
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 text-sm">
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">이전</span>
        <span />
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">이후</span>
        {Array.from({ length: rowCount }, (_, index) => {
          const before = beforeOptions[index]
          const after = afterOptions[index]
          return (
            <div key={index} className="contents">
              <span
                className={`break-keep font-semibold ${before ? gradeColor(before.grade) : 'text-slate-400'}`}
              >
                {before?.value ?? '-'}
              </span>
              <ArrowRight size={12} className="text-slate-300 dark:text-slate-600" />
              <span
                className={`break-keep font-semibold ${after ? gradeColor(after.grade) : 'text-slate-400'}`}
              >
                {after?.value ?? '-'}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function PotentialCard({
  item,
  title,
  metadata,
  cost,
  costLabel
}: {
  item: PotentialLikeHistoryItem
  /** 재설정 종류 또는 큐브 이름 */
  title: string
  metadata?: ItemMetadata
  /** 이 기록의 재설정 비용 또는 감정 비용 */
  cost: number | null
  costLabel: string
}): React.JSX.Element {
  const iconUrl =
    getLocalItemImageUrl(item.target_item, item.character_name) ?? metadata?.iconUrl ?? null
  const typeIconUrl = getCubeImageUrl(title)
  const isAdditionalType = title.includes('에디셔널')
  const typeLabel = isAdditionalType ? title.replace(/^에디셔널\s*/, '') : title

  const hasMainOptions =
    item.before_potential_option.length > 0 || item.after_potential_option.length > 0
  const hasAdditionalOptions =
    item.before_additional_potential_option.length > 0 ||
    item.after_additional_potential_option.length > 0
  const isMiracleTime = isMiracleTimeApplied(item.miracle_time_flag)
  const isSoulPotential = isSoulPotentialListItem(item)
  const isPulseEnhancer = isCubePulseEnhancerUse(item)

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80">
      {/* 헤더: 아이템 · 종류 · 날짜/비용 */}
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
          <ItemIconImage
            src={iconUrl}
            alt={item.target_item}
            className="h-10 w-10 object-contain"
            fallback={<Star size={18} className="text-gray-400 dark:text-gray-500" />}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {isAdditionalType && <EnhanceChip kind="additional">에디셔널</EnhanceChip>}
            <EnhanceChip
              kind={
                isPulseEnhancer ? 'pulseEnhancer' : isSoulPotential ? 'soulPotential' : 'potential'
              }
              leading={
                typeIconUrl && !isSoulPotential ? (
                  <img src={typeIconUrl} alt="" className="h-4 w-4 object-contain" />
                ) : (
                  <Sparkles size={12} />
                )
              }
            >
              {typeLabel}
            </EnhanceChip>
            {isSoulPotential && item.soulAmplifiedGrade !== null && (
              <EnhanceChip kind="soulPotential">증폭 {item.soulAmplifiedGrade}단계</EnhanceChip>
            )}
            {isMiracleTime && <EnhanceChip kind="miracleTime">미라클 타임</EnhanceChip>}
            {item.upgrade_guarantee && <EnhanceChip kind="guarantee">등급 보장</EnhanceChip>}
          </div>
          <p
            className="mt-1 truncate text-lg font-bold text-slate-900 dark:text-white"
            title={item.target_item}
          >
            {item.target_item}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <HistoryCharacterFace characterName={item.character_name} />
            <span className="truncate">
              {[
                item.character_name,
                item.item_equipment_part,
                item.item_level ? `${item.item_level}제` : null
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {formatDateTime(item.date_create)}
          </p>
          {cost !== null && cost > 0 && (
            <>
              <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">{costLabel}</p>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {formatMeso(cost)}
              </p>
            </>
          )}
        </div>
      </div>

      {/* 옵션 비교 */}
      {(hasMainOptions || hasAdditionalOptions) && (
        <div
          className={`mt-3 grid gap-3 ${hasMainOptions && hasAdditionalOptions ? 'md:grid-cols-2' : ''}`}
        >
          {hasMainOptions && (
            <OptionCompareSection
              label={isSoulPotential ? '소울 잠재능력' : '잠재능력'}
              beforeOptions={item.before_potential_option}
              afterOptions={item.after_potential_option}
              fallbackAfterGrade={item.potential_option_grade}
            />
          )}
          {hasAdditionalOptions && (
            <OptionCompareSection
              label="에디셔널 잠재능력"
              beforeOptions={item.before_additional_potential_option}
              afterOptions={item.after_additional_potential_option}
              fallbackAfterGrade={item.additional_potential_option_grade}
            />
          )}
        </div>
      )}
    </div>
  )
}
