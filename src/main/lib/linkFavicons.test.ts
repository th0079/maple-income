import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const userData = mkdtempSync(join(tmpdir(), 'link-favicons-'))

vi.mock('electron', () => ({
  app: { getPath: () => userData },
  // 테스트에서는 net.fetch를 전역 fetch(vi.stubGlobal)로 돌린다
  net: { fetch: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args) }
}))
vi.mock('./logger', () => ({
  createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() })
}))

import { getLinkFavicon, iconContentType, pickFaviconUrl } from './linkFavicons'

afterAll(() => rmSync(userData, { recursive: true, force: true }))

describe('pickFaviconUrl', () => {
  it('64px 이상 중 가장 작은 아이콘, 상대 주소는 페이지 기준, mask-icon은 뺀다', () => {
    const html = `
      <link rel="mask-icon" href="/mask.svg">
      <link rel="icon" href="/16.png" sizes="16x16">
      <link rel="icon" href="/192.png" sizes="192x192">
      <link rel='shortcut icon' href='/96.png' sizes='96x96'>
      <link rel="apple-touch-icon" href="https://cdn.example.com/apple.png">`
    expect(pickFaviconUrl(html, 'https://example.com/a/b')).toBe('https://example.com/96.png')
  })

  it('큰 아이콘이 없으면 가장 큰 것, 크기가 없으면 32px로 본다', () => {
    const html = '<link rel="icon" href="a.ico"><link href="b.png" rel="icon" sizes="48x48">'
    expect(pickFaviconUrl(html, 'https://example.com/dir/page')).toBe(
      'https://example.com/dir/b.png'
    )
  })

  it('선언이 없거나 https가 아니면 null', () => {
    expect(pickFaviconUrl('<html><head></head></html>', 'https://example.com/')).toBeNull()
    expect(
      pickFaviconUrl('<link rel="icon" href="http://example.com/a.png">', 'https://example.com/')
    ).toBeNull()
  })

  it('이미지 형식은 content-type, .ico는 형식이 없어도 아이콘으로', () => {
    expect(iconContentType('image/png; charset=binary', 'https://a.com/x.png')).toBe('image/png')
    expect(iconContentType('application/octet-stream', 'https://a.com/favicon.ico')).toBe(
      'image/x-icon'
    )
    expect(iconContentType('text/html', 'https://a.com/x.png')).toBeNull()
  })
})

describe('getLinkFavicon', () => {
  const fetchMock = vi.fn()

  function respond(body: string | number[], contentType: string, url: string): Response {
    const payload = typeof body === 'string' ? body : new Uint8Array(body)
    const response = new Response(payload, { headers: { 'content-type': contentType } })
    Object.defineProperty(response, 'url', { value: url })
    return response
  }

  beforeEach(() => {
    rmSync(join(userData, 'link-favicons'), { recursive: true, force: true })
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('페이지의 아이콘 선언을 받아 data URL로 주고, 같은 사이트는 저장본을 쓴다', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/icon.png')
        ? respond([1, 2, 3], 'image/png', url)
        : respond('<link rel="icon" href="/icon.png" sizes="64x64">', 'text/html', url)
    )
    const icon = await getLinkFavicon('https://site.example.com/page')
    expect(icon).toBe(`data:image/png;base64,${Buffer.from([1, 2, 3]).toString('base64')}`)
    expect(await getLinkFavicon('https://site.example.com/other')).toBe(icon)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('선언이 없으면 /favicon.ico', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/favicon.ico')
        ? respond([9], 'application/octet-stream', url)
        : respond('<html></html>', 'text/html', url)
    )
    expect(await getLinkFavicon('https://plain.example.com/')).toBe(
      `data:image/x-icon;base64,${Buffer.from([9]).toString('base64')}`
    )
    expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual([
      'https://plain.example.com/',
      'https://plain.example.com/favicon.ico'
    ])
  })

  it('네트워크가 안 되면 저장하지 않아 다음에 다시 받는다', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    expect(await getLinkFavicon('https://down.example.com/')).toBeNull()
    fetchMock.mockReset()
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/favicon.ico')
        ? respond([7], 'image/x-icon', url)
        : respond('', 'text/html', url)
    )
    expect(await getLinkFavicon('https://down.example.com/')).toMatch(/^data:image\/x-icon/)
  })

  it('https가 아니거나 주소가 아니면 부르지 않는다', async () => {
    expect(await getLinkFavicon('http://a.com/')).toBeNull()
    expect(await getLinkFavicon(42)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
