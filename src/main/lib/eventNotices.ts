import { createHash } from 'crypto'
import type {
  EventNotice,
  EventNoticeListResponse,
  EventNoticeResult,
  NoticeBoardItem,
  NoticeBoardKind,
  NoticeBoardResult
} from '@shared/types'
import { NEXON_BASE, getApiKey, nexonFetchQuietly } from './nexonClient'
import { isSafeExternalUrl } from './externalLinks'
import { createLogger } from './logger'

const log = createLogger('eventNotices')

/** 같은 키로는 이 시간 안에 다시 부르지 않는다 */
export const EVENT_NOTICE_CACHE_MS = 60 * 60 * 1000
/** [새로고침]을 눌러도 이 시간 안에는 다시 부르지 않는다 (호출량 보호) */
export const EVENT_NOTICE_FORCE_MIN_MS = 30 * 1000

/** 넥슨 공지 시각(KST, 예: 2026-11-19T10:00+09:00) → ISO. 시간대가 없으면 KST로 본다, 읽지 못하면 null */
export function parseKstDateTime(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const text = value.trim()
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(text)
  const ms = Date.parse(hasZone ? text : `${text}+09:00`)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

/** https이고 nexon.com 주소인지 (공지 링크·이벤트 이미지) */
export function isNexonHttpsUrl(url: string): boolean {
  if (!isSafeExternalUrl(url)) return false
  const host = new URL(url).hostname
  return host === 'nexon.com' || host.endsWith('.nexon.com')
}

/** 진행 중 이벤트 공지 응답 → 이벤트 목록 (응답 순서 그대로). 필드가 빠지거나 이상한 공지는 버린다 */
export function pickEventNotices(response: unknown): EventNotice[] {
  const list = (response as Partial<EventNoticeListResponse> | null)?.event_notice
  if (!Array.isArray(list)) {
    log.warn('이벤트 공지 응답에 목록이 없습니다')
    return []
  }
  const notices: EventNotice[] = []
  for (const item of list) {
    if (!item || typeof item.title !== 'string' || !item.title.trim()) continue
    const postedAt = parseKstDateTime(item.date)
    const eventStart = parseKstDateTime(item.date_event_start)
    const eventEnd = parseKstDateTime(item.date_event_end)
    const noticeId = item.notice_id
    if (
      !Number.isSafeInteger(noticeId) ||
      noticeId <= 0 ||
      typeof item.url !== 'string' ||
      !isNexonHttpsUrl(item.url) ||
      !postedAt ||
      !eventStart ||
      !eventEnd
    ) {
      log.warn('이벤트 공지 필드를 읽지 못했습니다', {
        noticeId,
        date: item.date,
        start: item.date_event_start,
        end: item.date_event_end
      })
      continue
    }
    notices.push({
      noticeId,
      title: item.title.trim(),
      url: item.url,
      postedAt,
      eventStart,
      eventEnd
    })
  }
  return notices
}

const BOARDS: Record<NoticeBoardKind, { path: string; field: string; label: string }> = {
  notice: { path: 'notice', field: 'notice', label: '공지' },
  update: { path: 'notice-update', field: 'update_notice', label: '업데이트 공지' },
  cashshop: { path: 'notice-cashshop', field: 'cashshop_notice', label: '캐시샵 공지' }
}

export function isNoticeBoardKind(value: unknown): value is NoticeBoardKind {
  return typeof value === 'string' && Object.hasOwn(BOARDS, value)
}

/** 캐시샵 상시 판매 여부 — 문자열 "true"/"false"로 온다 (모르는 값은 기록하고 상시 아님) */
function parseOngoingFlag(value: unknown, noticeId: number): boolean {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false' || value === null || value === undefined) return false
  log.warn('캐시샵 상시 판매 값을 읽지 못했습니다', { noticeId, value })
  return false
}

/** 공지·업데이트·캐시샵 응답 → 글 목록 (응답 순서 그대로). 필드가 빠지거나 이상한 글은 버린다 */
export function pickNoticeBoardItems(kind: NoticeBoardKind, response: unknown): NoticeBoardItem[] {
  const list = (response as Record<string, unknown> | null)?.[BOARDS[kind].field]
  if (!Array.isArray(list)) {
    log.warn(`${BOARDS[kind].label} 응답에 목록이 없습니다`)
    return []
  }
  const items: NoticeBoardItem[] = []
  for (const raw of list as Record<string, unknown>[]) {
    if (!raw || typeof raw.title !== 'string' || !raw.title.trim()) continue
    const noticeId = raw.notice_id
    const postedAt = parseKstDateTime(raw.date)
    if (
      typeof noticeId !== 'number' ||
      !Number.isSafeInteger(noticeId) ||
      noticeId <= 0 ||
      typeof raw.url !== 'string' ||
      !isNexonHttpsUrl(raw.url) ||
      !postedAt
    ) {
      log.warn(`${BOARDS[kind].label} 필드를 읽지 못했습니다`, { noticeId, date: raw.date })
      continue
    }
    const thumbnail = typeof raw.thumbnail_url === 'string' ? raw.thumbnail_url.trim() : ''
    items.push({
      noticeId,
      title: raw.title.trim(),
      url: raw.url,
      postedAt,
      thumbnailUrl: kind === 'cashshop' && isNexonHttpsUrl(thumbnail) ? thumbnail : null,
      sale:
        kind === 'cashshop'
          ? {
              start: parseKstDateTime(raw.date_sale_start),
              end: parseKstDateTime(raw.date_sale_end),
              always: parseOngoingFlag(raw.ongoing_flag, noticeId)
            }
          : null
    })
  }
  return items
}

interface CacheEntry<T> {
  keyHash: string
  fetchedAt: number
  items: T[]
}

/** 목록 종류별 마지막 결과 (이벤트 · 공지 · 업데이트 · 캐시샵) */
const caches = new Map<string, CacheEntry<unknown>>()

/**
 * 넥슨 목록 하나를 API 키 해시별로 1시간 캐시해 부른다 (force면 30초 안에만 캐시).
 * 팝업 없이 부르고, 실패하면 마지막 결과(없으면 빈 목록)에 failed를 붙인다. API 키가 없으면 빈 목록
 */
async function getCachedList<T>(
  cacheKey: string,
  path: string,
  parse: (response: unknown) => T[],
  label: string,
  force: boolean
): Promise<{ items: T[]; fetchedAt: string | null; failed: boolean }> {
  const apiKey = getApiKey()
  if (!apiKey) return { items: [], fetchedAt: null, failed: false }
  // 캐시 키에 API 키 원문을 두지 않는다 (키를 바꾸면 새로 받는다)
  const keyHash = createHash('sha256').update(apiKey).digest('hex')
  const now = Date.now()
  const entry = caches.get(cacheKey) as CacheEntry<T> | undefined
  const cached = entry?.keyHash === keyHash ? entry : null
  const maxAge = force ? EVENT_NOTICE_FORCE_MIN_MS : EVENT_NOTICE_CACHE_MS
  if (cached && now - cached.fetchedAt < maxAge) {
    return {
      items: cached.items,
      fetchedAt: new Date(cached.fetchedAt).toISOString(),
      failed: false
    }
  }
  try {
    const response = await nexonFetchQuietly<unknown>(`${NEXON_BASE}/${path}`, apiKey)
    const items = parse(response)
    caches.set(cacheKey, { keyHash, fetchedAt: now, items })
    return { items, fetchedAt: new Date(now).toISOString(), failed: false }
  } catch (error) {
    log.warn(`${label}를 받지 못했습니다`, error instanceof Error ? error.message : error)
    return {
      items: cached?.items ?? [],
      fetchedAt: cached ? new Date(cached.fetchedAt).toISOString() : null,
      failed: true
    }
  }
}

/** 진행 중 이벤트 공지 (넥슨 최근 20개) — 이벤트 탭·썬데이 메이플 상단 공지 */
export async function getEventNotices(force = false): Promise<EventNoticeResult> {
  const { items, fetchedAt, failed } = await getCachedList(
    'event',
    'notice-event',
    pickEventNotices,
    '이벤트 공지',
    force
  )
  return { notices: items, fetchedAt, failed }
}

/** 공지 · 업데이트 · 캐시샵 목록 (넥슨 최근 20개). 모르는 종류는 빈 목록 */
export async function getNoticeBoard(kind: unknown, force = false): Promise<NoticeBoardResult> {
  if (!isNoticeBoardKind(kind)) return { items: [], fetchedAt: null, failed: true }
  const board = BOARDS[kind]
  return getCachedList(
    `board:${kind}`,
    board.path,
    (response) => pickNoticeBoardItems(kind, response),
    board.label,
    force
  )
}

/** 마지막으로 받은 이벤트 목록에 있는 공지인지 (이미지 조회는 목록에 있는 공지만 받는다) */
export function isListedEventNotice(noticeId: number): boolean {
  const entry = caches.get('event') as CacheEntry<EventNotice> | undefined
  return entry?.items.some((notice) => notice.noticeId === noticeId) ?? false
}

/** 테스트 전용: 캐시 비우기 */
export function resetEventNoticeCacheForTest(): void {
  caches.clear()
}
