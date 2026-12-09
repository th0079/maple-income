import { app, nativeImage } from 'electron'
import { mkdir, readFile, readdir, rm, writeFile } from 'fs/promises'
import { join } from 'path'
import { NEXON_BASE, getApiKey, nexonFetchQuietly } from './nexonClient'
import { isListedEventNotice, isNexonHttpsUrl } from './eventNotices'
import { createConcurrencyLimiter } from './concurrencyLimiter'
import { createLogger } from './logger'

const log = createLogger('eventNoticeImages')

/** 메이플스토리 홈페이지 이벤트 목록 — 이벤트마다 공식 썸네일(285×120)이 공지 번호와 함께 있다 */
export const SITE_EVENT_LIST_URL = 'https://maplestory.nexon.com/News/Event'
/** 목록 페이지는 한 시간에 한 번만 읽는다 (못 읽었으면 10분 뒤 다시) */
const SITE_LIST_CACHE_MS = 60 * 60 * 1000
const SITE_LIST_RETRY_MS = 10 * 60 * 1000

const CACHE_DIR = 'event-notice-images'
/** 저장본 형식 — 바뀌면 예전 저장본은 쓰지 않는다 */
const CACHE_VERSION = 2
/** 넥슨 이용 의무 — 받아 둔 데이터는 30일 안에 새로 받는다 */
const IMAGE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
/** 쓸 이미지가 없던 공지는 하루 뒤 다시 본다 */
const NO_IMAGE_MAX_AGE_MS = 24 * 60 * 60 * 1000
const DOWNLOAD_TIMEOUT_MS = 15_000
/** 본문 안내 이미지는 세로로 길어 2~5MB — 이보다 크면 받지 않는다 */
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024
/** 본문 이미지로 대신할 때: 맨 위를 공식 썸네일과 같은 비율(285:120)로 잘라 가로 480px JPEG */
const THUMB_WIDTH = 480
const THUMB_RATIO = 120 / 285

const withDownloadSlot = createConcurrencyLimiter(3)
const pending = new Map<number, Promise<string | null>>()
let pruned = false

interface CacheEntry {
  v: number
  savedAt: string
  /** 썸네일 data URL (쓸 이미지가 없으면 null) */
  dataUrl: string | null
}

/** 이벤트 목록 페이지 HTML → 공지 번호별 썸네일 주소 (nexon.com https만, 같은 번호는 처음 것) */
export function parseSiteEventThumbnails(html: unknown): Map<number, string> {
  const thumbnails = new Map<number, string>()
  if (typeof html !== 'string') return thumbnails
  const pattern =
    /<a\s[^>]*?href\s*=\s*["']\/News\/Event\/(?:Ongoing\/)?(\d+)["'][^>]*>\s*<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi
  for (const match of html.matchAll(pattern)) {
    const noticeId = Number(match[1])
    const url = match[2].replace(/&amp;/g, '&').trim()
    if (!Number.isSafeInteger(noticeId) || thumbnails.has(noticeId) || !isNexonHttpsUrl(url)) {
      continue
    }
    thumbnails.set(noticeId, url)
  }
  return thumbnails
}

/** 공지 본문 HTML에서 대신 쓸 첫 이미지 주소 (nexon.com https의 png·jpg만 — nativeImage가 읽는 형식) */
export function extractEventImageUrl(contents: unknown): string | null {
  if (typeof contents !== 'string') return null
  const pattern = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi
  for (const match of contents.matchAll(pattern)) {
    const url = match[1].replace(/&amp;/g, '&').trim()
    if (!isNexonHttpsUrl(url)) continue
    if (/\.(?:png|jpe?g)$/i.test(new URL(url).pathname)) return url
  }
  return null
}

/** 세로로 긴 안내 이미지의 맨 위를 썸네일 비율로 잘라 줄인 JPEG data URL (읽지 못하면 null) */
function cropBodyImage(buffer: Buffer): string | null {
  const image = nativeImage.createFromBuffer(buffer)
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  if (width <= 0 || height <= 0) return null
  const cropped = image.crop({
    x: 0,
    y: 0,
    width,
    height: Math.min(height, Math.round(width * THUMB_RATIO))
  })
  const thumb = cropped.resize({ width: Math.min(THUMB_WIDTH, width), quality: 'good' })
  return `data:image/jpeg;base64,${thumb.toJPEG(82).toString('base64')}`
}

interface Downloaded {
  buffer: Buffer
  contentType: string
}

/** API 키 없이 받는다 (홈페이지·이미지 주소는 API 호스트가 아니다). 넘겨받은 주소도 nexon.com https여야 한다 */
async function download(url: string): Promise<Downloaded> {
  return withDownloadSlot(async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS)
    try {
      const res = await fetch(url, { signal: controller.signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      if (res.url && !isNexonHttpsUrl(res.url)) throw new Error('not a nexon.com address')
      const length = Number(res.headers.get('content-length'))
      if (Number.isFinite(length) && length > MAX_DOWNLOAD_BYTES) throw new Error('too large')
      const buffer = Buffer.from(await res.arrayBuffer())
      if (buffer.length > MAX_DOWNLOAD_BYTES) throw new Error('too large')
      const contentType = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
      return { buffer, contentType }
    } finally {
      clearTimeout(timer)
    }
  })
}

let siteList: { checkedAt: number; thumbnails: Map<number, string> | null } | null = null
let siteListPending: Promise<Map<number, string> | null> | null = null

/** 홈페이지 이벤트 목록의 썸네일 주소들 (못 읽으면 null) */
async function getSiteThumbnails(): Promise<Map<number, string> | null> {
  const now = Date.now()
  if (siteList) {
    const maxAge = siteList.thumbnails ? SITE_LIST_CACHE_MS : SITE_LIST_RETRY_MS
    if (now - siteList.checkedAt < maxAge) return siteList.thumbnails
  }
  if (siteListPending) return siteListPending
  siteListPending = download(SITE_EVENT_LIST_URL)
    .then(({ buffer }) => {
      const thumbnails = parseSiteEventThumbnails(buffer.toString('utf8'))
      // 페이지 구조가 바뀌었을 수 있다 — 본문 이미지로 대신한다
      if (thumbnails.size === 0) log.warn('이벤트 목록 페이지에서 썸네일을 찾지 못했습니다')
      return thumbnails
    })
    .catch((error: unknown) => {
      log.warn(
        '이벤트 목록 페이지를 읽지 못했습니다',
        error instanceof Error ? error.message : error
      )
      return null
    })
    .then((thumbnails) => {
      siteList = { checkedAt: Date.now(), thumbnails }
      return thumbnails
    })
    .finally(() => {
      siteListPending = null
    })
  return siteListPending
}

function cacheDir(): string {
  return join(app.getPath('userData'), CACHE_DIR)
}

async function readEntry(noticeId: number): Promise<CacheEntry | null> {
  try {
    const entry = JSON.parse(
      await readFile(join(cacheDir(), `${noticeId}.json`), 'utf8')
    ) as CacheEntry
    if (entry?.v !== CACHE_VERSION) return null
    const savedAt = Date.parse(entry.savedAt ?? '')
    if (!Number.isFinite(savedAt)) return null
    if (entry.dataUrl !== null && typeof entry.dataUrl !== 'string') return null
    const maxAge = entry.dataUrl === null ? NO_IMAGE_MAX_AGE_MS : IMAGE_MAX_AGE_MS
    return Date.now() - savedAt <= maxAge ? entry : null
  } catch {
    return null
  }
}

async function writeEntry(noticeId: number, dataUrl: string | null): Promise<void> {
  try {
    await mkdir(cacheDir(), { recursive: true })
    const entry: CacheEntry = { v: CACHE_VERSION, savedAt: new Date().toISOString(), dataUrl }
    await writeFile(join(cacheDir(), `${noticeId}.json`), JSON.stringify(entry), 'utf8')
  } catch (error) {
    log.warn('이벤트 썸네일을 저장하지 못했습니다', error instanceof Error ? error.message : error)
  }
}

/** 지금 목록에 없는 공지(끝난 이벤트)의 썸네일은 지운다 — 앱 실행마다 한 번 */
async function pruneUnlisted(): Promise<void> {
  if (pruned) return
  pruned = true
  try {
    for (const name of await readdir(cacheDir())) {
      const id = Number(name.replace(/\.json$/, ''))
      if (!Number.isSafeInteger(id) || !isListedEventNotice(id)) {
        await rm(join(cacheDir(), name), { force: true })
      }
    }
  } catch {
    // 폴더가 없으면 지울 것도 없다
  }
}

/** 본문 첫 이미지로 대신 만든 썸네일 (본문에 쓸 이미지가 없으면 null) */
async function loadBodyImage(noticeId: number): Promise<string | null> {
  const apiKey = getApiKey()
  if (!apiKey) return null
  const detail = await nexonFetchQuietly<{ contents?: unknown }>(
    `${NEXON_BASE}/notice-event/detail?notice_id=${noticeId}`,
    apiKey
  )
  const imageUrl = extractEventImageUrl(detail?.contents)
  return imageUrl ? cropBodyImage((await download(imageUrl)).buffer) : null
}

async function loadImage(noticeId: number): Promise<string | null> {
  const cached = await readEntry(noticeId)
  if (cached) return cached.dataUrl
  const site = await getSiteThumbnails()
  const siteUrl = site?.get(noticeId)
  if (siteUrl) {
    const { buffer, contentType } = await download(siteUrl)
    if (!contentType.startsWith('image/')) throw new Error(`not an image: ${contentType}`)
    const dataUrl = `data:${contentType};base64,${buffer.toString('base64')}`
    await writeEntry(noticeId, dataUrl)
    return dataUrl
  }
  const dataUrl = await loadBodyImage(noticeId)
  // 목록 페이지를 못 읽어 본문 이미지로 대신한 것은 저장하지 않는다 (다음에 공식 썸네일을 받는다)
  if (site) await writeEntry(noticeId, dataUrl)
  return dataUrl
}

/**
 * 이벤트 공지 썸네일 (data URL) — 홈페이지 이벤트 목록의 공식 썸네일, 없으면 상세 공지 본문 첫 이미지의 맨 위.
 * 마지막으로 받은 공지 목록에 있는 공지만 받고, 파일로 저장해 둔다(30일, 이미지 없음은 1일). 실패하면 null(저장 안 함)
 */
export async function getEventNoticeImage(noticeId: unknown): Promise<string | null> {
  if (typeof noticeId !== 'number' || !Number.isSafeInteger(noticeId) || noticeId <= 0) return null
  if (!isListedEventNotice(noticeId)) return null
  void pruneUnlisted()
  const running = pending.get(noticeId)
  if (running) return running
  const task = loadImage(noticeId)
    .catch((error: unknown) => {
      log.warn('이벤트 썸네일을 받지 못했습니다', {
        noticeId,
        error: error instanceof Error ? error.message : String(error)
      })
      return null
    })
    .finally(() => pending.delete(noticeId))
  pending.set(noticeId, task)
  return task
}

/** 테스트 전용: 정리 한 번 표시·목록 페이지 캐시를 되돌린다 */
export function resetEventNoticeImagesForTest(): void {
  pruned = false
  siteList = null
  siteListPending = null
}
