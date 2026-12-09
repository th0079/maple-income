import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const userData = mkdtempSync(join(tmpdir(), 'event-images-'))

vi.mock('electron', () => ({
  app: { getPath: () => userData },
  nativeImage: {
    createFromBuffer: (buffer: Buffer) => {
      const size = { width: 1000, height: 4000 }
      const crop = vi.fn((rect: { width: number; height: number }) => ({
        resize: vi.fn(() => ({ toJPEG: () => Buffer.from(`jpeg:${rect.width}x${rect.height}`) }))
      }))
      return {
        isEmpty: () => buffer.length === 0,
        getSize: () => size,
        crop
      }
    }
  }
}))
vi.mock('./logger', () => ({
  createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() })
}))
vi.mock('./nexonClient', () => ({
  NEXON_BASE: 'https://open.api.nexon.com/maplestory/v1',
  getApiKey: vi.fn(() => 'test-key'),
  nexonFetchQuietly: vi.fn()
}))
vi.mock('./eventNotices', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./eventNotices')>()),
  isListedEventNotice: vi.fn((id: number) => id !== 404)
}))

import { nexonFetchQuietly } from './nexonClient'
import {
  SITE_EVENT_LIST_URL,
  extractEventImageUrl,
  getEventNoticeImage,
  parseSiteEventThumbnails,
  resetEventNoticeImagesForTest
} from './eventNoticeImages'

const BODY_IMAGE = 'https://lwi.nexon.com/maplestory/2026/1119_board/SKZBRGWX3OQF42KN.png'
const THUMB = (oid: string): string =>
  `https://file.nexon.com/NxFile/download/FileDownloader.aspx?oidFile=${oid}`

/** 홈페이지 이벤트 목록 모양 (위 배너 + 아래 목록, 같은 공지가 두 번 나온다) */
const SITE_HTML = `
<ul class="event_all_banner">
  <li><a href="/News/Event/1416"><img src="${THUMB('111')}" alt="" /></a>
    <dl><dt><a href="/News/Event/1416">메이플스토리X 블루 아카이브</a></dt></dl></li>
  <li><a href="/News/Event/1411"><img src="${THUMB('222')}" alt="" /></a></li>
</ul>
<dt><a href="/News/Event/Ongoing/1416"><img src="${THUMB('999')}" alt="종료된 이벤트 섬네일" /></a></dt>
<dt><a href="/News/Event/Ongoing/1334"><img src="https://evil.example.com/x.png" /></a></dt>
`

afterAll(() => rmSync(userData, { recursive: true, force: true }))

describe('parseSiteEventThumbnails', () => {
  it('공지 번호별 썸네일 주소 (처음 것, nexon.com https만)', () => {
    const thumbnails = parseSiteEventThumbnails(SITE_HTML)
    expect([...thumbnails]).toEqual([
      [1416, THUMB('111')],
      [1411, THUMB('222')]
    ])
    expect(parseSiteEventThumbnails('<html></html>').size).toBe(0)
    expect(parseSiteEventThumbnails(null).size).toBe(0)
  })
})

describe('extractEventImageUrl', () => {
  it('nexon.com https의 첫 png·jpg 이미지를 고른다', () => {
    const html = `<p>안내</p><img src="https://lwi.nexon.com/a/anim.gif"><img alt="" src="${BODY_IMAGE}" style="width: 100%;"><img src="https://lwi.nexon.com/b.jpg">`
    expect(extractEventImageUrl(html)).toBe(BODY_IMAGE)
  })

  it('다른 주소·http·이미지 없음은 null, &amp;는 풀어 준다', () => {
    expect(extractEventImageUrl('<img src="https://evil.example.com/a.png">')).toBeNull()
    expect(extractEventImageUrl('<img src="http://lwi.nexon.com/a.png">')).toBeNull()
    expect(
      extractEventImageUrl('<p><a href="https://maplestory.nexon.com">바로가기</a></p>')
    ).toBeNull()
    expect(extractEventImageUrl(null)).toBeNull()
    expect(extractEventImageUrl("<img src='https://lwi.nexon.com/a.png?v=1&amp;w=2'>")).toBe(
      'https://lwi.nexon.com/a.png?v=1&w=2'
    )
  })
})

describe('getEventNoticeImage', () => {
  const fetchMock = vi.fn()
  let siteHtml: string | null = SITE_HTML

  function respond(url: string): Response {
    if (url === SITE_EVENT_LIST_URL) {
      if (siteHtml === null) throw new TypeError('fetch failed')
      return new Response(siteHtml, { headers: { 'content-type': 'text/html' } })
    }
    if (url.startsWith('https://file.nexon.com/')) {
      return new Response(new Uint8Array([7, 7]), { headers: { 'content-type': 'image/png' } })
    }
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } })
  }

  beforeEach(() => {
    rmSync(join(userData, 'event-notice-images'), { recursive: true, force: true })
    resetEventNoticeImagesForTest()
    siteHtml = SITE_HTML
    vi.mocked(nexonFetchQuietly).mockReset()
    fetchMock.mockReset()
    fetchMock.mockImplementation(async (url: string) => respond(url))
    vi.stubGlobal('fetch', fetchMock)
  })

  const fetchedUrls = (): string[] => fetchMock.mock.calls.map((call) => String(call[0]))

  it('홈페이지 공식 썸네일을 그대로 주고, 상세 API는 부르지 않는다 (다음에는 저장본)', async () => {
    const dataUrl = await getEventNoticeImage(1416)
    expect(dataUrl).toBe(`data:image/png;base64,${Buffer.from([7, 7]).toString('base64')}`)
    expect(fetchedUrls()).toEqual([SITE_EVENT_LIST_URL, THUMB('111')])
    expect(nexonFetchQuietly).not.toHaveBeenCalled()
    // 홈페이지·이미지 주소에는 API 키를 보내지 않는다
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('test-key')

    expect(await getEventNoticeImage(1416)).toBe(dataUrl)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('목록 페이지는 한 번만 읽어 여러 공지에 쓴다', async () => {
    await Promise.all([getEventNoticeImage(1416), getEventNoticeImage(1411)])
    expect(fetchedUrls().filter((url) => url === SITE_EVENT_LIST_URL)).toHaveLength(1)
  })

  it('홈페이지에 없는 공지는 본문 첫 이미지의 맨 위를 썸네일 비율로 잘라 준다', async () => {
    vi.mocked(nexonFetchQuietly).mockResolvedValue({ contents: `<img src="${BODY_IMAGE}">` })
    const dataUrl = await getEventNoticeImage(1384)
    expect(dataUrl).toBe(
      `data:image/jpeg;base64,${Buffer.from('jpeg:1000x421').toString('base64')}`
    )
    expect(vi.mocked(nexonFetchQuietly).mock.calls[0][0]).toBe(
      'https://open.api.nexon.com/maplestory/v1/notice-event/detail?notice_id=1384'
    )
    expect(await getEventNoticeImage(1384)).toBe(dataUrl)
    expect(nexonFetchQuietly).toHaveBeenCalledTimes(1)
  })

  it('어디에도 이미지가 없으면 null을 저장해 다시 부르지 않는다', async () => {
    vi.mocked(nexonFetchQuietly).mockResolvedValue({ contents: '<p>바로가기</p>' })
    expect(await getEventNoticeImage(1408)).toBeNull()
    expect(await getEventNoticeImage(1408)).toBeNull()
    expect(nexonFetchQuietly).toHaveBeenCalledTimes(1)
  })

  it('목록 페이지를 못 읽으면 본문 이미지로 대신하되 저장하지 않는다 (다음에 공식 썸네일)', async () => {
    siteHtml = null
    vi.mocked(nexonFetchQuietly).mockResolvedValue({ contents: `<img src="${BODY_IMAGE}">` })
    expect(await getEventNoticeImage(1416)).toMatch(/^data:image\/jpeg;base64,/)
    siteHtml = SITE_HTML
    resetEventNoticeImagesForTest()
    expect(await getEventNoticeImage(1416)).toMatch(/^data:image\/png;base64,/)
  })

  it('실패는 저장하지 않아 다음에 다시 받는다', async () => {
    vi.mocked(nexonFetchQuietly).mockRejectedValueOnce(new Error('점검'))
    expect(await getEventNoticeImage(1384)).toBeNull()
    vi.mocked(nexonFetchQuietly).mockResolvedValueOnce({ contents: `<img src="${BODY_IMAGE}">` })
    expect(await getEventNoticeImage(1384)).toMatch(/^data:image\/jpeg;base64,/)
  })

  it('목록에 없는 공지·잘못된 id는 부르지 않는다', async () => {
    expect(await getEventNoticeImage(404)).toBeNull()
    expect(await getEventNoticeImage('1411')).toBeNull()
    expect(await getEventNoticeImage(-1)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('목록에 없는 공지의 저장본은 지운다', async () => {
    await getEventNoticeImage(1416)
    writeFileSync(join(userData, 'event-notice-images', '404.json'), '{}')
    resetEventNoticeImagesForTest()
    await getEventNoticeImage(1416)
    await vi.waitFor(() => {
      const names = readdirSync(join(userData, 'event-notice-images'))
      expect(names).not.toContain('404.json')
      expect(names).toContain('1416.json')
    })
  })
})
