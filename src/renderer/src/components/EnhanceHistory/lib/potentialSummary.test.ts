import { describe, expect, it } from 'vitest'
import type { CubeHistoryItem, PotentialHistoryItem, PotentialOption } from '@shared/types'
import { buildPotentialSummary } from './potentialSummary'
import { toSoulPotentialListItem } from './potential'

function options(grade: string): PotentialOption[] {
  return [{ value: 'STR : +12%', grade }]
}

function cube(
  overrides: Partial<CubeHistoryItem> & { before?: string; after?: string }
): CubeHistoryItem {
  const { before = '에픽', after = '에픽', ...rest } = overrides
  return {
    id: Math.random().toString(),
    character_name: '가',
    date_create: '2026-11-01T10:00:00+09:00',
    cube_type: '수상한 큐브',
    item_upgrade_result: '',
    miracle_time_flag: '',
    item_equipment_part: '모자',
    item_level: 200,
    target_item: '아케인셰이드 모자',
    potential_option_grade: after,
    additional_potential_option_grade: '',
    upgrade_guarantee: false,
    upgrade_guarantee_count: 0,
    before_potential_option: options(before),
    before_additional_potential_option: [],
    after_potential_option: options(after),
    after_additional_potential_option: [],
    ...rest
  }
}

describe('잠재능력·큐브 아이템별 묶음', () => {
  it('캐릭터·아이템마다 묶어 첫 등급 → 마지막 등급, 등급 상승·천장 횟수, 큐브별 횟수를 센다', () => {
    const summary = buildPotentialSummary([
      cube({ date_create: '2026-11-01T12:00:00+09:00', before: '에픽', after: '유니크' }),
      cube({
        date_create: '2026-11-01T11:00:00+09:00',
        cube_type: '장인의 큐브',
        before: '에픽',
        after: '에픽'
      }),
      cube({
        date_create: '2026-11-02T10:00:00+09:00',
        before: '유니크',
        after: '유니크',
        upgrade_guarantee: true
      }),
      cube({ character_name: '나', before: '레어', after: '레어' })
    ])

    expect(summary).toHaveLength(2)
    const [first] = summary
    expect(first.characterName).toBe('가')
    expect(first.count).toBe(3)
    expect(first.main).toEqual({
      startGrade: '에픽',
      finalGrade: '유니크',
      resetCount: 3,
      gradeUpCount: 1,
      finalOptions: [{ value: 'STR : +12%', grade: '유니크' }]
    })
    expect(first.additional).toBeNull()
    expect(first.guaranteeCount).toBe(1)
    expect(first.typeCounts).toEqual([
      { label: '수상한 큐브', count: 2 },
      { label: '장인의 큐브', count: 1 }
    ])
    expect(first.startDate).toBe('2026-11-01T11:00:00+09:00')
    expect(first.endDate).toBe('2026-11-02T10:00:00+09:00')
    // 200레벨 감정 비용 20 × 200² = 80만 메소씩
    expect(first.totalCost).toBe(3 * 800_000)
  })

  it('에디셔널 재설정은 에디셔널 구역 등급만 바꾸고, 옵션이 없으면 등급 칸으로 마지막 등급을 정한다', () => {
    const base = {
      id: 'p',
      character_name: '가',
      date_create: '2026-11-01T10:00:00+09:00',
      item_upgrade_result: '',
      miracle_time_flag: '',
      item_equipment_part: '장갑',
      item_level: 200,
      target_item: '장갑',
      potential_option_grade: '레전드리',
      upgrade_guarantee: false,
      upgrade_guarantee_count: 0,
      before_potential_option: options('레전드리'),
      after_potential_option: options('레전드리')
    }
    const summary = buildPotentialSummary([
      {
        ...base,
        potential_type: '에디셔널 잠재능력 재설정',
        additional_potential_option_grade: '유니크',
        before_additional_potential_option: options('에픽'),
        after_additional_potential_option: []
      } satisfies PotentialHistoryItem
    ])

    expect(summary[0].main).toBeNull()
    expect(summary[0].additional).toEqual({
      startGrade: '에픽',
      finalGrade: '유니크',
      resetCount: 1,
      gradeUpCount: 1,
      finalOptions: []
    })
    // 200레벨 에디셔널 에픽 재설정 비용
    expect(summary[0].totalCost).toBe(30_800_000)
  })

  it('소울 잠재능력은 잠재 구역으로 묶고 재설정 전 등급 비용을 더한다', () => {
    const summary = buildPotentialSummary([
      toSoulPotentialListItem({
        id: 's',
        character_name: '가',
        date_create: '2026-11-01T10:00:00+09:00',
        item_upgrade_result: '',
        soul_potential_amplified_grade: 0,
        target_item: '무기',
        soul_potential_grade: '유니크',
        upgrade_guarantee: false,
        upgrade_guarantee_count: 0,
        before_soul_potential_option: options('에픽'),
        after_soul_potential_option: options('유니크')
      })
    ])

    expect(summary[0].main?.gradeUpCount).toBe(1)
    expect(summary[0].additional).toBeNull()
    expect(summary[0].totalCost).toBe(40_000_000)
  })

  it('등록한 큐브 가격을 아이템별 감정 비용 합계에 더한다', () => {
    const summary = buildPotentialSummary(
      [
        cube({ cube_type: '블랙 큐브' }),
        cube({ cube_type: '블랙 큐브' }),
        cube({ cube_type: '카르마 블랙 큐브' })
      ],
      { '블랙 큐브': 30_000_000 }
    )
    // 200제 감정 비용 80만 × 3 + 블랙 큐브 3천만 × 2 (카르마 블랙 큐브는 미등록 0)
    expect(summary[0].totalCost).toBe(3 * 800_000 + 2 * 30_000_000)
  })
})
