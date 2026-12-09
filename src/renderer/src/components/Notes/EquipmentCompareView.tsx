import React, { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  Flame,
  GitCompareArrows,
  Star,
  X
} from 'lucide-react'
import type { EquipItem, EquipTitle, EquipmentNoteSnapshot } from '@shared/types'
import { Button, FilterTabs, IconButton, cx } from '../../design-system'
import { NOTE_INPUT_CLASS } from './noteStyles'
import {
  compareEquipmentSnapshots,
  describeSlotChanges,
  snapshotOptionLabel,
  type EquipmentSlotChange
} from '../../utils/equipmentCompare'
import {
  EQUIPMENT_SLOT_LABELS,
  EQUIPMENT_TITLE_SLOT,
  findReserveRing
} from '../../utils/equipmentNotes'
import ItemTooltip from '../CharacterEquipment/ItemTooltip'
import TitleTooltip from '../CharacterEquipment/TitleTooltip'
import {
  POTENTIAL_GRADE_COLOR,
  POTENTIAL_GRADE_LETTER,
  toNumber
} from '../CharacterEquipment/lib/equipment'

type CompareFilter = 'changed' | 'all'

interface EquipmentCompareViewProps {
  /** 선택한 캐릭터의 저장된 세팅 (2개 이상) */
  snapshots: readonly EquipmentNoteSnapshot[]
  baseId: string
  targetId: string
  onChangePair: (baseId: string, targetId: string) => void
  onClose: () => void
}

/** 이 칸의 반지가 연 예비 특수 반지 (장비창 툴팁과 같게 상세 맨 아래에 보여 준다) */
function reserveRingFor(snap: EquipmentNoteSnapshot, slot: string): EquipItem | null {
  const found = findReserveRing(snap.items)
  return found?.hostSlot === slot ? found.ring : null
}

function ItemBrief({ item }: { item: EquipItem | null }): React.JSX.Element {
  if (!item) {
    return <span className="text-xs text-gray-400 dark:text-gray-500">없음</span>
  }
  const starforce = toNumber(item.starforce)
  const exceptional = toNumber(item.item_exceptional_option?.exceptional_upgrade) > 0
  const grade = item.potential_option_grade
  const gradeColor = grade ? POTENTIAL_GRADE_COLOR[grade] : undefined
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white dark:bg-gray-100"
        style={{ borderColor: gradeColor ? `${gradeColor}cc` : undefined }}
      >
        <img src={item.item_icon} alt={item.item_name} className="h-6 w-6 object-contain" />
      </span>
      <span className="min-w-0 truncate text-xs font-semibold text-gray-900 dark:text-white">
        {item.item_name}
      </span>
      {starforce > 0 && (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-amber-600 tabular-nums dark:text-amber-400">
          <Star size={10} className="fill-amber-400 text-amber-400" />
          {starforce}
        </span>
      )}
      {/* 잠재·에디·소울 잠재·EX는 붙여서 한 묶음 */}
      <span className="inline-flex shrink-0 items-center gap-0.5">
        <GradeBadge grade={grade} kind="potential" />
        <GradeBadge grade={item.additional_potential_option_grade} kind="additional" />
        <SoulPotentialBadge
          grade={item.soul_potential_grade}
          amplified={toNumber(item.soul_potential_amplified_grade)}
        />
        {exceptional && <ExBadge />}
      </span>
    </span>
  )
}

const GRADE_BADGE_TITLE = {
  potential: '잠재능력',
  additional: '에디셔널 잠재능력'
} as const

/** 잠재 등급 글자 (윗잠·에디 모두 등급 색으로 채움, 종류는 마우스를 올리면 보인다) */
function GradeBadge({
  grade,
  kind
}: {
  grade: string | null | undefined
  kind: keyof typeof GRADE_BADGE_TITLE
}): React.JSX.Element | null {
  const letter = grade ? POTENTIAL_GRADE_LETTER[grade] : undefined
  if (!grade || !letter) return null
  const color = POTENTIAL_GRADE_COLOR[grade]
  return (
    <span
      data-grade-badge={kind}
      title={`${GRADE_BADGE_TITLE[kind]} ${grade}`}
      className="shrink-0 rounded px-1 text-[10px] leading-4 font-bold text-white"
      style={{ backgroundColor: color }}
    >
      {letter}
    </span>
  )
}

/** 무기 소울 잠재 등급 — 등급 색 불꽃, 증폭했으면 옆에 단계 */
function SoulPotentialBadge({
  grade,
  amplified
}: {
  grade: string | null | undefined
  amplified: number
}): React.JSX.Element | null {
  if (!grade) return null
  const color = POTENTIAL_GRADE_COLOR[grade] ?? '#9ca3af'
  return (
    <span
      data-grade-badge="soul"
      title={`소울 잠재능력 ${grade}${amplified > 0 ? ` 증폭 ${amplified}단계` : ''}`}
      className="inline-flex shrink-0 items-center gap-px text-[11px] leading-4 font-bold tabular-nums"
      style={{ color }}
    >
      <Flame size={14} strokeWidth={2.25} style={{ fill: color }} />
      {amplified > 0 && amplified}
    </span>
  )
}

/** 익셉셔널 강화 표시 (아이템 상세의 익셉셔널 머리와 같은 빨간 EX) */
function ExBadge(): React.JSX.Element {
  return (
    <span
      data-ex-badge
      className="shrink-0 rounded-full bg-[#e02424] px-1.5 text-[10px] leading-4 font-black text-white"
    >
      EX
    </span>
  )
}

function TitleBrief({ title }: { title: EquipTitle | null }): React.JSX.Element {
  if (!title) return <span className="text-xs text-gray-400 dark:text-gray-500">없음</span>
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white dark:border-gray-600 dark:bg-gray-100">
        {title.title_icon && (
          <img
            src={title.title_icon}
            alt={title.title_name ?? ''}
            className="h-6 w-6 object-contain"
          />
        )}
      </span>
      <span className="min-w-0 truncate text-xs font-semibold text-gray-900 dark:text-white">
        {title.title_name}
      </span>
    </span>
  )
}

/** 바뀐 점 뱃지 색 (종류별) */
const CHANGE_BADGE_CLASS: Record<EquipmentSlotChange, string> = {
  item: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  starforce: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  potential: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  additional: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  addOption: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  exceptional: 'bg-[#e02424] text-white',
  scroll: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  soul: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
  soulPotential: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  soulAmplify: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  ringLevel: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
}

function ChangeBadges({
  changes,
  base,
  target
}: {
  changes: EquipmentSlotChange[]
  base: EquipItem | null
  target: EquipItem | null
}): React.JSX.Element | null {
  if (changes.length === 0) return null
  return (
    <span className="flex flex-wrap justify-end gap-0.5">
      {describeSlotChanges(changes, base, target).map((badge) => (
        <span
          key={badge.kind}
          data-change-badge={badge.kind}
          className={cx(
            'rounded-full px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap tabular-nums',
            CHANGE_BADGE_CLASS[badge.kind]
          )}
        >
          {(badge.kind === 'soulPotential' || badge.kind === 'soulAmplify') && (
            <Flame size={10} className="-mt-px mr-0.5 inline fill-current" />
          )}
          {badge.text}
        </span>
      ))}
    </span>
  )
}

function DeltaChip({
  label,
  base,
  target,
  unit
}: {
  label: string
  base: number
  target: number
  unit: string
}): React.JSX.Element {
  const delta = target - base
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-2 py-1 text-[11px] font-semibold text-gray-700 tabular-nums dark:bg-gray-900/60 dark:text-gray-200">
      <span className="font-medium text-gray-500 dark:text-gray-400">{label}</span>
      {base}
      {unit}
      <ArrowRight size={10} className="text-gray-400" />
      {target}
      {unit}
      {delta !== 0 && (
        <span
          className={
            delta > 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-rose-600 dark:text-rose-400'
          }
        >
          ({delta > 0 ? '+' : ''}
          {delta})
        </span>
      )}
    </span>
  )
}

function TextChangeChip({
  label,
  base,
  target
}: {
  label: string
  base: string | null
  target: string | null
}): React.JSX.Element | null {
  if (!base && !target) return null
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-lg bg-violet-100/80 px-2 py-1 text-[11px] font-semibold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
      <span className="font-medium opacity-70">{label}</span>
      {base === target ? (
        <span className="truncate">{base}</span>
      ) : (
        <>
          <span className="truncate">{base ?? '없음'}</span>
          <ArrowRight size={10} className="shrink-0 opacity-60" />
          <span className="truncate">{target ?? '없음'}</span>
        </>
      )}
    </span>
  )
}

/** 선택 칸·열 머리의 전/후 표시 */
function PhaseTag({ phase }: { phase: '전' | '후' }): React.JSX.Element {
  return (
    <span
      className={cx(
        'inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs font-semibold',
        phase === '전'
          ? 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
          : 'bg-blue-500 text-white'
      )}
    >
      {phase}
    </span>
  )
}

function EmptyDetail(): React.JSX.Element {
  return (
    <div className="flex h-24 w-[320px] items-center justify-center rounded-xl border-2 border-dashed border-gray-200 text-xs text-gray-400 dark:border-gray-700 dark:text-gray-500">
      없음
    </div>
  )
}

function DetailColumn({
  caption,
  children
}: {
  caption: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="max-w-[320px] truncate text-[11px] font-semibold text-gray-500 dark:text-gray-400">
        {caption}
      </span>
      {children}
    </div>
  )
}

/** 노트 착용 장비 메모: 저장한 두 세팅을 칸별로 비교 */
export default function EquipmentCompareView({
  snapshots,
  baseId,
  targetId,
  onChangePair,
  onClose
}: EquipmentCompareViewProps): React.JSX.Element | null {
  const [filter, setFilter] = useState<CompareFilter>('changed')
  const [openSlot, setOpenSlot] = useState<string | null>(null)

  const base = snapshots.find((s) => s.id === baseId) ?? null
  const target = snapshots.find((s) => s.id === targetId) ?? null

  const comparison = useMemo(
    () => (base && target ? compareEquipmentSnapshots(base, target) : null),
    [base, target]
  )

  if (!base || !target || !comparison) return null

  // 전체 보기에서도 두 세팅 모두 빈 칸은 뺀다
  const visibleSlots = comparison.slots.filter((s) =>
    filter === 'changed' ? s.changes.length > 0 : s.base || s.target
  )
  const showTitle =
    filter === 'changed'
      ? comparison.title.changed
      : Boolean(comparison.title.base || comparison.title.target)
  const { baseSummary, targetSummary } = comparison

  const toggleSlot = (slot: string): void => {
    setOpenSlot((prev) => (prev === slot ? null : slot))
  }

  const rowClass = (changed: boolean, open: boolean): string =>
    cx(
      'grid w-full grid-cols-[4rem_minmax(0,1fr)_1rem_minmax(0,1fr)_13rem] items-center gap-2 rounded-xl border px-3 py-1.5 text-left transition',
      open
        ? 'border-blue-400 bg-blue-50/70 dark:border-blue-500/60 dark:bg-blue-950/30'
        : changed
          ? 'border-amber-200 bg-amber-50/50 hover:bg-amber-50 dark:border-amber-700/40 dark:bg-amber-950/20 dark:hover:bg-amber-950/30'
          : 'border-gray-100 bg-gray-50/60 hover:bg-gray-100/70 dark:border-gray-700/70 dark:bg-gray-900/40 dark:hover:bg-gray-700/40'
    )

  return (
    <section
      data-equipment-compare
      className="space-y-3 rounded-2xl border border-gray-200 bg-white p-3.5 dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-gray-900 dark:text-white">
            <GitCompareArrows size={15} className="text-blue-500" />
            세팅 비교
          </span>
          <div className="flex items-center gap-1.5">
            <PhaseTag phase="전" />
            <div className="w-64">
              <select
                value={base.id}
                title={snapshotOptionLabel(base)}
                onChange={(e) => onChangePair(e.target.value, target.id)}
                aria-label="비교 전 세팅"
                className={cx(NOTE_INPUT_CLASS, 'py-1 text-xs')}
              >
                {snapshots.map((snap) => (
                  <option key={snap.id} value={snap.id} disabled={snap.id === target.id}>
                    {snapshotOptionLabel(snap)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <IconButton
            icon={ArrowLeftRight}
            iconSize={14}
            onClick={() => onChangePair(target.id, base.id)}
            aria-label="전·후 세팅 바꾸기"
            title="전·후 세팅 바꾸기"
          />
          <div className="flex items-center gap-1.5">
            <PhaseTag phase="후" />
            <div className="w-64">
              <select
                value={target.id}
                title={snapshotOptionLabel(target)}
                onChange={(e) => onChangePair(base.id, e.target.value)}
                aria-label="비교 후 세팅"
                className={cx(NOTE_INPUT_CLASS, 'py-1 text-xs')}
              >
                {snapshots.map((snap) => (
                  <option key={snap.id} value={snap.id} disabled={snap.id === base.id}>
                    {snapshotOptionLabel(snap)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <Button
          size="sm"
          variant="solid"
          tone="slate"
          weight="bold"
          onClick={onClose}
          aria-label="세팅 비교 닫기"
          className="shrink-0 whitespace-nowrap ring-1 ring-slate-400/40 dark:ring-slate-400/50"
        >
          <X size={14} />
          닫기
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-gray-100 pt-2.5 dark:border-gray-700">
        <DeltaChip
          label="스타포스"
          base={baseSummary.totalStarforce}
          target={targetSummary.totalStarforce}
          unit="성"
        />
        <DeltaChip
          label="메획"
          base={baseSummary.mesoDropRate}
          target={targetSummary.mesoDropRate}
          unit="%"
        />
        <DeltaChip
          label="아획"
          base={baseSummary.itemDropRate}
          target={targetSummary.itemDropRate}
          unit="%"
        />
        <TextChangeChip
          label="시드링"
          base={baseSummary.seedRingName}
          target={targetSummary.seedRingName}
        />
        <TextChangeChip
          label="예비 반지"
          base={baseSummary.reserveRingName}
          target={targetSummary.reserveRingName}
        />
      </div>

      <div>
        <FilterTabs
          size="sm"
          options={[
            { value: 'changed' as const, label: `바뀐 장비 ${comparison.changedCount}` },
            { value: 'all' as const, label: '전체' }
          ]}
          value={filter}
          onChange={setFilter}
          aria-label="비교할 장비"
        />
      </div>

      <div className="grid grid-cols-[4rem_minmax(0,1fr)_1rem_minmax(0,1fr)_13rem] gap-2 px-3 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
        <span>칸</span>
        <span className="flex min-w-0 items-center gap-1.5">
          <PhaseTag phase="전" />
          <span className="truncate">{base.name}</span>
        </span>
        <span />
        <span className="flex min-w-0 items-center gap-1.5">
          <PhaseTag phase="후" />
          <span className="truncate">{target.name}</span>
        </span>
        <span className="text-right">바뀐 점</span>
      </div>

      {visibleSlots.length === 0 && !showTitle ? (
        <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
          바뀐 장비가 없습니다.
        </p>
      ) : (
        <div className="space-y-1.5">
          {visibleSlots.map((row) => {
            const open = openSlot === row.slot
            return (
              <div key={row.slot} className="space-y-2">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggleSlot(row.slot)}
                  className={rowClass(row.changes.length > 0, open)}
                >
                  <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                    {row.label}
                  </span>
                  <ItemBrief item={row.base} />
                  <ArrowRight size={12} className="text-gray-300 dark:text-gray-600" />
                  <ItemBrief item={row.target} />
                  <span className="flex items-center justify-end gap-1">
                    <ChangeBadges changes={row.changes} base={row.base} target={row.target} />
                    <ChevronDown
                      size={13}
                      className={cx(
                        'shrink-0 text-gray-400 transition-transform',
                        open && 'rotate-180'
                      )}
                    />
                  </span>
                </button>
                {open && (
                  <div className="flex flex-wrap items-start justify-center gap-4 pb-2">
                    <DetailColumn caption={base.name}>
                      {row.base ? (
                        <ItemTooltip item={row.base} reserveRing={reserveRingFor(base, row.slot)} />
                      ) : (
                        <EmptyDetail />
                      )}
                    </DetailColumn>
                    <DetailColumn caption={target.name}>
                      {row.target ? (
                        <ItemTooltip
                          item={row.target}
                          reserveRing={reserveRingFor(target, row.slot)}
                        />
                      ) : (
                        <EmptyDetail />
                      )}
                    </DetailColumn>
                  </div>
                )}
              </div>
            )
          })}

          {showTitle && (
            <div className="space-y-2">
              <button
                type="button"
                aria-expanded={openSlot === EQUIPMENT_TITLE_SLOT}
                onClick={() => toggleSlot(EQUIPMENT_TITLE_SLOT)}
                className={rowClass(comparison.title.changed, openSlot === EQUIPMENT_TITLE_SLOT)}
              >
                <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                  {EQUIPMENT_SLOT_LABELS[EQUIPMENT_TITLE_SLOT]}
                </span>
                <TitleBrief title={comparison.title.base} />
                <ArrowRight size={12} className="text-gray-300 dark:text-gray-600" />
                <TitleBrief title={comparison.title.target} />
                <span className="flex items-center justify-end gap-1">
                  {comparison.title.changed && (
                    <span
                      className={cx(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap',
                        CHANGE_BADGE_CLASS.item
                      )}
                    >
                      {comparison.title.base && comparison.title.target
                        ? '칭호 교체'
                        : comparison.title.base
                          ? '칭호 해제'
                          : '칭호 착용'}
                    </span>
                  )}
                  <ChevronDown
                    size={13}
                    className={cx(
                      'shrink-0 text-gray-400 transition-transform',
                      openSlot === EQUIPMENT_TITLE_SLOT && 'rotate-180'
                    )}
                  />
                </span>
              </button>
              {openSlot === EQUIPMENT_TITLE_SLOT && (
                <div className="flex flex-wrap items-start justify-center gap-4 pb-2">
                  <DetailColumn caption={base.name}>
                    {comparison.title.base ? (
                      <TitleTooltip title={comparison.title.base} />
                    ) : (
                      <EmptyDetail />
                    )}
                  </DetailColumn>
                  <DetailColumn caption={target.name}>
                    {comparison.title.target ? (
                      <TitleTooltip title={comparison.title.target} />
                    ) : (
                      <EmptyDetail />
                    )}
                  </DetailColumn>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
