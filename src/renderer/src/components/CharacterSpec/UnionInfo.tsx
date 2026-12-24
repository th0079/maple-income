import React, { useMemo, useState } from 'react'
import { Medal, Shield, Sparkles, Star, Swords, Users } from 'lucide-react'
import type {
  UnionArtifactResponse,
  UnionChampionInfo,
  UnionChampionResponse,
  UnionRaiderResponse,
  UnionRankingResponse,
  UnionResponse
} from '@shared/types'
import { toKoreanAmount } from '../../utils/koreanNumber'
import {
  formatCrystalExpireDate,
  getUnionArtifactPreset,
  getUnionGradeStep,
  getUnionNextGradeProgress,
  getUnionStatePresetStats,
  groupUnionEffects,
  isArtifactCrystalActive,
  buildUnionStatBoard,
  resolveUnionArtifact,
  resolveUnionStateStats,
  type UnionStatTile
} from '../../utils/unionInfo'
import {
  getArtifactCrystalImage,
  getChampionGradeImage,
  getChampionInsigniaImage
} from './unionArtAssets'
import ChampionStatue from './ChampionStatue'
import { resolveUnionBadgeAsset } from './unionBadgeAssets'

interface Props {
  union: UnionResponse | null
  artifact: UnionArtifactResponse | null
  champion: UnionChampionResponse | null
  raider: UnionRaiderResponse | null
  ranking: UnionRankingResponse | null
  worldName?: string | null
}

const CHAMPION_GRADE_STYLE: Record<string, string> = {
  SSS: 'from-rose-500 to-orange-400 text-white',
  SS: 'from-orange-400 to-amber-300 text-white',
  S: 'from-amber-400 to-yellow-300 text-slate-900',
  A: 'from-emerald-400 to-cyan-400 text-slate-900',
  B: 'from-sky-400 to-blue-500 text-white'
}

const CARD_CLASS =
  'rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800'

function StatPill({
  icon,
  label,
  value,
  hint
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint?: string
}): React.JSX.Element {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2.5 dark:bg-gray-900/40">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-400 dark:text-gray-500">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 text-base font-bold text-slate-800 tabular-nums dark:text-gray-50">
        {value}
      </p>
      {hint && <p className="text-[11px] text-gray-400 dark:text-gray-500">{hint}</p>}
    </div>
  )
}

function SectionCard({
  title,
  subtitle,
  right,
  children
}: {
  title: string
  subtitle?: string
  /** 머리 오른쪽 (탭 전환 등) */
  right?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className={CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 dark:border-gray-700">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && <span className="text-xs text-gray-400 dark:text-gray-500">{subtitle}</span>}
        </div>
        {right}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  )
}

/** 효과 목록 — 두 열, 한 줄에 효과 하나 (오른쪽에 겹친 수나 레벨) */
function EffectGrid({
  items,
  tone = 'blue'
}: {
  items: { text: string; right?: string }[] | string[]
  tone?: 'blue' | 'violet' | 'emerald'
}): React.JSX.Element {
  const dot =
    tone === 'violet' ? 'bg-violet-400' : tone === 'emerald' ? 'bg-emerald-400' : 'bg-blue-400'
  const rows = items.map((item) => (typeof item === 'string' ? { text: item } : item))
  return (
    <ul className="grid gap-x-6 sm:grid-cols-2">
      {rows.map((row, index) => (
        <li
          key={`${row.text}-${index}`}
          className="flex items-start justify-between gap-3 border-b border-gray-100 py-1.5 text-[13px] text-slate-700 last:border-0 dark:border-gray-700/70 dark:text-gray-200"
        >
          <span className="flex items-start gap-2">
            <span className={`mt-[7px] h-1 w-1 shrink-0 rounded-full ${dot}`} />
            <span>{row.text}</span>
          </span>
          {row.right && (
            <span className="shrink-0 text-xs font-semibold text-gray-400 tabular-nums dark:text-gray-500">
              {row.right}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function ChampionCard({ champion }: { champion: UnionChampionInfo }): React.JSX.Element {
  const badgeTone =
    Object.entries(CHAMPION_GRADE_STYLE).find(([grade]) =>
      champion.champion_grade.includes(grade)
    )?.[1] ?? 'from-slate-500 to-slate-600 text-white'

  const gradeImage = getChampionGradeImage(champion.champion_grade)

  return (
    <article className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40">
      <ChampionStatue
        characterName={champion.champion_name}
        className={champion.champion_class}
        grade={champion.champion_grade}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {gradeImage ? (
            <span className="flex h-5 shrink-0 items-center rounded bg-slate-800 px-1.5">
              <img
                src={gradeImage}
                alt={champion.champion_grade}
                className="h-3.5 object-contain"
              />
            </span>
          ) : (
            <span
              className={`rounded bg-gradient-to-r px-1.5 py-0.5 text-[10px] font-bold ${badgeTone}`}
            >
              {champion.champion_grade}
            </span>
          )}
          <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-800 dark:text-gray-100">
            {champion.champion_name}
            <span className="ml-1.5 text-[11px] font-normal text-gray-400">
              {champion.champion_class}
            </span>
          </p>
          <span className="shrink-0 text-[11px] text-gray-400">슬롯 {champion.champion_slot}</span>
        </div>
        {(champion.champion_badge_info?.length ?? 0) > 0 ? (
          <ul className="mt-1.5 space-y-0.5">
            {(champion.champion_badge_info ?? []).map((badge, index) => {
              const insignia = getChampionInsigniaImage(index)
              return (
                <li
                  key={`${badge.stat}-${index}`}
                  className="flex items-center gap-1.5 text-[12px] text-gray-600 dark:text-gray-300"
                >
                  {insignia ? (
                    <img src={insignia} alt="" className="h-5 w-3 shrink-0 object-contain" />
                  ) : (
                    <Star size={11} className="shrink-0 text-amber-500" />
                  )}
                  <span>{badge.stat}</span>
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>
    </article>
  )
}

function UnionStatTileCard({ tile }: { tile: UnionStatTile }): React.JSX.Element {
  const maxed = tile.level > 0 && tile.level >= tile.maxLevel
  const empty = tile.level === 0
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        maxed
          ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/50 dark:bg-amber-500/10'
          : 'border-gray-100 bg-gray-50 dark:border-gray-700/70 dark:bg-gray-900/40'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
          {tile.definition.label}
        </p>
        <span
          className={`shrink-0 rounded px-1.5 text-[10px] font-bold tabular-nums ${
            maxed
              ? 'bg-amber-500 text-white'
              : 'bg-gray-200/80 text-gray-500 dark:bg-gray-700 dark:text-gray-300'
          }`}
        >
          {tile.level}/{tile.maxLevel}
        </span>
      </div>
      <p
        className={`mt-0.5 text-base font-bold tabular-nums ${
          empty ? 'text-gray-300 dark:text-gray-600' : 'text-slate-800 dark:text-gray-50'
        }`}
      >
        {tile.valueText}
      </p>
    </div>
  )
}

/** 프리셋 번호 전환 (적용 중인 프리셋은 초록 점, 빈 프리셋은 누를 수 없다) */
function PresetSwitch({
  presets,
  selectedNo,
  onSelect
}: {
  presets: { presetNo: number; isActive: boolean; isEmpty: boolean }[]
  selectedNo: number | null
  onSelect: (presetNo: number) => void
}): React.JSX.Element {
  return (
    <div className="inline-flex flex-wrap rounded-lg bg-gray-100 p-1 dark:bg-gray-900/60">
      {presets.map((preset) => {
        const isSelected = preset.presetNo === selectedNo
        return (
          <button
            key={preset.presetNo}
            type="button"
            disabled={preset.isEmpty}
            aria-pressed={isSelected}
            aria-label={`프리셋 ${preset.presetNo}`}
            onClick={() => onSelect(preset.presetNo)}
            title={preset.isActive ? '적용 중' : undefined}
            className={`relative min-w-7 rounded-md px-2 py-1 text-xs font-semibold tabular-nums transition disabled:cursor-not-allowed disabled:opacity-35 ${
              isSelected
                ? 'bg-white text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white'
                : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
            }`}
          >
            {preset.presetNo}
            {preset.isActive && (
              <span className="absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
            )}
          </button>
        )
      })}
    </div>
  )
}

function UnionStateStatSection({
  raider,
  unionLevel
}: {
  raider: UnionRaiderResponse | null
  unionLevel: number | null
}): React.JSX.Element | null {
  const view = useMemo(() => resolveUnionStateStats(raider), [raider])
  const [selectedPresetNo, setSelectedPresetNo] = useState<number | null>(null)

  // 사용자가 고르지 않았으면 적용 중인 프리셋을 먼저 보여준다
  const currentPresetNo = selectedPresetNo ?? view.activePresetNo
  const stats = getUnionStatePresetStats(view, currentPresetNo)
  const board = useMemo(() => buildUnionStatBoard(stats, unionLevel), [stats, unionLevel])

  const hasPresetStats = view.presets.some((preset) => preset.stats.length > 0)
  if (view.appliedStats.length === 0 && !hasPresetStats) return null

  const maxPoint = raider?.union_max_point ?? null
  const groups = [
    { label: '기본 스탯', tiles: board.tiles.filter((tile) => tile.definition.kind === 'basic') },
    { label: '확장 스탯', tiles: board.tiles.filter((tile) => tile.definition.kind === 'extended') }
  ]

  return (
    <SectionCard
      title="유니온 스탯"
      subtitle={view.activePresetNo != null ? `프리셋 ${view.activePresetNo} 적용 중` : undefined}
      right={
        view.presets.length > 0 ? (
          <PresetSwitch
            selectedNo={currentPresetNo}
            onSelect={setSelectedPresetNo}
            presets={view.presets.map((preset) => ({
              presetNo: preset.presetNo,
              isActive: preset.isActive,
              isEmpty:
                preset.stats.length === 0 && !(preset.isActive && view.appliedStats.length > 0)
            }))}
          />
        ) : undefined
      }
    >
      <div className="space-y-4" data-union-stat-board>
        <div className="grid gap-4">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                {group.label}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {group.tiles.map((tile) => (
                  <UnionStatTileCard key={tile.definition.key} tile={tile} />
                ))}
              </div>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
              적용 중인 효과
            </p>
            <p className="text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
              남은 포인트{' '}
              <span className="font-bold text-slate-700 dark:text-gray-200">
                {maxPoint != null
                  ? `${Math.max(0, maxPoint - board.usedPoints).toLocaleString()} / ${maxPoint.toLocaleString()}`
                  : '-'}
              </span>
            </p>
          </div>
          {stats.length > 0 ? (
            <EffectGrid items={[...stats]} />
          ) : (
            <p className="py-1.5 text-[13px] text-gray-400 dark:text-gray-500">-</p>
          )}
        </div>
      </div>
    </SectionCard>
  )
}

function UnionArtifactSection({
  artifact,
  artifactLevel
}: {
  artifact: UnionArtifactResponse
  artifactLevel: number | null
}): React.JSX.Element {
  const [artifactTab, setArtifactTab] = useState<'effect' | 'crystal'>('effect')
  const [selectedPresetNo, setSelectedPresetNo] = useState<number | null>(null)
  const view = useMemo(() => resolveUnionArtifact(artifact), [artifact])

  // 사용자가 고르지 않았으면 적용 중인 프리셋을 먼저 보여준다
  const currentPresetNo = selectedPresetNo ?? view.activePresetNo
  const { effects, crystals, remainAp } = getUnionArtifactPreset(view, currentPresetNo)
  const activeCrystalCount = crystals.filter(isArtifactCrystalActive).length
  const subtitle = [
    artifactLevel != null ? `Lv.${artifactLevel}` : null,
    view.activePresetNo != null ? `프리셋 ${view.activePresetNo} 적용 중` : null
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <SectionCard
      title="유니온 아티팩트"
      subtitle={subtitle || undefined}
      right={
        <div className="flex flex-wrap items-center gap-2">
          {view.presets.length > 0 && (
            <PresetSwitch
              selectedNo={currentPresetNo}
              onSelect={setSelectedPresetNo}
              presets={view.presets.map((preset) => ({
                presetNo: preset.presetNo,
                isActive: preset.isActive,
                isEmpty: preset.effects.length === 0 && preset.crystals.length === 0
              }))}
            />
          )}
          <div className="inline-flex rounded-lg bg-gray-100 p-1 dark:bg-gray-900/60">
            {(['effect', 'crystal'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setArtifactTab(tab)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  artifactTab === tab
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                {tab === 'effect' ? '효과' : `크리스탈 ${activeCrystalCount}/${crystals.length}`}
              </button>
            ))}
          </div>
        </div>
      }
    >
      {artifactTab === 'effect' && (
        <div className="space-y-3">
          <EffectGrid
            items={effects.map((effect) => ({
              text: effect.name,
              right: `Lv.${effect.level}`
            }))}
          />
          {remainAp > 0 && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              미사용 아티팩트 AP {remainAp.toLocaleString()}
            </p>
          )}
        </div>
      )}

      {artifactTab === 'crystal' && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {crystals.map((crystal, index) => {
            const isValid = isArtifactCrystalActive(crystal)
            const expireDate = formatCrystalExpireDate(crystal.date_expire)
            const crystalImage = getArtifactCrystalImage(crystal.name, crystal.level)
            return (
              <article
                key={`${crystal.name}-${index}`}
                className={`flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40 ${
                  isValid ? '' : 'opacity-50 grayscale'
                }`}
              >
                {crystalImage && (
                  <img src={crystalImage} alt="" className="h-14 w-14 shrink-0 object-contain" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate text-[13px] font-semibold text-slate-800 dark:text-gray-100">
                      {crystal.name}
                    </p>
                    <span className="shrink-0 text-xs font-bold text-violet-600 tabular-nums dark:text-violet-400">
                      Lv.{crystal.level}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 dark:text-gray-500">
                    {isValid
                      ? expireDate
                        ? `${expireDate}까지`
                        : '활성'
                      : `만료${expireDate ? ` · ${expireDate}` : ''}`}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[12px] text-gray-600 dark:text-gray-300">
                    {[
                      crystal.crystal_option_name_1,
                      crystal.crystal_option_name_2,
                      crystal.crystal_option_name_3
                    ]
                      .filter(Boolean)
                      .map((option, optionIndex) => (
                        <li key={`${option}-${optionIndex}`}>{option}</li>
                      ))}
                  </ul>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </SectionCard>
  )
}

export default function UnionInfo({
  union,
  artifact,
  champion,
  raider,
  ranking,
  worldName
}: Props): React.JSX.Element {
  const championEffects = useMemo(
    () => champion?.champion_badge_total_info?.map((item) => item.stat).filter(Boolean) ?? [],
    [champion]
  )

  const raiderEffects = useMemo(() => groupUnionEffects(raider?.union_raider_stat ?? []), [raider])
  const raiderEffectCount = raiderEffects.reduce((sum, item) => sum + item.count, 0)

  const rankingEntry = ranking?.ranking?.[0] ?? null
  const unionPower =
    rankingEntry && Number.isFinite(rankingEntry.union_power) ? rankingEntry.union_power : null
  const gradeStep = getUnionGradeStep(union?.union_level)
  const nextGrade = getUnionNextGradeProgress(union?.union_level)
  // 넥슨 응답의 배열 칸이 null로 와도 빈 배열처럼 다룬다
  const unionChampions = champion?.union_champion ?? []

  const summaryStats = [
    {
      label: '공격대원 수',
      value: gradeStep ? `${gradeStep.raiderCount}명` : '-',
      icon: <Users size={12} />
    },
    {
      label: '유니온 포인트',
      value: raider?.union_max_point != null ? raider.union_max_point.toLocaleString() : '-',
      icon: <Sparkles size={12} />
    },
    {
      label: '공격대 전투력',
      value: unionPower != null ? toKoreanAmount(unionPower) : '-',
      hint: rankingEntry ? `${rankingEntry.date} 기준` : undefined,
      icon: <Swords size={12} />
    },
    {
      label: '유니온 랭킹',
      value: rankingEntry ? `${rankingEntry.ranking.toLocaleString()}위` : '-',
      icon: <Medal size={12} />
    }
  ]

  if (worldName?.includes('챌린저스')) {
    return (
      <div className="rounded-3xl border border-slate-200/80 bg-white/80 p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900/60">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          <Shield size={24} />
        </div>
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
          유니온 미적용 월드
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          챌린저스 월드는 유니온 시스템이 적용되지 않습니다.
        </p>
      </div>
    )
  }

  if (!union && !artifact && !champion && !raider) {
    return (
      <div className="rounded-3xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-slate-900/70">
        <p className="text-sm">유니온 데이터를 불러오지 못했습니다.</p>
      </div>
    )
  }

  const unionBadge = union?.union_grade ? resolveUnionBadgeAsset(union.union_grade) : null

  return (
    <div className="space-y-4">
      {union && (
        <section className={`${CARD_CLASS} px-5 py-4`}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              {unionBadge ? (
                <img
                  src={unionBadge.src}
                  alt={union.union_grade ?? '유니온'}
                  className="h-16 w-16 shrink-0 object-contain"
                />
              ) : null}
              <div>
                <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
                  유니온 레벨
                </p>
                <p className="text-3xl font-black tracking-tight text-slate-900 tabular-nums dark:text-white">
                  {union.union_level != null ? Number(union.union_level).toLocaleString() : '-'}
                </p>
                <p className="text-[13px] font-semibold text-gray-500 dark:text-gray-300">
                  {union.union_grade ?? '-'}
                </p>
              </div>
            </div>

            {nextGrade && (
              <div className="w-full rounded-xl bg-gray-50 px-4 py-3 lg:w-72 dark:bg-gray-900/40">
                <div className="flex items-center justify-between text-[11px] text-gray-400 dark:text-gray-500">
                  <span>다음 등급</span>
                  <span className="tabular-nums">
                    {nextGrade.remainingLevel.toLocaleString()} 레벨 남음
                  </span>
                </div>
                <p className="mt-0.5 text-[13px] font-bold text-slate-800 dark:text-gray-100">
                  {nextGrade.next.grade}
                  <span className="ml-1.5 text-[11px] font-normal text-gray-400">
                    공격대원 {nextGrade.next.raiderCount}명
                    {gradeStep ? ` (+${nextGrade.next.raiderCount - gradeStep.raiderCount})` : ''}
                  </span>
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{ width: `${Math.round(nextGrade.progress * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {summaryStats.map((item) => (
              <StatPill
                key={item.label}
                icon={item.icon}
                label={item.label}
                value={item.value}
                hint={item.hint}
              />
            ))}
          </div>
        </section>
      )}

      <UnionStateStatSection
        raider={raider}
        unionLevel={union?.union_level != null ? Number(union.union_level) : null}
      />

      {raiderEffects.length > 0 && (
        <SectionCard title="공격대원 효과" subtitle={`${raiderEffectCount.toLocaleString()}개`}>
          <EffectGrid
            tone="violet"
            items={raiderEffects.map(({ effect, count }) => ({
              text: effect,
              right: count > 1 ? `×${count}` : undefined
            }))}
          />
        </SectionCard>
      )}

      {champion && (unionChampions.length > 0 || championEffects.length > 0) && (
        <SectionCard title="유니온 챔피언" subtitle={`${unionChampions.length}명`}>
          {unionChampions.length > 0 && (
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {unionChampions.map((item) => (
                <ChampionCard key={`${item.champion_slot}-${item.champion_name}`} champion={item} />
              ))}
            </div>
          )}
          {championEffects.length > 0 && (
            <div className={unionChampions.length > 0 ? 'mt-4' : undefined}>
              <p className="mb-1 text-[11px] font-medium text-gray-400 dark:text-gray-500">
                휘장 효과 합계
              </p>
              <EffectGrid items={championEffects} tone="emerald" />
            </div>
          )}
        </SectionCard>
      )}

      {artifact && (
        <UnionArtifactSection
          artifact={artifact}
          artifactLevel={union?.union_artifact_level ?? null}
        />
      )}
    </div>
  )
}
