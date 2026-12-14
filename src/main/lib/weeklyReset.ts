import { v4 as uuidv4 } from 'uuid'
import type {
  BossTemplate,
  Character,
  CharacterBossEntry,
  DropItem,
  DropRecord,
  LedgerEntry,
  ResetTimestamps,
  WeeklyIncomeDropItem,
  WeeklyIncomeRecord
} from '@shared/types'
import {
  collectWeekClears,
  summarizeBossIncomes,
  type BossIncomeSummary
} from '@shared/crystalIncome'
import { WEEK_MS, getKstWeeklyStart, toWeekKey } from '@shared/kstTime'
import { mergeDistributions, receivedFromKey } from '@shared/dropDistributions'
import { isStorageIncomeExcluded } from '@shared/dropStorage'

type BossTemplateMap = Map<string, BossTemplate>

export interface WeeklySnapshotPayload {
  record: WeeklyIncomeRecord
  remainingDropRecords: DropRecord[]
  resetCharacters: Character[]
  nextResetTimestamps: ResetTimestamps
}

interface BuildWeeklySnapshotParams {
  weekKey: string
  nowIso: string
  characters: Character[]
  dropItems: DropItem[]
  dropRecords: DropRecord[]
  ledgerEntries: LedgerEntry[]
  timestamps: ResetTimestamps
  bossMap: BossTemplateMap
}

type WeeklyIncomeBossIncome = NonNullable<WeeklyIncomeRecord['bossIncomes']>[number]

function buildDropItemPriceMap(dropItems: DropItem[]): Map<string, number> {
  return new Map(dropItems.map((item) => [item.id, item.price]))
}

function buildDropItemNameMap(dropItems: DropItem[]): Map<string, string> {
  return new Map(dropItems.map((item) => [item.id, item.name]))
}

function resolveDropItemName(
  nameFromRecord: string | undefined,
  nameFromItem: string | undefined
): string {
  const normalizedRecordName = nameFromRecord?.trim()
  if (normalizedRecordName) return normalizedRecordName

  const normalizedItemName = nameFromItem?.trim()
  return normalizedItemName || '알 수 없음'
}

// 결산 합계 규칙은 Renderer의 월드별 보기도 같이 쓰므로 @shared/crystalIncome에 둔다
export { summarizeBossIncomes, type BossIncomeSummary } from '@shared/crystalIncome'

function buildCharacterIncomes(
  characters: Character[],
  weekKey: string,
  bossMap: BossTemplateMap
): BossIncomeSummary & { bossIncomes: WeeklyIncomeBossIncome[] } {
  const bossIncomes = collectWeekClears(characters, bossMap, weekKey)
  return { ...summarizeBossIncomes(bossIncomes), bossIncomes }
}

function calculateDropIncome(
  dropItems: DropItem[],
  dropRecords: DropRecord[],
  weekKey: string
): {
  dropIncome: number
  dropItems: WeeklyIncomeDropItem[]
  remainingDropRecords: DropRecord[]
} {
  const dropItemPriceMap = buildDropItemPriceMap(dropItems)
  const dropItemNameMap = buildDropItemNameMap(dropItems)
  const { startMs, endMs } = getWeekRangeMs(weekKey)
  let dropIncome = 0
  const remainingDropRecords: DropRecord[] = []
  const dropItemMap = new Map<string, WeeklyIncomeDropItem>()

  for (const record of dropRecords) {
    if (record.weekKey !== weekKey) {
      remainingDropRecords.push(record)
      continue
    }

    // 보관함 획득 기록(판매·사용 전, 또는 다음 주 이후에 판매)은 수익이 아니다 (판매하면 그 주의 판매 기록으로 들어온다)
    const price = isStorageIncomeExcluded(record.storage)
      ? 0
      : Math.floor(
          (record.snapshotPrice ?? dropItemPriceMap.get(record.dropItemId) ?? 0) /
            Math.max(1, record.partySize ?? 1)
        )
    dropIncome += price * record.quantity

    const partySize = Math.max(1, record.partySize ?? 1)
    const dropItemName = resolveDropItemName(
      record.dropItemName,
      dropItemNameMap.get(record.dropItemId)
    )
    const partySuffix = record.partyId ? `__${record.partyId}` : ''
    const splitSuffix = record.splitExcluded ? '__noSplit' : ''
    const receivedFrom = receivedFromKey(record.distributions)
    const receivedSuffix = receivedFrom ? `__from:${receivedFrom}` : ''
    const dropKey = `${record.dropItemId}__${record.characterId}__${partySize}__${record.storage ?? ''}${partySuffix}${splitSuffix}${receivedSuffix}`
    const previous: WeeklyIncomeDropItem = dropItemMap.get(dropKey) ?? {
      dropItemId: record.dropItemId,
      dropItemName,
      characterId: record.characterId,
      quantity: 0,
      totalPrice: 0,
      partySize,
      ...(record.salePrice !== undefined && { salePrice: record.salePrice }),
      ...(record.feeRate !== undefined && { feeRate: record.feeRate }),
      ...(record.partyId && { partyId: record.partyId }),
      ...(record.partyTitle && { partyTitle: record.partyTitle }),
      ...(record.splitExcluded && { splitExcluded: true }),
      ...(record.distributions?.length && { distributions: record.distributions }),
      memo: record.memo,
      usedMemo: record.usedMemo
    }
    // 결산 뒤에도 캘린더가 드롭한 날짜에 표시하도록 주차 안의 기록 시각을 남긴다.
    // 지난 주차로 뒤늦게 등록한 기록은 등록 시각이 주차 밖이라 남기지 않는다.
    const recordedMs = Date.parse(record.recordedAt)
    const recordedAt =
      recordedMs >= startMs &&
      recordedMs < endMs &&
      (!previous.recordedAt || recordedMs > Date.parse(previous.recordedAt))
        ? record.recordedAt
        : previous.recordedAt
    // 기록 당시 월드는 묶음의 첫 기록 값을 쓴다 (월드를 모르는 예전 기록이면 뒤 기록 값)
    const worldName = previous.worldName ?? record.worldName
    const salePrice = record.salePrice ?? previous.salePrice
    const feeRate = record.feeRate ?? previous.feeRate
    const partyId = previous.partyId ?? record.partyId
    const partyTitle = previous.partyTitle ?? record.partyTitle
    const splitExcluded = previous.splitExcluded || record.splitExcluded
    const distributions = mergeDistributions(previous.distributions, record.distributions)
    dropItemMap.set(dropKey, {
      dropItemId: record.dropItemId,
      dropItemName: previous.dropItemName || dropItemName,
      characterId: record.characterId,
      ...(worldName && { worldName }),
      quantity: previous.quantity + record.quantity,
      totalPrice: previous.totalPrice + price * record.quantity,
      ...(salePrice !== undefined && { salePrice }),
      ...(feeRate !== undefined && { feeRate }),
      partySize,
      ...(partyId && { partyId }),
      ...(partyTitle && { partyTitle }),
      ...(splitExcluded && { splitExcluded: true }),
      ...(distributions?.length && { distributions }),
      memo: previous.memo || record.memo,
      ...((previous.usedMemo || record.usedMemo) && {
        usedMemo: previous.usedMemo || record.usedMemo
      }),
      ...(recordedAt && { recordedAt }),
      ...(record.storage && { storage: record.storage }),
      ...(laterDate(previous.storageLinkedAt, record.storageLinkedAt) && {
        storageLinkedAt: laterDate(previous.storageLinkedAt, record.storageLinkedAt)
      })
    })
  }

  return { dropIncome, dropItems: Array.from(dropItemMap.values()), remainingDropRecords }
}

/** 둘 중 늦은 ISO 시각 (없으면 있는 쪽) */
function laterDate(left?: string, right?: string): string | undefined {
  if (!left) return right
  if (!right) return left
  return Date.parse(right) > Date.parse(left) ? right : left
}

function getWeekRangeMs(weekKey: string): { startMs: number; endMs: number } {
  const start = new Date(`${weekKey}T00:00:00+09:00`)
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000)
  return { startMs: start.getTime(), endMs: end.getTime() }
}

function calculateLedgerNet(ledgerEntries: LedgerEntry[], weekKey: string): number {
  const { startMs, endMs } = getWeekRangeMs(weekKey)
  return ledgerEntries.reduce((sum, entry) => {
    const entryTime = new Date(entry.date).getTime()
    if (entryTime < startMs || entryTime >= endMs) return sum
    return sum + (entry.type === 'income' ? entry.amount : -entry.amount)
  }, 0)
}

export function resetWeeklyBossStates(
  characters: Character[],
  bossMap: BossTemplateMap
): Character[] {
  return characters.map((character) => {
    const nextManualBackup = character.manualBossBackup
      ? {
          ...character.manualBossBackup,
          bosses: character.manualBossBackup.bosses.map((bossEntry: CharacterBossEntry) => {
            const template = bossMap.get(bossEntry.bossKey)
            if (!template || template.resetType === 'weekly' || template.resetType === 'seasonal') {
              return {
                ...bossEntry,
                isCleared: false,
                clearedAt: null,
                pendingWeeklySnapshotClearedAt: null,
                clearState: 'pending' as const
              }
            }
            return {
              ...bossEntry,
              pendingWeeklySnapshotClearedAt: null,
              weeklyDailyClearedDates: []
            }
          })
        }
      : character.manualBossBackup

    return {
      ...character,
      manualBossBackup: nextManualBackup,
      bosses: character.bosses.map((bossEntry: CharacterBossEntry) => {
        const template = bossMap.get(bossEntry.bossKey)
        if (!template) {
          return {
            ...bossEntry,
            pendingWeeklySnapshotClearedAt: null,
            weeklyDailyClearedDates: []
          }
        }
        if (template.resetType !== 'weekly' && template.resetType !== 'seasonal') {
          return {
            ...bossEntry,
            pendingWeeklySnapshotClearedAt: null,
            weeklyDailyClearedDates: []
          }
        }

        return {
          ...bossEntry,
          isCleared: false,
          clearedAt: null,
          pendingWeeklySnapshotClearedAt: null,
          clearState: 'pending'
        }
      })
    }
  })
}

/**
 * 보스·드롭·가계부 기록이 하나도 없는 주차인지 판정한다 (앱을 켜지 않은 주 등).
 * 빈 주차는 결산을 남기지 않는다. 가격이 0인 시즌 보스처럼 금액이 0이어도 처치 기록이 있으면 빈 주차가 아니다.
 */
/**
 * from~to 사이에 지난 주간 초기화마다 결산할 주차 키 (오래된 순).
 * 이미 초기화한 주(lastWeeklyReset이 속한 주 이전)는 뺀다. 초기화 뒤에는 처치 기록이 지워져 있어,
 * 같은 주를 다시 결산하면 처치가 빠진 결산으로 덮어쓰게 된다.
 */
export function getWeeksToSettle(from: Date, to: Date, lastWeeklyReset?: string | null): string[] {
  const toWeekStart = getKstWeeklyStart(to).getTime()
  let cursor = getKstWeeklyStart(from).getTime()
  const lastReset = lastWeeklyReset ? new Date(lastWeeklyReset) : null
  if (lastReset && !Number.isNaN(lastReset.getTime())) {
    cursor = Math.max(cursor, getKstWeeklyStart(lastReset).getTime())
  }
  const weekKeys: string[] = []
  for (; cursor < toWeekStart; cursor += WEEK_MS) weekKeys.push(toWeekKey(new Date(cursor)))
  return weekKeys
}

export function isEmptyWeeklyRecord(record: WeeklyIncomeRecord): boolean {
  return (
    record.crystalIncome === 0 &&
    record.dropIncome === 0 &&
    (record.ledgerNet ?? 0) === 0 &&
    (record.bossIncomes?.length ?? 0) === 0 &&
    (record.dropItems?.length ?? 0) === 0
  )
}

export function buildWeeklySnapshot({
  weekKey,
  nowIso,
  characters,
  dropItems,
  dropRecords,
  ledgerEntries,
  timestamps,
  bossMap
}: BuildWeeklySnapshotParams): WeeklySnapshotPayload {
  const {
    totalCrystalIncome,
    totalWeeklyBossIncome,
    totalMonthlyBossIncome,
    bossIncomes,
    characterIncomes
  } = buildCharacterIncomes(characters, weekKey, bossMap)
  const {
    dropIncome,
    dropItems: weeklyDropItems,
    remainingDropRecords
  } = calculateDropIncome(dropItems, dropRecords, weekKey)
  const ledgerNet = calculateLedgerNet(ledgerEntries, weekKey)

  return {
    record: {
      id: uuidv4(),
      weekKey,
      weekEnd: nowIso,
      crystalIncome: totalCrystalIncome,
      weeklyBossIncome: totalWeeklyBossIncome,
      monthlyBossIncome: totalMonthlyBossIncome,
      bossIncomes,
      dropIncome,
      dropItems: weeklyDropItems,
      ledgerNet,
      characterIncomes
    },
    remainingDropRecords,
    resetCharacters: resetWeeklyBossStates(characters, bossMap),
    nextResetTimestamps: {
      ...timestamps,
      lastWeeklyReset: nowIso
    }
  }
}
