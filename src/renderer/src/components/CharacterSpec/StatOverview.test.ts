import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CharacterStatResponse, OtherStatResponse } from '@shared/types'
import StatOverview from './StatOverview'

/* 스탯 개요의 기타 능력치 카드 (테스트 환경이 node라 정적 렌더링 문자열을 본다) */

const stat = {
  date: '2026-11-27T00:00+09:00',
  character_class: '플레임위자드',
  final_stat: [{ stat_name: '전투력', stat_value: '100000000' }],
  remain_ap: 0
} as unknown as CharacterStatResponse

function render(otherStat: OtherStatResponse | null): string {
  return renderToStaticMarkup(
    createElement(StatOverview, {
      data: stat,
      basic: null,
      popularity: null,
      overallRanking: null,
      worldRanking: null,
      classRanking: null,
      worldClassRanking: null,
      character: null,
      otherStat
    })
  )
}

describe('스탯 개요 기타 능력치', () => {
  it('마스터라벨 플러스 효과를 묶음 제목과 +값으로 보여 준다', () => {
    const html = render({
      date: null,
      other_stat: [
        {
          other_stat_type: '[마스터라벨 플러스] 전투 플러스',
          stat_info: [
            { stat_name: '공격력', stat_value: '60' },
            { stat_name: 'HP', stat_value: '7000' }
          ]
        }
      ]
    })
    expect(html).toContain('data-other-stat')
    expect(html).toContain('기타 능력치')
    expect(html).toContain('[마스터라벨 플러스] 전투 플러스')
    expect(html).toContain('+60')
    expect(html).toContain('+7,000')
  })

  it('효과가 없으면(other_stat: null) 카드를 그리지 않는다', () => {
    expect(render({ date: null, other_stat: null })).not.toContain('data-other-stat')
    expect(render(null)).not.toContain('data-other-stat')
  })
})
