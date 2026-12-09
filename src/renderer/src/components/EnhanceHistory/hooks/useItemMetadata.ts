import { useEffect, useState } from 'react'
import type { ItemMetadata } from '../types'
import { getLocalItemImageUrl, normalizeItemIconUrl } from '../lib/itemImages'
import { getCatalogItemIconUrl, getCatalogItemLevel, loadItemCatalog } from '../lib/itemCatalog'
import { nexonApi } from '../../../services/bridge'

/** 기록에 등장한 아이템의 아이콘/레벨 정보를 조회해 이름별로 보관한다 */
export function useItemMetadata(itemNames: string[]): Record<string, ItemMetadata> {
  const [itemMetadataMap, setItemMetadataMap] = useState<Record<string, ItemMetadata>>({})

  useEffect(() => {
    const missingItemNames = itemNames.filter((name) => !(name in itemMetadataMap))
    if (missingItemNames.length === 0) return

    let cancelled = false

    async function loadItemMetadata(): Promise<void> {
      await loadItemCatalog()
      const entries = await Promise.all(
        missingItemNames.map(async (itemName) => {
          // 앱에 포함된 예외 이미지 → 아이템 번호로 만든 넥슨 아이콘 주소 → 장비 조회 순으로 찾는다
          const iconUrl =
            getLocalItemImageUrl(itemName) ??
            getCatalogItemIconUrl(itemName) ??
            normalizeItemIconUrl(await nexonApi.getItemImage(itemName))
          return [
            itemName,
            { iconUrl, level: getCatalogItemLevel(itemName) } satisfies ItemMetadata
          ] as const
        })
      )
      if (cancelled) return
      setItemMetadataMap((prev) => ({ ...prev, ...Object.fromEntries(entries) }))
    }

    void loadItemMetadata()
    return () => {
      cancelled = true
    }
  }, [itemMetadataMap, itemNames])

  return itemMetadataMap
}
