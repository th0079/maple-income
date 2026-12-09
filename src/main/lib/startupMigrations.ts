import store from '../store'
import { migrateCharactersLegacyLocks, migratePresetsLegacyLocks } from '@shared/bossLock'
import { migrateLedgerEntries } from '@shared/ledgerMigration'
import {
  migrateCharactersSeasonBoss,
  migrateIncomeHistorySeasonBoss,
  migrateNotesDataSeasonBoss,
  migratePresetsSeasonBoss,
  migrateSeasonBossPricesSetting,
  migrateWeeklyRecordSeasonBoss
} from '@shared/seasonBossMigration'
import { writeAutoBackup } from './autoBackup'
import { removeManualLockIncome, removeManualLockIncomeFromHistory } from './historyMigrations'
import { createLogger } from './logger'

const logger = createLogger('startupMigrations')

interface PlannedWrite {
  label: string
  write: () => void
}

/**
 * 앱 시작 시(주간 초기화 스케줄러보다 먼저) 저장 데이터를 바로잡는다.
 * 같은 저장 키를 두 번 쓰며 서로 덮지 않도록, 키마다 마이그레이션을 순서대로 합성해 한 번만 쓴다.
 * 고칠 것을 먼저 모두 계산하고, 하나라도 있으면 자동 백업을 한 번 남긴 뒤 쓴다.
 * 고칠 것이 없으면 아무것도 쓰지 않으며, 보정이 실패해도 앱 시작은 막지 않는다.
 */
export function runStartupMigrations(): void {
  try {
    const writes = [
      ...planHistoryMigrations(),
      ...planCharacterAndPresetMigrations(),
      ...planNotesAndSettingsMigrations(),
      ...planLedgerCategoryMigration()
    ]
    if (writes.length === 0) return

    const backupPath = writeAutoBackup('migration')
    for (const { write } of writes) write()
    logger.info(
      `[startupMigrations] ${writes.map(({ label }) => label).join(', ')} / 백업: ${backupPath}`
    )
  } catch (error) {
    logger.error('[startupMigrations] failed:', error)
  }
}

/** 주간 결산 이력 및 대기 중 결산 보정 (수동 잠금 월간 수익 보정 + 예전 시즌 보스 키 변환) */
function planHistoryMigrations(): PlannedWrite[] {
  const writes: PlannedWrite[] = []
  const rawHistory = store.getIncomeHistory()
  const lockFixed = removeManualLockIncomeFromHistory(rawHistory)
  const seasonMigrated = migrateIncomeHistorySeasonBoss(lockFixed.history)
  if (seasonMigrated.history !== rawHistory) {
    const labels: string[] = []
    if (lockFixed.changedWeekKeys.length > 0) {
      labels.push(`수동 잠금 월간 수익 보정(${lockFixed.changedWeekKeys.join(', ')})`)
    }
    if (seasonMigrated.changedWeekKeys.length > 0) {
      labels.push(`시즌 보스 결산 기록 변환(${seasonMigrated.changedWeekKeys.join(', ')})`)
    }
    writes.push({
      label: labels.join(' + '),
      write: () => store.setIncomeHistory(seasonMigrated.history)
    })
  }

  const pending = store.getPendingWeeklyResetRecord()
  const fixedPending = pending
    ? migrateWeeklyRecordSeasonBoss(removeManualLockIncome(pending))
    : null
  if (fixedPending !== pending) {
    writes.push({
      label: '대기 중 결산 보정',
      write: () => store.setPendingWeeklyResetRecord(fixedPending)
    })
  }
  return writes
}

/** 캐릭터·보스 프리셋 마이그레이션 (월간 잠금 접미사 + 예전 시즌 보스 키·1인 고정) */
function planCharacterAndPresetMigrations(): PlannedWrite[] {
  const writes: PlannedWrite[] = []
  const characters = store.getCharacters()
  const lockMigratedCharacters = migrateCharactersLegacyLocks(characters)
  const finalCharacters = migrateCharactersSeasonBoss(lockMigratedCharacters)
  if (finalCharacters !== characters) {
    const labels: string[] = []
    if (lockMigratedCharacters !== characters) labels.push('캐릭터 월간 잠금 형식 변환')
    if (finalCharacters !== lockMigratedCharacters) labels.push('캐릭터 시즌 보스 변환')
    writes.push({
      label: labels.join(' + '),
      write: () => store.setCharacters(finalCharacters)
    })
  }

  const presets = store.getBossPresets()
  const lockMigratedPresets = migratePresetsLegacyLocks(presets)
  const finalPresets = migratePresetsSeasonBoss(lockMigratedPresets)
  if (finalPresets !== presets) {
    const labels: string[] = []
    if (lockMigratedPresets !== presets) labels.push('보스 프리셋 월간 잠금 형식 변환')
    if (finalPresets !== lockMigratedPresets) labels.push('보스 프리셋 시즌 보스 변환')
    writes.push({
      label: labels.join(' + '),
      write: () => store.setBossPresets(finalPresets)
    })
  }
  return writes
}

/** 노트 데이터(클리어 타임·보스 파티) 및 시즌 보스 가격 설정 변환 */
function planNotesAndSettingsMigrations(): PlannedWrite[] {
  const writes: PlannedWrite[] = []
  const notesData = store.getNotesData()
  const migratedNotes = migrateNotesDataSeasonBoss(notesData)
  if (migratedNotes !== notesData) {
    writes.push({
      label: '노트 시즌 보스 기록 변환',
      write: () => store.setNotesData(migratedNotes)
    })
  }

  const settings = store.getSettings()
  const migratedPrices = migrateSeasonBossPricesSetting(settings.seasonBossPrices)
  if (migratedPrices !== settings.seasonBossPrices) {
    writes.push({
      label: '시즌 보스 가격 설정 형식 변환',
      write: () => store.patchSettings({ seasonBossPrices: migratedPrices })
    })
  }
  return writes
}

/** 통합된 가계부 지출 카테고리('스킬코어 강화' → '솔 에르다 조각 구매' 등) 영구 마이그레이션 */
function planLedgerCategoryMigration(): PlannedWrite[] {
  const entries = store.getLedgerEntries()
  const { entries: migrated, migratedCount } = migrateLedgerEntries(entries)
  if (migratedCount === 0) return []
  return [
    {
      label: `가계부 카테고리 마이그레이션(${migratedCount}건)`,
      write: () => store.setLedgerEntries(migrated)
    }
  ]
}
