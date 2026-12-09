/**
 * 전투력 구간 색 (캐릭터 스펙 > 스탯 개요의 전투력 큰 글자). 프로필 카드는 테마와 상관없이 늘 어두운 바탕이라
 * 어두운 바탕에서 잘 보이는 밝은 색을 쓴다. 높은 구간부터 적어 처음 맞는 구간을 고른다
 */
export interface CombatPowerTier {
  /** 이 구간의 최소 전투력 */
  min: number
  /** 툴팁에 쓰는 구간 이름 (예: 3억 이상) */
  label: string
  /** 전투력 글자 색 클래스 */
  className: string
}

const EOK = 100_000_000

export const COMBAT_POWER_TIERS: readonly CombatPowerTier[] = [
  {
    min: 20 * EOK,
    label: '20억 이상',
    className:
      'bg-gradient-to-r from-amber-200 via-yellow-300 to-orange-300 bg-clip-text text-transparent'
  },
  { min: 15 * EOK, label: '15억 이상', className: 'text-orange-300' },
  { min: 10 * EOK, label: '10억 이상', className: 'text-rose-300' },
  { min: 7 * EOK, label: '7억 이상', className: 'text-fuchsia-300' },
  { min: 5 * EOK, label: '5억 이상', className: 'text-violet-300' },
  { min: 3 * EOK, label: '3억 이상', className: 'text-indigo-300' },
  { min: 2 * EOK, label: '2억 이상', className: 'text-blue-300' },
  { min: 1.5 * EOK, label: '1억 5천 이상', className: 'text-sky-300' },
  { min: 1 * EOK, label: '1억 이상', className: 'text-teal-300' },
  { min: 0.5 * EOK, label: '5천만 이상', className: 'text-emerald-300' },
  { min: 0, label: '5천만 미만', className: 'text-slate-100' }
]

export function combatPowerTier(combatPower: number): CombatPowerTier {
  const value = Number.isFinite(combatPower) ? combatPower : 0
  return (
    COMBAT_POWER_TIERS.find((tier) => value >= tier.min) ??
    COMBAT_POWER_TIERS[COMBAT_POWER_TIERS.length - 1]
  )
}
