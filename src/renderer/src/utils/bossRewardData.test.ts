import { describe, expect, it } from 'vitest'
import type { Difficulty } from '@shared/types'
import { ALL_BOSSES } from '@shared/bossRegistry'
import { BOSS_DROPS_BY_DIFFICULTY } from './bossDropData'
import {
  BOSS_OTHER_REWARDS_BY_DIFFICULTY,
  getBossOtherRewardImage,
  getBossRewardSummary,
  BOSS_REWARD_AMOUNTS,
  BOSS_MEMENTO_CUBES,
  BOSS_UNIQUE_MATERIALS
} from './bossRewardData'

describe('bossRewardData', () => {
  it('그 밖의 보상은 보스 데이터에 있는 보스·난이도만 쓴다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_OTHER_REWARDS_BY_DIFFICULTY)) {
      const difficulties = new Set<string>(
        ALL_BOSSES.filter((entry) => entry.name === bossName).map((entry) => entry.difficulty)
      )
      for (const difficulty of Object.keys(byDifficulty)) {
        expect(difficulties.has(difficulty), `${bossName} ${difficulty}`).toBe(true)
      }
    }
  })

  it('그 밖의 보상은 모두 그림이 있고 사고팔 수 있는 드롭과 겹치지 않는다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_OTHER_REWARDS_BY_DIFFICULTY)) {
      for (const [difficulty, names] of Object.entries(byDifficulty)) {
        const tradeable = new Set(
          BOSS_DROPS_BY_DIFFICULTY[bossName]?.[difficulty as keyof typeof byDifficulty] ?? []
        )
        expect(new Set(names).size, `${bossName} ${difficulty} 중복`).toBe(names.length)
        for (const name of names) {
          expect(getBossOtherRewardImage(name), name).toBeTruthy()
          expect(tradeable.has(name), `${bossName} ${difficulty} ${name}`).toBe(false)
        }
      }
    }
  })

  it('영롱한 달빛 포션은 익스트림에서만 사고팔 수 있는 드롭으로 나온다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_DROPS_BY_DIFFICULTY)) {
      for (const [difficulty, names] of Object.entries(byDifficulty)) {
        if (names.includes('영롱한 달빛 포션')) expect(difficulty, bossName).toBe('익스트림')
      }
    }
  })

  it('보스 보상 말풍선은 주요 드롭·고유 재료·에리온·솔 에르다(가장 높은 단계 하나) 순이고 확인된 수량을 붙인다', () => {
    const summary = getBossRewardSummary('감시자 칼로스', '익스트림')
    expect(summary.map((item) => item.kind)).toEqual([
      ...summary.filter((item) => item.kind === 'drop').map(() => 'drop'),
      'material',
      'erion',
      'solErda'
    ])
    expect(summary.find((item) => item.kind === 'material')).toMatchObject({
      name: '남겨진 칼로스의 의지',
      count: 14
    })
    expect(summary.find((item) => item.kind === 'erion')?.count).toBe(180)
    expect(summary.find((item) => item.kind === 'solErda')).toMatchObject({
      name: '짙은 솔 에르다의 기운',
      count: 700
    })
    expect(summary.filter((item) => item.name.includes('솔 에르다'))).toHaveLength(1)
    expect(summary.every((item) => item.image)).toBe(true)
    expect(getBossRewardSummary('없는 보스', '노멀')).toEqual([])
  })

  it('수량표의 값은 모두 말풍선 목록에 나온다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_REWARD_AMOUNTS)) {
      for (const [difficulty, amounts] of Object.entries(byDifficulty)) {
        const summary = getBossRewardSummary(bossName, difficulty as Difficulty)
        const label = `${bossName} ${difficulty}`
        const countOf = (kind: string, name?: string): number | undefined =>
          summary.find((item) => item.kind === kind && (!name || item.name === name))?.count
        expect(countOf('solErda'), label).toBe(amounts.solErda)
        expect(countOf('erion'), label).toBe(amounts.erion)
        const materials = BOSS_UNIQUE_MATERIALS[bossName]
        if (amounts.fragment) {
          expect(materials?.fragment, label).toBeTruthy()
          expect(countOf('material', materials!.fragment), label).toBe(amounts.fragment)
        }
        if (amounts.material) {
          expect(materials?.material, label).toBeTruthy()
          expect(countOf('material', materials!.material), label).toBe(amounts.material)
        }
      }
    }
  })

  it('메멘토 큐브는 보스 데이터에 있는 보스·난이도에 수량과 함께 나온다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_MEMENTO_CUBES)) {
      const difficulties = new Set<string>(
        ALL_BOSSES.filter((entry) => entry.name === bossName).map((entry) => entry.difficulty)
      )
      for (const [difficulty, cubes] of Object.entries(byDifficulty)) {
        expect(difficulties.has(difficulty), `${bossName} ${difficulty}`).toBe(true)
        const summary = getBossRewardSummary(bossName, difficulty as Difficulty)
        for (const [cube, count] of Object.entries(cubes)) {
          const item = summary.find((entry) => entry.name === cube)
          expect(item, `${bossName} ${difficulty} ${cube}`).toMatchObject({ kind: 'cube', count })
          expect(item?.image, cube).toBeTruthy()
        }
      }
    }
  })

  it('메멘토 큐브 수량표의 큐브는 보상 정보 창에도 있다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_MEMENTO_CUBES)) {
      for (const [difficulty, cubes] of Object.entries(byDifficulty)) {
        const others = BOSS_OTHER_REWARDS_BY_DIFFICULTY[bossName]?.[difficulty as Difficulty] ?? []
        for (const cube of Object.keys(cubes)) {
          expect(others, `${bossName} ${difficulty}`).toContain(cube)
        }
      }
    }
    // 수량표에 없는 큐브는 0개라 나오지 않는다
    expect(
      getBossRewardSummary('진 힐라', '노멀').filter((item) => item.kind === 'cube')
    ).toMatchObject([{ name: '메멘토 브론즈 에디셔널 큐브', count: 5 }])
  })

  it('드롭 말고는 수량이 있는 보상만 넣고, 모든 보상에 그림이 있다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_OTHER_REWARDS_BY_DIFFICULTY)) {
      for (const difficulty of Object.keys(byDifficulty) as Difficulty[]) {
        for (const item of getBossRewardSummary(bossName, difficulty)) {
          expect(item.image, `${bossName} ${difficulty} ${item.name}`).toBeTruthy()
          if (item.kind !== 'drop') {
            expect(item.count ?? 0, `${bossName} ${difficulty} ${item.name}`).toBeGreaterThan(0)
          }
        }
      }
    }
  })

  it('시즌 보스는 솔 에르다의 기운과 하드 파편 수량이 나온다', () => {
    expect(getBossRewardSummary('메이린', '노멀')).toMatchObject([
      { name: '황금 메소 주머니', kind: 'drop', count: 30 },
      { name: '메이린의 하급 솔 에르다 조각 상자', kind: 'drop' },
      { name: '메이린의 칠흑의 장신구 상자', kind: 'drop' },
      { name: '솔 에르다의 기운', kind: 'solErda', count: 400 }
    ])
    expect(getBossRewardSummary('카이', '하드').slice(-2)).toMatchObject([
      { name: '불안정한 시간의 파편', kind: 'material', count: 2 },
      { name: '솔 에르다의 기운', kind: 'solErda', count: 550 }
    ])
  })

  it('힐데는 난이도별 보상이 모두 나오고 개수는 확인된 황금 메소 주머니에만 붙는다', () => {
    const pouchCounts = { 노멀: 20, 하드: 45, 익스트림: 75 } as const
    for (const [difficulty, count] of Object.entries(pouchCounts)) {
      const summary = getBossRewardSummary('힐데', difficulty as Difficulty)
      expect(summary.map((item) => item.name)).toEqual(
        BOSS_OTHER_REWARDS_BY_DIFFICULTY['힐데'][difficulty as Difficulty]
      )
      expect(summary.filter((item) => item.count !== undefined)).toMatchObject([
        { name: '황금 메소 주머니', count }
      ])
      expect(summary.at(-1)?.name).toBe(
        difficulty === '노멀' ? '솔 에르다의 기운' : '짙은 솔 에르다의 기운'
      )
    }
  })
})
