// 개발 모드 전용: 샘플 기록을 저장소에 더하거나 지운다 (id가 sample- 로 시작하는 기록만 다룬다)
import type { CharacterBossEntry } from '@shared/types'
import { BOSS_MAP } from '@shared/bossRegistry'
import { MAPLE_ID_CRYSTAL_LIMIT_WEEK, collectWeekClears } from '@shared/crystalIncome'
import { toWeekKey } from '@shared/kstTime'
import { storeApi } from './bridge'
import {
  CRYSTAL_LIMIT_SCENARIO_WORLD,
  MAPLE_ID_SCENARIO_TIME,
  buildCrystalLimitScenarioCharacters,
  buildMapleIdLimitScenarioCharacters,
  buildSampleData,
  findMidWeekMonthBoundary,
  isSampleId
} from '../utils/devSampleData'
import {
  clearVirtualNowIso,
  getNow,
  getVirtualNowIso,
  setVirtualNowIso
} from '../utils/resetTracker'
import { reloadAllStores } from '../stores/reloadAllStores'
import { useCharacterStore } from '../stores/characterStore'

export interface SampleDataCounts {
  weeks: number
  ledger: number
  potion: number
}

/** 이번 주 이전 1년치 주간 결산·가계부와 최근 12주 사냥 기록을 더한다. 기존 샘플은 먼저 지운다 */
export async function addSampleData(): Promise<SampleDataCounts> {
  const [history, ledger, potion, characters, dropItems] = await Promise.all([
    storeApi.getIncomeHistory(),
    storeApi.getLedgerEntries(),
    storeApi.getPotionSessionEntries(),
    storeApi.getCharacters(),
    storeApi.getDropItems()
  ])
  const realHistory = history.filter((record) => !isSampleId(record.id))
  const sample = buildSampleData({
    now: getNow(),
    characters,
    dropItems,
    existingWeekKeys: realHistory.map((record) => record.weekKey)
  })

  await storeApi.setIncomeHistory(
    [...realHistory, ...sample.incomeHistory].sort((a, b) => a.weekKey.localeCompare(b.weekKey))
  )
  await storeApi.setLedgerEntries([
    ...ledger.filter((entry) => !isSampleId(entry.id)),
    ...sample.ledgerEntries
  ])
  await storeApi.setPotionSessionEntries([
    ...potion.filter((entry) => !isSampleId(entry.id)),
    ...sample.potionSessionEntries
  ])
  await reloadAllStores()

  return {
    weeks: sample.incomeHistory.length,
    ledger: sample.ledgerEntries.length,
    potion: sample.potionSessionEntries.length
  }
}

/** 샘플 기록만 지운다 (직접 입력한 기록은 그대로) */
export async function removeSampleData(): Promise<SampleDataCounts> {
  const [history, ledger, potion] = await Promise.all([
    storeApi.getIncomeHistory(),
    storeApi.getLedgerEntries(),
    storeApi.getPotionSessionEntries()
  ])
  const counts = {
    weeks: history.filter((record) => isSampleId(record.id)).length,
    ledger: ledger.filter((entry) => isSampleId(entry.id)).length,
    potion: potion.filter((entry) => isSampleId(entry.id)).length
  }
  await storeApi.setIncomeHistory(history.filter((record) => !isSampleId(record.id)))
  await storeApi.setLedgerEntries(ledger.filter((entry) => !isSampleId(entry.id)))
  await storeApi.setPotionSessionEntries(potion.filter((entry) => !isSampleId(entry.id)))
  await reloadAllStores()
  return counts
}

export interface MonthBoundaryScenarioResult {
  characterName: string
  bossLabel: string
  beforeResetIso: string
  afterResetIso: string
  /** 재현 후 그 주에 잡힌 이 보스의 처치 수 (정상이면 2) */
  weekClearCount: number
}

/** 캐릭터에 월간 보스가 없을 때 넣는 보스 */
const DEFAULT_MONTHLY_BOSS_KEY = '검은 마법사__하드'

function isMonthlyBoss(bossKey: string): boolean {
  return BOSS_MAP.get(bossKey)?.resetType === 'monthly'
}

/** 가상 시간을 옮기고, 그 시각 기준 초기화가 적용된 캐릭터를 불러온다 */
async function moveVirtualTime(iso: string): Promise<void> {
  if (!(await setVirtualNowIso(iso))) throw new Error('가상 시간을 설정하지 못했습니다.')
  await useCharacterStore.getState().load()
}

/**
 * 월간 보스를 월간 초기화 직전(말일 23:55)과 직후(1일 00:05)에 한 번씩 잡았고, 아직 주간 초기화 전인 상황을
 * 가상 시간으로 재현한다. 실제 흐름(처치 → 월간 초기화 → 다시 처치)을 그대로 밟으며, 가상 시간을 켜는 순간
 * Main이 실제 데이터를 백업하므로 설정의 `실시간 복귀`로 재현 전 데이터로 돌아간다.
 */
export async function reproduceMonthBoundaryMonthlyBoss(): Promise<MonthBoundaryScenarioResult> {
  const characters = useCharacterStore.getState().characters
  if (characters.length === 0) throw new Error('캐릭터를 먼저 등록해 주세요.')

  // 자동(스케줄러) 모드 캐릭터는 동기화 때 보스 기록이 바뀔 수 있어 수동 모드 캐릭터를 먼저 고른다
  const candidates = [...characters].sort(
    (a, b) => Number(a.bossMode === 'auto') - Number(b.bossMode === 'auto')
  )
  const target =
    candidates.find((character) =>
      character.bosses.some((entry) => isMonthlyBoss(entry.bossKey))
    ) ?? candidates[0]
  const bossKey =
    target.bosses.find((entry) => isMonthlyBoss(entry.bossKey))?.bossKey ?? DEFAULT_MONTHLY_BOSS_KEY
  const times = findMidWeekMonthBoundary(getNow())

  // 1) 말일 23:55: 월간 보스 처치 (지난 달 기록이나 잠금과 상관없이 이 시각 처치로 맞춘다)
  await moveVirtualTime(times.beforeResetIso)
  const current = useCharacterStore.getState().characters.find((c) => c.id === target.id)
  if (!current) throw new Error('캐릭터를 찾지 못했습니다.')
  const existing = current.bosses.find((entry) => entry.bossKey === bossKey)
  const clearedEntry: CharacterBossEntry = {
    partySize: 1,
    weeklyDailyClearedDates: [],
    ...existing,
    bossKey,
    isCleared: true,
    clearedAt: times.beforeResetIso,
    pendingWeeklySnapshotClearedAt: null,
    manualLockMonth: null,
    clearState: 'cleared'
  }
  useCharacterStore
    .getState()
    .setBosses(
      current.id,
      existing
        ? current.bosses.map((entry) => (entry.bossKey === bossKey ? clearedEntry : entry))
        : [...current.bosses, clearedEntry]
    )
  await useCharacterStore.getState().persist()

  // 2) 1일 00:05: 월간 초기화가 적용된 뒤 다시 처치 (처치 시각은 가상 시간으로 기록된다)
  await moveVirtualTime(times.afterResetIso)
  useCharacterStore.getState().toggleClear(current.id, bossKey)
  await useCharacterStore.getState().persist()

  const weekClearCount = collectWeekClears(
    useCharacterStore.getState().characters,
    BOSS_MAP,
    toWeekKey(new Date(times.afterResetIso))
  ).filter((clear) => clear.characterId === current.id && clear.bossKey === bossKey).length
  const template = BOSS_MAP.get(bossKey)

  return {
    characterName: current.name,
    bossLabel: template ? `${template.name} ${template.difficulty}` : bossKey,
    beforeResetIso: times.beforeResetIso,
    afterResetIso: times.afterResetIso,
    weekClearCount
  }
}

export interface CrystalLimitScenarioResult {
  characterCount: number
  worldName: string
  nowIso: string
}

/**
 * 대시보드 결정 한도 표시(월드 90개 초과, 캐릭터 카드 "월드 한도로 … 제외", 월간 잠금, 일간 처치 횟수,
 * 실현 수익 = 예상 수익일 때 "완료 (done/total)")를 확인하는 테스트 캐릭터로 바꾼다.
 * 지금 시각으로 가상 시간을 켜서 Main이 실제 데이터를 먼저 백업하므로, 설정의 `실시간 복귀`로 되돌린다.
 */
export async function reproduceCrystalLimitScenario(): Promise<CrystalLimitScenarioResult> {
  const nowIso = getNow().toISOString()
  await moveVirtualTime(nowIso)

  const characters = buildCrystalLimitScenarioCharacters(new Date(nowIso))
  const result = await storeApi.setCharacters(characters)
  if (!result.applied) throw new Error('테스트 캐릭터를 저장하지 못했습니다. 다시 시도해 주세요.')
  await useCharacterStore.getState().load()

  return { characterCount: characters.length, worldName: CRYSTAL_LIMIT_SCENARIO_WORLD, nowIso }
}

export interface MapleIdLimitScenarioResult {
  characterCount: number
  nowIso: string
}

/**
 * 메이플 ID 결정 한도(2026-11-19 주차부터 메이플 ID당 90개) 대시보드를 확인하는 테스트 캐릭터로 바꾼다.
 * 지금이 그 주차 전이면 가상 시간을 그 주차(11/20 금 21:00)로, 아니면 지금 시각으로 켠다. 가상 시간을 켜는 순간
 * Main이 실제 데이터를 백업하므로 설정의 `실시간 복귀`(원래 데이터로 되돌리기)로 돌아간다.
 */
export async function reproduceMapleIdLimitScenario(): Promise<MapleIdLimitScenarioResult> {
  const now = getNow()
  const nowIso =
    toWeekKey(now) < MAPLE_ID_CRYSTAL_LIMIT_WEEK ? MAPLE_ID_SCENARIO_TIME : now.toISOString()
  await moveVirtualTime(nowIso)

  const characters = buildMapleIdLimitScenarioCharacters(new Date(nowIso))
  const result = await storeApi.setCharacters(characters)
  if (!result.applied) throw new Error('테스트 캐릭터를 저장하지 못했습니다. 다시 시도해 주세요.')
  await useCharacterStore.getState().load()

  return { characterCount: characters.length, nowIso }
}

/**
 * 시나리오 재현 전 데이터로 되돌린다 (설정의 `실시간 복귀`와 같다).
 * 가상 시간을 끄면 Main이 켜기 전에 백업한 실제 데이터로 되돌리고, 앱이 모든 스토어를 다시 불러온다.
 * 가상 시간이 꺼져 있으면 되돌릴 백업이 없으므로 false를 돌려준다.
 */
export async function restoreDataBeforeScenario(): Promise<boolean> {
  if (!getVirtualNowIso()) return false
  await clearVirtualNowIso()
  return true
}
