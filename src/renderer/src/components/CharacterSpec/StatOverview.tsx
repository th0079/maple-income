import React from 'react'
import CharacterImage from '../Common/CharacterImage'
import type {
  Character,
  CharacterBasicResponse,
  CharacterPopularityResponse,
  CharacterStatResponse,
  OtherStatResponse,
  OverallRankingResponse,
  UnionArtifactResponse,
  UnionResponse
} from '@shared/types'
import {
  getCharacterBackgroundImageUrl,
  getCharacterBackgroundStyle
} from '../../utils/characterBackground'
import WorldIcon from '../Common/WorldIcon'
import { combatPowerTier } from '../../utils/combatPowerTier'
import { COOLDOWN_SKIP_STAT, restoreCooldownSkipDecimal } from '../../utils/cooldownSkipStat'
import { toOtherStatGroups } from '../../utils/otherStat'

interface Props {
  data: CharacterStatResponse | null
  basic: CharacterBasicResponse | null
  popularity: CharacterPopularityResponse | null
  overallRanking: OverallRankingResponse | null
  worldRanking: OverallRankingResponse | null
  classRanking: OverallRankingResponse | null
  worldClassRanking: OverallRankingResponse | null
  character: Character | null
  union?: UnionResponse | null
  unionArtifact?: UnionArtifactResponse | null
  otherStat?: OtherStatResponse | null
}

/** 맨 위에 크게 보여 주는 핵심 지표 (스탯공격력은 최소~최대로 따로 그린다) */
const HIGHLIGHT_KEYS = [
  '보스 몬스터 데미지',
  '방어율 무시',
  '최종 데미지',
  '크리티컬 데미지'
] as const

/** 아래 목록 카드 (게임 능력치 창처럼 이름 ─ 값 한 줄씩). sections로 카드 안을 나눈다 */
const STAT_COLUMNS: readonly {
  label: string
  dot: string
  sections: readonly (readonly string[])[]
}[] = [
  {
    label: '공격',
    dot: 'bg-blue-500',
    sections: [
      ['데미지', '일반 몬스터 데미지', '크리티컬 확률', '상태이상 추가 데미지', '속성 내성 무시'],
      ['공격력', '마력', '공격 속도', '무기 숙련도']
    ]
  },
  {
    label: '능력치 · 포스',
    dot: 'bg-purple-500',
    sections: [
      ['STR', 'DEX', 'INT', 'LUK', 'HP', 'MP', '최대 HP', '최대 MP'],
      ['스타포스', '아케인포스', '어센틱포스']
    ]
  },
  {
    label: '유틸리티',
    dot: 'bg-teal-500',
    sections: [
      [
        '버프 지속시간',
        '재사용 대기시간 감소 (초)',
        '재사용 대기시간 감소 (%)',
        '재사용 대기시간 미적용',
        '소환수 지속시간 증가'
      ],
      [
        '아이템 드롭률',
        '메소 획득량',
        '경험치 획득량',
        '추가 경험치%',
        '추가 경험치 획득',
        '추가 경험치 획득량'
      ],
      ['방어력', '스탠스', '상태이상 내성', '속성 내성', '무적시간', '이동속도', '점프력']
    ]
  }
]

const PERCENT_KEYS = new Set([
  '데미지',
  '보스 몬스터 데미지',
  '일반 몬스터 데미지',
  '방어율 무시',
  '최종 데미지',
  '크리티컬 확률',
  '크리티컬 데미지',
  '버프 지속시간',
  '재사용 대기시간 감소 (%)',
  '아이템 드롭률',
  '메소 획득량',
  '경험치 획득량',
  '추가 경험치%',
  '추가 경험치 획득',
  '추가 경험치 획득량',
  '스탠스',
  '속성 내성',
  '상태이상 내성',
  '상태이상 추가 데미지',
  '속성 내성 무시',
  '무기 숙련도',
  '재사용 대기시간 미적용',
  '소환수 지속시간 증가'
])

function formatStatValue(name: string, value: string): string {
  const strVal = String(value ?? '')
  const n = Number(strVal.replace(/,/g, ''))
  if (Number.isNaN(n)) return strVal
  // 소수점이 붙어 온 값(132.00)은 둘째 자리까지, 정수로 온 값은 정수 그대로
  const digits = strVal.includes('.') ? 2 : 0
  const text = n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })
  if (PERCENT_KEYS.has(name) || name.includes('%')) return `${text}%`
  if (name === '재사용 대기시간 감소 (초)') return `${text}초`
  if (name === '공격 속도') return `${text}단계`
  return text
}

/** 0이거나 없는 값은 목록에서 뺀다 */
function hasStatValue(value: string | undefined): value is string {
  if (value === undefined || value === '') return false
  const n = Number(String(value).replace(/,/g, ''))
  return Number.isNaN(n) || n !== 0
}

/** 기타 능력치 영향 요소 (마스터라벨 플러스 등). 효과가 없으면 그리지 않는다 */
function OtherStatCard({ data }: { data: OtherStatResponse | null }): React.JSX.Element | null {
  const groups = toOtherStatGroups(data)
  if (groups.length === 0) return null
  return (
    <div
      data-other-stat
      className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        기타 능력치
      </p>
      {groups.map((group, index) => (
        <div
          key={`${index}-${group.title}`}
          className={index > 0 ? 'mt-1.5 border-t border-gray-100 pt-1.5 dark:border-gray-700' : ''}
        >
          <p className="py-[3px] text-xs font-semibold text-slate-600 dark:text-slate-300">
            {group.title}
          </p>
          {/* 두 열 사이 간격 = 카드 사이 간격 + 양쪽 안쪽 여백 (위 공격·능력치 카드의 줄과 맞춘다) */}
          <dl className="grid grid-cols-2 gap-x-11">
            {group.stats.map((stat, statIndex) => {
              const value = formatStatValue(stat.name, stat.value)
              return (
                <div
                  key={`${statIndex}-${stat.name}`}
                  className="flex items-baseline justify-between gap-3 py-[3px]"
                >
                  <dt className="truncate text-[13px] text-gray-500 dark:text-gray-400">
                    {stat.name}
                  </dt>
                  <dd className="shrink-0 text-[13px] font-semibold text-slate-800 tabular-nums dark:text-gray-100">
                    {/^[+-]/.test(value) ? value : `+${value}`}
                  </dd>
                </div>
              )
            })}
          </dl>
        </div>
      ))}
    </div>
  )
}

/** 스탯공격력처럼 큰 수를 억·만 단위로 (만 아래는 버림): 1억 3,597만 */
function formatEokMan(value: number): string {
  if (value >= 100_000_000) {
    const uk = Math.floor(value / 100_000_000)
    const man = Math.floor((value % 100_000_000) / 10_000)
    return man > 0 ? `${uk}억 ${man.toLocaleString()}만` : `${uk}억`
  }
  if (value >= 10_000) return `${Math.floor(value / 10_000).toLocaleString()}만`
  return value.toLocaleString()
}

function formatCombatPowerCompact(cpNum: number): string {
  if (cpNum >= 100_000_000) {
    const uk = Math.floor(cpNum / 100_000_000)
    const man = Math.floor((cpNum % 100_000_000) / 10_000)
    const rest = cpNum % 10_000
    if (man > 0 && rest > 0) return `${uk}억 ${man.toLocaleString()}만 ${rest.toLocaleString()}`
    if (man > 0) return `${uk}억 ${man.toLocaleString()}만`
    return `${uk}억`
  }
  if (cpNum >= 10_000) {
    const man = Math.floor(cpNum / 10_000)
    const rest = cpNum % 10_000
    if (rest > 0) return `${man.toLocaleString()}만 ${rest.toLocaleString()}`
    return `${man.toLocaleString()}만`
  }
  return cpNum.toLocaleString()
}

function formatRanking(value?: number | null): string {
  if (value == null || typeof value !== 'number' || value <= 0 || Number.isNaN(value)) return '-'
  return `${value.toLocaleString()}위`
}

function formatPopularity(value?: number | null): string {
  if (value == null || typeof value !== 'number' || Number.isNaN(value)) return '-'
  return value.toLocaleString()
}

function formatLevelPercent(value?: string | number | null): string {
  const numeric = typeof value === 'number' ? value : Number(value ?? NaN)
  if (Number.isNaN(numeric)) return '-'
  return `${numeric.toFixed(3)}%`
}

export default function StatOverview({
  data,
  basic,
  popularity,
  overallRanking,
  worldRanking,
  classRanking,
  worldClassRanking,
  character,
  union,
  unionArtifact,
  otherStat
}: Props): React.JSX.Element {
  if (!data) {
    return (
      <div className="rounded-2xl bg-white p-8 text-center text-gray-400 dark:bg-gray-800">
        <p className="text-sm">스탯 데이터를 불러오지 못했습니다.</p>
      </div>
    )
  }

  const isChallengers = character?.worldName?.includes('챌린저스') ?? false
  const statMap = new Map((data.final_stat ?? []).map((stat) => [stat.stat_name, stat.stat_value]))
  const cooldownSkip = statMap.get(COOLDOWN_SKIP_STAT)
  if (cooldownSkip != null) {
    statMap.set(COOLDOWN_SKIP_STAT, restoreCooldownSkipDecimal(cooldownSkip, unionArtifact))
  }
  const combatPower = statMap.get('전투력') ?? '0'
  const cpNum = Number(String(combatPower).replace(/,/g, ''))
  const className = basic?.character_class ?? data.character_class ?? character?.className ?? null
  const backgroundUrl = getCharacterBackgroundImageUrl(className)
  const overallEntry = overallRanking?.ranking?.[0]
  const worldEntry = worldRanking?.ranking?.[0]
  const classEntry = classRanking?.ranking?.[0]
  const worldClassEntry = worldClassRanking?.ranking?.[0]
  const guildName = basic?.character_guild_name ?? character?.guildName ?? '-'
  const levelValue =
    basic?.character_level != null
      ? `Lv.${Number(basic.character_level).toLocaleString()}`
      : character?.level != null
        ? `Lv.${Number(character.level).toLocaleString()}`
        : '-'
  const levelPercent = formatLevelPercent(basic?.character_exp_rate)
  const cpTier = combatPowerTier(cpNum)
  const minStatAttack = Number(String(statMap.get('최소 스탯공격력') ?? '0').replace(/,/g, '')) || 0
  const maxStatAttack = Number(String(statMap.get('최대 스탯공격력') ?? '0').replace(/,/g, '')) || 0
  const renderStatColumn = (column: (typeof STAT_COLUMNS)[number]): React.JSX.Element | null => {
    const sections = column.sections
      .map((keys) =>
        keys
          .map((key) => ({ name: key, value: statMap.get(key) }))
          .filter((item): item is { name: string; value: string } => hasStatValue(item.value))
      )
      .filter((items) => items.length > 0)
    if (sections.length === 0) return null
    return (
      <div
        key={column.label}
        className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-800"
      >
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
          <span className={`h-1.5 w-1.5 rounded-full ${column.dot}`} />
          {column.label}
        </p>
        {sections.map((items, index) => (
          <dl
            key={index}
            className={
              index > 0 ? 'mt-1.5 border-t border-gray-100 pt-1.5 dark:border-gray-700' : ''
            }
          >
            {items.map((item) => (
              <div key={item.name} className="flex items-baseline justify-between gap-3 py-[3px]">
                <dt className="truncate text-[13px] text-gray-500 dark:text-gray-400">
                  {item.name}
                </dt>
                <dd className="shrink-0 text-[13px] font-semibold text-slate-800 tabular-nums dark:text-gray-100">
                  {formatStatValue(item.name, item.value)}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 캐릭터 머리 카드: 배경 그림 위 흰 글자라 늘 어둡게 — 테마 강조색(blue 계열)을 깊고 선명하게 만든 바탕
          (--card-base)과 빛(--card-glow)이라 테마마다 그 테마 색을 띤다. 회색을 섞으면 탁해진다 */}
      <div className="relative overflow-hidden rounded-[28px] border border-blue-400/20 bg-(--card-base) px-7 py-5 [--card-base:oklch(from_var(--color-blue-950)_0.25_min(c*1.2,0.072)_h)] [--card-glow:oklch(from_var(--color-blue-600)_0.48_min(c*1.1,0.145)_h)]">
        {/* 캐릭터 뒤의 빛: 어두운 옷·머리의 캐릭터도 윤곽이 보이게 한다 */}
        <div className="pointer-events-none absolute inset-y-0 right-0 z-0 w-[55%] overflow-hidden bg-[radial-gradient(ellipse_at_78%_40%,_var(--card-glow),_transparent_72%)]">
          {backgroundUrl && (
            <img
              src={backgroundUrl}
              alt=""
              className="absolute w-auto max-w-none"
              style={getCharacterBackgroundStyle(className)}
            />
          )}
        </div>
        {/* 캐릭터 덮개: 왼쪽은 배경에 묻히고, 전투력 숫자 뒤는 어둡게 */}
        <div className="absolute inset-y-0 right-0 z-0 w-[55%] bg-[radial-gradient(ellipse_48%_46%_at_40%_80%,_color-mix(in_oklab,_var(--card-base)_88%,_transparent)_0%,_color-mix(in_oklab,_var(--card-base)_74%,_transparent)_50%,_transparent_100%),linear-gradient(to_right,_var(--card-base)_0%,_color-mix(in_oklab,_var(--card-base)_80%,_transparent)_26%,_color-mix(in_oklab,_var(--card-base)_26%,_transparent)_54%,_transparent_72%)]" />

        <div className="relative z-10 ml-3 flex min-h-[104px] items-start gap-5">
          <div className="flex w-[72px] shrink-0 items-start justify-center pt-1">
            {character?.avatarUrl ? (
              <CharacterImage
                src={character.avatarUrl}
                look={character.zeroLook}
                alt={character.name ?? ''}
                className="h-20 w-20 scale-[3.3] object-contain drop-shadow-[0_12px_22px_rgba(0,0,0,0.34)]"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center text-3xl text-white/70">
                ?
              </div>
            )}
          </div>

          <div className="min-w-0 max-w-[80%] flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {character?.worldName ? (
                <span className="flex items-center gap-1.5 rounded-lg border border-blue-300/30 bg-blue-400/15 py-1 pr-2.5 pl-2 text-xs font-semibold text-blue-100">
                  <WorldIcon worldName={character.worldName} size={14} />
                  {character.worldName}
                </span>
              ) : null}
              {className ? (
                <span className="rounded-lg border border-blue-300/30 bg-blue-400/15 px-2.5 py-1 text-xs font-semibold text-blue-100">
                  {className}
                </span>
              ) : null}
            </div>

            <p className="mt-3 text-[22px] font-semibold tracking-tight text-white">
              {character?.name ?? '-'}
            </p>
            <p className="mt-1 text-[12px] text-white/42">
              길드 <span className="font-semibold text-white/78">{guildName}</span>
              <span className="px-1.5 text-white/24">·</span>
              인기도{' '}
              <span className="font-semibold text-white/78">
                {formatPopularity(
                  popularity?.popularity ?? overallEntry?.character_popularity ?? null
                )}
              </span>
            </p>

            <div className="-ml-[98px] mt-4 flex flex-nowrap items-start gap-0">
              {[
                { label: '레벨', value: levelValue, subValue: levelPercent },
                {
                  label: '유니온',
                  value: isChallengers
                    ? '미적용'
                    : union?.union_level != null
                      ? `Lv.${Number(union.union_level).toLocaleString()}`
                      : '-',
                  subValue: isChallengers ? '챌린저스 월드' : null
                },
                {
                  label: '종합랭킹(레벨)',
                  value: isChallengers ? '미적용' : formatRanking(overallEntry?.ranking),
                  subValue: isChallengers
                    ? '챌린저스 월드'
                    : worldEntry?.ranking
                      ? `월드 ${formatRanking(worldEntry.ranking)}`
                      : null
                },
                {
                  label: '직업랭킹(레벨)',
                  value: isChallengers ? '미적용' : formatRanking(classEntry?.ranking),
                  subValue: isChallengers
                    ? '챌린저스 월드'
                    : worldClassEntry?.ranking
                      ? `월드 ${formatRanking(worldClassEntry.ranking)}`
                      : null
                }
              ].map((item, index) => (
                <div
                  key={item.label}
                  className={`relative min-h-[74px] min-w-[92px] shrink-0 px-4 ${index === 0 ? 'pl-3' : ''}`}
                >
                  {index > 0 ? (
                    <span className="absolute left-0 top-1/2 h-[56px] -translate-y-1/2 border-l border-white/10" />
                  ) : null}
                  <p className="text-[11px] font-medium text-white/36">{item.label}</p>
                  <p className="mt-0.5 whitespace-nowrap text-[14px] font-semibold text-white/92">
                    {item.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/30">{item.subValue ?? ' '}</p>
                </div>
              ))}
              {/* 전투력: 줄 맨 오른쪽에 크게 강조 (억·만 단위 + 전체 숫자) */}
              <div
                data-spec-combat-power
                data-tier={cpTier.label}
                title={cpTier.label}
                className="relative min-h-[74px] shrink-0 pl-5"
              >
                <span className="absolute left-0 top-1/2 h-[56px] -translate-y-1/2 border-l border-white/10" />
                <p className="text-[11px] font-medium text-white/45">전투력</p>
                {/* 구간마다 색이 다르다 (utils/combatPowerTier) — 글자 색으로 은은한 빛을 낸다 */}
                <p
                  className={`mt-0.5 whitespace-nowrap text-[26px] leading-tight font-bold tracking-tight tabular-nums drop-shadow-[0_0_10px_currentColor] ${cpTier.className}`}
                >
                  {cpNum > 0 ? formatCombatPowerCompact(cpNum) : '-'}
                </p>
                <p className="mt-0.5 text-[11px] text-white/40 tabular-nums">
                  {cpNum > 0 ? cpNum.toLocaleString() : ' '}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 핵심 지표: 스탯공격력(최소~최대)과 보스·방무·최종·크뎀 */}
      <div className="grid grid-cols-6 gap-3">
        <div className="col-span-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500">스탯공격력</p>
          <p className="mt-1 text-lg font-bold whitespace-nowrap text-slate-800 tabular-nums dark:text-gray-50">
            {formatEokMan(minStatAttack)} ~ {formatEokMan(maxStatAttack)}
          </p>
          <p className="mt-0.5 text-[11px] text-gray-400 tabular-nums dark:text-gray-500">
            {minStatAttack.toLocaleString()} ~ {maxStatAttack.toLocaleString()}
          </p>
        </div>
        {HIGHLIGHT_KEYS.map((key) => (
          <div
            key={key}
            className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm dark:border-gray-700 dark:bg-gray-800"
          >
            <p className="truncate text-[11px] font-medium text-gray-400 dark:text-gray-500">
              {key}
            </p>
            <p className="mt-1 text-lg font-bold text-slate-800 tabular-nums dark:text-gray-50">
              {hasStatValue(statMap.get(key)) ? formatStatValue(key, statMap.get(key)!) : '-'}
            </p>
          </div>
        ))}
      </div>

      {/* 나머지 능력치: 이름 ─ 값 목록 세 장. 기타 능력치는 가장 긴 유틸리티 카드 왼쪽 아래 빈자리에 */}
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2 flex flex-col gap-3">
          <div className="grid flex-1 grid-cols-2 gap-3">
            {STAT_COLUMNS.slice(0, 2).map(renderStatColumn)}
          </div>
          <OtherStatCard data={otherStat ?? null} />
        </div>
        {STAT_COLUMNS.slice(2).map(renderStatColumn)}
      </div>

      {(data.remain_ap ?? 0) > 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-800/40 dark:bg-amber-950/30">
          <span>⚠️</span>
          <p className="text-sm text-amber-700 dark:text-amber-300">
            미사용 AP <strong>{data.remain_ap}</strong> 포인트가 남아 있습니다.
          </p>
        </div>
      ) : null}
    </div>
  )
}
