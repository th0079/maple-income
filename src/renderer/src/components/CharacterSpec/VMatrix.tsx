import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CharacterSkillResponse, VMatrixResponse } from '@shared/types'
import vIcon from '../../assets/v-matrix.webp'
import { getMappedSkillNames } from '../../utils/characterCoreRegistry'
import { useCachedSkillIcon } from '../../utils/cachedSkillIcon'
import { titleBarHeight } from '../../utils/titleBarColors'

interface Props {
  characterClass?: string | null
  data: VMatrixResponse | null
  skillData: CharacterSkillResponse | null
  iconRefreshKey?: number
}

const TOOLTIP_W = 256
const TOOLTIP_MARGIN = 8

/** 코어 종류 색 — 넓은 바탕이 아니라 묶음 제목의 점과 레벨 글자에만 쓴다 */
const TYPE_TONE = {
  enhance: { dot: 'bg-emerald-500', level: 'text-emerald-600 dark:text-emerald-400' },
  skill: { dot: 'bg-blue-500', level: 'text-blue-600 dark:text-blue-400' },
  special: { dot: 'bg-purple-500', level: 'text-purple-600 dark:text-purple-400' },
  other: { dot: 'bg-slate-400', level: 'text-slate-700 dark:text-slate-200' }
} as const

function getStyle(typeName: string): (typeof TYPE_TONE)[keyof typeof TYPE_TONE] {
  if (typeName.includes('강화')) return TYPE_TONE.enhance
  if (typeName.includes('스킬') || typeName.includes('직업')) return TYPE_TONE.skill
  if (typeName.includes('특수')) return TYPE_TONE.special
  return TYPE_TONE.other
}

function getMaxLevel(typeName: string): number | null {
  if (typeName.includes('특수')) return null
  if (typeName.includes('강화')) return 60
  return 30
}

function parseSkillNames(coreName: string): string[] {
  const parts = coreName
    .split(/[/,&+\u00b7]|(?:\s+-\s+)|(?:\s{2,})/)
    .map((value) => value.trim())
    .filter(Boolean)

  return parts.length > 0 ? parts : [coreName.trim()]
}

function buildSkillAliases(value: string | null | undefined): string[] {
  const base = (value ?? '').trim()
  if (!base) return []

  const candidates = new Set<string>()
  const queue = [base]

  while (queue.length > 0) {
    const current = queue.shift()?.trim() ?? ''
    if (!current) continue

    const normalized = current.replace(/\s+/g, '').toLowerCase()
    if (normalized) candidates.add(normalized)

    const viNormalized = current
      .replace(/\s*VI$/i, '')
      .replace(/^VI\s*[-:]\s*/i, '')
      .trim()
    if (viNormalized && viNormalized !== current) {
      queue.push(viNormalized)
    }

    const withoutParen = current
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (withoutParen && withoutParen !== current) {
      queue.push(withoutParen)
    }

    const parenMatches = Array.from(current.matchAll(/\(([^)]*)\)/g), (match) => match[1] ?? '')
    for (const match of parenMatches) {
      if (match.trim()) queue.push(match)
    }

    const splitParts = current
      .split(/[/,&+\u00b7]|(?:\s+-\s+)|(?:\s{2,})/)
      .map((part) => part.trim())
      .filter(Boolean)

    if (splitParts.length > 1) {
      for (const part of splitParts) {
        queue.push(part)
      }
    }
  }

  return Array.from(candidates)
}

function getFallbackToneClass(typeName: string): string {
  if (typeName.includes('강화')) return 'from-emerald-500 to-green-600 text-white'
  if (typeName.includes('스킬') || typeName.includes('직업'))
    return 'from-blue-500 to-sky-600 text-white'
  if (typeName.includes('특수')) return 'from-purple-500 to-violet-600 text-white'
  return 'from-slate-500 to-slate-600 text-white'
}

function SkillIcon({
  src,
  alt,
  typeName,
  refreshKey = 0,
  description,
  effect
}: {
  src: string | undefined
  alt: string
  typeName: string
  refreshKey?: number
  description?: string
  effect?: string
}): React.JSX.Element {
  const cachedIconUrl = useCachedSkillIcon(src, { refreshKey })
  const [imgSrc, setImgSrc] = useState<string | null>(null)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const hasTooltip = Boolean(description || effect)

  useEffect(() => {
    setImgSrc(cachedIconUrl ?? src ?? null)
  }, [cachedIconUrl, src, refreshKey])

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
            className={`relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br ${getFallbackToneClass(typeName)}`}
          >
            <img
              src={vIcon}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-20"
            />
          </div>
        ) : (
          <img
            src={imgSrc}
            alt={alt}
            className="h-10 w-10 rounded-xl object-contain"
            onError={() => {
              if (imgSrc !== src && src) {
                console.warn('[VMatrix] cached icon failed, falling back to raw icon URL', {
                  alt,
                  cachedIconUrl,
                  src
                })
                setImgSrc(src)
                return
              }

              console.warn('[VMatrix] icon load failed', { alt, imgSrc, src })
              setImgSrc(null)
            }}
          />
        )}
      </div>
      {tooltip && hasTooltip && (
        <div
          ref={tooltipRef}
          className="fixed z-[9999] pointer-events-none"
          style={{
            width: TOOLTIP_W,
            left: tooltip.x - TOOLTIP_W / 2,
            ...(tooltip.above
              ? { top: tooltip.y, transform: 'translateY(-100%)' }
              : { top: tooltip.y })
          }}
        >
          <div className="rounded-xl border border-slate-600 bg-slate-900/95 p-3 text-left shadow-2xl">
            <p className="mb-1.5 text-xs font-bold leading-tight text-blue-300">{alt}</p>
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

export default function VMatrix({
  characterClass,
  data,
  skillData,
  iconRefreshKey = 0
}: Props): React.JSX.Element {
  const [activeGroup, setActiveGroup] = useState<string>('전체')

  const skillDetailMap = useMemo(() => {
    const map = new Map<string, { icon: string; description: string; effect: string }>()
    if (!skillData?.character_skill) return map
    for (const skill of skillData.character_skill) {
      if (!skill.skill_name) continue
      const detail = {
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
  }, [skillData])

  if (!data || (data.character_v_core_equipment?.length ?? 0) === 0) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-slate-400 shadow-sm dark:bg-slate-900/70">
        <p className="text-sm">V매트릭스 데이터가 없습니다.</p>
      </div>
    )
  }

  const cores = data.character_v_core_equipment
  const remainPoint = data.character_v_matrix_remain_slot_upgrade_point ?? 0

  const groups: Record<string, typeof cores> = { 전체: cores }
  for (const core of cores) {
    const typeName = core.v_core_type ?? '기타'
    if (!groups[typeName]) groups[typeName] = []
    groups[typeName].push(core)
  }

  const groupKeys = Object.keys(groups)
  // 전체 보기는 코어 종류별 묶음으로, 종류를 고르면 그 묶음만
  const sections = (
    activeGroup === '전체' ? groupKeys.filter((key) => key !== '전체') : [activeGroup]
  )
    .filter((key) => groups[key])
    .map((key) => ({ typeName: key, cores: groups[key] }))

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 dark:border-gray-700">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">V매트릭스</h2>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            남은 강화 포인트 {remainPoint.toLocaleString()}
          </span>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1 dark:bg-gray-900/60">
          {groupKeys.map((key) => {
            const isActive = key === activeGroup
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveGroup(key)}
                className={`whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-medium transition ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-gray-700 dark:text-white'
                    : 'text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                }`}
              >
                {key}
                <span className="ml-1 text-xs text-gray-400">{groups[key].length}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-4 p-5">
        {sections.map(({ typeName, cores: sectionCores }) => {
          const style = getStyle(typeName)
          return (
            <section key={typeName}>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                {typeName}
                <span className="font-normal text-gray-400">{sectionCores.length}</span>
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {sectionCores.map((core, index) => {
                  const maxLevel = getMaxLevel(typeName)
                  const isMax = maxLevel !== null && core.v_core_level >= maxLevel
                  const progress = maxLevel
                    ? Math.min((core.v_core_level / maxLevel) * 100, 100)
                    : 0
                  const skillNames = parseSkillNames(core.v_core_name ?? '')
                  const mappedSkillNames = getMappedSkillNames(characterClass, core.v_core_name)
                  const primarySkill = mappedSkillNames[0] ?? skillNames[0]
                  const detail = primarySkill
                    ? buildSkillAliases(primarySkill)
                        .map((alias) => skillDetailMap.get(alias))
                        .find(Boolean)
                    : undefined

                  return (
                    <article
                      key={`${core.slot_id}-${core.v_core_name}-${index}`}
                      className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/70 px-3 py-2 dark:border-gray-700/70 dark:bg-gray-900/40"
                    >
                      <SkillIcon
                        src={detail?.icon}
                        alt={core.v_core_name ?? ''}
                        typeName={typeName}
                        description={detail?.description}
                        effect={detail?.effect}
                        refreshKey={iconRefreshKey}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-slate-800 dark:text-gray-100">
                          {skillNames[0] ?? core.v_core_name}
                        </p>
                        {skillNames.length > 1 ? (
                          <p className="truncate text-[11px] text-gray-400 dark:text-gray-500">
                            {skillNames.slice(1).join(', ')}
                          </p>
                        ) : null}
                        {maxLevel !== null && !isMax ? (
                          <div className="mt-1 h-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                            <div
                              className={`h-full rounded-full ${style.dot}`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        ) : null}
                      </div>
                      {maxLevel !== null ? (
                        <span
                          className={`shrink-0 text-xs font-bold tabular-nums ${
                            isMax ? 'text-amber-500 dark:text-amber-400' : style.level
                          }`}
                        >
                          {isMax ? core.v_core_level : `${core.v_core_level} / ${maxLevel}`}
                        </span>
                      ) : null}
                    </article>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
