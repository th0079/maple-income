import type { OcrLine, OcrWord } from '@shared/ocr'
import { correctItemName } from './dictionary'
import {
  SEARCH_PLACEHOLDER_REGEX,
  filterSearchPlaceholderLines,
  groupOcrLinesIntoRows,
  normalizeKoreanUnits,
  parseKoreanMesoValue,
  parseOcrDate,
  stripSearchPlaceholderText,
  type OcrVisualRow
} from './layout'

export interface ParsedAuctionRow {
  itemName: string
  baseItemName?: string
  scrollUpgrade?: number
  starforce?: number
  originalItemName: string
  nameCorrected: boolean
  quantity: number
  unitPrice?: number
  totalPrice?: number
  tradeType?: 'buy' | 'sell'
  date?: string
  priceCrossChecked: boolean
}

const PRICE_TOKEN_REGEX = /(?:\d[\d,]*[ \t]*[경조억만][ \t]*)+(?:\d[\d,]*)?/g
const PRICE_TOKEN_TEST = /(?:\d[\d,]*[ \t]*[경조억만][ \t]*)+(?:\d[\d,]*)?/
const STATUS_REGEX =
  /(구매\s*(?:완료|하기)|판매\s*완료|물품\s*수[령렁련]|대금\s*수[령렁련]|경매\s*종료)/
const EXPIRY_REGEX = /(?:보관\s*)?만료/
// `증가량`은 `승가량`·`층가량`으로 잘못 읽히기도 한다 (웹 경매장 실제 OCR)
const TOOLTIP_NOISE_REGEX =
  /(?:전투력\s*[증승층]가량|스탯\s*공격력|공격력\s*[증승층]가량|마력\s*[증승층]가량)/
const TOOLTIP_NOISE_LINE_REGEX =
  /(?:전투력\s*[증승층]가량|스탯\s*공격력|공격력\s*[증승층]가량|마력\s*[증승층]가량)[^\n]*/g
/** 웹 경매장의 잠재 등급 배지 (아이템 이름 뒤에 붙어 읽힌다) */
const POTENTIAL_GRADE_BADGE_REGEX = /^(?:레어|에픽|유니크|레전드리)$/

/** Strips tooltip stat-delta labels (`전투력 증가량`) and signed deltas (`+1234만`, `-567만`) from price scanning. */
function stripTooltipSegment(text: string): string {
  return stripSearchPlaceholderText(text)
    .replace(TOOLTIP_NOISE_LINE_REGEX, '')
    .replace(/[+-]\s*(?:\d[\d,]*[ \t]*[경조억만][ \t]*)+(?:\d[\d,]*)?/g, '')
    .replace(/[+-]\s*\d{1,3}(?:,\d{3})+/g, '')
}

function isExcludedWordPair(words: readonly OcrWord[], index: number): boolean {
  if (index < 0 || index + 1 >= words.length) return false
  const combined = `${words[index].text} ${words[index + 1].text}`.normalize('NFKC').trim()
  return (
    STATUS_REGEX.test(combined) || EXPIRY_REGEX.test(combined) || TOOLTIP_NOISE_REGEX.test(combined)
  )
}

/** Normalizes frequent MapleStory equipment OCR misreads before dictionary matching. */
export function normalizeAuctionItemName(name: string): string {
  return name
    .replace(/(^|\s)에테르[낼녶넓필년법탭넫밀](?=\s|$)/g, '$1에테르넬')
    .replace(/(^|\s)[앱업압엡엪앺][솔숄][랩램렙렘랍람럽럼]스(?=\s|$)/g, '$1앱솔랩스')
    .replace(/(^|\s)아[케게커거]인[셰세쉐섀새]이드(?=\s|$)/g, '$1아케인셰이드')
}

export interface EquipmentEnhancementInfo {
  baseName: string
  scrollUpgrade?: number
  starforce?: number
}

const STAR_SYMBOL_CLASS = '[*★☆✦✧※•·]'
const SCROLL_AND_STAR_REGEX = new RegExp(
  `^(.*?)\\s*\\(\\s*\\+\\s*(\\d{1,2})\\s*\\)\\s*(?:${STAR_SYMBOL_CLASS}\\s*(\\d{1,2})|(\\d{1,2}))?\\s*$`
)
const STAR_ONLY_REGEX = new RegExp(`^(.*?)\\s*${STAR_SYMBOL_CLASS}\\s*(\\d{1,2})\\s*$`)

function parseValidStarforce(raw?: string): number | undefined {
  if (!raw) return undefined
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) && value >= 1 && value <= 30 ? value : undefined
}

export function extractEquipmentEnhancement(rawName: string): EquipmentEnhancementInfo {
  const trimmed = rawName.trim().replace(/\s+/g, ' ')
  if (!trimmed) return { baseName: '' }

  const scrollMatch = SCROLL_AND_STAR_REGEX.exec(trimmed)
  if (scrollMatch) {
    const baseName = scrollMatch[1].trim()
    const scrollUpgrade = Number.parseInt(scrollMatch[2], 10)
    const starforce = parseValidStarforce(scrollMatch[3] ?? scrollMatch[4])
    if (baseName) {
      return {
        baseName,
        scrollUpgrade: Number.isFinite(scrollUpgrade) ? scrollUpgrade : undefined,
        starforce
      }
    }
  }

  const starOnlyMatch = STAR_ONLY_REGEX.exec(trimmed)
  if (starOnlyMatch) {
    const baseName = starOnlyMatch[1].trim()
    const starforce = parseValidStarforce(starOnlyMatch[2])
    if (baseName && starforce !== undefined) {
      return { baseName, starforce }
    }
  }

  return { baseName: trimmed }
}

/** 주문서 강화 수치·스타포스가 붙은 아이템(노작이 아님)이면 `+6 · 18성` 같은 표시, 아니면 null */
export function describeAuctionEnhancement(
  row: Pick<ParsedAuctionRow, 'scrollUpgrade' | 'starforce'>
): string | null {
  const parts = [
    row.scrollUpgrade !== undefined ? `+${row.scrollUpgrade}` : null,
    row.starforce !== undefined ? `${row.starforce}성` : null
  ].filter((part): part is string => part !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function formatEnhancedItemName(
  baseName: string,
  scrollUpgrade?: number,
  starforce?: number
): string {
  const parts = [baseName.trim()]
  if (scrollUpgrade !== undefined && Number.isFinite(scrollUpgrade)) {
    parts.push(`(+${scrollUpgrade})`)
  }
  if (starforce !== undefined && Number.isFinite(starforce)) {
    parts.push(`${starforce}성`)
  }
  return parts.filter(Boolean).join(' ')
}

function isIconNoiseRow(row: OcrVisualRow, minAnchorX: number | null): boolean {
  if (minAnchorX === null) return false
  const rightmost = Math.max(...row.words.map((w) => w.box.x + w.box.width))
  return rightmost < minAnchorX - Math.max(18, row.height * 0.9)
}

function hasPrimaryPrice(row: OcrVisualRow): boolean {
  const norm = stripTooltipSegment(normalizeKoreanUnits(row.text))
  if (!norm.trim() || /개\s*[A-Za-z]?\s*당/.test(norm)) return false
  if (PRICE_TOKEN_TEST.test(norm)) return true
  const plainMatch = norm.match(/\b\d{1,3}(?:,\d{3})+\b/)
  if (plainMatch && !parseOcrDate(norm)) {
    const val = parseKoreanMesoValue(plainMatch[0])
    if (val !== null && val >= 10_000) return true
  }
  return false
}

/** Extracts the item name from the left column of an OCR row, stopping before meso/status gaps. */
function extractItemNameFromRow(row: OcrVisualRow, leftAnchorX: number | null): string {
  const priceStartIndex = row.words.findIndex((w, i) => {
    const norm = normalizeKoreanUnits(w.text)
    return (
      PRICE_TOKEN_TEST.test(norm) ||
      /^\d{1,3}(?:,\d{3})+$/.test(norm) ||
      STATUS_REGEX.test(norm) ||
      EXPIRY_REGEX.test(norm) ||
      TOOLTIP_NOISE_REGEX.test(norm) ||
      Boolean(parseOcrDate(norm)) ||
      isExcludedWordPair(row.words, i)
    )
  })
  const rightBoundX = priceStartIndex >= 0 ? row.words[priceStartIndex].box.x : Infinity

  const candidates = row.words.filter((w, i) => {
    if (w.box.x >= rightBoundX) return false
    if (isExcludedWordPair(row.words, i) || (i > 0 && isExcludedWordPair(row.words, i - 1))) {
      return false
    }
    const t = w.text.trim()
    if (!t) return false
    // Drop words far left of the item column anchor (icon corner numbers / glyph noise)
    if (
      leftAnchorX !== null &&
      w.box.x + w.box.width < leftAnchorX - Math.max(16, w.box.height * 1.1)
    ) {
      return false
    }
    const isStarPrefixBeforeNumber =
      /^[*★☆✦✧]$/.test(t) &&
      i + 1 < row.words.length &&
      /^\d{1,2}$/.test(row.words[i + 1].text.trim())
    if (!isStarPrefixBeforeNumber && /^[.:;|/\\\-_=+*~!@#$%^&()[\]{}]+$/.test(t)) return false
    // 글자·숫자가 하나도 없는 조각 (웹 경매장 가격 앞 동전 아이콘이 `ㆍ`·`。•`로 읽힌다)
    if (!isStarPrefixBeforeNumber && !/[가-힣A-Za-z0-9]/.test(t)) return false
    if (/^[ⅣⅢⅡⅠ]/.test(t)) return false
    const norm = normalizeKoreanUnits(t)
    if (
      STATUS_REGEX.test(norm) ||
      EXPIRY_REGEX.test(norm) ||
      TOOLTIP_NOISE_REGEX.test(norm) ||
      parseOcrDate(norm) ||
      /^개\s*[A-Za-z]?\s*당$/.test(norm)
    ) {
      return false
    }
    // Drop icon glyphs (e.g. coin `0` or clock `4)`) isolated in right columns
    if (/^(?:0|\d\))$/.test(norm) && w.box.x > (leftAnchorX ?? 0) + 300) return false
    return true
  })

  if (candidates.length === 0) return ''

  const picked: OcrWord[] = []
  for (const w of candidates) {
    if (picked.length > 0) {
      const prev = picked[picked.length - 1]
      const gap = w.box.x - (prev.box.x + prev.box.width)
      const gapLimit = Math.max(100, Math.max(prev.box.height, w.box.height) * 3.5)
      if (gap > gapLimit) break
    }
    picked.push(w)
  }

  const joined = picked
    .map((w) => w.text.trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (
    !joined ||
    joined.replace(STATUS_REGEX, '').trim().length === 0 ||
    TOOLTIP_NOISE_REGEX.test(joined) ||
    SEARCH_PLACEHOLDER_REGEX.test(joined)
  ) {
    return ''
  }
  return joined
}

/**
 * 아이템 이름으로 볼 수 있는지 — 글자·숫자가 2개 이상이고 한글·영문이 있어야 한다.
 * 웹 경매장 가격 앞 동전 아이콘이 `J`·`0`·`다` 한 글자로 읽힌 것을 이름으로 쓰지 않는다
 */
function isPlausibleItemName(name: string): boolean {
  const core = name.replace(/[^가-힣A-Za-z0-9]/g, '')
  return core.length >= 2 && /[가-힣A-Za-z]/.test(core)
}

/**
 * 이름 뒤에 붙어 읽힌 잠재 등급 배지(`레어 레어`·`유니크 에픽`)를 뗀다. 등급 낱말로 시작하는 이름
 * (`에픽 잠재능력 주문서`)은 그대로 둔다. 배지 바로 앞의 숫자는 웹 경매장의 별 개수 칸이라 `★N`으로 바꾼다
 */
function stripTrailingGradeBadges(name: string): string {
  const words = name.split(' ')
  let end = words.length
  while (end > 1 && POTENTIAL_GRADE_BADGE_REGEX.test(words[end - 1])) end--
  if (end === words.length) return name
  const kept = words.slice(0, end).join(' ')
  // `(+6) 18`은 주문서·별로 이미 읽으므로 별 기호를 붙이지 않는다
  if (/\(\s*\+\s*\d{1,2}\s*\)\s*\d{1,2}$/.test(kept)) return kept
  return kept.replace(/\s(\d{1,2})$/, ' ★$1')
}

function parseAuctionRowBlock(
  blockRows: readonly OcrVisualRow[],
  dictionary: readonly string[],
  globalLeftAnchorX: number | null
): ParsedAuctionRow | null {
  const allWords = blockRows.flatMap((r) => r.words)
  if (allWords.length === 0) return null

  const normalizedBlockText = normalizeKoreanUnits(blockRows.map((r) => r.text).join('\n'))

  // Find quantity token (`45개`) to determine left item-column boundary and quantity
  let quantity = 1
  let hasExplicitQuantity = false
  let qtyWordX: number | null = null
  for (const word of allWords) {
    const m = word.text.normalize('NFKC').match(/^(\d[\d,]*)개$/)
    if (m) {
      const q = Number(m[1].replace(/,/g, ''))
      if (q > 0) {
        quantity = q
        hasExplicitQuantity = true
        qtyWordX = word.box.x
        break
      }
    }
  }
  if (qtyWordX === null) {
    const textQty = normalizedBlockText.match(/\b(\d[\d,]*)\s*개\b/)
    if (textQty) {
      const q = Number(textQty[1].replace(/,/g, ''))
      if (q > 0) {
        quantity = q
        hasExplicitQuantity = true
      }
    }
  }

  // Detect `개당 <금액>` (unitPrice) and standalone `<금액>` (totalPrice)
  let unitPrice: number | undefined
  let totalPrice: number | undefined
  let priceAnchorRow: OcrVisualRow | undefined

  const normalizedWithoutDates = normalizedBlockText.replace(
    /20\d{2}\s*[-•·./]\s*\d{1,2}\s*[-•·./]\s*\d{1,2}/g,
    ''
  )
  const perUnitMatch = normalizedWithoutDates.match(
    /개\s*[A-Za-z]?\s*당[ \t]*((?:\d[\d,]*[ \t]*[경조억만][ \t]*)+(?:\d[\d,]*)?|\d[\d,]{3,})/
  )
  if (perUnitMatch) {
    const val = parseKoreanMesoValue(perUnitMatch[1])
    if (val !== null && val > 0) unitPrice = val
  }

  for (const row of blockRows) {
    const normRow = stripTooltipSegment(normalizeKoreanUnits(row.text))
    if (!normRow.trim() || /개\s*[A-Za-z]?\s*당/.test(normRow)) continue
    const matches = normRow.match(PRICE_TOKEN_REGEX)
    if (matches && matches.length > 0) {
      const val = parseKoreanMesoValue(matches[0])
      if (val !== null && val > 0) {
        totalPrice = val
        priceAnchorRow = row
        break
      }
    }
    // Fallback for plain >= 10,000 comma-separated numbers in center column
    const plainMatch = normRow.match(/\b\d{1,3}(?:,\d{3})+\b/)
    if (plainMatch && !parseOcrDate(normRow)) {
      const val = parseKoreanMesoValue(plainMatch[0])
      if (val !== null && val >= 10_000) {
        totalPrice = val
        priceAnchorRow = row
        break
      }
    }
  }

  if (
    !hasExplicitQuantity &&
    totalPrice !== undefined &&
    unitPrice !== undefined &&
    unitPrice > 0 &&
    totalPrice > unitPrice &&
    totalPrice % unitPrice === 0
  ) {
    quantity = totalPrice / unitPrice
  }

  let tradeType: 'buy' | 'sell' | undefined
  if (/구매\s*(?:완료|하기)|구매|물품\s*수[령렁련]/.test(normalizedBlockText)) {
    tradeType = 'buy'
  } else if (/판매\s*완료|판매|대금\s*수[령렁련]/.test(normalizedBlockText)) {
    tradeType = 'sell'
  }

  // Strip expiry dates (`보관만료 2027-11-26`) so the trade date (`2026-11-27`) is preserved
  const tradeDateText = normalizedBlockText.replace(
    /(?:보관\s*)?만료\s*20\d{2}\s*[-•·./]\s*\d{1,2}\s*[-•·./]\s*\d{1,2}/g,
    ''
  )
  const date = parseOcrDate(tradeDateText) ?? undefined

  const leftAnchorX = qtyWordX ?? globalLeftAnchorX
  // Prefer the primary price anchor row first (handles single-line centered items below a status/date line)
  let rawItemName = priceAnchorRow ? extractItemNameFromRow(priceAnchorRow, leftAnchorX) : ''
  if (!isPlausibleItemName(rawItemName)) rawItemName = ''
  if (!rawItemName) {
    for (const row of blockRows) {
      if (row === priceAnchorRow) continue
      const norm = normalizeKoreanUnits(row.text).trim()
      if (/^\d[\d,]*\s*개$/.test(norm)) continue
      if (/^개\s*[A-Za-z]?\s*당\b/.test(norm)) continue
      if (EXPIRY_REGEX.test(norm)) continue
      if (TOOLTIP_NOISE_REGEX.test(norm)) continue
      // 상태 글자(`대금 수령`)만 있는 줄은 건너뛴다. 왼쪽에 이름이 있으면(웹 경매장은 이름과 상태가 같은 높이)
      // 상태 글자 앞까지만 이름으로 쓴다 (extractItemNameFromRow가 상태 글자에서 멈춘다)
      if (
        STATUS_REGEX.test(norm) &&
        !PRICE_TOKEN_TEST.test(norm) &&
        !isPlausibleItemName(norm.split(STATUS_REGEX)[0] ?? '')
      ) {
        continue
      }
      if (isIconNoiseRow(row, leftAnchorX)) continue
      const candidate = extractItemNameFromRow(row, leftAnchorX)
      if (candidate && isPlausibleItemName(candidate)) {
        rawItemName = candidate
        break
      }
    }
  }

  if (TOOLTIP_NOISE_REGEX.test(rawItemName)) {
    return null
  }
  if (!rawItemName && totalPrice === undefined && unitPrice === undefined) {
    return null
  }

  const enhancement = extractEquipmentEnhancement(stripTrailingGradeBadges(rawItemName))
  const normalizedBaseName = normalizeAuctionItemName(enhancement.baseName)
  const preNormalized = normalizedBaseName !== enhancement.baseName
  const corrected = correctItemName(normalizedBaseName, dictionary)
  const resolvedBaseName = corrected.name || normalizedBaseName
  const formattedItemName = resolvedBaseName
    ? formatEnhancedItemName(resolvedBaseName, enhancement.scrollUpgrade, enhancement.starforce)
    : '인식된 아이템'
  const finalTotal = totalPrice ?? (unitPrice !== undefined ? unitPrice * quantity : undefined)
  const finalUnit =
    unitPrice ??
    (totalPrice !== undefined && quantity > 0 ? Math.round(totalPrice / quantity) : undefined)
  const priceCrossChecked =
    quantity > 1 &&
    unitPrice !== undefined &&
    totalPrice !== undefined &&
    unitPrice * quantity === totalPrice

  return {
    itemName: formattedItemName,
    baseItemName: resolvedBaseName || undefined,
    scrollUpgrade: enhancement.scrollUpgrade,
    starforce: enhancement.starforce,
    originalItemName: rawItemName,
    nameCorrected: preNormalized || corrected.corrected,
    quantity,
    unitPrice: finalUnit,
    totalPrice: finalTotal,
    tradeType,
    date,
    priceCrossChecked
  }
}

/** Splits visual rows into per-trade blocks and parses Auction House settlement lines. */
export function parseAuctionOcr(
  lines: readonly OcrLine[],
  dictionary: readonly string[]
): ParsedAuctionRow[] {
  const rows = groupOcrLinesIntoRows(filterSearchPlaceholderLines(lines))
  if (rows.length === 0) return []

  // Estimate left item-column anchor from `<N>개` or leftmost Korean item word
  let globalLeftAnchorX: number | null = null
  for (const row of rows) {
    for (const w of row.words) {
      if (/^\d[\d,]*개$/.test(w.text.normalize('NFKC'))) {
        globalLeftAnchorX =
          globalLeftAnchorX === null ? w.box.x : Math.min(globalLeftAnchorX, w.box.x)
      }
    }
  }
  if (globalLeftAnchorX === null) {
    for (const row of rows) {
      for (let i = 0; i < row.words.length; i++) {
        if (isExcludedWordPair(row.words, i) || (i > 0 && isExcludedWordPair(row.words, i - 1))) {
          continue
        }
        const w = row.words[i]
        const t = w.text.trim()
        const norm = normalizeKoreanUnits(t)
        if (
          /[가-힣]/.test(t) &&
          !/^[ⅣⅢⅡⅠ]/.test(t) &&
          !STATUS_REGEX.test(norm) &&
          !EXPIRY_REGEX.test(norm) &&
          !TOOLTIP_NOISE_REGEX.test(norm) &&
          !/^개\s*[A-Za-z]?\s*당$/.test(norm) &&
          !/\d[\d,]*[경조억만]/.test(norm)
        ) {
          globalLeftAnchorX =
            globalLeftAnchorX === null ? w.box.x : Math.min(globalLeftAnchorX, w.box.x)
        }
      }
    }
  }

  const contentRows = rows.filter(
    (r) =>
      !isIconNoiseRow(r, globalLeftAnchorX) &&
      stripTooltipSegment(normalizeKoreanUnits(r.text)).trim().length > 0
  )
  if (contentRows.length === 0) return []

  // Cluster rows around primary price anchors using vertical midpoints
  const anchorRows = contentRows.filter(hasPrimaryPrice)
  let blocks: OcrVisualRow[][]
  if (anchorRows.length <= 1) {
    blocks = [contentRows]
  } else {
    blocks = Array.from({ length: anchorRows.length }, () => [])
    const midpoints: number[] = []
    for (let i = 0; i < anchorRows.length - 1; i++) {
      midpoints.push((anchorRows[i].centerY + anchorRows[i + 1].centerY) / 2)
    }
    for (const row of contentRows) {
      let idx = 0
      while (idx < midpoints.length && row.centerY > midpoints[idx]) {
        idx++
      }
      blocks[idx].push(row)
    }
    blocks = blocks.filter((b) => b.length > 0)
  }

  const parsed: ParsedAuctionRow[] = []
  for (const block of blocks) {
    const row = parseAuctionRowBlock(block, dictionary, globalLeftAnchorX)
    if (row && (row.totalPrice !== undefined || row.unitPrice !== undefined)) {
      parsed.push(row)
    }
  }
  return parsed
}

/** Returns the positive unit price (`unitPrice ?? totalPrice`) from a parsed auction row. */
export function pickAuctionUnitPrice(row: ParsedAuctionRow): number | undefined {
  const candidate = row.unitPrice ?? row.totalPrice
  if (candidate === undefined || !Number.isFinite(candidate) || candidate <= 0) return undefined
  return Math.floor(candidate)
}

/**
 * 솔 에르다 조각 줄인지 — 사전 보정(`correctItemName`)을 거친 이름이 정확히 `솔 에르다 조각`일 때만.
 * `솔 에르다`(다른 아이템)·`○○ 조각` 같은 이름은 아니다
 */
export function isSolErdaFragmentRow(row: ParsedAuctionRow): boolean {
  return (row.baseItemName ?? row.itemName).replace(/\s+/g, '') === '솔에르다조각'
}

/** 솔 에르다 조각이고 개당 시세가 있는 줄만 (시세 스샷은 다른 아이템을 인식하지 않는다) */
export function filterSolErdaFragmentRows(rows: readonly ParsedAuctionRow[]): ParsedAuctionRow[] {
  return rows.filter((row) => isSolErdaFragmentRow(row) && pickAuctionUnitPrice(row) !== undefined)
}

/** 솔 에르다 조각이고 개당 시세가 있는 첫 줄의 위치 (없으면 -1 — 다른 아이템으로 대신하지 않는다) */
export function findSolErdaPriceRowIndex(rows: readonly ParsedAuctionRow[]): number {
  return rows.findIndex(
    (row) => isSolErdaFragmentRow(row) && pickAuctionUnitPrice(row) !== undefined
  )
}
