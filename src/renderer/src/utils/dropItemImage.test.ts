import { describe, expect, it } from 'vitest'
import { getDropImage } from './dropItemImage'
import { QUICK_REGISTER_ITEM_NAMES } from '../registries/drop'
import { ALL_DROP_ITEM_NAMES } from './bossDropData'

/** 게임에 같은 이름의 아이템이 없는 묶음 이름 (아이콘 없음) */
const SET_BOX_NAMES = [
  '네크로 무기 상자',
  '네크로 방어구 상자',
  '로얄 반 레온 무기 상자',
  '메커네이터 펜던트',
  '노바 무기 상자',
  '노바 방어구 상자'
]

describe('드롭 아이템 이미지', () => {
  it('빠른 등록 아이템은 모두 이미지가 있다', () => {
    const missing = QUICK_REGISTER_ITEM_NAMES.filter((name) => !getDropImage(name))
    expect(missing).toEqual([])
  })

  it('보스 드롭 아이템은 묶음 이름 말고 모두 아이콘이 있다', () => {
    const missing = ALL_DROP_ITEM_NAMES.filter((name) => !getDropImage(name))
    expect(missing).toEqual(SET_BOX_NAMES)
  })

  it('앱에 그림이 없으면 아이템 번호로 넥슨 아이콘 주소를 만든다', () => {
    const base = 'https://open.api.nexon.com/static/maplestory/item/icon/'
    expect(getDropImage('검은 환생의 불꽃')).toBe(base + 'KHPGDALC') // 02048753
    expect(getDropImage(' 반반 모자 ')).toBe(base + 'KEPCIAPH') // 01003716 반반 투구
    expect(getDropImage('몽환의 벨트')).not.toContain(base)
  })

  it.each([
    ['에테르넬 모자/상의/하의/견장 상자', '모상하견'],
    ['에테르넬 장갑/신발/망토 상자', '장신망']
  ])('%s는 %s 이미지를 쓴다', (name, file) => {
    const image = getDropImage(name)
    expect(image).toBeDefined()
    expect(image).toBe(getDropImage(file))
  })
})
