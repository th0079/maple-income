import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Cylinder3DDonutChart from './Cylinder3DDonutChart'

/* 도넛 조각 강조 (테스트 환경이 node라 정적 렌더링 문자열을 본다) */

const data = [
  { name: '사냥', value: 60, color: '#10b981' },
  { name: '아이템 판매', value: 40, color: '#3b82f6' }
]

/** 조각 면(안쪽 벽·바깥 벽·윗면)마다 투명도, 그린 순서대로 */
function opacities(selectedCategory: string | null): string[] {
  const html = renderToStaticMarkup(
    createElement(Cylinder3DDonutChart, { data, total: 100, type: 'income', selectedCategory })
  )
  return [...html.matchAll(/<path[^>]*opacity:([\d.]+)/g)].map((m) => m[1])
}

describe('도넛 조각 강조', () => {
  it('고른 카테고리가 있으면 그 조각만 또렷하고 나머지는 옅게', () => {
    const selected = opacities('사냥')
    // 안쪽 벽·바깥 벽·윗면 순서로 조각마다 하나씩 (사냥, 아이템 판매)
    expect(selected.filter((o) => o === '1').length).toBeGreaterThan(0)
    expect(selected).toContain('0.3')
    expect(selected).toContain('0.25')
    expect(selected.filter((o) => Number(o) < 1).length).toBe(selected.length / 2)
  })

  it('고른 카테고리가 없거나 이 도넛에 없으면 모두 또렷하게', () => {
    expect(opacities(null).every((o) => o === '1')).toBe(true)
    expect(opacities('주화 판매').every((o) => o === '1')).toBe(true)
  })
})
