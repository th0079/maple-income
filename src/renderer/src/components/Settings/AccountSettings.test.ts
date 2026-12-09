import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Character, ProfileSummary, ProfileMapleIdCharacter } from '@shared/types'
import { accountInitial, useProfileStore } from '../../stores/profileStore'
import AccountAvatar from '../Common/AccountAvatar'
import AccountSwitcher, { AccountSwitcherView } from '../Common/AccountSwitcher'
import { AccountSettingsView } from './AccountSettings'
import InlineDeleteConfirm from '../Common/InlineDeleteConfirm'
import { MapleIdList } from './MapleIdNames'

/* 계정 전환 화면 (테스트 환경이 node라 정적 렌더링 문자열을 본다) */

const profile = (
  id: string,
  label: string,
  extra: Partial<ProfileSummary> = {}
): ProfileSummary => ({
  id,
  label,
  createdAt: '2026-10-04T00:00:00.000Z',
  isDefault: id === 'default',
  characterCount: 0,
  mapleIdCount: 0,
  mapleIdCharacters: [],
  mapleIdNames: {},
  hasApiKey: false,
  ...extra
})

beforeEach(() => {
  useProfileStore.setState({
    profiles: [
      profile('default', '계정 1', { characterCount: 3, hasApiKey: true }),
      profile('abcdef12', '부계', { characterCount: 2 }),
      profile('zzzzzz99', '계정 3')
    ],
    activeProfileId: 'abcdef12',
    maxProfiles: 5,
    loaded: true,
    switchingTo: null
  })
})

describe('계정 표시', () => {
  it('원 안 글자: 이름 첫 글자, 기본 이름("계정 N")은 번호', () => {
    expect(accountInitial('부계')).toBe('부')
    expect(accountInitial('  main ')).toBe('m')
    expect(accountInitial('계정 2')).toBe('2')
    expect(accountInitial('계정3')).toBe('3')
    expect(accountInitial('계정 관리용')).toBe('계')
    expect(accountInitial('')).toBe('?')
  })

  it('계정 순서마다 다른 색', () => {
    const colors = [0, 1, 2, 3, 4].map(
      (index) =>
        renderToStaticMarkup(createElement(AccountAvatar, { label: 'a', index })).match(
          /bg-\w+-\d+/
        )?.[0]
    )
    expect(new Set(colors).size).toBe(5)
  })
})

/** 스토어 상태를 화면 props로 (정적 렌더링은 스토어 초기값만 보므로 view에 직접 넘긴다) */
function viewProps(): {
  profiles: ProfileSummary[]
  activeProfileId: string
  maxProfiles: number
  switchingTo: string | null
} {
  const { profiles, activeProfileId, maxProfiles, switchingTo } = useProfileStore.getState()
  return { profiles, activeProfileId, maxProfiles, switchingTo }
}

describe('AccountSwitcher (사이드바)', () => {
  it('지금 계정 단추만 보이고 메뉴는 닫혀 있다', () => {
    const html = renderToStaticMarkup(
      createElement(AccountSwitcherView, { ...viewProps(), onManage: () => {} })
    )
    expect(html).toContain('aria-label="계정: 부계 (계정 바꾸기)"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('role="menu"')
  })

  it('목록을 불러오기 전에는 그리지 않는다', () => {
    expect(renderToStaticMarkup(createElement(AccountSwitcher, { onManage: () => {} }))).toBe('')
  })
})

describe('AccountSettings (설정 > 계정)', () => {
  it('계정마다 캐릭터 수·API 키 여부를 보여 주고 사용 중 계정을 표시한다', () => {
    const html = renderToStaticMarkup(createElement(AccountSettingsView, viewProps()))
    expect(html).toContain('3 / 5')
    expect(html).toContain('캐릭터 3 · API 키 저장됨')
    expect(html).toContain('캐릭터 2 · API 키 없음')
    expect([...html.matchAll(/사용 중<\/span>/g)]).toHaveLength(1)
  })

  it('사용 중이 아닌 계정만 바꾸기, 첫 번째·사용 중 계정은 지우기 단추가 없다', () => {
    const html = renderToStaticMarkup(createElement(AccountSettingsView, viewProps()))
    // 바꾸기: 계정 1·계정 3 (사용 중인 부계 제외)
    expect([...html.matchAll(/>바꾸기<\/button>/g)]).toHaveLength(2)
    // 지우기(휴지통): 계정 3만
    expect([...html.matchAll(/title="삭제"/g)]).toHaveLength(1)
    // 이름 바꾸기는 모든 계정
    expect([...html.matchAll(/title="이름 바꾸기"/g)]).toHaveLength(3)
  })

  it('5개면 새 계정 단추가 꺼진다', () => {
    useProfileStore.setState({
      profiles: ['default', 'a1a1a1a1', 'b2b2b2b2', 'c3c3c3c3', 'd4d4d4d4'].map((id, i) =>
        profile(id, `계정 ${i + 1}`)
      )
    })
    const html = renderToStaticMarkup(createElement(AccountSettingsView, viewProps()))
    const newButton = [
      ...html.matchAll(/<button[^>]*>(?:(?!<\/button>).)*새 계정<\/button>/g)
    ][0]?.[0]
    expect(newButton).toContain('disabled')
  })
})

describe('지운 계정 (설정 > 계정)', () => {
  const deleted = {
    backupId: 'a8713bf8f704-2026-10-24T18-42-46-739Z',
    profileId: 'a8713bf8f704',
    label: '창고',
    deletedAt: '2026-10-24T18:42:46.739Z',
    characterCount: 4,
    mapleIdCount: 1,
    mapleIdCharacters: [],
    mapleIdNames: {},
    hasApiKey: true
  }

  it('지운 계정이 있으면 접힌 목록 단추만 보이고, 없으면 그리지 않는다', () => {
    const html = renderToStaticMarkup(
      createElement(AccountSettingsView, { ...viewProps(), deletedProfiles: [deleted] })
    )
    expect(html).toMatch(/지운 계정 (<!-- -->)?1<\/button>/)
    expect(html).toContain('aria-expanded="false"')
    expect(html).not.toContain('되살리기')

    expect(renderToStaticMarkup(createElement(AccountSettingsView, viewProps()))).not.toContain(
      'data-deleted-profiles'
    )
  })
})

describe('지운 계정 완전 삭제 단추', () => {
  it('휴지통은 "완전 삭제"로 표시한다', () => {
    const html = renderToStaticMarkup(
      createElement(InlineDeleteConfirm, {
        label: '완전 삭제',
        confirming: false,
        onRequestConfirm: () => {},
        onConfirm: () => {},
        onCancel: () => {}
      })
    )
    expect(html).toContain('title="완전 삭제"')
    const confirming = renderToStaticMarkup(
      createElement(InlineDeleteConfirm, {
        label: '완전 삭제',
        confirming: true,
        onRequestConfirm: () => {},
        onConfirm: () => {},
        onCancel: () => {}
      })
    )
    expect(confirming).toContain('완전 삭제</button>')
  })
})

describe('계정 줄을 펼쳐 메이플 ID 보기', () => {
  const character = (
    id: string,
    worldName: string,
    level: number,
    mapleIdGroup: string | null
  ): Character => ({
    id,
    name: id,
    ocid: null,
    worldName,
    className: null,
    level,
    avatarUrl: null,
    guildName: null,
    bosses: [],
    mapleIdGroup
  })
  const summaryCharacter = (
    name: string,
    worldName: string,
    level: number,
    group: string
  ): ProfileMapleIdCharacter => ({
    id: name,
    name,
    level,
    worldName,
    mapleIdGroup: group
  })

  it('사용 중인 계정만 처음부터 펼쳐 지금 캐릭터의 메이플 ID를 보이고, 지울 수 없는 첫 번째 계정에만 기본 뱃지를 단다', () => {
    const html = renderToStaticMarkup(
      createElement(AccountSettingsView, {
        profiles: [
          profile('default', '본계정', { mapleIdCount: 1 }),
          profile('abcdef12', '부계', {
            mapleIdCount: 1,
            mapleIdCharacters: [summaryCharacter('부캐', '루나', 280, 'm:side')]
          })
        ],
        activeProfileId: 'default',
        maxProfiles: 5,
        switchingTo: null,
        activeMapleIds: {
          characters: [character('본캐', '엘리시움', 290, 'm:main')],
          mapleIdNames: { 'm:main': '본계정 ID' }
        }
      })
    )
    expect(html.match(/aria-expanded="true"/g)).toHaveLength(1)
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(1)
    expect(html).toContain('data-account-maple-ids="default"')
    expect(html).not.toContain('data-account-maple-ids="abcdef12"')
    expect(html).toContain('본계정 ID')
    expect(html).not.toContain('부캐')
    expect(html.match(/>기본</g)).toHaveLength(1)
  })

  it('메이플 ID마다 붙인 이름(없으면 대표 캐릭터 외 N)·월드·캐릭터 수, 사용 중인 계정만 이름을 고친다', () => {
    const characters = [
      character('본캐', '엘리시움', 290, 'm:main'),
      character('부캐', '루나', 280, 'm:main'),
      character('다른ID', '이노시스', 270, 'm:side'),
      character('모름', '스카니아', 260, null)
    ]
    const html = renderToStaticMarkup(
      createElement(MapleIdList, {
        characters,
        mapleIdNames: { 'm:side': '부계정' },
        editable: true
      })
    )
    expect(html.match(/data-maple-id-row/g)).toHaveLength(2)
    expect(html).toContain('본캐 외 1')
    expect(html).toContain('엘리시움 · 루나 · 캐릭터 2')
    expect(html).toContain('부계정')
    expect(html).toContain('이노시스 · 캐릭터 1')
    expect(html).toContain('aria-label="부계정 이름 바꾸기"')
    // 다른 계정(계정 요약 값)은 보기만 한다
    const other = renderToStaticMarkup(
      createElement(MapleIdList, {
        characters: [summaryCharacter('부캐', '루나', 280, 'm:side')],
        mapleIdNames: {},
        editable: false
      })
    )
    expect(other).toContain('루나 · 캐릭터 1')
    expect(other).not.toContain('이름 바꾸기')
  })

  it('계정 줄마다 그 계정의 메이플 ID 수를 캐릭터 수 옆에 쓴다 (모르면 쓰지 않는다)', () => {
    const html = renderToStaticMarkup(
      createElement(AccountSettingsView, {
        profiles: [
          profile('default', '본계정', { characterCount: 4, mapleIdCount: 2, hasApiKey: true }),
          profile('abcdef12', '부계', { characterCount: 1 })
        ],
        activeProfileId: 'default',
        maxProfiles: 5,
        switchingTo: null
      })
    )
    expect(html).toMatch(/캐릭터 (<!-- -->)?4(<!-- -->)? · 메이플 ID 2/)
    expect(html).not.toMatch(/캐릭터 (<!-- -->)?1(<!-- -->)? · 메이플 ID/)
  })

  it('메이플 ID를 아는 캐릭터가 없는 계정은 화살표 없이 펼치지 않는다', () => {
    const html = renderToStaticMarkup(
      createElement(AccountSettingsView, {
        profiles: [profile('default', '본계정', {}), profile('abcdef12', '친구', {})],
        activeProfileId: 'default',
        maxProfiles: 5,
        switchingTo: null,
        activeMapleIds: { characters: [character('모름', '스카니아', 260, null)], mapleIdNames: {} }
      })
    )
    expect(html).not.toContain('data-account-toggle')
    expect(html).not.toContain('aria-expanded')
    expect(html).not.toContain('data-account-maple-ids')
  })

  it('메이플 ID를 아는 캐릭터가 없으면 그렇게 알린다', () => {
    const html = renderToStaticMarkup(
      createElement(MapleIdList, {
        characters: [character('모름', '스카니아', 260, null)],
        mapleIdNames: {},
        editable: true
      })
    )
    expect(html).toContain('메이플 ID 정보 없음')
  })
})
