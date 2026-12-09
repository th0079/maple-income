import { describe, expect, it } from 'vitest'
import {
  NexonApiError,
  classifyNexonError,
  createNexonError,
  isMissingDataError,
  nexonRetryDelayMs,
  readNexonErrorName,
  shouldRetryNexonError
} from './nexonErrors'

describe('넥슨 API 오류 분류', () => {
  it('응답 본문의 오류 이름으로 원인을 나눈다 (400에도 API 키 오류가 섞여 있다)', () => {
    expect(classifyNexonError(400, 'OPENAPI00003')).toBe('NOT_FOUND')
    expect(classifyNexonError(400, 'OPENAPI00005')).toBe('INVALID_KEY')
    expect(classifyNexonError(400, 'OPENAPI00009')).toBe('DATA_NOT_READY')
    expect(classifyNexonError(503, 'OPENAPI00011')).toBe('MAINTENANCE')
  })

  it('오류 이름이 없으면 HTTP 상태로 판단하고, 이름 없는 400은 예전처럼 캐릭터 없음이다', () => {
    expect(classifyNexonError(400)).toBe('NOT_FOUND')
    expect(classifyNexonError(403)).toBe('FORBIDDEN')
    expect(classifyNexonError(429)).toBe('RATE_LIMIT')
    expect(classifyNexonError(502)).toBe('SERVER_ERROR')
    expect(classifyNexonError(418)).toBe('UNKNOWN')
  })

  it('사용자 문구는 원인에 맞게 만들고, 알 수 없는 상태는 코드를 보여 준다', () => {
    expect(createNexonError(400, 'OPENAPI00005').message).toBe('API 키가 올바르지 않습니다.')
    expect(createNexonError(400).message).toBe('캐릭터를 찾을 수 없습니다.')
    expect(createNexonError(418).message).toBe('API 오류 (418)')
  })

  it('응답 본문에서 오류 이름을 읽고, 형식이 다르면 무시한다', () => {
    expect(readNexonErrorName({ error: { name: 'OPENAPI00004', message: 'x' } })).toBe(
      'OPENAPI00004'
    )
    expect(readNexonErrorName(undefined)).toBeUndefined()
    expect(readNexonErrorName({ error: 'text' })).toBeUndefined()
  })

  it('날짜별 조회는 데이터 없음 계열만 null로 바꾸고 API 키 오류는 그대로 알린다', () => {
    expect(isMissingDataError(createNexonError(400, 'OPENAPI00003'))).toBe(true)
    expect(isMissingDataError(createNexonError(400, 'OPENAPI00009'))).toBe(true)
    expect(isMissingDataError(createNexonError(400, 'OPENAPI00005'))).toBe(false)
    expect(isMissingDataError(new NexonApiError('TIMEOUT'))).toBe(false)
    expect(isMissingDataError(new Error('캐릭터를 찾을 수 없습니다.'))).toBe(false)
  })
})

describe('재시도 판단 (넥슨 Open API AI 에이전트 가이드)', () => {
  it('서버 오류·호출량 초과·점검은 다시 보내고, 데이터 준비 중은 한 번만', () => {
    expect(shouldRetryNexonError(500, 'OPENAPI00001', 0)).toBe(true)
    expect(shouldRetryNexonError(429, 'OPENAPI00007', 1)).toBe(true)
    expect(shouldRetryNexonError(400, 'OPENAPI00010', 0)).toBe(true)
    expect(shouldRetryNexonError(503, 'OPENAPI00011', 0)).toBe(true)
    expect(shouldRetryNexonError(400, 'OPENAPI00009', 0)).toBe(true)
    expect(shouldRetryNexonError(400, 'OPENAPI00009', 1)).toBe(false)
  })

  it('권한·식별자·파라미터·키·경로 오류는 다시 보내지 않는다 (500으로 와도 이름을 따른다)', () => {
    for (const name of [
      'OPENAPI00002',
      'OPENAPI00003',
      'OPENAPI00004',
      'OPENAPI00005',
      'OPENAPI00006'
    ]) {
      expect(shouldRetryNexonError(400, name, 0)).toBe(false)
    }
    expect(shouldRetryNexonError(500, 'OPENAPI00004', 0)).toBe(false)
  })

  it('오류 이름이 없으면 429·5xx만 다시 보낸다', () => {
    expect(shouldRetryNexonError(429, undefined, 0)).toBe(true)
    expect(shouldRetryNexonError(502, undefined, 0)).toBe(true)
    expect(shouldRetryNexonError(400, undefined, 0)).toBe(false)
    expect(shouldRetryNexonError(403, undefined, 0)).toBe(false)
  })

  it('대기 시간은 지수 백오프 + 지터, Retry-After가 있으면 그 값', () => {
    expect(nexonRetryDelayMs(0, null, 700, () => 0)).toBe(700)
    expect(nexonRetryDelayMs(1, null, 700, () => 0)).toBe(1400)
    expect(nexonRetryDelayMs(2, null, 700, () => 0.5)).toBe(2800 + 350)
    expect(nexonRetryDelayMs(1, '3', 700, () => 0.9)).toBe(3000)
  })
})
