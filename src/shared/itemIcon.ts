/**
 * 넥슨 Open API 아이템 아이콘 주소 (Main/Renderer 공용).
 * 아이콘은 API 키 없이 받는 정적 이미지이고, 주소의 8글자는 8자리 아이템 번호에서 만든다:
 * 자리마다 정해진 값과 XOR한 결과를 알파벳 순서(A=0, B=1, …)로 바꾼다. 예: 01723700(아스트라 아워글라스) → KEIAIAOB.
 * 카탈로그의 아이콘 번호(icon)가 아니라 아이템 번호로 만든다 (아이콘을 같이 쓰는 아이템도 자기 번호로 같은 그림이 온다)
 */

export const ITEM_ICON_BASE_URL = 'https://open.api.nexon.com/static/maplestory/item/icon/'

/** 아이템 번호 1~8번째 자리에 XOR하는 값 */
const ITEM_ICON_XOR = [10, 5, 15, 2, 11, 7, 14, 1] as const

const ITEM_ID_PATTERN = /^\d{8}$/

/** 아이템 번호(8자리 숫자) → 아이콘 주소의 8글자. 형식이 맞지 않으면 null */
export function toItemIconCode(itemId: string): string | null {
  if (!ITEM_ID_PATTERN.test(itemId)) return null
  return Array.from(itemId, (digit, index) =>
    String.fromCharCode(65 + (Number(digit) ^ ITEM_ICON_XOR[index]))
  ).join('')
}

/** 아이템 번호 → 넥슨 아이콘 이미지 주소. 형식이 맞지 않으면 null */
export function getItemIconUrlByItemId(itemId: string): string | null {
  const code = toItemIconCode(itemId)
  return code ? ITEM_ICON_BASE_URL + code : null
}
