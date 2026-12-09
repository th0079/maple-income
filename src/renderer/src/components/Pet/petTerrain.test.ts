import { describe, expect, it } from 'vitest'
import { DEFAULT_TERRAIN_VALUES, buildTerrain, interpolateHeight } from './petTerrain'
import { sampleTrendCurve } from '../../utils/dashboard'

describe('그래프 지면', () => {
  it('추세 그래프를 카드 아래쪽 띠(96px)에 맞춰 펼친다', () => {
    const terrain = buildTerrain([10, 30, 20, 50], 440, 200)!
    expect(terrain.points[0]).toEqual({ x: 0, y: 104 + (50 / 56) * 96 })
    const last = terrain.points[terrain.points.length - 1]
    expect(last.x).toBeCloseTo(440)
    expect(last.y).toBeCloseTo(104 + (8 / 56) * 96)
    expect(terrain.area).toEqual({ width: 440, bottom: 200 })
    expect(terrain.floor).toMatchObject({ left: 0, right: 440 })
  })

  it('지면 높이는 점 사이를 이어 구하고, 양 끝 밖은 끝 높이', () => {
    const points = [
      { x: 0, y: 100 },
      { x: 10, y: 80 },
      { x: 30, y: 120 }
    ]
    expect(interpolateHeight(points, 5)).toBe(90)
    expect(interpolateHeight(points, 20)).toBe(100)
    expect(interpolateHeight(points, -50)).toBe(100)
    expect(interpolateHeight(points, 99)).toBe(120)
    const terrain = buildTerrain([10, 30, 20, 50], 440, 200)!
    expect(terrain.floor.surface!(220)).toBe(terrain.heightAt(220))
  })

  it('그래프가 없으면(값 2개 미만) 기본 언덕을 쓴다', () => {
    const fallback = buildTerrain([], 440, 200)!
    const expected = buildTerrain(DEFAULT_TERRAIN_VALUES, 440, 200)!
    expect(fallback.points).toEqual(expected.points)
    expect(fallback.points).toHaveLength(sampleTrendCurve(DEFAULT_TERRAIN_VALUES).length)
  })

  it('카드가 띠보다 낮으면 카드 높이만큼만 쓰고, 크기가 없으면 만들지 않는다', () => {
    const short = buildTerrain([1, 2], 300, 60)!
    for (const point of short.points) {
      expect(point.y).toBeGreaterThanOrEqual(0)
      expect(point.y).toBeLessThanOrEqual(60)
    }
    expect(buildTerrain([1, 2], 0, 200)).toBeNull()
  })
})
