import { apiCalls, resetFakeWindow } from '../test/fakeWindow'
import { beforeEach, describe, expect, it } from 'vitest'
import { useCharacterStore } from './characterStore'
import { useLedgerStore } from './ledgerStore'
import { resetNotices, useNoticeStore } from './noticeStore'
import { usePotionSessionStore } from './potionSessionStore'
import { DataNotLoadedError } from './storeGuards'
import { reportError } from '../utils/errorReporting'

beforeEach(() => {
  resetFakeWindow()
  resetNotices()
  useLedgerStore.setState({ entries: [], loaded: false })
  usePotionSessionStore.setState({ entries: [], loaded: false })
  useCharacterStore.setState({ characters: [], loaded: false })
})

describe('불러오기 전 저장 막기', () => {
  it('가계부를 불러오기 전에는 항목을 추가해도 저장하지 않는다', async () => {
    await expect(
      useLedgerStore.getState().addEntry('income', '사냥', 1_000)
    ).rejects.toBeInstanceOf(DataNotLoadedError)
    expect(apiCalls).toEqual([])
  })

  it('사냥 기록은 가계부까지 불러온 뒤에만 저장한다', async () => {
    usePotionSessionStore.setState({ loaded: true })
    await expect(usePotionSessionStore.getState().addEntry(30, 1_000, 0)).rejects.toBeInstanceOf(
      DataNotLoadedError
    )
    expect(apiCalls).toEqual([])
  })

  it('캐릭터를 불러오기 전에는 보스 체크를 바꾸지 않고 안내만 한다', () => {
    useCharacterStore.getState().toggleClear('a', '카링__익스트림')

    expect(useCharacterStore.getState().characters).toEqual([])
    expect(apiCalls).toEqual([])
    expect(useNoticeStore.getState().notices[0]).toMatchObject({ tone: 'info' })
  })
})

describe('알림', () => {
  it('불러오기 전 저장은 안내로, 그 밖의 오류는 오류 알림으로 보여 주고 같은 문구는 반복하지 않는다', () => {
    reportError('test', new DataNotLoadedError())
    reportError('test', new Error('boom'))
    reportError('test', new Error('boom again'))

    const notices = useNoticeStore.getState().notices
    expect(notices.map((notice) => notice.tone)).toEqual(['info', 'error'])
  })
})
