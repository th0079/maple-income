import { getItemIconUrlByItemId } from '@shared/itemIcon'
import { normalizeAssetKey } from './itemImages'

// ── 아이템 목록 ─────────
// assets/item-catalog.json: 아이템 번호 → { name, level? } (level은 착용 레벨, 없으면 0)
// 아이콘은 앱에 넣지 않고 아이템 번호로 넥슨 Open API 아이콘 주소를 만든다 (@shared/itemIcon).
// 목록은 페이지에서 필요할 때만 불러온다 (별도 청크). 이름 → 아이템 번호 → 아이콘 주소 순으로 찾는다.
interface ItemCatalogEntry {
  name: string
  level?: number
}

/** 패치로 이름이 바뀐 아이템의 옛 이름 → 아이템 번호. 패치 전 강화 기록은 옛 이름으로 남아 있다 (2026-12-17) */
const RENAMED_ITEM_IDS: Readonly<Record<string, string>> = {
  '아스트라 세이크리드 이지스': '01092123',
  '아스트라 아케인 실드': '01092126',
  '아스트라 포스실드': '01099023',
  '러브리스 엑셔큐서너스': '01302248'
}

let catalogById: Record<string, ItemCatalogEntry> | null = null
let itemIdByName: Map<string, string> | null = null
let itemIdByNormalizedName: Map<string, string> | null = null
let catalogPromise: Promise<void> | null = null

export function loadItemCatalog(): Promise<void> {
  catalogPromise ??= import('../../../assets/item-catalog.json')
    .then((module) => {
      const catalog = module.default as Record<string, ItemCatalogEntry>
      const byName = new Map<string, string>()
      const byNormalizedName = new Map<string, string>()
      // 같은 이름의 아이템이 여러 개면 번호가 가장 작은 아이템을 쓴다
      for (const itemId of Object.keys(catalog).sort()) {
        const { name } = catalog[itemId]
        if (!byName.has(name)) byName.set(name, itemId)
        const normalized = normalizeAssetKey(name)
        if (!byNormalizedName.has(normalized)) byNormalizedName.set(normalized, itemId)
      }
      for (const [oldName, itemId] of Object.entries(RENAMED_ITEM_IDS)) {
        if (!byName.has(oldName)) byName.set(oldName, itemId)
        const normalized = normalizeAssetKey(oldName)
        if (!byNormalizedName.has(normalized)) byNormalizedName.set(normalized, itemId)
      }
      catalogById = catalog
      itemIdByName = byName
      itemIdByNormalizedName = byNormalizedName
    })
    .catch((err) => {
      console.error('[EnhanceHistory] item catalog load failed:', err)
      catalogById = {}
      itemIdByName = new Map()
      itemIdByNormalizedName = new Map()
    })
  return catalogPromise
}

/** 아이템 이름으로 아이템 번호를 찾는다. 목록을 아직 불러오지 않았거나 없는 아이템이면 null */
export function findItemIdByName(itemName: string): string | null {
  if (!itemIdByName || !itemIdByNormalizedName) return null
  return (
    itemIdByName.get(itemName.trim()) ??
    itemIdByNormalizedName.get(normalizeAssetKey(itemName)) ??
    null
  )
}

/**
 * 넥슨 Open API 아이콘 주소 (이름 → 아이템 번호 → 정적 아이콘, API 키 필요 없음).
 * 목록을 아직 불러오지 않았거나 없는 아이템이면 null
 */
export function getCatalogItemIconUrl(itemName: string): string | null {
  const itemId = findItemIdByName(itemName)
  return itemId ? getItemIconUrlByItemId(itemId) : null
}

/**
 * 게임 데이터의 착용 레벨. 스타포스 비용 계산에 쓴다.
 * 목록을 아직 불러오지 않았거나 없는 아이템이면 null
 */
export function getCatalogItemLevel(itemName: string): number | null {
  const itemId = findItemIdByName(itemName)
  if (!itemId || !catalogById) return null
  return catalogById[itemId]?.level ?? 0
}
