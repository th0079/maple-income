// 캘린더 날짜 칸의 캐릭터 배치 계산 (DayCell이 쓴다 — 컴포넌트 파일은 컴포넌트만 내보내야 해서 따로 둔다)

/**
 * 가장 작은 칸(min-h 126px)에도 들어가는 줄 수 — 칸 아래 여백까지 써서 2줄이 들어간다(캐릭터 영역만 재면 몇 px 모자란다).
 * 칸 크기를 재기 전(첫 그리기·정적 렌더)에도 이 줄 수로 그린다
 */
export const DEFAULT_CHARACTER_ROWS = 2
/** 가장 작은 칸에서 한 줄에 놓는 캐릭터 수 (칸 크기를 재기 전에도 이 수로 그린다) */
export const DEFAULT_CHARACTER_COLUMNS = 3

/**
 * 길이 available 안에 들어가는 칸 수 (칸 하나 size, 칸 사이 gap). 최소 minimum —
 * 창을 늘려 날짜 칸이 커질 때만 늘린다. 재지 못했으면(0) minimum
 */
function slotsThatFit(available: number, size: number, gap: number, minimum: number): number {
  if (!(available > 0) || !(size > 0)) return minimum
  return Math.max(minimum, Math.floor((available + gap) / (size + gap)))
}

/** 높이 available 안에 들어가는 캐릭터 줄 수 (줄 높이 rowHeight, 줄 사이 gap, 최소 DEFAULT_CHARACTER_ROWS) */
export function characterRowsThatFit(available: number, rowHeight: number, gap: number): number {
  return slotsThatFit(available, rowHeight, gap, DEFAULT_CHARACTER_ROWS)
}

/** 폭 available 안에 들어가는 한 줄의 캐릭터 수 (캐릭터 폭 itemWidth, 사이 gap, 최소 DEFAULT_CHARACTER_COLUMNS) */
export function characterColumnsThatFit(available: number, itemWidth: number, gap: number): number {
  return slotsThatFit(available, itemWidth, gap, DEFAULT_CHARACTER_COLUMNS)
}

/**
 * 그릴 캐릭터 수: 칸(rows × columns)에 다 들어가면 모두, 넘치면 마지막 칸을 `+N`으로 쓰고 그 앞까지
 */
export function visibleCharacterCount(
  total: number,
  rows: number,
  columns: number = DEFAULT_CHARACTER_COLUMNS
): number {
  const slots = Math.max(1, rows) * Math.max(1, columns)
  return total > slots ? slots - 1 : total
}
