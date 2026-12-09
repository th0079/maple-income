// [SOLID 리팩터링] S, D 원칙 적용: CharacterSpec 데이터 수집과 스냅샷 저장 책임을 컴포넌트에서 분리
import { v4 as uuidv4 } from 'uuid'
import type {
  AbilityResponse,
  Character,
  CharacterBasicResponse,
  CharacterPopularityResponse,
  CharacterProgressSnapshot,
  CharacterSkillResponse,
  CharacterStatResponse,
  HexaMatrixResponse,
  HexaStatResponse,
  LinkSkillResponse,
  OtherStatResponse,
  OverallRankingEntry,
  OverallRankingQuery,
  OverallRankingResponse,
  SetEffectResponse,
  SymbolEquipmentResponse,
  UnionArtifactResponse,
  UnionChampionResponse,
  UnionRaiderResponse,
  UnionRankingResponse,
  UnionResponse,
  VMatrixResponse
} from '@shared/types'
import { nexonApi, storeApi } from './bridge'
import { clearResolvedSkillIconCache, prefetchCachedSkillIcons } from '../utils/cachedSkillIcon'
import { parseCombatPowerFromStat } from '../utils/characterHistory'
import { partialFailureMessage } from '../utils/ipcErrorMessage'

export interface SpecData {
  stat: CharacterStatResponse | null
  basic: CharacterBasicResponse | null
  popularity: CharacterPopularityResponse | null
  overallRanking: OverallRankingResponse | null
  worldRanking: OverallRankingResponse | null
  classRanking: OverallRankingResponse | null
  worldClassRanking: OverallRankingResponse | null
  hexaMatrix: HexaMatrixResponse | null
  hexaStat: HexaStatResponse | null
  symbol: SymbolEquipmentResponse | null
  union: UnionResponse | null
  unionArtifact: UnionArtifactResponse | null
  unionChampion: UnionChampionResponse | null
  unionRaider: UnionRaiderResponse | null
  unionRanking: UnionRankingResponse | null
  ability: AbilityResponse | null
  setEffect: SetEffectResponse | null
  otherStat: OtherStatResponse | null
  linkSkill: LinkSkillResponse | null
  vMatrix: VMatrixResponse | null
  skill: CharacterSkillResponse | null
}

export interface CharacterSpecFetchResult {
  specData: SpecData
  /** 화면 배너 문구 (모두 받았으면 null) */
  errorMessage: string | null
  /** 일부만 받지 못했는지 (주황 배너) — 전부 실패면 false */
  partial: boolean
}

type FetchCharacterSpecOptions = {
  forceSkillIconRefresh?: boolean
}

export const EMPTY_SPEC_DATA: SpecData = {
  stat: null,
  basic: null,
  popularity: null,
  overallRanking: null,
  worldRanking: null,
  classRanking: null,
  worldClassRanking: null,
  hexaMatrix: null,
  hexaStat: null,
  symbol: null,
  union: null,
  unionArtifact: null,
  unionChampion: null,
  unionRaider: null,
  unionRanking: null,
  ability: null,
  setEffect: null,
  otherStat: null,
  linkSkill: null,
  vMatrix: null,
  skill: null
}

function getSettled<T>(result: PromiseSettledResult<unknown>): T | null {
  return result.status === 'fulfilled' ? (result.value as T) : null
}

function formatKstDate(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  const year = kst.getUTCFullYear()
  const month = String(kst.getUTCMonth() + 1).padStart(2, '0')
  const day = String(kst.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getRankingDateCandidates(days = 7, baseDate = new Date()): string[] {
  const kst = new Date(baseDate.getTime() + 9 * 60 * 60 * 1000)
  const kstHour = kst.getUTCHours()
  const kstMinute = kst.getUTCMinutes()

  // 넥슨 랭킹 데이터는 당일 오전 09:30 이후 집계되므로, 그 이전에는 어제 날짜(1일 전)부터 조회한다
  const startOffset = kstHour < 9 || (kstHour === 9 && kstMinute < 30) ? 1 : 0

  // PC 현지 시각(서머타임 등)과 상관없이 KST 날짜로 하루씩 거슬러 간다
  return Array.from({ length: days }, (_, index) =>
    formatKstDate(new Date(baseDate.getTime() - (index + startOffset) * 24 * 60 * 60 * 1000))
  )
}

/** 메이플스토리 직업별 넥슨 종합 랭킹 API 공식 class 파라미터 매핑 (대분류-세부분류) */
export const CLASS_TO_RANKING_CLASS: Record<string, string> = {
  // 모험가 전사
  히어로: '전사-히어로',
  팔라딘: '전사-팔라딘',
  다크나이트: '전사-다크나이트',

  // 모험가 마법사
  '아크메이지(불,독)': '마법사-아크메이지(불,독)',
  '아크메이지(썬,콜)': '마법사-아크메이지(썬,콜)',
  비숍: '마법사-비숍',

  // 모험가 궁수
  보우마스터: '궁수-보우마스터',
  신궁: '궁수-신궁',
  패스파인더: '궁수-패스파인더',

  // 모험가 도적
  나이트로드: '도적-나이트로드',
  섀도어: '도적-섀도어',
  듀얼블레이드: '도적-듀얼블레이더',
  듀얼블레이더: '도적-듀얼블레이더',

  // 모험가 해적
  바이퍼: '해적-바이퍼',
  캡틴: '해적-캡틴',
  캐논슈터: '해적-캐논마스터',
  캐논마스터: '해적-캐논마스터',

  // 시그너스 기사단
  소울마스터: '기사단-소울마스터',
  플레임위자드: '기사단-플레임위자드',
  윈드브레이커: '기사단-윈드브레이커',
  나이트워커: '기사단-나이트워커',
  스트라이커: '기사단-스트라이커',
  미하일: '기사단-미하일',

  // 레지스탕스
  배틀메이지: '레지스탕스-배틀메이지',
  와일드헌터: '레지스탕스-와일드헌터',
  메카닉: '레지스탕스-메카닉',
  블래스터: '레지스탕스-블래스터',
  데몬슬레이어: '데몬-데몬슬레이어',
  '데몬 슬레이어': '데몬-데몬슬레이어',
  데몬어벤져: '데몬-데몬어벤져',
  '데몬 어벤져': '데몬-데몬어벤져',
  제논: '제논-전체 직업',

  // 영웅
  아란: '아란-전체 직업',
  에반: '에반-전체 직업',
  루미너스: '루미너스-전체 직업',
  메르세데스: '메르세데스-전체 직업',
  팬텀: '팬텀-전체 직업',
  은월: '은월-전체 직업',

  // 노바
  카이저: '카이저-전체 직업',
  카인: '카인-전체 직업',
  카데나: '카데나-전체 직업',
  엔젤릭버스터: '엔젤릭버스터-전체 직업',

  // 레프
  아델: '아델-전체 직업',
  일리움: '일리움-전체 직업',
  아크: '아크-전체 직업',
  칼리: '칼리-전체 직업',

  // 아니마
  라라: '라라-전체 직업',
  호영: '호영-전체 직업',

  // 기타
  제로: '제로-전체 직업',
  키네시스: '키네시스-전체 직업',
  렌: '렌-전체 직업',
  레테: '레테-전체 직업'
}

export function buildClassRankingCandidates(params: {
  selectedClassName?: string
  overallClassName?: string
  overallSubClassName?: string
}): string[] {
  const { selectedClassName, overallClassName, overallSubClassName } = params
  const candidates: Array<string | null> = []

  // 1순위: 종합 랭킹 응답에서 얻은 실제 대분류-소분류
  if (overallClassName && overallSubClassName && overallClassName !== overallSubClassName) {
    candidates.push(`${overallClassName}-${overallSubClassName}`)
  } else if (
    overallClassName &&
    (!overallSubClassName || overallSubClassName === overallClassName)
  ) {
    candidates.push(`${overallClassName}-전체 직업`)
  }

  // 2순위: 직업명 기준 공식 사전 매핑
  const primaryJob = selectedClassName?.trim()
  if (primaryJob && CLASS_TO_RANKING_CLASS[primaryJob]) {
    candidates.push(CLASS_TO_RANKING_CLASS[primaryJob])
  }
  const subJob = overallSubClassName?.trim()
  if (subJob && CLASS_TO_RANKING_CLASS[subJob]) {
    candidates.push(CLASS_TO_RANKING_CLASS[subJob])
  }

  // 3순위: fallback 후보
  if (overallClassName && overallSubClassName) {
    candidates.push(`${overallClassName}-${overallSubClassName}`)
  }
  if (overallClassName) {
    candidates.push(`${overallClassName}-전체 직업`)
  }
  if (selectedClassName) {
    candidates.push(`${selectedClassName}-전체 직업`)
  }

  return Array.from(new Set(candidates.filter((value): value is string => Boolean(value))))
}

// 유니온 랭킹은 하루 한 번 갱신되므로 최근 며칠만 거슬러 올라가 본다
const UNION_RANKING_LOOKBACK_DAYS = 3

async function fetchUnionRanking(
  ocid: string,
  dates: string[],
  targetNames: Array<string | null | undefined>
): Promise<UnionRankingResponse | null> {
  if (typeof nexonApi.getUnionRanking !== 'function') return null

  for (const date of dates.slice(0, UNION_RANKING_LOOKBACK_DAYS)) {
    try {
      const response = (await nexonApi.getUnionRanking({ date, ocid })) as UnionRankingResponse
      const row = pickTargetRankingRow(response?.ranking, targetNames)
      if (row) return { ranking: [row] }
    } catch {
      // 이전 날짜를 시도한다.
    }
  }

  return null
}

/**
 * ocid로 좁힌 랭킹 응답에서 이 캐릭터의 행. ocid 필터가 적용되면 한 행만 온다.
 * 여러 행이 오면(필터가 무시된 경우) 이름이 같은 행만 쓴다 — 첫 행을 그대로 쓰면 다른 캐릭터의 순위가 보인다
 */
export function pickTargetRankingRow<T extends { character_name?: string | null }>(
  rows: T[] | null | undefined,
  targetNames: Array<string | null | undefined>
): T | null {
  if (!Array.isArray(rows) || rows.length === 0) return null
  if (rows.length === 1) return rows[0] ?? null
  const names = new Set(targetNames.filter((name): name is string => Boolean(name)))
  return rows.find((row) => !!row?.character_name && names.has(row.character_name)) ?? null
}

/**
 * 필터(월드·직업)를 넣은 순위가 믿을 만한지. 넥슨 랭킹 API는 잘못된 필터 값을 오류 없이 무시하기도 해서,
 * 무시되면 바탕 순위(종합·월드)와 같은 값이 온다. 바탕보다 앞서면 필터가 적용된 것이고,
 * 같거나 바탕을 모르면 verify(대상 없이 한 쪽을 받아 확인)로 판정한다
 */
export async function isRankingFilterApplied(
  entry: Pick<OverallRankingEntry, 'ranking'>,
  baseline: Pick<OverallRankingEntry, 'ranking'> | null | undefined,
  verify: () => Promise<boolean>
): Promise<boolean> {
  if (baseline && typeof baseline.ranking === 'number' && entry.ranking !== baseline.ranking) {
    return true
  }
  return verify()
}

/** 직업 필터 값과 같은 직업의 행인지 ('대분류-전체 직업'은 대분류만 본다) */
export function isSameRankingClass(
  row: Pick<OverallRankingEntry, 'class_name' | 'sub_class_name'>,
  target: Pick<OverallRankingEntry, 'class_name' | 'sub_class_name'>,
  classQuery: string
): boolean {
  if (row.class_name !== target.class_name) return false
  return classQuery.endsWith('-전체 직업') || row.sub_class_name === target.sub_class_name
}

// 필터 확인 결과 (날짜·필터가 같으면 앱을 켠 동안 다시 묻지 않는다)
const rankingFilterChecks = new Map<string, Promise<boolean>>()

/** 대상 없이 필터만 넣은 첫 쪽의 모든 행이 필터와 맞으면 필터가 적용된 것 */
function verifyRankingFilter(
  query: Omit<OverallRankingQuery, 'ocid' | 'page'>,
  matches: (row: OverallRankingEntry) => boolean
): Promise<boolean> {
  const key = JSON.stringify([query.date, query.world_name ?? '', query.class ?? ''])
  const cached = rankingFilterChecks.get(key)
  if (cached) return cached
  let failed = false
  const check = (async (): Promise<boolean> => {
    try {
      const response = (await (query.class
        ? nexonApi.getClassRanking(query)
        : nexonApi.getOverallRanking(query))) as OverallRankingResponse | null
      const rows = response?.ranking
      return Array.isArray(rows) && rows.length > 0 && rows.every((row) => !!row && matches(row))
    } catch {
      failed = true
      return false
    }
  })()
  rankingFilterChecks.set(key, check)
  // 확인하지 못했으면 다음에 다시 묻는다
  void check.then(() => {
    if (failed) rankingFilterChecks.delete(key)
  })
  return check
}

/** 아래 Promise.allSettled 순서와 같은, 화면에 보여 줄 조회 이름 (일부 실패 문구에 쓴다) */
const SPEC_REQUEST_LABELS = [
  '스탯',
  '기본 정보',
  '인기도',
  'HEXA 코어',
  'HEXA 스탯',
  '심볼',
  '유니온',
  '유니온 아티팩트',
  '유니온 챔피언',
  '유니온 배치',
  '어빌리티',
  '세트 효과',
  '링크 스킬',
  'V매트릭스',
  '스킬',
  '기타 능력치'
] as const

export async function fetchCharacterSpecData(
  selectedChar: Character,
  options?: FetchCharacterSpecOptions
): Promise<CharacterSpecFetchResult> {
  if (!selectedChar.ocid) {
    return { specData: EMPTY_SPEC_DATA, errorMessage: null, partial: false }
  }

  const ocid = selectedChar.ocid
  const worldName = selectedChar.worldName ?? undefined
  const className = selectedChar.className ?? undefined
  const rankingDates = getRankingDateCandidates()

  // 유니온 랭킹(공격대 전투력)은 아래 조회들과 겹쳐 돌린다. 챌린저스 월드는 유니온이 없어 건너뛴다.
  const unionRankingPromise = worldName?.includes('챌린저스')
    ? Promise.resolve(null)
    : fetchUnionRanking(ocid, rankingDates, [selectedChar.name])

  const results = await Promise.allSettled<unknown>([
    nexonApi.getCharacterStat(ocid),
    typeof nexonApi.getCharacterBasic === 'function'
      ? nexonApi.getCharacterBasic(ocid)
      : Promise.resolve(null),
    typeof nexonApi.getCharacterPopularity === 'function'
      ? nexonApi.getCharacterPopularity(ocid)
      : Promise.resolve(null),
    nexonApi.getHexaMatrix(ocid),
    nexonApi.getHexaMatrixStat(ocid),
    nexonApi.getSymbolEquipment(ocid),
    nexonApi.getUnion(ocid),
    nexonApi.getUnionArtifact(ocid),
    typeof nexonApi.getUnionChampion === 'function'
      ? nexonApi.getUnionChampion(ocid)
      : Promise.resolve(null),
    nexonApi.getUnionRaider(ocid),
    nexonApi.getAbility(ocid),
    nexonApi.getSetEffect(ocid),
    nexonApi.getLinkSkill(ocid),
    nexonApi.getVMatrix(ocid),
    nexonApi.getCharacterSkill(ocid),
    typeof nexonApi.getOtherStat === 'function'
      ? nexonApi.getOtherStat(ocid)
      : Promise.resolve(null)
  ])

  const [
    stat,
    basic,
    popularity,
    hexaMatrix,
    hexaStat,
    symbol,
    union,
    unionArtifact,
    unionChampion,
    unionRaider,
    ability,
    setEffect,
    linkSkill,
    vMatrix,
    skill,
    otherStat
  ] = results

  // 랭킹 응답이 이 캐릭터의 행인지 확인할 이름 (방금 받은 기본 정보 → 저장된 이름)
  const basicName = getSettled<CharacterBasicResponse>(results[1])?.character_name
  const targetNames = [basicName, selectedChar.name]

  /** ocid로 좁힌 랭킹 조회 한 번. 이 캐릭터의 행만 남긴 응답, 없으면 null */
  const fetchTargetRanking = async (
    query: Omit<OverallRankingQuery, 'ocid'>,
    useClassApi = false
  ): Promise<OverallRankingResponse | null> => {
    try {
      const request = { ...query, ocid }
      const response = (await (useClassApi
        ? nexonApi.getClassRanking(request)
        : nexonApi.getOverallRanking(request))) as OverallRankingResponse | null
      const row = pickTargetRankingRow(response?.ranking, targetNames)
      return row ? { ranking: [row] } : null
    } catch {
      return null
    }
  }

  let resolvedOverallRanking: OverallRankingResponse | null = null
  let resolvedWorldRanking: OverallRankingResponse | null = null
  let resolvedClassRanking: OverallRankingResponse | null = null
  let resolvedWorldClassRanking: OverallRankingResponse | null = null

  let validRankingDate: string | null = null

  if (typeof nexonApi.getOverallRanking === 'function') {
    for (const date of rankingDates) {
      const response = await fetchTargetRanking({ date })
      if (response) {
        resolvedOverallRanking = response
        validRankingDate = date
        break
      }
    }
  }

  // 종합 랭킹에서 최신 유효 날짜를 확인했으면 그 날짜로 1회만 조회하고, 없으면 전체 시도
  const targetDates = validRankingDate ? [validRankingDate] : rankingDates
  const overallEntry = resolvedOverallRanking?.ranking?.[0]

  if (typeof nexonApi.getOverallRanking === 'function' && worldName) {
    for (const date of targetDates) {
      const response = await fetchTargetRanking({ date, world_name: worldName })
      if (!response) continue
      // 월드 필터가 무시되면 종합 순위가 그대로 온다 (가이드: 응답이 요청한 필터와 맞는지 확인)
      if (
        await isRankingFilterApplied(response.ranking[0], overallEntry, () =>
          verifyRankingFilter(
            { date, world_name: worldName },
            (row) => row.world_name === worldName
          )
        )
      ) {
        resolvedWorldRanking = response
      }
      break
    }
  }

  const classQueries = buildClassRankingCandidates({
    selectedClassName: className,
    overallClassName: overallEntry?.class_name,
    overallSubClassName: overallEntry?.sub_class_name
  })

  /** 직업 필터 결과를 믿을 수 있는지 (필터가 무시되면 바탕 순위와 같은 값이 온다) */
  const isClassFilterApplied = (
    date: string,
    classQuery: string,
    entry: OverallRankingEntry,
    baseline: OverallRankingEntry | undefined,
    extraQuery: Pick<OverallRankingQuery, 'world_name'> = {}
  ): Promise<boolean> =>
    isRankingFilterApplied(entry, baseline, () =>
      verifyRankingFilter(
        { date, class: classQuery, ...extraQuery },
        (row) =>
          isSameRankingClass(row, entry, classQuery) &&
          (!extraQuery.world_name || row.world_name === extraQuery.world_name)
      )
    )

  if (typeof nexonApi.getClassRanking === 'function' && classQueries.length > 0) {
    for (const classQuery of classQueries) {
      for (const date of targetDates) {
        const response = await fetchTargetRanking({ date, class: classQuery }, true)
        if (!response) continue
        if (await isClassFilterApplied(date, classQuery, response.ranking[0], overallEntry)) {
          resolvedClassRanking = response
        }
        break
      }

      if (resolvedClassRanking) break
    }
  }

  if (typeof nexonApi.getClassRanking === 'function' && classQueries.length > 0 && worldName) {
    const worldBaseline = resolvedWorldRanking?.ranking?.[0] ?? undefined
    for (const classQuery of classQueries) {
      for (const date of targetDates) {
        const response = await fetchTargetRanking(
          { date, world_name: worldName, class: classQuery },
          true
        )
        if (!response) continue
        if (
          await isClassFilterApplied(date, classQuery, response.ranking[0], worldBaseline, {
            world_name: worldName
          })
        ) {
          resolvedWorldClassRanking = response
        }
        break
      }

      if (resolvedWorldClassRanking) break
    }
  }

  const resolvedUnionRanking = await unionRankingPromise

  const specData: SpecData = {
    stat: getSettled<CharacterStatResponse>(stat),
    basic: getSettled<CharacterBasicResponse>(basic),
    popularity: getSettled<CharacterPopularityResponse>(popularity),
    overallRanking: resolvedOverallRanking,
    worldRanking: resolvedWorldRanking,
    classRanking: resolvedClassRanking,
    worldClassRanking: resolvedWorldClassRanking,
    hexaMatrix: getSettled<HexaMatrixResponse>(hexaMatrix),
    hexaStat: getSettled<HexaStatResponse>(hexaStat),
    symbol: getSettled<SymbolEquipmentResponse>(symbol),
    union: getSettled<UnionResponse>(union),
    unionArtifact: getSettled<UnionArtifactResponse>(unionArtifact),
    unionChampion: getSettled<UnionChampionResponse>(unionChampion),
    unionRaider: getSettled<UnionRaiderResponse>(unionRaider),
    unionRanking: resolvedUnionRanking,
    ability: getSettled<AbilityResponse>(ability),
    setEffect: getSettled<SetEffectResponse>(setEffect),
    otherStat: getSettled<OtherStatResponse>(otherStat),
    linkSkill: getSettled<LinkSkillResponse>(linkSkill),
    vMatrix: getSettled<VMatrixResponse>(vMatrix),
    skill: getSettled<CharacterSkillResponse>(skill)
  }

  const skillIcons = [
    ...(specData.skill?.character_skill?.map((entry) => entry.skill_icon) ?? []),
    ...(specData.linkSkill?.character_link_skill?.map((entry) => entry.skill_icon) ?? []),
    specData.linkSkill?.character_owned_link_skill?.skill_icon ?? null
  ]

  if (options?.forceSkillIconRefresh) {
    clearResolvedSkillIconCache(skillIcons)
  }

  if (options?.forceSkillIconRefresh) {
    // 강제 새로고침은 새 파일을 받은 뒤 돌려준다 — 화면이 그다음에 아이콘을 다시 읽어야 옛 파일이 보이지 않는다
    // (받지 못한 아이콘은 화면이 기존 방식대로 다시 시도한다)
    await prefetchCachedSkillIcons(skillIcons, { forceRefresh: true }).catch(() => undefined)
  } else {
    void prefetchCachedSkillIcons(skillIcons)
  }

  // 빠진 부분 이름만 알린다 (오류 원문은 로그에만 — 점검·키 오류 같은 이유는 넥슨 오류 팝업이 알린다)
  const failedLabels = results.flatMap((result, index) => {
    if (result.status !== 'rejected') return []
    console.warn(`[characterSpec] ${SPEC_REQUEST_LABELS[index]} 조회 실패:`, result.reason)
    return [SPEC_REQUEST_LABELS[index]]
  })
  const errorMessage =
    failedLabels.length === results.length
      ? '캐릭터 정보를 불러오지 못했습니다.'
      : partialFailureMessage(failedLabels)

  return { specData, errorMessage, partial: failedLabels.length < results.length }
}

const SPEC_DATA_KEYS = Object.keys(EMPTY_SPEC_DATA) as Array<keyof SpecData>

/** 캐시에 저장된 값 → SpecData (아는 칸만, 없는 칸은 null) */
function toSpecData(data: Record<string, unknown>): SpecData {
  const next = { ...EMPTY_SPEC_DATA }
  for (const key of SPEC_DATA_KEYS) {
    const value = data[key]
    ;(next as Record<keyof SpecData, unknown>)[key] =
      value && typeof value === 'object' ? value : null
  }
  return next
}

/** 마지막 조회 결과 (API 점검 중에도 보여 준다). 없거나 30일이 지났으면 null */
export async function loadCachedSpecData(
  character: Character
): Promise<{ specData: SpecData; savedAt: string } | null> {
  if (typeof nexonApi.getCharacterSpecCache !== 'function') return null
  try {
    const entry = await nexonApi.getCharacterSpecCache(character.id)
    if (!entry) return null
    const specData = toSpecData(entry.data)
    if (!SPEC_DATA_KEYS.some((key) => specData[key] !== null)) return null
    return { specData, savedAt: entry.savedAt }
  } catch {
    return null
  }
}

/** 빠짐없이 받은 조회 결과를 캐시로 저장한다 (실패는 화면에 영향을 주지 않는다) */
export async function saveSpecDataCache(character: Character, specData: SpecData): Promise<void> {
  if (typeof nexonApi.setCharacterSpecCache !== 'function') return
  await nexonApi
    .setCharacterSpecCache(character.id, specData as unknown as Record<string, unknown>)
    .catch(() => undefined)
}

/**
 * 이번 조회와 캐시를 합친 화면 값. 일부라도 실패했으면(점검 등) 받지 못한 칸만 캐시로 채운다 —
 * 모두 받았으면 캐시를 쓰지 않는다(순위가 사라진 것처럼 비어 온 값도 그대로 믿는다)
 */
export function mergeWithCachedSpec(
  fresh: SpecData,
  cached: SpecData | null,
  hadFailure: boolean
): { specData: SpecData; usedCache: boolean } {
  if (!hadFailure || !cached) return { specData: fresh, usedCache: false }
  let usedCache = false
  const merged = { ...fresh }
  for (const key of SPEC_DATA_KEYS) {
    if (merged[key] === null && cached[key] !== null) {
      ;(merged as Record<keyof SpecData, unknown>)[key] = cached[key]
      usedCache = true
    }
  }
  return { specData: merged, usedCache }
}

export async function saveCharacterSpecSnapshot(
  selectedChar: Character,
  specData: Pick<SpecData, 'stat' | 'basic' | 'union'>
): Promise<void> {
  const basic = specData.basic
  // 200이어도 핵심 칸이 비어 있으면(주간 초기화 직후 등) 정상 데이터가 아니므로 저장하지 않는다
  if (!selectedChar.ocid || !basic || typeof basic.character_level !== 'number') return

  const expRate = Number(basic.character_exp_rate ?? 0)
  const todayKey = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
  const fullHistory = await storeApi.getCharacterProgressHistory()
  const isTodaySnapshot = (item: CharacterProgressSnapshot): boolean =>
    item.characterId === selectedChar.id &&
    new Date(item.recordedAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) === todayKey
  // 이번에 받지 못한 값(능력치·유니온 응답이 비었을 때)은 오늘 이미 저장한 값을 지킨다
  const todaySnapshot = fullHistory.filter(isTodaySnapshot).at(-1)
  const combatPower = parseCombatPowerFromStat(specData.stat)

  const nextSnapshot: CharacterProgressSnapshot = {
    id: uuidv4(),
    characterId: selectedChar.id,
    characterName: selectedChar.name,
    ocid: selectedChar.ocid,
    recordedAt: new Date().toISOString(),
    level: basic.character_level,
    expRate: Number.isFinite(expRate) ? expRate : 0,
    characterExp:
      typeof basic.character_exp === 'number'
        ? basic.character_exp
        : (todaySnapshot?.characterExp ?? 0),
    combatPower: combatPower > 0 ? combatPower : (todaySnapshot?.combatPower ?? 0),
    unionLevel: specData.union?.union_level ?? todaySnapshot?.unionLevel ?? null,
    unionArtifactLevel:
      specData.union?.union_artifact_level ?? todaySnapshot?.unionArtifactLevel ?? null
  }

  const mergedHistory = [
    ...fullHistory.filter((item) => !isTodaySnapshot(item)),
    nextSnapshot
  ].sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())

  await storeApi.setCharacterProgressHistory(mergedHistory)
}
