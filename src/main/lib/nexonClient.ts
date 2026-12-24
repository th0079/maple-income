// [SOLID 리팩터링] S, D 원칙 적용: Nexon API 접근 책임을 IPC 등록 코드에서 분리
import { createHash } from 'crypto'
import store from '../store'
import {
  NexonApiError,
  createNexonError,
  isMissingDataError,
  nexonRetryDelayMs,
  readNexonErrorName,
  shouldRetryNexonError
} from './nexonErrors'
import { reportNexonFailure } from './nexonErrorNotice'
import { activeResponseCacheDir, fetchCacheFirst, fetchWithFallback } from './responseCache'
import { resolveIdentifier } from './nexonIdentifiers'
import { createConcurrencyLimiter } from './concurrencyLimiter'
import { getActiveProfileId } from './profiles'
import { isEmptyDatedResponse } from './nexonResponse'
import type {
  AccountCharacterItem,
  AccountCharacterListResponse,
  CharacterLookupResponse,
  DatedCharacterQuery,
  EnhanceHistoryQueryParams,
  MapleIdGroupItem,
  OverallRankingQuery,
  SchedulerCharacterStateResponse,
  UnionRankingQuery
} from '@shared/types'

export const NEXON_BASE = 'https://open.api.nexon.com/maplestory/v1'
const REQUEST_TIMEOUT_MS = 12_000
const MAX_RETRY_COUNT = 2
/**
 * 앱 전체에서 동시에 보내는 넥슨 API 요청 수 (가이드: 동시성은 세마포어로 허용량 아래에 묶는다).
 * 스킬 11등급·스케줄러·강화 기록 날짜 조회가 겹쳐도 한꺼번에 몰리지 않는다
 */
const MAX_CONCURRENT_NEXON_REQUESTS = 4

type HistoryPath = 'starforce' | 'potential' | 'cube' | 'soul-potential'

type CharacterSkillGrade =
  | '0'
  | '1'
  | '1.5'
  | '2'
  | '2.5'
  | '3'
  | '4'
  | 'hyperpassive'
  | 'hyperactive'
  | '5'
  | '6'

type CharacterSkillItem = {
  skill_name: string
  skill_description: string
  skill_level: number
  skill_effect: string
  skill_icon: string
  skill_effect_next?: string
}

type CharacterSkillResponse = {
  character_skill?: CharacterSkillItem[]
}

type CharacterSkillWithGrade = CharacterSkillItem & {
  grade: CharacterSkillGrade
}

const CHARACTER_SKILL_GRADES: CharacterSkillGrade[] = [
  '0',
  '1',
  '1.5',
  '2',
  '2.5',
  '3',
  '4',
  'hyperpassive',
  'hyperactive',
  '5',
  '6'
]

/** 전체 동시 요청 수를 넘지 않게 자리를 기다렸다가 보낸다 (재시도 대기 중에는 자리를 비운다) */
const withNexonSlot = createConcurrencyLimiter(MAX_CONCURRENT_NEXON_REQUESTS)

/** 저장된 API 키 (없으면 빈 문자열) */
export function getApiKey(): string {
  return (store.getSettings().apiKey ?? '').trim()
}

export function requireApiKey(): string {
  const apiKey = getApiKey()
  if (!apiKey) {
    throw new Error('API 키가 설정되어 있지 않습니다. 설정에서 API 키를 입력해 주세요.')
  }

  return apiKey
}

/**
 * 넥슨 Open API GET. 재시도는 가이드의 재시도 가능 코드(00001·00007·00009(한 번)·00010·00011, 429·5xx)와
 * 네트워크 오류·타임아웃에만 지수 백오프 + 지터로 하고, 00002~00006은 바로 실패로 돌려준다
 */
export async function nexonFetch<T>(url: string, apiKey: string): Promise<T> {
  try {
    return await nexonFetchWithRetry<T>(url, apiKey)
  } catch (errorValue) {
    // 점검·키 오류·호출량 초과·네트워크 오류 등은 화면에 팝업으로 알린다 (같은 종류는 1분에 한 번)
    reportNexonFailure(errorValue)
    throw errorValue
  }
}

/** 화면 팝업 없이 부른다 — 사용자가 누르지 않은 뒤편 조회(썬데이 메이플 공지 등)용. 재시도 규칙은 같다 */
export function nexonFetchQuietly<T>(url: string, apiKey: string): Promise<T> {
  return nexonFetchWithRetry<T>(url, apiKey)
}

async function nexonFetchWithRetry<T>(url: string, apiKey: string): Promise<T> {
  for (let attempt = 0; attempt <= MAX_RETRY_COUNT; attempt += 1) {
    let retryAfter: string | null = null
    try {
      const outcome = await withNexonSlot(async () => {
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
        try {
          const res = await fetch(url, {
            headers: { 'x-nxopen-api-key': apiKey },
            signal: controller.signal
          })
          if (res.ok) return { ok: true as const, data: (await res.json()) as T }
          // 원인은 응답 본문의 넥슨 오류 이름(OPENAPI000xx)으로 가린다 (400에도 데이터 준비 중·게임 점검 등이 섞여 있다)
          const errorName = readNexonErrorName(await res.json().catch(() => undefined))
          return {
            ok: false as const,
            status: res.status,
            errorName,
            retryAfter: res.headers.get('retry-after')
          }
        } finally {
          clearTimeout(timeoutId)
        }
      })
      if (outcome.ok) return outcome.data
      if (
        attempt < MAX_RETRY_COUNT &&
        shouldRetryNexonError(outcome.status, outcome.errorName, attempt)
      ) {
        retryAfter = outcome.retryAfter
      } else {
        throw createNexonError(outcome.status, outcome.errorName)
      }
    } catch (errorValue) {
      if (errorValue instanceof NexonApiError) throw errorValue
      const canRetry = attempt < MAX_RETRY_COUNT && isRetryableFetchError(errorValue)
      if (!canRetry) {
        if (errorValue instanceof Error && errorValue.name === 'AbortError') {
          throw new NexonApiError('TIMEOUT')
        }
        if (errorValue instanceof Error) throw errorValue
        throw new Error('알 수 없는 API 오류가 발생했습니다.')
      }
    }
    await delay(nexonRetryDelayMs(attempt, retryAfter))
  }

  throw new Error('Nexon API 요청에 반복적으로 실패했습니다. 잠시 후 다시 시도해 주세요.')
}

function isRetryableFetchError(errorValue: unknown): boolean {
  if (!(errorValue instanceof Error)) return false
  return errorValue.name === 'AbortError' || errorValue.name === 'TypeError'
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** ocid는 Renderer가 보낸 대리 값일 수 있어 원문으로 되돌려 넣는다 (resolveIdentifier) */
function buildCharacterUrl(path: string, ocid: string): string {
  return `${NEXON_BASE}/${path}?ocid=${encodeURIComponent(resolveIdentifier(ocid))}`
}

function buildDatedCharacterUrl(path: string, params: DatedCharacterQuery): string {
  return `${buildCharacterUrl(path, params.ocid)}&date=${encodeURIComponent(params.date)}`
}

async function lookupCharacterOcid(characterName: string, apiKey: string): Promise<string> {
  try {
    const response = await nexonFetch<{ ocid: string }>(
      `${NEXON_BASE}/id?character_name=${encodeURIComponent(characterName)}`,
      apiKey
    )
    return response.ocid
  } catch (errorValue) {
    // 없는 이름도 OPENAPI00004(파라미터 오류)로 온다 — 사용자에게는 이름을 못 찾았다고 알린다
    if (
      errorValue instanceof NexonApiError &&
      (errorValue.code === 'NOT_FOUND' || errorValue.code === 'BAD_REQUEST')
    ) {
      throw new NexonApiError(
        'NOT_FOUND',
        '해당 이름의 캐릭터를 찾을 수 없습니다.',
        errorValue.status,
        errorValue.errorName
      )
    }
    throw errorValue
  }
}

function buildHistorySearchParams(params: EnhanceHistoryQueryParams): URLSearchParams {
  const searchParams = new URLSearchParams({ ouid: resolveIdentifier(params.ouid) })
  if (params.count !== undefined) searchParams.set('count', String(params.count))
  if (params.date) searchParams.set('date', params.date)
  if (params.cursor) searchParams.set('cursor', params.cursor)
  return searchParams
}

function buildOverallRankingSearchParams(params: OverallRankingQuery): URLSearchParams {
  const searchParams = new URLSearchParams()
  if (params.date) searchParams.set('date', params.date)
  if (params.world_name) searchParams.set('world_name', params.world_name)
  if (params.world_type !== undefined) searchParams.set('world_type', String(params.world_type))
  if (params.class) searchParams.set('class', params.class)
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  if (params.ocid) searchParams.set('ocid', resolveIdentifier(params.ocid))
  return searchParams
}

function mergeCharacterSkillsByHighestLevel(
  results: PromiseSettledResult<CharacterSkillResponse>[]
): CharacterSkillWithGrade[] {
  const skillMap = new Map<string, CharacterSkillWithGrade>()

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i]
    if (result.status !== 'fulfilled') continue

    const grade = CHARACTER_SKILL_GRADES[i]
    if (!grade || !Array.isArray(result.value.character_skill)) continue

    for (const skill of result.value.character_skill) {
      if (!skill.skill_name || !skill.skill_icon) continue

      const existing = skillMap.get(skill.skill_name)
      if (!existing || skill.skill_level > existing.skill_level) {
        skillMap.set(skill.skill_name, { ...skill, grade })
      }
    }
  }

  return Array.from(skillMap.values())
}

export async function lookupCharacter(characterName: string): Promise<CharacterLookupResponse> {
  const apiKey = requireApiKey()
  const ocid = await lookupCharacterOcid(characterName, apiKey)
  const basic = await nexonFetch<Omit<CharacterLookupResponse, 'ocid'>>(
    buildCharacterUrl('character/basic', ocid),
    apiKey
  )

  return { ocid, ...basic }
}

export async function getCharacterResource(path: string, ocid: string): Promise<unknown> {
  return nexonFetch(buildCharacterUrl(path, ocid), requireApiKey())
}

/**
 * 최신 데이터를 받고 저장해 둔다 — 점검·서버 오류·지연·호출량 초과·네트워크 오류면 마지막 응답(저장 시각 붙임)을
 * 대신 돌려준다 (착용 장비·캐시·뷰티·안드로이드·펫, lib/responseCache.ts)
 */
export async function getCachedCharacterResource(path: string, ocid: string): Promise<unknown> {
  const apiKey = requireApiKey()
  return fetchWithFallback(activeResponseCacheDir(), { path, ocid }, apiKey, () =>
    nexonFetch(buildCharacterUrl(path, ocid), apiKey)
  )
}

/** 뒤편에서 날짜를 이어서 훑을 때 넥슨 호출 사이에 쉬는 시간 (개발 단계 키는 초당 5건) */
const QUIET_DATED_GAP_MS = 200

/**
 * 뒤편 조회용: 실패해도 화면 팝업을 띄우지 않는다. 데이터가 없으면 null (API 키·호출량 오류 등은 그대로 던진다).
 * date를 빼면 최신 데이터를 저장하지 않고 받고, 지난 날짜는 getDatedCharacterResource처럼 저장본을 먼저 쓴다
 */
export async function getCharacterResourceQuietly(
  path: string,
  ocid: string,
  { date, fresh }: { date?: string; fresh?: boolean } = {}
): Promise<unknown> {
  const apiKey = requireApiKey()
  const request = async (): Promise<unknown> => {
    try {
      const url = date
        ? buildDatedCharacterUrl(path, { ocid, date })
        : buildCharacterUrl(path, ocid)
      const response = await nexonFetchQuietly(url, apiKey)
      return isEmptyDatedResponse(response) ? null : response
    } catch (errorValue) {
      if (isMissingDataError(errorValue)) return null
      throw errorValue
    }
  }
  if (!date) return request()
  return fetchCacheFirst(
    activeResponseCacheDir(),
    { path, ocid, date },
    apiKey,
    async () => {
      await delay(QUIET_DATED_GAP_MS)
      return request()
    },
    { fresh }
  )
}

export async function getDatedCharacterResource(
  path: string,
  params: DatedCharacterQuery,
  /** fresh: 저장본을 건너뛰고 넥슨을 부른다 (성장 기록 30일 갱신) */
  options: { fresh?: boolean } = {}
): Promise<unknown> {
  const apiKey = requireApiKey()
  // 지난 날짜 데이터는 바뀌지 않으므로 저장본이 있으면 넥슨을 부르지 않는다 (데이터가 있던 날만 저장)
  return fetchCacheFirst(
    activeResponseCacheDir(),
    { path, ocid: params.ocid, date: params.date },
    apiKey,
    async () => {
      try {
        const response = await nexonFetch(buildDatedCharacterUrl(path, params), apiKey)
        // 200이어도 날짜 말고 모든 칸이 null이면 그날 데이터 없음 (서비스 시작 전 날짜 등)
        return isEmptyDatedResponse(response) ? null : response
      } catch (errorValue) {
        // 그날 데이터가 없거나 캐릭터를 찾지 못한 경우는 null (API 키 오류 등은 그대로 던진다)
        if (isMissingDataError(errorValue)) {
          return null
        }

        throw errorValue
      }
    },
    options
  )
}

/**
 * 아이템 이름 → 아이콘 주소. 넥슨 Open API에는 이름으로 아이콘을 찾는 엔드포인트가 없고(예전에 부르던 /item/image는
 * 명세에 없고 실제로 403 OPENAPI00002로 실패했다, 2026-11-01), 아이콘 주소는 장비 조회 응답의 item_icon으로만 온다.
 * 그래서 등록한 캐릭터들의 장비(착용·프리셋 1~3 등 응답 안의 모든 장비 목록)에서 이름 → 아이콘 표를 앱을 켠 동안
 * 한 번 만들어 쓴다 (캐릭터당 1회 호출). 표에 없는 이름은 null
 */
interface EquipmentIconIndexCache {
  index: Promise<Map<string, string>>
  builtAt: number
  profileId: string
}
let equipmentIconIndex: EquipmentIconIndexCache | null = null
/** 표를 다시 만드는 주기 (캐릭터를 추가했거나 장비가 바뀐 경우) */
const EQUIPMENT_ICON_INDEX_TTL_MS = 60 * 60 * 1000

function normalizeItemName(name: string): string {
  return name.trim().toLowerCase()
}

/** 장비 조회 응답의 모든 장비 목록(최상위 배열)에서 item_name → item_icon */
export function collectEquipmentIcons(response: unknown, into: Map<string, string>): void {
  if (!response || typeof response !== 'object') return
  for (const value of Object.values(response as Record<string, unknown>)) {
    if (!Array.isArray(value)) continue
    for (const item of value) {
      if (!item || typeof item !== 'object') continue
      const { item_name: name, item_icon: icon } = item as {
        item_name?: unknown
        item_icon?: unknown
      }
      if (typeof name !== 'string' || typeof icon !== 'string' || !name.trim() || !icon) continue
      const key = normalizeItemName(name)
      if (!into.has(key)) into.set(key, icon)
    }
  }
}

async function buildEquipmentIconIndex(apiKey: string): Promise<Map<string, string>> {
  const index = new Map<string, string>()
  const ocids = [
    ...new Set(
      store
        .getCharacters()
        .map((character) => character.ocid)
        .filter((ocid): ocid is string => !!ocid)
    )
  ]
  const results = await Promise.allSettled(
    ocids.map(async (ocid) =>
      collectEquipmentIcons(
        await nexonFetch(buildCharacterUrl('character/item-equipment', ocid), apiKey),
        index
      )
    )
  )
  // 모두 실패했으면(오프라인·점검 중) 빈 표를 앱을 켠 동안 쓰지 않게 실패로 돌려준다
  if (ocids.length > 0 && results.every((result) => result.status === 'rejected')) {
    throw new Error('장비 아이콘 표를 만들지 못했습니다.')
  }
  return index
}

export async function getItemImage(itemName: string): Promise<string | null> {
  const apiKey = getApiKey()
  const key = normalizeItemName(itemName)
  if (!apiKey || !key) return null
  const profileId = getActiveProfileId()
  const cached = equipmentIconIndex
  // 계정을 바꿨거나 오래된 표면 다시 만든다 (캐릭터 추가·장비 변경)
  if (
    !cached ||
    cached.profileId !== profileId ||
    Date.now() - cached.builtAt > EQUIPMENT_ICON_INDEX_TTL_MS
  ) {
    const entry: EquipmentIconIndexCache = {
      profileId,
      builtAt: Date.now(),
      index: buildEquipmentIconIndex(apiKey).catch((error) => {
        // 만들지 못했으면 다음 요청에서 다시 만든다
        if (equipmentIconIndex === entry) equipmentIconIndex = null
        throw error
      })
    }
    equipmentIconIndex = entry
  }
  try {
    return (await equipmentIconIndex!.index).get(key) ?? null
  } catch {
    return null
  }
}

export async function getEnhanceHistory(
  path: HistoryPath,
  params: EnhanceHistoryQueryParams
): Promise<unknown> {
  try {
    const searchParams = buildHistorySearchParams(params)
    return await nexonFetch(
      `${NEXON_BASE}/history/${path}?${searchParams.toString()}`,
      requireApiKey()
    )
  } catch (errorValue) {
    // 강화 기록은 계정 식별자(ouid)로 조회한다 — 캐릭터가 아니라 계정을 못 찾은 것으로 알린다
    if (errorValue instanceof NexonApiError && errorValue.code === 'NOT_FOUND') {
      throw new NexonApiError(
        'NOT_FOUND',
        '계정 정보를 찾을 수 없습니다.',
        errorValue.status,
        errorValue.errorName
      )
    }
    throw errorValue
  }
}

export async function getOverallRanking(params: OverallRankingQuery): Promise<unknown> {
  try {
    const searchParams = buildOverallRankingSearchParams(params)
    return await nexonFetch(
      `${NEXON_BASE}/ranking/overall?${searchParams.toString()}`,
      requireApiKey()
    )
  } catch (errorValue) {
    if (isMissingDataError(errorValue)) {
      return { ranking: [] }
    }
    throw errorValue
  }
}

export async function getUnionRanking(params: UnionRankingQuery): Promise<unknown> {
  const searchParams = new URLSearchParams({ date: params.date })
  if (params.world_name) searchParams.set('world_name', params.world_name)
  if (params.page !== undefined) searchParams.set('page', String(params.page))
  try {
    if (params.ocid) searchParams.set('ocid', resolveIdentifier(params.ocid))
    return await nexonFetch(
      `${NEXON_BASE}/ranking/union?${searchParams.toString()}`,
      requireApiKey()
    )
  } catch (errorValue) {
    if (isMissingDataError(errorValue)) {
      return { ranking: [] }
    }
    throw errorValue
  }
}

export async function getOuid(): Promise<unknown> {
  return nexonFetch(`${NEXON_BASE}/ouid`, requireApiKey())
}

export async function getCharacterSkill(
  ocid: string
): Promise<{ character_skill: CharacterSkillWithGrade[] }> {
  const apiKey = requireApiKey()
  const identifier = resolveIdentifier(ocid)
  const results = await Promise.allSettled<CharacterSkillResponse>(
    CHARACTER_SKILL_GRADES.map((grade) =>
      nexonFetch<CharacterSkillResponse>(
        `${NEXON_BASE}/character/skill?ocid=${encodeURIComponent(identifier)}&character_skill_grade=${grade}`,
        apiKey
      )
    )
  )

  return {
    character_skill: mergeCharacterSkillsByHighestLevel(results)
  }
}

export async function getSchedulerCharacterState(
  ocid: string,
  date?: string
): Promise<SchedulerCharacterStateResponse | null> {
  try {
    const url = `${buildCharacterUrl('scheduler/character-state', ocid)}${date ? `&date=${encodeURIComponent(date)}` : ''}`
    return await nexonFetch<SchedulerCharacterStateResponse>(url, requireApiKey())
  } catch (errorValue) {
    // 그날 데이터가 없거나 캐릭터를 찾지 못한 경우는 null (API 키 오류 등은 그대로 던진다)
    if (isMissingDataError(errorValue)) {
      return null
    }
    throw errorValue
  }
}

export async function fetchAccountCharacters(): Promise<AccountCharacterItem[]> {
  const apiKey = requireApiKey()
  const res = await nexonFetch<AccountCharacterListResponse>(`${NEXON_BASE}/character/list`, apiKey)

  let allCharacters: AccountCharacterItem[] = []

  if (Array.isArray(res.character_list)) {
    allCharacters = res.character_list
  } else if (Array.isArray(res.account_list)) {
    for (const account of res.account_list) {
      if (Array.isArray(account.character_list)) {
        allCharacters.push(...account.character_list)
      }
    }
  }

  // 260레벨 이상만 필터링하고 레벨 내림차순(높은 레벨 순) 정렬
  return allCharacters
    .filter((char) => typeof char.character_level === 'number' && char.character_level >= 260)
    .sort((a, b) => b.character_level - a.character_level)
}

/**
 * 메이플 ID 묶음 키: `/character/list`의 account_id(메이플 ID — 한 넥슨 계정에 여럿일 수 있다) 원문 대신
 * 해시를 쓴다. 원문은 Main 밖(화면·저장소·로그)으로 내보내지 않는다
 */
export function toMapleIdGroup(accountId: string): string {
  return `m:${createHash('sha256').update(`maple-id:${accountId}`).digest('hex').slice(0, 32)}`
}

/** `/character/list`에서 캐릭터(ocid)마다 메이플 ID 묶음 키를 뽑는다. account_id가 없는 묶음은 뺀다 */
export function parseMapleIdGroups(res: AccountCharacterListResponse): MapleIdGroupItem[] {
  const items: MapleIdGroupItem[] = []
  for (const account of Array.isArray(res.account_list) ? res.account_list : []) {
    const accountId = typeof account.account_id === 'string' ? account.account_id.trim() : ''
    if (!accountId || !Array.isArray(account.character_list)) continue
    const mapleIdGroup = toMapleIdGroup(accountId)
    for (const character of account.character_list) {
      if (typeof character?.ocid === 'string' && character.ocid) {
        items.push({ ocid: character.ocid, mapleIdGroup })
      }
    }
  }
  return items
}

/** 메이플 ID 묶음은 거의 바뀌지 않아 캐릭터 새로고침마다 부르지 않고 이 시간 동안 다시 쓴다 */
const MAPLE_ID_GROUP_CACHE_MS = 60 * 60 * 1000
let mapleIdGroupCache: { cacheKey: string; fetchedAt: number; items: MapleIdGroupItem[] } | null =
  null

/**
 * 캐릭터마다 메이플 ID 묶음 키 (API 키의 넥슨 계정에 있는 캐릭터만, 레벨 제한 없음).
 * force면 캐시를 건너뛴다 — 캐릭터 등록 때 목록에 없으면 막 만든 캐릭터일 수 있어 한 번 더 받는다
 */
export async function fetchMapleIdGroups(force = false): Promise<MapleIdGroupItem[]> {
  const apiKey = requireApiKey()
  // 캐시 키에 API 키 원문을 두지 않는다 (키를 바꾸면 새로 받는다)
  const cacheKey = createHash('sha256').update(apiKey).digest('hex')
  const now = Date.now()
  if (
    !force &&
    mapleIdGroupCache &&
    mapleIdGroupCache.cacheKey === cacheKey &&
    now - mapleIdGroupCache.fetchedAt < MAPLE_ID_GROUP_CACHE_MS
  ) {
    return mapleIdGroupCache.items
  }
  const res = await nexonFetch<AccountCharacterListResponse>(`${NEXON_BASE}/character/list`, apiKey)
  const items = parseMapleIdGroups(res)
  mapleIdGroupCache = { cacheKey, fetchedAt: now, items }
  return items
}

/** 테스트 전용: 메이플 ID 묶음 캐시 비우기 */
export function resetMapleIdGroupCacheForTest(): void {
  mapleIdGroupCache = null
}
