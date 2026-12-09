import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE_ID, MAX_PROFILES, PROFILE_LABEL_MAX_LENGTH } from '@shared/types'
import { EMPTY_QUEST_STATE } from '@shared/quests'
import {
  addProfile,
  createDefaultRegistry,
  isValidProfileId,
  normalizeProfileLabel,
  parseDeletedProfileBackupId,
  parseProfileRegistry,
  pickRestoredProfileLabel,
  parseUserProfile,
  removeProfile,
  renameProfile,
  setActiveProfile,
  updateUserProfile,
  type ProfileRegistry
} from './profileRegistry'

const NOW = '2026-10-04T00:00:00.000Z'

function withProfiles(count: number): ProfileRegistry {
  let registry = createDefaultRegistry(NOW)
  for (let i = 1; i < count; i += 1) {
    registry = addProfile(registry, {
      id: `profile${i}x`,
      label: `계정 ${i + 1}`,
      nowIso: NOW
    }).registry
  }
  return registry
}

describe('계정 목록 읽기', () => {
  it('파일이 없거나 깨졌으면 기본 계정 하나 (기존 데이터 app-data.db)', () => {
    for (const value of [null, undefined, 'x', 3, {}, { profiles: 'x' }]) {
      expect(parseProfileRegistry(value, NOW)).toEqual(createDefaultRegistry(NOW))
    }
    expect(createDefaultRegistry(NOW).profiles).toEqual([
      { id: DEFAULT_PROFILE_ID, label: '계정 1', createdAt: NOW }
    ])
  })

  it('잘못된 항목·같은 id는 버리고, 기본 계정이 빠졌으면 맨 앞에 되살린다', () => {
    const parsed = parseProfileRegistry(
      {
        activeProfileId: 'abcdef12',
        profiles: [
          { id: 'abcdef12', label: '  부계  ', createdAt: 'c1' },
          { id: 'abcdef12', label: '중복', createdAt: 'c2' },
          { id: '../evil', label: '경로', createdAt: 'c3' },
          { id: 'zzzzzz99', label: '', createdAt: 'c4' },
          { id: 'yyyyyy88', label: '이름', createdAt: 5 }
        ]
      },
      NOW
    )
    expect(parsed.profiles.map((profile) => profile.id)).toEqual([
      DEFAULT_PROFILE_ID,
      'abcdef12',
      'yyyyyy88'
    ])
    expect(parsed.profiles[1].label).toBe('부계')
    expect(parsed.profiles[2].createdAt).toBe(NOW)
    expect(parsed.activeProfileId).toBe('abcdef12')
  })

  it('활성 계정이 목록에 없으면 기본 계정, 최대 개수를 넘는 항목은 버린다', () => {
    const profiles = Array.from({ length: 8 }, (_, i) => ({
      id: `profile${i}x`,
      label: `계정 ${i + 2}`,
      createdAt: NOW
    }))
    const parsed = parseProfileRegistry({ activeProfileId: 'missing1', profiles }, NOW)
    expect(parsed.profiles).toHaveLength(MAX_PROFILES)
    expect(parsed.profiles[0].id).toBe(DEFAULT_PROFILE_ID)
    expect(parsed.activeProfileId).toBe(DEFAULT_PROFILE_ID)
  })

  it('계정 id는 파일 이름에 쓰이므로 영문 소문자·숫자만 받는다', () => {
    expect(isValidProfileId(DEFAULT_PROFILE_ID)).toBe(true)
    expect(isValidProfileId('a1b2c3d4e5f6')).toBe(true)
    for (const id of ['', 'short', '../x/y/z', 'ABCDEF12', 'abc def12', 12345678, null]) {
      expect(isValidProfileId(id), String(id)).toBe(false)
    }
  })
})

describe('계정 이름', () => {
  it('앞뒤·연속 공백을 정리하고, 비었거나 너무 길면 거절한다', () => {
    expect(normalizeProfileLabel('  본계   메인 ')).toBe('본계 메인')
    expect(() => normalizeProfileLabel('   ')).toThrow('계정 이름을 입력하세요')
    expect(() => normalizeProfileLabel(null)).toThrow()
    expect(normalizeProfileLabel('가'.repeat(PROFILE_LABEL_MAX_LENGTH))).toHaveLength(
      PROFILE_LABEL_MAX_LENGTH
    )
    expect(() => normalizeProfileLabel('가'.repeat(PROFILE_LABEL_MAX_LENGTH + 1))).toThrow(
      `${PROFILE_LABEL_MAX_LENGTH}자`
    )
  })

  it('저장된 이름이 지금 제한보다 길면(예전 20자 제한) 계정을 버리지 않고 앞 8자만 남긴다', () => {
    expect(PROFILE_LABEL_MAX_LENGTH).toBe(8)
    const registry = parseProfileRegistry(
      {
        activeProfileId: 'abcdef12',
        profiles: [
          { id: DEFAULT_PROFILE_ID, label: '본계정 메이플 메인 캐릭터', createdAt: 'x' },
          { id: 'abcdef12', label: '  부캐   창고 계정입니다  ', createdAt: 'x' }
        ]
      },
      '2026-11-02T00:00:00.000Z'
    )
    expect(registry.profiles.map((profile) => profile.label)).toEqual([
      '본계정 메이플',
      '부캐 창고 계정'
    ])
    expect(registry.activeProfileId).toBe('abcdef12')
  })
})

describe('계정 만들기·이름 바꾸기·지우기·바꾸기', () => {
  it('새 계정은 끝에 붙고 활성 계정은 그대로, 원래 목록은 고치지 않는다', () => {
    const before = createDefaultRegistry(NOW)
    const { registry, profile } = addProfile(before, { id: 'abcdef12', label: '부계', nowIso: NOW })
    expect(registry.profiles.map((item) => item.id)).toEqual([DEFAULT_PROFILE_ID, 'abcdef12'])
    expect(profile).toEqual({ id: 'abcdef12', label: '부계', createdAt: NOW })
    expect(registry.activeProfileId).toBe(DEFAULT_PROFILE_ID)
    expect(before.profiles).toHaveLength(1)
  })

  it(`최대 ${MAX_PROFILES}개, 같은 이름(대소문자·공백 무시)·같은 id·잘못된 id는 거절`, () => {
    const full = withProfiles(MAX_PROFILES)
    expect(() => addProfile(full, { id: 'another1', label: '여섯', nowIso: NOW })).toThrow(
      `최대 ${MAX_PROFILES}개`
    )
    const two = withProfiles(2)
    expect(() => addProfile(two, { id: 'another1', label: ' 계정  2 ', nowIso: NOW })).toThrow(
      '같은 이름'
    )
    expect(() => addProfile(two, { id: 'profile1x', label: '새', nowIso: NOW })).toThrow(
      '이미 있는'
    )
    expect(() => addProfile(two, { id: DEFAULT_PROFILE_ID, label: '새', nowIso: NOW })).toThrow()
    expect(() => addProfile(two, { id: '../x', label: '새', nowIso: NOW })).toThrow()
  })

  it('이름 바꾸기: 자기 이름은 그대로 둘 수 있고 다른 계정과 같으면 거절', () => {
    const two = withProfiles(2)
    expect(renameProfile(two, 'profile1x', '계정 2').profile.label).toBe('계정 2')
    const renamed = renameProfile(two, DEFAULT_PROFILE_ID, '본계')
    expect(renamed.registry.profiles[0].label).toBe('본계')
    expect(() => renameProfile(two, DEFAULT_PROFILE_ID, '계정 2')).toThrow('같은 이름')
    expect(() => renameProfile(two, 'nothere1', '새')).toThrow('찾을 수 없')
  })

  it('지우기: 첫 번째 계정과 사용 중인 계정은 지울 수 없다', () => {
    const three = withProfiles(3)
    expect(() => removeProfile(three, DEFAULT_PROFILE_ID)).toThrow('첫 번째 계정')
    const active = setActiveProfile(three, 'profile2x')
    expect(() => removeProfile(active, 'profile2x')).toThrow('사용 중')
    const { registry, profile } = removeProfile(active, 'profile1x')
    expect(profile.id).toBe('profile1x')
    expect(registry.profiles.map((item) => item.id)).toEqual([DEFAULT_PROFILE_ID, 'profile2x'])
    expect(registry.activeProfileId).toBe('profile2x')
  })

  it('바꾸기: 목록에 있는 계정만', () => {
    const two = withProfiles(2)
    expect(setActiveProfile(two, 'profile1x').activeProfileId).toBe('profile1x')
    expect(() => setActiveProfile(two, 'missing1')).toThrow('찾을 수 없')
  })
})

describe('계정 통합 유저 프로필', () => {
  const AVATAR = 'data:image/webp;base64,AAAA'

  it('닉네임은 앞뒤 공백을 지우고, 이미지는 data:image/ URL만 받는다', () => {
    expect(parseUserProfile({ nickname: '  메이플  ', avatar: AVATAR })).toEqual({
      nickname: '메이플',
      avatar: AVATAR
    })
    expect(parseUserProfile({ nickname: 3, avatar: 'https://evil.example/a.png' })).toEqual({
      nickname: '',
      avatar: ''
    })
    expect(parseUserProfile(null)).toEqual({ nickname: '', avatar: '' })
    expect([...parseUserProfile({ nickname: '가'.repeat(100) }).nickname]).toHaveLength(40)
  })

  it('목록 파일에 프로필이 있으면 읽고, 없으면 비워 둔다(첫 계정 설정에서 옮겨 올 차례)', () => {
    const withUser = parseProfileRegistry(
      { profiles: [], user: { nickname: '본인', avatar: AVATAR } },
      NOW
    )
    expect(withUser.user).toEqual({ nickname: '본인', avatar: AVATAR })
    expect(parseProfileRegistry({ profiles: [] }, NOW).user).toBeUndefined()
  })

  it('출석·레벨·펫 기록을 함께 읽고, 깨진 값은 기본값으로 바꾼다', () => {
    const progress = {
      totalXp: 130,
      streak: 4,
      bestStreak: 9,
      attendanceDays: 12,
      lastAttendanceDate: '2026-10-06',
      attendanceWeekKey: '2026-10-01',
      weekAttendanceDays: 4,
      petEnabled: false,
      townEnabled: false,
      selectedPetId: 'orange-mushroom',
      selectedTownId: 'henesys'
    }
    // 퀘스트·업적 이전 버전에 저장한 기록은 퀘스트·업적·칭호가 비어 있고 관리자 등급이 꺼진 것으로 읽는다
    expect(parseProfileRegistry({ profiles: [], progress }, NOW).progress).toEqual({
      ...progress,
      quests: EMPTY_QUEST_STATE,
      achievements: {},
      selectedTitleId: '',
      selectedPillSkinId: '',
      admin: false
    })
    expect(
      parseProfileRegistry({ profiles: [], progress: { totalXp: 'x' } }, NOW).progress
    ).toMatchObject({ totalXp: 0, petEnabled: true, selectedPetId: '' })
    expect(parseProfileRegistry({ profiles: [] }, NOW).progress).toBeUndefined()
  })

  it('보낸 항목만 바꾸고, 계정 목록·활성 계정은 그대로 둔다', () => {
    const registry = setActiveProfile(withProfiles(2), 'profile1x')
    const first = updateUserProfile(registry, { nickname: '닉', avatar: AVATAR })
    expect(first.user).toEqual({ nickname: '닉', avatar: AVATAR })
    const second = updateUserProfile(first.registry, { avatar: '' })
    expect(second.user).toEqual({ nickname: '닉', avatar: '' })
    expect(second.registry.profiles).toEqual(registry.profiles)
    expect(second.registry.activeProfileId).toBe('profile1x')
  })

  it('저장할 수 없는 이미지는 거절한다 (빈 값으로 지우기는 허용)', () => {
    expect(() =>
      updateUserProfile(createDefaultRegistry(NOW), { avatar: 'javascript:alert(1)' })
    ).toThrow('프로필 이미지')
  })
})

describe('지운 계정 백업 이름·되살릴 이름', () => {
  it('백업 이름에서 계정 id와 지운 시각을 읽는다', () => {
    expect(parseDeletedProfileBackupId('a8713bf8f704-2026-10-24T18-42-46-739Z')).toEqual({
      profileId: 'a8713bf8f704',
      deletedAt: '2026-10-24T18:42:46.739Z'
    })
  })

  it('형식이 다르거나 경로 문자가 있거나 기본 계정이면 null', () => {
    expect(parseDeletedProfileBackupId('../a8713bf8f704-2026-10-24T18-42-46-739Z')).toBeNull()
    expect(parseDeletedProfileBackupId('a8713bf8f704-2026-10-24')).toBeNull()
    expect(parseDeletedProfileBackupId(`${DEFAULT_PROFILE_ID}-2026-10-24T18-42-46-739Z`)).toBeNull()
    expect(parseDeletedProfileBackupId(null)).toBeNull()
  })

  it('지울 때 이름을 쓰고, 없거나 겹치면 쓰지 않은 "복구 N"', () => {
    const registry = addProfile(createDefaultRegistry(NOW), {
      id: 'profile1x',
      label: '복구 1',
      nowIso: NOW
    }).registry
    expect(pickRestoredProfileLabel(registry, '부계')).toBe('부계')
    expect(pickRestoredProfileLabel(registry, null)).toBe('복구 2')
    expect(pickRestoredProfileLabel(registry, '계정 1')).toBe('복구 2')
  })
})
