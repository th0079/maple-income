import '../../../test/fakeWindow'
import { describe, expect, it } from 'vitest'
import type {
  CubeHistoryItem,
  LedgerEntry,
  PotentialHistoryItem,
  PotentialOption,
  StarforceHistoryItem
} from '@shared/types'
import {
  buildCoveredUntil,
  buildPotentialDrafts,
  buildStarforceDrafts,
  hasLegacyEntryForDraft,
  isDraftRegistered,
  type QuickLedgerDraft
} from './quickLedger'
import { getCubeHistoryCost, getPotentialHistoryResetCost } from './potential'
import { getStarforceCost } from './starforce'

function starforce(fields: Partial<StarforceHistoryItem>): StarforceHistoryItem {
  return {
    id: `sf-${Math.random()}`,
    item_upgrade_result: '성공',
    item_level: 200,
    before_starforce_count: 17,
    after_starforce_count: 18,
    starcatch_result: '실패/해제',
    superior_item_flag: '슈페리얼 장비 미해당',
    destroy_defence: '파괴 방지 미적용',
    chance_time: '찬스타임 미적용',
    event_field_flag: '파괴 방지 이벤트맵 미적용',
    upgrade_item: '',
    protect_shield: '프로텍트 실드 미적용/소멸되지 않음',
    bonus_stat_upgrade: '',
    character_name: '가',
    world_name: '스카니아',
    target_item: '아케인셰이드 투핸드소드',
    date_create: '2026-10-31T21:00:00+09:00',
    starforce_event_list: [],
    ...fields
  }
}

function options(grade: string): PotentialOption[] {
  return [{ value: 'x', grade }] as PotentialOption[]
}

const potentialBase = {
  character_name: '가',
  item_upgrade_result: '',
  miracle_time_flag: '이벤트 적용되지 않음',
  item_equipment_part: '',
  item_level: 200,
  target_item: '에테르넬 숄더',
  potential_option_grade: '',
  additional_potential_option_grade: '',
  upgrade_guarantee: false,
  upgrade_guarantee_count: 0
}

function potential(
  type: string,
  date: string,
  main: [string, string],
  additional: [string, string] = ['레어', '레어']
): PotentialHistoryItem {
  return {
    ...potentialBase,
    id: `p-${Math.random()}`,
    date_create: date,
    potential_type: type,
    before_potential_option: options(main[0]),
    after_potential_option: options(main[1]),
    before_additional_potential_option: options(additional[0]),
    after_additional_potential_option: options(additional[1])
  }
}

function cube(type: string, date: string): CubeHistoryItem {
  return {
    ...potentialBase,
    id: `c-${Math.random()}`,
    date_create: date,
    cube_type: type,
    before_potential_option: options('유니크'),
    after_potential_option: options('유니크'),
    before_additional_potential_option: options('레어'),
    after_additional_potential_option: options('레어')
  }
}

describe('가계부 빠른 등록 — 스타포스', () => {
  it('캐릭터·아이템마다 한 건, 메모에 별 범위·횟수·파괴, 금액은 그날 비용 합', () => {
    const items = [
      starforce({ date_create: '2026-10-31T20:00:00+09:00' }),
      starforce({
        before_starforce_count: 18,
        after_starforce_count: 15,
        item_upgrade_result: '파괴',
        date_create: '2026-10-31T20:05:00+09:00'
      }),
      starforce({
        before_starforce_count: 15,
        after_starforce_count: 16,
        date_create: '2026-10-31T20:10:00+09:00'
      }),
      starforce({ character_name: '나', target_item: '앱솔랩스 슈즈' })
    ]
    const drafts = buildStarforceDrafts(items, {})
    const sword = drafts.find((draft) => draft.characterName === '가')

    expect(drafts).toHaveLength(2)
    expect(sword).toMatchObject({
      category: '스타포스 강화',
      itemName: '아케인셰이드 투핸드소드',
      amount: items.slice(0, 3).reduce((sum, item) => sum + (getStarforceCost(item) ?? 0), 0),
      description: '아케인셰이드 투핸드소드 17→16성 · 3회 · 파괴 1회',
      date: new Date('2026-10-31T20:10:00+09:00').toISOString(),
      destroyCount: 1
    })
    expect(drafts.find((draft) => draft.characterName === '나')?.destroyCount).toBe(0)
  })

  it('마지막이 파괴면 최종 별 대신 파괴, 비용이 없는 묶음(강화권만 사용 등)은 뺀다', () => {
    const drafts = buildStarforceDrafts(
      [
        starforce({
          before_starforce_count: 21,
          after_starforce_count: 15,
          item_upgrade_result: '파괴'
        })
      ],
      {}
    )
    expect(drafts[0].description).toBe('아케인셰이드 투핸드소드 21→파괴 · 1회 · 파괴 1회')
    expect(buildStarforceDrafts([starforce({ item_level: undefined })], {})).toEqual([])
  })
})

describe('가계부 빠른 등록 — 잠재능력', () => {
  it('아이템·재설정 종류마다 한 건, 등급이 바뀌면 처음→마지막 등급', () => {
    const first = potential(
      '에디셔널 잠재능력 재설정',
      '2026-10-31T10:00:00+09:00',
      ['레어', '레어'],
      ['에픽', '에픽']
    )
    const last = potential(
      '에디셔널 잠재능력 재설정',
      '2026-10-31T11:00:00+09:00',
      ['레어', '레어'],
      ['에픽', '유니크']
    )
    const main = potential('잠재능력 재설정', '2026-10-31T12:00:00+09:00', ['레전드리', '레전드리'])
    const cubes = [
      cube('블랙 큐브', '2026-10-31T13:00:00+09:00'),
      cube('블랙 큐브', '2026-10-31T13:01:00+09:00')
    ]

    const drafts = buildPotentialDrafts({
      potential: [first, last, main],
      cube: cubes,
      soulPotential: []
    })
    const byLabel = (label: string): QuickLedgerDraft | undefined =>
      drafts.find((draft) => draft.description.includes(label))

    expect(drafts).toHaveLength(3)
    expect(byLabel('에디셔널')).toMatchObject({
      category: '잠재능력 재설정',
      description: '에테르넬 숄더 에디셔널 잠재능력 재설정 2회 · 에픽→유니크',
      amount:
        (getPotentialHistoryResetCost(first, first.potential_type) ?? 0) +
        (getPotentialHistoryResetCost(last, last.potential_type) ?? 0),
      date: new Date('2026-10-31T11:00:00+09:00').toISOString()
    })
    expect(byLabel(' 잠재능력 재설정 1회')?.description).toBe('에테르넬 숄더 잠재능력 재설정 1회')
    expect(byLabel('블랙 큐브')).toMatchObject({
      description: '에테르넬 숄더 블랙 큐브 2회',
      amount: getCubeHistoryCost(cubes[0]) * 2
    })
  })

  it('비용이 0인 묶음(펄스 인핸서 등)은 뺀다', () => {
    const drafts = buildPotentialDrafts({
      potential: [],
      cube: [cube('펄스 인핸서', '2026-10-31T13:00:00+09:00')],
      soulPotential: []
    })
    expect(drafts).toEqual([])
  })

  it('등록한 큐브 가격을 가계부 빠른 등록 금액에 더해 반영한다', () => {
    const cubes = [
      cube('블랙 큐브', '2026-10-31T13:00:00+09:00'),
      cube('블랙 큐브', '2026-10-31T13:01:00+09:00'),
      cube('펄스 인핸서', '2026-10-31T13:02:00+09:00')
    ]
    const cubePrices = { '블랙 큐브': 25_000_000, '펄스 인핸서': 1_000_000 }
    const drafts = buildPotentialDrafts(
      { potential: [], cube: cubes, soulPotential: [] },
      undefined,
      cubePrices
    )
    expect(drafts).toHaveLength(1)
    expect(drafts[0]).toMatchObject({
      description: '에테르넬 숄더 블랙 큐브 2회',
      amount: (800_000 + 25_000_000) * 2
    })
  })
})

describe('이미 등록한 묶음', () => {
  const draft = buildStarforceDrafts([starforce({})], {})[0]
  const entry: LedgerEntry = {
    id: 'e',
    type: 'expense',
    category: draft.category,
    amount: draft.amount,
    description: draft.description,
    date: draft.date
  }

  it('같은 날(KST)·분류·메모·금액이면 등록된 것으로 본다', () => {
    expect(isDraftRegistered(draft, undefined, [entry])).toBe(true)
    expect(
      isDraftRegistered(draft, undefined, [{ ...entry, date: '2026-10-31T23:59:00+09:00' }])
    ).toBe(true)
  })

  it('날짜·금액·메모가 다르면 새 묶음', () => {
    expect(
      isDraftRegistered(draft, undefined, [{ ...entry, date: '2026-11-01T00:30:00+09:00' }])
    ).toBe(false)
    expect(isDraftRegistered(draft, undefined, [{ ...entry, amount: entry.amount + 1 }])).toBe(
      false
    )
    expect(isDraftRegistered(draft, undefined, [{ ...entry, description: '직접 쓴 메모' }])).toBe(
      false
    )
  })

  it('같은 아이템이라도 다른 캐릭터의 항목이면 새 묶음', () => {
    expect(isDraftRegistered(draft, 'char-1', [{ ...entry, characterId: 'char-1' }])).toBe(true)
    expect(isDraftRegistered(draft, 'char-1', [{ ...entry, characterId: 'char-2' }])).toBe(false)
    expect(isDraftRegistered(draft, 'char-1', [entry])).toBe(false)
  })
})

describe('하루에 두 번 등록', () => {
  const morning = starforce({ date_create: '2026-10-31T15:00:00+09:00' })
  const evening = starforce({
    date_create: '2026-10-31T21:00:00+09:00',
    before_starforce_count: 18,
    after_starforce_count: 19
  })

  it('15시에 등록한 뒤 21시에 다시 열면 그 뒤 기록만 새 초안이 된다', () => {
    const [first] = buildStarforceDrafts([morning], {})
    const registered: LedgerEntry = {
      id: 'e',
      type: 'expense',
      category: first.category,
      amount: first.amount,
      description: first.description,
      date: first.date,
      enhanceDraft: { key: first.key, coveredUntil: first.date }
    }

    const covered = buildCoveredUntil([registered], '2026-10-31')
    const drafts = buildStarforceDrafts([morning, evening], {}, covered)

    expect(drafts).toHaveLength(1)
    expect(drafts[0].amount).toBe(buildStarforceDrafts([evening], {})[0].amount)
    expect(drafts[0].amount).toBeLessThan(buildStarforceDrafts([morning, evening], {})[0].amount)
  })

  it('잠재능력 재설정도 등록한 기록은 빼고, 남은 기록이 앞 등록과 횟수·금액이 같아도 새 초안이다', () => {
    const reset = (time: string): PotentialHistoryItem =>
      potential('잠재능력 재설정', `2026-10-31T${time}+09:00`, ['유니크', '유니크'])
    const before = reset('15:00:00.123')
    const after = reset('15:10:00.456')
    const build = (
      items: PotentialHistoryItem[],
      entries: LedgerEntry[] = []
    ): QuickLedgerDraft[] =>
      buildPotentialDrafts(
        { potential: items, cube: [], soulPotential: [] },
        buildCoveredUntil(entries, '2026-10-31')
      )
    const [first] = build([before])
    const registered: LedgerEntry = {
      id: 'e',
      type: 'expense',
      category: first.category,
      amount: first.amount,
      description: first.description,
      date: first.date,
      enhanceDraft: { key: first.key, coveredUntil: first.date }
    }

    expect(build([before], [registered])).toEqual([])
    const drafts = build([before, after], [registered])
    expect(drafts).toHaveLength(1)
    expect(drafts[0]).toMatchObject({ amount: first.amount, description: first.description })
    expect(isDraftRegistered(drafts[0], undefined, [registered])).toBe(false)
  })

  it('등록한 가계부 항목의 날짜를 다른 날로 고쳐도 그 기록은 다시 나오지 않는다', () => {
    const [first] = buildStarforceDrafts([morning], {})
    const moved: LedgerEntry = {
      id: 'e',
      type: 'expense',
      category: first.category,
      amount: first.amount,
      description: first.description,
      date: '2026-10-30T15:00:00+09:00',
      enhanceDraft: { key: first.key, coveredUntil: first.date }
    }
    expect(buildStarforceDrafts([morning], {}, buildCoveredUntil([moved], '2026-10-31'))).toEqual(
      []
    )
    expect(buildCoveredUntil([moved], '2026-10-30').size).toBe(0)
  })

  it('묶음 정보가 없는 예전 등록이 같은 날·아이템에 있으면 기본으로 체크하지 않는다', () => {
    const [draft] = buildStarforceDrafts([morning, evening], {})
    const legacy: LedgerEntry = {
      id: 'old',
      type: 'expense',
      category: '스타포스 강화',
      amount: 1,
      description: `${draft.itemName} 17→18성 · 1회`,
      date: '2026-10-31T15:00:00+09:00'
    }
    expect(hasLegacyEntryForDraft(draft, undefined, [legacy])).toBe(true)
    expect(
      hasLegacyEntryForDraft(draft, undefined, [{ ...legacy, date: '2026-10-30T15:00:00+09:00' }])
    ).toBe(false)
  })
})
