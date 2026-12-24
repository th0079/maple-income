import { describe, expect, it } from 'vitest'
import type { BossPartyMemo } from '@shared/types'
import {
  PARTY_MEMBER_REFRESH_DUE_MS,
  buildDefaultPartyTitle,
  characterToBossPartyMember,
  cleanBossPartyBosses,
  cleanBossPartyMembers,
  cleanSavedPartyMembers,
  formatBossPartyOption,
  formatPartySchedule,
  getPartyDays,
  normalizePartyDays,
  partyDayFields,
  formatShareWeight,
  getMemberShareWeight,
  getPartyBosses,
  hasCustomShareWeights,
  hasSavedPartyMember,
  isOwnCharacterName,
  isPartyMemberRefreshDue,
  resolveMemberGuildName,
  normalizeMemberShareWeight,
  normalizePartyTime,
  removeSavedPartyMemberByName,
  sortBossParties,
  upsertSavedPartyMember
} from './bossParty'

function makeParty(overrides: Partial<BossPartyMemo>): BossPartyMemo {
  return {
    id: 'p1',
    title: '하드 세렌 고정팟',
    bossKey: '선택받은 세렌__하드',
    bossName: '선택받은 세렌',
    difficulty: '하드',
    members: [],
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
    ...overrides
  }
}

describe('bossParty', () => {
  it('정기 시각을 HH:mm 형식으로 검증한다', () => {
    expect(normalizePartyTime('21:30')).toBe('21:30')
    expect(normalizePartyTime('00:00')).toBe('00:00')
    expect(normalizePartyTime('23:59')).toBe('23:59')
    expect(normalizePartyTime(' 09:05 ')).toBe('09:05')
    expect(normalizePartyTime('24:00')).toBeUndefined()
    expect(normalizePartyTime('9:30')).toBeUndefined()
    expect(normalizePartyTime('')).toBeUndefined()
    expect(normalizePartyTime(null)).toBeUndefined()
  })

  it('빈 이름 파티원을 제외하고 직업·레벨·서버·아바타·역할 필드를 정규화한다', () => {
    expect(
      cleanBossPartyMembers([
        {
          name: '  아델유저 ',
          className: ' 아델 ',
          level: 285.9,
          worldName: ' 스카니아 ',
          avatarUrl: ' https://example.com/a.png ',
          role: ' 극딜 ',
          refreshedAt: ' 2026-11-23T10:00:00.000Z '
        },
        { name: '   ', className: '비숍', role: '서폿' },
        {
          name: '비숍유저',
          className: '  ',
          level: 0,
          worldName: '',
          avatarUrl: null,
          role: ''
        }
      ])
    ).toEqual([
      {
        name: '아델유저',
        className: '아델',
        level: 285,
        worldName: '스카니아',
        avatarUrl: 'https://example.com/a.png',
        role: '극딜',
        refreshedAt: '2026-11-23T10:00:00.000Z'
      },
      { name: '비숍유저' }
    ])

    expect(
      characterToBossPartyMember(
        {
          name: '비숍유저',
          className: '비숍',
          level: 280,
          worldName: '루나',
          avatarUrl: 'https://example.com/b.png'
        },
        '2026-11-23T10:00:00.000Z'
      )
    ).toEqual({
      name: '비숍유저',
      className: '비숍',
      level: 280,
      worldName: '루나',
      avatarUrl: 'https://example.com/b.png',
      refreshedAt: '2026-11-23T10:00:00.000Z'
    })

    const base = Date.UTC(2026, 10, 1)
    expect(
      isPartyMemberRefreshDue(
        [{ name: '아델유저', refreshedAt: new Date(base).toISOString() }],
        base + PARTY_MEMBER_REFRESH_DUE_MS - 1000
      )
    ).toBe(false)
    expect(
      isPartyMemberRefreshDue(
        [{ name: '아델유저', refreshedAt: new Date(base).toISOString() }],
        base + PARTY_MEMBER_REFRESH_DUE_MS + 1000
      )
    ).toBe(true)
  })

  it('요일·시각 조합을 일정 문자열로 포맷한다', () => {
    expect(formatPartySchedule(['목'], '21:30')).toBe('목 21:30')
    expect(formatPartySchedule(['목', '일'], '21:30')).toBe('목·일 21:30')
    expect(formatPartySchedule(['토'], undefined)).toBe('매주 토')
    expect(formatPartySchedule([], '22:00')).toBe('22:00')
    expect(formatPartySchedule([], undefined)).toBeNull()
  })

  it('요일을 중복 없이 목~수 순서로 정리하고, 옛 단일 요일도 읽는다', () => {
    expect(normalizePartyDays(['일', '목', '일', 'x', 'toString', 3])).toEqual(['목', '일'])
    expect(normalizePartyDays(undefined)).toEqual([])
    expect(getPartyDays({ daysOfWeek: ['수', '금'] })).toEqual(['금', '수'])
    expect(getPartyDays({ dayOfWeek: '토' })).toEqual(['토'])
    expect(getPartyDays({ dayOfWeek: '토', daysOfWeek: [] })).toEqual(['토'])
    expect(getPartyDays({})).toEqual([])
  })

  it('저장할 요일 필드는 첫 요일을 dayOfWeek에도 남기고, 비면 둘 다 뺀다', () => {
    expect(partyDayFields(['일', '목'])).toEqual({ dayOfWeek: '목', daysOfWeek: ['목', '일'] })
    expect(partyDayFields([])).toEqual({})
  })

  it('목요일~수요일·시각·요일 미지정 순으로 보스 파티를 정렬한다', () => {
    const sorted = sortBossParties([
      makeParty({ id: 'no-schedule-old', createdAt: '2026-11-18T10:00:00.000Z' }),
      makeParty({ id: 'wed', dayOfWeek: '수', time: '22:00' }),
      makeParty({ id: 'thu-late', dayOfWeek: '목', time: '23:00' }),
      makeParty({ id: 'thu-notime', dayOfWeek: '목' }),
      makeParty({ id: 'thu-early', dayOfWeek: '목', time: '20:30' }),
      makeParty({ id: 'fri-multi', daysOfWeek: ['금', '일'], time: '20:00' }),
      makeParty({ id: 'no-day-with-time', time: '21:00' }),
      makeParty({ id: 'no-schedule-new', createdAt: '2026-11-23T10:00:00.000Z' })
    ])

    expect(sorted.map((p) => p.id)).toEqual([
      'thu-early',
      'thu-late',
      'thu-notime',
      'fri-multi',
      'wed',
      'no-day-with-time',
      'no-schedule-new',
      'no-schedule-old'
    ])
  })

  it('다중 보스 목록을 정리하고 구버전 단일 보스 호환·기본 제목을 생성한다', () => {
    expect(
      cleanBossPartyBosses([
        { bossKey: '스우__하드', bossName: '스우', difficulty: '하드' },
        { bossKey: '스우__하드', bossName: '스우', difficulty: '하드' },
        { bossKey: '스우__노멀', bossName: '스우', difficulty: '노멀' },
        { bossKey: '', bossName: '데미안', difficulty: '하드' },
        { bossKey: '데미안__하드', bossName: '데미안', difficulty: '하드' }
      ])
    ).toEqual([
      { bossKey: '스우__하드', bossName: '스우', difficulty: '하드' },
      { bossKey: '데미안__하드', bossName: '데미안', difficulty: '하드' }
    ])

    // 구버전 단일 보스 데이터 폴백
    expect(
      getPartyBosses({
        bossKey: '루시드__하드',
        bossName: '루시드',
        difficulty: '하드'
      })
    ).toEqual([{ bossKey: '루시드__하드', bossName: '루시드', difficulty: '하드' }])

    // 신규 다중 보스 목록 우선
    const multi = [
      { bossKey: '스우__하드', bossName: '스우', difficulty: '하드' as const },
      { bossKey: '데미안__하드', bossName: '데미안', difficulty: '하드' as const }
    ]
    expect(
      getPartyBosses({
        bossKey: '스우__하드',
        bossName: '스우',
        difficulty: '하드',
        bosses: multi
      })
    ).toEqual(multi)

    expect(buildDefaultPartyTitle([multi[0]])).toBe('스우 하드 파티')
    expect(buildDefaultPartyTitle(multi)).toBe('스우 외 1종 파티')
    expect(buildDefaultPartyTitle([])).toBe('보스 파티')
  })

  it('저장된 파티원 목록의 중복 제거·role 제외·추가/갱신·삭제를 처리한다', () => {
    const initial = cleanSavedPartyMembers([
      {
        name: ' AdelOne ',
        className: '아델',
        level: 285,
        worldName: '스카니아',
        role: '극딜'
      },
      { name: 'adelone', className: '아델', level: 286 },
      { name: '   ', className: '비숍' }
    ])
    expect(initial).toEqual([
      { name: 'AdelOne', className: '아델', level: 285, worldName: '스카니아' }
    ])
    expect(hasSavedPartyMember(initial, 'adelone')).toBe(true)
    expect(hasSavedPartyMember(initial, 'BishopTwo')).toBe(false)

    // 신규 파티원은 맨 앞에 추가되고 빈 이름은 무시된다
    const withNew = upsertSavedPartyMember(initial, {
      name: 'BishopTwo',
      className: '비숍',
      level: 280,
      worldName: '루나',
      role: '서폿'
    })
    expect(withNew.map((m) => m.name)).toEqual(['BishopTwo', 'AdelOne'])
    expect(withNew[0].role).toBeUndefined()
    expect(upsertSavedPartyMember(withNew, { name: '  ' })).toEqual(withNew)

    // 대소문자 무시 동일 이름은 제자리에서 최신 정보로 교체한다
    const updated = upsertSavedPartyMember(withNew, {
      name: 'adelone',
      className: '아델',
      level: 287,
      worldName: '스카니아'
    })
    expect(updated).toEqual([
      { name: 'BishopTwo', className: '비숍', level: 280, worldName: '루나' },
      { name: 'adelone', className: '아델', level: 287, worldName: '스카니아' }
    ])

    // 이름(대소문자 무시)으로 삭제한다
    expect(removeSavedPartyMemberByName(updated, 'BISHOPTWO')).toEqual([
      { name: 'adelone', className: '아델', level: 287, worldName: '스카니아' }
    ])

    // 본인 캐릭터 여부는 공백·대소문자를 무시하고 판별한다
    const myCharacters = [{ name: 'MyChar' }, { name: 'SubChar' }]
    expect(isOwnCharacterName(myCharacters, '  mychar ')).toBe(true)
    expect(isOwnCharacterName(myCharacters, 'OtherChar')).toBe(false)
    expect(isOwnCharacterName(myCharacters, '   ')).toBe(false)
  })

  it('파티원 분배 비율을 정규화·보존하고 저장된 파티원에서는 비율을 제거한다', () => {
    expect(normalizeMemberShareWeight(undefined)).toBeUndefined()
    expect(normalizeMemberShareWeight(null)).toBeUndefined()
    expect(normalizeMemberShareWeight(1)).toBeUndefined()
    expect(normalizeMemberShareWeight(-1)).toBeUndefined()
    expect(normalizeMemberShareWeight(Number.NaN)).toBeUndefined()
    expect(normalizeMemberShareWeight(0)).toBe(0)
    expect(normalizeMemberShareWeight(-0)).toBe(0)
    expect(normalizeMemberShareWeight(1.567)).toBe(1.57)
    expect(normalizeMemberShareWeight(150)).toBe(99)

    expect(getMemberShareWeight({ shareWeight: undefined })).toBe(1)
    expect(getMemberShareWeight({ shareWeight: 0 })).toBe(0)
    expect(getMemberShareWeight({ shareWeight: 2.5 })).toBe(2.5)

    expect(hasCustomShareWeights([{ shareWeight: undefined }, { shareWeight: 1 }])).toBe(false)
    expect(hasCustomShareWeights([{ shareWeight: undefined }, { shareWeight: 1.5 }])).toBe(true)
    expect(hasCustomShareWeights([{ shareWeight: 0 }])).toBe(true)

    expect(formatShareWeight(1)).toBe('비율 1')
    expect(formatShareWeight(1.5)).toBe('비율 1.5')
    expect(formatShareWeight(0)).toBe('비율 0')

    expect(
      cleanBossPartyMembers([
        { name: '딜러1', shareWeight: 2 },
        { name: '일반1', shareWeight: 1 },
        { name: '버스손님', shareWeight: 0 },
        { name: '잘못된값', shareWeight: -3 }
      ])
    ).toEqual([
      { name: '딜러1', shareWeight: 2 },
      { name: '일반1' },
      { name: '버스손님', shareWeight: 0 },
      { name: '잘못된값' }
    ])

    expect(cleanSavedPartyMembers([{ name: '고정멤버', role: '격수', shareWeight: 1.5 }])).toEqual([
      { name: '고정멤버' }
    ])
  })
})

describe('보스 파티원 길드', () => {
  it('캐릭터의 길드를 파티원 정보에 남기고, 빈 길드는 뺀다', () => {
    expect(
      characterToBossPartyMember({
        name: '아델',
        className: '아델',
        level: 298,
        worldName: '스카니아',
        avatarUrl: null,
        guildName: ' 리더 '
      })
    ).toMatchObject({ name: '아델', guildName: '리더' })
    expect(
      characterToBossPartyMember({
        name: '무길드',
        className: '비숍',
        level: 280,
        worldName: '루나',
        avatarUrl: null,
        guildName: null
      })
    ).not.toHaveProperty('guildName')
    expect(cleanSavedPartyMembers([{ name: '파티원', guildName: '길드A' }])).toEqual([
      { name: '파티원', guildName: '길드A' }
    ])
  })

  it('저장된 길드가 없으면 등록한 내 캐릭터의 지금 길드를 보여 준다', () => {
    const characters = [{ name: '아델', guildName: '리더' }]
    expect(resolveMemberGuildName({ name: '아델' }, characters)).toBe('리더')
    expect(resolveMemberGuildName({ name: '아델', guildName: '예전길드' }, characters)).toBe(
      '예전길드'
    )
    expect(resolveMemberGuildName({ name: '남의캐릭터' }, characters)).toBeUndefined()
  })
})

describe('보스 파티 고르기 목록', () => {
  it('괄호는 내 캐릭터, 인원은 맨 뒤에 쓰고 모르는 것은 뺀다', () => {
    const party = makeParty({ title: '검마팟', characterName: '아델12', worldName: '루나' })
    expect(formatBossPartyOption(party, 3)).toBe('검마팟 (루나 │ 아델12) · 3인')
    expect(formatBossPartyOption({ ...party, worldName: undefined }, 3)).toBe(
      '검마팟 (아델12) · 3인'
    )
    expect(formatBossPartyOption({ ...party, characterName: undefined }, 3)).toBe('검마팟 · 3인')
    expect(formatBossPartyOption(party, null)).toBe('검마팟 (루나 │ 아델12)')
    expect(formatBossPartyOption(party, 0)).toBe('검마팟 (루나 │ 아델12)')
  })
})
