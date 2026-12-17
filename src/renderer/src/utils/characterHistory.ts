// [SOLID 리팩터링] S, D 원칙 적용: CharacterHistory 도메인의 날짜/정규화/예측 계산 책임을 컴포넌트에서 분리
import type { Character, CharacterProgressSnapshot, CharacterStatResponse } from '@shared/types'

/**
 * 히스토리 차트 한 점.
 * - api: 현재 ocid의 날짜별 캐릭터 정보
 * - ranking: 리프 전 ocid의 랭킹 정보 (레벨·누적 경험치만 있음)
 * - local: 앱에 저장된 스냅샷 (캐릭터 스펙 조회 시 저장)
 */
export interface CharacterHistoryRecord {
  id: string
  characterId: string
  characterName: string
  ocid: string
  recordedAt: string
  level: number
  expRate: number | null
  characterExp: number | null
  combatPower: number | null
  unionLevel: number | null
  /** 유니온 아티팩트 레벨 (유니온 API에 함께 온다) */
  artifactLevel: number | null
  source: 'api' | 'ranking' | 'local'
}

export type CharacterHistoryPoint<T extends { recordedAt: string } = CharacterHistoryRecord> = T & {
  /** 기록한 KST 날짜 (YYYY-MM-DD, 차트 가로축 값) */
  dateKey: string
  dateLabel: string
  fullDateLabel: string
}

/**
 * 조회할 날짜 (오래된 순). 기간이 max일을 넘으면 첫날·마지막 날을 포함해 max개를 고르게 뽑는다.
 * 오늘은 날짜 조회 API가 없어(400) 저장된 스냅샷만 있으므로, 고르는 범위의 끝을 어제로 두고 오늘은 따로 붙인다
 * — 그래야 긴 기간에서도 가장 최근 API 기록(어제)이 빠지지 않는다
 */
export function pickHistoryQueryDates(allDates: string[], today: string, max: number): string[] {
  const hasToday = allDates.includes(today)
  const past = hasToday ? allDates.filter((date) => date !== today) : allDates
  const limit = Math.max(2, hasToday ? max - 1 : max)
  const sampled =
    past.length <= limit
      ? past
      : Array.from(
          new Set(
            Array.from(
              { length: limit },
              (_, i) => past[Math.round((i * (past.length - 1)) / (limit - 1))]
            )
          )
        )
  return hasToday ? [...sampled, today] : sampled
}

/** 기록 시각의 KST 날짜 (YYYY-MM-DD) */
export function toKstDateKey(iso: string): string {
  return new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
}

/** 저장된 스냅샷을 차트 기록으로 바꾼다 (전투력 0은 값 없음으로 본다) */
export function snapshotToHistoryRecord(
  snapshot: CharacterProgressSnapshot
): CharacterHistoryRecord {
  return {
    ...snapshot,
    characterExp: snapshot.characterExp ?? null,
    combatPower: snapshot.combatPower > 0 ? snapshot.combatPower : null,
    unionLevel: snapshot.unionLevel ?? null,
    artifactLevel: snapshot.unionArtifactLevel ?? null,
    source: 'local'
  }
}

/**
 * 날짜별로 API 기록과 저장된 스냅샷을 합친다.
 * 우선순위: 현재 ocid API > 저장된 스냅샷 > 리프 전 랭킹 (스냅샷은 전투력·경험치 %까지 있어서 랭킹보다 낫다)
 */
export function mergeHistoryRecords(
  fetched: CharacterHistoryRecord[],
  local: CharacterHistoryRecord[]
): CharacterHistoryRecord[] {
  const rank = { api: 3, local: 2, ranking: 1 } as const
  const byDate = new Map<string, CharacterHistoryRecord>()
  for (const record of [...fetched, ...local]) {
    const key = toKstDateKey(record.recordedAt)
    const previous = byDate.get(key)
    if (
      !previous ||
      rank[record.source] > rank[previous.source] ||
      (record.source === previous.source && record.recordedAt > previous.recordedAt)
    ) {
      byDate.set(key, record)
    }
  }
  return [...byDate.values()].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
}

/**
 * 경험치 %가 없는 기록(리프 전 랭킹)을 같은 레벨의 다른 기록으로 채운다.
 * 누적 경험치와 경험치 %가 함께 있는 기록에서 그 레벨의 필요 경험치를 역산한다 (% 소수 셋째 자리라 %가 큰 기록을 쓴다).
 */
/** 저장된 스냅샷 중 이 캐릭터(현재·리프 전 ocid 포함)의 조회 날짜 기록만 고른다 */
export function selectLocalHistoryRecords(
  character: Pick<Character, 'id' | 'ocid'>,
  previousOcids: string[],
  snapshots: CharacterProgressSnapshot[],
  dates: Iterable<string>
): CharacterHistoryRecord[] {
  const ocids = new Set([character.ocid, ...previousOcids].filter(Boolean))
  const dateSet = new Set(dates)
  return snapshots
    .filter(
      (snapshot) =>
        (snapshot.characterId === character.id || ocids.has(snapshot.ocid)) &&
        dateSet.has(toKstDateKey(snapshot.recordedAt))
    )
    .map(snapshotToHistoryRecord)
}

export function fillExpRateFromKnownLevels(
  records: CharacterHistoryRecord[]
): CharacterHistoryRecord[] {
  const reference = new Map<number, { requiredExp: number; expRate: number }>()
  for (const record of records) {
    const { expRate, characterExp, level } = record
    if (expRate == null || characterExp == null || expRate <= 0 || characterExp <= 0) continue
    const current = reference.get(level)
    if (!current || expRate > current.expRate) {
      reference.set(level, { requiredExp: characterExp / (expRate / 100), expRate })
    }
  }

  return records.map((record) => {
    if (record.expRate != null || record.characterExp == null) return record
    const known = reference.get(record.level)
    if (!known) return record
    const rate = Math.min(99.999, Math.max(0, (record.characterExp / known.requiredExp) * 100))
    return { ...record, expRate: Math.round(rate * 1000) / 1000 }
  })
}

export interface CharacterHistoryPrediction {
  avgGain: number
  expectedDate: Date | null
}

/** 차트 가로축 날짜 (KST, 예: 10/2) */
export function formatHistoryShortDate(iso: string): string {
  const [, month, day] = toKstDateKey(iso).split('-')
  return `${Number(month)}/${Number(day)}`
}

export function formatHistoryFullDate(iso: string): string {
  return new Date(iso).toLocaleDateString('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

export function formatHistoryQueryDate(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  const year = kst.getUTCFullYear()
  const month = String(kst.getUTCMonth() + 1).padStart(2, '0')
  const day = String(kst.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatCombatPowerCompact(value: number): string {
  if (value >= 100_000_000) {
    const eok = Math.floor(value / 100_000_000)
    const man = Math.floor((value % 100_000_000) / 10_000)
    const rest = value % 10_000

    if (man > 0 && rest > 0) return `${eok}억 ${man.toLocaleString()}만 ${rest.toLocaleString()}`
    if (man > 0) return `${eok}억 ${man.toLocaleString()}만`
    return `${eok}억`
  }

  if (value >= 10_000) {
    const man = Math.floor(value / 10_000)
    const rest = value % 10_000

    if (rest > 0) return `${man.toLocaleString()}만 ${rest.toLocaleString()}`
    return `${man.toLocaleString()}만`
  }

  return value.toLocaleString()
}

const JO = 1_0000_0000_0000
const EOK = 1_0000_0000
const MAN = 1_0000

/** 전투력 축 눈금 표기 (예: 530000000 -> "5억 3천만", 1000만 배수가 아니면 "5억 3200만") */
export function formatCombatPowerAxisValue(value: number): string {
  const amount = Math.round(value)
  if (amount <= 0) return '0'

  const jo = Math.floor(amount / JO)
  const eok = Math.floor((amount % JO) / EOK)
  const man = Math.floor((amount % EOK) / MAN)

  const parts: string[] = []
  if (jo > 0) parts.push(`${jo}조`)
  if (eok > 0) parts.push(`${eok}억`)
  if (man > 0) parts.push(man % 1000 === 0 ? `${man / 1000}천만` : `${man}만`)

  return parts.length > 0 ? parts.join(' ') : amount.toLocaleString()
}

export interface HistoryAxis {
  domain: [number, number]
  ticks: number[]
}

export interface HistoryAxisOptions {
  /** 가장 작은 눈금 단위 (예: 전투력 1천만) */
  minStep: number
  /** 값이 없을 때 쓸 범위 */
  fallback: [number, number]
  /** 축 하한/상한 (예: 레벨 만렙 350) */
  floor?: number
  ceiling?: number
  /** 눈금 사이 칸 수 상한. 넘으면 더 큰 단위로 올린다 */
  maxIntervals?: number
}

/** 값 범위를 딱 떨어지는 단위로 감싼 축 범위와 눈금을 만든다 */
export function buildHistoryAxis(values: number[], options: HistoryAxisOptions): HistoryAxis {
  const { fallback, floor = 0, ceiling, maxIntervals = 6 } = options
  const minStep = options.minStep > 0 ? options.minStep : 1
  const finite = values.filter((value) => Number.isFinite(value))
  const minValue = finite.length > 0 ? Math.min(...finite) : fallback[0]
  const maxValue = finite.length > 0 ? Math.max(...finite) : fallback[1]

  // 눈금 단위는 minStep에서 1 → 5 → 10 → 50 … 순으로 키운다 (예: 1천만 → 5천만 → 1억 → 5억)
  let step = minStep
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const intervals = Math.ceil(maxValue / step) - Math.floor(minValue / step)
    if (intervals <= maxIntervals) break
    step *= attempt % 2 === 0 ? 5 : 2
  }

  let low = Math.floor(minValue / step) * step
  let high = Math.ceil(maxValue / step) * step
  // 값이 한 눈금에 딱 붙어 있으면 위아래로 한 칸씩 띄워 선이 가운데 오게 한다
  if (low === high) {
    low -= step
    high += step
  }
  if (ceiling != null && high > ceiling) high = ceiling
  if (low < floor) low = floor
  if (low >= high) low = Math.max(floor, high - step)

  const ticks: number[] = []
  for (let tick = low; tick <= high; tick += step) ticks.push(tick)
  if (ticks[ticks.length - 1] !== high) ticks.push(high)

  return { domain: [low, high], ticks }
}

export function normalizeCharacterHistory<T extends { recordedAt: string }>(
  history: T[]
): CharacterHistoryPoint<T>[] {
  const latestByDate = new Map<string, T>()

  for (const item of history) {
    const dateKey = new Date(item.recordedAt).toLocaleDateString('sv-SE', {
      timeZone: 'Asia/Seoul'
    })
    const previous = latestByDate.get(dateKey)

    if (
      !previous ||
      new Date(item.recordedAt).getTime() > new Date(previous.recordedAt).getTime()
    ) {
      latestByDate.set(dateKey, item)
    }
  }

  return [...latestByDate.values()]
    .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
    .map((item) => ({
      ...item,
      dateKey: toKstDateKey(item.recordedAt),
      dateLabel: formatHistoryShortDate(item.recordedAt),
      fullDateLabel: formatHistoryFullDate(item.recordedAt)
    }))
}

/** 가로축에 연도를 적을지 — 기간에 올해(KST)가 아닌 날이 있으면 */
export function shouldShowHistoryYear(dateKeys: readonly string[], today: string): boolean {
  const year = today.slice(0, 4)
  return dateKeys.some((key) => key.slice(0, 4) !== year)
}

/**
 * 차트 가로축 눈금: 날짜를 고르게 maxTicks개까지 고르고, 해가 바뀐 첫 날은 가장 가까운 눈금 자리에 넣는다.
 * 옮긴 눈금이 옆 눈금과 고른 간격의 절반보다 가까워지면 글자가 겹치므로 옮기지 않는다(연도는 다음 눈금에 적힌다).
 * showYear면 첫 눈금과 앞 눈금과 연도가 다른 눈금에 연도를 적는다(yearTicks).
 * 그리는 순서가 아니라 데이터로 정해 차트마다 같은 결과가 나온다
 */
export function buildHistoryDateTicks(
  dateKeys: readonly string[],
  maxTicks: number,
  showYear: boolean
): { ticks: string[]; yearTicks: Set<string> } {
  const count = Math.min(dateKeys.length, Math.max(1, maxTicks))
  if (count === 0) return { ticks: [], yearTicks: new Set() }
  const indexes =
    count === 1
      ? [0]
      : Array.from({ length: count }, (_, i) =>
          Math.round((i * (dateKeys.length - 1)) / (count - 1))
        )
  const yearOf = (index: number): string => dateKeys[index].slice(0, 4)
  const minGap = count > 1 ? (dateKeys.length - 1) / (count - 1) / 2 : 0
  for (let index = 1; index < dateKeys.length; index += 1) {
    if (yearOf(index) === yearOf(index - 1) || indexes.includes(index)) continue
    // 첫 눈금은 남기고 가장 가까운 눈금을 해가 바뀐 날로 옮긴다
    let nearest = 1
    for (let slot = 1; slot < indexes.length; slot += 1) {
      if (Math.abs(indexes[slot] - index) < Math.abs(indexes[nearest] - index)) nearest = slot
    }
    const crowded = indexes.some(
      (other, slot) => slot !== nearest && Math.abs(other - index) < minGap
    )
    if (indexes.length > 1 && !crowded) indexes[nearest] = index
  }
  const sorted = [...new Set(indexes)].sort((a, b) => a - b)
  const yearTicks = new Set<string>()
  if (showYear) {
    sorted.forEach((index, slot) => {
      if (slot === 0 || yearOf(index) !== yearOf(sorted[slot - 1])) yearTicks.add(dateKeys[index])
    })
  }
  return { ticks: sorted.map((index) => dateKeys[index]), yearTicks }
}

/** 경험치 차트에 레벨을 적을 점: 레벨이 바뀐 첫 기록, 앞서 적은 점과 minGap칸 안이면 글자가 겹치지 않게 건너뛴다 */
export function pickLevelMarks<T extends { levelStart: boolean }>(
  points: readonly T[],
  minGap: number
): T[] {
  const marks: T[] = []
  let lastIndex = -Infinity
  points.forEach((point, index) => {
    if (!point.levelStart || index - lastIndex < minGap) return
    marks.push(point)
    lastIndex = index
  })
  return marks
}

/** 앞선 기록에서 다음 기록까지 오른 경험치 % (레벨업을 넘으면 넘은 만큼 더한다) */
export function expGainBetween(
  previous: { level: number; expRate: number },
  current: { level: number; expRate: number }
): number {
  const levelDiff = current.level - previous.level
  return levelDiff > 0
    ? 100 - previous.expRate + (levelDiff - 1) * 100 + current.expRate
    : current.expRate - previous.expRate
}

export type ExpHistoryPoint<T extends { level: number; expRate: number | null }> = T & {
  /** 경험치 %를 아는 앞선 기록 대비 오른 % (첫 기록이거나 모르면 null) */
  expGain: number | null
  /** 경험치 %를 아는 기록 중 그 레벨의 첫 기록 (막대 위에 레벨을 적는다) */
  levelStart: boolean
}

/** 경험치 차트 점: 전 기록 대비 오른 %와 레벨이 바뀐 첫 기록 표시를 붙인다 */
export function buildExpHistoryPoints<T extends { level: number; expRate: number | null }>(
  history: readonly T[]
): ExpHistoryPoint<T>[] {
  let previous: { level: number; expRate: number } | null = null
  return history.map((item) => {
    if (item.expRate == null) return { ...item, expGain: null, levelStart: false }
    const current = { level: item.level, expRate: item.expRate }
    const point = {
      ...item,
      expGain: previous ? expGainBetween(previous, current) : null,
      levelStart: !previous || previous.level !== item.level
    }
    previous = current
    return point
  })
}

/** 기간 중 마지막 값과 첫 값 대비 변화 (값이 하나도 없으면 null) */
export function historyChange(
  values: readonly (number | null | undefined)[]
): { latest: number; change: number } | null {
  const known = values.filter((value): value is number => value != null && Number.isFinite(value))
  if (known.length === 0) return null
  return { latest: known[known.length - 1], change: known[known.length - 1] - known[0] }
}

export function buildCharacterHistoryPrediction(
  history: Array<{ level: number; expRate: number | null; recordedAt: string }>
): CharacterHistoryPrediction | null {
  // 경험치 %를 모르는 날(리프 전 랭킹 기록 등)은 빼고 이웃한 날끼리만 비교한다
  const known = history.filter(
    (item): item is { level: number; expRate: number; recordedAt: string } =>
      item.expRate != null && Number.isFinite(item.level)
  )
  if (known.length < 2) return null

  const gains: number[] = []

  for (let index = 1; index < known.length; index += 1) {
    const gain = expGainBetween(known[index - 1], known[index])

    if (gain > 0) gains.push(gain)
  }

  if (gains.length === 0) return null

  const avgGain = gains.reduce((sum, value) => sum + value, 0) / gains.length
  const latest = known[known.length - 1]
  const remaining = Math.max(0, 100 - latest.expRate)
  const estimatedDays = avgGain > 0 ? remaining / avgGain : null

  return {
    avgGain,
    expectedDate:
      estimatedDays != null
        ? new Date(new Date(latest.recordedAt).getTime() + estimatedDays * 24 * 60 * 60 * 1000)
        : null
  }
}

/**
 * 능력치 응답의 전투력. 200이어도 final_stat·stat_value가 null로 올 수 있어(주간 초기화 직후 등) 없으면 0.
 * 숫자가 문자열로 오므로 쉼표를 빼고 바꾼다
 */
export function parseCombatPowerFromStat(stat: CharacterStatResponse | null | undefined): number {
  const finalStat: unknown = stat?.final_stat
  if (!Array.isArray(finalStat)) return 0
  const combatPowerRaw: unknown = (finalStat as CharacterStatResponse['final_stat']).find(
    (item) => item?.stat_name === '전투력'
  )?.stat_value
  if (typeof combatPowerRaw !== 'string' && typeof combatPowerRaw !== 'number') return 0
  const combatPower = Number(String(combatPowerRaw).replace(/,/g, ''))
  return Number.isFinite(combatPower) && combatPower > 0 ? combatPower : 0
}
