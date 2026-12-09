import { app } from 'electron'
import { createHash } from 'crypto'
import { request as httpsRequest } from 'https'
import log from './logger'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'

const NEXON_STATIC_BASE_URL = 'https://open.api.nexon.com'
const MAPLESTORY_SKILL_ICON_BASE_URL = `${NEXON_STATIC_BASE_URL}/static/maplestory/skill/icon/`
const SKILL_ICON_CACHE_DIR = 'skill-icon-cache'
/** 아이콘 한 개를 내려받는 제한 시간 (가이드: 모든 호출에 타임아웃) */
const SKILL_ICON_TIMEOUT_MS = 10_000
/** 미리 받기에서 동시에 내려받는 아이콘 수 */
const PREFETCH_CONCURRENCY = 6
const PLACEHOLDER_IMAGE_HASHES = new Set([
  '16786a52fd1da495eef223378341aec945a2358fec6bad546de37d35c94bbb87'
])

type SkillIconCacheMeta = {
  sourceUrl: string
  mimeType: string
}

export type SkillIconRequestOptions = {
  forceRefresh?: boolean
}

const pendingSkillIconRequests = new Map<string, Promise<string | null>>()

function logSkillIconFailure(message: string, context: Record<string, unknown>): void {
  log.warn('[skillIconCache] ' + message, context)
}

function addCandidate(
  candidates: string[],
  seen: Set<string>,
  value: string | null | undefined
): void {
  const normalized = (value ?? '').trim()
  if (!normalized || seen.has(normalized)) return
  seen.add(normalized)
  candidates.push(normalized)
}

function getSkillIconCandidates(icon: string | null | undefined): string[] {
  const raw = (icon ?? '').trim()
  if (!raw) return []

  const candidates: string[] = []
  const seen = new Set<string>()

  if (raw.startsWith('data:')) {
    addCandidate(candidates, seen, raw)
    return candidates
  }

  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    addCandidate(candidates, seen, raw)
    return candidates
  }

  if (raw.startsWith('//')) {
    addCandidate(candidates, seen, `https:${raw}`)
    return candidates
  }

  if (raw.startsWith('/')) {
    addCandidate(candidates, seen, `${NEXON_STATIC_BASE_URL}${raw}`)
    return candidates
  }

  if (raw.startsWith('open.api.nexon.com/')) {
    addCandidate(candidates, seen, `https://${raw}`)
  }

  if (raw.startsWith('static/')) {
    addCandidate(candidates, seen, `${NEXON_STATIC_BASE_URL}/${raw}`)
  }

  if (raw.startsWith('maplestory/')) {
    addCandidate(candidates, seen, `${NEXON_STATIC_BASE_URL}/static/${raw}`)
  }

  addCandidate(candidates, seen, `${MAPLESTORY_SKILL_ICON_BASE_URL}${raw.replace(/^\/+/, '')}`)

  return candidates
}

function getCacheBasePath(sourceUrl: string): string {
  const hash = createHash('sha1').update(sourceUrl).digest('hex')
  return join(app.getPath('userData'), SKILL_ICON_CACHE_DIR, hash)
}

function getCachePaths(sourceUrl: string): { binaryPath: string; metaPath: string } {
  const basePath = getCacheBasePath(sourceUrl)
  return {
    binaryPath: `${basePath}.bin`,
    metaPath: `${basePath}.json`
  }
}

function buildDataUrl(buffer: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${buffer.toString('base64')}`
}

function normalizeMimeType(value: string | null | undefined): string {
  const mimeType = (value ?? '').split(';')[0]?.trim().toLowerCase()
  if (!mimeType.startsWith('image/')) return 'image/png'
  return mimeType
}

function isPlaceholderImage(binary: Buffer): boolean {
  const hash = createHash('sha256').update(binary).digest('hex')
  return PLACEHOLDER_IMAGE_HASHES.has(hash)
}

async function readCachedSkillIcon(sourceUrl: string): Promise<string | null> {
  const { binaryPath, metaPath } = getCachePaths(sourceUrl)

  try {
    const [binary, metaText] = await Promise.all([readFile(binaryPath), readFile(metaPath, 'utf8')])
    if (isPlaceholderImage(binary)) return null
    const meta = JSON.parse(metaText) as SkillIconCacheMeta
    return buildDataUrl(binary, normalizeMimeType(meta.mimeType))
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      logSkillIconFailure('failed to read cache', { sourceUrl, error })
    }
    return null
  }
}

async function writeCachedSkillIcon(
  sourceUrl: string,
  binary: Buffer,
  mimeType: string | null | undefined
): Promise<string> {
  const { binaryPath, metaPath } = getCachePaths(sourceUrl)
  await mkdir(join(app.getPath('userData'), SKILL_ICON_CACHE_DIR), { recursive: true })

  if (isPlaceholderImage(binary)) {
    logSkillIconFailure('placeholder image detected while writing cache', { sourceUrl })
    throw new Error('placeholder-image')
  }

  const meta: SkillIconCacheMeta = {
    sourceUrl,
    mimeType: normalizeMimeType(mimeType)
  }

  await Promise.all([
    writeFile(binaryPath, binary),
    writeFile(metaPath, JSON.stringify(meta), 'utf8')
  ])

  return buildDataUrl(binary, meta.mimeType)
}

function downloadSkillIconViaHttps(
  sourceUrl: string
): Promise<{ binary: Buffer; mimeType: string | null }> {
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      sourceUrl,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 MapleIncome/1.0',
          Accept: 'image/avif,image/webp,image/apng,image/png,image/*,*/*;q=0.8',
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache'
        }
      },
      (response) => {
        const chunks: Buffer[] = []
        response.on('data', (chunk) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
        })
        response.on('end', () => {
          const statusCode = response.statusCode ?? 0
          if (statusCode < 200 || statusCode >= 300) {
            reject(new Error(`https-status-${statusCode}`))
            return
          }

          resolve({
            binary: Buffer.concat(chunks),
            mimeType:
              typeof response.headers['content-type'] === 'string'
                ? response.headers['content-type']
                : null
          })
        })
        response.on('error', reject)
      }
    )

    request.setTimeout(SKILL_ICON_TIMEOUT_MS, () => {
      request.destroy(new Error('https-timeout'))
    })
    request.on('error', reject)
    request.end()
  })
}

async function downloadAndCacheSkillIcon(
  sourceUrl: string,
  options?: SkillIconRequestOptions
): Promise<string | null> {
  try {
    const response = await fetch(sourceUrl, {
      ...(options?.forceRefresh ? { cache: 'reload' as const } : {}),
      signal: AbortSignal.timeout(SKILL_ICON_TIMEOUT_MS)
    })
    if (!response.ok) {
      logSkillIconFailure('icon download returned non-ok response', {
        sourceUrl,
        status: response.status,
        statusText: response.statusText
      })
      return null
    }

    const arrayBuffer = await response.arrayBuffer()
    const binary = Buffer.from(arrayBuffer)
    if (binary.length === 0) {
      logSkillIconFailure('icon download returned empty body', { sourceUrl })
      return null
    }

    try {
      return await writeCachedSkillIcon(sourceUrl, binary, response.headers.get('content-type'))
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'placeholder-image') {
        throw error
      }

      logSkillIconFailure('fetch returned placeholder image, retrying with https client', {
        sourceUrl
      })
    }
  } catch (error) {
    logSkillIconFailure('icon download via fetch failed', { sourceUrl, error })
  }

  try {
    const fallbackResponse = await downloadSkillIconViaHttps(sourceUrl)
    if (fallbackResponse.binary.length === 0) {
      logSkillIconFailure('https fallback returned empty body', { sourceUrl })
      return null
    }

    return await writeCachedSkillIcon(sourceUrl, fallbackResponse.binary, fallbackResponse.mimeType)
  } catch (error) {
    logSkillIconFailure('icon download failed', { sourceUrl, error })
    return null
  }
}

async function resolveSkillIconDataUrlFromSource(
  sourceUrl: string,
  options?: SkillIconRequestOptions
): Promise<string | null> {
  if (!options?.forceRefresh) {
    const cached = await readCachedSkillIcon(sourceUrl)
    if (cached) return cached
  }

  return downloadAndCacheSkillIcon(sourceUrl, options)
}

export async function getCachedSkillIconDataUrl(
  icon: string | null | undefined,
  options?: SkillIconRequestOptions
): Promise<string | null> {
  const sourceUrl = getSkillIconCandidates(icon)[0]
  if (!sourceUrl) {
    logSkillIconFailure('no valid icon source candidate', { icon })
    return null
  }

  if (sourceUrl.startsWith('data:')) {
    return sourceUrl
  }

  const requestKey = options?.forceRefresh ? `${sourceUrl}::force` : sourceUrl
  const pending = pendingSkillIconRequests.get(requestKey)
  if (pending) return pending

  const request = resolveSkillIconDataUrlFromSource(sourceUrl, options)
    .catch((error) => {
      logSkillIconFailure('failed to resolve skill icon', { icon, sourceUrl, error })
      return null
    })
    .finally(() => {
      pendingSkillIconRequests.delete(requestKey)
    })

  pendingSkillIconRequests.set(requestKey, request)
  return request
}

export async function prefetchSkillIconDataUrls(
  icons: Array<string | null | undefined>,
  options?: SkillIconRequestOptions
): Promise<void> {
  const uniqueIcons = Array.from(
    new Set(icons.flatMap((icon) => getSkillIconCandidates(icon)).filter(Boolean))
  )

  // 아이콘이 많아도 한꺼번에 몰리지 않게 PREFETCH_CONCURRENCY개씩 받는다
  let nextIndex = 0
  const worker = async (): Promise<void> => {
    while (nextIndex < uniqueIcons.length) {
      const icon = uniqueIcons[nextIndex]
      nextIndex += 1
      await getCachedSkillIconDataUrl(icon, options).catch(() => null)
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(PREFETCH_CONCURRENCY, uniqueIcons.length) }, () => worker())
  )
}
