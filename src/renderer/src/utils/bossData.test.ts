import { describe, expect, it } from 'vitest'
import type { BossTemplate } from '@shared/types'
import {
  ALL_BOSSES,
  BOSS_GAME_ORDER,
  BOSS_IMAGE_URL,
  getBossEntryLevel,
  getMaxPartySize,
  getPricedBossMap,
  sortBossNames,
  sortBossNamesByPrice
} from './bossData'

const boss = (
  name: string,
  difficulty: BossTemplate['difficulty'],
  price: number
): BossTemplate => ({
  name,
  difficulty,
  price,
  multiplier: 1,
  resetType: 'weekly'
})

describe('보스 입장 레벨 및 시즌 보스 정보', () => {
  it('난이도별 값이 있으면 그 값, 없으면 보스 공통 값', () => {
    expect(getBossEntryLevel('자쿰', '이지')).toBe(50)
    expect(getBossEntryLevel('자쿰', '카오스')).toBe(90)
    expect(getBossEntryLevel('매그너스', '하드')).toBe(175)
    expect(getBossEntryLevel('유피테르', '하드')).toBe(295)
    expect(getBossEntryLevel('메이린', '노멀')).toBe(270)
    expect(getBossEntryLevel('메이린', '하드')).toBe(280)
    expect(getBossEntryLevel('카이', '노멀')).toBe(270)
    expect(getBossEntryLevel('카이', '하드')).toBe(280)
    expect(getBossEntryLevel('힐데', '노멀')).toBe(270)
    expect(getBossEntryLevel('힐데', '하드')).toBe(280)
    expect(getBossEntryLevel('힐데', '익스트림')).toBe(285)
    expect(getMaxPartySize('힐데', '익스트림')).toBe(1)
  })

  it('등록된 보스·난이도 모두 입장 레벨이 있다 (새 보스를 넣으면 레벨도 넣는다)', () => {
    const missing = ALL_BOSSES.filter((b) => getBossEntryLevel(b.name, b.difficulty) === null).map(
      (b) => `${b.name} ${b.difficulty}`
    )
    expect(missing).toEqual([])
  })

  it('메이린·카이는 1인 전용이고 각각 썸네일 이미지와 개별 가격 캐시 갱신을 지원한다', () => {
    expect(getMaxPartySize('메이린', '노멀')).toBe(1)
    expect(getMaxPartySize('메이린', '하드')).toBe(1)
    expect(getMaxPartySize('카이', '노멀')).toBe(1)
    expect(getMaxPartySize('카이', '하드')).toBe(1)
    expect(BOSS_IMAGE_URL['메이린']).toBeTruthy()
    expect(BOSS_IMAGE_URL['카이']).toBeTruthy()

    const first = getPricedBossMap({
      byBoss: { 메이린: { normal: 100, hard: 200 }, 카이: { normal: 50, hard: 150 } }
    })
    const second = getPricedBossMap({
      byBoss: { 메이린: { normal: 100, hard: 200 }, 카이: { normal: 80, hard: 150 } }
    })
    expect(first).not.toBe(second)
    expect(first.get('카이__노멀')?.price).toBe(50)
    expect(second.get('카이__노멀')?.price).toBe(80)
  })
})

describe('결정 가격 순 정렬', () => {
  it('보스마다 가장 비싼 난이도의 가격으로 높은 순·낮은 순, 같으면 이름 순', () => {
    const bosses = [
      boss('카링', '이지', 3_2000_0000),
      boss('카링', '하드', 15_6000_0000),
      boss('세렌', '하드', 3_0200_0000),
      boss('세렌', '익스트림', 18_4000_0000),
      boss('윌', '하드', 7320_0000),
      boss('듄켈', '하드', 7320_0000)
    ]
    expect(sortBossNamesByPrice(bosses, (b) => b.price, 'desc')).toEqual([
      '세렌',
      '카링',
      '듄켈',
      '윌'
    ])
    expect(sortBossNamesByPrice(bosses, (b) => b.price, 'asc')).toEqual([
      '듄켈',
      '윌',
      '카링',
      '세렌'
    ])
    // 가격 수정이 있으면 그 가격으로
    expect(
      sortBossNamesByPrice(bosses, (b) => (b.name === '윌' ? 99_0000_0000 : b.price), 'desc')[0]
    ).toBe('윌')
  })
})

describe('기본 순·기본 역순 정렬 (보스 설정 처음은 기본 순)', () => {
  it('기본 역순은 게임 보스 목록 순서, 목록에 없는 보스는 맨 뒤에 데이터 순서대로', () => {
    const bosses = [
      boss('유피테르', '노멀', 1),
      boss('새 보스', '노멀', 9),
      boss('스우', '노멀', 1),
      boss('스우', '하드', 2),
      boss('찬란한 흉성', '노멀', 1),
      boss('자쿰', '카오스', 1),
      boss('벨로나', '노멀', 1)
    ]
    expect(sortBossNames(bosses, (b) => b.price, 'default-reverse')).toEqual([
      '자쿰',
      '스우',
      '찬란한 흉성',
      '벨로나',
      '유피테르',
      '새 보스'
    ])
    // 기본 순은 거꾸로 (최신 보스·목록에 없는 새 보스가 맨 앞)
    expect(sortBossNames(bosses, (b) => b.price, 'default')).toEqual([
      '새 보스',
      '유피테르',
      '벨로나',
      '찬란한 흉성',
      '스우',
      '자쿰'
    ])
    // 가격 순을 고르면 가격 순
    expect(sortBossNames(bosses, (b) => b.price, 'desc')[0]).toBe('새 보스')
  })

  it('시즌 보스 말고는 등록된 보스가 모두 게임 순서 목록에 있다 (새 보스를 넣으면 순서도 넣는다)', () => {
    const missing = [
      ...new Set(ALL_BOSSES.filter((b) => b.resetType !== 'seasonal').map((b) => b.name))
    ].filter((name) => !BOSS_GAME_ORDER.includes(name))
    expect(missing).toEqual([])
  })
})
