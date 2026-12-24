import type { BossPriceOverrides, BossTemplate } from '@shared/types'
import {
  ALL_BOSSES,
  BOSS_MAP,
  CHARACTER_WEEKLY_BOSS_LIMIT,
  SEASONAL_BOSS_NAMES,
  bossKey,
  buildBossMap,
  countSeasonBossPriceOverrides,
  normalizeSeasonBossPrices,
  resolveSeasonBossPrice,
  type NormalizedSeasonBossPrices,
  type SeasonBossPrices
} from '@shared/bossRegistry'

// 보스 템플릿은 공용 레지스트리(@shared/bossRegistry)를 그대로 쓴다. 이 파일은 이미지·파티 인원 등 화면용 정보만 둔다
// BOSS_MAP에는 앱 기본 가격만 있다. 가격이 필요한 계산에는 getPricedBossMap(설정 가격) 또는 useBossMap()을 쓴다
export {
  ALL_BOSSES,
  BOSS_MAP,
  CHARACTER_WEEKLY_BOSS_LIMIT,
  SEASONAL_BOSS_NAMES,
  bossKey,
  countSeasonBossPriceOverrides,
  normalizeSeasonBossPrices,
  resolveSeasonBossPrice,
  type NormalizedSeasonBossPrices,
  type SeasonBossPrices
}

let pricedBossMapCache: { key: string; map: Map<string, BossTemplate> } | null = null

/** 설정의 시즌 보스 가격·직접 넣은 결정 가격을 반영한 보스 맵 (값이 같으면 같은 맵을 돌려준다) */
export function getPricedBossMap(
  seasonPrices?: SeasonBossPrices,
  priceOverrides?: BossPriceOverrides
): Map<string, BossTemplate> {
  const key = JSON.stringify([
    seasonPrices?.normal ?? null,
    seasonPrices?.hard ?? null,
    seasonPrices?.byBoss ?? null,
    priceOverrides ?? {}
  ])
  if (!pricedBossMapCache || pricedBossMapCache.key !== key) {
    pricedBossMapCache = { key, map: buildBossMap(seasonPrices, priceOverrides) }
  }
  return pricedBossMapCache.map
}

// 로컬 보스 썸네일 이미지 (resources/BossAsset 및 season 에서 복사된 assets)
const _bossModules = import.meta.glob<{ default: string }>(
  ['../assets/boss/*.webp', '../assets/boss/season/*.webp'],
  { eager: true }
)

// 파일명(공백 제거)으로 보스 이미지 URL 맵 구성
const _bossImageByFilename: Record<string, string> = {}
for (const [path, mod] of Object.entries(_bossModules)) {
  const filename = path.split('/').pop()!.replace('.webp', '')
  _bossImageByFilename[filename] = mod.default
}

// 보스명(표시 이름, 공백 포함) → 파일명(공백 없음) 매핑
const BOSS_FILE_MAP: Record<string, string> = {
  자쿰: '자쿰1',
  파풀라투스: '파풀라투스1',
  힐라: '힐라1',
  혼테일: '혼테일1',
  블러디퀸: '블러디퀸1',
  반반: '반반1',
  피에르: '피에르1',
  벨룸: '벨룸1',
  '반 레온': '반레온1',
  아카이럼: '아카이럼1',
  카웅: '카웅1',
  핑크빈: '핑크빈1',
  매그너스: '매그너스1',
  시그너스: '시그너스1',
  스우: '스우1',
  데미안: '데미안1',
  '가디언 엔젤 슬라임': '가디언엔젤슬라임1',
  루시드: '루시드1',
  윌: '윌1',
  더스크: '더스크1',
  듄켈: '듄켈1',
  '진 힐라': '진힐라1',
  '선택받은 세렌': '선택받은세렌1',
  '감시자 칼로스': '감시자칼로스1',
  '최초의 대적자': '최초의대적자1',
  카링: '카링1',
  '찬란한 흉성': '찬란한흉성1',
  발드릭스: '발드릭스1',
  림보: '림보1',
  유피테르: '유피테르1',
  벨로나: '벨로나1',
  '검은 마법사': '검은마법사1',
  메이린: '메이린1',
  카이: '카이1',
  힐데: '힐데1',
  // 예전 단일 시즌 보스 기록의 이미지 fallback
  '시즌 보스': '메이린1'
}

export const BOSS_IMAGE_URL: Record<string, string> = Object.fromEntries(
  Object.entries(BOSS_FILE_MAP).map(([bossName, filename]) => [
    bossName,
    _bossImageByFilename[filename] ?? ''
  ])
)

/**
 * 보스별 파티 최대 인원 수.
 * 특정 난이도 키(name__difficulty) 우선, 없으면 보스 이름 기준 적용.
 * 기본 최대 인원: 6인
 */
export const BOSS_MAX_PARTY: Record<string, number> = {
  '찬란한 흉성': 3,
  '최초의 대적자': 3,
  림보: 3,
  발드릭스: 3,
  유피테르: 3,
  벨로나: 3,
  스우__익스트림: 2,
  메이린: 1,
  카이: 1,
  힐데: 1
}

export function getMaxPartySize(bossName: string, difficulty: string): number {
  const specific = `${bossName}__${difficulty}`
  if (BOSS_MAX_PARTY[specific] !== undefined) return BOSS_MAX_PARTY[specific]
  if (BOSS_MAX_PARTY[bossName] !== undefined) return BOSS_MAX_PARTY[bossName]
  return 6
}

/**
 * 보스 입장 레벨 (공식 게임정보 '보스별 주요 보상' 표, 2026-10 확인:
 * https://maplestory.nexon.com/Guide/N23GameInformation/Articles/459 · 시즌 보스는 노멀 270 / 하드 280).
 * `이름__난이도`가 있으면 그 값, 없으면 `이름`(모든 난이도 같음).
 * 메이린 노멀은 270이 맞다 — 2026-12-17 공지의 260은 챌린저스 월드 미션용(보상 없음) 메이린에만 해당한다.
 */
export const BOSS_ENTRY_LEVEL: Record<string, number> = {
  자쿰__이지: 50,
  자쿰__노멀: 90,
  자쿰__카오스: 90,
  혼테일__이지: 130,
  혼테일__노멀: 130,
  혼테일__카오스: 135,
  파풀라투스__이지: 130,
  파풀라투스__노멀: 155,
  파풀라투스__카오스: 135,
  카웅: 180,
  힐라__노멀: 120,
  힐라__하드: 170,
  피에르__노멀: 125,
  피에르__카오스: 180,
  반반__노멀: 125,
  반반__카오스: 180,
  블러디퀸__노멀: 125,
  블러디퀸__카오스: 180,
  벨룸__노멀: 125,
  벨룸__카오스: 180,
  '반 레온': 125,
  아카이럼: 140,
  매그너스__이지: 115,
  매그너스__노멀: 155,
  매그너스__하드: 175,
  핑크빈__노멀: 160,
  핑크빈__카오스: 170,
  시그너스: 165,
  스우: 190,
  데미안: 190,
  '가디언 엔젤 슬라임': 190,
  루시드: 220,
  윌: 235,
  더스크: 245,
  '진 힐라': 250,
  듄켈: 255,
  '검은 마법사': 255,
  '선택받은 세렌': 260,
  '감시자 칼로스': 265,
  '최초의 대적자': 270,
  카링: 275,
  벨로나: 280,
  '찬란한 흉성': 280,
  림보: 285,
  발드릭스: 290,
  유피테르: 295,
  메이린__노멀: 270,
  메이린__하드: 280,
  카이__노멀: 270,
  카이__하드: 280,
  힐데__노멀: 270,
  힐데__하드: 280,
  힐데__익스트림: 285
}

/** 보스·난이도의 입장 레벨 (모르면 null) */
export function getBossEntryLevel(bossName: string, difficulty: string): number | null {
  return BOSS_ENTRY_LEVEL[bossKey(bossName, difficulty)] ?? BOSS_ENTRY_LEVEL[bossName] ?? null
}

export type BossPriceSort = 'desc' | 'asc'

/**
 * 보스 설정 목록 정렬: 기본 순(처음 열 때 — 게임 보스 목록의 거꾸로, 최신 보스가 위) / 기본 역순(게임 보스 목록 그대로)
 * / 결정 가격 높은 순 / 낮은 순
 */
export type BossListSort = 'default' | 'default-reverse' | BossPriceSort

/** 게임 보스 목록 순서 (보스 설정 목록의 기본 역순, 기본 순은 이 거꾸로). 여기 없는 보스는 맨 뒤에 데이터 순서대로 */
export const BOSS_GAME_ORDER: readonly string[] = [
  '발록',
  '자쿰',
  '매그너스',
  '힐라',
  '카웅',
  '파풀라투스',
  '피에르',
  '반반',
  '블러디퀸',
  '벨룸',
  '반 레온',
  '혼테일',
  '아카이럼',
  '핑크빈',
  '시그너스',
  '스우',
  '데미안',
  '가디언 엔젤 슬라임',
  '루시드',
  '윌',
  '더스크',
  '진 힐라',
  '듄켈',
  '검은 마법사',
  '선택받은 세렌',
  '감시자 칼로스',
  '최초의 대적자',
  '카링',
  '찬란한 흉성',
  '벨로나',
  '림보',
  '발드릭스',
  '유피테르'
]

/** 보스 이름을 게임 보스 목록 순서로 */
export function sortBossNamesByGameOrder(bosses: readonly BossTemplate[]): string[] {
  const rank = (name: string): number => {
    const index = BOSS_GAME_ORDER.indexOf(name)
    return index === -1 ? BOSS_GAME_ORDER.length : index
  }
  // 정렬은 안정적이라 목록에 없는 보스끼리는 데이터 순서를 지킨다
  return [...new Set(bosses.map((boss) => boss.name))].sort(
    (left, right) => rank(left) - rank(right)
  )
}

/** 보스 설정 목록 순서: 기본 순은 게임 보스 목록의 거꾸로(목록에 없는 새 보스가 맨 앞), 기본 역순은 그대로, 아니면 결정 가격 순 */
export function sortBossNames(
  bosses: readonly BossTemplate[],
  priceOf: (boss: BossTemplate) => number,
  sort: BossListSort
): string[] {
  if (sort === 'default') return sortBossNamesByGameOrder(bosses).reverse()
  if (sort === 'default-reverse') return sortBossNamesByGameOrder(bosses)
  return sortBossNamesByPrice(bosses, priceOf, sort)
}

/**
 * 보스 이름을 결정 가격 순으로 (보스 설정 목록의 '결정 가격 높은 순 / 낮은 순'). 보스마다 가장 비싼 난이도의 가격으로
 * 비교하고, 같으면 이름 순
 */
export function sortBossNamesByPrice(
  bosses: readonly BossTemplate[],
  priceOf: (boss: BossTemplate) => number,
  direction: BossPriceSort
): string[] {
  const highest = new Map<string, number>()
  for (const boss of bosses) {
    highest.set(boss.name, Math.max(highest.get(boss.name) ?? 0, priceOf(boss)))
  }
  const sign = direction === 'desc' ? -1 : 1
  return [...highest.keys()].sort(
    (left, right) =>
      sign * ((highest.get(left) ?? 0) - (highest.get(right) ?? 0)) ||
      left.localeCompare(right, 'ko')
  )
}
