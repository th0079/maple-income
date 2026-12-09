import type { SetEffect } from '@shared/types'

/** 합산한 세트 효과 스탯 한 줄 (예: 공격력 +135, 보스 몬스터 데미지 +40%) */
export interface SetEffectStat {
  label: string
  value: number
  percent: boolean
}

export interface SetEffectTotal {
  stats: SetEffectStat[]
  /** 수치가 아닌 효과 (예: [블루밍 플로라 Lv.1] 스킬 사용 가능) */
  others: string[]
}

/** 게임 스탯 창 순서. 목록에 없는 스탯은 뒤에 처음 나온 순서대로 */
const STAT_ORDER = [
  '올스탯',
  'STR',
  'DEX',
  'INT',
  'LUK',
  '최대 HP',
  '최대 MP',
  '공격력',
  '마력',
  '데미지',
  '보스 몬스터 데미지',
  '몬스터 방어율 무시',
  '크리티컬 확률',
  '크리티컬 데미지',
  '방어력',
  '이동속도',
  '점프력'
]

const OPTION_PATTERN = /^(.+?)\s*\+\s*(\d+(?:\.\d+)?)(%?)$/

/** 지금 착용 수로 적용 중인 단계 (set_effect_info는 단계마다 늘어나는 몫만 따로 온다) */
export function appliedSetTiers(set: SetEffect): SetEffect['set_effect_info'] {
  return set.set_effect_info.filter((tier) => tier.set_count <= set.total_set_count)
}

/** 세트들의 적용 중인 단계를 모두 더한다 (방어율 무시도 곱연산 없이 단순 합 — 사용자 지정) */
export function sumSetEffects(sets: readonly SetEffect[]): SetEffectTotal {
  const stats = new Map<string, SetEffectStat>()
  const others: string[] = []
  for (const set of sets) {
    for (const tier of appliedSetTiers(set)) {
      for (const raw of tier.set_option.split(',')) {
        const option = raw.trim()
        if (!option) continue
        const match = OPTION_PATTERN.exec(option)
        if (!match) {
          if (!others.includes(option)) others.push(option)
          continue
        }
        const label = match[1].replace(/\s+/g, ' ')
        const value = Number(match[2])
        const percent = match[3] === '%'
        const key = `${label}|${percent ? '%' : ''}`
        const prev = stats.get(key)
        if (prev) prev.value += value
        else stats.set(key, { label, value, percent })
      }
    }
  }
  const rank = (label: string): number => {
    const index = STAT_ORDER.indexOf(label)
    return index < 0 ? STAT_ORDER.length : index
  }
  // 같은 스탯이면 고정값을 % 앞에 둔다 (최대 HP +250, 최대 HP +5%)
  const sorted = [...stats.values()].sort(
    (a, b) => rank(a.label) - rank(b.label) || Number(a.percent) - Number(b.percent)
  )
  return { stats: sorted, others }
}

/** +135 · +40% (%는 소수 둘째 자리까지) */
export function formatSetEffectValue(stat: SetEffectStat): string {
  return stat.percent
    ? `+${Math.round(stat.value * 100) / 100}%`
    : `+${stat.value.toLocaleString()}`
}

/** 공격력 +135 */
export function formatSetEffectStat(stat: SetEffectStat): string {
  return `${stat.label} ${formatSetEffectValue(stat)}`
}
