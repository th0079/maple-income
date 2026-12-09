import { describe, expect, it } from 'vitest'
import type { CharacterProgressSnapshot } from '@shared/types'
import {
  buildCharacterHistoryPrediction,
  fillExpRateFromKnownLevels,
  mergeHistoryRecords,
  selectLocalHistoryRecords,
  snapshotToHistoryRecord,
  type CharacterHistoryRecord
} from './characterHistory'

function record(
  date: string,
  source: CharacterHistoryRecord['source'],
  fields: Partial<CharacterHistoryRecord> = {}
): CharacterHistoryRecord {
  return {
    id: `${date}-${source}`,
    characterId: 'char',
    characterName: '제로캐릭',
    ocid: source === 'api' ? 'new' : 'old',
    recordedAt: `${date}T12:00:00+09:00`,
    level: 285,
    expRate: null,
    characterExp: null,
    combatPower: null,
    unionLevel: null,
    artifactLevel: null,
    source,
    ...fields
  }
}

function snapshot(fields: Partial<CharacterProgressSnapshot>): CharacterProgressSnapshot {
  return {
    id: 's',
    characterId: 'deleted-challengers-record',
    characterName: '제로캐릭',
    ocid: 'old',
    recordedAt: '2026-08-20T05:57:18.557Z',
    level: 285,
    expRate: 1.5,
    characterExp: 1_259_102_632_616,
    combatPower: 120_000_000,
    unionLevel: null,
    ...fields
  }
}

describe('히스토리 기록 합치기', () => {
  it('같은 날은 현재 ocid API > 저장된 스냅샷 > 리프 전 랭킹 순으로 고른다', () => {
    const merged = mergeHistoryRecords(
      [record('2026-09-05', 'ranking'), record('2026-09-10', 'api', { expRate: 5.118 })],
      [record('2026-09-05', 'local', { combatPower: 1 }), record('2026-09-10', 'local')]
    )
    expect(merged.map((item) => [item.recordedAt.slice(0, 10), item.source])).toEqual([
      ['2026-09-05', 'local'],
      ['2026-09-10', 'api']
    ])
  })

  it('날짜순으로 정렬한다', () => {
    const merged = mergeHistoryRecords(
      [record('2026-09-10', 'api'), record('2026-08-01', 'ranking')],
      []
    )
    expect(merged.map((item) => item.recordedAt.slice(0, 10))).toEqual(['2026-08-01', '2026-09-10'])
  })
})

describe('리프 전 경험치 % 채우기', () => {
  it('같은 레벨의 누적 경험치·%로 필요 경험치를 역산해 랭킹 기록의 %를 채운다', () => {
    const required = 87_000_000_000_000
    const filled = fillExpRateFromKnownLevels([
      record('2026-09-05', 'ranking', { characterExp: required * 0.05 }),
      record('2026-09-10', 'api', { expRate: 10, characterExp: required * 0.1 })
    ])
    expect(filled[0].expRate).toBeCloseTo(5, 3)
    expect(filled[1].expRate).toBe(10)
  })

  it('필요 경험치를 모르는 레벨은 비워 둔다', () => {
    const filled = fillExpRateFromKnownLevels([
      record('2026-07-01', 'ranking', { level: 270, characterExp: 1_000 }),
      record('2026-09-10', 'api', { expRate: 10, characterExp: 1_000_000 })
    ])
    expect(filled[0].expRate).toBeNull()
  })
})

describe('저장된 스냅샷 고르기', () => {
  it('현재·리프 전 ocid 또는 같은 캐릭터 ID의 조회 날짜 스냅샷만 고른다', () => {
    const snapshots = [
      snapshot({ id: 'old-ocid' }),
      snapshot({ id: 'other-date', recordedAt: '2026-08-25T03:00:00.000Z' }),
      snapshot({ id: 'same-id', ocid: 'unknown', characterId: 'char' }),
      snapshot({ id: 'stranger', ocid: 'someone', characterId: 'x' })
    ]
    const selected = selectLocalHistoryRecords({ id: 'char', ocid: 'new' }, ['old'], snapshots, [
      '2026-08-20'
    ])
    expect(selected.map((item) => item.id)).toEqual(['old-ocid', 'same-id'])
    expect(selected[0].source).toBe('local')
  })

  it('저장된 전투력 0은 값 없음으로 바꾼다', () => {
    expect(snapshotToHistoryRecord(snapshot({ combatPower: 0 })).combatPower).toBeNull()
  })

  it('저장된 아티팩트 레벨을 옮기고, 넣기 전 스냅샷은 값 없음', () => {
    expect(snapshotToHistoryRecord(snapshot({ unionArtifactLevel: 51 })).artifactLevel).toBe(51)
    expect(snapshotToHistoryRecord(snapshot({})).artifactLevel).toBeNull()
  })
})

describe('경험치 예측', () => {
  it('레벨을 모르는 빈 응답이나 경험치 %가 없는 날은 건너뛴다', () => {
    const prediction = buildCharacterHistoryPrediction([
      { level: 285, expRate: null, recordedAt: '2026-09-08T12:00:00+09:00' },
      { level: 285, expRate: 5, recordedAt: '2026-09-10T12:00:00+09:00' },
      { level: 285, expRate: 7, recordedAt: '2026-09-11T12:00:00+09:00' }
    ])
    expect(prediction?.avgGain).toBeCloseTo(2)
  })

  it('비교할 날이 부족하면 예측하지 않는다', () => {
    expect(
      buildCharacterHistoryPrediction([
        { level: 285, expRate: null, recordedAt: '2026-09-08T12:00:00+09:00' },
        { level: 285, expRate: 5, recordedAt: '2026-09-10T12:00:00+09:00' }
      ])
    ).toBeNull()
  })
})
