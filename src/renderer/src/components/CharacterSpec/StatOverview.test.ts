import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CharacterStatResponse, OtherStatResponse, UnionArtifactResponse } from '@shared/types'
import StatOverview from './StatOverview'

/* 스탯 개요의 기타 능력치 카드 (테스트 환경이 node라 정적 렌더링 문자열을 본다) */

const stat = {
  date: '2026-11-27T00:00+09:00',
  character_class: '플레임위자드',
  final_stat: [{ stat_name: '전투력', stat_value: '100000000' }],
  remain_ap: 0
} as unknown as CharacterStatResponse

function render(
  otherStat: OtherStatResponse | null,
  data = stat,
  unionArtifact: UnionArtifactResponse | null = null
): string {
  return renderToStaticMarkup(
    createElement(StatOverview, {
      data,
      basic: null,
      popularity: null,
      overallRanking: null,
      worldRanking: null,
      classRanking: null,
      worldClassRanking: null,
      character: null,
      unionArtifact,
      otherStat
    })
  )
}

describe('스탯 개요 소수점 표시', () => {
  it('소수점이 붙어 온 값은 둘째 자리까지, 정수로 온 값은 정수로 보여 준다', () => {
    const html = render(null, {
      ...stat,
      final_stat: [
        { stat_name: '보스 몬스터 데미지', stat_value: '485.00' },
        { stat_name: '최종 데미지', stat_value: '148.5' },
        { stat_name: '방어율 무시', stat_value: '97.42' },
        { stat_name: '데미지', stat_value: '1132.00' },
        { stat_name: '크리티컬 확률', stat_value: '100' },
        { stat_name: 'STR', stat_value: '92450' },
        { stat_name: '상태이상 추가 데미지', stat_value: '0.00' }
      ]
    })
    for (const text of ['485.00%', '148.50%', '97.42%', '1,132.00%', '100%', '92,450']) {
      expect(html).toContain(`>${text}<`)
    }
    // 0은 소수점이 붙어 와도 목록에서 뺀다
    expect(html).not.toContain('상태이상 추가 데미지')
  })
})

describe('스탯 개요 재사용 대기시간 미적용', () => {
  const data = {
    ...stat,
    final_stat: [{ stat_name: '재사용 대기시간 미적용', stat_value: '7' }]
  }

  it('정수로 잘려 온 값에 아티팩트의 소수점을 되살린다', () => {
    const artifact = {
      union_artifact_effect: [{ name: '재사용 대기시간 미적용 확률 7.50% 증가', level: 10 }]
    } as UnionArtifactResponse
    expect(render(null, data, artifact)).toContain('>7.50%<')
    expect(render(null, data)).toContain('>7%<')
  })
})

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
