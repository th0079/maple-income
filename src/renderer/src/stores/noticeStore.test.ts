import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { notifySuccess, notifyUndoable, resetNotices, useNoticeStore } from './noticeStore'

const messages = (): string[] => useNoticeStore.getState().notices.map((notice) => notice.message)

beforeEach(() => {
  vi.useFakeTimers()
  resetNotices()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('등록·추가 완료 알림', () => {
  it('같은 문구라도 등록할 때마다 보여 준다 (오류처럼 막지 않는다)', () => {
    notifySuccess('몽환의 벨트 수익 등록 · 19억')
    notifySuccess('몽환의 벨트 수익 등록 · 19억')
    expect(messages()).toEqual(['몽환의 벨트 수익 등록 · 19억', '몽환의 벨트 수익 등록 · 19억'])
    expect(useNoticeStore.getState().notices.every((notice) => notice.tone === 'success')).toBe(
      true
    )
  })

  it('완료 알림은 최근 3개만 남기고, 오류 알림은 건드리지 않는다', () => {
    useNoticeStore.getState().pushNotice('저장하지 못했습니다', 'error')
    for (const name of ['A', 'B', 'C', 'D']) notifySuccess(`${name} 추가`)
    expect(messages()).toEqual(['저장하지 못했습니다', 'B 추가', 'C 추가', 'D 추가'])
  })

  it('완료 알림은 2.5초 뒤, 오류 알림은 6초 뒤 사라진다', () => {
    notifySuccess('사냥 기록 추가')
    useNoticeStore.getState().pushNotice('저장하지 못했습니다', 'error')
    vi.advanceTimersByTime(2_500)
    expect(messages()).toEqual(['저장하지 못했습니다'])
    vi.advanceTimersByTime(3_500)
    expect(messages()).toEqual([])
  })
})

describe('되돌리기 알림', () => {
  it('단추가 있는 완료 알림은 6초 동안 보여 준다', () => {
    notifyUndoable('가계부 삭제', async () => true)
    vi.advanceTimersByTime(2_500)
    expect(messages()).toEqual(['가계부 삭제'])
    vi.advanceTimersByTime(3_500)
    expect(messages()).toEqual([])
  })

  it('되돌리면 완료를, 되돌리지 못하면 오류를 알린다', async () => {
    notifyUndoable('A 삭제', async () => true)
    notifyUndoable('B 삭제', async () => false)
    const [first, second] = useNoticeStore.getState().notices
    first.action?.run()
    second.action?.run()
    await vi.runAllTicks()
    await Promise.resolve()
    expect(useNoticeStore.getState().notices.map((n) => [n.message, n.tone])).toEqual(
      expect.arrayContaining([
        ['되돌렸습니다', 'success'],
        ['되돌리지 못했습니다', 'error']
      ])
    )
  })
})
