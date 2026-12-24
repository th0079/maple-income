// 보스 가격·목록의 단일 원천. 게임 패치 때 이 파일만 고친다 (Main/Renderer 공용)
import rawData from './data/boss_data.json'
import type {
  BossPriceOverride,
  BossPriceOverrides,
  BossTemplate,
  Difficulty,
  ResetType,
  SeasonBossDifficultyPrices,
  SeasonBossPrices
} from './types'

export type { SeasonBossDifficultyPrices, SeasonBossPrices }

/** 예전 단일 시즌 보스 이름 (마이그레이션·하위 호환용) */
export const LEGACY_SEASON_BOSS_NAME = '시즌 보스'

/** 현재 시즌 보스 이름 (예전 '시즌 보스' 데이터·가격 호환 대상) */
export const CURRENT_SEASON_BOSS_NAME = '메이린'

function buildBossTemplates(): BossTemplate[] {
  const templates: BossTemplate[] = []
  for (const resetType of ['daily', 'weekly', 'monthly', 'seasonal'] as ResetType[]) {
    const entries =
      (
        rawData.boss_data as Record<
          string,
          Array<{ name: string; difficulty: string; price: number; multiplier: number }>
        >
      )[resetType] ?? []

    for (const entry of entries) {
      templates.push({
        name: entry.name,
        difficulty: entry.difficulty as BossTemplate['difficulty'],
        price: entry.price,
        multiplier: entry.multiplier,
        resetType
      })
    }
  }

  return templates
}

export function bossKey(name: string, difficulty: string): string {
  return `${name}__${difficulty}`
}

// 템플릿은 모든 곳이 공유하므로 얼려 둔다 (시즌 보스 가격은 buildBossMap으로 새 맵을 만든다)
export const ALL_BOSSES: BossTemplate[] = buildBossTemplates().map((template) =>
  Object.freeze(template)
)

export const BOSS_MAP: Map<string, BossTemplate> = new Map(
  ALL_BOSSES.map((boss) => [bossKey(boss.name, boss.difficulty), boss])
)

/** 등록된 시즌 보스 이름 목록 (boss_data.json 순서) */
export const SEASONAL_BOSS_NAMES: readonly string[] = [
  ...new Set(ALL_BOSSES.filter((boss) => boss.resetType === 'seasonal').map((boss) => boss.name))
]

/**
 * 시즌 보스에 보상을 받고 입장할 수 있는 마지막 날 (KST, 그날 23:59까지). 모두 수요일이라 주차 경계와 같다.
 * 새 시즌 보스를 추가할 때 공지의 입장 종료일을 함께 넣는다 (없으면 끝나지 않은 시즌으로 본다)
 */
const SEASON_BOSS_LAST_DAY: Readonly<Record<string, string>> = {
  // 공지로 확인한 날짜가 아니라 다음 시즌 보스(메이린)가 나오기 전날이다 — 지난 시즌인지 가리는 데만 쓴다
  카이: '2026-06-17',
  // 2026-12-17 챌린저스 월드에 다시 열린 메이린(노멀 260레벨)은 미션용이라 보상이 없다. 시즌이 이어진 것이 아니다
  메이린: '2026-09-16',
  힐데: '2027-03-17'
}

/** 그 날짜(KST YYYY-MM-DD, 주차 키도 된다)에 이미 끝난 시즌 보스인지. 시즌 보스가 아니면 false */
export function isSeasonBossOver(bossName: string, kstDate: string): boolean {
  const lastDay = SEASON_BOSS_LAST_DAY[bossName]
  return lastDay !== undefined && kstDate > lastDay
}

export const CHARACTER_WEEKLY_BOSS_LIMIT = 12

export interface NormalizedSeasonBossPrices {
  byBoss: Record<string, { normal: number; hard: number; extreme: number }>
}

/** 0은 입력하지 않은 값이다 (앱 기본 가격을 쓴다) */
function toValidSeasonPrice(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) return undefined
  return Math.floor(value)
}

/**
 * 설정의 시즌 보스 가격에서 사용자가 직접 넣은 특정 보스·난이도의 가격을 꺼낸다 (없거나 0이면 undefined → 앱 기본 가격).
 * `byBoss[bossName]`을 우선 쓰고, 없으면 예전 단일 '시즌 보스' 형식(`normal`/`hard`)을 현재 시즌 보스(메이린)로 호환한다.
 */
export function resolveSeasonBossPrice(
  seasonPrices: SeasonBossPrices | undefined,
  bossName: string,
  difficulty: Difficulty
): number | undefined {
  if (!seasonPrices) return undefined
  const field =
    difficulty === '노멀'
      ? 'normal'
      : difficulty === '하드'
        ? 'hard'
        : difficulty === '익스트림'
          ? 'extreme'
          : null
  if (!field) return undefined

  const perBoss = toValidSeasonPrice(seasonPrices.byBoss?.[bossName]?.[field])
  if (perBoss !== undefined) return perBoss

  if (bossName === CURRENT_SEASON_BOSS_NAME) {
    const legacyByBoss = toValidSeasonPrice(seasonPrices.byBoss?.[LEGACY_SEASON_BOSS_NAME]?.[field])
    if (legacyByBoss !== undefined) return legacyByBoss
    const legacy = field === 'extreme' ? undefined : toValidSeasonPrice(seasonPrices[field])
    if (legacy !== undefined) return legacy
  }

  return undefined
}

/**
 * 시즌 보스 가격 설정을 보스별 정규화 형태(`{ byBoss }`)로 맞춘다.
 * 등록된 시즌 보스는 모두 포함(입력하지 않았으면 0)하고, 예전 `{ normal, hard }` 형식은 현재 시즌 보스(메이린)로 옮긴다.
 */
export function normalizeSeasonBossPrices(
  seasonPrices?: SeasonBossPrices
): NormalizedSeasonBossPrices {
  const byBoss: NormalizedSeasonBossPrices['byBoss'] = {}

  for (const name of SEASONAL_BOSS_NAMES) {
    byBoss[name] = {
      normal: resolveSeasonBossPrice(seasonPrices, name, '노멀') ?? 0,
      hard: resolveSeasonBossPrice(seasonPrices, name, '하드') ?? 0,
      extreme: resolveSeasonBossPrice(seasonPrices, name, '익스트림') ?? 0
    }
  }

  // 등록 목록 외에 저장돼 있던 커스텀 키가 있으면 유효한 숫자만 남긴다 (레거시 '시즌 보스' 키는 제외)
  if (seasonPrices?.byBoss && typeof seasonPrices.byBoss === 'object') {
    for (const [name, entry] of Object.entries(seasonPrices.byBoss)) {
      if (name in byBoss || name === LEGACY_SEASON_BOSS_NAME || !entry) continue
      const normal = toValidSeasonPrice(entry.normal) ?? 0
      const hard = toValidSeasonPrice(entry.hard) ?? 0
      const extreme = toValidSeasonPrice(entry.extreme) ?? 0
      if (normal > 0 || hard > 0 || extreme > 0) {
        byBoss[name] = { normal, hard, extreme }
      }
    }
  }

  return { byBoss }
}

/** 앱 기본 가격과 다르게 직접 넣은 시즌 보스 가격 개수 */
export function countSeasonBossPriceOverrides(seasonPrices: SeasonBossPrices | undefined): number {
  return ALL_BOSSES.filter((boss) => {
    if (boss.resetType !== 'seasonal') return false
    const price = resolveSeasonBossPrice(seasonPrices, boss.name, boss.difficulty)
    return price !== undefined && price !== boss.price
  }).length
}

/**
 * 직접 넣은 가격을 쓸 수 있는지: 시즌 보스가 아닌 등록된 보스이고, 가격이 0보다 큰 숫자이며,
 * 넣을 때의 앱 기본 가격이 지금 앱 기본 가격과 같을 때만 (앱이 업데이트되어 기본 가격이 바뀌면 쓰지 않는다)
 */
export function isActivePriceOverride(
  key: string,
  override: BossPriceOverride | undefined
): boolean {
  const template = BOSS_MAP.get(key)
  if (!template || template.resetType === 'seasonal' || !override) return false
  const { price, basePrice } = override
  return (
    typeof price === 'number' && Number.isFinite(price) && price > 0 && basePrice === template.price
  )
}

/** 더는 쓰지 않는 직접 입력 가격 (앱 기본 가격이 바뀌었거나, 없는 보스이거나, 값이 잘못됨) */
export function staleBossPriceOverrideKeys(overrides: BossPriceOverrides | undefined): string[] {
  return Object.keys(overrides ?? {}).filter((key) => !isActivePriceOverride(key, overrides?.[key]))
}

/**
 * 설정의 시즌 보스 가격과 직접 넣은 결정 가격을 반영한 보스 맵. 기본 BOSS_MAP과 템플릿은 바꾸지 않고,
 * 가격이 바뀌는 템플릿만 복사해 덮은 새 맵을 돌려준다. 수익 계산(화면·주간 결산)에는 이 맵을 넘긴다.
 */
export function buildBossMap(
  seasonPrices?: SeasonBossPrices,
  priceOverrides?: BossPriceOverrides
): Map<string, BossTemplate> {
  const map = new Map(BOSS_MAP)
  for (const [key, override] of Object.entries(priceOverrides ?? {})) {
    const template = BOSS_MAP.get(key)
    if (template && isActivePriceOverride(key, override)) {
      map.set(key, { ...template, price: override.price })
    }
  }
  for (const template of ALL_BOSSES) {
    if (template.resetType !== 'seasonal') continue
    const price = resolveSeasonBossPrice(seasonPrices, template.name, template.difficulty)
    if (price !== undefined) {
      map.set(bossKey(template.name, template.difficulty), { ...template, price })
    }
  }
  return map
}
