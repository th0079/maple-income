import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { getChangedStoreKeys, isStoreChangeChannel } from '@shared/storeChanges'
import { InvalidIpcPayloadError, STORE_WRITE_CHECKS, assertValidStoreWrite } from './validators'

describe('storeChanges', () => {
  it('Main이 등록한 저장 채널(store:set-*, store:patch-*)은 모두 바뀌는 키가 정해져 있다', () => {
    const source = readFileSync(resolve(__dirname, 'storeHandlers.ts'), 'utf8')
    const channels = [...source.matchAll(/channel: '(store:(?:set|patch)-[^']+)'/g)].map(
      (match) => match[1]
    )

    expect(channels.length).toBeGreaterThan(10)
    for (const channel of channels) {
      expect(isStoreChangeChannel(channel), channel).toBe(true)
    }
  })

  it('사냥 기록 묶음 저장은 사냥 기록과 가계부를 함께 다시 불러오게 한다', () => {
    expect(getChangedStoreKeys('store:set-potion-session-state')).toEqual([
      'potionSessionEntries',
      'ledgerEntries'
    ])
    expect(getChangedStoreKeys('store:unknown')).toEqual([])
  })
})

describe('저장 IPC 인자 검사', () => {
  it('Main이 등록한 저장 채널은 모두 인자 검사가 있다', () => {
    const source = readFileSync(resolve(__dirname, 'storeHandlers.ts'), 'utf8')
    const channels = [...source.matchAll(/channel: '(store:(?:set|patch)-[^']+)'/g)].map(
      (match) => match[1]
    )
    for (const channel of channels) {
      expect(STORE_WRITE_CHECKS[channel], channel).toBeDefined()
    }
  })

  it('모양이 맞지 않는 저장은 거부하고, 맞으면 통과시킨다', () => {
    expect(() => assertValidStoreWrite('store:set-characters', [{}])).toThrow(
      InvalidIpcPayloadError
    )
    expect(() => assertValidStoreWrite('store:set-characters', [[], 'x'])).toThrow(
      InvalidIpcPayloadError
    )
    expect(() => assertValidStoreWrite('store:set-drop-state', [{ dropRecords: [] }])).toThrow(
      /incomeHistory/
    )
    expect(() =>
      assertValidStoreWrite('store:set-pending-weekly-reset-record', [null])
    ).not.toThrow()
    expect(() =>
      assertValidStoreWrite('store:set-characters', [[], { baseWeeklyReset: 'x' }])
    ).not.toThrow()
    expect(() => assertValidStoreWrite('store:get-characters', ['anything'])).not.toThrow()
  })
})
