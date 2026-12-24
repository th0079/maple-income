import type { CharacterBossEntry, Difficulty, ResetType, SchedulerBossContent } from '@shared/types'
import { ALL_BOSSES, BOSS_MAP, bossKey, getMaxPartySize } from './bossData'
import { getEntryClearState, isDateInCurrentWeekKst, nowIso, toKstDateStr } from './resetTracker'
import { isManualLockActive } from '@shared/bossLock'
import { isSeasonBossOver } from '@shared/bossRegistry'
import { migrateCharacterBossEntries } from '@shared/seasonBossMigration'

// 유니크한 모든 보스 이름 목록
const CANONICAL_BOSS_NAMES = Array.from(new Set(ALL_BOSSES.map((b) => b.name)))

// 공백 제거된 보스 이름 -> 표준 보스 이름 매핑
const NORMALIZED_NAME_MAP = new Map<string, string>()
for (const name of CANONICAL_BOSS_NAMES) {
  NORMALIZED_NAME_MAP.set(name.replace(/\s+/g, '').toLowerCase(), name)
}

// 특수 별칭 매핑 (루타비스 괄호 표기, 시즌 보스 등)
const ALIAS_MAP: Record<string, string> = {
  '루타비스(벨룸)': '벨룸',
  '루타비스(피에르)': '피에르',
  '루타비스(반반)': '반반',
  '루타비스(블러디퀸)': '블러디퀸',
  '시즌 보스': '메이린',
  '시즌 보스 메이린': '메이린',
  '시즌보스 메이린': '메이린',
  '운명의 인도자 메이린': '메이린',
  '시즌 보스 카이': '카이',
  '시즌보스 카이': '카이',
  '시간의 방랑자 카이': '카이',
  '시즌 보스 힐데': '힐데',
  '시즌보스 힐데': '힐데',
  '단절의 집행자 힐데': '힐데',
  벨룸: '벨룸',
  피에르: '피에르',
  반반: '반반',
  블러디퀸: '블러디퀸'
}

/**
 * 넥슨 스케줄러 API에서 전달된 보스명을 앱의 표준 보스명으로 정규화
 */
export function normalizeSchedulerBossName(rawName: string): string | null {
  const trimmed = rawName.trim()
  if (!trimmed) return null

  // 1. 별칭 직접 일치 확인
  if (ALIAS_MAP[trimmed]) {
    return ALIAS_MAP[trimmed]
  }

  // 2. 괄호 내용 처리 (예: "루타비스(벨룸)" -> "벨룸")
  const matchBracket = trimmed.match(/\(([^)]+)\)/)
  if (matchBracket && matchBracket[1]) {
    const inner = matchBracket[1].trim()
    if (ALIAS_MAP[inner]) return ALIAS_MAP[inner]
    const matchedInner = NORMALIZED_NAME_MAP.get(inner.replace(/\s+/g, '').toLowerCase())
    if (matchedInner) return matchedInner
  }

  // 3. 공백 제거 후 표준 보스명 매핑
  const compact = trimmed.replace(/\s+/g, '').toLowerCase()
  const found = NORMALIZED_NAME_MAP.get(compact)
  if (found) return found

  return null
}

const DIFFICULTY_MAP: Record<string, Difficulty> = {
  easy: '이지',
  normal: '노멀',
  hard: '하드',
  chaos: '카오스',
  extreme: '익스트림',
  이지: '이지',
  노멀: '노멀',
  하드: '하드',
  카오스: '카오스',
  익스트림: '익스트림'
}

/**
 * 스케줄러 보스 난이도 정규화
 * 넥슨 스케줄러 API는 영문('easy', 'normal', 'hard', 'chaos', 'extreme')을 반환함
 */
export function normalizeSchedulerDifficulty(rawDifficulty: string): Difficulty | null {
  const trimmed = rawDifficulty.trim().toLowerCase()
  return DIFFICULTY_MAP[trimmed] ?? null
}

type BossCycleGroup = 'daily' | 'weekly' | 'monthly'

/** 스케줄러 보스 주기 묶음 (API는 'bossDaily'·'bossWeekly'·'bossMonthly') */
function cycleGroupOf(cycle: string | undefined): BossCycleGroup | null {
  const value = typeof cycle === 'string' ? cycle.toLowerCase() : ''
  if (value.includes('monthly')) return 'monthly'
  if (value.includes('weekly')) return 'weekly'
  if (value.includes('daily')) return 'daily'
  return null
}

/** 앱 보스가 스케줄러에서 오는 주기 묶음 (시즌 보스는 주간 묶음) */
function resetGroupOf(resetType: ResetType): BossCycleGroup {
  if (resetType === 'daily') return 'daily'
  if (resetType === 'monthly') return 'monthly'
  return 'weekly'
}

function currentWeekDailyDates(entry: CharacterBossEntry, now: Date): string[] {
  return (entry.weeklyDailyClearedDates ?? []).filter((d) => isDateInCurrentWeekKst(d, now))
}

/**
 * 앱에 이번 주기 처치 기록이 남아 있는지 (주간·시즌은 이번 주, 월간은 이번 달 처치·수동 잠금, 일간은 이번 주 날짜)
 */
function hasCurrentClear(entry: CharacterBossEntry, resetType: ResetType, now: Date): boolean {
  if (getEntryClearState(entry, resetType, now) !== 'pending') return true
  return resetType === 'daily' && currentWeekDailyDates(entry, now).length > 0
}

/**
 * 스케줄러가 이번 주 정보를 주지 않을 때 기존 엔트리를 이어 쓴다. 이번 주기에 남긴 처치 기록은 지우지 않는다
 * - 주간/시즌 보스: 이번 주 처치는 유지하고, 지난 주 처치만 미처치로 리셋
 * - 일간 보스: 이번 주 날짜만 유지
 * - 월간 보스: 기존 상태(수동 잠금, 당월 클리어 등) 유지
 */
function carryOverExistingEntry(
  bossEntry: CharacterBossEntry,
  nowTimestamp: string
): CharacterBossEntry {
  const template = BOSS_MAP.get(bossEntry.bossKey)
  const now = new Date(nowTimestamp)
  if (!template || template.resetType === 'weekly' || template.resetType === 'seasonal') {
    if (template && hasCurrentClear(bossEntry, template.resetType, now)) return bossEntry
    return {
      ...bossEntry,
      isCleared: false,
      clearedAt: null,
      pendingWeeklySnapshotClearedAt: null,
      clearState: 'pending'
    }
  }
  if (template.resetType === 'daily') {
    return {
      ...bossEntry,
      weeklyDailyClearedDates: currentWeekDailyDates(bossEntry, now)
    }
  }
  return bossEntry
}

function isFlagTrue(flag: string): boolean {
  return flag === 'true' || (flag as unknown) === true
}

function toSchedulerBossKey(item: SchedulerBossContent): string | null {
  const canonicalName = normalizeSchedulerBossName(item.content_name)
  const difficulty = normalizeSchedulerDifficulty(item.difficulty)
  if (!canonicalName || !difficulty) return null
  return bossKey(canonicalName, difficulty)
}

/**
 * 수동 목록의 처치 중 스케줄러가 처치로 확인하지 않은 것을 미처치로 되돌린다.
 * 실제로 잡았다면 스케줄러에 이미 반영돼 있으므로, 수동 모드에서 잘못 체크한 처치를 자동 모드에서 인정하지 않는다.
 * - 월간 수동 잠금은 처치가 아니라 수익 제외 설정이므로 유지한다
 * - 일간 보스는 스케줄러가 오늘 처치만 알려 주므로 오늘 날짜만 되돌리고, 지난 날짜 기록은 둔다
 */
function dropUnconfirmedClear(
  entry: CharacterBossEntry,
  confirmedKeys: ReadonlySet<string>,
  now: Date
): CharacterBossEntry {
  const template = BOSS_MAP.get(entry.bossKey)
  if (!template || confirmedKeys.has(entry.bossKey)) return entry
  if (template.resetType === 'monthly' && isManualLockActive(entry, now)) return entry

  const next: CharacterBossEntry =
    getEntryClearState(entry, template.resetType, now) === 'pending'
      ? entry
      : { ...entry, isCleared: false, clearedAt: null, clearState: 'pending' }
  if (template.resetType !== 'daily') return next
  const today = toKstDateStr(now)
  return {
    ...next,
    weeklyDailyClearedDates: (entry.weeklyDailyClearedDates ?? []).filter((d) => d !== today)
  }
}

export interface SchedulerMappingOptions {
  /**
   * 기존 목록이 수동 모드에서 온 것인지 (수동 → 자동 전환). true면 API가 처치로 확인한 처치만 인정한다.
   * false(자동 모드 동기화)면 기존 처치는 앞선 동기화에서 API가 확인한 기록이므로 그대로 둔다.
   */
  existingIsManual?: boolean
}

/**
 * 시즌 보스(메이린·카이·힐데)는 캐릭터당 최대 1종만 유지한다.
 * 2개 이상 모이면 진행 중인 시즌 보스를 먼저 남긴다 (챌린저스 월드 미션용 메이린처럼 보상 없는 지난 시즌 보스에 밀리지 않게).
 * 그다음은 이번 주 처치 기록이 있는 쪽(둘 다 처치면 더 최근 처치 시각, 모두 미처치면 목록 앞선 항목).
 */
function enforceSingleSeasonalEntry(
  entries: CharacterBossEntry[],
  now: Date
): CharacterBossEntry[] {
  const today = toKstDateStr(now)
  let winnerIndex = -1
  let winnerOpen = false
  let winnerCleared = false
  let winnerClearedAt = ''
  let seasonalCount = 0

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    const template = BOSS_MAP.get(entry.bossKey)
    if (template?.resetType !== 'seasonal') continue
    seasonalCount += 1
    const open = !isSeasonBossOver(template.name, today)
    const cleared = hasCurrentClear(entry, 'seasonal', now)
    const clearedAt = entry.clearedAt ?? ''
    if (
      winnerIndex === -1 ||
      (open && !winnerOpen) ||
      (open === winnerOpen &&
        ((cleared && !winnerCleared) || (cleared && winnerCleared && clearedAt > winnerClearedAt)))
    ) {
      winnerIndex = i
      winnerOpen = open
      winnerCleared = cleared
      winnerClearedAt = clearedAt
    }
  }

  if (seasonalCount <= 1) return entries
  return entries.filter(
    (entry, index) => index === winnerIndex || BOSS_MAP.get(entry.bossKey)?.resetType !== 'seasonal'
  )
}

/**
 * 스케줄러 API 응답의 boss_contents를 CharacterBossEntry[]로 변환 및 기존 설정과 병합
 * - registration_flag === 'true' (인게임 스케줄러에 등록된 보스)만 반영
 * - 기존에 설정된 partySize 유지 (신규는 1인 기본)
 * - complete_flag === 'true' / 'false'에 따른 클리어 상태 반영
 * - 초기화 후 미갱신(등록 보스 없음, 또는 그 주기의 보스 항목이 통째로 빠짐)이면 빠진 주기의 기존 보스 목록 유지
 * - 자동 모드 동기화: 앱에 남은 이번 주기 처치 기록은 API가 미처치를 주거나 등록에서 빠져도 지우지 않는다 (주간 수익 보존)
 * - 수동 → 자동 전환: 수동 처치는 API가 처치로 확인한 것만 인정한다
 */
export function mapSchedulerBossesToEntries(
  schedulerBosses: SchedulerBossContent[],
  inputBosses: CharacterBossEntry[] = [],
  nowTimestamp: string = nowIso(),
  options: SchedulerMappingOptions = {}
): CharacterBossEntry[] {
  const result: CharacterBossEntry[] = []
  const seenKeys = new Set<string>()
  const now = new Date(nowTimestamp)

  // 인게임 스케줄러에 등록된 보스 우선 정렬 (list_order_no 기준)
  const registeredBosses = schedulerBosses
    .filter((boss) => isFlagTrue(boss.registration_flag))
    .sort((a, b) => (a.list_order_no ?? 0) - (b.list_order_no ?? 0))

  const confirmedKeys = new Set<string>()
  for (const boss of registeredBosses) {
    const key = isFlagTrue(boss.complete_flag) ? toSchedulerBossKey(boss) : null
    if (key) confirmedKeys.add(key)
  }
  const migratedInput = migrateCharacterBossEntries(inputBosses)
  const existingBosses = options.existingIsManual
    ? migratedInput.map((entry) => dropUnconfirmedClear(entry, confirmedKeys, now))
    : migratedInput

  const existingMap = new Map<string, CharacterBossEntry>()
  for (const entry of existingBosses) {
    existingMap.set(entry.bossKey, entry)
  }

  // 주간 초기화 후 인게임에 접속하지 않은 경우:
  // API의 registration_flag가 모두 'false'이거나 목록이 비어 registeredBosses가 0개가 될 수 있다.
  // 이 경우 기존 보스 목록이 있다면 전부 지우지 않고, "주간 초기화 후 미접속 상태"로 판단하여
  // 기존 보스 목록 구성을 그대로 유지한 채 주간/시즌 보스의 클리어 상태만 미처치(isCleared: false, clearState: 'pending')로 리셋한다.
  if (registeredBosses.length === 0 && existingBosses.length > 0) {
    return existingBosses.map((bossEntry) => carryOverExistingEntry(bossEntry, nowTimestamp))
  }

  // 초기화 후 캐릭터 정보가 아직 갱신되지 않은 경우(인게임 미접속, 접속 후 캐시샵 입장 전 등):
  // 그 주기의 보스 항목이 boss_contents에서 통째로 빠진다 — 주간 초기화 뒤엔 월간 보스(cycle: 'bossMonthly')만,
  // 일간 초기화 뒤엔 일간 보스('bossDaily')만 빠진다(2026-10-30: 접속한 캐릭터 일간 24·주간 56·월간 2, 나머지 주간 56·월간 2).
  // 빠진 주기의 보스는 등록이 사라지지 않게 기존 목록을 이어 쓰고, 온 주기의 보스만 API 기준으로 반영한다.
  const presentGroups = new Set(schedulerBosses.map((boss) => cycleGroupOf(boss.cycle)))
  for (const entry of existingBosses) {
    const template = BOSS_MAP.get(entry.bossKey)
    if (!template || presentGroups.has(resetGroupOf(template.resetType))) continue
    result.push(carryOverExistingEntry(entry, nowTimestamp))
    seenKeys.add(entry.bossKey)
  }

  for (const item of registeredBosses) {
    const key = toSchedulerBossKey(item)
    if (!key || seenKeys.has(key) || !BOSS_MAP.has(key)) continue
    seenKeys.add(key)

    const template = BOSS_MAP.get(key)!
    const existing = existingMap.get(key)
    const maxParty = getMaxPartySize(template.name, template.difficulty)
    const partySize = Math.max(1, Math.min(existing?.partySize ?? 1, maxParty))

    const apiCleared = isFlagTrue(item.complete_flag)
    const existingState = existing
      ? getEntryClearState(existing, template.resetType, now)
      : ('pending' as const)

    let clearState: CharacterBossEntry['clearState'] = 'pending'
    let clearedAt: string | null = null

    if (existingState !== 'pending') {
      // 앱에 이미 남은 이번 주기 처치(월간 잠금 포함)는 처치 시각 그대로 둔다. 자동 모드에서는 앞선 동기화에서
      // API가 확인한 기록이고 한 주기 안에서 인게임 처치가 취소되는 일은 없으므로, API가 미처치여도 유지한다.
      // 수동 → 자동 전환이면 API가 확인하지 않은 수동 처치는 위에서 이미 미처치로 되돌렸다
      clearState = existingState
      clearedAt = existing!.clearedAt
    } else if (apiCleared) {
      clearState = 'cleared'
      // 미처치인데 남아 있는 처치 시각은 지난 주기의 것이라 이어 쓰지 않는다
      clearedAt = nowTimestamp
    }
    const isCleared = clearState !== 'pending'

    let weeklyDailyClearedDates = existing?.weeklyDailyClearedDates
    if (template.resetType === 'daily') {
      // 이번 주 처치 날짜는 API가 미처치여도 지우지 않고, 오늘 처치면 오늘 날짜를 더한다
      const set = new Set(existing ? currentWeekDailyDates(existing, now) : [])
      if (apiCleared) set.add(toKstDateStr(now))
      weeklyDailyClearedDates = Array.from(set).sort()
    }

    result.push({
      bossKey: key,
      partySize,
      isCleared,
      clearedAt,
      pendingWeeklySnapshotClearedAt: existing?.pendingWeeklySnapshotClearedAt ?? null,
      weeklyDailyClearedDates,
      clearState,
      // 수동 잠금은 스케줄러 처치 여부와 별개로 사용자가 건 것이므로 유지한다
      manualLockMonth: existing?.manualLockMonth ?? null
    })
  }

  // 인게임 스케줄러에 등록되지 않은 보스(주중 등록 해제·난이도 변경, 수동 목록에만 있던 보스)라도
  // 이번 주기 처치 기록이 있으면 수익에서 빠지지 않게 남긴다. 주기가 지나 기록이 없어지면 다음 동기화 때 빠진다
  for (const entry of existingBosses) {
    if (seenKeys.has(entry.bossKey)) continue
    const template = BOSS_MAP.get(entry.bossKey)
    if (!template || !hasCurrentClear(entry, template.resetType, now)) continue
    seenKeys.add(entry.bossKey)
    result.push(
      template.resetType === 'daily'
        ? { ...entry, weeklyDailyClearedDates: currentWeekDailyDates(entry, now) }
        : entry
    )
  }

  return enforceSingleSeasonalEntry(result, now)
}
