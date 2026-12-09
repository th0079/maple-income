import { describe, expect, it } from 'vitest'
import { nexonErrorName, readNexonErrorCode } from '@shared/nexonErrorCode'
import {
  isUserFacingText,
  parseError,
  partialFailureMessage,
  userErrorMessage
} from './ipcErrorMessage'

/** Main에서 던진 오류가 IPC를 건너 Renderer에 도착한 모양 */
function ipcError(channel: string, name: string, message: string): Error {
  return new Error(`Error invoking remote method '${channel}': ${name}: ${message}`)
}

describe('parseError', () => {
  it('IPC 머리말과 오류 이름을 떼고 넥슨 오류 종류를 읽는다', () => {
    expect(
      parseError(
        ipcError('api:lookup-character', 'NexonApiError[NOT_FOUND]', '캐릭터를 찾을 수 없습니다.')
      )
    ).toEqual({
      message: '캐릭터를 찾을 수 없습니다.',
      errorName: 'NexonApiError[NOT_FOUND]',
      nexonCode: 'NOT_FOUND'
    })
  })

  it('예전 형식(종류 없는 NexonApiError)·화면에서 만든 오류도 읽는다', () => {
    expect(parseError(ipcError('api:x', 'NexonApiError', '넥슨 API 점검 중입니다.'))).toMatchObject(
      { message: '넥슨 API 점검 중입니다.', nexonCode: undefined }
    )
    const local = new TypeError('fetch failed')
    expect(parseError(local)).toMatchObject({ message: 'fetch failed', errorName: 'TypeError' })
    expect(parseError('문자열')).toBeNull()
    expect(parseError(new Error(''))).toBeNull()
  })
})

describe('userErrorMessage', () => {
  it('넥슨 대상 없음은 화면이 정한 문구, 없으면 fallback', () => {
    const notFound = ipcError(
      'api:x',
      'NexonApiError[BAD_REQUEST]',
      '조회할 정보를 찾을 수 없습니다.'
    )
    expect(
      userErrorMessage(notFound, '캐릭터를 찾을 수 없습니다.', {
        notFound: '캐릭터를 찾을 수 없습니다.'
      })
    ).toBe('캐릭터를 찾을 수 없습니다.')
    expect(userErrorMessage(notFound, '장비 정보를 불러오지 못했습니다.')).toBe(
      '장비 정보를 불러오지 못했습니다.'
    )
  })

  it('팝업으로 알리는 종류(점검·키·호출량 등)는 이유를 또 쓰지 않고 fallback만', () => {
    for (const code of [
      'MAINTENANCE',
      'INVALID_KEY',
      'RATE_LIMIT',
      'TIMEOUT',
      'UNKNOWN'
    ] as const) {
      expect(
        userErrorMessage(ipcError('api:x', nexonErrorName(code), '이유'), '불러오지 못했습니다.')
      ).toBe('불러오지 못했습니다.')
    }
  })

  it('데이터 준비 중은 Main 문구를 그대로', () => {
    expect(
      userErrorMessage(
        ipcError('api:x', 'NexonApiError[DATA_NOT_READY]', '넥슨 API 데이터를 준비 중입니다.'),
        'x'
      )
    ).toBe('넥슨 API 데이터를 준비 중입니다.')
  })

  it('앱이 만든 한국어 문구는 그대로, 영어 원문·개발용 글자는 fallback', () => {
    expect(userErrorMessage(new Error('이미지가 너무 큽니다.'), 'x')).toBe('이미지가 너무 큽니다.')
    expect(userErrorMessage(new TypeError('fetch failed'), '불러오지 못했습니다.')).toBe(
      '불러오지 못했습니다.'
    )
    expect(
      userErrorMessage(new Error('허용되지 않은 요청입니다 (api:get-stat)'), '불러오지 못했습니다.')
    ).toBe('불러오지 못했습니다.')
    expect(userErrorMessage(undefined, '대신')).toBe('대신')
  })
})

describe('isUserFacingText', () => {
  it('한국어이고 개발용 글자가 없어야 한다', () => {
    expect(isUserFacingText('저장하지 못했습니다.')).toBe(true)
    expect(isUserFacingText('Failed to fetch')).toBe(false)
    expect(isUserFacingText('오류 OPENAPI00004')).toBe(false)
    expect(isUserFacingText('NexonApiError 발생')).toBe(false)
  })
})

describe('partialFailureMessage', () => {
  it('빠진 부분 이름만, 많으면 줄여서', () => {
    expect(partialFailureMessage([])).toBeNull()
    expect(partialFailureMessage(['기타 능력치'])).toBe(
      '일부 정보를 불러오지 못했습니다: 기타 능력치'
    )
    expect(partialFailureMessage(['A', 'B', 'A', 'C', 'D', 'E', 'F'])).toBe(
      '일부 정보를 불러오지 못했습니다: A, B, C, D 외 2개'
    )
  })
})

describe('nexonErrorCode', () => {
  it('오류 이름에 종류를 싣고 다시 읽는다', () => {
    expect(nexonErrorName('NOT_FOUND')).toBe('NexonApiError[NOT_FOUND]')
    expect(readNexonErrorCode('NexonApiError[RATE_LIMIT]')).toBe('RATE_LIMIT')
    expect(readNexonErrorCode('NexonApiError[NOPE]')).toBeUndefined()
    expect(readNexonErrorCode('NexonApiError')).toBeUndefined()
    expect(readNexonErrorCode(undefined)).toBeUndefined()
  })
})
