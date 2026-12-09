import { beforeEach, describe, expect, it, vi } from 'vitest'

const sent: Array<[string, unknown]> = []
vi.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: () => [
      {
        isDestroyed: () => false,
        webContents: { send: (c: string, v: unknown) => sent.push([c, v]) }
      }
    ]
  }
}))

import { NexonApiError } from './nexonErrors'
import {
  NOTICE_INTERVAL_MS,
  reportNexonFailure,
  resetNoticeThrottleForTest,
  shouldSendNotice,
  toNexonErrorNotice
} from './nexonErrorNotice'

beforeEach(() => {
  sent.length = 0
  resetNoticeThrottleForTest()
})

describe('넥슨 API 오류 팝업 알림', () => {
  it('점검·키 오류·권한·호출량·서버 오류·지연·네트워크만 알리고, 오류 이름·상태를 함께 보낸다', () => {
    expect(toNexonErrorNotice(new NexonApiError('MAINTENANCE', 'm', 400, 'OPENAPI00011'))).toEqual({
      kind: 'MAINTENANCE',
      errorName: 'OPENAPI00011',
      status: 400
    })
    expect(toNexonErrorNotice(new NexonApiError('INVALID_KEY'))).toEqual({ kind: 'INVALID_KEY' })
    expect(toNexonErrorNotice(new NexonApiError('TIMEOUT'))?.kind).toBe('TIMEOUT')
    const network = new TypeError('fetch failed')
    expect(toNexonErrorNotice(network)).toEqual({ kind: 'NETWORK' })
  })

  it('캐릭터 없음·대상 없음·데이터 준비 중·알 수 없는 오류는 화면이 다루므로 알리지 않는다', () => {
    expect(toNexonErrorNotice(new NexonApiError('NOT_FOUND'))).toBeNull()
    expect(toNexonErrorNotice(new NexonApiError('BAD_REQUEST'))).toBeNull()
    expect(toNexonErrorNotice(new NexonApiError('DATA_NOT_READY'))).toBeNull()
    expect(toNexonErrorNotice(new NexonApiError('UNKNOWN'))).toBeNull()
    expect(toNexonErrorNotice(new Error('x'))).toBeNull()
  })

  it('같은 종류는 1분에 한 번만, 다른 종류는 따로 보낸다', () => {
    expect(shouldSendNotice('MAINTENANCE', 0)).toBe(true)
    expect(shouldSendNotice('MAINTENANCE', NOTICE_INTERVAL_MS - 1)).toBe(false)
    expect(shouldSendNotice('RATE_LIMIT', 10)).toBe(true)
    expect(shouldSendNotice('MAINTENANCE', NOTICE_INTERVAL_MS)).toBe(true)
  })

  it('모든 창에 nexon:api-error로 보낸다', () => {
    reportNexonFailure(new NexonApiError('MAINTENANCE', 'm', 400, 'OPENAPI00010'))
    reportNexonFailure(new NexonApiError('MAINTENANCE', 'm', 400, 'OPENAPI00010'))
    reportNexonFailure(new NexonApiError('NOT_FOUND'))
    expect(sent).toEqual([
      ['nexon:api-error', { kind: 'MAINTENANCE', errorName: 'OPENAPI00010', status: 400 }]
    ])
  })
})
