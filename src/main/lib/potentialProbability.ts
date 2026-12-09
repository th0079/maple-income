import type {
  PotentialOptionCandidate,
  PotentialOptionTable,
  PotentialOptionTableQuery,
  SoulPotentialOptionTableQuery
} from '@shared/types'
import { createLogger } from './logger'

const logger = createLogger('potentialProbability')

/**
 * 메이플스토리 공식 홈페이지(가이드 > 확률형 아이템 > 잠재능력)의 옵션 확률 검색.
 * 넥슨 Open API가 아니라 공식 홈페이지 화면이 쓰는 주소라 키가 필요 없고, 응답은 표가 든 HTML 조각이다
 */
const SEARCH_URL = 'https://maplestory.nexon.com/Guide/OtherProbability/cube/GetSearchProbList'
/** 소울 잠재능력 재설정 옵션 확률 (확률형 아이템 > 소울 잠재능력 페이지의 검색, 등급·증폭 단계로 찾는다) */
const SOUL_SEARCH_URL =
  'https://maplestory.nexon.com/Guide/OtherProbability/cube/GetSoulPotentialProbList'
const REQUEST_TIMEOUT_MS = 10_000
const MAX_CACHE_ENTRIES = 200

/** 공식 확률표 종류 (확률형 아이템 페이지의 CubeItemID) */
export const POTENTIAL_TABLE_IDS = new Set([
  '5062010', // 잠재능력 재설정 / 블랙 큐브 / 프라임 큐브
  '5062009', // 레드 큐브
  '5062500', // 에디셔널 잠재능력 재설정 / 에디셔널 큐브
  '2711004', // 명장의 큐브 / 골드 큐브
  '2711003', // 장인의 큐브 / 실버 큐브
  '2711000', // 수상한 큐브
  '2730002' // 수상한 에디셔널 큐브 / 브론즈 에디셔널 큐브
])

const LOAD_FAILED_MESSAGE = '공식 홈페이지에서 옵션 확률을 불러오지 못했습니다.'

const cache = new Map<string, Promise<PotentialOptionTable>>()

function validateQuery(query: PotentialOptionTableQuery): PotentialOptionTableQuery {
  const { cubeItemId, grade, partsType, level } = query ?? ({} as PotentialOptionTableQuery)
  if (
    typeof cubeItemId !== 'string' ||
    !POTENTIAL_TABLE_IDS.has(cubeItemId) ||
    !Number.isInteger(grade) ||
    grade < 1 ||
    grade > 4 ||
    !Number.isInteger(partsType) ||
    partsType < 1 ||
    partsType > 20 ||
    !Number.isInteger(level) ||
    level < 0 ||
    level > 250
  ) {
    throw new Error('옵션 확률을 찾을 조건이 올바르지 않습니다.')
  }
  return { cubeItemId, grade, partsType, level }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

function decodeHtml(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, body: string) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : Number(body.slice(1))
      return Number.isFinite(code) ? String.fromCodePoint(code) : entity
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? entity
  })
}

/**
 * 응답 HTML에서 첫 번째·두 번째·세 번째 옵션 표를 읽는다. 표가 3개가 아니거나 비어 있으면 null
 * (형식이 바뀐 것이므로 추측하지 않는다)
 */
export function parsePotentialOptionTable(html: string): PotentialOptionTable | null {
  const tables = [...html.matchAll(/<table class="cube_data[^"]*">([\s\S]*?)<\/table>/g)]
  const lines = tables.map(([, body]) =>
    [...body.matchAll(/<tr>\s*<td>([\s\S]*?)<\/td>\s*<td>\s*([\d.]+)%\s*<\/td>\s*<\/tr>/g)].map(
      ([, name, rate]): PotentialOptionCandidate => ({
        name: decodeHtml(name.replace(/<[^>]*>/g, ''))
          .replace(/\s+/g, ' ')
          .trim(),
        rate: Number(rate)
      })
    )
  )
  if (lines.length !== 3 || lines.some((line) => line.length === 0)) return null
  if (lines.some((line) => line.some((option) => !option.name || !Number.isFinite(option.rate)))) {
    return null
  }
  return { lines }
}

/**
 * 검색 화면은 왔는데 결과 표 자리가 통째로 없는 응답 — 그 분류·레벨의 옵션 확률이 없다는 뜻이다
 * (예: 엠블렘·보조무기·벨트·귀고리·한벌옷·기계심장은 201레벨부터 표가 없다, 2026-11-05 확인)
 */
export function isEmptySearchResult(html: string): boolean {
  return (
    html.includes('id="selectPartsType"') &&
    !html.includes('class="cube_option"') &&
    !html.includes('<table class="cube_data')
  )
}

async function requestTable(query: PotentialOptionTableQuery): Promise<PotentialOptionTable> {
  const body = new URLSearchParams({
    nCubeItemID: query.cubeItemId,
    nGrade: String(query.grade),
    nPartsType: String(query.partsType),
    nReqLev: String(query.level)
  })
  return requestTableFrom(SEARCH_URL, body, query)
}

/** 확률표 HTML을 받아 줄마다의 후보·확률로 읽는다 (context는 실패 로그용 조건) */
async function requestTableFrom(
  url: string,
  body: URLSearchParams,
  context: object
): Promise<PotentialOptionTable> {
  let html: string
  try {
    const response = await fetch(url, {
      method: 'POST',
      body,
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    html = await response.text()
  } catch (error) {
    logger.warn('옵션 확률 요청 실패', error)
    throw new Error(LOAD_FAILED_MESSAGE)
  }
  // 옵션 확률이 없는 조건은 오류가 아니라 빈 표로 돌려준다 (화면에서 따로 안내한다)
  if (isEmptySearchResult(html)) return { lines: [] }
  const table = parsePotentialOptionTable(html)
  if (!table) {
    logger.warn('옵션 확률 표를 읽지 못함 (형식 변경 가능성)', context)
    throw new Error(LOAD_FAILED_MESSAGE)
  }
  table.lines.forEach((line, index) => {
    const sum = line.reduce((total, option) => total + option.rate, 0)
    if (Math.abs(sum - 100) > 0.1) {
      logger.warn('옵션 확률 합이 100%가 아님', { ...context, line: index + 1, sum })
    }
  })
  return table
}

/** 옵션 확률표 (앱을 켜 둔 동안 조건별로 한 번만 받는다, 실패하면 다음에 다시 받는다) */
export function getPotentialOptionTable(
  rawQuery: PotentialOptionTableQuery
): Promise<PotentialOptionTable> {
  const query = validateQuery(rawQuery)
  const key = `${query.cubeItemId}:${query.grade}:${query.partsType}:${query.level}`
  return cachedTable(key, () => requestTable(query))
}

function validateSoulQuery(query: SoulPotentialOptionTableQuery): SoulPotentialOptionTableQuery {
  const { grade, amplification } = query ?? ({} as SoulPotentialOptionTableQuery)
  if (
    !Number.isInteger(grade) ||
    grade < 1 ||
    grade > 4 ||
    !Number.isInteger(amplification) ||
    amplification < 1 ||
    amplification > 4
  ) {
    throw new Error('옵션 확률을 찾을 조건이 올바르지 않습니다.')
  }
  return { grade, amplification }
}

/** 소울 잠재능력 옵션 확률표 (등급·증폭 단계별, 잠재능력 확률표와 같은 캐시) */
export function getSoulPotentialOptionTable(
  rawQuery: SoulPotentialOptionTableQuery
): Promise<PotentialOptionTable> {
  const query = validateSoulQuery(rawQuery)
  const body = new URLSearchParams({
    nGrade: String(query.grade),
    nLevel: String(query.amplification)
  })
  return cachedTable(`soul:${query.grade}:${query.amplification}`, () =>
    requestTableFrom(SOUL_SEARCH_URL, body, { soul: true, ...query })
  )
}

function cachedTable(
  key: string,
  load: () => Promise<PotentialOptionTable>
): Promise<PotentialOptionTable> {
  const cached = cache.get(key)
  if (cached) return cached
  const pending = load().catch((error: unknown) => {
    cache.delete(key)
    throw error
  })
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, pending)
  return pending
}
