import { formatMeso } from './incomeCalculator'
import { loadImage } from './avatar'
import { ZERO_LAYOUT } from './characterFace'
import { findZeroPair } from '../hooks/useZeroPair'
import { roundedRectPath, truncateText } from './canvasShape'
import { loadShareImageFont, shareImageFontFamily } from './font'
import appLogo from '../assets/app-logo.png'

/**
 * 수익 공유 이미지(대시보드 이번 주 실현 수익 · 수익 현황 주간/월간 결산) 공용 그리기
 * - 위쪽은 이미지 종류별 색 배너(프로필·기간·큰 금액), 아래쪽은 흰 카드
 * - 외부 라이브러리 없이 canvas로 직접 그린다 (화면 캡처가 아님)
 */
export const SHARE_WIDTH = 900
/** 메신저에서 확대해도 흐리지 않게 두 배 크기로 그린다 */
const PIXEL_RATIO = 2
export const SHARE_MARGIN = 28
export const SHARE_GAP = 16
export const SHARE_LEFT = SHARE_MARGIN
export const SHARE_RIGHT = SHARE_WIDTH - SHARE_MARGIN
export const SHARE_CONTENT_WIDTH = SHARE_RIGHT - SHARE_LEFT
/** 배너 아래 첫 카드가 시작하는 위치 */
const BANNER_HEIGHT = 246
export const SHARE_BODY_TOP = SHARE_MARGIN + BANNER_HEIGHT + SHARE_GAP
/** 마지막 카드 아래: 출처 줄과 여백 */
export const SHARE_FOOTER_HEIGHT = 50
export const PANEL_PADDING = 24
/** 카드 제목(글자 밑선)과 첫 내용이 시작하는 위치 */
export const PANEL_TITLE_BASELINE = 38
export const PANEL_CONTENT_TOP = 58

const BANNER_PADDING = 32
const PROFILE_SIZE = 72
const COIN_SIZE = 214
/** 이미지를 못 받아도 저장이 막히지 않게 기다리는 최대 시간 */
const IMAGE_TIMEOUT_MS = 4000
/** CHARACTER_FACE_CLASS와 같은 자리·배율 (넥슨 캐릭터 이미지에서 얼굴만 보이게) */
const FACE_SCALE = 7
const FACE_OFFSET_X = 0.08
const FACE_OFFSET_Y = -0.06

export const SHARE_COLOR = {
  text: '#1e293b',
  muted: '#64748b',
  line: '#e8edf3',
  track: '#e9eef4',
  crystal: '#0ea5e9',
  drop: '#10b981',
  ledger: '#f59e0b',
  loss: '#ef4444'
} as const

export interface ShareTheme {
  /** 바깥 바탕 (위 → 아래) */
  page: [string, string]
  /** 배너 (왼쪽 위 → 오른쪽 아래) */
  banner: [string, string]
  /** 흰 칩 위 글자와 카드 안 강조색 */
  accentInk: string
  accent: string
  /** 지난 주차 막대처럼 옅은 강조 */
  accentSoft: string
  shadow: string
}

export const SHARE_THEME = {
  live: {
    page: ['#e3f6ee', '#d5efe9'],
    banner: ['#10b981', '#0f766e'],
    accentInk: '#065f46',
    accent: '#10b981',
    accentSoft: '#bfe9d8',
    shadow: 'rgba(6, 78, 59, 0.16)'
  },
  week: {
    page: ['#e6effe', '#dde4fd'],
    banner: ['#3b82f6', '#4338ca'],
    accentInk: '#1e3a8a',
    accent: '#3b82f6',
    accentSoft: '#c3d7fc',
    shadow: 'rgba(30, 58, 138, 0.16)'
  },
  month: {
    page: ['#f1eafe', '#e6dcfc'],
    banner: ['#a06bfa', '#6d28d9'],
    accentInk: '#4c1d95',
    accent: '#8b5cf6',
    accentSoft: '#dccffb',
    shadow: 'rgba(76, 29, 149, 0.16)'
  }
} as const satisfies Record<string, ShareTheme>

export interface ShareCanvas {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  theme: ShareTheme
  font: string
}

/** 설정의 앱 글꼴을 준비하고 바깥 바탕까지 칠한 canvas를 만든다 */
export async function createShareCanvas(
  theme: ShareTheme,
  height: number,
  fontFamily: string | null | undefined
): Promise<ShareCanvas> {
  const font = shareImageFontFamily(fontFamily)
  await loadShareImageFont(font)
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_WIDTH * PIXEL_RATIO
  canvas.height = Math.round(height * PIXEL_RATIO)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이미지를 만들 수 없습니다.')
  ctx.scale(PIXEL_RATIO, PIXEL_RATIO)
  ctx.textBaseline = 'alphabetic'
  ctx.imageSmoothingQuality = 'high'

  const page = ctx.createLinearGradient(0, 0, 0, height)
  page.addColorStop(0, theme.page[0])
  page.addColorStop(1, theme.page[1])
  ctx.fillStyle = page
  ctx.fillRect(0, 0, SHARE_WIDTH, height)
  return { canvas, ctx, theme, font }
}

/**
 * canvas에 그릴 이미지를 불러온다. 실패하거나 오래 걸리면 null (기본 그림으로 대신한다).
 * 외부 주소만 crossOrigin으로 받는다 (그래야 canvas를 PNG로 내보낼 수 있다. 앱에 넣은 그림과 data URL은 그대로 읽는다)
 */
export function loadShareImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), IMAGE_TIMEOUT_MS)
    const finish = (image: HTMLImageElement | null): void => {
      clearTimeout(timer)
      resolve(image)
    }
    loadImage(src, /^https?:/i.test(src) ? 'anonymous' : undefined).then(
      (image) => finish(image.naturalWidth > 0 ? image : null),
      () => finish(null)
    )
  })
}

interface TextStyle {
  size: number
  color: string
  bold?: boolean
  align?: 'left' | 'right' | 'center'
  /** 넘으면 말줄임표로 자른다 */
  maxWidth?: number
}

function setFont({ ctx, font }: ShareCanvas, size: number, bold = false): void {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`
}

export function measureShareText(
  share: ShareCanvas,
  text: string,
  size: number,
  bold = false
): number {
  setFont(share, size, bold)
  return share.ctx.measureText(text).width
}

/** 폭을 넘지 않는 가장 큰 글자 크기 (금액은 잘라 쓰면 오해를 부르므로 자르지 않고 줄인다) */
export function fitTextSize(
  share: ShareCanvas,
  text: string,
  maxWidth: number,
  size: number,
  bold = false
): number {
  let fitted = size
  while (fitted > 12 && measureShareText(share, text, fitted, bold) > maxWidth) fitted -= 1
  return fitted
}

/** 글자를 그리고 그린 폭을 돌려준다 */
export function drawText(
  share: ShareCanvas,
  text: string,
  x: number,
  baseline: number,
  { size, color, bold = false, align = 'left', maxWidth }: TextStyle
): number {
  const { ctx } = share
  setFont(share, size, bold)
  const shown = maxWidth === undefined ? text : truncateText(ctx, text, maxWidth)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.fillText(shown, x, baseline)
  ctx.textAlign = 'left'
  return ctx.measureText(shown).width
}

export interface ShareBannerData {
  displayName: string
  avatarDataUrl: string
  /** 이미지 제목 (예: 주간 수익 결산) */
  title: string
  /** 기간 칩 (예: 12월 2주차). 비어 있으면 생략 */
  periodChip?: string
  /** 기간 날짜 (예: 12/10~12/16) */
  period: string
  /** 큰 금액 위 라벨 */
  amountLabel: string
  amount: number
}

/** 위쪽 색 배너: 프로필·기간, 앱 이름·제목, 큰 금액, 오른쪽 메이플 주화 */
export async function drawBanner(share: ShareCanvas, data: ShareBannerData): Promise<void> {
  const { ctx, theme } = share
  const [avatar, coin] = await Promise.all([
    loadShareImage(data.avatarDataUrl),
    loadShareImage(appLogo)
  ])
  const top = SHARE_MARGIN
  const left = SHARE_LEFT + BANNER_PADDING
  const right = SHARE_RIGHT - BANNER_PADDING
  const path = (): void =>
    roundedRectPath(ctx, SHARE_LEFT, top, SHARE_CONTENT_WIDTH, BANNER_HEIGHT, 28)

  ctx.save()
  ctx.shadowColor = theme.shadow
  ctx.shadowBlur = 48
  ctx.shadowOffsetY = 16
  const gradient = ctx.createLinearGradient(SHARE_LEFT, top, SHARE_RIGHT, top + BANNER_HEIGHT)
  gradient.addColorStop(0, theme.banner[0])
  gradient.addColorStop(1, theme.banner[1])
  ctx.fillStyle = gradient
  path()
  ctx.fill()
  ctx.restore()

  // 오른쪽 아래: 배너 밖으로 걸친 주화와 그 둘레의 옅은 고리
  ctx.save()
  path()
  ctx.clip()
  const coinX = SHARE_RIGHT - 126
  const coinY = top + BANNER_HEIGHT - 46
  for (const [radius, alpha] of [
    [196, 0.07],
    [152, 0.1]
  ]) {
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
    ctx.beginPath()
    ctx.arc(coinX, coinY, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  if (coin) {
    ctx.translate(coinX, coinY)
    ctx.rotate(-0.2)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.3)'
    ctx.shadowBlur = 36
    ctx.shadowOffsetY = 12
    ctx.drawImage(coin, -COIN_SIZE / 2, -COIN_SIZE / 2, COIN_SIZE, COIN_SIZE)
  }
  ctx.restore()

  // 프로필 사진 (앱과 같이 원형)
  const profileTop = top + 28
  drawRoundImage(share, avatar, left, profileTop, PROFILE_SIZE)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(left + PROFILE_SIZE / 2, profileTop + PROFILE_SIZE / 2, PROFILE_SIZE / 2, 0, Math.PI * 2)
  ctx.stroke()

  // 오른쪽 위: 제목과 앱 이름
  const titleWidth = measureShareText(share, data.title, 22, true)
  drawText(share, data.title, right, profileTop + 28, {
    size: 22,
    bold: true,
    color: '#ffffff',
    align: 'right'
  })
  drawText(share, 'Maple Income', right, profileTop + 54, {
    size: 16,
    color: 'rgba(255, 255, 255, 0.85)',
    align: 'right'
  })

  // 이름, 그 아래 기간 칩과 날짜
  const textX = left + PROFILE_SIZE + 18
  drawText(share, data.displayName, textX, profileTop + 29, {
    size: 28,
    bold: true,
    color: '#ffffff',
    maxWidth: right - titleWidth - 24 - textX
  })
  let periodX = textX
  if (data.periodChip) {
    const chipWidth = measureShareText(share, data.periodChip, 15, true) + 24
    ctx.fillStyle = '#ffffff'
    roundedRectPath(ctx, textX, profileTop + 42, chipWidth, 28, 14)
    ctx.fill()
    drawText(share, data.periodChip, textX + 12, profileTop + 61.5, {
      size: 15,
      bold: true,
      color: theme.accentInk
    })
    periodX += chipWidth + 10
  }
  drawText(share, data.period, periodX, profileTop + 61.5, {
    size: 16,
    color: 'rgba(255, 255, 255, 0.9)'
  })

  // 큰 금액. 주화에 닿을 만큼 길면 글자를 줄인다
  const amount = Math.round(data.amount)
  const amountText = formatMeso(amount)
  const amountRight = coinX - COIN_SIZE / 2 - 20
  const labelWidth = drawText(share, data.amountLabel, left, top + 140, {
    size: 16,
    color: 'rgba(255, 255, 255, 0.9)'
  })
  const amountWidth = drawText(share, amountText, left, top + 206, {
    size: fitTextSize(share, amountText, amountRight - left, 68, true),
    bold: true,
    color: '#ffffff'
  })
  // 정확한 메소. 금액 옆에 자리가 부족하면 위의 라벨 옆에 쓴다
  const exactText = `${amount.toLocaleString()} 메소`
  const exactX = left + amountWidth + 16
  const fitsBeside = exactX + measureShareText(share, exactText, 17) <= amountRight
  drawText(
    share,
    exactText,
    fitsBeside ? exactX : left + labelWidth + 12,
    top + (fitsBeside ? 203 : 140),
    { size: fitsBeside ? 17 : 16, color: 'rgba(255, 255, 255, 0.85)' }
  )
}

/** 흰 카드 바탕 */
export function drawPanel(
  { ctx, theme }: ShareCanvas,
  x: number,
  y: number,
  width: number,
  height: number
): void {
  ctx.save()
  ctx.shadowColor = theme.shadow
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 8
  ctx.fillStyle = '#ffffff'
  roundedRectPath(ctx, x, y, width, height, 22)
  ctx.fill()
  ctx.restore()
}

/** 카드 제목 */
export function drawPanelTitle(share: ShareCanvas, title: string, x: number, y: number): void {
  drawText(share, title, x + PANEL_PADDING, y + PANEL_TITLE_BASELINE, {
    size: 17,
    bold: true,
    color: SHARE_COLOR.text
  })
}

/** 둥근 진행 바 (ratio 0~1) */
export function drawBar(
  { ctx }: ShareCanvas,
  x: number,
  y: number,
  width: number,
  height: number,
  ratio: number,
  color: string
): void {
  ctx.fillStyle = SHARE_COLOR.track
  roundedRectPath(ctx, x, y, width, height, height / 2)
  ctx.fill()
  const filled = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0)) * width
  if (filled <= 0) return
  ctx.fillStyle = color
  roundedRectPath(ctx, x, y, Math.max(filled, height), height, height / 2)
  ctx.fill()
}

/** 캐릭터 이미지. 제로는 [알파, 베타] 두 장 — 한 장이라도 못 받으면 평소처럼 한 장만 쓴다 */
export type ShareFaceImage = HTMLImageElement | readonly [HTMLImageElement, HTMLImageElement]

export async function loadShareFace(
  avatarUrl: string | null | undefined
): Promise<ShareFaceImage | null> {
  const pair = findZeroPair(avatarUrl)
  if (pair) {
    const [alpha, beta] = await Promise.all([loadShareImage(pair.alpha), loadShareImage(pair.beta)])
    if (alpha && beta) return [alpha, beta]
  }
  return loadShareImage(avatarUrl)
}

/** 이미지를 원 안에 채워 그린다 (없으면 사람 모양). face면 캐릭터 이미지의 얼굴만 보이게 확대한다 */
export function drawRoundImage(
  { ctx }: ShareCanvas,
  image: ShareFaceImage | null,
  x: number,
  y: number,
  size: number,
  face = false
): void {
  const centerX = x + size / 2
  const centerY = y + size / 2
  ctx.save()
  ctx.beginPath()
  ctx.arc(centerX, centerY, size / 2, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#eef2f7'
  ctx.fillRect(x, y, size, size)
  if (image) {
    const scaled = face ? size * FACE_SCALE : size
    const imageX = centerX - scaled / 2 + (face ? size * FACE_OFFSET_X : 0)
    const imageY = centerY - scaled / 2 + (face ? size * FACE_OFFSET_Y : 0)
    if (image instanceof HTMLImageElement) {
      ctx.drawImage(image, imageX, imageY, scaled, scaled)
    } else {
      drawZeroFaces(ctx, image, imageX, imageY, scaled)
    }
  } else {
    ctx.fillStyle = '#b6c2d1'
    ctx.beginPath()
    ctx.arc(centerX, y + size * 0.4, size * 0.17, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(centerX, y + size * 0.98, size * 0.34, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** 알파 앞에 베타를 겹쳐 두 얼굴을 그린다 (화면의 CharacterImage와 같은 자리) */
function drawZeroFaces(
  ctx: CanvasRenderingContext2D,
  [alphaImage, betaImage]: readonly [HTMLImageElement, HTMLImageElement],
  x: number,
  y: number,
  size: number
): void {
  const { scale, alpha, beta } = ZERO_LAYOUT.face
  const drawn = size * scale
  const inset = (size - drawn) / 2
  ctx.drawImage(alphaImage, x + inset + alpha * size, y + inset, drawn, drawn)
  ctx.drawImage(betaImage, x + inset + beta * size, y + inset, drawn, drawn)
}

export interface ShareRankRow {
  name: string
  /** 이름 옆 옅은 글자 (예: 3인 ×2) */
  detail?: string
  amount: number
  image: ShareFaceImage | null
}

export const RANK_ROW_HEIGHT = 46
const RANK_IMAGE_SIZE = 36

/** 순위 목록: 그림 · 이름 · 금액, 이름 아래에 1위 대비 막대 */
export function drawRankRows(
  share: ShareCanvas,
  rows: readonly ShareRankRow[],
  {
    x,
    y,
    width,
    color,
    kind
  }: { x: number; y: number; width: number; color: string; kind: 'character' | 'item' }
): void {
  const maxAmount = Math.max(...rows.map((row) => row.amount))
  rows.forEach((row, index) => {
    const top = y + index * RANK_ROW_HEIGHT
    if (kind === 'character') {
      drawRoundImage(share, row.image, x, top, RANK_IMAGE_SIZE, true)
    } else {
      drawItemImage(
        share,
        row.image instanceof HTMLImageElement ? row.image : null,
        x,
        top,
        RANK_IMAGE_SIZE
      )
    }

    const textX = x + RANK_IMAGE_SIZE + 12
    const right = x + width
    const amountWidth = drawText(share, formatMeso(row.amount), right, top + 17, {
      size: 17,
      bold: true,
      color: SHARE_COLOR.text,
      align: 'right'
    })
    const detailWidth = row.detail ? measureShareText(share, row.detail, 13) + 6 : 0
    const nameWidth = drawText(share, row.name, textX, top + 17, {
      size: 16,
      bold: index === 0,
      color: SHARE_COLOR.text,
      maxWidth: right - amountWidth - 14 - detailWidth - textX
    })
    if (row.detail) {
      drawText(share, row.detail, textX + nameWidth + 6, top + 17, {
        size: 13,
        color: SHARE_COLOR.muted
      })
    }
    const ratio = maxAmount > 0 ? row.amount / maxAmount : 0
    drawBar(share, textX, top + 26, right - textX, 6, ratio, color)
  })
}

function drawItemImage(
  { ctx }: ShareCanvas,
  image: HTMLImageElement | null,
  x: number,
  y: number,
  size: number
): void {
  ctx.fillStyle = '#eef2f7'
  roundedRectPath(ctx, x, y, size, size, 10)
  ctx.fill()
  if (!image) {
    // 그림이 없는 아이템은 빈 상자 모양
    ctx.strokeStyle = '#b6c2d1'
    ctx.lineWidth = 2
    roundedRectPath(ctx, x + size * 0.28, y + size * 0.28, size * 0.44, size * 0.44, 3)
    ctx.stroke()
    return
  }
  const inner = size - 8
  const scale = Math.min(inner / image.naturalWidth, inner / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  ctx.drawImage(image, x + (size - width) / 2, y + (size - height) / 2, width, height)
}

/** 맨 아래 출처 */
export function drawFooter(share: ShareCanvas, height: number): void {
  drawText(share, 'Data based on NEXON Open API', SHARE_WIDTH / 2, height - 19, {
    size: 12,
    color: SHARE_COLOR.muted,
    align: 'center'
  })
}
