import { describe, expect, it } from 'vitest'
import { getItemIconUrlByItemId, toItemIconCode } from './itemIcon'

describe('넥슨 아이템 아이콘 주소', () => {
  it('아이템 번호를 자리별 XOR 후 알파벳으로 바꾼다', () => {
    expect(toItemIconCode('01723700')).toBe('KEIAIAOB') // 아스트라 아워글라스
    expect(toItemIconCode('01005980')).toBe('KEPCOOGB') // 에테르넬 나이트헬름
    expect(toItemIconCode('01322129')).toBe('KEMAJGMI')
  })

  it('주소는 정적 아이콘 경로 + 8글자', () => {
    expect(getItemIconUrlByItemId('01723700')).toBe(
      'https://open.api.nexon.com/static/maplestory/item/icon/KEIAIAOB'
    )
  })

  it('8자리 숫자가 아니면 null', () => {
    for (const itemId of ['', '1723700', '017237000', '0172370a', ' 01723700']) {
      expect(toItemIconCode(itemId)).toBeNull()
      expect(getItemIconUrlByItemId(itemId)).toBeNull()
    }
  })
})
