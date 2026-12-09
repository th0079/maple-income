import { describe, expect, it } from 'vitest'
import {
  BOSS_DROPS,
  BOSS_DROPS_BY_DIFFICULTY,
  ALL_DROP_ITEM_NAMES,
  RETIRED_BOSS_DROP_NAMES
} from './bossDropData'
import { BOSS_OTHER_REWARDS_BY_DIFFICULTY } from './bossRewardData'
import { ALL_BOSSES } from '@shared/bossRegistry'
import {
  getBossNamesWithDrops,
  getBossesForDropItem,
  getDropItemsForBoss,
  getDropsByDifficultyForBoss
} from '../registries/drop'

describe('bossDropData', () => {
  it('난이도별 드롭은 보스 데이터에 있는 보스·난이도만 쓴다', () => {
    for (const [bossName, byDifficulty] of Object.entries(BOSS_DROPS_BY_DIFFICULTY)) {
      const difficulties = new Set(
        ALL_BOSSES.filter((entry) => entry.name === bossName).map((entry) => entry.difficulty)
      )
      for (const difficulty of Object.keys(byDifficulty)) {
        expect(
          difficulties.has(difficulty as (typeof ALL_BOSSES)[number]['difficulty']),
          `${bossName} ${difficulty}`
        ).toBe(true)
      }
    }
  })

  it('보스 드롭 목록은 모든 난이도를 합친 중복 없는 목록이다', () => {
    expect(BOSS_DROPS['감시자 칼로스']).toEqual([
      '백옥의 보스 반지 상자',
      '생명의 연마석',
      '의지의 에테르넬 방어구 상자',
      '생명의 보스 반지 상자',
      '익셉셔널 해머 (눈장식)',
      '영롱한 달빛 포션'
    ])
  })

  it('보스 전용 재료는 드롭 목록에서 빼고 보상 정보의 그 밖의 보상에 둔다', () => {
    const others = new Set(
      Object.values(BOSS_OTHER_REWARDS_BY_DIFFICULTY).flatMap((byDifficulty) =>
        Object.values(byDifficulty).flat()
      )
    )
    for (const name of [
      '특수형 에너지 코어(S급)',
      '뒤틀린 낙인의 영혼석',
      '나비날개 물방울석',
      '코브웹 물방울석',
      '남겨진 칼로스의 의지',
      '이어진 고대의 결의'
    ]) {
      expect(ALL_DROP_ITEM_NAMES, name).not.toContain(name)
      expect(RETIRED_BOSS_DROP_NAMES, name).toContain(name)
      expect(others.has(name), name).toBe(true)
    }
  })

  it('더 이상 나오지 않는 환생의 불꽃·긍정의 혼돈 주문서는 없다', () => {
    expect(ALL_DROP_ITEM_NAMES.some((name) => /환생의 불꽃|긍정의 혼돈/.test(name))).toBe(false)
  })

  it('보스마다 난이도는 낮은 순이고 같은 난이도에 같은 아이템이 두 번 없다', () => {
    const rank = ['이지', '노멀', '하드', '카오스', '익스트림']
    for (const [bossName, byDifficulty] of Object.entries(BOSS_DROPS_BY_DIFFICULTY)) {
      const order = Object.keys(byDifficulty).map((difficulty) => rank.indexOf(difficulty))
      expect(order, bossName).toEqual([...order].sort((a, b) => a - b))
      for (const [difficulty, items] of Object.entries(byDifficulty)) {
        expect(new Set(items).size, `${bossName} ${difficulty}`).toBe(items.length)
      }
    }
  })

  it('난이도별 목록은 낮은 난이도부터 돌려준다', () => {
    expect(getDropsByDifficultyForBoss('스우').map((d) => d.difficulty)).toEqual([
      '노멀',
      '하드',
      '익스트림'
    ])
    expect(getDropsByDifficultyForBoss('없는 보스')).toEqual([])
  })

  it('드롭 아이템 불러오기는 일간 보스 난이도와 자쿰~매그너스를 뺀다', () => {
    const daily = new Set(
      ALL_BOSSES.filter((boss) => boss.resetType === 'daily').map(
        (boss) => `${boss.name}/${boss.difficulty}`
      )
    )
    for (const bossName of getBossNamesWithDrops()) {
      const entries = getDropsByDifficultyForBoss(bossName)
      expect(entries.length, bossName).toBeGreaterThan(0)
      for (const { difficulty } of entries) {
        expect(daily.has(`${bossName}/${difficulty}`), `${bossName} ${difficulty}`).toBe(false)
      }
    }
    // 스우 이전 보스(일간 보스·자쿰~매그너스)는 목록에서 빠진다
    expect(getBossNamesWithDrops()).toContain('스우')
    for (const bossName of [
      '자쿰',
      '혼테일',
      '파풀라투스',
      '힐라',
      '피에르',
      '반반',
      '블러디퀸',
      '벨룸',
      '반 레온',
      '아카이럼',
      '매그너스',
      '핑크빈',
      '시그너스'
    ]) {
      expect(getBossNamesWithDrops(), bossName).not.toContain(bossName)
      expect(getDropsByDifficultyForBoss(bossName), bossName).toEqual([])
    }
    expect(getDropItemsForBoss('자쿰')).toEqual([])
    // 이미 등록한 빠진 보스의 아이템은 계속 보스 드롭 아이템으로 본다
    expect(getBossesForDropItem('혼테일의 목걸이')).toEqual(['혼테일'])
    expect(getBossesForDropItem('분노한 자쿰의 벨트')).toEqual(['자쿰'])
  })
})
