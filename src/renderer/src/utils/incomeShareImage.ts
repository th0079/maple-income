import { formatMeso } from './incomeCalculator'
import { roundedRectPath } from './canvasShape'
import {
  PANEL_CONTENT_TOP,
  PANEL_PADDING,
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
  drawFooter,
  drawPanel,
  drawPanelTitle,
  drawRankRows,
  drawText,
  fitTextSize,
  loadShareFace,
  loadShareImage,
  type ShareCanvas
} from './shareCanvas'

/**
 * 수익 현황(주간/월간) 결산 이미지
 * - 배너 아래에 구성 비율 바와 결정·드롭·가계부 금액, 그 아래 캐릭터·드롭 아이템 상위 목록
 * - 목록 유무에 따라 세로 길이만 달라진다
 */
const BAR_HEIGHT = 18
/** 구성 비율 바를 그릴 때 금액 칸이 내려가는 만큼 */
const RATIO_HEIGHT = BAR_HEIGHT + 22
const STATS_HEIGHT = 84
/** 목록은 상위 항목만 보여 준다 */
const INCOME_SHARE_LIST_LIMIT = 3
const PANEL_BOTTOM = 12

export type IncomeShareScope = 'week' | 'month'

export interface IncomeShareListItem {
  name: string
  /** 이름 옆 옅은 글자 (예: 3인 ×2) */
  detail?: string
  amount: number
  /** 캐릭터·아이템 그림 주소 (없으면 기본 그림) */
  imageUrl?: string | null
}

export interface IncomeShareData {
  displayName: string
  /** 설정의 앱 글꼴 이름 (없으면 맑은 고딕) */
  fontFamily?: string | null
  avatarDataUrl: string
  scope: IncomeShareScope
  /** 기간 날짜 표기 (예: 9/18~9/24) */
  periodLabel: string
  /** 몇 월 몇 주차 / 몇 년 몇 월 (예: 10월 3주차, 2026년 9월) — 이름 아래 칩으로 보여 준다. 비어 있으면 생략 */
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
  const lists = [
    {
      title: `캐릭터별 결정 기여 TOP${INCOME_SHARE_LIST_LIMIT}`,
      color: SHARE_COLOR.crystal,
      kind: 'character' as const,
      items: data.characterContributions.slice(0, INCOME_SHARE_LIST_LIMIT)
    },
    {
      title: `아이템별 드롭 수익 TOP${INCOME_SHARE_LIST_LIMIT}`,
      color: SHARE_COLOR.drop,
      kind: 'item' as const,
      items: data.dropItems.slice(0, INCOME_SHARE_LIST_LIMIT)
    }
  ].filter(({ items }) => items.length > 0)

  const hasRatio = data.crystalIncome + data.dropIncome > 0
  const summaryHeight = PANEL_PADDING * 2 + (hasRatio ? RATIO_HEIGHT : 0) + STATS_HEIGHT
  const listTop = SHARE_BODY_TOP + summaryHeight + SHARE_GAP
  const listRows = Math.max(0, ...lists.map(({ items }) => items.length))
  const listHeight = PANEL_CONTENT_TOP + listRows * RANK_ROW_HEIGHT + PANEL_BOTTOM
  const height =
    (listRows > 0 ? listTop + listHeight : SHARE_BODY_TOP + summaryHeight) + SHARE_FOOTER_HEIGHT

  const [share, images] = await Promise.all([
    createShareCanvas(SHARE_THEME[data.scope], height, data.fontFamily),
    Promise.all(
      lists.map(({ items, kind }) =>
        Promise.all(
          items.map((item) =>
            kind === 'character' ? loadShareFace(item.imageUrl) : loadShareImage(item.imageUrl)
          )
        )
      )
    )
  ])

  // 예상 수익은 선택한 보스 수익을 더한 값일 뿐 예측이 아니라서 넣지 않는다
  await drawBanner(share, {
    displayName: data.displayName,
    avatarDataUrl: data.avatarDataUrl,
    title: `${data.scope === 'week' ? '주간' : '월간'} 수익 결산`,
    periodChip: data.periodChipLabel,
    period: data.periodLabel,
    amountLabel: '총 수익',
    amount: data.crystalIncome + data.dropIncome + data.ledgerNet
  })

  drawPanel(share, SHARE_LEFT, SHARE_BODY_TOP, SHARE_CONTENT_WIDTH, summaryHeight)
  const summaryTop = SHARE_BODY_TOP + PANEL_PADDING
  if (hasRatio) drawRatio(share, data, summaryTop)
  drawStats(share, data, summaryTop + (hasRatio ? RATIO_HEIGHT : 0))

  // 목록이 하나뿐이면 폭 전체를 쓴다
  const listWidth = (SHARE_CONTENT_WIDTH - SHARE_GAP * (lists.length - 1)) / lists.length
  lists.forEach((list, index) => {
    const x = SHARE_LEFT + index * (listWidth + SHARE_GAP)
    drawPanel(share, x, listTop, listWidth, listHeight)
    drawPanelTitle(share, list.title, x, listTop)
    drawRankRows(
      share,
      list.items.map((item, itemIndex) => ({ ...item, image: images[index][itemIndex] })),
      {
        x: x + PANEL_PADDING,
        y: listTop + PANEL_CONTENT_TOP,
        width: listWidth - PANEL_PADDING * 2,
        color: list.color,
        kind: list.kind
      }
    )
  })

  drawFooter(share, height)
  return share.canvas.toDataURL('image/png')
}

/**
 * 구성 비율 바. 가계부까지 더한 전체를 나누고, 가계부가 손실이면 오른쪽에 손실을 붙인다
 * (수익 현황 페이지의 양방향 바와 같은 기준)
 */
function drawRatio({ ctx }: ShareCanvas, data: IncomeShareData, top: number): void {
  const { crystalIncome, dropIncome, ledgerNet } = data
  const left = SHARE_LEFT + PANEL_PADDING
  const width = SHARE_CONTENT_WIDTH - PANEL_PADDING * 2
  const segments = [
    { amount: crystalIncome, color: SHARE_COLOR.crystal },
    { amount: dropIncome, color: SHARE_COLOR.drop },
    { amount: Math.abs(ledgerNet), color: ledgerNet < 0 ? SHARE_COLOR.loss : SHARE_COLOR.ledger }
  ].filter(({ amount }) => amount > 0)
  const total = segments.reduce((sum, { amount }) => sum + amount, 0)

  ctx.save()
  roundedRectPath(ctx, left, top, width, BAR_HEIGHT, BAR_HEIGHT / 2)
  ctx.clip()
  let x = left
  for (const { amount, color } of segments) {
    const segmentWidth = (amount / total) * width
    ctx.fillStyle = color
    ctx.fillRect(x, top, segmentWidth, BAR_HEIGHT)
    // 조각 사이를 흰 선으로 나눈다
    if (x > left) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(x - 1, top, 2, BAR_HEIGHT)
    }
    x += segmentWidth
  }
  ctx.restore()
}

/** 결정 / 드롭 / 가계부 순이익 금액과 비율 (색 점이 구성 비율 바의 범례를 겸한다) */
function drawStats(share: ShareCanvas, data: IncomeShareData, top: number): void {
  const { ctx } = share
  const { crystalIncome, dropIncome, ledgerNet } = data
  const incomeBase = crystalIncome + dropIncome
  const base = ledgerNet > 0 ? incomeBase + ledgerNet : incomeBase
  const stats = [
    { label: '결정', amount: crystalIncome, color: SHARE_COLOR.crystal, sign: '' },
    { label: '드롭', amount: dropIncome, color: SHARE_COLOR.drop, sign: '' },
    {
      label: '가계부 순이익',
      amount: ledgerNet,
      color: ledgerNet < 0 ? SHARE_COLOR.loss : SHARE_COLOR.ledger,
      sign: ledgerNet > 0 ? '+' : ''
    }
  ]

  const left = SHARE_LEFT + PANEL_PADDING
  const gap = 40
  const width = (SHARE_CONTENT_WIDTH - PANEL_PADDING * 2 - gap * 2) / 3
  stats.forEach((stat, index) => {
    const x = left + index * (width + gap)
    if (index > 0) {
      ctx.fillStyle = SHARE_COLOR.line
      ctx.fillRect(x - gap / 2, top, 1, STATS_HEIGHT)
    }
    ctx.fillStyle = stat.color
    ctx.beginPath()
    ctx.arc(x + 5, top + 11, 5, 0, Math.PI * 2)
    ctx.fill()
    drawText(share, stat.label, x + 18, top + 16, { size: 15, color: SHARE_COLOR.muted })
    if (base > 0) {
      drawText(share, `${stat.sign}${toPercent(stat.amount, base)}%`, x + width, top + 16, {
        size: 15,
        bold: true,
        color: SHARE_COLOR.text,
        align: 'right'
      })
    }
    const amountText = formatMeso(stat.amount)
    drawText(share, amountText, x, top + 54, {
      size: fitTextSize(share, amountText, width, 30, true),
      bold: true,
      color: stat.amount < 0 ? SHARE_COLOR.loss : SHARE_COLOR.text
    })
    drawText(share, `${Math.round(stat.amount).toLocaleString()} 메소`, x, top + 79, {
      size: 13,
      color: SHARE_COLOR.muted,
      maxWidth: width
    })
  })
}

function toPercent(value: number, base: number): number {
  if (base <= 0) return 0
  // 아주 작은 손실이 -0%로 나오지 않게 한다
  return Math.round((value / base) * 100) || 0
}
