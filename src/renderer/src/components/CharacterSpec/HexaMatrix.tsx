import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type {
  CharacterSkillResponse,
  HexaMatrixResponse,
  HexaStatCore,
  HexaStatResponse
} from '@shared/types'
import solErdaImg from '../../assets/sol-erda.webp'
import solErdaFragImg from '../../assets/sol-erda-frag.webp'
import hexaIcon from '../../assets/hexa-matrix.webp'
import { getMappedSkillNames } from '../../utils/characterCoreRegistry'
import { useCachedSkillIcon } from '../../utils/cachedSkillIcon'
import { titleBarHeight } from '../../utils/titleBarColors'

interface Props {
  characterClass?: string | null
  hexaMatrix: HexaMatrixResponse | null
  hexaStat: HexaStatResponse | null
  skillData: CharacterSkillResponse | null
  iconRefreshKey?: number
}

type CostTable = [number, number][]
type CoreTypeKey = 'skill' | 'mastery' | 'enhance' | 'common' | 'other'
type ProgressMetric = 'frag' | 'erda'
type FallbackTone = 'blue' | 'purple' | 'emerald' | 'amber' | 'slate'

const HEXA_MAX = 30
const TOOLTIP_W = 256
const TOOLTIP_MARGIN = 8
const CORE_TYPE_ORDER: CoreTypeKey[] = ['skill', 'mastery', 'enhance', 'common', 'other']

/** 코어 종류 색 — 넓은 바탕이 아니라 묶음 제목의 점과 진행 막대에만 쓴다 */
const CORE_TYPE_STYLE: Record<CoreTypeKey, { dot: string; label: string }> = {
  skill: { dot: 'bg-blue-500', label: '스킬 코어' },
  mastery: { dot: 'bg-purple-500', label: '마스터리 코어' },
  enhance: { dot: 'bg-emerald-500', label: '강화 코어' },
  common: { dot: 'bg-amber-500', label: '공용 코어' },
  other: { dot: 'bg-slate-400', label: '기타' }
}

const CARD_CLASS =
  'rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800'

const SKILL_CORE_COST: CostTable = [
  [5, 100],
  [1, 30],
  [1, 35],
  [1, 40],
  [2, 45],
  [2, 50],
  [2, 55],
  [3, 60],
  [3, 65],
  [10, 200],
  [3, 80],
  [3, 90],
  [4, 100],
  [4, 110],
  [4, 120],
  [4, 130],
  [4, 140],
  [4, 150],
  [5, 160],
  [15, 350],
  [5, 170],
  [5, 180],
  [5, 190],
  [5, 200],
  [5, 210],
  [6, 220],
  [6, 230],
  [6, 240],
  [7, 250],
  [20, 500]
]
const MASTERY_CORE_COST: CostTable = [
  [3, 50],
  [1, 15],
  [1, 18],
  [1, 20],
  [1, 23],
  [1, 25],
  [1, 28],
  [2, 30],
  [2, 33],
  [5, 100],
  [2, 40],
  [2, 45],
  [2, 50],
  [2, 55],
  [2, 60],
  [2, 65],
  [2, 70],
  [2, 75],
  [3, 80],
  [8, 175],
  [3, 85],
  [3, 90],
  [3, 95],
  [3, 100],
  [3, 105],
  [3, 110],
  [3, 115],
  [3, 120],
  [4, 125],
  [10, 250]
]
const ENHANCE_CORE_COST: CostTable = [
  [4, 75],
  [1, 23],
  [1, 27],
  [1, 30],
  [2, 34],
  [2, 38],
  [2, 42],
  [3, 45],
  [3, 49],
  [8, 150],
  [3, 60],
  [3, 68],
  [3, 75],
  [3, 83],
  [3, 90],
  [3, 98],
  [3, 105],
  [3, 113],
  [4, 120],
  [12, 263],
  [4, 128],
  [4, 135],
  [4, 143],
  [4, 150],
  [4, 158],
  [5, 165],
  [5, 173],
  [5, 180],
  [6, 188],
  [15, 375]
]
const COMMON_CORE_COST: CostTable = [
  [7, 125],
  [2, 38],
  [2, 44],
  [2, 50],
  [3, 57],
  [3, 63],
  [3, 69],
  [5, 75],
  [5, 82],
  [14, 300],
  [5, 110],
  [5, 124],
  [6, 138],
  [6, 152],
  [6, 165],
  [6, 179],
  [6, 193],
  [6, 207],
  [7, 220],
  [17, 525],
  [7, 234],
  [7, 248],
  [7, 262],
  [7, 275],
  [7, 289],
  [9, 303],
  [9, 317],
  [9, 330],
  [10, 344],
  [20, 750]
]

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, '').toLowerCase()
}

function buildSkillAliases(value: string | null | undefined): string[] {
  const base = (value ?? '').trim()
  if (!base) return []

  const candidates = new Set<string>()
  const queue = [base]

  while (queue.length > 0) {
    const current = queue.shift()?.trim() ?? ''
    if (!current) continue

    const normalizedCurrent = normalizeText(current)
    if (normalizedCurrent) candidates.add(normalizedCurrent)

    const viNormalized = current
      .replace(/\s*VI$/i, '')
      .replace(/^VI\s*[-:]\s*/i, '')
      .trim()
    if (viNormalized && normalizeText(viNormalized) !== normalizedCurrent) {
      queue.push(viNormalized)
    }

    const withoutParen = current
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (withoutParen && normalizeText(withoutParen) !== normalizedCurrent) {
      queue.push(withoutParen)
    }

    const parenMatches = Array.from(current.matchAll(/\(([^)]*)\)/g), (match) => match[1] ?? '')
    for (const match of parenMatches) {
      if (match.trim()) queue.push(match)
    }

    const splitParts = current
      .split(/[/,&+\u00b7]|(?:\s+-\s+)|(?:\s{2,})/)
      .map((segment) => segment.trim())
      .filter(Boolean)

    if (splitParts.length > 1) {
      for (const segment of splitParts) {
        queue.push(segment)
      }
    }
  }

  return Array.from(candidates)
}

function getCoreType(coreType: string | null | undefined): CoreTypeKey {
  const normalized = normalizeText(coreType)
  if (normalized.includes('마스터리') || normalized.includes('mastery')) return 'mastery'
  if (normalized.includes('강화') || normalized.includes('enhance')) return 'enhance'
  if (normalized.includes('공용') || normalized.includes('common')) return 'common'
  if (normalized.includes('스킬') || normalized.includes('skill')) return 'skill'
  return 'other'
}

function getCostTable(coreType: string | null | undefined): CostTable {
  const type = getCoreType(coreType)
  if (type === 'mastery') return MASTERY_CORE_COST
  if (type === 'enhance') return ENHANCE_CORE_COST
  if (type === 'common') return COMMON_CORE_COST
  return SKILL_CORE_COST
}

function getLevelColor(level: number): string {
  if (level >= HEXA_MAX) return 'text-rose-500 font-extrabold'
  if (level >= 21) return 'text-orange-500 font-bold'
  if (level >= 11) return 'text-blue-500 font-semibold'
  return 'text-slate-500 dark:text-slate-400'
}

function getNextLevelCost(
  coreType: string | null | undefined,
  level: number
): { erda: number; frag: number } | null {
  if (level >= HEXA_MAX) return null
  const cost = getCostTable(coreType)[level]
  if (!cost) return null
  return { erda: cost[0], frag: cost[1] }
}

function getSpentCost(
  coreType: string | null | undefined,
  level: number
): { erda: number; frag: number } {
  const table = getCostTable(coreType)
  let erda = 0
  let frag = 0
  for (let current = 0; current < Math.min(level, table.length); current += 1) {
    erda += table[current][0]
    frag += table[current][1]
  }
  return { erda, frag }
}

function getTotalCost(coreType: string | null | undefined): { erda: number; frag: number } {
  return getCostTable(coreType).reduce(
    (sum, [erda, frag]) => ({ erda: sum.erda + erda, frag: sum.frag + frag }),
    { erda: 0, frag: 0 }
  )
}

type SkillDetail = { name: string; icon: string; description: string; effect: string }

function buildSkillDetailMap(skillData: CharacterSkillResponse | null): Map<string, SkillDetail> {
  const map = new Map<string, SkillDetail>()
  if (!skillData?.character_skill) return map

  for (const skill of skillData.character_skill) {
    if (!skill.skill_name) continue
    const detail = {
      name: skill.skill_name,
      icon: skill.skill_icon ?? '',
      description: skill.skill_description ?? '',
      effect: skill.skill_effect ?? ''
    }

    for (const alias of buildSkillAliases(skill.skill_name)) {
      if (!map.has(alias)) {
        map.set(alias, detail)
      }
    }
  }

  return map
}

function findSkillDetailByName(
  names: string[],
  map: Map<string, SkillDetail>
): SkillDetail | undefined {
  for (const candidateName of names) {
    const normalizedCandidate = normalizeText(candidateName)
    if (!normalizedCandidate) continue

    for (const detail of map.values()) {
      if (normalizeText(detail.name) === normalizedCandidate) {
        return detail
      }
    }
  }

  return undefined
}

function findSkillDetail(
  characterClass: string | null | undefined,
  coreName: string,
  hexaSkillId: string | undefined,
  map: Map<string, SkillDetail>
): SkillDetail | undefined {
  const mappedSkillNames = getMappedSkillNames(characterClass, coreName)
  const exactNames = [...mappedSkillNames, hexaSkillId ?? '', coreName].filter(Boolean)
  const directMatch = findSkillDetailByName(exactNames, map)
  if (directMatch) return directMatch

  const aliases = [...exactNames.flatMap((name) => buildSkillAliases(name))]

  for (const alias of aliases) {
    const detail = map.get(alias)
    if (detail) return detail
  }

  for (const alias of aliases) {
    for (const [skillName, detail] of map.entries()) {
      if (skillName.includes(alias) || alias.includes(skillName)) return detail
    }
  }

  return undefined
}

function getFallbackTone(coreType: string | null | undefined): FallbackTone {
  const type = getCoreType(coreType)
  if (type === 'mastery') return 'purple'
  if (type === 'enhance') return 'emerald'
  if (type === 'common') return 'amber'
  if (type === 'skill') return 'blue'
  return 'slate'
}

function getFallbackToneClass(tone: FallbackTone): string {
  if (tone === 'purple') return 'from-purple-500 to-violet-600 text-white'
  if (tone === 'emerald') return 'from-emerald-500 to-green-600 text-white'
  if (tone === 'amber') return 'from-amber-400 to-orange-500 text-white'
  if (tone === 'blue') return 'from-blue-500 to-sky-600 text-white'
  return 'from-slate-500 to-slate-600 text-white'
}

function SkillIcon({
  name,
  iconUrl,
  description,
  effect,
  fallbackTone = 'slate',
  refreshKey = 0
}: {
  name: string
  iconUrl: string | undefined
  description?: string
  effect?: string
  fallbackTone?: FallbackTone
  refreshKey?: number
}): React.JSX.Element {
  const cachedIconUrl = useCachedSkillIcon(iconUrl, { refreshKey })
  const [imgSrc, setImgSrc] = useState<string | null>(null)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const hasTooltip = Boolean(description || effect)

  useEffect(() => {
    setImgSrc(cachedIconUrl ?? iconUrl ?? null)
  }, [cachedIconUrl, iconUrl, refreshKey])

  function handleMouseEnter(event: React.MouseEvent): void {
    if (!hasTooltip) return
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const viewportWidth = window.innerWidth
    let x = rect.left + rect.width / 2
    x = Math.max(TOOLTIP_W / 2 + TOOLTIP_MARGIN, x)
    x = Math.min(viewportWidth - TOOLTIP_W / 2 - TOOLTIP_MARGIN, x)
    const above = rect.top > 200
    setTooltip({ x, y: above ? rect.top - TOOLTIP_MARGIN : rect.bottom + TOOLTIP_MARGIN, above })
  }

  useLayoutEffect(() => {
    if (!tooltip || !tooltipRef.current) return
    const rect = tooltipRef.current.getBoundingClientRect()
    const nextTop = tooltip.above ? tooltip.y - rect.height : tooltip.y
    // 위쪽 한계는 제목 표시줄(창 버튼이 덮는 영역) 아래
    const topLimit = titleBarHeight() + TOOLTIP_MARGIN
    if (tooltip.above && nextTop < topLimit) {
      setTooltip((prev) => (prev ? { ...prev, above: false } : prev))
      return
    }
    if (!tooltip.above && nextTop + rect.height > window.innerHeight - TOOLTIP_MARGIN) {
      const flippedTop = tooltip.y - rect.height
      if (flippedTop >= topLimit) setTooltip((prev) => (prev ? { ...prev, above: true } : prev))
    }
  }, [tooltip])

  return (
    <>
      <div
        className="relative"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => setTooltip(null)}
      >
        {!imgSrc ? (
          <div
            className={`relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${getFallbackToneClass(fallbackTone)}`}
          >
            <img
              src={hexaIcon}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-20"
            />
          </div>
        ) : (
          <img
            src={imgSrc}
            alt={name}
            className="h-10 w-10 rounded-xl object-contain"
            onError={() => {
              if (imgSrc !== iconUrl && iconUrl) {
                console.warn('[HexaMatrix] cached icon failed, falling back to raw icon URL', {
                  name,
                  cachedIconUrl,
                  iconUrl
                })
                setImgSrc(iconUrl)
                return
              }

              console.warn('[HexaMatrix] icon load failed', { name, imgSrc, iconUrl })
              setImgSrc(null)
            }}
          />
        )}
      </div>
      {tooltip && hasTooltip && (
        <div
          ref={tooltipRef}
          className="pointer-events-none fixed z-[9999]"
          style={{
            width: TOOLTIP_W,
            left: tooltip.x - TOOLTIP_W / 2,
            ...(tooltip.above
              ? { top: tooltip.y, transform: 'translateY(-100%)' }
              : { top: tooltip.y })
          }}
        >
          <div className="rounded-xl border border-slate-600 bg-slate-900/95 p-3 text-left shadow-2xl">
            <p className="mb-1.5 text-xs font-bold leading-tight text-blue-300">{name}</p>
            {description && (
              <p className="mb-1.5 text-[10px] leading-relaxed text-slate-300">{description}</p>
            )}
            {effect && (
              <p className="whitespace-pre-line text-[10px] leading-relaxed text-amber-300">
                {effect}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  )
}

function HexaCoreSection({
  characterClass,
  data,
  detailMap,
  iconRefreshKey = 0
}: {
  characterClass?: string | null
  data: HexaMatrixResponse | null
  detailMap: Map<string, SkillDetail>
  iconRefreshKey?: number
}): React.JSX.Element {
  const [progressMetric, setProgressMetric] = useState<ProgressMetric>('frag')

  if (!data || (data.character_hexa_core_equipment?.length ?? 0) === 0) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center text-slate-400 shadow-sm dark:bg-slate-900/70">
        <p className="text-sm">헥사 코어 데이터가 없습니다.</p>
      </div>
    )
  }

  const grouped = data.character_hexa_core_equipment.reduce<
    Record<CoreTypeKey, typeof data.character_hexa_core_equipment>
  >(
    (acc, core) => {
      acc[getCoreType(core.hexa_core_type)].push(core)
      return acc
    },
    { skill: [], mastery: [], enhance: [], common: [], other: [] }
  )

  const totals = data.character_hexa_core_equipment.reduce(
    (sum, core) => {
      const spent = getSpentCost(core.hexa_core_type, core.hexa_core_level)
      const total = getTotalCost(core.hexa_core_type)
      return {
        spentErda: sum.spentErda + spent.erda,
        spentFrag: sum.spentFrag + spent.frag,
        totalErda: sum.totalErda + total.erda,
        totalFrag: sum.totalFrag + total.frag
      }
    },
    { spentErda: 0, spentFrag: 0, totalErda: 0, totalFrag: 0 }
  )

  const remainingErda = Math.max(totals.totalErda - totals.spentErda, 0)
  const remainingFrag = Math.max(totals.totalFrag - totals.spentFrag, 0)
  const erdaProgress =
    totals.totalErda > 0 ? Math.min((totals.spentErda / totals.totalErda) * 100, 100) : 0
  const fragProgress =
    totals.totalFrag > 0 ? Math.min((totals.spentFrag / totals.totalFrag) * 100, 100) : 0

  const currencies = [
    {
      key: 'erda',
      label: '솔 에르다',
      icon: solErdaImg,
      spent: totals.spentErda,
      remaining: remainingErda,
      progress: erdaProgress,
      bar: 'bg-amber-500'
    },
    {
      key: 'frag',
      label: '솔 에르다 조각',
      icon: solErdaFragImg,
      spent: totals.spentFrag,
      remaining: remainingFrag,
      progress: fragProgress,
      bar: 'bg-sky-500'
    }
  ]

  return (
    <section className="space-y-4">
      {/* 재화: 누적 소모 · 만렙까지 진행도 · 남은 양 */}
      <div className={`${CARD_CLASS} grid gap-x-8 gap-y-3 px-5 py-4 md:grid-cols-2`}>
        {currencies.map((currency) => (
          <div key={currency.key}>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
                <img src={currency.icon} alt="" className="h-4 w-4 object-contain" />
                {currency.label} 누적
              </span>
              <span className="text-xs text-gray-400 tabular-nums dark:text-gray-500">
                만렙까지 {currency.remaining.toLocaleString()}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3">
              <span className="text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                {currency.spent.toLocaleString()}
              </span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                <div
                  className={`h-full rounded-full ${currency.bar}`}
                  style={{ width: `${currency.progress}%` }}
                />
              </div>
              <span className="w-10 text-right text-xs font-semibold text-gray-500 tabular-nums dark:text-gray-400">
                {Math.floor(currency.progress)}%
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className={CARD_CLASS}>
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 dark:border-gray-700">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">헥사 코어</h2>
          <div className="flex items-center gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-900/60">
            {(
              [
                ['frag', '조각 기준'],
                ['erda', '솔 에르다 기준']
              ] as const
            ).map(([metric, label]) => (
              <button
                key={metric}
                type="button"
                onClick={() => setProgressMetric(metric)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  progressMetric === metric
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4 p-5">
          {CORE_TYPE_ORDER.map((type) => {
            const cores = grouped[type]
            if (cores.length === 0) return null
            const style = CORE_TYPE_STYLE[type]

            return (
              <section key={type}>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                  {style.label}
                  <span className="font-normal text-gray-400">{cores.length}</span>
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {cores.map((core, index) => {
                    const isMax = core.hexa_core_level >= HEXA_MAX
                    const nextCost = getNextLevelCost(core.hexa_core_type, core.hexa_core_level)
                    const spentCost = getSpentCost(core.hexa_core_type, core.hexa_core_level)
                    const totalCost = getTotalCost(core.hexa_core_type)
                    const progress =
                      progressMetric === 'frag'
                        ? totalCost.frag > 0
                          ? Math.min((spentCost.frag / totalCost.frag) * 100, 100)
                          : 0
                        : totalCost.erda > 0
                          ? Math.min((spentCost.erda / totalCost.erda) * 100, 100)
                          : 0
                    const hexaSkillId = core.linked_skill?.[0]?.hexa_skill_id
                    const detail = findSkillDetail(
                      characterClass,
                      core.hexa_core_name,
                      hexaSkillId,
                      detailMap
                    )
                    return (
                      <article
                        key={`${core.hexa_core_name}-${index}`}
                        className="rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40"
                      >
                        <div className="flex items-center gap-3">
                          <SkillIcon
                            name={core.hexa_core_name}
                            iconUrl={detail?.icon}
                            description={detail?.description}
                            effect={detail?.effect}
                            fallbackTone={getFallbackTone(core.hexa_core_type)}
                            refreshKey={iconRefreshKey}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="truncate text-[13px] font-semibold text-slate-800 dark:text-gray-100">
                                {core.hexa_core_name}
                              </p>
                              <span
                                className={`shrink-0 text-xs font-bold tabular-nums ${
                                  isMax
                                    ? 'text-amber-500 dark:text-amber-400'
                                    : getLevelColor(core.hexa_core_level)
                                }`}
                              >
                                {isMax
                                  ? core.hexa_core_level
                                  : `${core.hexa_core_level} / ${HEXA_MAX}`}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                                <div
                                  className={`h-full rounded-full ${style.dot}`}
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <span className="w-8 text-right text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
                                {Math.floor(progress)}%
                              </span>
                            </div>
                            {!isMax && nextCost ? (
                              <div className="mt-1 flex items-center gap-2 text-[11px] text-gray-400 dark:text-gray-500">
                                다음
                                <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 tabular-nums dark:text-amber-300">
                                  <img src={solErdaImg} alt="솔 에르다" className="h-3 w-3" />
                                  {nextCost.erda}
                                </span>
                                <span className="inline-flex items-center gap-0.5 font-semibold text-sky-600 tabular-nums dark:text-sky-300">
                                  <img
                                    src={solErdaFragImg}
                                    alt="솔 에르다 조각"
                                    className="h-3 w-3"
                                  />
                                  {nextCost.frag}
                                </span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/** 메인 스탯 레벨(1~10)당 단위 배수 (에디셔널 스탯은 레벨 그대로 1~10배) */
const HEXA_MAIN_STAT_UNITS = [0, 1, 2, 3, 4, 6, 8, 10, 13, 16, 20] as const

function formatHexaStatValue(
  statName: string | null | undefined,
  level: number,
  isMain: boolean,
  characterClass?: string | null
): string | null {
  if (!statName || !Number.isFinite(level) || level <= 0) return null
  const clampedLevel = Math.min(10, Math.max(0, Math.floor(level)))
  const units = isMain ? (HEXA_MAIN_STAT_UNITS[clampedLevel] ?? 0) : clampedLevel
  if (units <= 0) return null

  const normalized = statName.trim()
  if (normalized.includes('크리티컬 데미지')) {
    return `+${(units * 0.35).toFixed(2)}%`
  }
  if (normalized.includes('보스 데미지') || normalized.includes('방어율 무시')) {
    return `+${units}%`
  }
  if (normalized.includes('데미지')) {
    return `+${(units * 0.75).toFixed(2)}%`
  }
  if (normalized.includes('공격력') || normalized.includes('마력')) {
    return `+${(units * 5).toLocaleString()}`
  }
  if (normalized.includes('주력 스탯')) {
    const cls = characterClass?.trim() ?? ''
    if (cls === '데몬어벤져') {
      return `HP +${(units * 2100).toLocaleString()}`
    }
    if (cls === '제논') {
      return `올스탯 +${(units * 48).toLocaleString()}`
    }
    return `+${(units * 100).toLocaleString()}`
  }
  return null
}

function StatCoreCard({
  core,
  label,
  characterClass
}: {
  core: HexaStatCore
  label: string
  characterClass?: string | null
}): React.JSX.Element {
  const grade = core.stat_grade ?? 1
  const rows = [
    { name: core.main_stat_name, level: core.main_stat_level, main: true },
    { name: core.sub_stat_name_1, level: core.sub_stat_level_1, main: false },
    { name: core.sub_stat_name_2, level: core.sub_stat_level_2, main: false }
  ].filter((row) => row.name)

  return (
    <article className="rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2.5 dark:border-gray-700/70 dark:bg-gray-900/40">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-bold text-slate-800 dark:text-white">{label}</h3>
        <span className="text-[11px] font-semibold text-gray-400 tabular-nums dark:text-gray-500">
          등급 {grade}
        </span>
      </div>
      <dl>
        {rows.map((row) => {
          const statValue = formatHexaStatValue(row.name, row.level, row.main, characterClass)
          return (
            <div key={row.name} className="flex items-baseline justify-between gap-3 py-[3px]">
              <dt className="truncate text-[13px] text-gray-500 dark:text-gray-400">{row.name}</dt>
              <dd
                className={`flex shrink-0 items-baseline gap-1.5 text-[13px] font-semibold tabular-nums ${
                  row.main
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-700 dark:text-gray-200'
                }`}
              >
                {statValue && <span>{statValue}</span>}
                <span className="text-[11px] font-medium text-gray-400 dark:text-gray-500">
                  Lv.{row.level}
                </span>
              </dd>
            </div>
          )
        })}
      </dl>
    </article>
  )
}

function HexaStatSection({
  data,
  characterClass
}: {
  data: HexaStatResponse | null
  characterClass?: string | null
}): React.JSX.Element {
  if (!data) return <></>
  const resolvedClass = characterClass ?? data.character_class ?? null
  const cores = [
    data.character_hexa_stat_core?.[0] ?? null,
    data.character_hexa_stat_core_2?.[0] ?? null,
    data.character_hexa_stat_core_3?.[0] ?? null,
    data.character_hexa_stat_core_4?.[0] ?? null
  ].filter(Boolean) as HexaStatCore[]
  if (cores.length === 0)
    return (
      <div className={`${CARD_CLASS} p-6 text-center text-gray-400`}>
        <p className="text-sm">헥사 스탯 데이터가 없습니다.</p>
      </div>
    )

  return (
    <section className={CARD_CLASS}>
      <div className="border-b border-gray-100 px-5 py-3 dark:border-gray-700">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">헥사 스탯 코어</h2>
      </div>
      <div
        className={`grid gap-2 p-5 ${cores.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3'}`}
      >
        {cores.map((core, index) => (
          <StatCoreCard
            key={`${core.slot_id}-${index}`}
            core={core}
            label={['스탯 코어 I', '스탯 코어 II', '스탯 코어 III', '스탯 코어 IV'][index]}
            characterClass={resolvedClass}
          />
        ))}
      </div>
    </section>
  )
}

export default function HexaMatrixPanel({
  characterClass,
  hexaMatrix,
  hexaStat,
  skillData,
  iconRefreshKey = 0
}: Props): React.JSX.Element {
  const detailMap = useMemo(() => buildSkillDetailMap(skillData), [skillData])
  return (
    <div className="space-y-4">
      <HexaCoreSection
        characterClass={characterClass}
        data={hexaMatrix}
        detailMap={detailMap}
        iconRefreshKey={iconRefreshKey}
      />
      <HexaStatSection data={hexaStat} characterClass={characterClass} />
    </div>
  )
}
