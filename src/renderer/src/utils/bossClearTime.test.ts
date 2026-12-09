import { describe, expect, it } from 'vitest'
import type { BossClearTimeRecord } from '@shared/types'
import {
  formatClearTime,
  formatClearTimeDelta,
  formatDamageDealt,
  getBossSelectGroups,
  normalizeDamageDealt,
  parseClearTimeInputs,
  parseDamageDealtInputs,
  splitClearTimeSeconds,
  splitDamageDealt,
  summarizeBossClearTimes
} from './bossClearTime'

function makeRecord(overrides: Partial<BossClearTimeRecord>): BossClearTimeRecord {
  return {
    id: 'r1',
    characterId: 'c1',
    characterName: '아델',
    bossKey: '스우__하드',
    bossName: '스우',
    difficulty: '하드',
    clearTimeSeconds: 600,
    clearedDate: '2026-11-20',
    createdAt: '2026-11-20T12:00:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
    ...overrides
  }
}

describe('bossClearTime', () => {
  it('분/초 입력을 총 초로 검증 및 변환한다', () => {
    expect(parseClearTimeInputs('12', '30')).toBe(750)
    expect(parseClearTimeInputs('0', '45')).toBe(45)
    expect(parseClearTimeInputs('', '45')).toBe(45)
    expect(parseClearTimeInputs('5', '')).toBe(300)
    expect(parseClearTimeInputs('20', '0')).toBe(1200)
    expect(parseClearTimeInputs('20', '')).toBe(1200)
    expect(parseClearTimeInputs('19', '59')).toBe(1199)
    expect(parseClearTimeInputs('20', '1')).toBeNull()
    expect(parseClearTimeInputs('21', '0')).toBeNull()
    expect(parseClearTimeInputs('', '')).toBeNull()
    expect(parseClearTimeInputs('0', '0')).toBeNull()
    expect(parseClearTimeInputs('1', '60')).toBeNull()
    expect(parseClearTimeInputs('-1', '10')).toBeNull()
    expect(parseClearTimeInputs('10', 'abc')).toBeNull()
  })

  it('초 단위 클리어 타임과 변화량을 사람이 읽기 쉽게 포맷한다', () => {
    expect(splitClearTimeSeconds(755)).toEqual({ minutes: 12, seconds: 35 })
    expect(formatClearTime(755)).toBe('12분 35초')
    expect(formatClearTime(180)).toBe('3분')
    expect(formatClearTime(42)).toBe('42초')

    expect(formatClearTimeDelta(-80)).toEqual({ label: '-1분 20초', direction: 'faster' })
    expect(formatClearTimeDelta(30)).toEqual({ label: '+30초', direction: 'slower' })
    expect(formatClearTimeDelta(0)).toEqual({ label: '동일', direction: 'same' })
  })

  it('보스 선택 목록을 보스 설정 기본 순(최신 보스 우선)으로 정렬하고 유효 난이도를 포함한다', () => {
    const groups = getBossSelectGroups()
    expect(groups.length).toBeGreaterThan(20)
    const suu = groups.find((g) => g.bossName === '스우')
    expect(suu?.difficulties.map((d) => d.difficulty)).toEqual(['노멀', '하드', '익스트림'])
    expect(groups[0].bossName).toBe('유피테르')

    const orderOf = (name: string): number => groups.findIndex((g) => g.bossName === name)
    expect(orderOf('유피테르')).toBeLessThan(orderOf('발드릭스'))
    expect(orderOf('발드릭스')).toBeLessThan(orderOf('선택받은 세렌'))
    expect(orderOf('선택받은 세렌')).toBeLessThan(orderOf('검은 마법사'))
    expect(orderOf('검은 마법사')).toBeLessThan(orderOf('스우'))
    expect(orderOf('스우')).toBeLessThan(orderOf('자쿰'))
    const meilinIdx = orderOf('메이린')
    const kaiIdx = orderOf('카이')
    expect(meilinIdx).toBeGreaterThan(-1)
    expect(kaiIdx).toBeGreaterThan(-1)
    expect(orderOf('자쿰')).toBeLessThan(meilinIdx)
    expect(meilinIdx).toBeLessThan(kaiIdx)
  })

  it('캐릭터·보스별 클리어 타임 이력을 묶어 최단 기록과 직전 대비 변화량을 계산한다', () => {
    const records: BossClearTimeRecord[] = [
      makeRecord({
        id: 'old',
        clearTimeSeconds: 900,
        clearedDate: '2026-11-10',
        createdAt: '2026-11-10T10:00:00.000Z'
      }),
      makeRecord({
        id: 'mid',
        clearTimeSeconds: 780,
        clearedDate: '2026-11-17',
        createdAt: '2026-11-17T10:00:00.000Z'
      }),
      makeRecord({
        id: 'latest',
        clearTimeSeconds: 720,
        clearedDate: '2026-11-23',
        createdAt: '2026-11-23T10:00:00.000Z'
      }),
      makeRecord({
        id: 'other',
        characterId: 'c2',
        characterName: '비숍',
        bossKey: '세렌__하드',
        bossName: '선택받은 세렌',
        difficulty: '하드',
        clearTimeSeconds: 1100,
        clearedDate: '2026-11-15',
        createdAt: '2026-11-15T10:00:00.000Z'
      })
    ]

    const summaries = summarizeBossClearTimes(records)
    expect(summaries).toHaveLength(2)
    expect(summaries[0].key).toBe('c1::스우__하드::size:1')
    expect(summaries[0].partySize).toBe(1)
    expect(summaries[0].records.map((r) => r.id)).toEqual(['latest', 'mid', 'old'])
    expect(summaries[0].bestRecord.id).toBe('latest')
    expect(summaries[0].previousRecord?.id).toBe('mid')
    expect(summaries[0].deltaFromPrevious).toBe(-60)
    expect(summaries[0].deltaFromFirst).toBe(-180)
  })

  it('인원이 다른 기록과 파티를 연결한 기록은 따로 묶는다', () => {
    const records = [
      makeRecord({ id: 'solo', clearTimeSeconds: 900 }),
      makeRecord({ id: 'solo-none', partySize: undefined, clearTimeSeconds: 880 }),
      makeRecord({ id: 'three', partySize: 3, clearTimeSeconds: 300 }),
      makeRecord({
        id: 'party-a',
        partySize: 3,
        partyId: 'p1',
        partyTitle: '스우 하드 파티',
        clearTimeSeconds: 250,
        createdAt: '2026-11-21T12:00:00.000Z',
        clearedDate: '2026-11-21'
      }),
      makeRecord({
        id: 'party-a2',
        partySize: 4,
        partyId: 'p1',
        partyTitle: '스우 하드 파티',
        clearTimeSeconds: 240,
        createdAt: '2026-11-22T12:00:00.000Z',
        clearedDate: '2026-11-22'
      })
    ]
    const summaries = summarizeBossClearTimes(records)
    const byKey = new Map(summaries.map((group) => [group.key, group]))
    // 인원을 적지 않은 옛 기록은 솔격과 같은 묶음
    expect(
      byKey
        .get('c1::스우__하드::size:1')
        ?.records.map((r) => r.id)
        .sort()
    ).toEqual(['solo', 'solo-none'])
    expect(byKey.get('c1::스우__하드::size:3')?.records.map((r) => r.id)).toEqual(['three'])
    // 같은 파티는 인원이 바뀌어도 한 묶음, 인원은 가장 최근 기록
    const party = byKey.get('c1::스우__하드::party:p1')
    expect(party?.records.map((r) => r.id)).toEqual(['party-a2', 'party-a'])
    expect(party).toMatchObject({ partyId: 'p1', partyTitle: '스우 하드 파티', partySize: 4 })
    expect(party?.bestRecord.id).toBe('party-a2')
  })

  it('넣은 데미지(경·조·억·만)를 정밀도 손실 없이 파싱·분해·포맷한다', () => {
    expect(parseDamageDealtInputs({ gyeong: '', jo: '', eok: '', man: '' })).toEqual({
      ok: true,
      value: undefined
    })
    expect(parseDamageDealtInputs({ gyeong: '0', jo: '0', eok: '0', man: '0' })).toEqual({
      ok: true,
      value: undefined
    })

    // Number.MAX_SAFE_INTEGER(~9007조)를 넘는 경 단위 복합 값의 왕복 정밀도 유지
    const parsed = parseDamageDealtInputs({
      gyeong: '123',
      jo: '4567',
      eok: '8901',
      man: '2345'
    })
    expect(parsed).toEqual({ ok: true, value: '1234567890123450000' })
    expect(splitDamageDealt('1234567890123450000')).toEqual({
      gyeong: '123',
      jo: '4567',
      eok: '8901',
      man: '2345'
    })
    expect(formatDamageDealt('1234567890123450000')).toBe('123경 4567조 8901억 2345만')

    // 10000 이상 입력은 상위 단위로 자동 올림 표기
    expect(parseDamageDealtInputs({ gyeong: '', jo: '', eok: '', man: '10000' })).toEqual({
      ok: true,
      value: '100000000'
    })
    expect(formatDamageDealt('100000000')).toBe('1억')

    expect(parseDamageDealtInputs({ gyeong: '', jo: '', eok: '10000', man: '' })).toEqual({
      ok: true,
      value: '1000000000000'
    })
    expect(formatDamageDealt('1000000000000')).toBe('1조')

    expect(parseDamageDealtInputs({ gyeong: '', jo: '10000', eok: '', man: '' })).toEqual({
      ok: true,
      value: '10000000000000000'
    })
    expect(formatDamageDealt('10000000000000000')).toBe('1경')

    // 연쇄 올림 검증 (1경 + 10000조 + 10000억 -> 2경 1조)
    const cascaded = parseDamageDealtInputs({ gyeong: '1', jo: '10000', eok: '10000', man: '0' })
    expect(cascaded).toEqual({ ok: true, value: '20001000000000000' })
    expect(formatDamageDealt('20001000000000000')).toBe('2경 1조')

    // 상한 초과 및 비정상 입력 거부
    expect(parseDamageDealtInputs({ gyeong: '10000', jo: '0', eok: '0', man: '0' })).toEqual({
      ok: false
    })
    expect(
      parseDamageDealtInputs({ gyeong: '9999', jo: '9999', eok: '9999', man: '10000' })
    ).toEqual({ ok: false })
    expect(parseDamageDealtInputs({ gyeong: '-1', jo: '', eok: '', man: '' })).toEqual({
      ok: false
    })
    expect(parseDamageDealtInputs({ gyeong: '', jo: '1.5', eok: '', man: '' })).toEqual({
      ok: false
    })
    expect(parseDamageDealtInputs({ gyeong: '', jo: '', eok: 'abc', man: '' })).toEqual({
      ok: false
    })

    // 정규화·포맷 경계 검증
    expect(normalizeDamageDealt('00010000')).toBe('10000')
    expect(normalizeDamageDealt('')).toBeUndefined()
    expect(normalizeDamageDealt('0')).toBeUndefined()
    expect(normalizeDamageDealt('abc')).toBeUndefined()
    expect(normalizeDamageDealt(null)).toBeUndefined()

    expect(formatDamageDealt('12500000000300000')).toBe('1경 2500조 30만')
    expect(formatDamageDealt('850400000000000')).toBe('850조 4000억')
    expect(formatDamageDealt('15000')).toBe('1만 5000')
    expect(formatDamageDealt(undefined)).toBeNull()
    expect(formatDamageDealt('0')).toBeNull()
  })
})
