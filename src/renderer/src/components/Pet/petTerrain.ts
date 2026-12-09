import { TREND_VIEW_HEIGHT, TREND_VIEW_WIDTH, sampleTrendCurve } from '../../utils/dashboard'
import type { PetArea, Platform } from './petPhysics'

/**
 * 수익 추세 그래프를 펫이 걷는 지면으로 바꾼다 (DOM과 무관한 순수 함수).
 * 그래프는 카드 아래쪽 띠(기존 추세 그래프와 같은 h-24)에 그려지고, 펫은 그 윗선을 밟는다.
 */

/** 그래프가 없을 때(시세 미설정·기록 부족) 쓰는 완만한 언덕 */
export const DEFAULT_TERRAIN_VALUES = [3, 5, 4, 6, 4.5, 6.5, 5.5]
/** 지면 띠 높이 (px) */
export const TERRAIN_BAND_HEIGHT = 96

export interface TerrainPoint {
  x: number
  y: number
}

export interface Terrain {
  /** 지면 윗선 (px, 왼쪽→오른쪽) */
  points: TerrainPoint[]
  /** x에서 지면 높이 (영역 밖 x는 양 끝 높이) */
  heightAt: (x: number) => number
  /** 펫 물리에 넘기는 바닥 */
  floor: Platform
  area: PetArea
}

/** 왼쪽→오른쪽 점들 사이를 직선으로 이어 x에서의 y */
export function interpolateHeight(points: TerrainPoint[], x: number): number {
  if (points.length === 0) return 0
  if (x <= points[0].x) return points[0].y
  const last = points[points.length - 1]
  if (x >= last.x) return last.y
  let low = 0
  let high = points.length - 1
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (points[middle].x <= x) low = middle
    else high = middle
  }
  const a = points[low]
  const b = points[high]
  const t = b.x === a.x ? 0 : (x - a.x) / (b.x - a.x)
  return a.y + (b.y - a.y) * t
}

/**
 * 카드 크기(width×height)에 맞춘 지면. 값이 2개 미만이면 기본 언덕을 쓴다. 크기가 0이면 null
 */
export function buildTerrain(
  values: number[],
  width: number,
  height: number,
  bandHeight: number = TERRAIN_BAND_HEIGHT
): Terrain | null {
  if (width <= 0 || height <= 0) return null
  const source = values.length >= 2 ? values : DEFAULT_TERRAIN_VALUES
  const band = Math.min(bandHeight, height)
  const bandTop = height - band
  const points = sampleTrendCurve(source).map((point) => ({
    x: (point.x / TREND_VIEW_WIDTH) * width,
    y: bandTop + (point.y / TREND_VIEW_HEIGHT) * band
  }))
  const heightAt = (x: number): number => interpolateHeight(points, x)
  return {
    points,
    heightAt,
    floor: { left: 0, right: width, top: bandTop + band / 2, surface: heightAt },
    area: { width, bottom: height }
  }
}
