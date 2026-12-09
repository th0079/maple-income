import type {
  Character,
  CharacterBasicResponse,
  CharacterProgressSnapshot,
  CharacterStatResponse,
  OverallRankingEntry,
  OverallRankingResponse,
  UnionResponse
} from '@shared/types'
import { nexonApi } from './bridge'
import {
  parseCombatPowerFromStat,
  toKstDateKey,
  type CharacterHistoryRecord
} from '../utils/characterHistory'
import { isChallengersWorld, mergePreviousOcids } from '../utils/characterLineage'
import { addDays } from '../utils/kstDate'

async function fetchRankingEntry(ocid: string, date: string): Promise<OverallRankingEntry | null> {
  try {
    const response = (await nexonApi.getOverallRanking({ date, ocid })) as OverallRankingResponse
    const entry = response?.ranking?.[0]
    return entry?.character_level ? entry : null
  } catch {
    return null
  }
}

/**
 * 하루치 히스토리를 가져온다.
 * 현재 ocid에 그날 데이터가 없으면(챌린저스 월드 리프 전) 이전 ocid의 랭킹으로 레벨·누적 경험치를 채운다.
 * 리프 전 ocid는 캐릭터 정보 API에서 막히고 랭킹 API로만 조회된다.
 */
export async function fetchCharacterHistoryRecord(
  character: Character,
  date: string,
  previousOcids: string[]
): Promise<CharacterHistoryRecord | null> {
  if (!character.ocid) return null
  const ocid = character.ocid

  const [statResult, basicResult, unionResult] = await Promise.allSettled([
    nexonApi.getCharacterStatByDate({ ocid, date }),
    nexonApi.getCharacterBasicByDate({ ocid, date }),
    nexonApi.getUnionByDate({ ocid, date })
  ])
  // 조회 자체가 실패한 날은 비워 둔다 (리프 전으로 착각해 이전 ocid로 채우지 않는다)
  if (basicResult.status !== 'fulfilled') return null

  const base = {
    id: `${character.id}-${date}`,
    characterId: character.id,
    characterName: character.name,
    recordedAt: `${date}T12:00:00+09:00`
  }

  // 넥슨 API는 그날 데이터가 없으면 모든 필드가 null인 응답을 준다 (캐릭터 생성 전·리프 전)
  const basic = basicResult.value as CharacterBasicResponse | null
  if (basic?.character_level != null) {
    const stat =
      statResult.status === 'fulfilled' ? (statResult.value as CharacterStatResponse | null) : null
    const union =
      unionResult.status === 'fulfilled' ? (unionResult.value as UnionResponse | null) : null
    const expRate = Number(basic.character_exp_rate)
    const combatPower = parseCombatPowerFromStat(stat)
    return {
      ...base,
      ocid,
      level: basic.character_level,
      expRate: basic.character_exp_rate != null && Number.isFinite(expRate) ? expRate : null,
      characterExp: basic.character_exp ?? null,
      combatPower: combatPower > 0 ? combatPower : null,
      unionLevel: union?.union_level ?? null,
      artifactLevel: union?.union_artifact_level ?? null,
      source: 'api'
    }
  }

  for (const previousOcid of previousOcids) {
    const entry = await fetchRankingEntry(previousOcid, date)
    if (entry) {
      return {
        ...base,
        ocid: previousOcid,
        level: entry.character_level,
        expRate: null,
        characterExp: entry.character_exp ?? null,
        combatPower: null,
        unionLevel: null,
        artifactLevel: null,
        source: 'ranking'
      }
    }
  }

  return null
}

/**
 * 랭킹에서 ocid의 캐릭터 정보를 찾을 날짜 후보.
 * 그 ocid로 저장된 스냅샷 날짜(최근 것부터) → 어제부터 7일 → 이후 주 단위로 26주까지.
 */
export function buildRankingProbeDates(today: string, snapshotDates: string[]): string[] {
  const dates = [...snapshotDates].sort().reverse()
  for (let day = 1; day <= 7; day += 1) dates.push(addDays(today, -day))
  for (let week = 2; week <= 26; week += 1) dates.push(addDays(today, -week * 7))
  return Array.from(new Set(dates))
}

// 랭킹에서 끝내 찾지 못한 ocid (세션 동안 다시 훑지 않는다)
const identityMisses = new Set<string>()

/**
 * ocid의 랭킹 기록에서 이름·월드·직업을 되찾는다.
 * 리프 전 ocid는 캐릭터 정보 API가 막혀 있고 랭킹 API에만 리프 전 날짜의 기록이 남는다.
 */
export async function findRankingIdentity(
  ocid: string,
  snapshots: CharacterProgressSnapshot[],
  today: string
): Promise<OverallRankingEntry | null> {
  if (identityMisses.has(ocid)) return null
  const snapshotDates = snapshots
    .filter((snapshot) => snapshot.ocid === ocid)
    .map((snapshot) => toKstDateKey(snapshot.recordedAt))
  for (const date of buildRankingProbeDates(today, snapshotDates)) {
    const entry = await fetchRankingEntry(ocid, date)
    if (entry?.character_name) return entry
  }
  identityMisses.add(ocid)
  return null
}

// 확인해 보니 리프 전 ocid가 아니었던 후보 (세션 동안 다시 조회하지 않는다)
const rejectedCandidates = new Set<string>()

/**
 * 리프 전 ocid를 찾는다.
 * 이미 이어 둔 previousOcids에 더해, 같은 이름으로 저장된 다른 ocid 스냅샷(리프 후 캐릭터를 지우고 다시 등록한 경우)을
 * 랭킹 API로 확인해 그 ocid가 챌린저스 월드 캐릭터였으면 이어 붙인다.
 */
export async function resolvePreviousOcids(
  character: Character,
  snapshots: CharacterProgressSnapshot[]
): Promise<{ previousOcids: string[]; newlyLinked: string[] }> {
  const known = character.previousOcids ?? []
  if (!character.ocid || isChallengersWorld(character.worldName)) {
    return { previousOcids: known, newlyLinked: [] }
  }

  const latestByOcid = new Map<string, CharacterProgressSnapshot>()
  for (const snapshot of snapshots) {
    const { ocid } = snapshot
    if (snapshot.characterName !== character.name || !ocid || ocid === character.ocid) continue
    if (known.includes(ocid) || rejectedCandidates.has(ocid)) continue
    // 리프 전 기록이 지금보다 레벨이 높을 수는 없다
    if (character.level != null && snapshot.level > character.level) continue
    const previous = latestByOcid.get(ocid)
    if (!previous || Date.parse(snapshot.recordedAt) > Date.parse(previous.recordedAt)) {
      latestByOcid.set(ocid, snapshot)
    }
  }

  const newlyLinked: string[] = []
  for (const [ocid, snapshot] of latestByOcid) {
    const entry = await fetchRankingEntry(ocid, toKstDateKey(snapshot.recordedAt))
    if (!entry) continue // 조회 실패·랭킹 미집계는 다음에 다시 확인한다
    if (isChallengersWorld(entry.world_name)) newlyLinked.push(ocid)
    else rejectedCandidates.add(ocid)
  }

  return {
    previousOcids: mergePreviousOcids(character.ocid, known, newlyLinked),
    newlyLinked
  }
}
