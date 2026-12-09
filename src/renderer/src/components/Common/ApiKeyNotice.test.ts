import '../../test/fakeWindow'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isApiKeyMissing } from '../../hooks/useApiKeyMissing'
import { API_KEY_INPUT_REQUEST_EVENT, requestApiKeyInput } from '../../utils/apiKeyInput'
import ApiKeyNotice from './ApiKeyNotice'

/* API 키 미입력 안내 (모든 API 페이지가 같은 안내를 쓴다) */

afterEach(() => {
  vi.restoreAllMocks()
})

describe('API 키 안내', () => {
  it('제목·안내·[API 키 입력] 단추를 그린다', () => {
    const html = renderToStaticMarkup(createElement(ApiKeyNotice))
    expect(html).toContain('API 키가 필요합니다')
    expect(html).toContain('설정 &gt; 계정에서 넥슨 Open API 키를 입력하세요.')
    expect(html).toContain('API 키 입력</button>')
  })

  it('설정을 불러온 뒤 키가 없을 때만 안내한다 (불러오기 전에는 안내하지 않는다)', () => {
    expect(isApiKeyMissing({ loaded: false, hasApiKey: false })).toBe(false)
    expect(isApiKeyMissing({ loaded: true, hasApiKey: false })).toBe(true)
    expect(isApiKeyMissing({ loaded: true, hasApiKey: true })).toBe(false)
  })

  it('[API 키 입력]은 App이 받는 이동 요청을 보낸다', () => {
    const dispatch = vi.spyOn(window, 'dispatchEvent')
    requestApiKeyInput()
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect((dispatch.mock.calls[0][0] as Event).type).toBe(API_KEY_INPUT_REQUEST_EVENT)
  })
})
