import { ALL_BOSSES, bossKey } from '@shared/bossRegistry'
import type { BossClearTimeRecord, Difficulty, ResetType } from '@shared/types'
import { sortBossNamesByGameOrder } from './bossData'

export interface BossDifficultyOption {
  difficulty: Difficulty
  bossKey: string
  resetType: ResetType
}

export interface BossSelectGroup {
  bossName: string
  resetType: ResetType
  difficulties: BossDifficultyOption[]
}

export interface BossClearTimeGroupSummary {
  key: string
  characterId: string
  characterName: string
  worldName?: string
  bossKey: string
  bossName: string
  difficulty: Difficulty
  /** 인원 (파티 묶음이면 가장 최근 기록의 인원) */
  partySize: number
  /** 연결한 보스 파티 (파티 묶음일 때만) */
  partyId?: string
  /** 가장 최근 기록에 남은 파티 이름 */
  partyTitle?: string
  records: BossClearTimeRecord[]
  bestRecord: BossClearTimeRecord
  latestRecord: BossClearTimeRecord
  previousRecord: BossClearTimeRecord | null
  /** 직전 기록 대비 차이(초). 음수면 단축, 양수면 증가 */
  deltaFromPrevious: number | null
  /** 최초 기록 대비 차이(초). 음수면 단축, 양수면 증가 */
  deltaFromFirst: number | null
}

export const MAX_CLEAR_TIME_MINUTES = 20
export const MAX_CLEAR_TIME_SECONDS = MAX_CLEAR_TIME_MINUTES * 60

export interface DamageDealtParts {
  gyeong: string
  jo: string
  eok: string
  man: string
}

export type ParsedDamageDealt = { ok: true; value: string | undefined } | { ok: false }

const DAMAGE_UNIT_MAN = 10_000n
const DAMAGE_UNIT_EOK = 100_000_000n
const DAMAGE_UNIT_JO = 1_000_000_000_000n
const DAMAGE_UNIT_GYEONG = 10_000_000_000_000_000n

const DAMAGE_UNITS: ReadonlyArray<{ unit: string; value: bigint }> = [
  { unit: '경', value: DAMAGE_UNIT_GYEONG },
  { unit: '조', value: DAMAGE_UNIT_JO },
  { unit: '억', value: DAMAGE_UNIT_EOK },
  { unit: '만', value: DAMAGE_UNIT_MAN }
]

/** 최대 입력 허용치: 9999경 9999조 9999억 9999만 */
export const MAX_DAMAGE_DEALT =
  9999n * DAMAGE_UNIT_GYEONG +
  9999n * DAMAGE_UNIT_JO +
  9999n * DAMAGE_UNIT_EOK +
  9999n * DAMAGE_UNIT_MAN

const DIFFICULTY_ORDER: Record<Difficulty, number> = {
  이지: 0,
  노멀: 1,
  하드: 2,
  카오스: 3,
  익스트림: 4
}

const CYCLE_PRIORITY: Record<ResetType, number> = {
  monthly: 0,
  weekly: 1,
  seasonal: 2,
  daily: 3
}

/**
 * 분/초 입력 문자열을 총 초 단위로 변환한다.
 * 비숫자 입력, 60초 이상 초, 0초 이하 합계, 20분(1200초) 초과는 null.
 */
export function parseClearTimeInputs(minutesText: string, secondsText: string): number | null {
  const minTrimmed = minutesText.trim()
  const secTrimmed = secondsText.trim()
  if (!minTrimmed && !secTrimmed) return null

  const minRaw = minTrimmed || '0'
  const secRaw = secTrimmed || '0'
  if (!/^\d+$/.test(minRaw) || !/^\d+$/.test(secRaw)) return null

  const minutes = Number(minRaw)
  const seconds = Number(secRaw)
  if (!Number.isSafeInteger(minutes) || !Number.isSafeInteger(seconds)) return null
  if (minutes < 0 || minutes > MAX_CLEAR_TIME_MINUTES || seconds < 0 || seconds >= 60) return null

  const total = minutes * 60 + seconds
  return total > 0 && total <= MAX_CLEAR_TIME_SECONDS ? total : null
}

export function splitClearTimeSeconds(totalSeconds: number): { minutes: number; seconds: number } {
  const safe = Math.max(0, Math.round(totalSeconds))
  return {
    minutes: Math.floor(safe / 60),
    seconds: safe % 60
  }
}

export function formatClearTime(totalSeconds: number): string {
  const { minutes, seconds } = splitClearTimeSeconds(totalSeconds)
  if (minutes > 0 && seconds > 0) return `${minutes}분 ${seconds}초`
  if (minutes > 0) return `${minutes}분`
  return `${seconds}초`
}

export function formatClearTimeDelta(deltaSeconds: number): {
  label: string
  direction: 'faster' | 'slower' | 'same'
} {
  if (deltaSeconds === 0) return { label: '동일', direction: 'same' }
  if (deltaSeconds < 0) {
    return { label: `-${formatClearTime(Math.abs(deltaSeconds))}`, direction: 'faster' }
  }
  return { label: `+${formatClearTime(deltaSeconds)}`, direction: 'slower' }
}

/**
 * 저장된 데미지 문자열을 검증·정규화한다(선행 0 제거). 비었거나 0 이하, 비숫자, 상한 초과는 undefined.
 */
export function normalizeDamageDealt(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return undefined

  const total = BigInt(trimmed)
  if (total <= 0n || total > MAX_DAMAGE_DEALT) return undefined
  return total.toString()
}

/**
 * 경/조/억/만 입력값을 BigInt 기반 양의 정수 문자열로 변환한다.
 * 모두 비었거나 0이면 value: undefined(미입력), 음수·비숫자·상한 초과는 ok: false.
 */
export function parseDamageDealtInputs(parts: DamageDealtParts): ParsedDamageDealt {
  const gyeongRaw = parts.gyeong.trim()
  const joRaw = parts.jo.trim()
  const eokRaw = parts.eok.trim()
  const manRaw = parts.man.trim()

  if (!gyeongRaw && !joRaw && !eokRaw && !manRaw) {
    return { ok: true, value: undefined }
  }

  for (const field of [gyeongRaw, joRaw, eokRaw, manRaw]) {
    if (field && !/^\d+$/.test(field)) return { ok: false }
  }

  const total =
    BigInt(gyeongRaw || '0') * DAMAGE_UNIT_GYEONG +
    BigInt(joRaw || '0') * DAMAGE_UNIT_JO +
    BigInt(eokRaw || '0') * DAMAGE_UNIT_EOK +
    BigInt(manRaw || '0') * DAMAGE_UNIT_MAN

  if (total === 0n) return { ok: true, value: undefined }
  if (total > MAX_DAMAGE_DEALT) return { ok: false }
  return { ok: true, value: total.toString() }
}

/**
 * 저장된 데미지 문자열을 경/조/억/만 입력칸 문자열로 분해한다.
 */
export function splitDamageDealt(damageDealt?: string): DamageDealtParts {
  const normalized = normalizeDamageDealt(damageDealt)
  if (!normalized) return { gyeong: '', jo: '', eok: '', man: '' }

  let rest = BigInt(normalized)
  const gyeong = rest / DAMAGE_UNIT_GYEONG
  rest %= DAMAGE_UNIT_GYEONG
  const jo = rest / DAMAGE_UNIT_JO
  rest %= DAMAGE_UNIT_JO
  const eok = rest / DAMAGE_UNIT_EOK
  rest %= DAMAGE_UNIT_EOK
  const man = rest / DAMAGE_UNIT_MAN

  return {
    gyeong: gyeong > 0n ? gyeong.toString() : '',
    jo: jo > 0n ? jo.toString() : '',
    eok: eok > 0n ? eok.toString() : '',
    man: man > 0n ? man.toString() : ''
  }
}

/**
 * 저장된 데미지 문자열을 경/조/억/만 단위 한국어 표기로 포맷한다(상위 단위 자동 올림).
 */
export function formatDamageDealt(damageDealt?: string): string | null {
  const normalized = normalizeDamageDealt(damageDealt)
  if (!normalized) return null

  let rest = BigInt(normalized)
  const parts: string[] = []
  for (const { unit, value } of DAMAGE_UNITS) {
    const count = rest / value
    if (count > 0n) {
      parts.push(`${count.toString()}${unit}`)
      rest %= value
    }
  }
  if (rest > 0n) {
    parts.push(rest.toString())
  }
  return parts.join(' ')
}

/**
 * 클리어 타임 기록에 선택할 보스 목록 — 보스 설정의 기본 순(최신 보스가 위)대로 묶고, 각 보스별 유효 난이도를 정리한다.
 */
export function getBossSelectGroups(): BossSelectGroup[] {
  const byBossName = new Map<
    string,
    { resetType: ResetType; difficulties: BossDifficultyOption[] }
  >()

  for (const boss of ALL_BOSSES) {
    let group = byBossName.get(boss.name)
    if (!group) {
      group = { resetType: boss.resetType, difficulties: [] }
      byBossName.set(boss.name, group)
    } else if (CYCLE_PRIORITY[boss.resetType] < CYCLE_PRIORITY[group.resetType]) {
      group.resetType = boss.resetType
    }
    group.difficulties.push({
      difficulty: boss.difficulty,
      bossKey: bossKey(boss.name, boss.difficulty),
      resetType: boss.resetType
    })
  }

  const nonSeasonalNames = sortBossNamesByGameOrder(
    ALL_BOSSES.filter((b) => b.resetType !== 'seasonal')
  ).reverse()
  const seasonalNames = [
    ...new Set(ALL_BOSSES.filter((b) => b.resetType === 'seasonal').map((b) => b.name))
  ].reverse()
  const orderedNames = [...new Set([...nonSeasonalNames, ...seasonalNames])]

  return orderedNames.flatMap((bossName) => {
    const group = byBossName.get(bossName)
    if (!group) return []
    return [
      {
        bossName,
        resetType: group.resetType,
        difficulties: [...group.difficulties].sort(
          (a, b) => (DIFFICULTY_ORDER[a.difficulty] ?? 99) - (DIFFICULTY_ORDER[b.difficulty] ?? 99)
        )
      }
    ]
  })
}

function compareRecordsNewestFirst(a: BossClearTimeRecord, b: BossClearTimeRecord): number {
  if (a.clearedDate !== b.clearedDate) return b.clearedDate.localeCompare(a.clearedDate)
  return b.createdAt.localeCompare(a.createdAt)
}

/**
 * 요약 묶음 키: 캐릭터·보스+난이도에, 파티를 연결한 기록은 그 파티, 아니면 인원(없으면 솔격).
 * 인원이 다른 기록끼리 최단 기록을 겨루지 않게 나눈다
 */
export function bossClearTimeGroupKey(
  record: Pick<BossClearTimeRecord, 'characterId' | 'bossKey' | 'partyId' | 'partySize'>
): string {
  return `${record.characterId}::${record.bossKey}::${bossClearTimeScope(record)}`
}

/** 기록의 인원 범위: 파티를 연결했으면 `party:<id>`, 아니면 `size:<인원>` (인원 없는 옛 기록은 솔격) */
export function bossClearTimeScope(
  record: Pick<BossClearTimeRecord, 'partyId' | 'partySize'>
): string {
  return record.partyId ? `party:${record.partyId}` : `size:${record.partySize ?? 1}`
}

/**
 * (캐릭터, 보스+난이도, 파티 또는 인원) 기준으로 클리어 타임 이력을 묶어 최단 기록·직전 대비 변화량을 계산한다.
 */
export function summarizeBossClearTimes(
  records: BossClearTimeRecord[]
): BossClearTimeGroupSummary[] {
  const grouped = new Map<string, BossClearTimeRecord[]>()
  for (const record of records) {
    const key = bossClearTimeGroupKey(record)
    const list = grouped.get(key)
    if (list) list.push(record)
    else grouped.set(key, [record])
  }

  const summaries: BossClearTimeGroupSummary[] = []
  for (const [key, list] of grouped.entries()) {
    const sorted = [...list].sort(compareRecordsNewestFirst)
    const latestRecord = sorted[0]
    const previousRecord = sorted[1] ?? null
    const oldestRecord = sorted[sorted.length - 1]

    // 동률이면 가장 최근 기록을 최단 기록 대표로 둔다
    let bestRecord = latestRecord
    for (const candidate of sorted) {
      if (candidate.clearTimeSeconds < bestRecord.clearTimeSeconds) {
        bestRecord = candidate
      }
    }

    summaries.push({
      key,
      characterId: latestRecord.characterId,
      characterName: latestRecord.characterName,
      worldName: latestRecord.worldName,
      bossKey: latestRecord.bossKey,
      bossName: latestRecord.bossName,
      difficulty: latestRecord.difficulty,
      partySize: latestRecord.partySize ?? 1,
      ...(latestRecord.partyId ? { partyId: latestRecord.partyId } : {}),
      ...(latestRecord.partyTitle ? { partyTitle: latestRecord.partyTitle } : {}),
      records: sorted,
      bestRecord,
      latestRecord,
      previousRecord,
      deltaFromPrevious: previousRecord
        ? latestRecord.clearTimeSeconds - previousRecord.clearTimeSeconds
        : null,
      deltaFromFirst:
        sorted.length >= 2 ? latestRecord.clearTimeSeconds - oldestRecord.clearTimeSeconds : null
    })
  }

  return summaries.sort((a, b) => compareRecordsNewestFirst(a.latestRecord, b.latestRecord))
}
