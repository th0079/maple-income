// [SOLID 리팩터링] S, O 원칙 적용: store IPC 등록을 선언형 목록으로 정리
import { app } from 'electron'
import store, { getActiveDatabasePath } from '../store'
import type {
  Character,
  AppSettings,
  ResetTimestamps,
  DropItem,
  DropRecord,
  WeeklyIncomeRecord,
  BossPreset,
  LedgerEntry,
  NotesData,
  CharacterProgressSnapshot,
  PotionSessionEntry,
  PotionSessionState,
  PotionSessionStatePatch,
  RendererAppSettings,
  SetCharactersOptions,
  StoreWriteResult
} from '@shared/types'
import { isStoreChangeChannel } from '@shared/storeChanges'
import { applyPotionSessionPatch } from '@shared/potionSessionPatch'
import { notifyStoreChanged } from './storeNotifications'
import { assertValidStoreWrite } from './validators'
import { createLogger } from '../lib/logger'
import {
  maskIdentifiers,
  restoreStoredIdentifierKeyFragments,
  unmaskIdentifiers
} from '../lib/nexonIdentifiers'

const logger = createLogger('storeIpc')
import type {
  BootstrapPersistenceInput,
  DropStatePersistenceInput,
  PotionSessionPersistenceInput
} from '../repository/appRepository'
import type { SqliteDebugSearchParams } from '@shared/dbDebug'
import { searchSqliteDebugRecords } from '../repository/sqliteRepository'
import { handleTrusted } from './trustedIpc'
import { assertDevOnly } from '../lib/devOnly'
import { assertNotSwitchingProfile } from '../lib/profileSwitch'
import { scheduleChangeBackup } from '../lib/autoBackup'
import { getNow } from '../lib/virtualTime'
import { checkMissedResets } from '../resetScheduler'
import { hasWeeklyResetPassed } from '@shared/kstTime'

type StoreHandlerRegistration = {
  channel: string
  handler: (...args: unknown[]) => unknown
}

/**
 * 캐릭터 저장. 주간 초기화 전에 읽은 캐릭터로 저장하려 하면 거부해 Main의 초기화 결과를 덮지 않는다
 * (Renderer는 거부되면 다시 불러온다). baseWeeklyReset을 보내지 않으면 예전처럼 그대로 저장한다.
 * 주간 경계를 넘었는데 아직 결산 전이면(30초 주기 확인보다 Renderer 자정 초기화가 먼저 온 경우) 저장된 상태로
 * 먼저 결산한다 — Renderer가 일간 초기화로 지난주 일간 보스 날짜를 지운 목록이 결산 전에 저장되지 않게 한다.
 */
export async function setCharactersIfCurrent(
  characters: Character[],
  options?: SetCharactersOptions
): Promise<StoreWriteResult> {
  const baseWeeklyReset = options?.baseWeeklyReset
  if (baseWeeklyReset !== undefined) {
    const lastWeeklyReset = store.getResetTimestamps()?.lastWeeklyReset
    if (lastWeeklyReset && hasWeeklyResetPassed(new Date(lastWeeklyReset), getNow())) {
      await checkMissedResets()
    }
    const current = store.getResetTimestamps()?.lastWeeklyReset
    if (baseWeeklyReset !== current) return { applied: false, reason: 'stale-weekly-reset' }
  }
  store.setCharacters(characters)
  return { applied: true }
}

/** 화면으로 보내는 설정: API 키 원문 대신 저장 여부와 뒤 4자리 (AGENTS.md §5 — 키는 Main에만) */
export function toRendererSettings(settings: AppSettings): RendererAppSettings {
  const { apiKey, ...rest } = settings
  const key = (apiKey ?? '').trim()
  return { ...rest, hasApiKey: key.length > 0, apiKeyHint: key.slice(-4) }
}

/**
 * 화면이 보낸 설정 저장에서 빈 API 키는 "바꾸지 않음"으로 본다 — 화면은 키를 모르므로 설정 전체를 보내면
 * 키 칸이 비어 있다. 새 키를 넣었을 때만 바꾼다
 */
export function keepSavedApiKey<T extends Partial<AppSettings>>(settings: T): T {
  const next = { ...settings } as T & { hasApiKey?: unknown; apiKeyHint?: unknown }
  // 화면용 표시 칸이 섞여 와도 저장하지 않는다
  delete next.hasApiKey
  delete next.apiKeyHint
  const incoming = typeof next.apiKey === 'string' ? next.apiKey.trim() : ''
  // 비었거나 없으면 저장된 키 그대로 (부분 저장은 같은 값으로 합쳐지고, 전체 저장은 키를 잃지 않는다)
  return { ...next, apiKey: incoming || store.getSettings().apiKey }
}

/**
 * 설정 저장. API 키가 바뀌었으면 키 없이 불러온 백업의 식별자에 남은 키 조각 표시를 새 키로 되돌리고,
 * 바뀐 캐릭터·성장 기록을 모든 창(저장한 창 포함)에 알려 다시 불러오게 한다
 */
function withApiKeyChangeHandled<T>(save: () => T): T {
  const previousKey = store.getSettings().apiKey
  const result = save()
  if (store.getSettings().apiKey !== previousKey && restoreStoredIdentifierKeyFragments()) {
    notifyStoreChanged('store:set-characters')
    notifyStoreChanged('store:set-character-progress-history')
  }
  return result
}

function isRejectedWrite(result: unknown): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    'applied' in result &&
    (result as StoreWriteResult).applied === false
  )
}

export function registerStoreHandlers(): void {
  const handlers: StoreHandlerRegistration[] = [
    { channel: 'store:get-characters', handler: () => store.getCharacters() },
    {
      channel: 'store:set-characters',
      handler: (characters, options) =>
        setCharactersIfCurrent(characters as Character[], options as SetCharactersOptions)
    },
    { channel: 'store:get-settings', handler: () => toRendererSettings(store.getSettings()) },
    {
      channel: 'store:set-settings',
      handler: (settings) =>
        withApiKeyChangeHandled(() =>
          store.setSettings(keepSavedApiKey(settings as AppSettings) as AppSettings)
        )
    },
    {
      channel: 'store:patch-settings',
      handler: (partial) =>
        toRendererSettings(
          withApiKeyChangeHandled(() =>
            store.patchSettings(keepSavedApiKey(partial as Partial<AppSettings>))
          )
        )
    },
    { channel: 'store:get-reset-timestamps', handler: () => store.getResetTimestamps() },
    {
      channel: 'store:set-reset-timestamps',
      handler: (timestamps) => store.setResetTimestamps(timestamps as ResetTimestamps)
    },
    {
      channel: 'store:patch-reset-timestamps',
      handler: (partial) => store.patchResetTimestamps(partial as Partial<ResetTimestamps>)
    },
    { channel: 'store:get-drop-items', handler: () => store.getDropItems() },
    {
      channel: 'store:set-drop-items',
      handler: (items) => store.setDropItems(items as DropItem[])
    },
    { channel: 'store:get-drop-records', handler: () => store.getDropRecords() },
    {
      channel: 'store:set-drop-records',
      handler: (records) => store.setDropRecords(records as DropRecord[])
    },
    { channel: 'store:get-income-history', handler: () => store.getIncomeHistory() },
    {
      channel: 'store:set-income-history',
      handler: (history) => store.setIncomeHistory(history as WeeklyIncomeRecord[])
    },
    {
      channel: 'store:set-drop-state',
      handler: (input) => store.setDropState(input as DropStatePersistenceInput)
    },
    { channel: 'store:get-drop-storage', handler: () => store.getDropStorage() },
    { channel: 'store:get-notes-data', handler: () => store.getNotesData() },
    {
      channel: 'store:set-notes-data',
      handler: (data) => store.setNotesData(data as NotesData)
    },
    {
      channel: 'store:get-pending-weekly-reset-record',
      handler: () => store.getPendingWeeklyResetRecord()
    },
    {
      channel: 'store:set-pending-weekly-reset-record',
      handler: (record) =>
        store.setPendingWeeklyResetRecord((record as WeeklyIncomeRecord | null) ?? null)
    },
    { channel: 'store:get-boss-presets', handler: () => store.getBossPresets() },
    {
      channel: 'store:set-boss-presets',
      handler: (presets) => store.setBossPresets(presets as BossPreset[])
    },
    { channel: 'store:get-ledger-entries', handler: () => store.getLedgerEntries() },
    {
      channel: 'store:set-ledger-entries',
      handler: (entries) => store.setLedgerEntries(entries as LedgerEntry[])
    },
    {
      channel: 'store:get-character-progress-history',
      handler: () => store.getCharacterProgressHistory()
    },
    {
      channel: 'store:set-character-progress-history',
      handler: (history) =>
        store.setCharacterProgressHistory(history as CharacterProgressSnapshot[])
    },
    { channel: 'store:get-potion-session-entries', handler: () => store.getPotionSessionEntries() },
    {
      channel: 'store:set-potion-session-entries',
      handler: (entries) => store.setPotionSessionEntries(entries as PotionSessionEntry[])
    },
    {
      channel: 'store:set-potion-session-state',
      handler: (input) => store.setPotionSessionState(input as PotionSessionPersistenceInput)
    },
    {
      channel: 'store:patch-potion-session-state',
      // 저장된 최신 목록을 읽어 바뀐 항목만 합친 뒤 한 트랜잭션으로 쓴다 (읽기~쓰기 사이에 다른 저장이 끼지 않는다)
      handler: (patch): PotionSessionState => {
        const next = applyPotionSessionPatch(
          {
            potionSessionEntries: store.getPotionSessionEntries(),
            ledgerEntries: store.getLedgerEntries()
          },
          patch as PotionSessionStatePatch
        )
        store.setPotionSessionState(next)
        return next
      }
    },
    {
      channel: 'store:set-bootstrap-data',
      handler: (input) => {
        const bootstrap = input as BootstrapPersistenceInput
        // 화면은 API 키를 모르므로 보낸 설정에 키가 비어 있으면 저장된 키를 그대로 둔다
        store.persistBootstrapData({
          ...bootstrap,
          settings: keepSavedApiKey(bootstrap.settings) as AppSettings
        })
      }
    },
    {
      channel: 'store:search-db-records',
      // 설정 테스트 옵션의 DB 검색은 개발 모드 전용이다 (배포판에서는 저장된 데이터를 그대로 돌려주지 않는다)
      handler: (params) => {
        assertDevOnly(app.isPackaged, 'SQLite 레코드 검색')
        return searchSqliteDebugRecords(params as SqliteDebugSearchParams, getActiveDatabasePath())
      }
    }
  ]

  for (const { channel, handler: rawHandler } of handlers) {
    // 실패는 채널 이름과 함께 로그에 남기고 Renderer로 그대로 전달한다
    const handler = async (...rendererArgs: unknown[]): Promise<unknown> => {
      try {
        // Renderer는 ocid를 대리 값으로만 안다 — 저장할 때 원문으로 되돌리고, 읽어 갈 때 다시 대리 값으로 바꾼다
        const args = unmaskIdentifiers(rendererArgs)
        // 모양이 맞지 않는 저장 요청은 저장소를 덮기 전에 거부한다
        assertValidStoreWrite(channel, args)
        return maskIdentifiers(await rawHandler(...args))
      } catch (error) {
        logger.error(`${channel} failed:`, error)
        throw error
      }
    }
    if (!isStoreChangeChannel(channel)) {
      handleTrusted(channel, (_event, ...args) => handler(...args))
      continue
    }
    // 저장이 끝나면 다른 창(메인 창 ↔ 사냥 위젯)에 알려 오래된 상태로 덮어쓰지 않게 한다
    handleTrusted(channel, async (event, ...args) => {
      // 계정을 바꾸는 중에 이전 계정 화면이 보낸 저장은 새 계정 데이터를 덮지 않게 거부한다
      assertNotSwitchingProfile()
      const result = await handler(...args)
      if (!isRejectedWrite(result)) {
        notifyStoreChanged(channel, event.sender)
        scheduleChangeBackup()
      }
      return result
    })
  }
}
