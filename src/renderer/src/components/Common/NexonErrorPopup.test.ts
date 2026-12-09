import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { NexonApiErrorNoticeKind } from '@shared/types'
import { NexonErrorPopupView } from './NexonErrorPopup'

const render = (notice: Parameters<typeof NexonErrorPopupView>[0]['notice']): string =>
  renderToStaticMarkup(createElement(NexonErrorPopupView, { notice, onClose: () => {} }))

describe('넥슨 API 오류 팝업', () => {
  it('오류 종류별 제목, 넥슨 오류 이름(없으면 HTTP 상태)을 아래에 적는다', () => {
    const maintenance = render({ kind: 'MAINTENANCE', errorName: 'OPENAPI00011', status: 400 })
    expect(maintenance).toContain('넥슨 API 점검 중')
    expect(maintenance).toMatch(/data-nexon-error-code[^>]*>OPENAPI00011</)
    expect(render({ kind: 'SERVER_ERROR', status: 503 })).toContain('HTTP 503')
    expect(render({ kind: 'NETWORK' })).not.toContain('data-nexon-error-code')
  })

  it('API 키 오류·권한 없음에만 [API 키 입력] 단추', () => {
    expect(render({ kind: 'INVALID_KEY', errorName: 'OPENAPI00005' })).toContain('API 키 입력')
    expect(render({ kind: 'FORBIDDEN' })).toContain('API 키 입력')
    expect(render({ kind: 'RATE_LIMIT' })).not.toContain('API 키 입력')
  })

  it('모든 종류에 제목이 있다', () => {
    const kinds: NexonApiErrorNoticeKind[] = [
      'MAINTENANCE',
      'INVALID_KEY',
      'FORBIDDEN',
      'RATE_LIMIT',
      'SERVER_ERROR',
      'TIMEOUT',
      'NETWORK'
    ]
    for (const kind of kinds) expect(render({ kind })).toMatch(/<h3[^>]*>[^<]+</)
  })
})
