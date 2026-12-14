import { formatMeso } from './incomeCalculator'
import { formatAchievementPercent, getClearBarState, type WeeklyClearProgress } from './dashboard'
import { roundedRectPath } from './canvasShape'
import {
  PANEL_CONTENT_TOP,
  PANEL_PADDING,
  PANEL_TITLE_BASELINE,
  RANK_ROW_HEIGHT,
  SHARE_BODY_TOP,
  SHARE_COLOR,
  SHARE_CONTENT_WIDTH,
  SHARE_FOOTER_HEIGHT,
  SHARE_GAP,
  SHARE_LEFT,
  SHARE_THEME,
  createShareCanvas,
  drawBanner,
  drawBar,
  drawFooter,
  drawPanel,
  drawPanelTitle,
  drawRankRows,
  drawText,
  fitTextSize,
  loadShareImage,
  measureShareText,
  type ShareCanvas
} from './shareCanvas'

/**
 * 대시보드 이번 주 실현 수익 공유 이미지
 * - 배너 아래에 주간·월간·일간 카드, 그 아래 왼쪽은 진행 바와 주차별 추세, 오른쪽은 캐릭터별 실현 수익
 */
const THEME = SHARE_THEME.live
const STAT_HEIGHT = 108
const COLUMN_TOP = SHARE_BODY_TOP + STAT_HEIGHT + SHARE_GAP
const COLUMN_WIDTH = (SHARE_CONTENT_WIDTH - SHARE_GAP) / 2
const CHARACTER_ROW_LIMIT = 6
const MORE_HEIGHT = 20
/** 진행 바 두 줄 (라벨 + 바) */
const PROGRESS_ROW_HEIGHT = 50
const PROGRESS_HEIGHT = PROGRESS_ROW_HEIGHT * 2
const TREND_WEEK_LIMIT = 8
/** 추세 제목 · 막대 위 금액 · 주차 글자를 뺀 막대만의 최소 높이 */
const TREND_MIN_BAR_HEIGHT = 64
const TREND_EXTRA_HEIGHT = 85
const PANEL_BOTTOM = 20

export interface WeeklyShareData {
  displayName: string
  /** 설정의 앱 글꼴 이름 (없으면 맑은 고딕) */
  fontFamily?: string | null
  avatarDataUrl: string
  /** 주차 표기 (예: 9/17~9/23) */
  weekLabel: string
  /** 몇 월 몇 번째 주차인지 (예: 10월 3주차) — 이름 아래 칩으로 보여 준다. 비어 있으면 생략 */
  weekNthLabel?: string

  clearedIncome: number
  expectedIncome: number
  clearedWeeklyBossIncome: number
  clearedMonthlyBossIncome: number
  clearedDailyIncome: number

  /** 이번 주 보스 클리어 현황 (대시보드 실현 수익 카드와 같은 값) */
  clear: WeeklyClearProgress

  /** 캐릭터별 실현 수익 (수익 높은 순, 수익 0인 캐릭터는 제외해서 전달) */
  characters?: WeeklyShareCharacter[]

  /** 주차별 실현 수익 추세 (오래된 주차부터, 마지막이 이번 주) */
  weeklyTrend?: WeeklyShareTrendPoint[]
}

export interface WeeklyShareTrendPoint {
  /** 주차 시작일 표기 (예: 9/11) */
  label: string
  income: number
}

export interface WeeklyShareCharacter {
  name: string
  income: number
  /** 캐릭터 이미지 (없거나 이름을 가리면 사람 모양) */
  avatarUrl?: string | null
}

export async function createWeeklyShareImage(data: WeeklyShareData): Promise<string> {
  const allCharacters = data.characters ?? []
  const rows = allCharacters.slice(0, CHARACTER_ROW_LIMIT)
  const hiddenCount = allCharacters.length - rows.length
  // 비교할 과거 주차가 없으면 추세 그래프를 그리지 않는다
  const trend = (data.weeklyTrend ?? []).slice(-TREND_WEEK_LIMIT)
  const hasTrend = trend.length >= 2

  // 두 카드 중 내용이 긴 쪽에 맞춰 높이를 정한다
  const progressHeight =
    PANEL_PADDING +
    PROGRESS_HEIGHT +
    (hasTrend ? TREND_EXTRA_HEIGHT + TREND_MIN_BAR_HEIGHT : -12) +
    PANEL_BOTTOM
  const characterHeight =
    rows.length === 0
      ? 0
      : PANEL_CONTENT_TOP +
        rows.length * RANK_ROW_HEIGHT +
        (hiddenCount > 0 ? MORE_HEIGHT : 0) +
        PANEL_BOTTOM -
        8
  const columnHeight = Math.max(progressHeight, characterHeight)
  const height = COLUMN_TOP + columnHeight + SHARE_FOOTER_HEIGHT

  const [share, images] = await Promise.all([
    createShareCanvas(THEME, height, data.fontFamily),
    Promise.all(rows.map((row) => loadShareImage(row.avatarUrl)))
  ])

  await drawBanner(share, {
    displayName: data.displayName,
    avatarDataUrl: data.avatarDataUrl,
    title: '이번 주 실현 수익',
    periodChip: data.weekNthLabel,
    period: data.weekLabel,
    amountLabel: '클리어 보스 기준',
    amount: data.clearedIncome
  })
  drawStats(share, data)

  const leftWidth = rows.length > 0 ? COLUMN_WIDTH : SHARE_CONTENT_WIDTH
  drawPanel(share, SHARE_LEFT, COLUMN_TOP, leftWidth, columnHeight)
  drawProgress(share, data, leftWidth)
  if (hasTrend) drawTrend(share, trend, leftWidth, COLUMN_TOP + columnHeight)

  if (rows.length > 0) {
    const x = SHARE_LEFT + COLUMN_WIDTH + SHARE_GAP
    drawPanel(share, x, COLUMN_TOP, COLUMN_WIDTH, columnHeight)
    drawPanelTitle(share, '캐릭터별 실현 수익', x, COLUMN_TOP)
    drawRankRows(
      share,
      rows.map((row, index) => ({ name: row.name, amount: row.income, image: images[index] })),
      {
        x: x + PANEL_PADDING,
        y: COLUMN_TOP + PANEL_CONTENT_TOP,
        width: COLUMN_WIDTH - PANEL_PADDING * 2,
        color: THEME.accent,
        kind: 'character'
      }
    )
    if (hiddenCount > 0) {
      drawText(
        share,
        `외 ${hiddenCount}명`,
        x + COLUMN_WIDTH - PANEL_PADDING,
        COLUMN_TOP + PANEL_CONTENT_TOP + rows.length * RANK_ROW_HEIGHT + 10,
        { size: 14, color: SHARE_COLOR.muted, align: 'right' }
      )
    }
  }

  drawFooter(share, height)
  return share.canvas.toDataURL('image/png')
}

/**
 * 월간 처치 표기
 * - 이번 달에 이미 잡아 잠긴 보스는 이번 주에 잡을 수 없으므로 분모에서 뺀다
 * - 남은 월간 보스가 없으면 0/0 대신 완료로 표시한다
 */
function monthlyCountText({ monthly }: WeeklyClearProgress): string {
  return monthly.total === 0 ? '완료' : `${monthly.done}/${monthly.total}`
}

/** 주간 / 월간 / 일간 카드: 처치 수, 실현 수익, 처치 비율 바 */
function drawStats(share: ShareCanvas, data: WeeklyShareData): void {
  const { weekly, monthly, daily } = data.clear
  const stats = [
    {
      label: '주간 보스',
      count: `${weekly.done}/${weekly.total}`,
      ratio: weekly.total > 0 ? weekly.done / weekly.total : 0,
      income: data.clearedWeeklyBossIncome
    },
    {
      label: '월간 보스',
      count: monthlyCountText(data.clear),
      ratio: monthly.total > 0 ? monthly.done / monthly.total : 1,
      income: data.clearedMonthlyBossIncome
    }
  ]
  if (daily.bosses > 0) {
    // 일간은 이번 주 처치 횟수 / 최대 횟수(보스 수 × 7일) — 실현 수익과 같은 기준
    stats.push({
      label: '일간 보스',
      count: `${daily.done}/${daily.total}회`,
      ratio: daily.total > 0 ? daily.done / daily.total : 0,
      income: data.clearedDailyIncome
    })
  }

  const width = (SHARE_CONTENT_WIDTH - SHARE_GAP * (stats.length - 1)) / stats.length
  stats.forEach((stat, index) => {
    const x = SHARE_LEFT + index * (width + SHARE_GAP)
    const left = x + PANEL_PADDING
    const right = x + width - PANEL_PADDING
    drawPanel(share, x, SHARE_BODY_TOP, width, STAT_HEIGHT)
    drawText(share, stat.label, left, SHARE_BODY_TOP + 33, { size: 15, color: SHARE_COLOR.muted })
    drawText(share, stat.count, right, SHARE_BODY_TOP + 33, {
      size: 15,
      bold: true,
      color: THEME.accentInk,
      align: 'right'
    })
    const incomeText = formatMeso(stat.income)
    drawText(share, incomeText, left, SHARE_BODY_TOP + 68, {
      size: fitTextSize(share, incomeText, right - left, 28, true),
      bold: true,
      color: SHARE_COLOR.text
    })
    drawBar(share, left, SHARE_BODY_TOP + 83, right - left, 6, stat.ratio, THEME.accent)
  })
}

/** 보스 클리어 · 수익 달성률 진행 바 */
function drawProgress(share: ShareCanvas, data: WeeklyShareData, panelWidth: number): void {
  // 이번 주 처치 기준 (잠긴 월간 보스는 빼고, 일간은 처치 횟수로 센다)
  const { clear } = data
  // 실현 수익이 예상 수익에 닿으면 남은 클리어가 수익을 늘리지 않으므로 가득 채운다 (대시보드와 같은 규칙)
  const clearBar = getClearBarState(clear, data.clearedIncome, data.expectedIncome)
  const incomeRatio = data.expectedIncome > 0 ? data.clearedIncome / data.expectedIncome : 0
  const clearText =
    clearBar.incomeComplete && clear.done < clear.total
      ? `완료 (${clear.done}/${clear.total})`
      : `${clear.done}/${clear.total}`

  const rows = [
    {
      label: '이번 주 보스 클리어',
      value: `${clearText}${clear.monthly.locked ? ` • 잠금 ${clear.monthly.locked}` : ''}`,
      ratio: clearBar.ratio
    },
    {
      label: '수익 달성률',
      value: formatAchievementPercent(incomeRatio * 100),
      ratio: incomeRatio
    }
  ]
  const left = SHARE_LEFT + PANEL_PADDING
  const right = SHARE_LEFT + panelWidth - PANEL_PADDING
  rows.forEach((row, index) => {
    const baseline = COLUMN_TOP + PANEL_TITLE_BASELINE + index * PROGRESS_ROW_HEIGHT
    const size = 16
    drawText(share, row.label, left, baseline, { size, bold: true, color: SHARE_COLOR.text })
    drawText(share, row.value, right, baseline, {
      size,
      bold: true,
      color: THEME.accentInk,
      align: 'right'
    })
    drawBar(share, left, baseline + 11, right - left, 10, row.ratio, THEME.accent)
  })
}

/** 주차별 실현 수익 막대그래프 (마지막 막대가 이번 주). 카드에 남는 높이를 막대가 채운다 */
function drawTrend(
  share: ShareCanvas,
  trend: WeeklyShareTrendPoint[],
  panelWidth: number,
  panelBottom: number
): void {
  const { ctx } = share
  const left = SHARE_LEFT + PANEL_PADDING
  const width = panelWidth - PANEL_PADDING * 2
  const right = left + width
  const current = trend[trend.length - 1]
  const previous = trend[trend.length - 2]

  const dividerY = COLUMN_TOP + PANEL_PADDING + PROGRESS_HEIGHT + 6
  ctx.fillStyle = SHARE_COLOR.line
  ctx.fillRect(left, dividerY, width, 1)

  const titleBaseline = dividerY + 29
  drawText(share, `최근 ${trend.length}주 추세`, left, titleBaseline, {
    size: 16,
    bold: true,
    color: SHARE_COLOR.text
  })
  // 지난주 대비 증감 (지난주가 0이면 비율을 낼 수 없어 생략한다)
  if (previous.income > 0) {
    const diffPercent = Math.round((current.income / previous.income - 1) * 100)
    const isUp = diffPercent >= 0
    drawText(
      share,
      `지난주 대비 ${isUp ? '▲' : '▼'} ${Math.abs(diffPercent)}%`,
      right,
      titleBaseline,
      {
        size: 14,
        bold: true,
        color: isUp ? THEME.accentInk : SHARE_COLOR.muted,
        align: 'right'
      }
    )
  }

  const labelBaseline = panelBottom - PANEL_BOTTOM
  const chartBottom = labelBaseline - 18
  // 가장 높은 막대 위에 이번 주 금액이 들어갈 자리를 남긴다
  const chartHeight = chartBottom - (titleBaseline + 32)
  const gap = 10
  const barWidth = Math.min(64, (width - gap * (trend.length - 1)) / trend.length)
  const step = trend.length > 1 ? (width - barWidth) / (trend.length - 1) : 0
  const maxIncome = Math.max(...trend.map((point) => point.income))

  const barHeights = trend.map(({ income }) =>
    Math.max(maxIncome > 0 ? (income / maxIncome) * chartHeight : 0, 4)
  )

  trend.forEach((point, index) => {
    const barHeight = barHeights[index]
    const x = left + index * step
    const isCurrent = index === trend.length - 1
    ctx.fillStyle = isCurrent ? THEME.accent : THEME.accentSoft
    roundedRectPath(ctx, x, chartBottom - barHeight, barWidth, barHeight, 7)
    ctx.fill()
    drawText(share, point.label, x + barWidth / 2, labelBaseline, {
      size: 12,
      bold: isCurrent,
      color: isCurrent ? SHARE_COLOR.text : SHARE_COLOR.muted,
      align: 'center'
    })
    if (isCurrent) {
      // 금액이 걸치는 옆 막대보다도 위에 쓴다 (이번 주 막대가 낮으면 옆 막대와 겹친다)
      const amountText = formatMeso(point.income)
      const amountLeft = right - measureShareText(share, amountText, 13, true) - 4
      const coveredHeight = Math.max(
        ...barHeights.filter((_, other) => left + other * step + barWidth > amountLeft)
      )
      drawText(share, amountText, right, chartBottom - coveredHeight - 8, {
        size: 13,
        bold: true,
        color: THEME.accentInk,
        align: 'right'
      })
    }
  })
}
