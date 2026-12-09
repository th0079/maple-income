import { useDropStore } from '../stores/dropStore'
import { getDropImage } from './dropItemImage'

/**
 * 드롭 아이템 시세 등록: 같은 이름이 있으면 시세(와 아이콘)를 고치고, 없으면 새로 등록한다.
 * 드롭 아이템 페이지 빠른 등록 패널(소울 에테르 등)과 같은 규칙 — 강화 기록 소울 증폭 계산기가 쓴다 (드롭 스토어를 불러온 뒤)
 */
export async function registerDropItemPrice(
  name: string,
  price: number
): Promise<'updated' | 'added'> {
  const { items, addItem, updateItem } = useDropStore.getState()
  const existing = items.find((item) => item.name === name)
  const iconUrl = getDropImage(name) ?? existing?.iconUrl
  if (existing) {
    await updateItem(existing.id, { price, iconUrl })
    return 'updated'
  }
  await addItem(name, price, undefined, iconUrl)
  return 'added'
}
