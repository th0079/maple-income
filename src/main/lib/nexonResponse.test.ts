import { describe, expect, it } from 'vitest'
import {
  API_KEY_FRAGMENT_PLACEHOLDER,
  containsApiKeyFragment,
  hashIdentifier,
  isEmptyDatedResponse,
  redactApiKeyFragment,
  restoreApiKeyFragment,
  restoreIdentifierKeyFragment
} from './nexonResponse'

describe('넥슨 응답·식별자 다루기', () => {
  it('식별자는 원문 대신 고정 길이 해시로 바꾼다 (같은 값이면 같은 해시)', () => {
    const hashed = hashIdentifier('abcdef0123456789')
    expect(hashed).toMatch(/^h:[0-9a-f]{32}$/)
    expect(hashed).not.toContain('abcdef0123456789')
    expect(hashIdentifier('abcdef0123456789')).toBe(hashed)
    expect(hashIdentifier('other')).not.toBe(hashed)
  })

  it('API 키 뒤 32자가 섞인 글은 걸러 낸다', () => {
    const key = 'live_' + 'a'.repeat(10) + 'K'.repeat(32)
    expect(containsApiKeyFragment(`{"ouid":"x${'K'.repeat(32)}"}`, key)).toBe(true)
    expect(containsApiKeyFragment('{"items":[]}', key)).toBe(false)
    expect(containsApiKeyFragment('{"items":[]}', '')).toBe(false)
  })

  it('200이어도 date 말고 모든 칸이 null이면 그날 데이터 없음', () => {
    expect(
      isEmptyDatedResponse({
        date: '2023-12-20T00:00+09:00',
        character_name: null,
        character_level: null
      })
    ).toBe(true)
    expect(isEmptyDatedResponse({ date: null, character_name: 'a', character_level: 290 })).toBe(
      false
    )
    expect(isEmptyDatedResponse({ date: '2026-10-01T00:00+09:00', final_stat: [] })).toBe(false)
    expect(isEmptyDatedResponse({ date: '2026-10-01T00:00+09:00' })).toBe(false)
    expect(isEmptyDatedResponse(null)).toBe(false)
  })

  describe('내보내는 데이터의 API 키 조각 가리기', () => {
    const tail = 'K'.repeat(32)
    const key = 'live_' + 'a'.repeat(10) + tail
    const ocid = 'b'.repeat(32) + tail

    it('식별자에 섞인 키 뒤 32자를 표시로 바꾸고, 같은 키로 불러오면 되돌린다', () => {
      const data = { characters: [{ ocid }], history: [{ ocid, level: 280 }] }
      const redacted = redactApiKeyFragment(data, key)
      expect(JSON.stringify(redacted)).not.toContain(tail)
      expect(redacted.characters[0].ocid).toBe('b'.repeat(32) + API_KEY_FRAGMENT_PLACEHOLDER)
      expect(restoreApiKeyFragment(redacted, key)).toEqual(data)
    })

    it('조각이 없거나 키가 없으면 같은 객체를 그대로 돌려준다', () => {
      const data = { characters: [{ ocid: 'c'.repeat(32) }] }
      expect(redactApiKeyFragment(data, key)).toBe(data)
      expect(redactApiKeyFragment(data, '')).toBe(data)
      const redacted = { ocid: 'b'.repeat(32) + API_KEY_FRAGMENT_PLACEHOLDER }
      expect(restoreApiKeyFragment(redacted, '')).toBe(redacted)
    })

    it('키가 32자 이하면 가리지 않아 백업 JSON이 깨지지 않는다', () => {
      const data = { characters: [{ ocid: 'e'.repeat(32), name: '1e', memo: '"e":1' }] }
      for (const shortKey of ['1', 'e', '"', 'K'.repeat(32)]) {
        expect(redactApiKeyFragment(data, shortKey)).toBe(data)
        expect(JSON.parse(JSON.stringify(redactApiKeyFragment(data, shortKey)))).toEqual(data)
      }
    })

    it('식별자 칸만 가리고 메모 같은 다른 글은 그대로 둔다', () => {
      const data = { characters: [{ ocid, memo: tail }], note: tail }
      const redacted = redactApiKeyFragment(data, key)
      expect(redacted.characters[0].ocid).toBe('b'.repeat(32) + API_KEY_FRAGMENT_PLACEHOLDER)
      expect(redacted.characters[0].memo).toBe(tail)
      expect(redacted.note).toBe(tail)
    })

    it('키 없이 불러온 식별자는 나중에 넣은 키로 되돌린다', () => {
      const stored = 'b'.repeat(32) + API_KEY_FRAGMENT_PLACEHOLDER
      expect(restoreIdentifierKeyFragment(stored, key)).toBe(ocid)
      expect(restoreIdentifierKeyFragment(stored, '')).toBe(stored)
      expect(restoreIdentifierKeyFragment('plain', key)).toBe('plain')
    })
  })
})
