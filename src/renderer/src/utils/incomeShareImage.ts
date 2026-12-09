import { formatMeso } from './incomeCalculator'
import { loadImage } from './avatar'
import { roundedRectPath, truncateText } from './canvasShape'
import { SHARE_IMAGE_DEFAULT_FONT, loadShareImageFont, shareImageFontFamily } from './font'
import appLogo from '../assets/app-logo.png'

/**
 * 수익 현황(주간/월간) 결산 이미지 생성
 * - 수익 현황 페이지의 요약 카드 구성(총 수익 · 구성 비율 · 결정/드롭/가계부)을 그대로 그린다
 * - 외부 라이브러리 없이 canvas로 직접 그린다 (화면 캡처가 아님)
 * - 목록 유무에 따라 세로 길이만 달라지고, 섹션 간격은 상수로 일정하게 유지한다
 */
const WIDTH = 900
/** 바깥 여백 (명함처럼 안쪽 카드를 띄우기 위한 공간) */
const MARGIN = 26
const CARD_RADIUS = 28
const CARD_TOP = MARGIN
/** 카드 안쪽 좌우 여백 */
const PADDING = MARGIN + 38
const CONTENT_WIDTH = WIDTH - PADDING * 2
const RIGHT = WIDTH - PADDING

/** 그리는 동안 쓰는 글꼴 (만들 때마다 설정의 앱 글꼴로 정한다, 고르지 않았으면 맑은 고딕) */
let FONT = SHARE_IMAGE_DEFAULT_FONT
const AVATAR_SIZE = 88

/** 섹션 높이 (세로 간격을 일정하게 유지하기 위해 고정한다) */
const HEADER_HEIGHT = 34 + AVATAR_SIZE + 28
const AMOUNT_HEIGHT = 118
const RATIO_HEIGHT = 78
const STATS_HEIGHT = 116
const LIST_GAP = 14
const LIST_TITLE_HEIGHT = 30
const LIST_ROW_HEIGHT = 27
const LIST_COLUMN_GAP = 28
/** 목록은 상위 항목만 보여 준다 */
const INCOME_SHARE_LIST_LIMIT = 3
const BOTTOM_PADDING = 34

const CRYSTAL_COLOR = '#38bdf8'
const DROP_COLOR = '#34d399'
const LEDGER_COLOR = '#fbbf24'
const LOSS_COLOR = '#f87171'

export type IncomeShareScope = 'week' | 'month'

interface ShareTheme {
  outer: [string, string]
  card: [string, string]
  cardShadow?: string
  cardBorder?: string
  /** 카드 위 글자·구분선 색 ('r, g, b'). 진한 카드는 흰색, 연한 카드는 진한 색으로 대비를 맞춘다 */
  ink: string
  /** 이름 아래 기간 칩 글자색 (밝은 칩 위에 카드와 어울리는 진한 색) */
  chipInk: string
  /** 결정/드롭/가계부 박스 바탕·테두리 */
  panel: string
  panelBorder: string
  /** 구성 비율 바의 빈 바탕 */
  track: string
}

/** 카드 색 (주간=진한 파랑+흰 글씨, 월간=아케인 바이올렛+흰 글씨) */
const THEME: Record<IncomeShareScope, ShareTheme> = {
  week: {
    outer: ['#0b2545', '#1e1b4b'],
    card: ['#2563eb', '#4f46e5'],
    cardShadow: 'rgba(0, 0, 0, 0.35)',
    cardBorder: 'rgba(255, 255, 255, 0.22)',
    ink: '255, 255, 255',
    chipInk: '#1e3a8a',
    panel: 'rgba(255, 255, 255, 0.14)',
    panelBorder: 'rgba(255, 255, 255, 0.22)',
    track: 'rgba(0, 0, 0, 0.22)'
  },
  month: {
    outer: ['#1a0c30', '#0e051c'],
    card: ['#8b5cf6', '#6d28d9'],
    cardShadow: 'rgba(0, 0, 0, 0.45)',
    cardBorder: 'rgba(255, 255, 255, 0.22)',
    ink: '255, 255, 255',
    chipInk: '#4c1d95',
    panel: 'rgba(255, 255, 255, 0.14)',
    panelBorder: 'rgba(255, 255, 255, 0.22)',
    track: 'rgba(0, 0, 0, 0.22)'
  }
}

/** 카드 위 글자·선 색 */
function ink(scope: IncomeShareScope, alpha = 1): string {
  return `rgba(${THEME[scope].ink}, ${alpha})`
}

export interface IncomeShareListItem {
  name: string
  amount: number
}

export interface IncomeShareData {
  displayName: string
  /** 설정의 앱 글꼴 이름 (없으면 맑은 고딕) */
  fontFamily?: string | null
  avatarDataUrl: string
  scope: IncomeShareScope
  /** 기간 날짜 표기 (예: 9/18~9/24) */
  periodLabel: string
  /** 몇 월 몇 주차 / 몇 년 몇 월 (예: 10월 3주차, 2026년 9월) — 이름 아래 칩으로 크게 보여 준다. 비어 있으면 생략 */
  periodChipLabel?: string

  crystalIncome: number
  dropIncome: number
  ledgerNet: number

  /** 캐릭터별 결정 기여 (금액 내림차순) */
  characterContributions: IncomeShareListItem[]
  /** 아이템별 드롭 수익 (금액 내림차순) */
  dropItems: IncomeShareListItem[]
}

export async function createIncomeShareImage(data: IncomeShareData): Promise<string> {
  FONT = shareImageFontFamily(data.fontFamily)
  await loadShareImageFont(FONT)
  const layout = getLayout(data)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이미지를 만들 수 없습니다.')

  ctx.textBaseline = 'alphabetic'
  drawBackground(ctx, data.scope, layout.height)
  await drawLogoBackdrop(ctx, layout.height)

  let y = CARD_TOP
  await drawHeader(ctx, data, y)
  y += HEADER_HEIGHT
  drawAmount(ctx, data, y)
  y += AMOUNT_HEIGHT
  if (layout.hasRatio) {
    drawRatio(ctx, data, y)
    y += RATIO_HEIGHT
  }
  drawStats(ctx, data, y)
  y += STATS_HEIGHT
  if (layout.hasList) {
    drawLists(ctx, data, y + LIST_GAP)
  }

  return canvas.toDataURL('image/png')
}

/** 목록 개수에 따라 전체 높이를 먼저 계산한다 */
function getLayout(data: IncomeShareData): {
  height: number
  hasRatio: boolean
  hasList: boolean
} {
  const hasRatio = data.crystalIncome + data.dropIncome > 0
  const listRows = Math.max(
    Math.min(data.characterContributions.length, INCOME_SHARE_LIST_LIMIT),
    Math.min(data.dropItems.length, INCOME_SHARE_LIST_LIMIT)
  )

  const listHeight = listRows > 0 ? LIST_GAP + LIST_TITLE_HEIGHT + listRows * LIST_ROW_HEIGHT : 0
  const height =
    MARGIN * 2 +
    HEADER_HEIGHT +
    AMOUNT_HEIGHT +
    (hasRatio ? RATIO_HEIGHT : 0) +
    STATS_HEIGHT +
    listHeight +
    BOTTOM_PADDING

  return { height, hasRatio, hasList: listRows > 0 }
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  scope: IncomeShareScope,
  height: number
): void {
  const theme = THEME[scope]
  const cardBottom = height - MARGIN

  // 바깥 바탕 (카드가 떠 보이도록 어둡게)
  const outer = ctx.createLinearGradient(0, 0, WIDTH, height)
  outer.addColorStop(0, theme.outer[0])
  outer.addColorStop(1, theme.outer[1])
  ctx.fillStyle = outer
  ctx.fillRect(0, 0, WIDTH, height)

  // 카드 그림자
  ctx.save()
  ctx.shadowColor = theme.cardShadow ?? 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 26
  ctx.shadowOffsetY = 10
  const gradient = ctx.createLinearGradient(MARGIN, CARD_TOP, WIDTH - MARGIN, cardBottom)
  gradient.addColorStop(0, theme.card[0])
  gradient.addColorStop(1, theme.card[1])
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
  ctx.strokeStyle = theme.cardBorder ?? 'rgba(255, 255, 255, 0.22)'
  ctx.lineWidth = 1.5
  cardPath(ctx, height)
  ctx.stroke()
}

/** 카드 외곽 경로 */
function cardPath(ctx: CanvasRenderingContext2D, height: number): void {
  roundedRectPath(ctx, MARGIN, CARD_TOP, WIDTH - MARGIN * 2, height - MARGIN * 2, CARD_RADIUS)
}

/** 오른쪽 위에 크게 깔리는 로고 배경 */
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

/** 상단: 프로필 사진 + 닉네임 + 기간, 오른쪽에 앱 이름 + 기간 상태 */
async function drawHeader(
  ctx: CanvasRenderingContext2D,
  data: IncomeShareData,
  top: number
): Promise<void> {
  const x = PADDING
  const y = top + 34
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

  // 오른쪽 텍스트(앱 이름/기간 상태)와 겹치지 않도록 왼쪽 영역 폭을 제한한다
  const textX = x + AVATAR_SIZE + 22
  const textMaxWidth = Math.max(120, RIGHT - textX - 230)

  ctx.fillStyle = ink(data.scope)
  ctx.font = `bold 32px ${FONT}`
  ctx.fillText(truncateText(ctx, data.displayName, textMaxWidth), textX, y + 38)

  // 같은 줄 오른쪽 끝(앱 이름 아래): 결산 제목을 굵게
  const title = `${data.scope === 'week' ? '주간' : '월간'} 수익 결산`
  ctx.font = `bold 19px ${FONT}`
  const titleLeft = RIGHT - ctx.measureText(title).width
  ctx.textAlign = 'right'
  ctx.fillText(title, RIGHT, y + 71)
  ctx.textAlign = 'left'

  // 이름 아래 줄: 기간 칩(밝은 바탕에 카드 색 글씨) + 날짜 (오른쪽 제목과 겹치지 않게 자른다)
  let periodX = textX
  if (data.periodChipLabel) {
    ctx.font = `bold 17px ${FONT}`
    const chipWidth = ctx.measureText(data.periodChipLabel).width + 24
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
    roundedRectPath(ctx, textX, y + 50, chipWidth, 30, 15)
    ctx.fill()
    ctx.fillStyle = THEME[data.scope].chipInk
    ctx.fillText(data.periodChipLabel, textX + 12, y + 71)
    periodX += chipWidth + 12
  }
  ctx.fillStyle = ink(data.scope, 0.78)
  ctx.font = `17px ${FONT}`
  ctx.fillText(truncateText(ctx, data.periodLabel, titleLeft - periodX - 16), periodX, y + 71)

  // 오른쪽: 앱 이름
  ctx.textAlign = 'right'
  ctx.fillStyle = ink(data.scope)
  ctx.font = `bold 30px ${FONT}`
  ctx.fillText('Maple Income', RIGHT, y + 24)
  ctx.textAlign = 'left'

  drawDivider(ctx, data.scope, top + HEADER_HEIGHT)
}

/** 총 수익 + 정확한 메소 (예상 수익은 선택한 보스 수익을 더한 값일 뿐 예측이 아니라서 넣지 않는다) */
function drawAmount(ctx: CanvasRenderingContext2D, data: IncomeShareData, top: number): void {
  const total = Math.round(data.crystalIncome + data.dropIncome + data.ledgerNet)

  ctx.fillStyle = ink(data.scope, 0.72)
  ctx.font = `16px ${FONT}`
  ctx.fillText('총 수익', PADDING, top + 30)

  const text = formatMeso(total)
  ctx.fillStyle = ink(data.scope)
  ctx.font = `bold 62px ${FONT}`
  ctx.fillText(text, PADDING, top + 88)

  // 정확한 메소는 큰 금액 바로 오른쪽에 붙인다
  // (숫자를 잘라 쓰면 오해를 부르므로 자리가 부족하면 통째로 생략한다)
  const exactX = PADDING + ctx.measureText(text).width + 14
  const exactText = `${total.toLocaleString()} 메소`
  ctx.fillStyle = ink(data.scope, 0.62)
  ctx.font = `18px ${FONT}`
  if (exactX + ctx.measureText(exactText).width <= RIGHT) {
    ctx.fillText(exactText, exactX, top + 84)
  }
}

/** 구성 비율 바 (가계부가 손실이면 좌=수익 / 우=손실로 나눠 그린다) */
function drawRatio(ctx: CanvasRenderingContext2D, data: IncomeShareData, top: number): void {
  const { crystalIncome, dropIncome, ledgerNet } = data
  const incomeBase = crystalIncome + dropIncome
  const barY = top + 18
  const barHeight = 22
  const radius = 8
  const legend: Array<[string, string]> = []

  ctx.fillStyle = THEME[data.scope].track
  roundedRectPath(ctx, PADDING, barY, CONTENT_WIDTH, barHeight, radius)
  ctx.fill()

  ctx.save()
  roundedRectPath(ctx, PADDING, barY, CONTENT_WIDTH, barHeight, radius)
  ctx.clip()

  if (ledgerNet >= 0) {
    // 가계부 순이익까지 포함한 전체를 100%로 본다 (페이지 카드 퍼센트와 동일 기준)
    const base = incomeBase + ledgerNet
    const crystalWidth = (crystalIncome / base) * CONTENT_WIDTH
    const dropWidth = (dropIncome / base) * CONTENT_WIDTH
    const ledgerWidth = (ledgerNet / base) * CONTENT_WIDTH

    fillSegment(ctx, PADDING, barY, crystalWidth, barHeight, CRYSTAL_COLOR)
    fillSegment(ctx, PADDING + crystalWidth, barY, dropWidth, barHeight, DROP_COLOR)
    fillSegment(ctx, PADDING + crystalWidth + dropWidth, barY, ledgerWidth, barHeight, LEDGER_COLOR)

    legend.push([CRYSTAL_COLOR, `결정 ${toPercent(crystalIncome, base)}%`])
    if (dropIncome > 0) legend.push([DROP_COLOR, `드롭 ${toPercent(dropIncome, base)}%`])
    if (ledgerNet > 0) legend.push([LEDGER_COLOR, `가계부 +${toPercent(ledgerNet, base)}%`])
  } else {
    // 손실이면 왼쪽에 수익, 오른쪽에 손실을 그린다 (페이지의 양방향 바와 동일)
    const lossAmount = Math.abs(ledgerNet)
    const grandTotal = incomeBase + lossAmount
    const incomeSideWidth = (incomeBase / grandTotal) * CONTENT_WIDTH
    const lossSideWidth = (lossAmount / grandTotal) * CONTENT_WIDTH
    const crystalWidth = (crystalIncome / incomeBase) * incomeSideWidth
    const dropWidth = (dropIncome / incomeBase) * incomeSideWidth

    fillSegment(ctx, PADDING, barY, crystalWidth, barHeight, CRYSTAL_COLOR)
    fillSegment(ctx, PADDING + crystalWidth, barY, dropWidth, barHeight, DROP_COLOR)
    fillSegment(ctx, PADDING + incomeSideWidth, barY, lossSideWidth, barHeight, LOSS_COLOR)

    legend.push([CRYSTAL_COLOR, `결정 ${toPercent(crystalIncome, incomeBase)}%`])
    if (dropIncome > 0) legend.push([DROP_COLOR, `드롭 ${toPercent(dropIncome, incomeBase)}%`])
    legend.push([LOSS_COLOR, `손실 -${toPercent(lossAmount, incomeBase)}%`])
  }

  ctx.restore()

  // 범례
  let legendX = PADDING
  const legendY = top + 62
  ctx.font = `15px ${FONT}`
  for (const [color, label] of legend) {
    ctx.fillStyle = color
    roundedRectPath(ctx, legendX, legendY - 10, 10, 10, 3)
    ctx.fill()
    legendX += 16

    ctx.fillStyle = ink(data.scope, 0.86)
    ctx.fillText(label, legendX, legendY)
    legendX += ctx.measureText(label).width + 20
  }
}

function fillSegment(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string
): void {
  if (!Number.isFinite(width) || width <= 0) return
  ctx.fillStyle = color
  ctx.fillRect(x, y, width, height)
}

/** 결정 / 드롭 / 가계부 순이익 3개 박스 */
function drawStats(ctx: CanvasRenderingContext2D, data: IncomeShareData, top: number): void {
  const { crystalIncome, dropIncome, ledgerNet } = data
  const incomeBase = crystalIncome + dropIncome
  const base = ledgerNet > 0 ? incomeBase + ledgerNet : incomeBase

  const boxes: Array<{ label: string; amount: number; color: string; signed: boolean }> = [
    { label: '결정', amount: crystalIncome, color: CRYSTAL_COLOR, signed: false },
    { label: '드롭', amount: dropIncome, color: DROP_COLOR, signed: false },
    {
      label: '가계부 순이익',
      amount: ledgerNet,
      color: ledgerNet < 0 ? LOSS_COLOR : LEDGER_COLOR,
      signed: true
    }
  ]

  const gap = 14
  const boxWidth = (CONTENT_WIDTH - gap * (boxes.length - 1)) / boxes.length
  const boxHeight = 96
  const boxTop = top + 8

  boxes.forEach((box, index) => {
    const x = PADDING + index * (boxWidth + gap)

    ctx.fillStyle = THEME[data.scope].panel
    roundedRectPath(ctx, x, boxTop, boxWidth, boxHeight, 14)
    ctx.fill()
    ctx.strokeStyle = THEME[data.scope].panelBorder
    ctx.lineWidth = 1.5
    ctx.stroke()

    drawLabelWithDot(ctx, data.scope, box.label, box.color, x + 16, boxTop + 28)

    if (base > 0) {
      const percent = toPercent(box.amount, base)
      const sign = box.signed && box.amount > 0 ? '+' : ''
      ctx.textAlign = 'right'
      ctx.fillStyle = ink(data.scope, 0.72)
      ctx.font = `14px ${FONT}`
      ctx.fillText(`${sign}${percent}%`, x + boxWidth - 16, boxTop + 28)
      ctx.textAlign = 'left'
    }

    ctx.fillStyle = ink(data.scope)
    ctx.font = `bold 27px ${FONT}`
    ctx.fillText(truncateText(ctx, formatMeso(box.amount), boxWidth - 32), x + 16, boxTop + 64)

    ctx.fillStyle = ink(data.scope, 0.6)
    ctx.font = `13px ${FONT}`
    ctx.fillText(
      truncateText(ctx, `${Math.round(box.amount).toLocaleString()} 메소`, boxWidth - 32),
      x + 16,
      boxTop + 84
    )
  })
}

/** 캐릭터별 결정 기여 / 아이템별 드롭 수익 목록 */
function drawLists(ctx: CanvasRenderingContext2D, data: IncomeShareData, top: number): void {
  const characters = data.characterContributions.slice(0, INCOME_SHARE_LIST_LIMIT)
  const drops = data.dropItems.slice(0, INCOME_SHARE_LIST_LIMIT)
  const columns: Array<{ title: string; color: string; items: IncomeShareListItem[] }> = []
  if (characters.length > 0) {
    columns.push({
      title: `캐릭터별 결정 기여 TOP${INCOME_SHARE_LIST_LIMIT}`,
      color: CRYSTAL_COLOR,
      items: characters
    })
  }
  if (drops.length > 0) {
    columns.push({
      title: `아이템별 드롭 수익 TOP${INCOME_SHARE_LIST_LIMIT}`,
      color: DROP_COLOR,
      items: drops
    })
  }
  if (columns.length === 0) return

  const columnWidth = (CONTENT_WIDTH - LIST_COLUMN_GAP) / 2

  columns.forEach((column, index) => {
    const x = PADDING + index * (columnWidth + LIST_COLUMN_GAP)

    drawLabelWithDot(ctx, data.scope, column.title, column.color, x, top + 18)

    column.items.forEach((item, rowIndex) => {
      const baseline = top + LIST_TITLE_HEIGHT + rowIndex * LIST_ROW_HEIGHT + 18
      const amountText = formatMeso(item.amount)

      ctx.font = `bold 15px ${FONT}`
      const amountWidth = ctx.measureText(amountText).width

      ctx.fillStyle = ink(data.scope, 0.88)
      ctx.font = `15px ${FONT}`
      ctx.fillText(
        truncateText(ctx, `${rowIndex + 1}. ${item.name}`, columnWidth - amountWidth - 20),
        x,
        baseline
      )

      ctx.textAlign = 'right'
      ctx.fillStyle = ink(data.scope)
      ctx.font = `bold 15px ${FONT}`
      ctx.fillText(amountText, x + columnWidth, baseline)
      ctx.textAlign = 'left'
    })
  })
}

/** 색상 점 + 글자 라벨 (글자는 점 색이 아니라 카드 글자색으로 써서 배경과 무관하게 읽히게 한다) */
function drawLabelWithDot(
  ctx: CanvasRenderingContext2D,
  scope: IncomeShareScope,
  label: string,
  color: string,
  x: number,
  baseline: number
): void {
  const dotSize = 9
  ctx.fillStyle = color
  roundedRectPath(ctx, x, baseline - dotSize, dotSize, dotSize, 2.5)
  ctx.fill()

  ctx.fillStyle = ink(scope, 0.92)
  ctx.font = `bold 15px ${FONT}`
  ctx.fillText(label, x + dotSize + 8, baseline)
}
function toPercent(value: number, base: number): number {
  if (base <= 0) return 0
  return Math.round((value / base) * 100)
}

function drawDivider(ctx: CanvasRenderingContext2D, scope: IncomeShareScope, y: number): void {
  ctx.strokeStyle = ink(scope, 0.18)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PADDING, y + 0.5)
  ctx.lineTo(RIGHT, y + 0.5)
  ctx.stroke()
}
