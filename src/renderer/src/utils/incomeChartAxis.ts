import type { BarData } from './incomePage'

/** 이 값보다 큰 막대(75% 지점 막대의 배수)는 이상치로 보고 축 단절 위쪽 띠에 따로 그린다 */
export const OUTLIER_RATIO = 3
/** 축 단절 위(아래)쪽 띠 높이(px). 이상치 막대 끝과 눈금 두 개가 들어간다 */
export const BREAK_BAND_H = 56
/** 축 단절 표시가 차지하는 높이(px). 단절 위아래 눈금 글자가 겹치지 않는 간격 */
export const BREAK_GAP_H = 18
/** 일반 구간 눈금 사이 최소 간격(px). 이보다 좁으면 눈금 단위를 한 단계 키운다 */
const MIN_TICK_GAP_PX = 24

export interface IncomeChartAxisBreak {
  /** 절단선 가운데의 0 기준선부터 길이(px, 위쪽 양수·아래쪽 음수) */
  center: number
  /** 절단선 높이(px) */
  height: number
}

export interface IncomeChartAxis {
  /** 0 기준선 위쪽 높이(px) */
  topH: number
  /** 0 기준선 아래쪽 높이(px) */
  bottomH: number
  /** 위에서 아래로 정렬된 눈금 값 (0 포함) */
  ticks: number[]
  /** 축 단절 위치 (없으면 빈 배열) */
  breaks: IncomeChartAxisBreak[]
  /** 값 → 0 기준선에서의 길이(px). 음수 값은 음수 길이 */
  toLength: (value: number) => number
}

function getNiceTickStep(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  const normalized = value / magnitude
  const step = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1
  return step * magnitude
}

/** 1·2·5 단위에서 다음으로 큰 눈금 단위 (1→2→5→10) */
function nextTickStep(step: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(step))
  const normalized = Math.round(step / magnitude)
  return (normalized === 1 ? 2 : normalized === 2 ? 5 : 10) * magnitude
}

/** 한쪽(양수 또는 손실) 방향의 축 구간 */
interface SideScale {
  /** 일반 구간 끝 값 (0이면 이 방향에 막대가 없음) */
  normalMax: number
  /** 이상치 띠. 없으면 null */
  band: { from: number; to: number } | null
}

/** 이상치 띠의 시작·끝 값을 이상치 범위를 덮는 눈금 단위로 정한다 */
function buildBand(outliers: number[], normalMax: number): { from: number; to: number } {
  const low = Math.min(...outliers) * 0.9
  const high = Math.max(...outliers) * 1.05
  const step = getNiceTickStep(Math.max(high - low, high * 0.1) / 2)
  const to = Math.ceil(high / step) * step
  const from = Math.max(Math.floor(low / step) * step, normalMax)
  return { from, to: Math.max(to, from + step) }
}

/** 한 방향 값 목록으로 일반 구간 끝과 이상치 띠를 정한다 */
function buildSide(values: number[], threshold: number, tickStep: number): SideScale {
  const normal = values.filter((v) => v <= threshold)
  const outliers = values.filter((v) => v > threshold)
  const normalPeak = normal.length > 0 ? Math.max(...normal) : 0
  const normalMax = normalPeak > 0 ? Math.ceil((normalPeak * 1.1) / tickStep) * tickStep : 0
  if (outliers.length === 0) return { normalMax, band: null }
  // 이상치만 있는 방향이면 일반 구간을 한 칸 둬서 0 기준선 바로 위에서 절단선이 시작하지 않게 한다
  const safeNormalMax = Math.max(normalMax, tickStep)
  return { normalMax: safeNormalMax, band: buildBand(outliers, safeNormalMax) }
}

/** 한 방향의 값 → 길이 변환. normalH는 일반 구간 높이. 일반 구간을 넘는 값은 절단선 위 띠에 그린다 */
function sideLength(value: number, side: SideScale, normalH: number): number {
  if (side.normalMax <= 0) return 0
  if (!side.band || value <= side.normalMax) return (value / side.normalMax) * normalH
  const { from, to } = side.band
  const ratio = Math.min(Math.max((value - from) / (to - from), 0), 1)
  return normalH + BREAK_GAP_H + ratio * BREAK_BAND_H
}

/**
 * 수익 추이 차트의 세로축을 전체 기간 데이터로 한 번 만든다 (구간을 넘겨도 축이 바뀌지 않는다).
 * 다른 주보다 훨씬 큰 값(수익·손실 모두)이 있으면 축을 끊고(물결 절단선) 그 위(아래) 좁은 띠에 큰 값을 그려,
 * 일반 막대가 차트 높이 대부분을 쓰게 한다.
 */
export function buildIncomeChartAxis(data: BarData[], chartH: number): IncomeChartAxis {
  const positives = data
    .map((d) =>
      Math.max(d.crystalIncome + d.dropIncome + Math.max(d.ledgerNet, 0), d.expectedIncome ?? 0)
    )
    .filter((v) => v > 0)
  const negatives = data.map((d) => -Math.min(d.ledgerNet, 0)).filter((v) => v > 0)

  // 75% 지점 크기를 '보통' 막대로 보고, 그 배수를 넘는 값을 이상치로 본다
  const magnitudes = [...positives, ...negatives].sort((a, b) => a - b)
  const typical = magnitudes.length > 0 ? magnitudes[Math.floor((magnitudes.length - 1) * 0.75)] : 0
  const threshold = typical * OUTLIER_RATIO
  const normalPeak = Math.max(0, ...magnitudes.filter((v) => v <= threshold))
  const bandSpace = (side: SideScale): number => (side.band ? BREAK_GAP_H + BREAK_BAND_H : 0)

  // 축 단절 띠가 생기면 일반 구간 높이가 줄어드므로, 눈금 글자가 붙지 않을 때까지 눈금 단위를 키운다
  let tickStep = getNiceTickStep(Math.max(normalPeak * 1.1, 1) / 4)
  let top: SideScale
  let bottom: SideScale
  let normalSpace: number
  for (let attempt = 0; ; attempt++) {
    top = buildSide(positives, threshold, tickStep)
    bottom = buildSide(negatives, threshold, tickStep)
    if (top.normalMax <= 0) top.normalMax = tickStep // 막대가 없어도 위쪽 한 칸은 남긴다
    normalSpace = Math.max(chartH - bandSpace(top) - bandSpace(bottom), 1)
    const stepPx = normalSpace / ((top.normalMax + bottom.normalMax) / tickStep)
    if (stepPx >= MIN_TICK_GAP_PX || attempt >= 6) break
    tickStep = nextTickStep(tickStep)
  }
  const topNormalH = (top.normalMax / (top.normalMax + bottom.normalMax)) * normalSpace
  const bottomNormalH = normalSpace - topNormalH

  const toLength = (value: number): number =>
    value >= 0 ? sideLength(value, top, topNormalH) : -sideLength(-value, bottom, bottomNormalH)

  const ticks: number[] = []
  // 띠 시작 값이 일반 구간 끝과 같으면 같은 값 눈금이 두 번 생기므로 일반 구간 쪽만 남긴다
  if (top.band) ticks.push(top.band.to, ...(top.band.from > top.normalMax ? [top.band.from] : []))
  for (let value = top.normalMax; value > -bottom.normalMax - tickStep / 2; value -= tickStep) {
    ticks.push(Number(value.toFixed(6)))
  }
  if (bottom.band) {
    ticks.push(...(bottom.band.from > bottom.normalMax ? [-bottom.band.from] : []), -bottom.band.to)
  }

  const breaks: IncomeChartAxisBreak[] = []
  if (top.band) breaks.push({ center: topNormalH + BREAK_GAP_H / 2, height: BREAK_GAP_H })
  if (bottom.band) breaks.push({ center: -(bottomNormalH + BREAK_GAP_H / 2), height: BREAK_GAP_H })

  return {
    topH: topNormalH + bandSpace(top),
    bottomH: bottomNormalH + bandSpace(bottom),
    ticks,
    breaks,
    toLength
  }
}
