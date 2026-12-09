import { resetFakeWindow, stubApi } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ProfileSummary } from '@shared/types'
import { nextProfileLabel, selectActiveProfile, useProfileStore } from './profileStore'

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
  resetFakeWindow()
  useProfileStore.setState({ profiles: [], activeProfileId: '', loaded: false, switchingTo: null })
})

describe('계정 목록', () => {
  it('Main의 목록과 활성 계정을 불러온다', async () => {
    stubApi('listProfiles', () => ({
      activeProfileId: 'abcdef12',
      profiles: [profile('default', '계정 1'), profile('abcdef12', '부계')],
      maxProfiles: 5
    }))
    await useProfileStore.getState().load()
    const state = useProfileStore.getState()
    expect(state.loaded).toBe(true)
    expect(selectActiveProfile(state)?.label).toBe('부계')
  })

  it('새 계정 기본 이름은 쓰지 않은 가장 작은 "계정 N"', () => {
    expect(nextProfileLabel([])).toBe('계정 1')
    expect(nextProfileLabel([{ label: '계정 1' }, { label: '부계' }])).toBe('계정 2')
    expect(nextProfileLabel([{ label: '계정 1' }, { label: '계정 2' }, { label: '계정 4' }])).toBe(
      '계정 3'
    )
  })

  it('만들기에 성공하면 목록을 다시 읽고, 실패하면 이유를 그대로 돌려준다', async () => {
    let listed = 0
    stubApi('listProfiles', () => {
      listed += 1
      return {
        activeProfileId: 'default',
        profiles: [profile('default', '계정 1')],
        maxProfiles: 5
      }
    })
    stubApi('createProfile', (label) =>
      label === '중복'
        ? { success: false, error: '같은 이름의 계정이 이미 있습니다.' }
        : { success: true, profile: profile('abcdef12', String(label)) }
    )
    expect((await useProfileStore.getState().createProfile('부계')).success).toBe(true)
    expect(listed).toBe(1)
    const failed = await useProfileStore.getState().createProfile('중복')
    expect(failed).toEqual({ success: false, error: '같은 이름의 계정이 이미 있습니다.' })
    expect(listed).toBe(1)
  })
})

describe('계정 바꾸기', () => {
  beforeEach(() => {
    useProfileStore.setState({
      profiles: [profile('default', '계정 1'), profile('abcdef12', '부계')],
      activeProfileId: 'default',
      loaded: true
    })
  })

  it('성공하면 창이 다시 불러와질 때까지 바꾸는 중 표시를 유지한다', async () => {
    stubApi('switchProfile', () => ({ success: true }))
    const result = await useProfileStore.getState().switchProfile('abcdef12')
    expect(result.success).toBe(true)
    expect(useProfileStore.getState().switchingTo).toBe('abcdef12')
  })

  it('실패하거나 오류가 나면 표시를 걷고 이유를 돌려준다', async () => {
    stubApi('switchProfile', () => ({ success: false, error: '계정 데이터를 열지 못했습니다.' }))
    expect((await useProfileStore.getState().switchProfile('abcdef12')).error).toBe(
      '계정 데이터를 열지 못했습니다.'
    )
    expect(useProfileStore.getState().switchingTo).toBeNull()

    stubApi('switchProfile', () => {
      throw new Error('IPC 실패')
    })
    expect((await useProfileStore.getState().switchProfile('abcdef12')).error).toBe('IPC 실패')
    expect(useProfileStore.getState().switchingTo).toBeNull()
  })

  it('지금 계정이나 바꾸는 중에는 다시 요청하지 않는다', async () => {
    let calls = 0
    stubApi('switchProfile', () => {
      calls += 1
      return { success: true }
    })
    await useProfileStore.getState().switchProfile('default')
    expect(calls).toBe(0)
    await useProfileStore.getState().switchProfile('abcdef12')
    await useProfileStore.getState().switchProfile('abcdef12')
    expect(calls).toBe(1)
  })
})
