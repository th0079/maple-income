import type { Rect } from './pipPlacement'

/** 메인 창을 닫을 때 남기는 위치·크기 (최대화했으면 최대화 전 크기) */
export interface SavedWindowState extends Rect {
  maximized: boolean
}

/** 창 위쪽 이만큼(제목 줄)이 화면 안에 이 폭 이상 보여야 저장한 위치를 쓴다 */
const TITLE_BAR_HEIGHT = 32
const MIN_VISIBLE_WIDTH = 120

export function parseSavedWindowState(value: unknown): SavedWindowState | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  const numbers = [record.x, record.y, record.width, record.height]
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  const [x, y, width, height] = numbers.map((n) => Math.round(n as number))
  if (width <= 0 || height <= 0) return null
  return { x, y, width, height, maximized: record.maximized === true }
}

function overlap(a: Rect, b: Rect): { width: number; height: number } {
  return {
    width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
    height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  }
}

function clampSize(size: number, min: number, max: number): number {
  return Math.max(min, Math.min(size, max))
}

/**
 * 저장한 창 위치·크기를 지금 화면들에 맞춘다. workAreas[0]은 주 화면.
 * 제목 줄이 어느 화면에도 충분히 보이지 않으면(모니터를 뺐거나 해상도가 바뀜) 위치는 버리고 크기만 주 화면에 맞춰
 * 돌려준다(x·y 없음 — 화면 가운데에 연다). 크기는 최소 크기 이상, 그 화면 작업 영역 이하
 */
export function resolveWindowBounds(
  saved: SavedWindowState,
  workAreas: readonly Rect[],
  minSize: { width: number; height: number }
): { x?: number; y?: number; width: number; height: number } {
  const titleBar = { x: saved.x, y: saved.y, width: saved.width, height: TITLE_BAR_HEIGHT }
  const display = workAreas.find((area) => {
    const visible = overlap(titleBar, area)
    return visible.width >= MIN_VISIBLE_WIDTH && visible.height >= TITLE_BAR_HEIGHT / 2
  })
  const area = display ?? workAreas[0]
  const width = area ? clampSize(saved.width, minSize.width, area.width) : saved.width
  const height = area ? clampSize(saved.height, minSize.height, area.height) : saved.height
  return display ? { x: saved.x, y: saved.y, width, height } : { width, height }
}
