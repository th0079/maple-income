import type {
  BossTemplate,
  Character,
  Difficulty,
  DropItem,
  DropRecord,
  LedgerEntry,
  WeeklyIncomeRecord
} from '@shared/types'
import { WEEK_MS, getWeekKeyFromIso } from '@shared/kstTime'
import { collectWeekClears, crystalWorldKey, type CrystalShareFilter } from '@shared/crystalIncome'
import { getBossRegistryEntry } from '../registries/boss'
import { migrateSeasonBossKey } from '@shared/seasonBossMigration'
import { getNow as getNowForCalendar, getVirtualNowIso } from './resetTracker'
import { getDropImage } from './dropItemImage'
import type { DropStorageKind } from '@shared/types'

const KST_OFFSET_MS = 9 * 60 * 60 * 1000

export interface CalendarBossActivity {
  type: 'boss'
  id: string
  characterId: string
  characterName: string
  characterAvatarUrl?: string | null
  characterClass?: string | null
  /** 기록 당시 캐릭터 월드 (없으면 캐릭터의 지금 월드) */
  characterWorldName?: string | null
  bossKey: string
  bossName: string
  difficulty: Difficulty
  partySize: number
  income: number
  clearedAt: string // ISO string
  kstDate: string // YYYY-MM-DD
  kstTime: string // HH:mm
  source: 'current' | 'history'
}

export interface CalendarDropActivity {
  type: 'drop'
  id: string
  characterId: string
  characterName: string
  characterAvatarUrl?: string | null
  characterClass?: string | null
  /** 기록 당시 캐릭터 월드 (없으면 캐릭터의 지금 월드) */
  characterWorldName?: string | null
  dropItemId: string
  dropItemName: string
  iconUrl?: string
  quantity: number
  unitPrice: number
  totalPrice: number
  partySize?: number
  memo?: string
  /** 보관함 기록 구분 (수익 0인 보관 기록은 금액 대신 상태를 보여 준다) */
  storage?: DropStorageKind
  recordedAt: string // ISO string
  kstDate: string // YYYY-MM-DD
  kstTime: string // HH:mm
}

export interface CalendarLedgerActivity {
  type: 'ledger'
  id: string
  characterId?: string
  characterName?: string
  characterAvatarUrl?: string | null
  characterClass?: string | null
  /** 기록 당시 캐릭터 월드 (없으면 캐릭터의 지금 월드) */
  characterWorldName?: string | null
  ledgerType: 'income' | 'expense'
  category: string
  amount: number
  description?: string
  date: string // ISO string
  kstDate: string // YYYY-MM-DD
  kstTime: string // HH:mm
}

export type CalendarActivityItem =
  | CalendarBossActivity
  | CalendarDropActivity
  | CalendarLedgerActivity

export interface DayCharacterSummary {
  id: string
  name: string
  avatarUrl?: string | null
  bossCount: number
  dropCount: number
  ledgerCount: number
}

export interface DayActivitySummary {
  dateKey: string // YYYY-MM-DD (KST)
  year: number
  month: number // 1-12
  day: number // 1-31
  dayOfWeek: number // 0 (Sun) ~ 6 (Sat)
  isCurrentMonth: boolean
  isToday: boolean
  items: CalendarActivityItem[]
  activeCharacters: DayCharacterSummary[]
  bossCount: number
  dropCount: number
  ledgerCount: number
  bossIncome: number
  dropIncome: number
  ledgerIncome: number // 수입(+) - 지출(-)
  totalIncome: number // bossIncome + dropIncome + ledgerIncome
}

export interface MonthActivityStats {
  totalBossCount: number
  totalDropCount: number
  totalLedgerCount: number
  totalBossIncome: number
  totalDropIncome: number
  totalLedgerNet: number
  totalIncome: number
  activeDaysCount: number
  characterCount: number
}

export interface BuildCalendarParams {
  year: number
  month: number // 1-12
  characters: Character[]
  /**
   * 기록의 캐릭터 이름·아바타를 찾을 캐릭터 (없으면 characters). 월드 보기에서는 characters가 한 월드로 줄지만,
   * 다른 월드로 리프한 캐릭터의 예전 기록도 이름이 나오도록 모든 캐릭터를 넘긴다
   */
  lookupCharacters?: Character[]
  /** 월드 보기에 드는 이번 주 처치 (useWorldScope의 includeShare, 없으면 characters의 모든 처치) */
  includeShare?: CrystalShareFilter
  incomeHistory: WeeklyIncomeRecord[]
  dropRecords: DropRecord[]
  dropItems: DropItem[]
  ledgerEntries: LedgerEntry[]
  selectedCharacterId?: string
  activityType?: 'all' | 'boss' | 'drop' | 'ledger'
  /** 시즌 보스 가격을 반영한 보스 맵 (useBossMap) */
  bossMap: Map<string, BossTemplate>
}

/**
 * ISO 문자열 또는 Date 객체를 KST 기준 YYYY-MM-DD 로 변환
 */
export function toKstDateString(isoOrDate: string | Date): string {
  const rawIso = typeof isoOrDate === 'string' ? isoOrDate.split('#')[0] : isoOrDate.toISOString()
  const d = new Date(rawIso)
  if (Number.isNaN(d.getTime())) return ''
  const kst = new Date(d.getTime() + KST_OFFSET_MS)
  const y = kst.getUTCFullYear()
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0')
  const day = String(kst.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * ISO 문자열을 KST 기준 시:분 (HH:mm) 으로 변환
 */
export function toKstTimeString(isoOrDate: string | Date): string {
  const rawIso = typeof isoOrDate === 'string' ? isoOrDate.split('#')[0] : isoOrDate.toISOString()
  const d = new Date(rawIso)
  if (Number.isNaN(d.getTime())) return '00:00'
  const kst = new Date(d.getTime() + KST_OFFSET_MS)
  const hh = String(kst.getUTCHours()).padStart(2, '0')
  const mm = String(kst.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

/**
 * 드롭을 표시할 시각을 그 드롭이 속한 주차(목 00:00 ~ 다음 목 00:00 KST) 안으로 맞춘다.
 * 결산 시각(weekEnd)이나 지난 주차에 뒤늦게 등록한 시각은 다음 주에 속하므로 주차 마지막 순간으로 당긴다.
 */
export function clampDropIsoToWeek(iso: string, weekKey: string | undefined): string {
  const cleanIso = iso.split('#')[0]
  const weekStartMs = weekKey ? Date.parse(`${weekKey}T00:00:00+09:00`) : NaN
  if (Number.isNaN(weekStartMs)) return cleanIso
  const weekEndMs = weekStartMs + WEEK_MS
  const timeMs = Date.parse(cleanIso)
  if (timeMs >= weekStartMs && timeMs < weekEndMs) return cleanIso
  return new Date(timeMs < weekStartMs ? weekStartMs : weekEndMs - 1).toISOString()
}

/**
 * 현재 KST 기준 날짜 정보 가져오기 (가상 시간 반영)
 */
export function getNowKstInfo(): { year: number; month: number; dateStr: string } {
  const nowIso = getVirtualNowIso() ?? new Date().toISOString()
  const d = new Date(nowIso)
  const kst = new Date(d.getTime() + KST_OFFSET_MS)
  const year = kst.getUTCFullYear()
  const month = kst.getUTCMonth() + 1
  const day = String(kst.getUTCDate()).padStart(2, '0')
  return {
    year,
    month,
    dateStr: `${year}-${String(month).padStart(2, '0')}-${day}`
  }
}

/**
 * 모든 보스, 드롭, 가계부 활동을 수집하여 KST 날짜별로 그룹화 및 통계 계산
 */
export function buildCalendarActivity(params: BuildCalendarParams): {
  days: DayActivitySummary[]
  stats: MonthActivityStats
  allActivities: CalendarActivityItem[]
} {
  const {
    year,
    month,
    characters,
    incomeHistory,
    dropRecords,
    dropItems,
    ledgerEntries,
    selectedCharacterId = 'all',
    activityType = 'all'
  } = params

  const charMap = new Map<string, Character>(
    (params.lookupCharacters ?? characters).map((c) => [c.id, c])
  )
  const dropItemMap = new Map<string, DropItem>(dropItems.map((i) => [i.id, i]))

  const rawActivities: CalendarActivityItem[] = []
  const seenBossKeys = new Set<string>()

  // 1. 이번 주 보스 처치 — 대시보드 실현 수익과 같은 기준(@shared/crystalIncome collectWeekClears)으로 모은다.
  //    일간 초기화로 clearedAt이 비워진 앞선 날 일간 처치와, 결산용으로 옮겨 둔 처치(pendingWeeklySnapshotClearedAt)도 들어간다
  const currentWeekKey = getWeekKeyFromIso(getNowForCalendar().toISOString())
  const { includeShare } = params
  const currentClears = includeShare
    ? collectWeekClears(params.lookupCharacters ?? characters, params.bossMap, currentWeekKey, {
        includeClear: (clear) => includeShare(clear.characterId, crystalWorldKey(clear.worldName))
      })
    : collectWeekClears(characters, params.bossMap, currentWeekKey)
  for (const clear of currentClears) {
    const char = charMap.get(clear.characterId)
    const entry = char?.bosses.find((candidate) => candidate.bossKey === clear.bossKey)
    // 일간 보스는 날짜만 남는다 — 그날 체크한 시각(clearedAt)이 있으면 그 시각을 쓴다
    let cleanIso = clear.clearedAt.split('#')[0]
    if (clear.resetType === 'daily' && entry?.clearedAt) {
      const actual = entry.clearedAt.split('#')[0]
      if (toKstDateString(actual) === toKstDateString(cleanIso)) cleanIso = actual
    }
    const kstDate = toKstDateString(cleanIso)
    if (!kstDate) continue

    const dedupKey = `${clear.characterId}__${clear.bossKey}__${cleanIso}`
    if (seenBossKeys.has(dedupKey)) continue
    seenBossKeys.add(dedupKey)

    const template = getBossRegistryEntry(clear.bossKey, params.bossMap)
    rawActivities.push({
      type: 'boss',
      id: `curr_boss_${dedupKey}`,
      characterId: clear.characterId,
      characterName: char?.name ?? clear.characterName,
      characterAvatarUrl: char?.avatarUrl,
      characterClass: char?.className,
      characterWorldName: clear.worldName ?? char?.worldName,
      bossKey: clear.bossKey,
      bossName: template?.name ?? clear.bossKey.split('__')[0],
      difficulty: (template?.difficulty ?? clear.bossKey.split('__')[1] ?? '노멀') as Difficulty,
      partySize: clear.partySize || 1,
      income: clear.income,
      clearedAt: cleanIso,
      kstDate,
      kstTime: toKstTimeString(cleanIso),
      source: 'current'
    })
  }

  // 2. 과거 주간 기록(incomeHistory)의 보스 클리어 수집
  for (const record of incomeHistory || []) {
    for (const b of record.bossIncomes || []) {
      if (b.clearedAt) {
        const cleanIso = b.clearedAt.split('#')[0]
        const kstDate = toKstDateString(cleanIso)
        if (!kstDate) continue

        const normalizedBossKey = migrateSeasonBossKey(b.bossKey)
        const dedupKey = `${b.characterId}__${normalizedBossKey}__${cleanIso}`
        if (seenBossKeys.has(dedupKey)) continue
        seenBossKeys.add(dedupKey)

        const template = getBossRegistryEntry(normalizedBossKey, params.bossMap)
        const charInfo = charMap.get(b.characterId)

        let partySize = b.partySize
        if (!partySize || partySize <= 0) {
          if (template && template.price > 0 && b.income > 0) {
            const inferred = Math.round(template.price / b.income)
            if (
              inferred >= 1 &&
              inferred <= 6 &&
              Math.abs(Math.floor(template.price / inferred) - b.income) < 100
            ) {
              partySize = inferred
            }
          }
        }
        if (!partySize || partySize <= 0) {
          const charBoss = charInfo?.bosses.find((entry) => entry.bossKey === normalizedBossKey)
          partySize = charBoss?.partySize ?? 1
        }

        rawActivities.push({
          type: 'boss',
          id: `hist_boss_${dedupKey}`,
          characterId: b.characterId,
          characterName: b.characterName || charInfo?.name || '알 수 없는 캐릭터',
          characterAvatarUrl: charInfo?.avatarUrl,
          characterClass: charInfo?.className,
          characterWorldName: b.worldName ?? charInfo?.worldName,
          bossKey: normalizedBossKey,
          bossName: template?.name ?? normalizedBossKey.split('__')[0],
          difficulty: (template?.difficulty ??
            normalizedBossKey.split('__')[1] ??
            '노멀') as Difficulty,
          partySize: Math.max(1, partySize),
          income: b.income || 0,
          clearedAt: cleanIso,
          kstDate,
          kstTime: toKstTimeString(cleanIso),
          source: 'history'
        })
      }
    }
  }

  // 3. 드롭 아이템 등록 기록 수집 (실시간 등록 드롭: 각각 개별 항목으로 분리)
  const seenDropKeys = new Set<string>()

  for (const drop of dropRecords || []) {
    const rawDate =
      drop.recordedAt ||
      (drop.weekKey ? `${drop.weekKey}T00:00:00+09:00` : '') ||
      getVirtualNowIso()
    const cleanIso = clampDropIsoToWeek(rawDate || '', drop.weekKey)
    const kstDate = toKstDateString(cleanIso)
    if (!kstDate) continue

    const dedupKey = `live_drop_${drop.id || `${drop.characterId}_${drop.dropItemId}_${cleanIso}`}`
    if (seenDropKeys.has(dedupKey)) continue
    seenDropKeys.add(dedupKey)

    const itemDef = dropItemMap.get(drop.dropItemId)
    const charInfo = charMap.get(drop.characterId)
    const unitPrice = drop.snapshotPrice ?? itemDef?.price ?? 0
    const singlePrice = Math.floor(unitPrice / Math.max(1, drop.partySize || 1))
    const dropItemName = drop.dropItemName || itemDef?.name || '알 수 없는 아이템'
    const iconUrl =
      itemDef?.iconUrl || getDropImage(dropItemName) || getDropImage(drop.dropItemId) || undefined

    const qty = Math.max(1, drop.quantity || 1)
    for (let i = 0; i < qty; i++) {
      rawActivities.push({
        type: 'drop',
        id: `${dedupKey}_${i}`,
        characterId: drop.characterId,
        characterName: charInfo?.name || '알 수 없는 캐릭터',
        characterAvatarUrl: charInfo?.avatarUrl,
        characterClass: charInfo?.className,
        characterWorldName: drop.worldName ?? charInfo?.worldName,
        dropItemId: drop.dropItemId,
        dropItemName,
        iconUrl,
        quantity: 1,
        unitPrice,
        totalPrice: singlePrice,
        partySize: drop.partySize || 1,
        memo: drop.memo,
        ...(drop.storage && { storage: drop.storage }),
        recordedAt: cleanIso,
        kstDate,
        kstTime: toKstTimeString(cleanIso)
      })
    }
  }

  // 3-1. 과거 주간 결산 기록(incomeHistory)의 드롭 아이템 수집 (각각 개별 항목으로 분리)
  for (const histRecord of incomeHistory || []) {
    for (const [dropIndex, drop] of (histRecord.dropItems || []).entries()) {
      const charInfo = charMap.get(drop.characterId)
      const itemDef = dropItemMap.get(drop.dropItemId)
      const dropItemName = drop.dropItemName || itemDef?.name || '알 수 없는 아이템'
      const iconUrl =
        itemDef?.iconUrl || getDropImage(dropItemName) || getDropImage(drop.dropItemId) || undefined

      // weekEnd는 결산(초기화) 시각이라 다음 주 첫날이 된다. 드롭 시각을 우선하고 주차 안으로 맞춘다
      const rawDate =
        drop.recordedAt ||
        histRecord.weekEnd ||
        (histRecord.weekKey ? `${histRecord.weekKey}T00:00:00+09:00` : '') ||
        getVirtualNowIso()
      const cleanIso = clampDropIsoToWeek(rawDate || '', histRecord.weekKey)
      const kstDate = toKstDateString(cleanIso)
      if (!kstDate) continue

      // 결산은 같은 캐릭터·아이템이라도 보관함 구분이 다르면 따로 묶는다 — 결산 안 순번을 넣어 id(React key)가 겹치지 않게
      const dedupKey = `hist_drop_${histRecord.weekKey}_${dropIndex}_${drop.characterId}_${drop.dropItemId}`
      const qty = Math.max(1, drop.quantity || 1)
      const singlePrice = Math.floor(drop.totalPrice / qty)

      for (let i = 0; i < qty; i++) {
        rawActivities.push({
          type: 'drop',
          id: `${dedupKey}_${i}`,
          characterId: drop.characterId,
          characterName: charInfo?.name || '알 수 없는 캐릭터',
          characterAvatarUrl: charInfo?.avatarUrl,
          characterClass: charInfo?.className,
          characterWorldName: drop.worldName ?? charInfo?.worldName,
          dropItemId: drop.dropItemId,
          dropItemName,
          iconUrl,
          quantity: 1,
          unitPrice: singlePrice,
          totalPrice: singlePrice,
          partySize: drop.partySize || 1,
          memo: drop.memo,
          ...(drop.storage && { storage: drop.storage }),
          recordedAt: cleanIso,
          kstDate,
          kstTime: toKstTimeString(cleanIso)
        })
      }
    }
  }

  // 4. 가계부 기록 수집
  for (const entry of ledgerEntries || []) {
    const cleanIso = (entry.date || '').split('#')[0]
    const kstDate = toKstDateString(cleanIso)
    if (!kstDate) continue

    const charInfo = entry.characterId ? charMap.get(entry.characterId) : undefined
    rawActivities.push({
      type: 'ledger',
      id: `ledger_${entry.id}`,
      characterId: entry.characterId,
      characterName: charInfo?.name ?? '공통/계정',
      characterAvatarUrl: charInfo?.avatarUrl,
      characterClass: charInfo?.className,
      characterWorldName: entry.worldName ?? charInfo?.worldName,
      ledgerType: entry.type,
      category: entry.category,
      amount: entry.amount,
      description: entry.description,
      date: cleanIso,
      kstDate,
      kstTime: toKstTimeString(cleanIso)
    })
  }

  // 5. 필터 적용
  const filteredActivities = rawActivities.filter((act) => {
    if (selectedCharacterId !== 'all') {
      if (act.type === 'ledger') {
        // 가계부 내역 중 특정 캐릭터가 지정되지 않은 계정 공통 항목은 캐릭터 필터 시 제외하거나 매칭
        if (act.characterId !== selectedCharacterId) return false
      } else if (act.characterId !== selectedCharacterId) {
        return false
      }
    }
    if (activityType === 'boss' && act.type !== 'boss') return false
    if (activityType === 'drop' && act.type !== 'drop') return false
    if (activityType === 'ledger' && act.type !== 'ledger') return false
    return true
  })

  // 날짜별 그룹핑 Map 생성
  const activityByDate = new Map<string, CalendarActivityItem[]>()
  for (const item of filteredActivities) {
    const arr = activityByDate.get(item.kstDate) || []
    arr.push(item)
    activityByDate.set(item.kstDate, arr)
  }

  // 각 날짜 내 아이템 시간순(오름차순) 정렬
  for (const items of activityByDate.values()) {
    items.sort((a, b) => {
      const timeA =
        (a.type === 'boss' ? a.clearedAt : a.type === 'drop' ? a.recordedAt : a.date) || ''
      const timeB =
        (b.type === 'boss' ? b.clearedAt : b.type === 'drop' ? b.recordedAt : b.date) || ''
      return timeA.localeCompare(timeB)
    })
  }

  // 6. 달력 그리드 생성 (일~토 7열)
  const days: DayActivitySummary[] = []
  const todayKst = getNowKstInfo().dateStr

  // 해당 월 1일 및 마지막 날짜 (KST 기준)
  const firstDate = new Date(Date.UTC(year, month - 1, 1))
  const lastDate = new Date(Date.UTC(year, month, 0))
  const daysInMonth = lastDate.getUTCDate()
  const startDayOfWeek = firstDate.getUTCDay() // 0: Sun, 6: Sat

  // 이전 달의 패딩 날짜들
  const prevMonthLastDate = new Date(Date.UTC(year, month - 1, 0)).getUTCDate()
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const d = prevMonthLastDate - i
    const prevYear = month === 1 ? year - 1 : year
    const prevMonth = month === 1 ? 12 : month - 1
    const dateKey = `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const dayOfWeek = (startDayOfWeek - 1 - i + 7) % 7

    const items = activityByDate.get(dateKey) || []
    days.push(
      createDaySummary(
        dateKey,
        prevYear,
        prevMonth,
        d,
        dayOfWeek,
        false,
        dateKey === todayKst,
        items,
        charMap
      )
    )
  }

  // 현재 월의 날짜들
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const dayOfWeek = (startDayOfWeek + d - 1) % 7
    const items = activityByDate.get(dateKey) || []
    days.push(
      createDaySummary(
        dateKey,
        year,
        month,
        d,
        dayOfWeek,
        true,
        dateKey === todayKst,
        items,
        charMap
      )
    )
  }

  // 다음 달의 패딩 날짜들 (총 셀 수를 7의 배수, 최대 35/42개로 맞춤)
  const remainingCells = (7 - (days.length % 7)) % 7
  for (let d = 1; d <= remainingCells; d++) {
    const nextYear = month === 12 ? year + 1 : year
    const nextMonth = month === 12 ? 1 : month + 1
    const dateKey = `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const dayOfWeek = days.length % 7
    const items = activityByDate.get(dateKey) || []
    days.push(
      createDaySummary(
        dateKey,
        nextYear,
        nextMonth,
        d,
        dayOfWeek,
        false,
        dateKey === todayKst,
        items,
        charMap
      )
    )
  }

  // 7. 당월 통계 집계 (isCurrentMonth === true 인 날짜 대상)
  let totalBossCount = 0
  let totalDropCount = 0
  let totalLedgerCount = 0
  let totalBossIncome = 0
  let totalDropIncome = 0
  let totalLedgerNet = 0
  let activeDaysCount = 0
  const activeCharIds = new Set<string>()

  for (const day of days) {
    if (day.isCurrentMonth) {
      totalBossCount += day.bossCount
      totalDropCount += day.dropCount
      totalLedgerCount += day.ledgerCount
      totalBossIncome += day.bossIncome
      totalDropIncome += day.dropIncome
      totalLedgerNet += day.ledgerIncome
      if (day.items.length > 0) {
        activeDaysCount++
        day.activeCharacters.forEach((c) => activeCharIds.add(c.id))
      }
    }
  }

  return {
    days,
    stats: {
      totalBossCount,
      totalDropCount,
      totalLedgerCount,
      totalBossIncome,
      totalDropIncome,
      totalLedgerNet,
      totalIncome: totalBossIncome + totalDropIncome + totalLedgerNet,
      activeDaysCount,
      characterCount: activeCharIds.size
    },
    allActivities: filteredActivities
  }
}

function createDaySummary(
  dateKey: string,
  year: number,
  month: number,
  day: number,
  dayOfWeek: number,
  isCurrentMonth: boolean,
  isToday: boolean,
  items: CalendarActivityItem[],
  charMap: Map<string, Character>
): DayActivitySummary {
  let bossCount = 0
  let dropCount = 0
  let ledgerCount = 0
  let bossIncome = 0
  let dropIncome = 0
  let ledgerIncome = 0

  const charActivityMap = new Map<
    string,
    {
      id: string
      name: string
      avatarUrl?: string | null
      bossCount: number
      dropCount: number
      ledgerCount: number
    }
  >()

  for (const item of items) {
    const charId = item.characterId || 'common'
    const charInfo = item.characterId ? charMap.get(item.characterId) : undefined
    const existing = charActivityMap.get(charId) || {
      id: charId,
      name: charInfo?.name || item.characterName || '공통',
      avatarUrl: charInfo?.avatarUrl || item.characterAvatarUrl,
      bossCount: 0,
      dropCount: 0,
      ledgerCount: 0
    }

    if (item.type === 'boss') {
      bossCount++
      bossIncome += item.income
      existing.bossCount++
    } else if (item.type === 'drop') {
      dropCount++
      dropIncome += item.totalPrice
      existing.dropCount++
    } else {
      ledgerCount++
      const net = item.ledgerType === 'income' ? item.amount : -item.amount
      ledgerIncome += net
      existing.ledgerCount++
    }

    charActivityMap.set(charId, existing)
  }

  return {
    dateKey,
    year,
    month,
    day,
    dayOfWeek,
    isCurrentMonth,
    isToday,
    items,
    activeCharacters: Array.from(charActivityMap.values()),
    bossCount,
    dropCount,
    ledgerCount,
    bossIncome,
    dropIncome,
    ledgerIncome,
    totalIncome: bossIncome + dropIncome + ledgerIncome
  }
}
