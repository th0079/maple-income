import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NoticeDetailResponse, NoticeListItem } from '@shared/types'

// nexonClient를 모킹하여 순수 단위 테스트로 격리 (electron-store 등 런타임 종속성 배제)
vi.mock('./nexonClient', () => ({
  NEXON_BASE: 'https://open.api.nexon.com/maplestory/v1',
  nexonFetch: vi.fn(),
  requireApiKey: vi.fn(() => 'mock-api-key')
}))

import { nexonFetch, requireApiKey } from './nexonClient'
import {
  fetchRecentUpdateNotices,
  getNoticeDetail,
  getNoticeList,
  getUpdateNoticeDetail,
  getUpdateNoticeList
} from './noticeFetcher'

describe('NoticeFetcher (공지 수집 모듈)', () => {
  const dummyApiKey = 'test-api-key'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getUpdateNoticeList', () => {
    it('업데이트 공지 목록을 정상적으로 파싱하여 배열로 반환한다', async () => {
      const mockList: NoticeListItem[] = [
        {
          notice_id: 101,
          title: '[업데이트] 2026년 10월 패치',
          url: 'https://maplestory.nexon.com/notice/101',
          date: '2026-10-01T00:00:00.000Z'
        },
        {
          notice_id: 100,
          title: '[업데이트] 2026년 9월 패치',
          url: 'https://maplestory.nexon.com/notice/100',
          date: '2026-09-01T00:00:00.000Z'
        }
      ]

      vi.mocked(nexonFetch).mockResolvedValueOnce({ update_notice: mockList })

      const result = await getUpdateNoticeList(dummyApiKey)
      expect(result).toHaveLength(2)
      expect(result[0].notice_id).toBe(101)
      expect(result[1].title).toBe('[업데이트] 2026년 9월 패치')
    })

    it('응답에 update_notice가 없으면 빈 배열을 반환한다', async () => {
      vi.mocked(nexonFetch).mockResolvedValueOnce({})

      const result = await getUpdateNoticeList(dummyApiKey)
      expect(result).toEqual([])
    })

    it('apiKey가 주어지지 않으면 requireApiKey를 호출한다', async () => {
      vi.mocked(nexonFetch).mockResolvedValueOnce({ update_notice: [] })

      await getUpdateNoticeList()
      expect(requireApiKey).toHaveBeenCalled()
    })
  })

  describe('getUpdateNoticeDetail', () => {
    it('특정 업데이트 공지 상세 본문을 정상 반환한다', async () => {
      const mockDetail: NoticeDetailResponse = {
        title: '[업데이트] 2026년 10월 패치',
        url: 'https://maplestory.nexon.com/notice/101',
        contents: '<p>결정석 판매 가격이 조정됩니다.</p>',
        date: '2026-10-01T00:00:00.000Z'
      }

      vi.mocked(nexonFetch).mockResolvedValueOnce(mockDetail)

      const result = await getUpdateNoticeDetail(101, dummyApiKey)
      expect(result.contents).toContain('결정석 판매 가격이 조정됩니다.')
    })
  })

  describe('getNoticeList & getNoticeDetail', () => {
    it('일반 공지 목록과 상세를 정상 조회한다', async () => {
      vi.mocked(nexonFetch)
        .mockResolvedValueOnce({
          notice: [
            {
              notice_id: 201,
              title: '[공지] 점검 안내',
              url: 'https://maplestory.nexon.com/notice/201',
              date: '2026-10-02T00:00:00.000Z'
            }
          ]
        })
        .mockResolvedValueOnce({
          title: '[공지] 점검 안내',
          url: 'https://maplestory.nexon.com/notice/201',
          contents: '정기 점검 안내입니다.',
          date: '2026-10-02T00:00:00.000Z'
        })

      const list = await getNoticeList(dummyApiKey)
      expect(list).toHaveLength(1)
      expect(list[0].notice_id).toBe(201)

      const detail = await getNoticeDetail(201, dummyApiKey)
      expect(detail.contents).toBe('정기 점검 안내입니다.')
    })
  })

  describe('fetchRecentUpdateNotices', () => {
    const mockList: NoticeListItem[] = [
      {
        notice_id: 103,
        title: '3번 공지',
        url: 'url-3',
        date: '2026-10-03T00:00:00.000Z'
      },
      {
        notice_id: 102,
        title: '2번 공지',
        url: 'url-2',
        date: '2026-10-02T00:00:00.000Z'
      },
      {
        notice_id: 101,
        title: '1번 공지',
        url: 'url-1',
        date: '2026-10-01T00:00:00.000Z'
      }
    ]

    it('sinceNoticeId 옵션으로 특정 ID 초과의 최신 공지만 필터링하여 본문과 함께 수집한다', async () => {
      vi.mocked(nexonFetch)
        // 목록 조회
        .mockResolvedValueOnce({ update_notice: mockList })
        // 103 상세
        .mockResolvedValueOnce({
          title: '3번 공지',
          url: 'url-3',
          contents: '내용 3',
          date: '2026-10-03T00:00:00.000Z'
        })
        // 102 상세
        .mockResolvedValueOnce({
          title: '2번 공지',
          url: 'url-2',
          contents: '내용 2',
          date: '2026-10-02T00:00:00.000Z'
        })

      const results = await fetchRecentUpdateNotices({ sinceNoticeId: 101 }, dummyApiKey)
      expect(results).toHaveLength(2)
      expect(results.map((r) => r.notice_id)).toEqual([103, 102])
      expect(results[0].contents).toBe('내용 3')
      expect(results[1].contents).toBe('내용 2')
    })

    it('maxCount 옵션으로 수집할 최대 개수를 제한한다', async () => {
      vi.mocked(nexonFetch)
        .mockResolvedValueOnce({ update_notice: mockList })
        .mockResolvedValueOnce({
          title: '3번 공지',
          url: 'url-3',
          contents: '내용 3',
          date: '2026-10-03T00:00:00.000Z'
        })

      const results = await fetchRecentUpdateNotices({ maxCount: 1 }, dummyApiKey)
      expect(results).toHaveLength(1)
      expect(results[0].notice_id).toBe(103)
      expect(results[0].contents).toBe('내용 3')
    })

    it('sinceDate 옵션으로 특정 일자 이후의 공지만 필터링한다', async () => {
      vi.mocked(nexonFetch)
        .mockResolvedValueOnce({ update_notice: mockList })
        .mockResolvedValueOnce({
          title: '3번 공지',
          url: 'url-3',
          contents: '내용 3',
          date: '2026-10-03T00:00:00.000Z'
        })

      const results = await fetchRecentUpdateNotices(
        { sinceDate: '2026-10-02T12:00:00.000Z' },
        dummyApiKey
      )
      expect(results).toHaveLength(1)
      expect(results[0].notice_id).toBe(103)
    })

    it('상세 본문 조회가 실패해도 예외로 중단되지 않고 빈 내용으로 fallback 처리한다', async () => {
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

      vi.mocked(nexonFetch)
        .mockResolvedValueOnce({ update_notice: [mockList[0]] })
        .mockRejectedValueOnce(new Error('네트워크 타임아웃'))

      const results = await fetchRecentUpdateNotices({ maxCount: 1 }, dummyApiKey)
      expect(results).toHaveLength(1)
      expect(results[0].notice_id).toBe(103)
      expect(results[0].contents).toBe('')

      consoleWarnSpy.mockRestore()
    })
  })
})
