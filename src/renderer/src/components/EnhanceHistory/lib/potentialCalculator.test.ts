import { describe, expect, it } from 'vitest'
import type { PotentialOptionTable } from '@shared/types'
import {
  POTENTIAL_CALC_METHODS,
  calculatePotentialExpectation,
  getExpectedGradeUpAttempts,
  getLineTargetProbability,
  getOptionContribution,
  getOptionTargetProbability,
  getPotentialAttemptMeso,
  getPotentialPartId,
  isFixedFirstLineMethod,
  isSoulPotentialMethod,
  matchEquipmentOptionToTable,
  pruneLineTargetsForTable
} from './potentialCalculator'
import { getPotentialAppraisalCost, getPotentialResetCost } from './potential'

const method = (id: string): (typeof POTENTIAL_CALC_METHODS)[number] =>
  POTENTIAL_CALC_METHODS.find((candidate) => candidate.id === id)!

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
    expect(getOptionTargetProbability(simple, [{ key: 'STR', min: 30 }])).toBeCloseTo(1 / 8, 12)
    // STR 21 이상: 12+9 두 가지 + 9+9 없이 12+9 ... = (첫 줄 STR) × (둘 중 하나 이상 STR) + (첫 줄 DEX) × 0
    expect(getOptionTargetProbability(simple, [{ key: 'STR', min: 21 }])).toBeCloseTo(
      0.5 * 0.75,
      12
    )
    expect(getOptionTargetProbability(simple, [])).toBe(1)
  })

  it('여러 조건은 모두 채워야 한다', () => {
    expect(
      getOptionTargetProbability(simple, [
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
    expect(getOptionTargetProbability(limited, [{ key: 'STR', min: 18 }])).toBeCloseTo(
      0.5 * 1 + 0.5 * 1,
      12
    )
    expect(getOptionTargetProbability(limited, [{ key: 'STR', min: 30 }])).toBeCloseTo(0.25, 12)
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
      getOptionTargetProbability(primeTable, [{ key: 'STR', min: 30 }], {
        fixedFirstLine: true,
        fixedFirstOption: 'STR +12%'
      })
    ).toBeCloseTo(0.25, 12)
    // 첫 줄 STR +12% 고정 → STR 21 이상은 2·3번째 줄 중 하나 이상 STR +9% (1 - 0.5 × 0.5 = 0.75)
    expect(
      getOptionTargetProbability(primeTable, [{ key: 'STR', min: 21 }], {
        fixedFirstLine: true,
        fixedFirstOption: 'STR +12%'
      })
    ).toBeCloseTo(0.75, 12)
    // 첫 줄 미선택(기여 0) → 2·3번째 줄만으로 STR 18 이상 (0.25), STR 21 이상은 불가 (0)
    expect(
      getOptionTargetProbability(primeTable, [{ key: 'STR', min: 18 }], {
        fixedFirstLine: true,
        fixedFirstOption: null
      })
    ).toBeCloseTo(0.25, 12)
    expect(
      getOptionTargetProbability(primeTable, [{ key: 'STR', min: 21 }], {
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
      getOptionTargetProbability(limitTable, [{ key: 'STR', min: 18 }], {
        fixedFirstLine: true,
        fixedFirstOption: '<쓸만한 샤프 아이즈> 스킬 사용 가능'
      })
    ).toBeCloseTo(1, 12)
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
    const probability = getOptionTargetProbability(table, [{ key: 'STR', min: 3 }])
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
    expect(getOptionTargetProbability(decimalTable, [{ key: 'STR', min: 1.8 }])).toBeCloseTo(
      0.5,
      12
    )
    expect(
      getLineTargetProbability(decimalTable, ['STR +0.6%', 'STR +0.6%', 'STR +0.6%'])
    ).toBeCloseTo(0.5, 12)
  })
})

describe('getLineTargetProbability', () => {
  it('1·2·3줄 선택 시 줄 순서와 무관하게 선택한 옵션 합계 이상이면 성공으로 계산한다', () => {
    const weaponTable: PotentialOptionTable = {
      lines: [
        [
          { name: '보스 몬스터 데미지 +40%', rate: 25 },
          { name: '보스 몬스터 데미지 +35%', rate: 25 },
          { name: '공격력 +12%', rate: 25 },
          { name: 'DEX +12%', rate: 25 }
        ],
        [
          { name: '보스 몬스터 데미지 +35%', rate: 25 },
          { name: '보스 몬스터 데미지 +30%', rate: 25 },
          { name: '공격력 +9%', rate: 25 },
          { name: 'DEX +9%', rate: 25 }
        ],
        [
          { name: '보스 몬스터 데미지 +30%', rate: 25 },
          { name: '공격력 +12%', rate: 25 },
          { name: '공격력 +9%', rate: 25 },
          { name: 'DEX +9%', rate: 25 }
        ]
      ]
    }
    // 보공 40% + 보공 30% + 공 9% → 합계 보공 70% 이상 & 공 9% 이상
    // (보공 35% + 보공 35% + 공 12%, 공 12% + 보공 40% + 보공 30% 등 순서 무관·상위 수치 포함)
    const byLines = getLineTargetProbability(weaponTable, [
      '보스 몬스터 데미지 +40%',
      '보스 몬스터 데미지 +30%',
      '공격력 +9%'
    ])
    const bySum = getOptionTargetProbability(weaponTable, [
      { key: 'boss', min: 70 },
      { key: 'attack', min: 9 }
    ])
    expect(byLines).toBeCloseTo(bySum, 12)
    expect(byLines).toBeGreaterThan(0)
  })

  it('일부 줄만 고르거나 비어 있으면 나머지는 무관으로 보고, 빈 확률표에서는 0을 돌려준다', () => {
    const table: PotentialOptionTable = {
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
    expect(getLineTargetProbability(table, ['', null, undefined, '   '])).toBe(1)
    // 2번째 줄만 STR +9% 선택 → 세 줄 합 STR 9% 이상 (DEX·DEX·DEX 1가지만 탈락 → 7/8)
    expect(getLineTargetProbability(table, ['', 'STR +9%', ''])).toBeCloseTo(7 / 8, 12)
    // 1·2번째 줄 선택(STR 21% 이상) → 합계 목표와 일치
    expect(getLineTargetProbability(table, ['STR +12%', 'STR +9%', ''])).toBeCloseTo(
      getOptionTargetProbability(table, [{ key: 'STR', min: 21 }]),
      12
    )
    expect(getLineTargetProbability({ lines: [] }, ['STR +12%'])).toBe(0)
  })

  it('주스탯 %·고정 수치에는 올스탯을 포함하고, 주스탯과 올스탯을 함께 골라도 이중 계산하지 않는다', () => {
    const statTable: PotentialOptionTable = {
      lines: [
        [
          { name: 'STR +12%', rate: 50 },
          { name: '올스탯 +9%', rate: 50 }
        ],
        [
          { name: 'STR +9%', rate: 50 },
          { name: '올스탯 +9%', rate: 50 }
        ],
        [
          { name: 'STR +9%', rate: 50 },
          { name: 'DEX +9%', rate: 50 }
        ]
      ]
    }
    // STR 12% + STR 9% + STR 9% (= STR 30% 이상, 올스탯 포함):
    // 1줄 STR12(0.5): 2줄 무엇이든(9), 3줄 STR9(0.5) → 30 (0.25)
    // 1줄 올9(0.5): 최대 9+9+9=27 < 30 → 0
    expect(getLineTargetProbability(statTable, ['STR +12%', 'STR +9%', 'STR +9%'])).toBeCloseTo(
      0.25,
      12
    )

    // 올스탯 +9%, 올스탯 +9% 선택 (= 올스탯 18% 이상): STR %는 올스탯에 더하지 않음
    // 1줄 올9(0.5) × 2줄 올9(0.5) = 0.25
    expect(getLineTargetProbability(statTable, ['올스탯 +9%', '올스탯 +9%', ''])).toBeCloseTo(
      0.25,
      12
    )

    // STR +12%, STR +9%, 올스탯 +9% 동시 선택 → STR >= 30% AND 올스탯 >= 9%
    // STR 12% + 올스탯 9% + DEX 9%(합 21%)는 이중 계산으로 통과하면 안 되고,
    // STR 12% + 올스탯 9% + STR 9%(0.5 × 0.5 × 0.5 = 0.125)만 통과해야 한다
    expect(getLineTargetProbability(statTable, ['STR +12%', 'STR +9%', '올스탯 +9%'])).toBeCloseTo(
      0.125,
      12
    )

    // 고정 수치 STR +14에는 고정 올스탯 +6은 포함하지만 % 옵션은 포함하지 않는다
    const flatTable: PotentialOptionTable = {
      lines: [
        [
          { name: 'STR +14', rate: 50 },
          { name: 'STR +12%', rate: 50 }
        ],
        [
          { name: '올스탯 +6', rate: 50 },
          { name: 'DEX +6', rate: 50 }
        ],
        [{ name: 'DEX +6', rate: 100 }]
      ]
    }
    // STR +14 + STR +6 = 고정 STR 20 이상 → 1줄 STR +14(0.5) × 2줄 올스탯 +6(0.5) = 0.25
    expect(getLineTargetProbability(flatTable, ['STR +14', 'STR +6', ''])).toBeCloseTo(0.25, 12)

    // 주스탯 2종(STR +12%, DEX +12%) 동시 선택 시 올스탯 %가 양쪽에 동시에 기여한다
    const dualStatTable: PotentialOptionTable = {
      lines: [
        [
          { name: '올스탯 +9%', rate: 50 },
          { name: 'STR +12%', rate: 50 }
        ],
        [
          { name: '올스탯 +6%', rate: 50 },
          { name: 'DEX +9%', rate: 50 }
        ],
        [{ name: 'INT +9%', rate: 100 }]
      ]
    }
    // 올9+올6(STR15·DEX15 통과, 0.25), 올9+DEX9(STR9 미달), STR12+올6(DEX6 미달), STR12+DEX9(DEX9 미달) → 0.25
    expect(getLineTargetProbability(dualStatTable, ['STR +12%', 'DEX +12%', ''])).toBeCloseTo(
      0.25,
      12
    )
  })

  it('쿨감·레벨당 스탯·무적시간·쓸만한 스킬·복합 옵션을 정확히 비교하고 한도 규칙을 지킨다', () => {
    // 스킬 재사용 대기시간 -2초 × 2 (-4초 이상)
    const cooldownTable: PotentialOptionTable = {
      lines: [
        [
          { name: '스킬 재사용 대기시간 -2초', rate: 50 },
          { name: 'STR +12%', rate: 50 }
        ],
        [
          { name: '스킬 재사용 대기시간 -2초', rate: 50 },
          { name: '스킬 재사용 대기시간 -1초', rate: 50 }
        ],
        [
          { name: '스킬 재사용 대기시간 -1초', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ]
      ]
    }
    // -2초(0.5) → 2줄 -2초(0.5, 3줄 무관) + 2줄 -1초(0.5) × 3줄 -1초(0.5) = 0.5 × (0.5 + 0.25) = 0.375
    expect(
      getLineTargetProbability(cooldownTable, [
        '스킬 재사용 대기시간 -2초',
        '스킬 재사용 대기시간 -2초',
        ''
      ])
    ).toBeCloseTo(0.375, 12)

    // 캐릭터 기준 N레벨 당 STR (9레벨 당 +1 > 10레벨 당 +1)
    const perLevelTable: PotentialOptionTable = {
      lines: [
        [
          { name: '캐릭터 기준 9레벨 당 STR +2', rate: 50 },
          { name: '캐릭터 기준 10레벨 당 STR +1', rate: 50 }
        ],
        [
          { name: '캐릭터 기준 9레벨 당 STR +1', rate: 50 },
          { name: 'DEX +9%', rate: 50 }
        ],
        [{ name: 'DEX +9%', rate: 100 }]
      ]
    }
    // 9레벨 당 +1 목표: 1줄 9레벨당+2(0.5)는 모두 통과, 1줄 10레벨당+1(0.5)은 2줄 9레벨당+1(0.5)일 때만 통과 → 0.75
    expect(
      getLineTargetProbability(perLevelTable, ['캐릭터 기준 9레벨 당 STR +1', '', ''])
    ).toBeCloseTo(0.75, 12)

    // 피격 후 무적시간 +2초 (+3초도 이상으로 인정, 한 줄 제한 재정규화 포함)
    const invincibleTable: PotentialOptionTable = {
      lines: [
        [
          { name: '피격 후 무적시간 +3초', rate: 50 },
          { name: 'STR +12%', rate: 50 }
        ],
        [
          { name: '피격 후 무적시간 +1초', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ],
        [{ name: 'STR +9%', rate: 100 }]
      ]
    }
    expect(
      getLineTargetProbability(invincibleTable, ['피격 후 무적시간 +2초', 'STR +18%', ''])
    ).toBeCloseTo(0.5, 12)

    // 비수치 스킬 옵션: 정확히 같은 스킬만 인정, 1줄 제한으로 2줄 선택은 불가능(0)
    const skillTable: PotentialOptionTable = {
      lines: [
        [
          { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 50 },
          { name: '<쓸만한 하이퍼 바디> 스킬 사용 가능', rate: 50 }
        ],
        [
          { name: '<쓸만한 샤프 아이즈> 스킬 사용 가능', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ],
        [{ name: 'STR +9%', rate: 100 }]
      ]
    }
    // 1줄 쓸샾(0.5) → 2줄은 쓸만한 스킬 빠져 STR +9% 100%, 3줄 STR +9% 100% → 성공 (0.5)
    // 1줄 쓸바(0.5) → 2줄 쓸만한 스킬 빠져 쓸샾 불가 → 0
    expect(
      getLineTargetProbability(skillTable, ['<쓸만한 샤프 아이즈> 스킬 사용 가능', 'STR +9%', ''])
    ).toBeCloseTo(0.5, 12)
    expect(
      getLineTargetProbability(skillTable, [
        '<쓸만한 샤프 아이즈> 스킬 사용 가능',
        '<쓸만한 샤프 아이즈> 스킬 사용 가능',
        ''
      ])
    ).toBe(0)

    // 복합 수치 옵션(피격 시 확률 데미지 무시): 정확 일치로 비교
    const compoundTable: PotentialOptionTable = {
      lines: [
        [
          { name: '피격 시 5% 확률로 데미지의 20% 무시', rate: 50 },
          { name: '피격 시 10% 확률로 데미지의 40% 무시', rate: 50 }
        ],
        [{ name: 'STR +9%', rate: 100 }],
        [{ name: 'STR +9%', rate: 100 }]
      ]
    }
    expect(
      getLineTargetProbability(compoundTable, ['피격 시 5% 확률로 데미지의 20% 무시'])
    ).toBeCloseTo(0.5, 12)

    // 음수 % 감소 옵션(모든 스킬의 MP 소모 -15% / -30%)
    const mpCostTable: PotentialOptionTable = {
      lines: [
        [
          { name: '모든 스킬의 MP 소모 -30%', rate: 50 },
          { name: '모든 스킬의 MP 소모 -15%', rate: 50 }
        ],
        [
          { name: '모든 스킬의 MP 소모 -15%', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ],
        [{ name: 'STR +9%', rate: 100 }]
      ]
    }
    // -30% 이상: 1줄 -30%(0.5) 모두 통과 + 1줄 -15%(0.5) × 2줄 -15%(0.5) = 0.75
    expect(getLineTargetProbability(mpCostTable, ['모든 스킬의 MP 소모 -30%', '', ''])).toBeCloseTo(
      0.75,
      12
    )
  })

  it('프라임 큐브는 고정된 첫 번째 줄의 한도 묶음만 반영하고 2·3번째 줄 목표로 계산한다', () => {
    const primeTable: PotentialOptionTable = {
      lines: [
        [{ name: 'DEX +12%', rate: 100 }],
        [
          { name: 'STR +9%', rate: 50 },
          { name: '올스탯 +9%', rate: 50 }
        ],
        [
          { name: 'STR +9%', rate: 50 },
          { name: 'DEX +9%', rate: 50 }
        ]
      ]
    }
    // 첫 번째 줄이 올스탯 +9%로 고정돼 있어도, 2·3번째 줄 목표 ['STR +9%', 'STR +9%']는 2·3번째 줄 합 STR 18% 이상으로 계산한다
    // 2줄은 STR 9% 또는 올스탯 9%(100%), 3줄은 STR 9%(50%) → 0.5
    expect(
      getLineTargetProbability(primeTable, ['STR +9%', 'STR +9%'], {
        fixedFirstLine: true,
        fixedFirstOption: '올스탯 +9%'
      })
    ).toBeCloseTo(0.5, 12)

    // 첫 번째 줄이 한 줄 제한 옵션(쓸만한 스킬)이면 2·3번째 줄에서 쓸만한 스킬이 빠지고 재정규화된다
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
      getLineTargetProbability(limitTable, ['STR +9%', 'STR +9%'], {
        fixedFirstLine: true,
        fixedFirstOption: '<쓸만한 샤프 아이즈> 스킬 사용 가능'
      })
    ).toBeCloseTo(1, 12)
    expect(
      getLineTargetProbability(limitTable, ['<쓸만한 하이퍼 바디> 스킬 사용 가능'], {
        fixedFirstLine: true,
        fixedFirstOption: '<쓸만한 샤프 아이즈> 스킬 사용 가능'
      })
    ).toBe(0)
    expect(
      getLineTargetProbability({ lines: [[{ name: 'STR +12%', rate: 100 }]] }, ['STR +9%'], {
        fixedFirstLine: true,
        fixedFirstOption: 'STR +12%'
      })
    ).toBe(0)

    // 2줄 제한 한도 묶음(피격 시 데미지 무시 max 2): 첫 줄이 이미 1줄을 차지하면 2·3줄에서 최대 1줄만 더 나올 수 있다
    const maxTwoTable: PotentialOptionTable = {
      lines: [
        [{ name: '피격 시 5% 확률로 데미지의 20% 무시', rate: 100 }],
        [
          { name: '피격 시 5% 확률로 데미지의 20% 무시', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ],
        [
          { name: '피격 시 5% 확률로 데미지의 20% 무시', rate: 50 },
          { name: 'STR +9%', rate: 50 }
        ]
      ]
    }
    // 첫 줄 1회 + 2줄 데미지 무시(0.5) → 3줄은 한도 2를 채워 STR +9%만 남아 100%
    // 첫 줄 1회 + 2줄 STR +9%(0.5) → 3줄 데미지 무시(0.5)
    // 합계: 2·3줄에 데미지 무시 1줄 + STR +9% 1줄이 뜰 확률 = 0.5 × 1 + 0.5 × 0.5 = 0.75
    expect(
      getLineTargetProbability(maxTwoTable, ['피격 시 5% 확률로 데미지의 20% 무시', 'STR +9%'], {
        fixedFirstLine: true,
        fixedFirstOption: '피격 시 5% 확률로 데미지의 20% 무시'
      })
    ).toBeCloseTo(0.75, 12)
    // 2·3줄 모두 데미지 무시는 총 3줄(한도 2 초과)이므로 불가능 → 0
    expect(
      getLineTargetProbability(
        maxTwoTable,
        ['피격 시 5% 확률로 데미지의 20% 무시', '피격 시 5% 확률로 데미지의 20% 무시'],
        {
          fixedFirstLine: true,
          fixedFirstOption: '피격 시 5% 확률로 데미지의 20% 무시'
        }
      )
    ).toBe(0)
  })
})

describe('pruneLineTargetsForTable', () => {
  const lv200Table: PotentialOptionTable = {
    lines: [
      [{ name: 'STR +12%', rate: 100 }],
      [{ name: 'STR +9%', rate: 100 }],
      [{ name: 'STR +9%', rate: 100 }]
    ]
  }
  const lv250Table: PotentialOptionTable = {
    lines: [
      [{ name: 'STR +13%', rate: 100 }],
      [{ name: 'STR +10%', rate: 100 }],
      [{ name: 'STR +9%', rate: 100 }]
    ]
  }

  it('새 확률표의 해당 줄에 없는 목표만 비우고, 프라임 큐브는 1줄을 비우며, 빈 표·null에서는 기존 선택을 유지한다', () => {
    expect(pruneLineTargetsForTable(['STR +12%', 'STR +9%', 'STR +9%'], lv200Table)).toEqual([
      'STR +12%',
      'STR +9%',
      'STR +9%'
    ])
    // Lv.200 → Lv.250: 1·2줄은 없는 옵션이라 비우고, 3줄 STR +9%만 유지
    expect(pruneLineTargetsForTable(['STR +12%', 'STR +9%', 'STR +9%'], lv250Table)).toEqual([
      '',
      '',
      'STR +9%'
    ])
    // 프라임 큐브(fixedFirstLine): 1번째 줄은 비우고 2·3번째 줄만 유지
    expect(pruneLineTargetsForTable(['STR +12%', 'STR +9%', 'STR +9%'], lv200Table, true)).toEqual([
      '',
      'STR +9%',
      'STR +9%'
    ])
    // 빈 표(noOptionData)나 null(로딩/오류)에서는 기존 선택을 유지해 화면에서 직접 해제·복구 가능
    expect(pruneLineTargetsForTable(['STR +12%', '', ''], { lines: [] })).toEqual([
      'STR +12%',
      '',
      ''
    ])
    expect(pruneLineTargetsForTable(['STR +12%', '', ''], null)).toEqual(['STR +12%', '', ''])
  })
})
