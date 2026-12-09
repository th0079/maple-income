import { app, net } from 'electron'
import { createHash } from 'crypto'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { isSafeExternalUrl } from './externalLinks'
import { createConcurrencyLimiter } from './concurrencyLimiter'
import { createLogger } from './logger'

const log = createLogger('linkFavicons')

const CACHE_DIR = 'link-favicons'
const CACHE_VERSION = 1
/** 받아 둔 아이콘은 30일, 아이콘이 없던 사이트는 하루 뒤 다시 본다 */
const ICON_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const NO_ICON_MAX_AGE_MS = 24 * 60 * 60 * 1000
const TIMEOUT_MS = 8_000
/** 아이콘 선언을 찾을 페이지 앞부분 (<head>) */
const MAX_PAGE_BYTES = 512 * 1024
const MAX_ICON_BYTES = 256 * 1024
/** 목록 칸(36px)을 2배 화면에서도 또렷하게 채우는 크기 */
const PREFERRED_ICON_SIZE = 64

const withSlot = createConcurrencyLimiter(3)
const pending = new Map<string, Promise<string | null>>()

interface CacheEntry {
  v: number
  savedAt: string
  dataUrl: string | null
}

interface IconCandidate {
  href: string
  size: number
}

function readAttribute(tag: string, name: string): string | null {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
  return match ? (match[1] ?? match[2] ?? match[3] ?? '').trim() : null
}

/**
 * 페이지 HTML의 아이콘 선언 → 쓸 아이콘 주소 (https만, 없으면 null). `icon`·`shortcut icon`·`apple-touch-icon`을 보고
 * 단색 `mask-icon`은 뺀다. 64px 이상 중 가장 작은 것, 없으면 가장 큰 것 (크기가 없으면 32px로 본다)
 */
export function pickFaviconUrl(html: string, pageUrl: string): string | null {
  const candidates: IconCandidate[] = []
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0]
    const rel = readAttribute(tag, 'rel')?.toLowerCase().split(/\s+/) ?? []
    if (!rel.includes('icon') && !rel.includes('apple-touch-icon')) continue
    if (rel.includes('mask-icon')) continue
    const href = readAttribute(tag, 'href')
    if (!href) continue
    let resolved: string
    try {
      resolved = new URL(href.replace(/&amp;/g, '&'), pageUrl).toString()
    } catch {
      continue
    }
    if (!isSafeExternalUrl(resolved)) continue
    const sizes = readAttribute(tag, 'sizes')?.toLowerCase() ?? ''
    const declared = /^(\d+)x\d+/.exec(sizes)
    const size = declared
      ? Number(declared[1])
      : rel.includes('apple-touch-icon')
        ? 180
        : sizes === 'any'
          ? 256
          : 32
    candidates.push({ href: resolved, size })
  }
  if (candidates.length === 0) return null
  const bigEnough = candidates.filter((c) => c.size >= PREFERRED_ICON_SIZE)
  const pick = bigEnough.length
    ? bigEnough.reduce((a, b) => (b.size < a.size ? b : a))
    : candidates.reduce((a, b) => (b.size > a.size ? b : a))
  return pick.href
}

/** 아이콘 응답의 이미지 형식 (아이콘 주소가 .ico인데 octet-stream으로 오는 사이트도 있다). 이미지가 아니면 null */
export function iconContentType(contentType: string | null, url: string): string | null {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase()
  if (type.startsWith('image/')) return type
  if (/\.ico(?:$|\?)/i.test(new URL(url).pathname + new URL(url).search)) return 'image/x-icon'
  return null
}

async function fetchLimited(
  url: string,
  maxBytes: number
): Promise<{ buffer: Buffer; contentType: string | null; finalUrl: string }> {
  return withSlot(async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
      // Chromium 네트워크(net.fetch)로 받는다 — Node fetch는 Cloudflare 같은 보호 사이트에서 403·확인 페이지를 받는다
      const res = await net.fetch(url, { signal: controller.signal, redirect: 'follow' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const finalUrl = res.url || url
      if (!isSafeExternalUrl(finalUrl)) throw new Error('not https')
      const length = Number(res.headers.get('content-length'))
      if (Number.isFinite(length) && length > maxBytes * 4) throw new Error('too large')
      const reader = res.body?.getReader()
      const chunks: Uint8Array[] = []
      let total = 0
      if (reader) {
        while (total < maxBytes) {
          const { done, value } = await reader.read()
          if (done || !value) break
          chunks.push(value)
          total += value.length
        }
        await reader.cancel().catch(() => undefined)
      }
      return {
        buffer: Buffer.concat(chunks).subarray(0, maxBytes),
        contentType: res.headers.get('content-type'),
        finalUrl
      }
    } finally {
      clearTimeout(timer)
    }
  })
}

async function downloadIcon(url: string): Promise<string | null> {
  try {
    const { buffer, contentType, finalUrl } = await fetchLimited(url, MAX_ICON_BYTES + 1)
    if (buffer.length === 0 || buffer.length > MAX_ICON_BYTES) return null
    const type = iconContentType(contentType, finalUrl)
    return type ? `data:${type};base64,${buffer.toString('base64')}` : null
  } catch {
    return null
  }
}

function cacheFile(origin: string): string {
  const name = createHash('sha256').update(origin).digest('hex')
  return join(app.getPath('userData'), CACHE_DIR, `${name}.json`)
}

async function readCache(origin: string): Promise<CacheEntry | null> {
  try {
    const entry = JSON.parse(await readFile(cacheFile(origin), 'utf8')) as CacheEntry
    if (entry?.v !== CACHE_VERSION) return null
    const savedAt = Date.parse(entry.savedAt ?? '')
    if (!Number.isFinite(savedAt)) return null
    if (entry.dataUrl !== null && typeof entry.dataUrl !== 'string') return null
    const maxAge = entry.dataUrl === null ? NO_ICON_MAX_AGE_MS : ICON_MAX_AGE_MS
    return Date.now() - savedAt <= maxAge ? entry : null
  } catch {
    return null
  }
}

async function writeCache(origin: string, dataUrl: string | null): Promise<void> {
  try {
    await mkdir(join(app.getPath('userData'), CACHE_DIR), { recursive: true })
    const entry: CacheEntry = { v: CACHE_VERSION, savedAt: new Date().toISOString(), dataUrl }
    await writeFile(cacheFile(origin), JSON.stringify(entry), 'utf8')
  } catch (error) {
    log.warn('사이트 아이콘을 저장하지 못했습니다', error instanceof Error ? error.message : error)
  }
}

async function loadFavicon(pageUrl: string, origin: string): Promise<string | null> {
  const cached = await readCache(origin)
  if (cached) return cached.dataUrl
  let declared: string | null = null
  let pageRead = false
  try {
    const page = await fetchLimited(pageUrl, MAX_PAGE_BYTES)
    pageRead = true
    declared = pickFaviconUrl(page.buffer.toString('utf8'), page.finalUrl)
  } catch {
    // 페이지를 못 읽어도 /favicon.ico는 해 본다
  }
  const dataUrl =
    (declared ? await downloadIcon(declared) : null) ??
    (await downloadIcon(new URL('/favicon.ico', origin).toString()))
  // 페이지도 아이콘도 못 받았으면(네트워크 끊김 등) 저장하지 않고 다음에 다시 본다
  if (dataUrl || pageRead) await writeCache(origin, dataUrl)
  return dataUrl
}

/**
 * 링크 모음의 사이트 아이콘 (data URL, 없으면 null) — 페이지의 아이콘 선언, 없으면 /favicon.ico.
 * 사이트(origin)마다 파일로 저장해 둔다(30일, 아이콘 없음은 1일). https 주소만 받는다
 */
export async function getLinkFavicon(url: unknown): Promise<string | null> {
  if (typeof url !== 'string' || url.length > 2048 || !isSafeExternalUrl(url)) return null
  const origin = new URL(url).origin
  const running = pending.get(origin)
  if (running) return running
  const task = loadFavicon(url, origin)
    .catch((error: unknown) => {
      log.warn('사이트 아이콘을 받지 못했습니다', error instanceof Error ? error.message : error)
      return null
    })
    .finally(() => pending.delete(origin))
  pending.set(origin, task)
  return task
}
