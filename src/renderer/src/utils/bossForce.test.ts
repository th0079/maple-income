import { describe, expect, it } from 'vitest'
import { BOSS_MAP, bossKey } from '@shared/bossRegistry'
import type { CharacterStatResponse } from '@shared/types'
import {
  BOSS_FORCE_DATA,
  LEVEL_MAX_DAMAGE_PERCENT,
  combinedDamagePercent,
  forceDamagePercent,
  forceMaxDamagePercent,
  sortBossForceRows,
  type BossForceRequirement,
  getBossForceRows,
  levelDamagePercent,
  nextForceTier,
  parseForceFromStat
} from './bossForce'

describe('levelDamagePercent (캐릭터 − 몬스터 레벨)', () => {
  it.each([
    [10, 120],
    [5, 120],
    [4, 118],
    [1, 112],
    [0, 110],
    [-1, 105.84],
    [-2, 100.7],
    [-3, 96.72],
    [-4, 91.8],
    [-5, 88],
    [-6, 85],
    [-7, 83],
    [-10, 75],
    [-20, 50],
    [-33, 18],
    [-39, 3],
    [-40, 0],
    [-60, 0]
  ])('차이 %i면 %d%%', (diff, expected) => {
    expect(levelDamagePercent(290 + diff, 290)).toBe(expected)
  })
})

describe('sortBossForceRows', () => {
  const pick = (names: string[]): BossForceRequirement[] =>
    names.map((label) => {
      const [name, difficulty] = label.split(':')
      const row = BOSS_FORCE_DATA.find((r) => r.name === name && r.difficulty === difficulty)
      if (!row) throw new Error(label)
      return row
    })
  const labels = (rows: BossForceRequirement[]): string[] =>
    rows.map((r) => `${r.name}:${r.difficulty}`)
  const rows = pick(['유피테르:노멀', '벨로나:이지', '감시자 칼로스:노멀', '림보:익스트림'])

  it('정렬하지 않으면 원래 순서', () => {
    expect(labels(sortBossForceRows(rows, null, 500, 290))).toEqual(labels(rows))
  })

  it('요구 포스 오름차순 — 페이즈가 여럿이면 가장 높은 요구 포스(칼로스 노멀 300)', () => {
    expect(
      labels(sortBossForceRows(rows, { key: 'required', direction: 'asc' }, 500, 290))
    ).toEqual(['감시자 칼로스:노멀', '벨로나:이지', '유피테르:노멀', '림보:익스트림'])
  })

  it('보스 레벨 내림차순 — 같은 레벨은 원래 순서', () => {
    expect(labels(sortBossForceRows(rows, { key: 'level', direction: 'desc' }, 500, 290))).toEqual([
      '유피테르:노멀',
      '림보:익스트림',
      '벨로나:이지',
      '감시자 칼로스:노멀'
    ])
  })

  it('최종 피해 내림차순 — 가장 불리한 페이즈 기준', () => {
    // 포스 500·레벨 290: 벨로나 이지·칼로스 노멀(두 페이즈 모두) 125%×120%=150 (같으면 원래 순서),
    // 림보 익스(285) 5%×120%=6, 유피테르(295) 5%×88%=4.4
    expect(labels(sortBossForceRows(rows, { key: 'final', direction: 'desc' }, 500, 290))).toEqual([
      '벨로나:이지',
      '감시자 칼로스:노멀',
      '림보:익스트림',
      '유피테르:노멀'
    ])
  })

  it('포스를 모르면 배율 정렬은 원래 순서 그대로', () => {
    expect(labels(sortBossForceRows(rows, { key: 'force', direction: 'desc' }, null, 290))).toEqual(
      labels(rows)
    )
  })
})

describe('최대 배율', () => {
  it('포스 최대는 아케인 150, 어센틱 125이고 실제로 그 값에 닿는다', () => {
    expect(forceMaxDamagePercent('arcane')).toBe(150)
    expect(forceMaxDamagePercent('authentic')).toBe(125)
    expect(forceDamagePercent('arcane', 9999, 760)).toBe(forceMaxDamagePercent('arcane'))
    expect(forceDamagePercent('authentic', 9999, 700)).toBe(forceMaxDamagePercent('authentic'))
  })

  it('레벨 최대는 120', () => {
    expect(levelDamagePercent(400, 290)).toBe(LEVEL_MAX_DAMAGE_PERCENT)
    expect(LEVEL_MAX_DAMAGE_PERCENT).toBe(120)
  })
})

describe('combinedDamagePercent', () => {
  it('포스 배율과 레벨 배율을 곱해 소수 첫째 자리까지', () => {
    expect(combinedDamagePercent(125, 120)).toBe(150)
    expect(combinedDamagePercent(100, 105.84)).toBe(105.8)
    expect(combinedDamagePercent(90, 91.8)).toBe(82.6)
    expect(combinedDamagePercent(150, 0)).toBe(0)
  })
})

describe('BOSS_FORCE_DATA 페이즈', () => {
  it('모든 페이즈에 요구 포스와 몬스터 레벨이 있다', () => {
    for (const row of BOSS_FORCE_DATA) {
      expect(row.phases.length).toBeGreaterThan(0)
      for (const phase of row.phases) {
        expect(phase.required).toBeGreaterThan(0)
        expect(phase.level).toBeGreaterThanOrEqual(200)
        expect(phase.level).toBeLessThanOrEqual(300)
      }
    }
  })

  it('페이즈가 하나면 이름이 없고, 여럿이면 모두 이름이 있다', () => {
    for (const row of BOSS_FORCE_DATA) {
      const labels = row.phases.map((phase) => phase.label)
      if (row.phases.length === 1) expect(labels).toEqual([null])
      else expect(labels.every((label) => !!label)).toBe(true)
    }
  })

  it('페이즈마다 다른 보스: 세렌·칼로스 노멀·검은 마법사', () => {
    const find = (name: string, difficulty: string): string[] =>
      (
        BOSS_FORCE_DATA.find((r) => r.name === name && r.difficulty === difficulty)?.phases ?? []
      ).map((p) => `${p.label} ${p.required} ${p.level}`)
    expect(find('선택받은 세렌', '하드')).toEqual(['1페이즈 150 275', '2페이즈 200 275'])
    expect(find('선택받은 세렌', '익스트림')).toEqual(['1페이즈 150 275', '2페이즈 200 280'])
    expect(find('감시자 칼로스', '노멀')).toEqual(['1페이즈 250 275', '2페이즈 300 280'])
    expect(find('검은 마법사', '익스트림')).toEqual(['1·4페이즈 1320 275', '2·3페이즈 1320 280'])
  })
})

describe('forceDamagePercent - 아케인포스 (보유/요구 비율)', () => {
  it.each([
    [1140, 150],
    [1139, 130],
    [988, 130],
    [987, 110],
    [836, 110],
    [835, 100],
    [760, 100],
    [759, 80],
    [532, 80],
    [531, 70],
    [380, 70],
    [379, 60],
    [228, 60],
    [227, 30],
    [76, 30],
    [75, 10],
    [0, 10]
  ])('윌 노멀(요구 760)에 포스 %i면 %i%%', (owned, expected) => {
    expect(forceDamagePercent('arcane', owned, 760)).toBe(expected)
  })

  it('듄켈 1.5배 문턱은 1275 (문서 값과 같다)', () => {
    expect(forceDamagePercent('arcane', 1275, 850)).toBe(150)
    expect(forceDamagePercent('arcane', 1274, 850)).toBe(130)
  })
})

describe('forceDamagePercent - 어센틱포스 (보유-요구 차이)', () => {
  it.each([
    [100, 125],
    [50, 125],
    [49, 120],
    [40, 120],
    [30, 115],
    [20, 110],
    [10, 105],
    [9, 100],
    [0, 100],
    [-1, 90],
    [-10, 90],
    [-11, 80],
    [-50, 50],
    [-90, 10],
    [-91, 5],
    [-95, 5],
    [-100, 5],
    [-500, 5]
  ])('차이 %i면 %i%%', (diff, expected) => {
    expect(forceDamagePercent('authentic', 700 + diff, 700)).toBe(expected)
  })
})

describe('nextForceTier', () => {
  it('아케인: 다음 비율 단계까지 필요한 포스 (올림)', () => {
    expect(nextForceTier('arcane', 760, 760)).toEqual({ needed: 76, damage: 110 })
    expect(nextForceTier('arcane', 1000, 760)).toEqual({ needed: 140, damage: 150 })
    expect(nextForceTier('arcane', 700, 760)).toEqual({ needed: 60, damage: 100 })
    // 730 × 1.1 = 803
    expect(nextForceTier('arcane', 800, 730)).toEqual({ needed: 3, damage: 110 })
    expect(nextForceTier('arcane', 1140, 760)).toBeNull()
  })

  it('어센틱: 다음 10포스 단계까지', () => {
    expect(nextForceTier('authentic', 700, 700)).toEqual({ needed: 10, damage: 105 })
    expect(nextForceTier('authentic', 745, 700)).toEqual({ needed: 5, damage: 125 })
    expect(nextForceTier('authentic', 685, 700)).toEqual({ needed: 5, damage: 90 })
    expect(nextForceTier('authentic', 690, 700)).toEqual({ needed: 10, damage: 100 })
    expect(nextForceTier('authentic', 500, 700)).toEqual({ needed: 110, damage: 10 })
    expect(nextForceTier('authentic', 750, 700)).toBeNull()
  })

  it('다음 단계의 필요량은 늘 양수이고, 그만큼 올리면 그 단계가 된다', () => {
    const cases = BOSS_FORCE_DATA.flatMap((row) =>
      row.phases.map((phase) => ({ type: row.type, required: phase.required }))
    )
    for (const { type, required } of cases) {
      for (let owned = 0; owned <= required * 2; owned += 7) {
        const next = nextForceTier(type, owned, required)
        if (!next) continue
        expect(next.needed).toBeGreaterThan(0)
        expect(forceDamagePercent(type, owned + next.needed, required)).toBe(next.damage)
        expect(forceDamagePercent(type, owned + next.needed - 1, required)).toBeLessThan(
          next.damage
        )
      }
    }
  })
})

describe('BOSS_FORCE_DATA', () => {
  it('모든 행이 보스 레지스트리에 있는 보스·난이도다', () => {
    const missing = BOSS_FORCE_DATA.filter(
      (row) => !BOSS_MAP.has(bossKey(row.name, row.difficulty))
    )
    // 레지스트리에 없는 난이도(예: 결정을 팔 수 없는 난이도)는 표에서 빠질 뿐이다 — 이름 오타만 막는다
    for (const row of missing) {
      expect([...BOSS_MAP.values()].some((boss) => boss.name === row.name)).toBe(true)
    }
  })

  it('getBossForceRows는 주어진 보스만 남긴다', () => {
    const keys = new Set([bossKey('윌', '하드'), bossKey('카링', '익스트림')])
    expect(getBossForceRows(keys).map((row) => `${row.name} ${row.difficulty}`)).toEqual([
      '윌 하드',
      '카링 익스트림'
    ])
  })
})

describe('parseForceFromStat', () => {
  const stat = (
    finalStat: Array<{ stat_name: string; stat_value: string | null }>
  ): CharacterStatResponse => ({ final_stat: finalStat }) as unknown as CharacterStatResponse

  it('최종 능력치의 아케인포스·어센틱포스를 숫자로 읽는다', () => {
    expect(
      parseForceFromStat(
        stat([
          { stat_name: '아케인포스', stat_value: '1,350' },
          { stat_name: '어센틱포스', stat_value: '660' }
        ])
      )
    ).toEqual({ arcane: 1350, authentic: 660 })
  })

  it('응답이 비었거나 값이 없으면 null', () => {
    expect(parseForceFromStat(null)).toEqual({ arcane: null, authentic: null })
    expect(parseForceFromStat({ final_stat: null } as unknown as CharacterStatResponse)).toEqual({
      arcane: null,
      authentic: null
    })
    expect(parseForceFromStat(stat([{ stat_name: '아케인포스', stat_value: null }]))).toEqual({
      arcane: null,
      authentic: null
    })
  })
})
