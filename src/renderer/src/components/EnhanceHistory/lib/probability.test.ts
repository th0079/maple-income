import '../../../test/fakeWindow'
import { describe, expect, it } from 'vitest'
import type {
  CubeHistoryItem,
  PotentialOption,
  StarforceEventInfo,
  StarforceHistoryItem
} from '@shared/types'
import {
  buildPotentialComparison,
  buildStarforceComparison,
  getStarforceAttemptOdds,
  normalizePotentialTypeName,
  CURRENT_STARFORCE_RATES,
  SHINING_STARFORCE_RATES,
  resolvePotentialMethod,
  summarizePotentialComparison,
  summarizeStarforceComparison
} from './probability'
import { buildPotentialStats, buildStarforceStats } from './stats'
import {
  buildStarforceSummary,
  getAppliedStarforceEvents,
  getStarforceCost,
  getStarforceCostInfo,
  getStarforceEventBadges,
  getStarforceEventDiscountRate,
  isAppliedFlag,
  isShiningStarforceAttempt,
  isStarforceSafeguardApplied
} from './starforce'

function starforce(fields: Partial<StarforceHistoryItem>): StarforceHistoryItem {
  return {
    id: 'sf',
    item_upgrade_result: '실패(유지)',
    before_starforce_count: 17,
    after_starforce_count: 17,
    starcatch_result: '실패/해제',
    superior_item_flag: '슈페리얼 장비 미해당',
    destroy_defence: '파괴 방지 미적용',
    chance_time: '찬스타임 미적용',
    event_field_flag: '파괴 방지 이벤트맵 미적용',
    upgrade_item: '',
    protect_shield: '프로텍트 실드 미적용/소멸되지 않음',
    bonus_stat_upgrade: '',
    character_name: 'c',
    world_name: 'w',
    target_item: 'item',
    // 스타포스 개편(2025.03.20) 이후, 스타캐치 삭제(2026.03.19) 이전
    date_create: '2026-01-10T12:00:00+09:00',
    starforce_event_list: [],
    ...fields
  }
}

const SHINING_DESTROY = {
  success_rate: null as unknown as string,
  destroy_decrease_rate: '30',
  cost_discount_rate: null as unknown as string,
  plus_value: null as unknown as string,
  starforce_event_range: '15,16,17,18,19,20,21',
  recovery_cost_discount_rate: null as unknown as string
}

describe('스타포스 강화 한 건의 실제 확률', () => {
  it('개편 후 17성은 성공 15%·파괴 6.8%', () => {
    const odds = getStarforceAttemptOdds(starforce({}))
    expect(odds?.success).toBeCloseTo(0.15)
    expect(odds?.destroy).toBeCloseTo(0.068)
  })

  it('개편 전(2025.03.20 이전) 강화는 개편 전 확률을 쓴다', () => {
    const odds = getStarforceAttemptOdds(starforce({ date_create: '2025-03-19T10:00:00+09:00' }))
    expect(odds?.success).toBeCloseTo(0.3)
    expect(odds?.destroy).toBeCloseTo(0.021)
  })

  it('스타캐치 성공은 성공 1.05배, 실패·파괴는 비율대로 줄인다', () => {
    const odds = getStarforceAttemptOdds(starforce({ starcatch_result: '성공' }))
    expect(odds?.success).toBeCloseTo(0.1575)
    expect(odds?.destroy).toBeCloseTo((0.068 * (1 - 0.1575)) / 0.85)
  })

  it('파괴 방지는 파괴 0, 파괴 확률 감소 이벤트는 그 구간에서만 30% 줄인다', () => {
    expect(getStarforceAttemptOdds(starforce({ destroy_defence: '파괴 방지 적용' }))?.destroy).toBe(
      0
    )
    const shining = getStarforceAttemptOdds(starforce({ starforce_event_list: [SHINING_DESTROY] }))
    expect(shining?.destroy).toBeCloseTo(0.068 * 0.7)
    const outOfRange = getStarforceAttemptOdds(
      starforce({ before_starforce_count: 22, starforce_event_list: [SHINING_DESTROY] })
    )
    expect(outOfRange?.destroy).toBeCloseTo(0.17)
  })

  it('5/10/15성 100% 이벤트와 찬스 타임은 확정 성공', () => {
    const event = {
      ...SHINING_DESTROY,
      success_rate: '100,100,100',
      destroy_decrease_rate: null as unknown as string,
      starforce_event_range: '5,10,15'
    }
    expect(
      getStarforceAttemptOdds(
        starforce({ before_starforce_count: 15, starforce_event_list: [event] })
      )
    ).toEqual({ success: 1, destroy: 0 })
    expect(
      getStarforceAttemptOdds(
        starforce({ before_starforce_count: 16, starforce_event_list: [event] })
      )?.success
    ).toBeCloseTo(0.3)
    expect(getStarforceAttemptOdds(starforce({ chance_time: '찬스타임 적용' }))).toEqual({
      success: 1,
      destroy: 0
    })
  })
})

describe('스타포스 단계별 비교', () => {
  it('15성 이상 메소 강화만 단계별로 모아 실제·기대 횟수를 센다', () => {
    const stages = buildStarforceComparison([
      starforce({ item_upgrade_result: '성공', after_starforce_count: 18 }),
      starforce({}),
      starforce({ item_upgrade_result: '파괴', after_starforce_count: 12 }),
      starforce({ before_starforce_count: 14, after_starforce_count: 15 }),
      starforce({ upgrade_item: '카르마 스타포스 17성 강화권', after_starforce_count: 17 }),
      starforce({ date_create: '2025-01-01T00:00:00+09:00' })
    ])
    expect(stages).toHaveLength(1)
    expect(stages[0]).toMatchObject({
      fromStar: 17,
      attemptCount: 4,
      successCount: 1,
      destroyCount: 1,
      legacyAttemptCount: 1
    })
    expect(stages[0].expectedSuccessCount).toBeCloseTo(0.15 * 3 + 0.3)
    expect(stages[0].expectedDestroyCount).toBeCloseTo(0.068 * 3 + 0.021)
  })
})

describe('큐브 이름 정리', () => {
  it('파생 큐브의 접두어·괄호를 떼고 같은 종류로 묶는다', () => {
    expect(normalizePotentialTypeName('메멘토 골드 큐브 (200제)')).toBe('골드 큐브')
    expect(resolvePotentialMethod('카르마 명장의 큐브')?.id).toBe('artisan')
    expect(resolvePotentialMethod('이벤트 링 전용 골드 큐브')?.id).toBe('artisan')
    expect(resolvePotentialMethod('메멘토 실버 큐브 (200제)')?.id).toBe('master')
    expect(resolvePotentialMethod('대적자의 화이트 에디셔널 큐브')?.id).toBe('additional-cube')
    expect(resolvePotentialMethod('카르마 수상한 에디셔널 큐브')?.id).toBe('strange-additional')
    expect(resolvePotentialMethod('수상한 큐브')?.id).toBe('strange')
    expect(resolvePotentialMethod('에디셔널 잠재능력 재설정')?.id).toBe('additional-reset')
    expect(resolvePotentialMethod('프라임 큐브')?.id).toBe('black')
    expect(resolvePotentialMethod('카르마 프라임 큐브')?.id).toBe('black')
    expect(resolvePotentialMethod('프라임 에디셔널 큐브')?.id).toBe('additional-cube')
    expect(resolvePotentialMethod('카르마 프라임 에디셔널 큐브')?.id).toBe('additional-cube')
    expect(resolvePotentialMethod('펄스 인핸서')).toBeNull()
  })
})

function options(grade: string): PotentialOption[] {
  return [{ value: 'x', grade }] as PotentialOption[]
}

function cube(
  type: string,
  main: [string, string],
  additional: [string, string] = ['레어', '레어'],
  fields: Partial<CubeHistoryItem> = {}
): CubeHistoryItem {
  return {
    id: `${type}-${Math.random()}`,
    character_name: 'c',
    date_create: '2026-09-01T12:00:00+09:00',
    cube_type: type,
    item_upgrade_result: '',
    miracle_time_flag: '이벤트 적용되지 않음',
    item_equipment_part: '',
    item_level: 200,
    target_item: 'item',
    potential_option_grade: '',
    additional_potential_option_grade: '',
    upgrade_guarantee: false,
    upgrade_guarantee_count: 0,
    before_potential_option: options(main[0]),
    after_potential_option: options(main[1]),
    before_additional_potential_option: options(additional[0]),
    after_additional_potential_option: options(additional[1]),
    ...fields
  }
}

describe('등급 상승 비교', () => {
  const byType = (item: { cube_type?: string }): string => item.cube_type ?? ''

  it('큐브 종류별로 묶고, 에디셔널 큐브는 에디셔널 등급만 본다', () => {
    const result = buildPotentialComparison(
      [
        cube('카르마 블랙 큐브', ['에픽', '유니크']),
        cube('대적자의 블랙 큐브', ['에픽', '에픽']),
        // 에디셔널 큐브: 잠재능력 등급은 그대로여도 잠재능력 시도로 세지 않는다
        cube('카르마 화이트 에디셔널 큐브', ['에픽', '에픽'], ['레어', '에픽'])
      ],
      byType as never
    )
    const black = result.methods.find((method) => method.method.id === 'black')
    expect(black?.typeNames).toEqual(['대적자의 블랙 큐브', '카르마 블랙 큐브'])
    expect(black?.rows.find((row) => row.fromGrade === '에픽')).toMatchObject({
      attemptCount: 2,
      successCount: 1,
      officialRate: 3.5
    })
    const additional = result.methods.find((method) => method.method.id === 'additional-cube')
    expect(additional?.rows.find((row) => row.fromGrade === '레어')).toMatchObject({
      attemptCount: 1,
      successCount: 1,
      officialRate: 4.7619
    })
    expect(additional?.rows.find((row) => row.fromGrade === '에픽')?.attemptCount).toBe(0)
  })

  it('최고 등급 제한으로 올릴 수 없는 등급의 사용은 시도로 세지 않는다', () => {
    const result = buildPotentialComparison(
      [
        cube('수상한 큐브', ['에픽', '에픽']),
        cube('수상한 큐브', ['레어', '레어']),
        cube('프라임 큐브', ['레전드리', '레전드리']),
        cube('프라임 에디셔널 큐브', ['레전드리', '레전드리'], ['레전드리', '레전드리'])
      ],
      byType as never
    )
    expect(result.unknownTypeNames).toEqual([])
    expect(result.methods[0].rows).toEqual([
      { fromGrade: '레어', toGrade: '에픽', attemptCount: 1, successCount: 0, officialRate: 0.9901 }
    ])
  })

  it('미라클 타임·등급 상승 보장·펄스 인핸서는 빼고, 모르는 종류는 따로 알린다', () => {
    const result = buildPotentialComparison(
      [
        cube('블랙 큐브', ['레어', '에픽'], undefined, { miracle_time_flag: '이벤트 적용중' }),
        cube('블랙 큐브', ['레어', '에픽'], undefined, { upgrade_guarantee: true }),
        cube('펄스 인핸서', ['레어', '에픽']),
        cube('신비한 큐브', ['레어', '에픽'])
      ],
      byType as never
    )
    expect(result.excludedCount).toBe(3)
    expect(result.methods).toEqual([])
    expect(result.unknownTypeNames).toEqual(['신비한 큐브'])
  })
})

describe('요약 지표용 기대 대비 합계', () => {
  it('스타포스는 단계가 섞여도 강화마다 확률을 더해 합친다', () => {
    const summary = summarizeStarforceComparison(
      buildStarforceComparison([
        starforce({
          before_starforce_count: 15,
          item_upgrade_result: '성공',
          after_starforce_count: 16
        }),
        starforce({
          before_starforce_count: 22,
          item_upgrade_result: '파괴',
          after_starforce_count: 12
        })
      ])
    )
    expect(summary.attemptCount).toBe(2)
    expect(summary.successCount).toBe(1)
    expect(summary.destroyCount).toBe(1)
    expect(summary.expectedSuccessCount).toBeCloseTo(0.3 + 0.15)
    expect(summary.expectedDestroyCount).toBeCloseTo(0.021 + 0.17)
  })

  it('등급 상승은 등급마다 공식 확률로 기대 횟수를 더한다', () => {
    const byType = (item: { cube_type?: string }): string => item.cube_type ?? ''
    const summary = summarizePotentialComparison(
      buildPotentialComparison(
        [
          cube('블랙 큐브', ['레어', '에픽']),
          cube('블랙 큐브', ['유니크', '유니크']),
          cube('수상한 큐브', ['레어', '레어'])
        ],
        byType as never
      )
    )
    expect(summary).toMatchObject({ attemptCount: 3, successCount: 1 })
    expect(summary.expectedSuccessCount).toBeCloseTo(0.15 + 0.014 + 0.009901)
  })

  it('천장(등급 상승 보장) 도달 횟수를 센다', () => {
    const stats = buildPotentialStats(
      [
        cube('블랙 큐브', ['레어', '에픽'], undefined, { upgrade_guarantee: true }),
        cube('블랙 큐브', ['레어', '레어'])
      ],
      () => 1000
    )
    expect(stats).toEqual({ totalCost: 2000, count: 2, guaranteeCount: 1 })
  })
})

describe('최다 메소 소모 장비', () => {
  it('캐릭터·아이템별로 메소를 합쳐 가장 많이 쓴 장비를 고른다', () => {
    const a = starforce({ target_item: 'A', item_level: 200 })
    const b = starforce({ target_item: 'B', item_level: 250 })
    const stats = buildStarforceStats([a, a, a, b], {})
    const costA = getStarforceCost(a) ?? 0
    expect(costA).toBeGreaterThan(0)
    expect(stats.topCostItem).toEqual({ itemName: 'A', characterName: 'c', cost: costA * 3 })
  })

  it('같은 아이템이라도 캐릭터가 다르면 따로 센다', () => {
    const mine = starforce({ target_item: 'A', item_level: 200 })
    const other = starforce({ target_item: 'A', item_level: 200, character_name: 'd' })
    const stats = buildStarforceStats([mine, mine, other], {})
    expect(stats.topCostItem?.characterName).toBe('c')
  })

  it('메소를 쓴 기록이 없으면 null', () => {
    expect(buildStarforceStats([], {}).topCostItem).toBeNull()
  })
})

describe('아이템별 스타포스 상태', () => {
  it('가장 높은 별이 아니라 마지막 강화 결과를 최종 스타포스로 보여준다', () => {
    const [summary] = buildStarforceSummary(
      [
        starforce({
          before_starforce_count: 16,
          after_starforce_count: 17,
          item_upgrade_result: '성공',
          date_create: '2026-09-01T10:00:00+09:00'
        }),
        starforce({
          before_starforce_count: 17,
          after_starforce_count: 18,
          item_upgrade_result: '성공',
          date_create: '2026-09-01T11:00:00+09:00'
        }),
        starforce({
          before_starforce_count: 18,
          after_starforce_count: 12,
          item_upgrade_result: '파괴',
          date_create: '2026-09-01T12:00:00+09:00'
        })
      ],
      {}
    )
    expect(summary).toMatchObject({ startStar: 16, finalStar: 12, finalDestroyed: true })
  })
})

describe('스타캐치 삭제 (2026.03.19)', () => {
  const afterRemoval = '2026-09-01T12:00:00+09:00'

  it('삭제 이후 강화는 기록 값과 무관하게 스타캐치 효과가 항상 적용된다', () => {
    for (const starcatch of [null, '실패/해제', '성공']) {
      const odds = getStarforceAttemptOdds(
        starforce({ date_create: afterRemoval, starcatch_result: starcatch as unknown as string })
      )
      expect(odds?.success).toBeCloseTo(0.1575)
      expect(odds?.destroy).toBeCloseTo((0.068 * (1 - 0.1575)) / 0.85)
    }
  })

  it('삭제 이전 강화는 스타캐치에 성공했을 때만 적용된다', () => {
    expect(
      getStarforceAttemptOdds(starforce({ starcatch_result: '실패/해제' }))?.success
    ).toBeCloseTo(0.15)
    expect(getStarforceAttemptOdds(starforce({ starcatch_result: '성공' }))?.success).toBeCloseTo(
      0.1575
    )
  })

  it('현재 확률표는 스타캐치 효과가 적용된 확률이다', () => {
    const at15 = CURRENT_STARFORCE_RATES.find((rate) => rate.fromStar === 15)
    expect(at15?.success).toBeCloseTo(31.5)
    expect(at15?.destroy).toBeCloseTo((2.1 * 68.5) / 70)
    const at29 = CURRENT_STARFORCE_RATES.find((rate) => rate.fromStar === 29)
    expect(at29?.success).toBeCloseTo(1.05)
  })
})

describe('스타포스 강화 비용 (게임 값과 대조)', () => {
  // 2026-11-01 게임 강화 기록: 200제 장비, 샤이닝 스타포스(비용 30% 할인)
  const DISCOUNT_30 = {
    ...SHINING_DESTROY,
    destroy_decrease_rate: null as unknown as string,
    cost_discount_rate: '30'
  }
  const at = (star: number, discount = false): ReturnType<typeof getStarforceCostInfo> =>
    getStarforceCostInfo(
      starforce({
        item_level: 200,
        before_starforce_count: star,
        after_starforce_count: star + 1,
        starforce_event_list: discount ? [DISCOUNT_30] : []
      })
    )

  it('1000 + 레벨³ × (별+1)^2.7 ÷ 나눗수를 100메소 단위로 — 1000은 나누기 밖에서 더한다', () => {
    expect(at(18).originalCost).toBe(324_061_900)
    expect(at(19).originalCost).toBe(578_974_200)
    expect(at(20).originalCost).toBe(148_612_400)
  })

  it('비용 할인 이벤트는 그 값에 할인율을 곱한다', () => {
    expect(at(18, true).finalCost).toBe(226_843_330)
    expect(at(19, true).finalCost).toBe(405_281_940)
    expect(at(20, true).finalCost).toBe(104_028_680)
  })

  it('슈페리얼 장비는 스타포스 단계와 무관하게 레벨별 고정 비용을 사용한다', () => {
    // 넥슨 API 실제 응답값: 슈페리얼 장비는 '슈페리얼 장비', 일반 장비는 '슈페리얼 장비 미해당'
    expect(isAppliedFlag('슈페리얼 장비')).toBe(true)
    expect(isAppliedFlag('슈페리얼 장비 해당')).toBe(true)
    expect(isAppliedFlag('슈페리얼 장비 미해당')).toBe(false)

    for (const star of [0, 5, 10, 14]) {
      expect(
        getStarforceCostInfo(
          starforce({
            target_item: '타일런트 알테어 클록',
            superior_item_flag: '슈페리얼 장비',
            before_starforce_count: star,
            after_starforce_count: star + 1,
            starforce_event_list: [DISCOUNT_30]
          })
        )
      ).toEqual({
        originalCost: 55_382_200,
        finalCost: 55_382_200,
        changed: false
      })
      expect(
        getStarforceCost(
          starforce({
            target_item: '노바 히아데스 클록',
            superior_item_flag: '슈페리얼 장비',
            before_starforce_count: star,
            after_starforce_count: star + 1
          })
        )
      ).toBe(18_507_900)
      expect(
        getStarforceCost(
          starforce({
            target_item: '헬리시움 정예 전사 벨트',
            superior_item_flag: '슈페리얼 장비',
            before_starforce_count: star,
            after_starforce_count: star + 1
          })
        )
      ).toBe(5_956_000)
    }

    // 슈페리얼 장비는 샤이닝 스타포스·썬데이 메이플 할인·파괴방지 등 모든 스타포스 이벤트가 적용되지 않는다
    const superiorDuringShining = starforce({
      target_item: '타일런트 알테어 클록',
      superior_item_flag: '슈페리얼 장비',
      before_starforce_count: 5,
      after_starforce_count: 7,
      destroy_defence: '파괴 방지 적용',
      starforce_event_list: [DISCOUNT_30, SHINING_DESTROY]
    })
    expect(getAppliedStarforceEvents(superiorDuringShining)).toEqual([])
    expect(getStarforceEventDiscountRate(superiorDuringShining)).toBe(0)
    expect(isShiningStarforceAttempt(superiorDuringShining)).toBe(false)
    expect(getStarforceEventBadges(superiorDuringShining)).toEqual([])
    expect(isStarforceSafeguardApplied(superiorDuringShining)).toBe(false)

    // 확률 비교(일반 스타포스)에서는 슈페리얼 장비 기록을 제외한다
    expect(
      buildStarforceComparison([
        starforce({
          superior_item_flag: '슈페리얼 장비',
          before_starforce_count: 15,
          after_starforce_count: 15
        })
      ])
    ).toEqual([])
  })

  it('프로텍트 실드는 주문서 보호용이므로 스타포스 파괴방지 할증(+200%)을 붙이지 않는다', () => {
    const withProtectShield = starforce({
      item_level: 200,
      before_starforce_count: 16,
      after_starforce_count: 17,
      destroy_defence: '파괴 방지 미적용',
      protect_shield: '프로텍트 실드 적용'
    })
    const withSafeguard = starforce({
      item_level: 200,
      before_starforce_count: 16,
      after_starforce_count: 17,
      destroy_defence: '파괴 방지 적용',
      protect_shield: '프로텍트 실드 미적용/소멸되지 않음'
    })

    expect(isStarforceSafeguardApplied(withProtectShield)).toBe(false)
    expect(isStarforceSafeguardApplied(withSafeguard)).toBe(true)

    const base16 = getStarforceCostInfo(
      starforce({ item_level: 200, before_starforce_count: 16, after_starforce_count: 17 })
    ).finalCost!
    expect(getStarforceCostInfo(withProtectShield).finalCost).toBe(base16)
    expect(getStarforceCostInfo(withSafeguard).finalCost).toBe(base16 * 3)
  })
})

describe('isShiningStarforceAttempt', () => {
  const event = (fields: Partial<StarforceEventInfo>): StarforceEventInfo => ({
    success_rate: '',
    destroy_decrease_rate: '',
    cost_discount_rate: '',
    plus_value: '',
    starforce_event_range: '',
    recovery_cost_discount_rate: '',
    ...fields
  })

  it('비용 30% 할인과 파괴 확률 30% 감소가 함께 있으면 샤이닝 스타포스', () => {
    const shining = starforce({
      before_starforce_count: 22,
      starforce_event_list: [
        event({ cost_discount_rate: '30' }),
        // 파괴 확률 감소는 21성 이하 구간에만 붙어도 샤이닝 스타포스 기간이다
        event({ destroy_decrease_rate: '30', starforce_event_range: '~21' })
      ]
    })
    expect(isShiningStarforceAttempt(shining)).toBe(true)
  })

  it('하나만 있거나 이벤트가 없으면 평시', () => {
    expect(isShiningStarforceAttempt(starforce({}))).toBe(false)
    expect(
      isShiningStarforceAttempt(
        starforce({ starforce_event_list: [event({ cost_discount_rate: '30' })] })
      )
    ).toBe(false)
    expect(
      isShiningStarforceAttempt(
        starforce({ starforce_event_list: [event({ destroy_decrease_rate: '30' })] })
      )
    ).toBe(false)
  })
})

describe('SHINING_STARFORCE_RATES', () => {
  it('21성 이하만 파괴 확률 30% 감소, 성공 확률은 같다 (스타캐치 적용)', () => {
    const at = (rates: typeof CURRENT_STARFORCE_RATES, star: number): (typeof rates)[number] =>
      rates.find((rate) => rate.fromStar === star)!
    // 나무위키 표: 15성 파괴 2.055% → 썬데이 1.4385%
    expect(at(SHINING_STARFORCE_RATES, 15).destroy).toBeCloseTo(1.4385, 4)
    expect(at(SHINING_STARFORCE_RATES, 21).destroy).toBeCloseTo(8.84625, 4)
    expect(at(SHINING_STARFORCE_RATES, 22).destroy).toBeCloseTo(
      at(CURRENT_STARFORCE_RATES, 22).destroy,
      9
    )
    expect(at(SHINING_STARFORCE_RATES, 17).success).toBeCloseTo(
      at(CURRENT_STARFORCE_RATES, 17).success,
      9
    )
  })
})
