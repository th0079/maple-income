import { describe, expect, it } from 'vitest'
import type { OtherStatResponse } from '@shared/types'
import { toOtherStatGroups } from './otherStat'

describe('기타 능력치 영향 요소', () => {
  it('마스터라벨 플러스 응답을 종류별 묶음으로 바꾼다 (2026-11-28 실제 응답 모양)', () => {
    const response: OtherStatResponse = {
      date: null,
      other_stat: [
        {
          other_stat_type: '[마스터라벨 플러스] 전투 플러스',
          stat_info: [
            { stat_name: '공격력', stat_value: '60' },
            { stat_name: 'STR', stat_value: '140' },
            { stat_name: 'HP', stat_value: '7000' }
          ]
        }
      ]
    }
    expect(toOtherStatGroups(response)).toEqual([
      {
        title: '[마스터라벨 플러스] 전투 플러스',
        stats: [
          { name: '공격력', value: '60' },
          { name: 'STR', value: '140' },
          { name: 'HP', value: '7000' }
        ]
      }
    ])
  })

  it('효과가 0이거나 비어 있는 줄을 빼고, 남는 줄이 없는 묶음은 뺀다', () => {
    const response: OtherStatResponse = {
      date: '2026-11-27T00:00+09:00',
      other_stat: [
        {
          other_stat_type: '[마스터라벨 플러스] 성장 플러스',
          stat_info: [
            { stat_name: '추가 경험치 획득', stat_value: '0' },
            { stat_name: '공격력', stat_value: '' }
          ]
        },
        {
          other_stat_type: '새 종류',
          stat_info: [
            { stat_name: '보스 몬스터 데미지', stat_value: '0%' },
            { stat_name: '메소 획득량', stat_value: '5%' }
          ]
        }
      ]
    }
    expect(toOtherStatGroups(response)).toEqual([
      { title: '새 종류', stats: [{ name: '메소 획득량', value: '5%' }] }
    ])
  })

  it('응답이 없거나 칸이 null·잘못된 모양이면 빈 목록', () => {
    expect(toOtherStatGroups(null)).toEqual([])
    expect(toOtherStatGroups({ date: null, other_stat: null })).toEqual([])
    expect(toOtherStatGroups({ date: null, other_stat: [] })).toEqual([])
    expect(
      toOtherStatGroups({
        date: null,
        other_stat: [
          { other_stat_type: '', stat_info: [{ stat_name: '공격력', stat_value: '1' }] },
          { other_stat_type: '이름만', stat_info: null }
        ]
      })
    ).toEqual([])
  })
})
