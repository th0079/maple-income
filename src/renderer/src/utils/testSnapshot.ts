// 예전 버전 호환 전용: 가상 시간 백업을 localStorage에 두던 버전의 백업을 읽고 지운다 (새 백업은 Main이 만든다)
import type {
  AppSettings,
  BossPreset,
  Character,
  DropItem,
  DropRecord,
  LedgerEntry,
  ResetTimestamps,
  WeeklyIncomeRecord
} from '@shared/types'

export const TEST_SNAPSHOT_KEY = 'msi.testModeSnapshot.v1'
const TEST_SNAPSHOT_VERSION = 1

export interface TestModeSnapshot {
  version: number
  createdAt: string
  settings: AppSettings
  characters: Character[]
  resetTimestamps: ResetTimestamps
  dropItems: DropItem[]
  dropRecords: DropRecord[]
  incomeHistory: WeeklyIncomeRecord[]
  bossPresets: BossPreset[]
  ledgerEntries: LedgerEntry[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSnapshotSettings(value: unknown): value is AppSettings {
  if (!isRecord(value)) return false

  const {
    apiKey,
    goalAsset,
    currentAsset,
    cashPerHundredMillionWon,
    goalStartAsset,
    goalStartDate
  } = value

  const numberOrUndefined = (entry: unknown): boolean =>
    entry === undefined || (typeof entry === 'number' && Number.isFinite(entry))

  return (
    typeof apiKey === 'string' &&
    numberOrUndefined(goalAsset) &&
    numberOrUndefined(currentAsset) &&
    numberOrUndefined(cashPerHundredMillionWon) &&
    numberOrUndefined(goalStartAsset) &&
    (goalStartDate === undefined || typeof goalStartDate === 'string')
  )
}

function isResetTimestamps(value: unknown): value is ResetTimestamps {
  if (!isRecord(value)) return false
  return (
    typeof value.lastDailyReset === 'string' &&
    typeof value.lastWeeklyReset === 'string' &&
    typeof value.lastMonthlyReset === 'string'
  )
}

export function parseTestSnapshot(raw: string | null): TestModeSnapshot | null {
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isRecord(parsed)) return null

    const version = parsed.version
    const createdAt = parsed.createdAt
    const settings = parsed.settings
    const resetTimestamps = parsed.resetTimestamps
    const arrays = [
      parsed.characters,
      parsed.dropItems,
      parsed.dropRecords,
      parsed.incomeHistory,
      parsed.bossPresets,
      parsed.ledgerEntries
    ]

    if (version !== undefined && version !== TEST_SNAPSHOT_VERSION) return null
    if (typeof createdAt !== 'string') return null
    if (!isSnapshotSettings(settings)) return null
    if (!isResetTimestamps(resetTimestamps)) return null
    if (!arrays.every(Array.isArray)) return null

    return {
      version: typeof version === 'number' ? version : TEST_SNAPSHOT_VERSION,
      createdAt,
      settings,
      resetTimestamps,
      characters: parsed.characters as Character[],
      dropItems: parsed.dropItems as DropItem[],
      dropRecords: parsed.dropRecords as DropRecord[],
      incomeHistory: parsed.incomeHistory as WeeklyIncomeRecord[],
      bossPresets: parsed.bossPresets as BossPreset[],
      ledgerEntries: parsed.ledgerEntries as LedgerEntry[]
    }
  } catch {
    return null
  }
}

export function loadTestSnapshot(storage: Storage): TestModeSnapshot | null {
  return parseTestSnapshot(storage.getItem(TEST_SNAPSHOT_KEY))
}

export function removeTestSnapshot(storage: Storage): void {
  storage.removeItem(TEST_SNAPSHOT_KEY)
}
