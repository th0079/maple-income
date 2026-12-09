import { describe, expect, it } from 'vitest'
import type { EquipItem, EquipmentNoteSnapshot } from '@shared/types'
import {
  compareEquipmentSnapshots,
  defaultComparePair,
  describeSlotChanges,
  diffEquipItems
} from './equipmentCompare'

function makeItem(slot: string, name: string, patch: Partial<EquipItem> = {}): EquipItem {
  return {
    item_equipment_part: slot,
    item_equipment_slot: slot,
    item_name: name,
    item_icon: `https://example.com/${slot}.png`,
    item_description: null,
    item_total_option: {},
    item_base_option: {},
    potential_option_grade: '레전드리',
    additional_potential_option_grade: null,
    potential_option_1: 'STR : +12%',
    potential_option_2: null,
    potential_option_3: null,
    additional_potential_option_1: null,
    additional_potential_option_2: null,
    additional_potential_option_3: null,
    scroll_upgrade: '8',
    cuttable_count: '255',
    scroll_resilience_count: '0',
    soul_name: null,
    soul_option: null,
    starforce: '17',
    ...patch
  }
}

function makeSnapshot(
  id: string,
  items: EquipItem[],
  patch: Partial<EquipmentNoteSnapshot> = {}
): EquipmentNoteSnapshot {
  return {
    id,
    characterId: 'c1',
    characterName: '테스트',
    name: id,
    snapshotDate: '2026-12-01',
    items,
    title: null,
    itemMemos: {},
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    refreshedAt: '2026-12-01T00:00:00.000Z',
    ...patch
  }
}

describe('diffEquipItems', () => {
  it('같은 아이템이면 바뀐 점이 없다', () => {
    expect(diffEquipItems(makeItem('모자', 'A'), makeItem('모자', 'A'))).toEqual([])
    expect(diffEquipItems(null, null)).toEqual([])
  })

  it('이름이 다르거나 한쪽이 비면 장비 교체 하나만', () => {
    expect(
      diffEquipItems(makeItem('모자', 'A'), makeItem('모자', 'B', { starforce: '22' }))
    ).toEqual(['item'])
    expect(diffEquipItems(null, makeItem('모자', 'A'))).toEqual(['item'])
    expect(diffEquipItems(makeItem('모자', 'A'), undefined)).toEqual(['item'])
  })

  it('같은 아이템의 스타포스·잠재·에디·추옵·주문서·소울·반지 레벨 변화를 찾는다', () => {
    const before = makeItem('반지1', 'A', { special_ring_level: 3, item_add_option: { str: '30' } })
    const after = makeItem('반지1', 'A', {
      starforce: '22',
      potential_option_1: 'STR : +15%',
      additional_potential_option_grade: '에픽',
      item_add_option: { str: '40' },
      scroll_upgrade: '9',
      soul_name: '위대한 카링의 소울 적용',
      special_ring_level: 4
    })
    expect(diffEquipItems(before, after)).toEqual([
      'starforce',
      'potential',
      'additional',
      'addOption',
      'scroll',
      'soul',
      'ringLevel'
    ])
  })

  it('익셉셔널·소울 잠재만 바뀌어도 찾고, 놀긍 여부는 차이로 보지 않는다', () => {
    const before = makeItem('모자', 'A')
    expect(diffEquipItems(before, makeItem('모자', 'A', { starforce_scroll_flag: '1' }))).toEqual(
      []
    )
    expect(
      diffEquipItems(before, makeItem('모자', 'A', { item_exceptional_option: { str: '10' } }))
    ).toEqual(['exceptional'])
    expect(
      diffEquipItems(before, makeItem('모자', 'A', { soul_potential_option_1: '공격력 : +3%' }))
    ).toEqual(['soulPotential'])
  })

  it('스타포스 값이 비었거나 숫자가 아니면 0성으로 본다', () => {
    expect(
      diffEquipItems(
        makeItem('모자', 'A', { starforce: '' }),
        makeItem('모자', 'A', { starforce: '0' })
      )
    ).toEqual([])
    expect(
      diffEquipItems(
        makeItem('모자', 'A', { starforce: '-' }),
        makeItem('모자', 'A', { starforce: '5' })
      )
    ).toEqual(['starforce'])
  })

  it('숫자 표기만 다르고 값이 같으면 같은 것으로 본다', () => {
    const before = makeItem('모자', 'A', { item_add_option: { str: '+30' }, starforce: '17' })
    const after = makeItem('모자', 'A', { item_add_option: { str: '30', dex: '0' } })
    expect(diffEquipItems(before, after)).toEqual([])
  })
})

describe('compareEquipmentSnapshots', () => {
  it('장비창 칸 순서로 비교하고, 바뀐 칸 수에 칭호를 포함한다', () => {
    const base = makeSnapshot('a', [makeItem('무기', '제네시스'), makeItem('모자', 'A')], {
      title: {
        title_name: '칭호A',
        title_icon: null,
        title_description: null,
        date_expire: null,
        date_option_expire: null
      }
    })
    const target = makeSnapshot('b', [
      makeItem('무기', '제네시스', { starforce: '22' }),
      makeItem('모자', 'A'),
      makeItem('예비 특수 반지', '컨티뉴어스 링')
    ])
    const result = compareEquipmentSnapshots(base, target)

    const order = result.slots.map((s) => s.slot)
    expect(order.indexOf('모자')).toBeLessThan(order.indexOf('무기'))
    expect(order).not.toContain('칭호')
    expect(order.at(-1)).toBe('예비 특수 반지')

    const weapon = result.slots.find((s) => s.slot === '무기')
    expect(weapon?.changes).toEqual(['starforce'])
    expect(result.slots.find((s) => s.slot === '모자')?.changes).toEqual([])
    expect(result.slots.find((s) => s.slot === '예비 특수 반지')?.changes).toEqual(['item'])
    expect(result.title).toMatchObject({ changed: true, target: null })
    expect(result.changedCount).toBe(3)
    expect(result.baseSummary.totalStarforce).toBe(34)
    expect(result.targetSummary.totalStarforce).toBe(56)
  })

  it('장비창에 없는 칸은 예비 특수 반지 다음에 붙인다', () => {
    const result = compareEquipmentSnapshots(
      makeSnapshot('a', [makeItem('알 수 없는 칸', 'X')]),
      makeSnapshot('b', [makeItem('예비 특수 반지', '컨티뉴어스 링')])
    )
    const order = result.slots.map((s) => s.slot)
    expect(order.slice(-2)).toEqual(['예비 특수 반지', '알 수 없는 칸'])
    expect(result.slots.at(-2)?.label).toBe('예비 반지')
  })

  it('이름 없는 칭호는 없는 것으로 본다', () => {
    const emptyTitle = {
      title_name: null,
      title_icon: null,
      title_description: null,
      date_expire: null,
      date_option_expire: null
    }
    const result = compareEquipmentSnapshots(
      makeSnapshot('a', [], { title: emptyTitle }),
      makeSnapshot('b', [])
    )
    expect(result.title).toEqual({ base: null, target: null, changed: false })
    expect(result.changedCount).toBe(0)
  })
})

describe('defaultComparePair', () => {
  const list = [makeSnapshot('new', []), makeSnapshot('mid', []), makeSnapshot('old', [])]

  it('세팅이 2개 미만이면 비교하지 않는다', () => {
    expect(defaultComparePair([list[0]], null)).toBeNull()
  })

  it('열어 둔 세팅이 없으면 최신 둘 (이전 → 최신)', () => {
    expect(defaultComparePair(list, null)).toEqual({ baseId: 'mid', targetId: 'new' })
    expect(defaultComparePair(list, 'gone')).toEqual({ baseId: 'mid', targetId: 'new' })
  })

  it('열어 둔 세팅과 나머지 중 최신 세팅을 먼저 저장한 순서로 전·후에 둔다', () => {
    expect(defaultComparePair(list, 'old')).toEqual({ baseId: 'old', targetId: 'new' })
    expect(defaultComparePair(list, 'mid')).toEqual({ baseId: 'mid', targetId: 'new' })
    expect(defaultComparePair(list, 'new')).toEqual({ baseId: 'mid', targetId: 'new' })
  })
})

describe('describeSlotChanges', () => {
  const text = (base: EquipItem | null, target: EquipItem | null): string[] =>
    describeSlotChanges(diffEquipItems(base, target), base, target).map((b) => b.text)

  it('같은 아이템이면 바뀐 값을 뱃지에 적는다', () => {
    const before = makeItem('반지1', 'A', {
      special_ring_level: 3,
      potential_option_grade: '유니크'
    })
    const after = makeItem('반지1', 'A', {
      starforce: '22',
      potential_option_grade: '레전드리',
      additional_potential_option_grade: '에픽',
      scroll_upgrade: '9',
      special_ring_level: 4
    })
    expect(text(before, after)).toEqual([
      '스타포스 17→22',
      '잠재 U→L',
      '에디 없음→E',
      '주문서 8→9작',
      '반지 Lv.3→4'
    ])
  })

  it('값은 같고 옵션만 바뀌면 이름만', () => {
    const before = makeItem('모자', 'A')
    expect(text(before, makeItem('모자', 'A', { potential_option_1: 'STR : +9%' }))).toEqual([
      '잠재'
    ])
    expect(text(before, makeItem('모자', 'A', { item_etc_option: { str: '5' } }))).toEqual([
      '주문서'
    ])
  })

  it('소울 잠재는 등급이 바뀌면 등급까지, 옵션만 바뀌면 이름만', () => {
    const before = makeItem('무기', 'A', { soul_potential_grade: '에픽' })
    expect(text(before, makeItem('무기', 'A', { soul_potential_grade: '유니크' }))).toEqual([
      '소울 잠재 E→U'
    ])
    expect(
      text(
        before,
        makeItem('무기', 'A', {
          soul_potential_grade: '에픽',
          soul_potential_option_1: '공격력 : +3%'
        })
      )
    ).toEqual(['소울 잠재'])
  })

  it('소울 증폭 단계가 바뀌면 소울 증폭 뱃지 (소울 잠재와 따로)', () => {
    expect(
      text(
        makeItem('무기', 'A', {
          soul_potential_grade: '유니크',
          soul_potential_amplified_grade: 1
        }),
        makeItem('무기', 'A', { soul_potential_grade: '유니크', soul_potential_amplified_grade: 2 })
      )
    ).toEqual(['소울 증폭 1→2'])
    expect(
      text(
        makeItem('무기', 'A', { soul_potential_grade: '에픽' }),
        makeItem('무기', 'A', { soul_potential_grade: '유니크', soul_potential_amplified_grade: 2 })
      )
    ).toEqual(['소울 잠재 E→U', '소울 증폭 0→2'])
  })

  it('익셉셔널은 익셉셔널 뱃지', () => {
    expect(
      text(
        makeItem('모자', 'A'),
        makeItem('모자', 'A', { item_exceptional_option: { str: '15', exceptional_upgrade: 1 } })
      )
    ).toEqual(['익셉셔널'])
  })

  it('다른 아이템이면 교체·착용·해제 하나', () => {
    expect(text(makeItem('모자', 'A'), makeItem('모자', 'B'))).toEqual(['장비 교체'])
    expect(text(null, makeItem('모자', 'A'))).toEqual(['장비 착용'])
    expect(text(makeItem('모자', 'A'), null)).toEqual(['장비 해제'])
  })
})
