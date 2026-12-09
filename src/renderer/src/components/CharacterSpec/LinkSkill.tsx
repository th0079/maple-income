import React from 'react'
import type { LinkSkillResponse, LinkSkill as LinkSkillType } from '@shared/types'
import { useCachedSkillIcon } from '../../utils/cachedSkillIcon'
import { linkSkillClass } from '../../utils/linkSkillClass'
import { isEnhancedLinkSkill } from '../../utils/linkSkillLevel'
import {
  LINK_SKILL_PRESET_NOS,
  currentLinkSkills,
  hasLinkSkillPresets,
  linkSkillPreset,
  matchingLinkSkillPresets,
  type LinkSkillPresetNo
} from '../../utils/linkSkillPreset'
import { Badge, FilterTabs } from '../../design-system'

interface Props {
  data: LinkSkillResponse | null
  iconRefreshKey?: number
}

function SkillCard({
  skill,
  isOwned,
  iconRefreshKey = 0
}: {
  skill: LinkSkillType
  isOwned?: boolean
  iconRefreshKey?: number
}): React.JSX.Element {
  const iconUrl = useCachedSkillIcon(skill.skill_icon, { refreshKey: iconRefreshKey })
  const job = linkSkillClass(skill.skill_name)
  const enhanced = isEnhancedLinkSkill(skill)
  const [imgSrc, setImgSrc] = React.useState<string | null>(null)

  React.useEffect(() => {
    setImgSrc(iconUrl ?? skill.skill_icon ?? null)
  }, [iconUrl, skill.skill_icon, iconRefreshKey])

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 ${
        isOwned
          ? 'border-blue-200 bg-blue-50/60 dark:border-blue-700/50 dark:bg-blue-900/15'
          : 'border-gray-100 bg-gray-50/70 dark:border-gray-700/70 dark:bg-gray-900/40'
      }`}
    >
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={skill.skill_name}
          className="w-9 h-9 rounded-lg object-cover shrink-0"
          onError={() => {
            if (imgSrc !== skill.skill_icon && skill.skill_icon) {
              console.warn('[LinkSkill] cached icon failed, falling back to raw icon URL', {
                name: skill.skill_name,
                iconUrl,
                raw: skill.skill_icon
              })
              setImgSrc(skill.skill_icon)
              return
            }

            console.warn('[LinkSkill] icon load failed', {
              name: skill.skill_name,
              imgSrc,
              raw: skill.skill_icon
            })
            setImgSrc(null)
          }}
        />
      ) : (
        <div className="w-9 h-9 rounded-lg bg-gray-200 dark:bg-gray-700 shrink-0" />
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-[13px] font-semibold text-slate-800 dark:text-gray-100">
            {skill.skill_name}
          </p>
          {enhanced ? (
            // 기본 최대 레벨을 넘어 강화한 링크 (예: 3레벨) — 레벨 뱃지에 색
            <span
              data-link-skill-enhanced
              className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] leading-none font-bold text-amber-700 tabular-nums dark:bg-amber-500/20 dark:text-amber-300"
            >
              Lv.{skill.skill_level}
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-gray-400 tabular-nums dark:text-gray-500">
              Lv.{skill.skill_level}
            </span>
          )}
          {job && (
            <Badge variant="soft" tone="slate" size="sm" data-link-skill-class>
              {job}
            </Badge>
          )}
          {isOwned && (
            <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded font-bold">
              내 캐릭터
            </span>
          )}
        </div>
        <p className="text-[11px] text-gray-400 mt-0.5 leading-snug line-clamp-2">
          {skill.skill_effect}
        </p>
      </div>
    </div>
  )
}

type LinkSkillView = 'current' | `${LinkSkillPresetNo}`

export default function LinkSkill({ data, iconRefreshKey = 0 }: Props): React.JSX.Element {
  const [view, setView] = React.useState<LinkSkillView>('current')

  if (!data) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-gray-400 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <p className="text-sm">링크 스킬 데이터를 불러오지 못했습니다.</p>
      </div>
    )
  }

  const showPresets = hasLinkSkillPresets(data)
  const { skills, owned } =
    showPresets && view !== 'current'
      ? linkSkillPreset(data, Number(view) as LinkSkillPresetNo)
      : currentLinkSkills(data)
  // 적용 중인 프리셋 번호가 오지 않아, 지금 장착한 링크와 같은 프리셋에 ON을 단다
  const matching = matchingLinkSkillPresets(data)
  const viewOptions = [
    { value: 'current' as const, label: '현재' },
    ...LINK_SKILL_PRESET_NOS.map((no) => ({
      value: `${no}` as const,
      label: (
        <>
          프리셋 {no}
          {matching.includes(no) ? (
            <span className="ml-1 text-[10px] text-emerald-500">ON</span>
          ) : null}
        </>
      )
    }))
  ]

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-3 dark:border-gray-700">
        <div className="flex items-baseline gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">링크 스킬</h2>
          <span className="text-xs text-gray-400 dark:text-gray-500">{skills.length}개</span>
        </div>
        {showPresets && (
          <FilterTabs
            size="sm"
            options={viewOptions}
            value={view}
            onChange={setView}
            aria-label="링크 스킬 프리셋"
          />
        )}
      </div>
      <div className="space-y-2 px-5 py-4">
        {owned && <SkillCard skill={owned} isOwned iconRefreshKey={iconRefreshKey} />}
        {skills.length === 0 && (
          <p className="py-6 text-center text-sm text-gray-400 dark:text-gray-500">
            등록된 링크 스킬이 없습니다.
          </p>
        )}
        {skills.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {skills.map((skill, i) => (
              <SkillCard key={i} skill={skill} iconRefreshKey={iconRefreshKey} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
