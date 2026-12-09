import { app } from 'electron'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { getEnhanceHistory, requireApiKey } from './nexonClient'
import { containsApiKeyFragment, hashIdentifier } from './nexonResponse'
import type {
  EnhanceHistoryDayRequest,
  EnhanceHistoryDayResult,
  EnhanceHistoryType
} from '@shared/types'
import { createLogger } from './logger'

const logger = createLogger('enhanceHistory')

/**
 * 강화 이력(스타포스/잠재/큐브/소울 잠재) 일자 단위 조회 + 로컬 캐시
 * - 하루치 기록은 cursor를 끝까지 따라가 한 번에 반환한다.
 * - 이미 끝난 날짜의 기록은 바뀌지 않으므로 별도 SQLite 파일에 캐시한다. 다만 넥슨 Open API 이용 의무(받아 쌓은 데이터는
 *   30일 안에 갱신)에 따라 받은 지 CACHE_REFRESH_MS가 지난 날짜는 다시 받아 덮어쓴다.
 */

const CACHE_SCHEMA_VERSION = 1
/** 날짜가 끝난 뒤 이 시간이 지나야 기록이 확정된 것으로 보고 캐시한다 (API 반영 지연 대비) */
const CACHE_SETTLE_MS = 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
/** 받은 지 이만큼 지난 캐시는 다시 받는다 (넥슨 Open API: 크롤링한 데이터는 30일 이내 갱신 — 여유를 두어 29일) */
export const CACHE_REFRESH_MS = 29 * DAY_MS

/** 정리 쿼리 기준 시각 — 이보다 먼저 받은 캐시 행은 30일 갱신 의무를 넘기기 전에 지운다 */
export function staleCacheCutoff(now: number = Date.now()): string {
  return new Date(now - CACHE_REFRESH_MS).toISOString()
}

/** 캐시가 갱신 기한 안인지 (받은 시각을 알 수 없으면 오래된 것으로 본다) */
export function isCacheFresh(fetchedAt: string, now: number = Date.now()): boolean {
  const time = Date.parse(fetchedAt)
  return Number.isFinite(time) && now - time < CACHE_REFRESH_MS
}
const PAGE_SIZE = 1000

const RESPONSE_LIST_KEY: Record<EnhanceHistoryType, string> = {
  starforce: 'starforce_history',
  potential: 'potential_history',
  cube: 'cube_history',
  'soul-potential': 'soul_potential_history'
}

interface HistoryPage {
  next_cursor?: string | null
  [key: string]: unknown
}

let cacheDb: Database.Database | null | undefined

function getCacheDb(): Database.Database | null {
  if (cacheDb !== undefined) return cacheDb
  try {
    const filename = app.isPackaged ? 'enhance-history-cache.db' : 'enhance-history-cache.dev.db'
    const db = new Database(join(app.getPath('userData'), filename))
    db.pragma('journal_mode = WAL')
    db.exec(`
      CREATE TABLE IF NOT EXISTS history_day (
        ouid TEXT NOT NULL,
        type TEXT NOT NULL,
        date TEXT NOT NULL,
        items TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        fetched_at TEXT NOT NULL,
        PRIMARY KEY (ouid, type, date)
      )
    `)
    migrateIdentifierKeys(db)
    // 갱신 기한이 지난 행은 열 때 한 번 지운다 (받은 데이터는 30일 안에 갱신 — 다시 열면 새로 받는다)
    db.prepare('DELETE FROM history_day WHERE fetched_at < ?').run(staleCacheCutoff())
    cacheDb = db
  } catch (err) {
    // 캐시를 쓸 수 없어도 조회 자체는 동작해야 한다
    logger.error('[EnhanceHistory] cache unavailable:', err)
    cacheDb = null
  }
  return cacheDb
}

/**
 * 예전 캐시는 ouid 원문을 키로 저장했다. 가이드(캐시 키에 식별자 원문 금지)에 따라 해시로 바꿔 둔다 —
 * 지운 뒤 다시 받으면 기간이 긴 기록에서 호출이 많이 들어서 행을 그대로 옮긴다
 */
function migrateIdentifierKeys(db: Database.Database): void {
  const rows = db
    .prepare("SELECT DISTINCT ouid FROM history_day WHERE ouid NOT LIKE 'h:%'")
    .all() as { ouid: string }[]
  if (rows.length === 0) return
  const move = db.prepare('UPDATE OR REPLACE history_day SET ouid = ? WHERE ouid = ?')
  db.transaction(() => {
    for (const { ouid } of rows) move.run(hashIdentifier(ouid), ouid)
  })()
}

function isSettledDate(date: string): boolean {
  const dayStart = Date.parse(`${date}T00:00:00+09:00`)
  return Number.isFinite(dayStart) && dayStart + DAY_MS + CACHE_SETTLE_MS < Date.now()
}

function readCache(ouid: string, type: EnhanceHistoryType, date: string): unknown[] | null {
  const db = getCacheDb()
  if (!db) return null
  try {
    const row = db
      .prepare(
        'SELECT items, fetched_at FROM history_day WHERE ouid = ? AND type = ? AND date = ? AND schema_version = ?'
      )
      .get(hashIdentifier(ouid), type, date, CACHE_SCHEMA_VERSION) as
      | { items: string; fetched_at: string }
      | undefined
    // 갱신 기한(29일)이 지난 캐시는 없는 것으로 보고 다시 받는다 (받은 뒤 writeCache가 덮어쓴다)
    if (!row || !isCacheFresh(row.fetched_at)) return null
    const items = JSON.parse(row.items) as unknown
    return Array.isArray(items) ? items : null
  } catch (err) {
    logger.warn('[EnhanceHistory] cache read failed:', err)
    return null
  }
}

function writeCache(ouid: string, type: EnhanceHistoryType, date: string, items: unknown[]): void {
  const db = getCacheDb()
  if (!db) return
  const json = JSON.stringify(items)
  // 저장 직전 검사: API 키 조각이 응답에 섞여 있으면 저장하지 않는다 (식별자 뒤 32자가 키 뒤 32자와 같은 경우)
  if (containsApiKeyFragment(json, requireApiKey())) {
    logger.warn('[EnhanceHistory] cache write skipped: response contains an API key fragment')
    return
  }
  try {
    db.prepare(
      `INSERT OR REPLACE INTO history_day (ouid, type, date, items, schema_version, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(hashIdentifier(ouid), type, date, json, CACHE_SCHEMA_VERSION, new Date().toISOString())
  } catch (err) {
    logger.warn('[EnhanceHistory] cache write failed:', err)
  }
}

async function fetchDayFromApi(
  type: EnhanceHistoryType,
  ouid: string,
  date: string
): Promise<unknown[]> {
  const listKey = RESPONSE_LIST_KEY[type]
  const items: unknown[] = []
  let cursor: string | undefined
  do {
    // 동시 요청 수는 nexonFetch가 앱 전체 기준으로 묶는다
    const page = (await getEnhanceHistory(type, {
      ouid,
      date,
      count: PAGE_SIZE,
      cursor
    })) as HistoryPage
    const pageItems = page[listKey]
    if (Array.isArray(pageItems)) items.push(...pageItems)
    cursor = page.next_cursor || undefined
  } while (cursor)
  return items
}

// 같은 날짜를 동시에 여러 번 요청하면 하나의 요청을 공유한다
const inFlight = new Map<string, Promise<EnhanceHistoryDayResult>>()

export async function getEnhanceHistoryDay(
  request: EnhanceHistoryDayRequest
): Promise<EnhanceHistoryDayResult> {
  const { type, ouid, date, forceRefresh = false } = request
  const settled = isSettledDate(date)

  if (settled && !forceRefresh) {
    const cached = readCache(ouid, type, date)
    if (cached) return { date, items: cached, fromCache: true }
  }

  const key = `${ouid}:${type}:${date}:${forceRefresh ? 'refresh' : 'normal'}`
  const pending = inFlight.get(key)
  if (pending) return pending

  const task = (async (): Promise<EnhanceHistoryDayResult> => {
    const items = await fetchDayFromApi(type, ouid, date)
    if (settled) writeCache(ouid, type, date, items)
    return { date, items, fromCache: false }
  })().finally(() => inFlight.delete(key))

  inFlight.set(key, task)
  return task
}
