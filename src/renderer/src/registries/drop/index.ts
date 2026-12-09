import type { Difficulty } from '@shared/types'
import { ALL_BOSSES } from '@shared/bossRegistry'
import { BOSS_DROPS, BOSS_DROPS_BY_DIFFICULTY } from '../../utils/bossDropData'

/** 일간 보스 (보스 이름/난이도) */
const DAILY_BOSS_KEYS = new Set(
  ALL_BOSSES.filter((boss) => boss.resetType === 'daily').map(
    (boss) => `${boss.name}/${boss.difficulty}`
  )
)

/** 드롭 아이템 불러오기에서 빼는 주간 보스 */
const IMPORT_EXCLUDED_BOSSES: ReadonlySet<string> = new Set([
  '자쿰',
  '파풀라투스',
  '피에르',
  '반반',
  '블러디퀸',
  '벨룸',
  '매그너스'
])

/** 드롭 아이템 불러오기에 보여 줄 보스·난이도별 드롭 (일간 보스 난이도와 IMPORT_EXCLUDED_BOSSES는 뺀다, 난이도 낮은 순) */
const IMPORTABLE_DROPS_BY_DIFFICULTY = new Map<
  string,
  { difficulty: Difficulty; items: string[] }[]
>(
  Object.entries(BOSS_DROPS_BY_DIFFICULTY)
    .filter(([bossName]) => !IMPORT_EXCLUDED_BOSSES.has(bossName))
    .map(
      ([bossName, byDifficulty]) =>
        [
          bossName,
          Object.entries(byDifficulty)
            .filter(([difficulty]) => !DAILY_BOSS_KEYS.has(`${bossName}/${difficulty}`))
            .map(([difficulty, items]) => ({ difficulty: difficulty as Difficulty, items }))
        ] as const
    )
    .filter(([, entries]) => entries.length > 0)
)

const BOSS_DROP_MAP = new Map<string, string[]>(
  Array.from(IMPORTABLE_DROPS_BY_DIFFICULTY, ([bossName, entries]) => [
    bossName,
    [...new Set(entries.flatMap((entry) => entry.items))]
  ])
)

const DROP_ITEM_TO_BOSSES_MAP = new Map<string, string[]>(
  Array.from(
    new Map<string, string[]>(
      Object.entries(BOSS_DROPS)
        .flatMap(([bossName, itemNames]) =>
          itemNames.map((itemName) => [itemName, bossName] as const)
        )
        .reduce<Map<string, string[]>>((map, [itemName, bossName]) => {
          const existing = map.get(itemName) ?? []
          existing.push(bossName)
          map.set(itemName, existing)
          return map
        }, new Map())
    ).entries()
  )
)

/** 드롭 아이템 불러오기의 보스 목록 (스우부터) */
export function getBossNamesWithDrops(): string[] {
  return Array.from(BOSS_DROP_MAP.keys())
}

/** 보스의 드롭 아이템 (일간 보스 난이도를 뺀 모든 난이도를 합친 목록) */
export function getDropItemsForBoss(bossName: string): string[] {
  return BOSS_DROP_MAP.get(bossName) ?? []
}

/** 보스의 난이도별 드롭 아이템 (일간 보스 난이도는 뺀다, 난이도 낮은 순) */
export function getDropsByDifficultyForBoss(
  bossName: string
): { difficulty: Difficulty; items: string[] }[] {
  return (IMPORTABLE_DROPS_BY_DIFFICULTY.get(bossName) ?? []).map(({ difficulty, items }) => ({
    difficulty,
    items: [...items]
  }))
}

export function getBossesForDropItem(itemName: string): string[] {
  return DROP_ITEM_TO_BOSSES_MAP.get(itemName) ?? []
}

/**
 * 드롭 아이템 설정 페이지의 빠른 등록 5대 핵심 카테고리 아이템 목록
 * (칠흑, 광휘, 연마석, 소울 에테르, 특수 스킬 반지, 익셉셔널 해머, 에테르넬 방어구)
 */
export const QUICK_REGISTER_ITEM_NAMES: readonly string[] = [
  // 칠흑의 보스 세트
  '루즈 컨트롤 머신 마크',
  '마력이 깃든 안대',
  '컴플리트 언더컨트롤',
  '몽환의 벨트',
  '고통의 근원',
  '커맨더 포스 이어링',
  '거대한 공포',
  '창세의 뱃지',
  '저주받은 마도서',
  '미트라의 분노',
  // 광휘의 보스 세트
  '근원의 속삭임',
  '황홀한 악몽',
  '죽음의 맹세',
  '불멸의 유산',
  '오만의 원죄',
  '굶주리는 핏빛 원혼',
  // 연마석
  '생명의 연마석',
  '신념의 연마석',
  // 소울 에테르
  '1단계 소울 에테르',
  '2단계 소울 에테르',
  '3단계 소울 에테르',
  '4단계 소울 에테르',
  // 특수 스킬 반지
  '리스트레인트 링 Lv4',
  '컨티뉴어스 링 Lv4',
  // 익셉셔널 해머
  '익셉셔널 해머 (얼굴장식)',
  '익셉셔널 해머 (눈장식)',
  '익셉셔널 해머 (벨트)',
  '익셉셔널 해머 (훈장)',
  '익셉셔널 해머 (귀고리)',
  '익셉셔널 해머 (포켓)',
  '익셉셔널 해머 (펜던트)',
  // 에테르넬 방어구
  '에테르넬 모자/상의/하의/견장 상자',
  '에테르넬 장갑/신발/망토 상자'
]

export function getQuickRegisterItemNames(): string[] {
  return [...QUICK_REGISTER_ITEM_NAMES]
}
