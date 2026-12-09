import type { OcrLine } from '@shared/ocr'
import {
  filterSearchPlaceholderLines,
  groupOcrLinesIntoRows,
  normalizeKoreanUnits,
  parseKoreanMesoValue,
  stripSearchPlaceholderText
} from './layout'

const MAX_SOL_ERDA_COUNT = 999_999
const MINI_GAUGE_REGEX = /(?:(\d{1,3})\s*['`’]?\s*\/|(\d{1,3})7)\s*1\s*000\b|\/\s*1\s*000\b/

export interface ParsedHuntingStatus {
  meso?: number
  solErdaFragments?: number
  solErdaGauge?: string
  maplePoints?: number
  rawText: string
}

export interface HuntingStatusParseOptions {
  /** 'fragment' allows plain single integer extraction even without `/1000` or `보유 재료`. */
  expectTarget?: 'auto' | 'meso' | 'fragment'
}

/** Checks if text contains explicit Korean meso units (`경/조/억/만`). */
function hasKoreanMesoUnit(text: string): boolean {
  return /\d\s*[경조억만]/.test(normalizeKoreanUnits(text))
}

function parseIntegerToken(token: string): number | null {
  const clean = token.replace(/,/g, '').trim()
  if (!/^\d+$/.test(clean)) return null
  const num = Number(clean)
  return Number.isSafeInteger(num) ? num : null
}

/** Extracts meso, Sol Erda fragments, and Maple Points without confusing MP rows with fragments. */
export function parseHuntingStatusOcr(
  lines: readonly OcrLine[],
  rawText: string,
  options: HuntingStatusParseOptions = {}
): ParsedHuntingStatus {
  const expectTarget = options.expectTarget ?? 'auto'
  const cleanedLines = filterSearchPlaceholderLines(lines)
  const cleanedRawText = stripSearchPlaceholderText(rawText)
  const rows = groupOcrLinesIntoRows(cleanedLines)
  const normalizedAll = normalizeKoreanUnits(cleanedRawText)
  const result: ParsedHuntingStatus = { rawText: cleanedRawText }

  // 1. Extract meso: prioritize rows with Korean meso units (`7억 1335만 157`)
  let mesoRowIdx = -1
  for (let i = 0; i < rows.length; i++) {
    const normalizedRow = normalizeKoreanUnits(rows[i].text)
    if (hasKoreanMesoUnit(normalizedRow)) {
      const meso = parseKoreanMesoValue(normalizedRow)
      if (meso !== null) {
        result.meso = meso
        mesoRowIdx = i
        break
      }
    }
  }

  // Fallback for large comma-separated meso (e.g. `123,456,789`) when no Korean unit is present
  if (result.meso === undefined && expectTarget !== 'fragment') {
    for (let i = 0; i < rows.length; i++) {
      const normalizedRow = normalizeKoreanUnits(rows[i].text)
      if (MINI_GAUGE_REGEX.test(normalizedRow) || /\d+\s*\/\s*30/.test(normalizedRow)) continue
      const commaMatch = normalizedRow.match(/\b\d{1,3}(?:,\d{3})+\b/)
      if (commaMatch) {
        const val = parseKoreanMesoValue(commaMatch[0])
        if (val !== null && val >= 10_000) {
          result.meso = val
          mesoRowIdx = i
          break
        }
      }
    }
  }

  // 2. Detect Maple Points (`2094` below meso row when no Sol Erda markers exist)
  const hasSolErdaContext =
    /보유\s*재료|솔\s*에르다|조각/.test(normalizedAll) ||
    MINI_GAUGE_REGEX.test(normalizedAll) ||
    /\/\s*30/.test(normalizedAll) ||
    rows.some((r) => /^\s*0?\d\s+30\b/.test(r.text.trim()))

  if (mesoRowIdx >= 0 && !hasSolErdaContext) {
    for (let i = mesoRowIdx + 1; i < rows.length; i++) {
      // MP row may have the circular [P] icon on the left misread as `0` or `P` (`0 2094`)
      const rowText = rows[i].text.trim()
      const mpMatch = rowText.match(/^(?:[0Pp]\s+)?(\d[\d,]*)$/)
      const intVal = mpMatch ? parseIntegerToken(mpMatch[1]) : parseIntegerToken(rowText)
      if (intVal !== null) {
        result.maplePoints = intVal
        break
      }
    }
  }

  // 3. Extract Sol Erda fragments:
  // Pattern A: HEXA Material window ("보유 재료", `07 / 30` or `07 30` on left + `90` on right or next row)
  for (let i = 0; i < rows.length; i++) {
    const cleaned = rows[i].text.trim()
    const pairMatch = cleaned.match(/(?:^|\s)\d{1,2}\s*(?:\/\s*)?30\s+(\d[\d,]*)(?:\s|$)/)
    if (pairMatch) {
      const count = parseIntegerToken(pairMatch[1])
      if (count !== null && count <= MAX_SOL_ERDA_COUNT) {
        result.solErdaFragments = count
        break
      }
    }
    if (/^\d{1,2}\s*(?:\/\s*)?30$/.test(cleaned) && rows[i + 1]) {
      const nextCount = parseIntegerToken(rows[i + 1].text)
      if (nextCount !== null && nextCount <= MAX_SOL_ERDA_COUNT) {
        result.solErdaFragments = nextCount
        break
      }
    }
  }

  // Pattern B: Mini Sol Erda UI (`0/1000`, `0/ 1 000`, or filled `C50071000` on one row, `93` on same/next row)
  if (result.solErdaFragments === undefined) {
    let gaugeRowIdx = -1
    for (let i = 0; i < rows.length; i++) {
      const gaugeMatch = rows[i].text.match(MINI_GAUGE_REGEX)
      if (gaugeMatch) {
        const gaugeNum = gaugeMatch[1] ?? gaugeMatch[2]
        result.solErdaGauge = gaugeNum ? `${gaugeNum}/1000` : '/1000'
        gaugeRowIdx = i
        // Check if fragment count is on the same row to the right of `/ 1000`
        const afterGauge = rows[i].text.slice((gaugeMatch.index ?? 0) + gaugeMatch[0].length)
        const sameRowNum = afterGauge.match(/\b(\d[\d,]*)\b/)
        if (sameRowNum) {
          const val = parseIntegerToken(sameRowNum[1])
          if (val !== null && val <= MAX_SOL_ERDA_COUNT) {
            result.solErdaFragments = val
            break
          }
        }
      }
    }
    if (result.solErdaFragments === undefined && gaugeRowIdx >= 0) {
      for (let i = 0; i < rows.length; i++) {
        if (i === gaugeRowIdx) continue
        const val = parseIntegerToken(rows[i].text)
        if (val !== null && val <= MAX_SOL_ERDA_COUNT) {
          result.solErdaFragments = val
          break
        }
      }
    }
  }

  // Pattern C: HEXA Material window where `보유 재료` exists and fragment count sits in its own row
  if (result.solErdaFragments === undefined && /보유\s*재료/.test(normalizedAll)) {
    for (const row of rows) {
      const t = row.text.trim()
      if (/보유\s*재료/.test(t) || /^\d{1,2}\s*(?:\/\s*)?30$/.test(t)) continue
      const val = parseIntegerToken(t)
      if (val !== null && val <= MAX_SOL_ERDA_COUNT) {
        result.solErdaFragments = val
        break
      }
    }
  }

  // Pattern D: Explicit fragment mode when user pasted cropped fragment count directly
  if (
    result.solErdaFragments === undefined &&
    expectTarget === 'fragment' &&
    result.meso === undefined
  ) {
    for (const row of rows) {
      const val = parseIntegerToken(row.text)
      if (val !== null && val <= MAX_SOL_ERDA_COUNT) {
        result.solErdaFragments = val
        break
      }
    }
  }

  return result
}
