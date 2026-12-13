import { describe, expect, it } from 'vitest'
import type { PotentialOptionTable } from '@shared/types'
import {
  POTENTIAL_CALC_METHODS,
  calculatePotentialExpectation,
  getExpectedGradeUpAttempts,
  getOptionContribution,
  ANY_VALUE_MIN,
  getAvailableTargetOptions,
  getOptionTargetProbability,
  getTargetContribution,
  getPotentialAttemptMeso,
  getPotentialPartId,
  isFixedFirstLineMethod,
  isSoulPotentialMethod,
  matchEquipmentOptionToTable,
  type PotentialOptionCondition
} from './potentialCalculator'
import { getPotentialAppraisalCost, getPotentialResetCost } from './potential'

const method = (id: string): (typeof POTENTIAL_CALC_METHODS)[number] =>
  POTENTIAL_CALC_METHODS.find((candidate) => candidate.id === id)!

/** 합산을 켠 묶음 하나의 확률 */
function allOf(
  table: PotentialOptionTable,
  conditions: PotentialOptionCondition[],
  options?: Parameters<typeof getOptionTargetProbability>[2]
): number {
  return getOptionTargetProbability(table, [{ sum: true, conditions }], options)
}

describe('POTENTIAL_CALC_METHODS', () => {
  it('소울 잠재능력도 넣고, 방식마다 오를 수 있는 최고 등급을 안다', () => {
    expect(method('soul-reset').maxGrade).toBe('레전드리')
    expect(isSoulPotentialMethod(method('soul-reset'))).toBe(true)
    expect(isSoulPotentialMethod(method('black'))).toBe(false)
    expect(method('potential-reset').maxGrade).toBe('레전드리')
    expect(method('master').maxGrade).toBe('유니크')
    expect(method('strange').maxGrade).toBe('에픽')
    expect(method('prime')).toMatchObject({
      label: '프라임 큐브',
      optionTableId: '5062010',
      minGrade: '레전드리',
      maxGrade: '레전드리',
      fixedFirstLine: true
    })
    expect(method('prime-additional')).toMatchObject({
      label: '프라임 에디셔널 큐브',
      optionTableId: '5062500',
      minGrade: '레전드리',
      maxGrade: '레전드리',
      fixedFirstLine: true
    })
    expect(isFixedFirstLineMethod(method('prime'))).toBe(true)
    expect(isFixedFirstLineMethod(method('black'))).toBe(false)
  })
})

describe('getOptionContribution', () => {
  it('주스탯 %에는 올스탯 %도 더하고, 고정 수치·레벨당 옵션은 뺀다', () => {
    expect(getOptionContribution('STR +12%', 'STR')).toBe(12)
    expect(getOptionContribution('올스탯 +9%', 'STR')).toBe(9)
    expect(getOptionContribution('STR +14', 'STR')).toBe(0)
    expect(getOptionContribution('캐릭터 기준 9레벨 당 STR +2', 'STR')).toBe(0)
    expect(getOptionContribution('DEX +12%', 'STR')).toBe(0)
    expect(getOptionContribution('보스 몬스터 데미지 +40%', 'boss')).toBe(40)
    expect(getOptionContribution('스킬 재사용 대기시간 -2초', 'cooldown')).toBe(2)
    expect(getOptionContribution('크리티컬 데미지 +8%', 'damage')).toBe(0)
  })

  it('올스탯·레벨 당 주스탯·고정 공격력/마력·크리티컬 확률', () => {
    expect(getOptionContribution('올스탯 +9%', 'allStat')).toBe(9)
    expect(getOptionContribution('STR +12%', 'allStat')).toBe(0)
    expect(getOptionContribution('캐릭터 기준 9레벨 당 STR +2', 'STRPerLevel')).toBe(2)
    expect(getOptionContribution('캐릭터 기준 9레벨 당 DEX +2', 'STRPerLevel')).toBe(0)
    expect(getOptionContribution('공격력 +14', 'attackFlat')).toBe(14)
    expect(getOptionContribution('공격력 +12%', 'attackFlat')).toBe(0)
    expect(getOptionContribution('공격력 +14', 'attack')).toBe(0)
    expect(getOptionContribution('마력 +11', 'magicFlat')).toBe(11)
    expect(getOptionContribution('크리티컬 확률 +12%', 'critRate')).toBe(12)
  })
})

describe('getOptionTargetProbability', () => {
  const simple: PotentialOptionTable = {
    lines: [
      [
        { name: 'STR +12%', rate: 50 },
        { name: 'DEX +12%', rate: 50 }
      ],
      [
        { name: 'STR +9%', rate: 50 },
        { name: 'DEX +9%', rate: 50 }
      ],
      [
        { name: 'STR +9%', rate: 50 },
        { name: 'DEX +9%', rate: 50 }
      ]
    ]
  }

  it('세 줄 조합을 모두 따진다', () => {
    // STR 30 이상: 12+9+9 = 30 → 1/8
    expect(allOf(simple, [{ key: 'STR', min: 30 }])).toBeCloseTo(1 / 8, 12)
    // STR 21 이상: 12+9 두 가지 + 9+9 없이 12+9 ... = (첫 줄 STR) × (둘 중 하나 이상 STR) + (첫 줄 DEX) × 0
    expect(allOf(simple, [{ key: 'STR', min: 21 }])).toBeCloseTo(0.5 * 0.75, 12)
    expect(allOf(simple, [])).toBe(1)
  })

  it('여러 조건은 모두 채워야 한다', () => {
    expect(
      allOf(simple, [
        { key: 'STR', min: 12 },
        { key: 'DEX', min: 18 }
      ])
    ).toBeCloseTo(0.5 * 0.25, 12)
  })

  it('한 줄만 붙는 옵션은 다음 줄에서 빼고 나머지 확률을 다시 나눈다', () => {
    const limited: PotentialOptionTable = {
      lines: [
        [
          { name: '피격 후 무적시간 +2초', rate: 50 },
          { name: 'STR +12%', rate: 50 }
        ],
        [
          { name: '피격 후 무적시간 +1초', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ],
        [{ name: 'STR +9%', rate: 100 }]
      ]
    }
    // 첫 줄 무적(0.5) → 둘째 줄은 STR +9%만 남아 100% → 합 18
    // 첫 줄 STR 12(0.5) → 둘째 줄 STR 9(0.5) → 30
    expect(allOf(limited, [{ key: 'STR', min: 18 }])).toBeCloseTo(0.5 * 1 + 0.5 * 1, 12)
    expect(allOf(limited, [{ key: 'STR', min: 30 }])).toBeCloseTo(0.25, 12)
  })

  it('프라임 큐브는 첫 번째 줄을 고정하고 2·3번째 줄만 굴린다 (한도 옵션 포함)', () => {
    // 1번째 줄 확률표에는 DEX만 100%이지만, 첫 번째 줄을 STR +12%로 고정하면 2·3번째 줄만 굴린다
    const primeTable: PotentialOptionTable = {
      lines: [
        [{ name: 'DEX +12%', rate: 100 }],
        [
          { name: 'STR +9%', rate: 50 },
          { name: 'DEX +9%', rate: 50 }
        ],
        [
          { name: 'STR +9%', rate: 50 },
          { name: 'DEX +9%', rate: 50 }
        ]
      ]
    }
    // 첫 줄 STR +12% 고정 → STR 30 이상은 2·3번째 줄 모두 STR +9% (0.5 × 0.5 = 0.25)
    expect(
      allOf(primeTable, [{ key: 'STR', min: 30 }], {
        fixedFirstLine: true,
        fixedFirstOption: 'STR +12%'
      })
    ).toBeCloseTo(0.25, 12)
    // 첫 줄 STR +12% 고정 → STR 21 이상은 2·3번째 줄 중 하나 이상 STR +9% (1 - 0.5 × 0.5 = 0.75)
    expect(
      allOf(primeTable, [{ key: 'STR', min: 21 }], {
        fixedFirstLine: true,
        fixedFirstOption: 'STR +12%'
      })
    ).toBeCloseTo(0.75, 12)
    // 첫 줄 미선택(기여 0) → 2·3번째 줄만으로 STR 18 이상 (0.25), STR 21 이상은 불가 (0)
    expect(
      allOf(primeTable, [{ key: 'STR', min: 18 }], {
        fixedFirstLine: true,
        fixedFirstOption: null
      })
    ).toBeCloseTo(0.25, 12)
    expect(
      allOf(primeTable, [{ key: 'STR', min: 21 }], {
        fixedFirstLine: true,
        fixedFirstOption: null
      })
    ).toBe(0)

    // 첫 줄이 한 줄 제한 옵션(쓸만한 스킬)이면 2·3번째 줄에서 쓸만한 스킬을 빼고 나머지 확률을 다시 나눈다
    const limitTable: PotentialOptionTable = {
      lines: [
        [{ name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 100 }],
        [
          { name: '<쓸만한 하이퍼 바디> 스킬 사용 가능', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ],
        [
          { name: '<쓸만한 윈드 부스터> 스킬 사용 가능', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ]
      ]
    }
    expect(
      allOf(limitTable, [{ key: 'STR', min: 18 }], {
        fixedFirstLine: true,
        fixedFirstOption: '<쓸만한 샤프 아이즈> 스킬 사용 가능'
      })
    ).toBeCloseTo(1, 12)
  })
})

describe('또는으로 이은 조건 묶음', () => {
  const line = [
    { name: 'STR +9%', rate: 20 },
    { name: '올스탯 +6%', rate: 10 },
    { name: '공격력 +9%', rate: 15 },
    { name: '보스 몬스터 데미지 +30%', rate: 5 },
    { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 10 },
    { name: '<쓸만한 하이퍼 바디> 스킬 사용 가능', rate: 10 },
    { name: 'DEX +9%', rate: 30 }
  ]
  const table: PotentialOptionTable = { lines: [line, line, line] }
  const str: PotentialOptionCondition[] = [{ key: 'STR', min: 18 }]
  const attack: PotentialOptionCondition[] = [{ key: 'attack', min: 9 }]
  const anyOf = (
    target: PotentialOptionTable,
    groups: PotentialOptionCondition[][],
    options?: Parameters<typeof getOptionTargetProbability>[2]
  ): number =>
    getOptionTargetProbability(
      target,
      groups.map((conditions) => ({ sum: true, conditions })),
      options
    )

  it('한 묶음이라도 채우면 되고, 함께 채우는 조합은 한 번만 센다', () => {
    const both = allOf(table, [...str, ...attack])
    expect(both).toBeGreaterThan(0)
    expect(anyOf(table, [str, attack])).toBeCloseTo(
      allOf(table, str) + allOf(table, attack) - both,
      12
    )
    // 한 줄에는 두 옵션이 함께 붙지 않으므로 확률의 합
    expect(anyOf({ lines: [line] }, [[{ key: 'STR', min: 9 }], attack])).toBeCloseTo(0.2 + 0.15, 12)
  })

  it('묶음 안의 조건은 모두 채워야 한다', () => {
    const bossAndAttack: PotentialOptionCondition[] = [{ key: 'boss', min: 30 }, ...attack]
    expect(anyOf(table, [bossAndAttack, str])).toBeCloseTo(
      allOf(table, bossAndAttack) + allOf(table, str) - allOf(table, [...bossAndAttack, ...str]),
      12
    )
  })

  it('더 어려운 묶음·같은 묶음·나올 수 없는 묶음·빈 묶음은 확률을 바꾸지 않는다', () => {
    const p = allOf(table, str)
    expect(anyOf(table, [str, [{ key: 'STR', min: 27 }]])).toBeCloseTo(p, 12)
    expect(anyOf(table, [str, str])).toBeCloseTo(p, 12)
    expect(anyOf(table, [str, [{ key: 'LUK', min: 99 }]])).toBeCloseTo(p, 12)
    expect(anyOf(table, [str, []])).toBeCloseTo(p, 12)
    expect(anyOf(table, [[], []])).toBe(1)
    expect(anyOf({ lines: [] }, [str])).toBe(0)
  })

  it('프라임 큐브는 묶음마다 고정한 첫 번째 줄을 넣는다', () => {
    const prime = { fixedFirstLine: true, fixedFirstOption: 'STR +9%' }
    expect(anyOf(table, [str, attack], prime)).toBeCloseTo(
      allOf(table, str, prime) +
        allOf(table, attack, prime) -
        allOf(table, [...str, ...attack], prime),
      12
    )
  })

  it('목표에 더하는 값이 같아도 한 줄만 붙는 옵션은 다른 옵션과 합치지 않는다', () => {
    const limited = [
      { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 20 },
      { name: '<쓸만한 하이퍼 바디> 스킬 사용 가능', rate: 20 },
      { name: 'DEX +9%', rate: 20 },
      { name: 'STR +9%', rate: 40 }
    ]
    // STR이 한 줄도 없을 확률: 쓸만한 스킬(0.4) → 남은 DEX 1/3, DEX(0.2) → 0.6
    expect(
      anyOf({ lines: [limited, limited] }, [[{ key: 'STR', min: 9 }], [{ key: 'STR', min: 18 }]])
    ).toBeCloseTo(1 - (0.4 / 3 + 0.2 * 0.6), 12)
  })
})

describe('합산을 끈 조건 묶음', () => {
  const line = [
    { name: 'LUK +12%', rate: 10 },
    { name: 'LUK +9%', rate: 30 },
    { name: '공격력 +9%', rate: 60 }
  ]
  const two: PotentialOptionTable = { lines: [line, line] }
  const perLine = (
    table: PotentialOptionTable,
    conditions: PotentialOptionCondition[],
    options?: Parameters<typeof getOptionTargetProbability>[2]
  ): number => getOptionTargetProbability(table, [{ sum: false, conditions }], options)

  it('합계가 아니라 한 줄이 최소값 이상이어야 한다', () => {
    // LUK 12% 한 줄: 1 - 0.9²  /  합계 12 이상이면 9+9도 된다
    expect(perLine(two, [{ key: 'LUK', min: 12 }])).toBeCloseTo(0.19, 12)
    expect(allOf(two, [{ key: 'LUK', min: 12 }])).toBeCloseTo(0.19 + 0.09, 12)
    expect(perLine(two, [{ key: 'LUK', min: 18 }])).toBe(0)
  })

  it('같은 옵션을 여러 번 고르면 그만큼의 줄이 필요하고, 순서는 상관없다', () => {
    // LUK 9% 이상 두 줄: 0.4²
    const twice: PotentialOptionCondition[] = [
      { key: 'LUK', min: 9 },
      { key: 'LUK', min: 9 }
    ]
    expect(perLine(two, twice)).toBeCloseTo(0.16, 12)
    // 12% 한 줄 + 9% 이상 한 줄: 12·12, 12·9, 9·12 → 0.01 + 0.03 × 2
    const mixed: PotentialOptionCondition[] = [
      { key: 'LUK', min: 9 },
      { key: 'LUK', min: 12 }
    ]
    expect(perLine(two, mixed)).toBeCloseTo(0.07, 12)
    expect(perLine(two, [...mixed].reverse())).toBeCloseTo(0.07, 12)
    // 두 줄에 조건 셋은 채울 수 없다
    expect(perLine(two, [...twice, { key: 'LUK', min: 9 }])).toBe(0)
  })

  it('한 줄이 두 조건을 함께 채우지 못한다 (올스탯은 주스탯으로도 본다)', () => {
    const stats: PotentialOptionTable = {
      lines: [[{ name: '올스탯 +9%', rate: 100 }], [{ name: 'DEX +9%', rate: 100 }]]
    }
    const both: PotentialOptionCondition[] = [
      { key: 'STR', min: 9 },
      { key: 'DEX', min: 9 }
    ]
    expect(perLine(stats, both)).toBe(1)
    expect(perLine({ lines: [stats.lines[0]] }, both)).toBe(0)
    expect(allOf({ lines: [stats.lines[0]] }, both)).toBe(1)
  })

  it('합산을 켠 묶음과 또는으로 이을 수 있고, 프라임 큐브는 고정한 줄도 한 줄로 센다', () => {
    // 12% 한 줄(0.19) 또는 공격력 합계 18(0.36) — 두 줄에서는 겹치지 않는다
    expect(
      getOptionTargetProbability(two, [
        { sum: false, conditions: [{ key: 'LUK', min: 12 }] },
        { sum: true, conditions: [{ key: 'attack', min: 18 }] }
      ])
    ).toBeCloseTo(0.55, 12)
    // 첫 줄 LUK 12% 고정 → 2번째 줄이 LUK 9% 이상
    expect(
      perLine(
        two,
        [
          { key: 'LUK', min: 12 },
          { key: 'LUK', min: 9 }
        ],
        { fixedFirstLine: true, fixedFirstOption: 'LUK +12%' }
      )
    ).toBeCloseTo(0.4, 12)
  })
})

describe('자주 쓰는 옵션 밖의 목표', () => {
  const names = [
    'STR +32',
    '올스탯 +5',
    'LUK +12%',
    '피격 후 무적시간 +2초',
    '모든 스킬의 MP 소모 -15%',
    '<쓸만한 샤프 아이즈> 스킬 사용 가능',
    '피격 시 5% 확률로 데미지의 20% 무시'
  ]

  it('확률표에 나오는 옵션만, 자주 쓰는 옵션 · 수치 · 수치 없는 옵션 순으로 모은다', () => {
    const options = getAvailableTargetOptions([
      names.map((name) => ({ name })),
      [{ name: '피격 후 무적시간 +3초' }]
    ])
    expect(options.map(({ label, unit, hasValue }) => [label, unit, hasValue])).toEqual([
      ['LUK', '%', true],
      ['모든 스킬의 MP 소모', '%', true],
      ['올스탯', '', true],
      ['피격 후 무적시간', '초', true],
      ['STR', '', true],
      ['<쓸만한 샤프 아이즈> 스킬 사용 가능', '', false],
      ['피격 시 5% 확률로 데미지의 20% 무시', '', false]
    ])
    // 모은 옵션은 모두 확률표의 옵션 하나 이상과 맞는다
    for (const { key } of options) {
      expect(names.some((name) => getTargetContribution(name, key) > 0)).toBe(true)
    }
  })

  it('수치 옵션은 종류·단위가 같은 것만, 주스탯 고정 수치는 올스탯 고정 수치도 더한다', () => {
    expect(getTargetContribution('STR +32', 'num|STR|+|')).toBe(32)
    expect(getTargetContribution('올스탯 +5', 'num|STR|+|')).toBe(5)
    expect(getTargetContribution('STR +12%', 'num|STR|+|')).toBe(0)
    expect(getTargetContribution('STR +32', 'num|올스탯|+|')).toBe(0)
    expect(getTargetContribution('모든 스킬의 MP 소모 -30%', 'num|모든 스킬의 MP 소모|-|%')).toBe(
      30
    )
  })

  it('수치 없는 옵션은 이름이 같을 때만 치고, 한 줄 제한을 지킨다', () => {
    const skill = 'exact|<쓸만한 샤프 아이즈> 스킬 사용 가능' as const
    const table: PotentialOptionTable = {
      lines: [
        [
          { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 50 },
          { name: '<쓸만한 하이퍼 바디> 스킬 사용 가능', rate: 50 }
        ],
        [
          { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ]
      ]
    }
    // 첫 줄이 다른 쓸만한 스킬이면 둘째 줄에는 쓸만한 스킬이 나오지 않는다
    expect(allOf(table, [{ key: skill, min: ANY_VALUE_MIN }])).toBeCloseTo(0.5, 12)
    expect(
      getOptionTargetProbability(table, [
        {
          sum: false,
          conditions: [
            { key: skill, min: ANY_VALUE_MIN },
            { key: skill, min: ANY_VALUE_MIN }
          ]
        }
      ])
    ).toBe(0)
  })
})

describe('matchEquipmentOptionToTable', () => {
  const candidates = [
    { name: 'STR +12%' },
    { name: '보스 몬스터 데미지 +40%' },
    { name: '스킬 재사용 대기시간 -2초' },
    { name: '캐릭터 기준 9레벨 당 STR +2' }
  ]

  it('착용 장비 잠재능력 표기를 공식 확률표 옵션 이름으로 맞춘다', () => {
    expect(matchEquipmentOptionToTable('STR : +12%', candidates)).toBe('STR +12%')
    expect(matchEquipmentOptionToTable('보스 몬스터 공격 시 데미지 : +40%', candidates)).toBe(
      '보스 몬스터 데미지 +40%'
    )
    expect(
      matchEquipmentOptionToTable(
        '모든 스킬의 재사용 대기시간 : -2초(10초 이하는 10%감소, 5초 미만으로 감소 불가)',
        candidates
      )
    ).toBe('스킬 재사용 대기시간 -2초')
    expect(matchEquipmentOptionToTable('캐릭터 기준 9레벨 당 STR : +2', candidates)).toBe(
      '캐릭터 기준 9레벨 당 STR +2'
    )
    expect(matchEquipmentOptionToTable('없는 옵션', candidates)).toBeNull()
    expect(matchEquipmentOptionToTable(null, candidates)).toBeNull()
  })
})

describe('getExpectedGradeUpAttempts', () => {
  it('천장이 있으면 그 안에서 끝난다', () => {
    expect(getExpectedGradeUpAttempts(0.15, null)).toBeCloseTo(1 / 0.15, 12)
    expect(getExpectedGradeUpAttempts(0.15, 10)).toBeCloseTo((1 - 0.85 ** 10) / 0.15, 12)
    expect(getExpectedGradeUpAttempts(0.15, 1)).toBeCloseTo(1, 12)
  })
})

describe('calculatePotentialExpectation', () => {
  it('잠재능력 재설정은 재설정 전 등급의 메소를 쓴다', () => {
    const result = calculatePotentialExpectation({
      method: method('potential-reset'),
      level: 200,
      currentGrade: '유니크',
      targetGrade: '레전드리',
      optionProbability: null
    })!
    const attempts = (1 - 0.986 ** 107) / 0.014
    expect(result.attempts).toBeCloseTo(attempts, 9)
    expect(result.meso).toBeCloseTo(attempts * getPotentialResetCost(200, '유니크', 'main')!, 3)
  })

  it('등급을 올린 뒤 옵션은 (1 - p) / p번 더, 같은 등급이면 1 / p번', () => {
    const black = method('black')
    const up = calculatePotentialExpectation({
      method: black,
      level: 200,
      currentGrade: '유니크',
      targetGrade: '레전드리',
      optionProbability: 0.1
    })!
    expect(up.stages).toHaveLength(2)
    expect(up.stages[1].attempts).toBeCloseTo(9, 12)
    expect(up.stages[1].meso).toBeCloseTo(9 * getPotentialAppraisalCost(200), 6)
    const same = calculatePotentialExpectation({
      method: black,
      level: 200,
      currentGrade: '레전드리',
      targetGrade: '레전드리',
      optionProbability: 0.1
    })!
    expect(same.attempts).toBeCloseTo(10, 12)
  })

  it('큐브 방식은 등록한 큐브 개당 가격을 감정 비용에 더하고, 메소 재설정·소울 방식에는 더하지 않는다', () => {
    const black = method('black')
    const reset = method('potential-reset')
    const soulMethod = method('soul-reset')

    expect(getPotentialAttemptMeso(black, 200, '유니크', 40_000_000)).toBe(
      getPotentialAppraisalCost(200) + 40_000_000
    )
    expect(getPotentialAttemptMeso(reset, 200, '유니크', 40_000_000)).toBe(
      getPotentialResetCost(200, '유니크', 'main')
    )
    expect(getPotentialAttemptMeso(soulMethod, 0, '레어', 40_000_000)).toBe(20_000_000)

    const calc = calculatePotentialExpectation({
      method: black,
      level: 200,
      currentGrade: '레전드리',
      targetGrade: '레전드리',
      optionProbability: 0.1,
      cubeUnitPrice: 40_000_000
    })!
    expect(calc.meso).toBeCloseTo(10 * (getPotentialAppraisalCost(200) + 40_000_000), 6)
  })

  it('프라임 큐브는 레전드리 등급에서만 계산하며 등록한 큐브 가격을 감정 비용에 더한다', () => {
    const prime = method('prime')
    const primeAdditional = method('prime-additional')

    expect(
      calculatePotentialExpectation({
        method: prime,
        level: 200,
        currentGrade: '유니크',
        targetGrade: '레전드리',
        optionProbability: 0.25
      })
    ).toBeNull()

    const result = calculatePotentialExpectation({
      method: prime,
      level: 200,
      currentGrade: '레전드리',
      targetGrade: '레전드리',
      optionProbability: 0.25,
      cubeUnitPrice: 120_000_000
    })!
    expect(result.stages).toHaveLength(1)
    expect(result.attempts).toBeCloseTo(4, 12)
    expect(result.meso).toBeCloseTo(4 * (getPotentialAppraisalCost(200) + 120_000_000), 6)

    const addiResult = calculatePotentialExpectation({
      method: primeAdditional,
      level: 200,
      currentGrade: '레전드리',
      targetGrade: '레전드리',
      optionProbability: 0.2,
      cubeUnitPrice: 200_000_000
    })!
    expect(addiResult.attempts).toBeCloseTo(5, 12)
    expect(addiResult.meso).toBeCloseTo(5 * (getPotentialAppraisalCost(200) + 200_000_000), 6)
  })

  it('미라클 타임은 등급 상승 확률만 2배 (천장·옵션 확률은 그대로)', () => {
    const double = calculatePotentialExpectation({
      method: method('potential-reset'),
      level: 200,
      currentGrade: '유니크',
      targetGrade: '레전드리',
      optionProbability: 0.1,
      miracleTime: true
    })!
    expect(double.stages[0].probability).toBeCloseTo(0.028, 12)
    expect(double.stages[0].attempts).toBeCloseTo((1 - 0.972 ** 107) / 0.028, 9)
    expect(double.stages[1].attempts).toBeCloseTo(9, 12)
  })

  it('방식의 최고 등급을 넘거나, 등급이 내려가거나, 옵션이 나올 수 없으면 계산하지 않는다', () => {
    const base = { level: 200, optionProbability: null }
    expect(
      calculatePotentialExpectation({
        ...base,
        method: method('master'),
        currentGrade: '레어',
        targetGrade: '레전드리'
      })
    ).toBeNull()
    expect(
      calculatePotentialExpectation({
        ...base,
        method: method('black'),
        currentGrade: '레전드리',
        targetGrade: '유니크'
      })
    ).toBeNull()
    expect(
      calculatePotentialExpectation({
        ...base,
        method: method('black'),
        currentGrade: '레전드리',
        targetGrade: '레전드리',
        optionProbability: 0
      })
    ).toBeNull()
  })
})

describe('getPotentialPartId', () => {
  it('착용 칸·종류로 공식 장비 분류를 찾는다', () => {
    expect(getPotentialPartId('보조무기', '무게추')).toBe(3)
    expect(getPotentialPartId('보조무기', '포스실드')).toBe(4)
    expect(getPotentialPartId('보조무기', '방패')).toBe(5)
    expect(getPotentialPartId('상의', '한벌옷')).toBe(8)
    expect(getPotentialPartId('반지3', '반지')).toBe(18)
    expect(getPotentialPartId('뱃지', '뱃지')).toBeNull()
  })
})

describe('소울 잠재능력 재설정', () => {
  const soul = method('soul-reset')

  it('소수점 옵션 수치를 읽는다 (주스탯 %에 올스탯 %도 더한다)', () => {
    expect(getOptionContribution('STR +1.5%', 'STR')).toBe(1.5)
    expect(getOptionContribution('올스탯 +1.5%', 'STR')).toBe(1.5)
    expect(getOptionContribution('보스 몬스터 데미지 +12%', 'boss')).toBe(12)
    // 고정 수치 올스탯(+1)은 % 목표가 아니다
    expect(getOptionContribution('올스탯 +1', 'allStat')).toBe(0)
  })

  it('1회 비용은 재설정 전 등급별 고정 메소 (레벨과 상관없다)', () => {
    expect(getPotentialAttemptMeso(soul, 0, '레어')).toBe(20_000_000)
    expect(getPotentialAttemptMeso(soul, 250, '레어')).toBe(20_000_000)
    expect(getPotentialAttemptMeso(soul, 0, '레전드리')).toBe(88_000_000)
  })

  it('등급 상승은 공식 확률·보장 횟수, 옵션 목표는 소수점 합계로 계산한다', () => {
    const gradeOnly = calculatePotentialExpectation({
      method: soul,
      level: 0,
      currentGrade: '레어',
      targetGrade: '에픽',
      optionProbability: null
    })
    const attempts = getExpectedGradeUpAttempts(0.015, 100)
    expect(gradeOnly?.attempts).toBeCloseTo(attempts, 6)
    expect(gradeOnly?.meso).toBeCloseTo(attempts * 20_000_000, 0)

    // 미라클 타임은 소울 잠재능력에도 등급 상승 확률 2배 (보장 횟수는 그대로)
    const miracle = calculatePotentialExpectation({
      method: soul,
      level: 0,
      currentGrade: '레어',
      targetGrade: '에픽',
      miracleTime: true,
      optionProbability: null
    })
    expect(miracle?.stages[0].probability).toBeCloseTo(0.03, 10)
    expect(miracle?.attempts).toBeCloseTo(getExpectedGradeUpAttempts(0.03, 100), 6)

    // 세 줄 중 STR +1.5%가 두 줄 이상 → STR 3% 이상
    const table: PotentialOptionTable = {
      lines: [
        [
          { name: 'STR +1.5%', rate: 50 },
          { name: 'DEX +1.5%', rate: 50 }
        ],
        [
          { name: 'STR +1.5%', rate: 50 },
          { name: '올스탯 +1%', rate: 50 }
        ],
        [
          { name: 'STR +1.5%', rate: 50 },
          { name: 'LUK +1.5%', rate: 50 }
        ]
      ]
    }
    // 8가지 조합(각 1/8) 중 STR 합 3 이상: S·S·S 4.5, S·S·L 3, S·올·S 4, D·S·S 3 → 4가지 (올스탯 1%도 STR에 더한다)
    const probability = allOf(table, [{ key: 'STR', min: 3 }])
    expect(probability).toBeCloseTo(0.5, 6)
  })

  it('소수점 합산의 부동소수점 오차(0.6+0.6+0.6, 1.2+0.6 vs 1.8)를 정확히 비교한다', () => {
    const decimalTable: PotentialOptionTable = {
      lines: [
        [
          { name: 'STR +1.2%', rate: 50 },
          { name: 'STR +0.6%', rate: 50 }
        ],
        [
          { name: 'STR +0.6%', rate: 50 },
          { name: 'DEX +0.6%', rate: 50 }
        ],
        [
          { name: 'STR +0.6%', rate: 50 },
          { name: 'DEX +0.6%', rate: 50 }
        ]
      ]
    }
    // 1.2+0.6+0.6=2.4, 1.2+0.6+0=1.8, 1.2+0+0.6=1.8, 0.6+0.6+0.6=1.8 → 8개 중 4개 (0.5)
    expect(allOf(decimalTable, [{ key: 'STR', min: 1.8 }])).toBeCloseTo(0.5, 12)
  })
})
