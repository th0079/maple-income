import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetCharacters = vi.fn()
const mockGetProgressHistory = vi.fn()
const mockGetSettings = vi.fn(() => ({ apiKey: '' }))
const mockSetCharacters = vi.fn()
const mockSetProgressHistory = vi.fn()

vi.mock('../store', () => ({
  default: {
    getCharacters: () => mockGetCharacters(),
    getCharacterProgressHistory: () => mockGetProgressHistory(),
    getSettings: () => mockGetSettings(),
    setCharacters: (value: unknown) => mockSetCharacters(value),
    setCharacterProgressHistory: (value: unknown) => mockSetProgressHistory(value)
  }
}))

import {
  maskIdentifiers,
  resetIdentifiersForTest,
  resolveIdentifier,
  restoreStoredIdentifierKeyFragments,
  unmaskIdentifiers
} from './nexonIdentifiers'
import { NexonApiError, isMissingDataError } from './nexonErrors'
import { API_KEY_FRAGMENT_PLACEHOLDER, hashIdentifier } from './nexonResponse'

const OCID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
const OLD_OCID = 'ffffeeeeddddccccbbbbaaaa99998888'

describe('넥슨 식별자 대리 값', () => {
  beforeEach(() => {
    resetIdentifiersForTest()
    mockGetCharacters.mockReturnValue([])
    mockGetProgressHistory.mockReturnValue([])
  })

  it('Renderer로 보내는 값의 ocid·ouid·previousOcids를 대리 값으로 바꾸고 원본은 건드리지 않는다', () => {
    const characters = [
      { id: 'c1', name: '가', ocid: OCID, previousOcids: [OLD_OCID], bosses: [] },
      { id: 'c2', name: '나', ocid: null, bosses: [] }
    ]
    const masked = maskIdentifiers(characters)

    expect(masked[0].ocid).toBe(hashIdentifier(OCID))
    expect(masked[0].previousOcids).toEqual([hashIdentifier(OLD_OCID)])
    expect(masked[1]).toBe(characters[1])
    expect(characters[0].ocid).toBe(OCID)
    expect(JSON.stringify(masked)).not.toContain(OCID)
    expect(maskIdentifiers({ ouid: 'u-raw' }).ouid).toBe(hashIdentifier('u-raw'))
  })

  it('식별자가 없는 값은 같은 객체를 그대로 돌려준다', () => {
    const ledger = { entries: [{ id: 'e1', amount: 100 }] }
    expect(maskIdentifiers(ledger)).toBe(ledger)
    expect(maskIdentifiers(null)).toBeNull()
  })

  it('대리 값은 다시 바꿔도 같다 (같은 캐릭터 판정 유지)', () => {
    const once = maskIdentifiers({ ocid: OCID })
    expect(maskIdentifiers(once)).toEqual(once)
    expect(maskIdentifiers({ ocid: OCID })).toEqual(once)
  })

  it('보낸 대리 값은 저장 전·호출 전에 원문으로 돌아온다', () => {
    const masked = maskIdentifiers({ ocid: OCID, previousOcids: [OLD_OCID] })
    expect(unmaskIdentifiers(masked)).toEqual({ ocid: OCID, previousOcids: [OLD_OCID] })
    expect(resolveIdentifier(masked.ocid)).toBe(OCID)
  })

  it('앱을 다시 켜 표가 비어도 저장된 캐릭터·성장 기록에서 찾는다', () => {
    mockGetCharacters.mockReturnValue([{ ocid: OCID, previousOcids: [OLD_OCID] }])
    mockGetProgressHistory.mockReturnValue([{ ocid: 'snap-ocid' }])

    expect(resolveIdentifier(hashIdentifier(OLD_OCID))).toBe(OLD_OCID)
    expect(resolveIdentifier(hashIdentifier('snap-ocid'))).toBe('snap-ocid')
    expect(unmaskIdentifiers([{ ocid: hashIdentifier(OCID) }])).toEqual([{ ocid: OCID }])
  })

  it('원문(예: 개발용 표본 데이터)은 그대로 통과한다', () => {
    expect(resolveIdentifier('dev-sample-ocid')).toBe('dev-sample-ocid')
    expect(unmaskIdentifiers({ ocid: 'dev-sample-ocid' })).toEqual({ ocid: 'dev-sample-ocid' })
  })

  it('모르는 대리 값: 호출은 데이터 없음 오류, 저장은 그대로 둔다', () => {
    const unknown = hashIdentifier('never-seen')
    resetIdentifiersForTest()

    let thrown: unknown
    try {
      resolveIdentifier(unknown)
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(NexonApiError)
    expect(isMissingDataError(thrown)).toBe(true)
    expect(unmaskIdentifiers({ ocid: unknown })).toEqual({ ocid: unknown })
  })
})

describe('키 없이 불러온 백업의 식별자', () => {
  const tail = 'K'.repeat(32)
  const key = 'live_' + 'a'.repeat(10) + tail
  const realOcid = 'b'.repeat(32) + tail
  const storedOcid = 'b'.repeat(32) + API_KEY_FRAGMENT_PLACEHOLDER

  beforeEach(() => {
    resetIdentifiersForTest()
    mockSetCharacters.mockReset()
    mockSetProgressHistory.mockReset()
  })

  it('API 키를 넣으면 저장된 식별자를 되돌리고, 화면의 옛 대리 값도 진짜 식별자를 가리킨다', () => {
    mockGetSettings.mockReturnValue({ apiKey: key })
    mockGetCharacters.mockReturnValue([{ id: 'c', ocid: storedOcid, bosses: [] }])
    mockGetProgressHistory.mockReturnValue([{ ocid: storedOcid, level: 280 }])
    const oldHandle = maskIdentifiers({ ocid: storedOcid }).ocid

    expect(restoreStoredIdentifierKeyFragments()).toBe(true)

    expect(mockSetCharacters).toHaveBeenCalledWith([{ id: 'c', ocid: realOcid, bosses: [] }])
    expect(mockSetProgressHistory).toHaveBeenCalledWith([{ ocid: realOcid, level: 280 }])
    // 다시 불러오기 전에 옛 대리 값으로 저장해도 진짜 식별자로 저장된다
    expect(unmaskIdentifiers({ ocid: oldHandle })).toEqual({ ocid: realOcid })
    // 같은 캐릭터를 다시 추가하면 대리 값이 같아 중복으로 보지 않는다
    expect(maskIdentifiers({ ocid: realOcid }).ocid).toBe(hashIdentifier(realOcid))
  })

  it('되돌릴 것이 없거나 키가 짧으면 저장하지 않는다', () => {
    mockGetSettings.mockReturnValue({ apiKey: key })
    mockGetCharacters.mockReturnValue([{ id: 'c', ocid: realOcid, bosses: [] }])
    mockGetProgressHistory.mockReturnValue([])
    expect(restoreStoredIdentifierKeyFragments()).toBe(false)

    mockGetSettings.mockReturnValue({ apiKey: 'short' })
    mockGetCharacters.mockReturnValue([{ id: 'c', ocid: storedOcid, bosses: [] }])
    expect(restoreStoredIdentifierKeyFragments()).toBe(false)
    expect(mockSetCharacters).not.toHaveBeenCalled()
  })
})
