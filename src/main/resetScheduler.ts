/**
 * resetScheduler.ts
 *
 * Main process scheduler for weekly reset snapshots.
 */

import { app, BrowserWindow } from 'electron'
import store from './store'
import type {
  Character,
  DropItem,
  DropRecord,
  LedgerEntry,
  ResetTimestamps,
  WeeklyIncomeRecord
} from '@shared/types'
import { buildBossMap } from '@shared/bossRegistry'
import { buildWeeklySnapshot, getWeeksToSettle, isEmptyWeeklyRecord } from './lib/weeklyReset'
import { getKstWeeklyStart, hasWeeklyResetPassed } from '@shared/kstTime'
import { createLogger } from './lib/logger'
import { runAutoBackup } from './lib/autoBackup'
import { handleTrusted } from './ipc/trustedIpc'
import { assertDevOnly } from './lib/devOnly'
import {
  ensureRealDataBackup,
  getNow,
  getVirtualNowIso,
  loadPersistedVirtualTime,
  restoreRealDataBackup,
  setVirtualNow
} from './lib/virtualTime'

const logger = createLogger('resetScheduler')

interface WeeklySnapshotState {
  characters: Character[]
  dropItems: DropItem[]
  dropRecords: DropRecord[]
  ledgerEntries: LedgerEntry[]
  timestamps: ResetTimestamps
  existingHistory: WeeklyIncomeRecord[]
  nowIso: string
}

function readWeeklySnapshotState(): WeeklySnapshotState {
  const nowIso = getNow().toISOString()
  return {
    characters: store.getCharacters(),
    dropItems: store.getDropItems(),
    dropRecords: store.getDropRecords(),
    ledgerEntries: store.getLedgerEntries(),
    existingHistory: store.getIncomeHistory(),
    timestamps: store.getResetTimestamps() ?? {
      lastDailyReset: nowIso,
      lastWeeklyReset: nowIso,
      lastMonthlyReset: nowIso
    },
    nowIso
  }
}

function persistWeeklySnapshot(
  existingHistory: WeeklyIncomeRecord[],
  snapshot: ReturnType<typeof buildWeeklySnapshot>,
  keepRecord: boolean
): void {
  store.persistWeeklySnapshot({
    existingHistory,
    snapshotRecord: keepRecord ? snapshot.record : null,
    remainingDropRecords: snapshot.remainingDropRecords,
    resetCharacters: snapshot.resetCharacters,
    nextResetTimestamps: snapshot.nextResetTimestamps
  })
}

/** 초기화 결과를 모든 창에 알린다. record가 null이면 화면은 다시 불러오기만 하고 팝업은 띄우지 않는다 */
function broadcastWeeklyReset(record: WeeklyIncomeRecord | null): void {
  const windows = BrowserWindow.getAllWindows()
  for (const window of windows) {
    if (!window.isDestroyed()) {
      window.webContents.send('weekly-reset-applied', record)
    }
  }
}

/** 한 주차를 결산하고 초기화한다. 남긴 결산을 돌려주고, 빈 주차라 남기지 않았으면 null */
async function saveWeeklySnapshot(prevWeekKey: string): Promise<WeeklyIncomeRecord | null> {
  logger.info(`[resetScheduler] Saving snapshot for week: ${prevWeekKey}`)

  const state = readWeeklySnapshotState()
  const settings = store.getSettings()
  const alreadyExists = state.existingHistory.some((record) => record.weekKey === prevWeekKey)
  if (alreadyExists) {
    logger.info(
      `[resetScheduler] Snapshot for ${prevWeekKey} already exists, upserting with latest state`
    )
  }

  const snapshot = buildWeeklySnapshot({
    weekKey: prevWeekKey,
    nowIso: state.nowIso,
    characters: state.characters,
    dropItems: state.dropItems,
    dropRecords: state.dropRecords,
    ledgerEntries: state.ledgerEntries,
    timestamps: state.timestamps,
    // 시즌 보스 가격은 설정값을 반영한 맵으로 넘긴다 (공용 BOSS_MAP은 바꾸지 않는다)
    bossMap: buildBossMap(settings.seasonBossPrices, settings.bossPriceOverrides)
  })

  // 빈 주차는 결산을 남기지 않고 초기화만 반영한다 (앱을 몇 주 켜지 않았을 때 빈 결산이 쌓이지 않게)
  const keepRecord = !isEmptyWeeklyRecord(snapshot.record)
  persistWeeklySnapshot(state.existingHistory, snapshot, keepRecord)

  if (!keepRecord) {
    logger.info(
      `[resetScheduler] Week ${prevWeekKey} had no records, reset applied without snapshot`
    )
    return null
  }

  logger.info(
    `[resetScheduler] Snapshot saved -> crystal: ${snapshot.record.crystalIncome}, drop: ${snapshot.record.dropIncome}, ledger: ${snapshot.record.ledgerNet ?? 0}`
  )

  return snapshot.record
}

/**
 * from~to 사이에 지난 주간 초기화를 모두 처리한다.
 * 여러 주를 한꺼번에 처리해도 창에는 끝난 뒤 한 번만 알리고, 결산 팝업에는 가장 최근의 빈 주차가 아닌 결산을 보낸다
 * (첫 주 이후는 캐릭터가 이미 초기화돼 빈 주차가 된다). 앱 시작 직후처럼 창이 없으면 알림은 아무 데도 가지 않고,
 * 화면은 저장된 pendingWeeklyResetRecord로 팝업을 띄운다.
 */
let settlementQueue: Promise<unknown> = Promise.resolve()

/**
 * 30초 확인·앱 시작·캐릭터 저장 직전 결산이 같은 주를 동시에 결산하지 않게 차례로 돌린다
 * (앞의 결산이 lastWeeklyReset을 옮기면 뒤의 결산은 할 일이 없어 그냥 끝난다)
 */
function processWeeklyBoundaryCrossings(from: Date, to: Date): Promise<boolean> {
  const run = settlementQueue.catch(() => undefined).then(() => settleWeeklyBoundaries(from, to))
  settlementQueue = run
  return run
}

async function settleWeeklyBoundaries(from: Date, to: Date): Promise<boolean> {
  // 이미 초기화한 주는 다시 결산하지 않는다 (가상 시간 이동처럼 여러 경로가 같은 경계를 처리해도 한 번만)
  const weekKeys = getWeeksToSettle(from, to, store.getResetTimestamps()?.lastWeeklyReset)
  if (weekKeys.length === 0) return false

  // 결산·초기화로 데이터가 크게 바뀌기 직전 상태를 남긴다
  runAutoBackup('weekly')
  let latestRecord: WeeklyIncomeRecord | null = null
  for (const weekKey of weekKeys) {
    latestRecord = (await saveWeeklySnapshot(weekKey)) ?? latestRecord
  }

  broadcastWeeklyReset(latestRecord)
  return true
}

/** 마지막 주간 초기화 이후 지난 초기화를 모두 처리한다 (앱 시작·계정 전환·가상 시간 변경) */
export async function checkMissedResets(): Promise<void> {
  const timestamps: ResetTimestamps | undefined = store.getResetTimestamps()
  if (!timestamps) return

  const lastWeekly = new Date(timestamps.lastWeeklyReset)
  const now = getNow()
  if (!hasWeeklyResetPassed(lastWeekly, now)) return

  await processWeeklyBoundaryCrossings(lastWeekly, now)
}

let lastCheckedWeekStart = getKstWeeklyStart(getNow()).getTime()

async function tickCheck(): Promise<void> {
  const now = getNow()
  const currentWeekStart = getKstWeeklyStart(now).getTime()

  if (currentWeekStart > lastCheckedWeekStart) {
    await processWeeklyBoundaryCrossings(new Date(lastCheckedWeekStart), now)
    lastCheckedWeekStart = currentWeekStart
  }
}

/**
 * 백업 복원·클라우드 불러오기처럼 저장 데이터를 통째로 바꾼 뒤 부른다. 바꾼 데이터의 lastWeeklyReset부터
 * 지금까지 지난 주간 초기화를 결산하고, 30초 확인의 기준 주를 지금 주로 맞춘다
 * (W주에 W-1주 백업을 복원하면 30초 확인은 이미 지난 경계라 W-1주를 결산하지 않는다)
 */
export async function settleAfterDataReplaced(): Promise<void> {
  await checkMissedResets()
  lastCheckedWeekStart = getKstWeeklyStart(getNow()).getTime()
}

export async function initResetScheduler(): Promise<void> {
  // 저장된 가상 시각을 먼저 불러와야 앱 시작 시 초기화 판정이 Renderer와 같은 시계로 이뤄진다
  loadPersistedVirtualTime()
  lastCheckedWeekStart = getKstWeeklyStart(getNow()).getTime()

  // 핸들러와 30초 확인을 먼저 등록한다 — 시작 결산이 실패해도(저장 파일 손상으로 읽기 전용 등) 화면이 시각을 받아 뜬다
  setInterval(() => {
    tickCheck().catch((error) => logger.error('[resetScheduler] tickCheck error:', error))
  }, 30_000)

  handleTrusted('dev:get-virtual-now', () => getVirtualNowIso())

  handleTrusted('dev:set-virtual-now', async (_event, iso: string | null) => {
    // 켜기는 개발 모드에서만 허용한다. 끄기는 배포판에서도 허용해 예전 버전에서 켜 둔 가상 시간을 되돌릴 수 있게 한다
    if (iso) assertDevOnly(app.isPackaged, '가상 시간 테스트 모드')
    const previousNow = getNow()
    if (iso) {
      // 처음 켤 때 실제 데이터를 백업하고, 가상 시각으로 지난 초기화를 적용한다
      ensureRealDataBackup()
      setVirtualNow(iso)
      await checkMissedResets()
      await processWeeklyBoundaryCrossings(previousNow, getNow())
    } else {
      // 끌 때는 백업한 실제 데이터로 되돌린 뒤 실제 시각 기준으로 초기화를 확인한다
      setVirtualNow(null)
      restoreRealDataBackup()
      await checkMissedResets()
    }
    lastCheckedWeekStart = getKstWeeklyStart(getNow()).getTime()
    logger.info(`[resetScheduler] Virtual time set to: ${iso ?? 'real time'}`)
  })

  try {
    await checkMissedResets()
  } catch (error) {
    logger.error('[resetScheduler] 시작 결산 실패:', error)
  }

  logger.info('[resetScheduler] Initialized')
}
