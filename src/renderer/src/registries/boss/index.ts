import type { BossTemplate, ResetType } from '@shared/types'
import { ALL_BOSSES, bossKey } from '@shared/bossRegistry'
import { BOSS_IMAGE_URL, getMaxPartySize } from '../../utils/bossData'

export type BossRegistryEntry = BossTemplate & {
  bossKey: string
  imageUrl: string
  maxPartySize: number
}

const BOSS_REGISTRY = new Map<string, BossRegistryEntry>(
  ALL_BOSSES.map((template) => [
    bossKey(template.name, template.difficulty),
    {
      ...template,
      bossKey: bossKey(template.name, template.difficulty),
      imageUrl: BOSS_IMAGE_URL[template.name] ?? '',
      maxPartySize: getMaxPartySize(template.name, template.difficulty)
    }
  ])
)

/**
 * 보스 정보(이미지·파티 인원 포함). 가격은 넘겨받은 맵에서 읽는다
 * (시즌 보스 가격을 반영하려면 useBossMap() 또는 getPricedBossMap()의 맵을 넘긴다).
 */
export function getBossRegistryEntry(
  key: string,
  bossMap: Map<string, BossTemplate>
): BossRegistryEntry | undefined {
  const entry = BOSS_REGISTRY.get(key)
  if (!entry) return undefined
  return {
    ...entry,
    price: bossMap.get(key)?.price ?? entry.price
  }
}

export function getBossEntriesByName(
  name: string,
  bossMap: Map<string, BossTemplate>,
  resetType?: ResetType
): BossRegistryEntry[] {
  return ALL_BOSSES.filter(
    (entry) => entry.name === name && (!resetType || entry.resetType === resetType)
  )
    .map((entry) => getBossRegistryEntry(bossKey(entry.name, entry.difficulty), bossMap))
    .filter((entry): entry is BossRegistryEntry => Boolean(entry))
}

export function getBossImageUrl(name: string): string {
  return BOSS_IMAGE_URL[name] ?? ''
}

export function getBossMaxPartySize(name: string, difficulty: string): number {
  return getMaxPartySize(name, difficulty)
}
