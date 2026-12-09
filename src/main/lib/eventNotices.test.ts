import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./logger', () => ({
  createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn() })
}))
vi.mock('./nexonClient', () => ({
  NEXON_BASE: 'https://open.api.nexon.com/maplestory/v1',
  getApiKey: vi.fn(() => 'test-key'),
  nexonFetchQuietly: vi.fn()
}))

import { getApiKey, nexonFetchQuietly } from './nexonClient'
import {
  getEventNotices,
  getNoticeBoard,
  isListedEventNotice,
  pickNoticeBoardItems,
  parseKstDateTime,
  pickEventNotices,
  resetEventNoticeCacheForTest
} from './eventNotices'

const sunday = {
  notice_id: 1420,
  title: '썬데이 메이플',
  url: 'https://maplestory.nexon.com/News/Event/1420',
  date: '2026-11-27T09:59+09:00',
  date_event_start: '2026-11-29T00:00+09:00',
  date_event_end: '2026-11-29T23:59+09:00'
}

const collab = {
  notice_id: 1416,
  title: '메이플스토리X 블루 아카이브 ',
  url: 'https://maplestory.nexon.com/News/Event/1416',
  date: '2026-11-19T09:59+09:00',
  date_event_start: '2026-11-19T10:00+09:00',
  date_event_end: '2026-12-16T23:59+09:00'
}

const response = { event_notice: [collab, sunday] }

describe('이벤트 공지 읽기', () => {
  it('KST 시각을 ISO로 바꾸고, 시간대가 없으면 KST로 본다', () => {
    expect(parseKstDateTime('2026-11-29T00:00+09:00')).toBe('2026-11-28T15:00:00.000Z')
    expect(parseKstDateTime('2026-11-29T00:00')).toBe('2026-11-28T15:00:00.000Z')
    expect(parseKstDateTime('언젠가')).toBeNull()
    expect(parseKstDateTime(null)).toBeNull()
  })

  it('공지를 모두 읽고 시각은 ISO, 제목은 앞뒤 공백을 뗀다', () => {
    expect(pickEventNotices(response)).toEqual([
      {
        noticeId: 1416,
        title: '메이플스토리X 블루 아카이브',
        url: 'https://maplestory.nexon.com/News/Event/1416',
        postedAt: '2026-11-19T00:59:00.000Z',
        eventStart: '2026-11-19T01:00:00.000Z',
        eventEnd: '2026-12-16T14:59:00.000Z'
      },
      {
        noticeId: 1420,
        title: '썬데이 메이플',
        url: 'https://maplestory.nexon.com/News/Event/1420',
        postedAt: '2026-11-27T00:59:00.000Z',
        eventStart: '2026-11-28T15:00:00.000Z',
        eventEnd: '2026-11-29T14:59:00.000Z'
      }
    ])
  })

  it('넥슨 주소가 아니거나 시각·id·제목이 이상한 공지는 버린다', () => {
    const bad = [
      { ...sunday, url: 'http://maplestory.nexon.com/News/Event/1420' },
      { ...sunday, url: 'https://evil.example.com/1420' },
      { ...sunday, date_event_end: '' },
      { ...sunday, notice_id: '1420' },
      { ...sunday, title: '  ' },
      null
    ]
    expect(pickEventNotices({ event_notice: bad })).toEqual([])
    expect(pickEventNotices({})).toEqual([])
    expect(pickEventNotices(null)).toEqual([])
  })
})

describe('getEventNotices', () => {
  beforeEach(() => {
    resetEventNoticeCacheForTest()
    vi.mocked(nexonFetchQuietly).mockReset()
    vi.mocked(getApiKey).mockReturnValue('test-key')
  })

  it('API 키가 없으면 부르지 않고 빈 목록', async () => {
    vi.mocked(getApiKey).mockReturnValue('')
    await expect(getEventNotices()).resolves.toEqual({
      notices: [],
      fetchedAt: null,
      failed: false
    })
    expect(nexonFetchQuietly).not.toHaveBeenCalled()
  })

  it('한 시간 안에는 캐시를 쓰고, force라도 30초 안에는 캐시', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-11-24T12:00:00Z'))
      vi.mocked(nexonFetchQuietly).mockResolvedValue(response)
      const first = await getEventNotices()
      expect(first.notices).toHaveLength(2)
      expect(first.fetchedAt).toBe('2026-11-24T12:00:00.000Z')
      expect(vi.mocked(nexonFetchQuietly).mock.calls[0][0]).toBe(
        'https://open.api.nexon.com/maplestory/v1/notice-event'
      )
      await getEventNotices(true)
      expect(nexonFetchQuietly).toHaveBeenCalledTimes(1)
      vi.setSystemTime(new Date('2026-11-24T12:00:31Z'))
      await getEventNotices()
      expect(nexonFetchQuietly).toHaveBeenCalledTimes(1)
      await getEventNotices(true)
      expect(nexonFetchQuietly).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('실패하면 마지막 결과(없으면 빈 목록)에 failed를 붙인다', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-11-24T12:00:00Z'))
      vi.mocked(nexonFetchQuietly).mockRejectedValueOnce(new Error('점검'))
      await expect(getEventNotices()).resolves.toEqual({
        notices: [],
        fetchedAt: null,
        failed: true
      })
      vi.mocked(nexonFetchQuietly).mockResolvedValueOnce(response)
      await getEventNotices(true)
      vi.setSystemTime(new Date('2026-11-24T13:30:00Z'))
      vi.mocked(nexonFetchQuietly).mockRejectedValueOnce(new Error('점검'))
      const stale = await getEventNotices()
      expect(stale).toMatchObject({ failed: true, fetchedAt: '2026-11-24T12:00:00.000Z' })
      expect(stale.notices).toHaveLength(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('API 키가 바뀌면 캐시를 쓰지 않고, 받은 목록에 있는 공지만 목록 공지로 본다', async () => {
    vi.mocked(nexonFetchQuietly).mockResolvedValue(response)
    await getEventNotices()
    expect(isListedEventNotice(1420)).toBe(true)
    expect(isListedEventNotice(9999)).toBe(false)
    vi.mocked(getApiKey).mockReturnValue('other-key')
    await getEventNotices()
    expect(nexonFetchQuietly).toHaveBeenCalledTimes(2)
  })
})

describe('공지 · 업데이트 · 캐시샵', () => {
  const cashshop = {
    cashshop_notice: [
      {
        title: '11월 19일 캐시아이템 업데이트 - 블루 아카이브 굿즈 컬렉션 Vol.1',
        url: 'https://maplestory.nexon.com/News/CashShop/655',
        thumbnail_url: 'https://file.nexon.com/NxFile/download/FileDownloader.aspx?oidFile=1',
        notice_id: 655,
        date: '2026-11-19T08:39+09:00',
        date_sale_start: '2026-11-19T10:00+09:00',
        date_sale_end: '2027-01-20T23:59+09:00',
        ongoing_flag: 'false'
      },
      {
        title: '로얄스타일',
        url: 'https://maplestory.nexon.com/News/CashShop/653',
        thumbnail_url: 'https://evil.example.com/x.png',
        notice_id: 653,
        date: '2026-11-19T08:39+09:00',
        date_sale_start: null,
        date_sale_end: null,
        ongoing_flag: 'true'
      }
    ]
  }

  it('캐시샵은 판매 기간·상시 판매·썸네일(nexon.com만)을 읽는다', () => {
    expect(pickNoticeBoardItems('cashshop', cashshop)).toEqual([
      {
        noticeId: 655,
        title: '11월 19일 캐시아이템 업데이트 - 블루 아카이브 굿즈 컬렉션 Vol.1',
        url: 'https://maplestory.nexon.com/News/CashShop/655',
        postedAt: '2026-11-18T23:39:00.000Z',
        thumbnailUrl: 'https://file.nexon.com/NxFile/download/FileDownloader.aspx?oidFile=1',
        sale: { start: '2026-11-19T01:00:00.000Z', end: '2027-01-20T14:59:00.000Z', always: false }
      },
      {
        noticeId: 653,
        title: '로얄스타일',
        url: 'https://maplestory.nexon.com/News/CashShop/653',
        postedAt: '2026-11-18T23:39:00.000Z',
        thumbnailUrl: null,
        sale: { start: null, end: null, always: true }
      }
    ])
  })

  it('공지·업데이트는 판매 기간·썸네일 없이, 필드가 이상한 글은 버린다', () => {
    const response = {
      update_notice: [
        {
          title: '클라이언트 1.2.421 업데이트 안내',
          url: 'https://maplestory.nexon.com/news/update/816',
          notice_id: 816,
          date: '2026-11-19T10:00+09:00'
        },
        {
          title: '이상한 글',
          url: 'https://evil.example.com',
          notice_id: 1,
          date: '2026-11-19T10:00+09:00'
        },
        { title: '날짜 없음', url: 'https://maplestory.nexon.com/news/update/1', notice_id: 2 }
      ]
    }
    expect(pickNoticeBoardItems('update', response)).toEqual([
      {
        noticeId: 816,
        title: '클라이언트 1.2.421 업데이트 안내',
        url: 'https://maplestory.nexon.com/news/update/816',
        postedAt: '2026-11-19T01:00:00.000Z',
        thumbnailUrl: null,
        sale: null
      }
    ])
    expect(pickNoticeBoardItems('notice', { update_notice: [] })).toEqual([])
  })

  it('종류마다 따로 캐시하고 경로가 맞으며, 모르는 종류는 부르지 않는다', async () => {
    resetEventNoticeCacheForTest()
    vi.mocked(nexonFetchQuietly).mockReset()
    vi.mocked(getApiKey).mockReturnValue('test-key')
    vi.mocked(nexonFetchQuietly).mockImplementation(async (url: string) =>
      url.endsWith('/notice-cashshop') ? cashshop : { notice: [], update_notice: [] }
    )
    expect((await getNoticeBoard('cashshop')).items).toHaveLength(2)
    await getNoticeBoard('cashshop')
    await getNoticeBoard('update')
    await getNoticeBoard('notice')
    expect(vi.mocked(nexonFetchQuietly).mock.calls.map((call) => call[0])).toEqual([
      'https://open.api.nexon.com/maplestory/v1/notice-cashshop',
      'https://open.api.nexon.com/maplestory/v1/notice-update',
      'https://open.api.nexon.com/maplestory/v1/notice'
    ])
    await expect(getNoticeBoard('toString')).resolves.toMatchObject({ items: [], failed: true })
    expect(nexonFetchQuietly).toHaveBeenCalledTimes(3)
  })
})
