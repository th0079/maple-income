// [1단계] 메이플스토리 공지사항 및 업데이트 수집 모듈 (NoticeFetcher)
import { NEXON_BASE, nexonFetch, requireApiKey } from './nexonClient'
import type {
  NoticeListItem,
  UpdateNoticeListResponse,
  NoticeListResponse,
  NoticeDetailResponse,
  NoticeWithDetail,
  NoticeFetchOptions
} from '@shared/types'

/**
 * 게임 업데이트 공지 목록 조회
 * @param apiKey 선택적 API 키 (생략 시 앱 설정의 API 키 사용)
 */
export async function getUpdateNoticeList(apiKey?: string): Promise<NoticeListItem[]> {
  const key = (apiKey ?? '').trim() || requireApiKey()
  const response = await nexonFetch<UpdateNoticeListResponse>(`${NEXON_BASE}/notice-update`, key)
  return response.update_notice ?? []
}

/**
 * 게임 업데이트 공지 상세 본문 조회
 * @param noticeId 공지 식별자
 * @param apiKey 선택적 API 키
 */
export async function getUpdateNoticeDetail(
  noticeId: number,
  apiKey?: string
): Promise<NoticeDetailResponse> {
  const key = (apiKey ?? '').trim() || requireApiKey()
  return nexonFetch<NoticeDetailResponse>(
    `${NEXON_BASE}/notice-update/detail?notice_id=${encodeURIComponent(noticeId)}`,
    key
  )
}

/**
 * 일반 공지 목록 조회 (점검, 이벤트, 시스템 공지 등)
 * @param apiKey 선택적 API 키
 */
export async function getNoticeList(apiKey?: string): Promise<NoticeListItem[]> {
  const key = (apiKey ?? '').trim() || requireApiKey()
  const response = await nexonFetch<NoticeListResponse>(`${NEXON_BASE}/notice`, key)
  return response.notice ?? []
}

/**
 * 일반 공지 상세 본문 조회
 * @param noticeId 공지 식별자
 * @param apiKey 선택적 API 키
 */
export async function getNoticeDetail(
  noticeId: number,
  apiKey?: string
): Promise<NoticeDetailResponse> {
  const key = (apiKey ?? '').trim() || requireApiKey()
  return nexonFetch<NoticeDetailResponse>(
    `${NEXON_BASE}/notice/detail?notice_id=${encodeURIComponent(noticeId)}`,
    key
  )
}

/**
 * 최근 공지 본문 일괄 수집
 * - 업데이트 공지 또는 일반 공지 목록을 가져온 후 옵션(noticeType, sinceNoticeId, sinceDate, maxCount)에 맞춰 상세 본문까지 수집
 * - 개별 공지 본문 조회 실패 시에도 전체 조회가 중단되지 않고 빈 본문으로 방어
 */
export async function fetchRecentUpdateNotices(
  options?: NoticeFetchOptions,
  apiKey?: string
): Promise<NoticeWithDetail[]> {
  const key = (apiKey ?? '').trim() || requireApiKey()
  const noticeType = options?.noticeType ?? 'update'

  let list: NoticeListItem[] = []

  if (noticeType === 'update') {
    list = await getUpdateNoticeList(key)
  } else if (noticeType === 'general') {
    list = await getNoticeList(key)
  } else {
    // 'all': 둘 다 수집 후 합쳐서 최신순 정렬
    const [updates, generals] = await Promise.all([
      getUpdateNoticeList(key).catch(() => []),
      getNoticeList(key).catch(() => [])
    ])
    list = [...updates, ...generals].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    )
  }

  let filtered = list
  if (options?.sinceNoticeId !== undefined) {
    filtered = filtered.filter((item) => item.notice_id > options.sinceNoticeId!)
  }
  if (options?.sinceDate) {
    const sinceTime = new Date(options.sinceDate).getTime()
    if (!Number.isNaN(sinceTime)) {
      filtered = filtered.filter((item) => new Date(item.date).getTime() >= sinceTime)
    }
  }
  if (options?.maxCount !== undefined && options.maxCount > 0) {
    filtered = filtered.slice(0, options.maxCount)
  }

  const results: NoticeWithDetail[] = []
  for (const item of filtered) {
    try {
      const isGeneral =
        noticeType === 'general' ||
        (noticeType === 'all' && (item.url.includes('/Notice/') || item.url.includes('/notice/')))
      const detail = isGeneral
        ? await getNoticeDetail(item.notice_id, key).catch(() =>
            getUpdateNoticeDetail(item.notice_id, key)
          )
        : await getUpdateNoticeDetail(item.notice_id, key).catch(() =>
            getNoticeDetail(item.notice_id, key)
          )

      results.push({
        ...item,
        contents: detail.contents ?? ''
      })
    } catch (error) {
      console.warn(`[NoticeFetcher] 공지 ID ${item.notice_id} 본문 조회 실패:`, error)
      results.push({
        ...item,
        contents: ''
      })
    }
  }

  return results
}
