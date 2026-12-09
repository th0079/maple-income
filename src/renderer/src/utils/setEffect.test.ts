import { describe, expect, it } from 'vitest'
import type { SetEffect } from '@shared/types'
import { formatSetEffectStat, formatSetEffectValue, sumSetEffects } from './setEffect'

function set(name: string, count: number, tiers: Array<[number, string]>): SetEffect {
  return {
    set_name: name,
    total_set_count: count,
    set_effect_info: tiers.map(([set_count, set_option]) => ({ set_count, set_option }))
  }
}

// 2026-11-02 실제 응답에서 옮긴 문구 (공백 두 칸 그대로)
const ABSOLAB = set('앱솔랩스 세트(전사)', 5, [
  [2, '최대 HP  +1500, 최대 MP  +1500, 공격력  +20, 마력  +20, 보스 몬스터 데미지 +10%'],
  [3, '올스탯  +30, 공격력  +20, 마력  +20, 보스 몬스터 데미지 +10%'],
  [4, '공격력  +25, 마력  +25, 방어력  +200, 몬스터 방어율 무시 +10%'],
  [5, '공격력  +30, 마력  +30, 보스 몬스터 데미지 +10%']
])
const BOSS_ACCESSORY = set('보스 장신구 세트', 3, [
  [3, '올스탯  +10, 최대 HP  +5%, 최대 MP  +5%, 공격력  +5, 마력  +5']
])
const FLORA = set('쁘띠 플로라 세트', 1, [[1, '[블루밍 플로라 Lv.1] 스킬 사용 가능']])

describe('세트 효과 합산', () => {
  it('한 세트의 적용 중인 단계를 모두 더한다', () => {
    const { stats, others } = sumSetEffects([ABSOLAB])
    expect(stats.map(formatSetEffectStat)).toEqual([
      '올스탯 +30',
      '최대 HP +1,500',
      '최대 MP +1,500',
      '공격력 +95',
      '마력 +95',
      '보스 몬스터 데미지 +30%',
      '몬스터 방어율 무시 +10%',
      '방어력 +200'
    ])
    expect(others).toEqual([])
  })

  it('여러 세트를 더하고, 같은 스탯은 고정값을 % 앞에 둔다', () => {
    const { stats } = sumSetEffects([ABSOLAB, BOSS_ACCESSORY])
    const labels = stats.map(formatSetEffectStat)
    expect(labels).toContain('올스탯 +40')
    expect(labels).toContain('공격력 +100')
    expect(labels.indexOf('최대 HP +1,500')).toBe(labels.indexOf('최대 HP +5%') - 1)
  })

  it('몬스터 방어율 무시도 단순 합으로 더한다', () => {
    const ied = set('칠흑의 보스 세트', 3, [
      [2, '몬스터 방어율 무시 +10%'],
      [3, '몬스터 방어율 무시 +10%']
    ])
    const stat = sumSetEffects([ied, ABSOLAB]).stats.find(
      (item) => item.label === '몬스터 방어율 무시'
    )
    expect(stat && formatSetEffectValue(stat)).toBe('+30%')
  })

  it('착용 수보다 높은 단계는 넣지 않고, 수치가 아닌 효과는 따로 모은다', () => {
    const partial = set('칠요 세트', 1, [[2, '몬스터 방어율 무시 +10%']])
    const { stats, others } = sumSetEffects([partial, FLORA, FLORA])
    expect(stats).toEqual([])
    expect(others).toEqual(['[블루밍 플로라 Lv.1] 스킬 사용 가능'])
  })
})
