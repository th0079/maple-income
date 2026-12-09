import { formatMeso } from './incomeCalculator'
import { formatAchievementPercent, getClearBarState, type WeeklyClearProgress } from './dashboard'
import { loadImage } from './avatar'
import { roundedRectPath, truncateText } from './canvasShape'
import { SHARE_IMAGE_DEFAULT_FONT, loadShareImageFont, shareImageFontFamily } from './font'
import appLogo from '../assets/app-logo.png'

/**
 * 이번 주 수익 공유 이미지 생성
 * - 대시보드의 "이번 주 실현 수익" 카드와 같은 구성(초록 그라데이션, 칩, 진행 바)으로 그린다
 * - 외부 라이브러리 없이 canvas로 직접 그린다 (화면 캡처가 아님)
 * - 세로 간격은 SPACING 기준으로 일정하게 유지한다
 */
const WIDTH = 900
/** 바깥 여백 (명함처럼 안쪽 카드를 띄우기 위한 공간) */
const MARGIN = 26
const CARD_RADIUS = 28
const CARD_TOP = MARGIN
/** 카드 안쪽 좌우 여백 */
const PADDING = MARGIN + 38
const RIGHT = WIDTH - PADDING

/** 아래쪽 2단 영역: 왼쪽은 진행 바, 오른쪽은 캐릭터별 실현 수익 */
const LEFT_COLUMN_WIDTH = 420
const COLUMN_GAP = 40
const RIGHT_COLUMN_LEFT = PADDING + LEFT_COLUMN_WIDTH + COLUMN_GAP
const RIGHT_COLUMN_WIDTH = RIGHT - RIGHT_COLUMN_LEFT

/** 두 단이 함께 시작하는 기준선 (제목·첫 진행 바 라벨) */
const SECTION_TITLE_BASELINE = 334
/** 진행 바 한 줄: 라벨 아래 12px에 높이 10px 바, 다음 줄까지 52px */
const PROGRESS_BAR_OFFSET = 12
const PROGRESS_BAR_HEIGHT = 10
const PROGRESS_ROW_GAP = 52
/** 오른쪽 목록 첫 줄은 왼쪽 첫 진행 바와 윗변을 맞춘다 */
const CHARACTER_ROW_HEIGHT = 30
const CHARACTER_ROW_BOX_HEIGHT = CHARACTER_ROW_HEIGHT - 8
const CHARACTER_ROW_TOP = SECTION_TITLE_BASELINE + PROGRESS_BAR_OFFSET + 15
const CHARACTER_ROW_LIMIT = 6
/** 마지막 줄 아래 여백 */
const CONTENT_BOTTOM_GAP = 34

/** 왼쪽 아래 주차별 추세 그래프 */
const TREND_TITLE_BASELINE = 448
const TREND_CHART_TOP = 462
const TREND_CHART_HEIGHT = 56
const TREND_LABEL_BASELINE = TREND_CHART_TOP + TREND_CHART_HEIGHT + 18
const TREND_WEEK_LIMIT = 8

/** 그리는 동안 쓰는 글꼴 (만들 때마다 설정의 앱 글꼴로 정한다, 고르지 않았으면 맑은 고딕) */
let FONT = SHARE_IMAGE_DEFAULT_FONT
const AVATAR_SIZE = 88

export interface WeeklyShareData {
  displayName: string
  /** 설정의 앱 글꼴 이름 (없으면 맑은 고딕) */
  fontFamily?: string | null
  avatarDataUrl: string
  /** 주차 표기 (예: 9/17~9/23) */
  weekLabel: string
  /** 몇 월 몇 번째 주차인지 (예: 10월 3주차) — 이름 아래 칩으로 크게 보여 준다. 비어 있으면 생략 */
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
}

/** 두 단 중 더 긴 쪽에 맞춰 이미지 높이를 정한다 (아래 여백은 항상 같다) */
function getImageHeight(rowCount: number, hasMore: boolean, hasTrend: boolean): number {
  const progressBottom = hasTrend
    ? CARD_TOP + TREND_LABEL_BASELINE + 4
    : CARD_TOP +
      SECTION_TITLE_BASELINE +
      PROGRESS_ROW_GAP +
      PROGRESS_BAR_OFFSET +
      PROGRESS_BAR_HEIGHT
  const listBottom =
    rowCount === 0
      ? 0
      : CARD_TOP +
        CHARACTER_ROW_TOP -
        15 +
        (rowCount - 1) * CHARACTER_ROW_HEIGHT +
        CHARACTER_ROW_BOX_HEIGHT +
        (hasMore ? 24 : 0)

  return Math.max(progressBottom, listBottom) + CONTENT_BOTTOM_GAP + MARGIN
}

export async function createWeeklyShareImage(data: WeeklyShareData): Promise<string> {
  FONT = shareImageFontFamily(data.fontFamily)
  await loadShareImageFont(FONT)
  const allCharacters = data.characters ?? []
  const rows = allCharacters.slice(0, CHARACTER_ROW_LIMIT)
  const hiddenCount = allCharacters.length - rows.length
  // 비교할 과거 주차가 없으면 추세 그래프를 그리지 않는다
  const trend = (data.weeklyTrend ?? []).slice(-TREND_WEEK_LIMIT)
  const hasTrend = trend.length >= 2
  const height = getImageHeight(rows.length, hiddenCount > 0, hasTrend)

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이미지를 만들 수 없습니다.')

  ctx.textBaseline = 'alphabetic'
  drawBackground(ctx, height)
  await drawLogoBackdrop(ctx, height)
  await drawHeader(ctx, data)
  drawAmount(ctx, data)
  drawChips(ctx, data)
  drawProgress(ctx, data)
  if (hasTrend) drawTrend(ctx, trend)
  drawCharacters(ctx, rows, hiddenCount)
  drawBrand(ctx)

  return canvas.toDataURL('image/png')
}

function drawBackground(ctx: CanvasRenderingContext2D, height: number): void {
  const cardBottom = height - MARGIN

  // 바깥 바탕 (카드가 떠 보이도록 어둡게)
  const outer = ctx.createLinearGradient(0, 0, WIDTH, height)
  outer.addColorStop(0, '#064e3b')
  outer.addColorStop(1, '#0f2f3d')
  ctx.fillStyle = outer
  ctx.fillRect(0, 0, WIDTH, height)

  // 카드 그림자
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 26
  ctx.shadowOffsetY = 10

  // 실현 수익 카드와 같은 초록 그라데이션 (emerald-500 → teal-600)
  const gradient = ctx.createLinearGradient(MARGIN, CARD_TOP, WIDTH - MARGIN, cardBottom)
  gradient.addColorStop(0, '#10b981')
  gradient.addColorStop(1, '#0d9488')
  ctx.fillStyle = gradient
  cardPath(ctx, height)
  ctx.fill()
  ctx.restore()

  // 카드 안쪽만 밝게 비추는 하이라이트
  ctx.save()
  cardPath(ctx, height)
  ctx.clip()
  const glow = ctx.createRadialGradient(WIDTH - 180, 110, 20, WIDTH - 180, 110, 420)
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.16)')
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.restore()

  // 카드 테두리
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
  ctx.lineWidth = 1.5
  cardPath(ctx, height)
  ctx.stroke()
}

/** 카드 외곽 경로 */
function cardPath(ctx: CanvasRenderingContext2D, height: number): void {
  roundedRectPath(
    ctx,
    MARGIN,
    CARD_TOP,
    WIDTH - MARGIN * 2,
    height - MARGIN - CARD_TOP,
    CARD_RADIUS
  )
}

/** 오른쪽 위에 크게 깔리는 로고 배경 (화면 밖으로 살짝 걸친다) */
async function drawLogoBackdrop(ctx: CanvasRenderingContext2D, height: number): Promise<void> {
  try {
    const logo = await loadImage(appLogo)
    const size = 340
    ctx.save()
    cardPath(ctx, height)
    ctx.clip()
    ctx.globalAlpha = 0.1
    ctx.drawImage(logo, WIDTH - size + 40, CARD_TOP - 60, size, size)
    ctx.restore()
  } catch {
    // 로고를 못 읽으면 배경만 사용한다
  }
}

/** 상단: 프로필 사진 + 닉네임 + 카드 제목 */
async function drawHeader(ctx: CanvasRenderingContext2D, data: WeeklyShareData): Promise<void> {
  const x = PADDING
  const y = CARD_TOP + 34
  // 앱의 프로필 사진과 같이 원형으로 그린다
  const radius = AVATAR_SIZE / 2

  if (data.avatarDataUrl) {
    try {
      const image = await loadImage(data.avatarDataUrl)
      ctx.save()
      roundedRectPath(ctx, x, y, AVATAR_SIZE, AVATAR_SIZE, radius)
      ctx.clip()
      ctx.drawImage(image, x, y, AVATAR_SIZE, AVATAR_SIZE)
      ctx.restore()
    } catch {
      // 이미지를 못 읽으면 테두리만 남긴다
    }
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.lineWidth = 2.5
  roundedRectPath(ctx, x, y, AVATAR_SIZE, AVATAR_SIZE, radius)
  ctx.stroke()

  // 닉네임과 제목을 사진 높이 가운데에 맞춘다
  const textX = x + AVATAR_SIZE + 22
  // 오른쪽 위 앱 이름(drawBrand)과 겹치지 않게 긴 이름은 자른다
  ctx.font = `bold 30px ${FONT}`
  const brandLeft = RIGHT - ctx.measureText('Maple Income').width
  ctx.fillStyle = '#ffffff'
  ctx.font = `bold 32px ${FONT}`
  ctx.fillText(truncateText(ctx, data.displayName, brandLeft - textX - 24), textX, y + 38)

  // 이름 아래 줄: 몇 월 몇 주차 칩(밝은 바탕에 진한 초록 글씨) + 날짜
  let subtitleX = textX
  if (data.weekNthLabel) {
    ctx.font = `bold 17px ${FONT}`
    const chipWidth = ctx.measureText(data.weekNthLabel).width + 24
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
    roundedRectPath(ctx, textX, y + 50, chipWidth, 30, 15)
    ctx.fill()
    ctx.fillStyle = '#065f46'
    ctx.fillText(data.weekNthLabel, textX + 12, y + 71)
    subtitleX += chipWidth + 12
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
  ctx.font = `17px ${FONT}`
  ctx.fillText(data.weekLabel, subtitleX, y + 71)

  // 같은 줄 오른쪽 끝(앱 이름 아래): 카드 제목은 굵게, 기준은 옅게
  const basis = '(클리어 보스 기준)'
  ctx.font = `16px ${FONT}`
  const basisWidth = ctx.measureText(basis).width
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
  ctx.fillText(basis, RIGHT, y + 71)
  ctx.fillStyle = '#ffffff'
  ctx.font = `bold 19px ${FONT}`
  ctx.fillText('이번 주 실현 수익', RIGHT - basisWidth - 8, y + 71)
  ctx.textAlign = 'left'

  drawDivider(ctx, y + AVATAR_SIZE + 28)
}

/** 큰 금액 + 오른쪽 끝에 정확한 메소 */
function drawAmount(ctx: CanvasRenderingContext2D, data: WeeklyShareData): void {
  const baseline = CARD_TOP + 232
  const amount = Math.round(data.clearedIncome)

  const text = formatMeso(amount)
  ctx.fillStyle = '#ffffff'
  ctx.font = `bold 66px ${FONT}`
  ctx.fillText(text, PADDING, baseline)

  // 정확한 메소는 큰 금액 바로 오른쪽에 붙인다
  const textWidth = ctx.measureText(text).width
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)'
  ctx.font = `18px ${FONT}`
  ctx.fillText(`${amount.toLocaleString()} 메소`, PADDING + textWidth + 14, baseline - 4)
}

/**
 * 월간 칩 표기
 * - 이번 달에 이미 잡아 잠긴 보스는 이번 주에 잡을 수 없으므로 분모에서 뺀다
 * - 남은 월간 보스가 없으면 0/0 대신 완료로 표시한다
 */
function monthlyCountText({ monthly }: WeeklyClearProgress): string {
  return monthly.total === 0 ? '완료' : `${monthly.done}/${monthly.total}`
}

/** 주간 / 월간 / 일간 칩 */
function drawChips(ctx: CanvasRenderingContext2D, data: WeeklyShareData): void {
  const chips: Array<[string, string, string]> = [
    [
      '주간',
      `${data.clear.weekly.done}/${data.clear.weekly.total}`,
      formatMeso(data.clearedWeeklyBossIncome)
    ],
    ['월간', monthlyCountText(data.clear), formatMeso(data.clearedMonthlyBossIncome)]
  ]
  if (data.clear.daily.bosses > 0) {
    // 일간은 이번 주 처치 횟수 / 최대 횟수(보스 수 × 7일) — 실현 수익과 같은 기준
    chips.push([
      '일간',
      `${data.clear.daily.done}/${data.clear.daily.total}회`,
      formatMeso(data.clearedDailyIncome)
    ])
  }

  const y = CARD_TOP + 264
  const height = 40
  const gap = 12
  let x = PADDING

  for (const [label, value, extra] of chips) {
    ctx.font = `16px ${FONT}`
    const labelWidth = ctx.measureText(label).width
    ctx.font = `bold 17px ${FONT}`
    const valueWidth = ctx.measureText(value).width
    ctx.font = `bold 17px ${FONT}`
    const extraWidth = ctx.measureText(extra).width
    const width = labelWidth + valueWidth + extraWidth + 66

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
    roundedRectPath(ctx, x, y, width, height, 12)
    ctx.fill()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    const textY = y + height / 2 + 6
    let textX = x + 16

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)'
    ctx.font = `16px ${FONT}`
    ctx.fillText(label, textX, textY)
    textX += labelWidth + 12

    ctx.fillStyle = '#ffffff'
    ctx.font = `bold 17px ${FONT}`
    ctx.fillText(value, textX, textY)
    textX += valueWidth + 10

    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)'
    ctx.font = `16px ${FONT}`
    ctx.fillText('|', textX, textY)
    textX += 12

    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.font = `bold 17px ${FONT}`
    ctx.fillText(extra, textX, textY)

    x += width + gap
  }
}

/** 보스 클리어 · 수익 달성률 진행 바 */
function drawProgress(ctx: CanvasRenderingContext2D, data: WeeklyShareData): void {
  // 이번 주 처치 기준 (잠긴 월간 보스는 빼고, 일간은 처치 횟수로 센다)
  const { clear } = data
  // 실현 수익이 예상 수익에 닿으면 남은 클리어가 수익을 늘리지 않으므로 가득 채운다 (대시보드와 같은 규칙)
  const clearBar = getClearBarState(clear, data.clearedIncome, data.expectedIncome)
  const incomeRatio = data.expectedIncome > 0 ? data.clearedIncome / data.expectedIncome : 0
  const clearText =
    clearBar.incomeComplete && clear.done < clear.total
      ? `완료 (${clear.done}/${clear.total})`
      : `${clear.done} / ${clear.total}`

  drawProgressRow(
    ctx,
    '이번 주 보스 클리어',
    `${clearText}${clear.monthly.locked ? ` • 잠금 ${clear.monthly.locked}` : ''}`,
    clearBar.ratio,
    CARD_TOP + SECTION_TITLE_BASELINE
  )
  drawProgressRow(
    ctx,
    '수익 달성률',
    formatAchievementPercent(incomeRatio * 100),
    incomeRatio,
    CARD_TOP + SECTION_TITLE_BASELINE + PROGRESS_ROW_GAP
  )
}

function drawProgressRow(
  ctx: CanvasRenderingContext2D,
  label: string,
  valueText: string,
  ratio: number,
  labelBaseline: number
): void {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
  ctx.font = `bold 16px ${FONT}`
  ctx.fillText(label, PADDING, labelBaseline)

  ctx.textAlign = 'right'
  ctx.fillText(valueText, PADDING + LEFT_COLUMN_WIDTH, labelBaseline)
  ctx.textAlign = 'left'

  const barY = labelBaseline + PROGRESS_BAR_OFFSET
  const barHeight = PROGRESS_BAR_HEIGHT
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'
  roundedRectPath(ctx, PADDING, barY, LEFT_COLUMN_WIDTH, barHeight, barHeight / 2)
  ctx.fill()

  const filled = Math.max(0, Math.min(1, ratio)) * LEFT_COLUMN_WIDTH
  if (filled > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)'
    roundedRectPath(ctx, PADDING, barY, Math.max(filled, barHeight), barHeight, barHeight / 2)
    ctx.fill()
  }
}

/** 왼쪽 아래: 주차별 실현 수익 막대그래프 (마지막 막대가 이번 주) */
function drawTrend(ctx: CanvasRenderingContext2D, trend: WeeklyShareTrendPoint[]): void {
  const current = trend[trend.length - 1]
  const previous = trend[trend.length - 2]

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
  ctx.font = `bold 16px ${FONT}`
  ctx.fillText(`최근 ${trend.length}주 추세`, PADDING, CARD_TOP + TREND_TITLE_BASELINE)

  // 지난주 대비 증감 (지난주가 0이면 비율을 낼 수 없어 생략한다)
  if (previous.income > 0) {
    const diffPercent = Math.round((current.income / previous.income - 1) * 100)
    const isUp = diffPercent >= 0
    ctx.fillStyle = isUp ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.7)'
    ctx.font = `bold 15px ${FONT}`
    ctx.textAlign = 'right'
    ctx.fillText(
      `지난주 대비 ${isUp ? '▲' : '▼'} ${Math.abs(diffPercent)}%`,
      PADDING + LEFT_COLUMN_WIDTH,
      CARD_TOP + TREND_TITLE_BASELINE
    )
    ctx.textAlign = 'left'
  }

  const chartTop = CARD_TOP + TREND_CHART_TOP
  const chartBottom = chartTop + TREND_CHART_HEIGHT
  const gap = 8
  const barWidth = (LEFT_COLUMN_WIDTH - gap * (trend.length - 1)) / trend.length
  const maxIncome = Math.max(...trend.map((point) => point.income))

  trend.forEach((point, index) => {
    const ratio = maxIncome > 0 ? point.income / maxIncome : 0
    const barHeight = Math.max(ratio * TREND_CHART_HEIGHT, 3)
    const x = PADDING + index * (barWidth + gap)
    const isCurrent = index === trend.length - 1

    ctx.fillStyle = isCurrent ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.34)'
    roundedRectPath(
      ctx,
      x,
      chartBottom - barHeight,
      barWidth,
      barHeight,
      Math.min(5, barHeight / 2)
    )
    ctx.fill()
  })

  // 첫 주차와 이번 주만 표기해 눈금을 최소화한다
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.font = `13px ${FONT}`
  ctx.fillText(trend[0].label, PADDING, CARD_TOP + TREND_LABEL_BASELINE)
  ctx.textAlign = 'right'
  ctx.fillText(
    `이번 주 ${formatMeso(current.income)}`,
    PADDING + LEFT_COLUMN_WIDTH,
    CARD_TOP + TREND_LABEL_BASELINE
  )
  ctx.textAlign = 'left'
}

/** 캐릭터별 실현 수익 목록 (수익 높은 순) */
function drawCharacters(
  ctx: CanvasRenderingContext2D,
  rows: WeeklyShareCharacter[],
  hiddenCount: number
): void {
  if (rows.length === 0) return

  // 제목은 왼쪽 진행 바의 첫 줄과 같은 높이에 맞춘다
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
  ctx.font = `bold 16px ${FONT}`
  ctx.fillText('캐릭터별 실현 수익', RIGHT_COLUMN_LEFT, CARD_TOP + SECTION_TITLE_BASELINE)

  // 전달 순서와 무관하게 막대 길이가 넘치지 않도록 최댓값을 직접 구한다
  const maxIncome = Math.max(...rows.map((row) => row.income))
  let y = CARD_TOP + CHARACTER_ROW_TOP

  for (const row of rows) {
    // 수익 비중 막대를 글자 뒤에 깔아 순위를 한눈에 보이게 한다
    const ratio = maxIncome > 0 ? Math.min(row.income / maxIncome, 1) : 0
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)'
    roundedRectPath(
      ctx,
      RIGHT_COLUMN_LEFT,
      y - 15,
      Math.max(RIGHT_COLUMN_WIDTH * ratio, 8),
      CHARACTER_ROW_BOX_HEIGHT,
      7
    )
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.font = `bold 15px ${FONT}`
    const name = truncateText(ctx, row.name, RIGHT_COLUMN_WIDTH - 130)
    ctx.fillText(name, RIGHT_COLUMN_LEFT + 10, y)

    ctx.font = `bold 16px ${FONT}`
    ctx.textAlign = 'right'
    ctx.fillText(formatMeso(row.income), RIGHT - 10, y)
    ctx.textAlign = 'left'

    y += CHARACTER_ROW_HEIGHT
  }

  if (hiddenCount > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
    ctx.font = `14px ${FONT}`
    ctx.fillText(`외 ${hiddenCount}명`, RIGHT_COLUMN_LEFT + 10, y + 2)
  }
}

/** 카드 오른쪽 위: 앱 이름 */
function drawBrand(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#ffffff'
  ctx.font = `bold 30px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText('Maple Income', RIGHT, CARD_TOP + 58)
  ctx.textAlign = 'left'
}

function drawDivider(ctx: CanvasRenderingContext2D, y: number): void {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PADDING, y + 0.5)
  ctx.lineTo(RIGHT, y + 0.5)
  ctx.stroke()
}
