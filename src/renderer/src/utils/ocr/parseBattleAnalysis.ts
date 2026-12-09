import type { OcrLine } from '@shared/ocr'
import {
  groupOcrLinesIntoRows,
  normalizeKoreanUnits,
  parseDamageBigIntString,
  parseKoreanMesoValue,
  parseOcrTimeToSeconds
} from './layout'

export interface ParsedBattleAnalysis {
  elapsedSeconds?: number
  totalDamage?: string
  mesoEarned?: number
  monsterKills?: number
  rawText: string
}

/** Strips label words and spaces to compare OCR labels tolerantly. */
function compactLabel(text: string): string {
  return text.normalize('NFKC').replace(/\s+/g, '')
}

function extractValueTail(rowText: string, labelPattern: RegExp): string | null {
  const match = rowText.match(labelPattern)
  if (!match) return null
  const idx = (match.index ?? 0) + match[0].length
  const tail = rowText.slice(idx).trim()
  return tail || null
}

/** Extracts battle duration, total damage, meso earned, and monster kills from Battle Statistics OCR. */
export function parseBattleAnalysisOcr(
  lines: readonly OcrLine[],
  rawText: string
): ParsedBattleAnalysis {
  const rows = groupOcrLinesIntoRows(lines)
  const result: ParsedBattleAnalysis = { rawText }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const compact = compactLabel(row.text)

    if (result.elapsedSeconds === undefined && /(?:전투시간|경과시간|진행시간)/.test(compact)) {
      const tail = extractValueTail(row.text, /(?:전투|경과|진행)\s*시간/) ?? row.text
      const seconds =
        parseOcrTimeToSeconds(tail) ??
        (rows[i + 1] ? parseOcrTimeToSeconds(rows[i + 1].text) : null)
      if (seconds !== null) {
        result.elapsedSeconds = seconds
      }
    }

    if (
      result.totalDamage === undefined &&
      /(?:총합[대데]미지|누적[대데]미지|총[대데]미지)/.test(compact)
    ) {
      const tail = extractValueTail(row.text, /(?:총합|누적|총)\s*[대데]미지/)
      const dmg = tail ? parseDamageBigIntString(tail) : null
      if (dmg !== null) {
        result.totalDamage = dmg
      }
    }

    if (
      result.mesoEarned === undefined &&
      /(?:획득메소|총메소)/.test(compact) &&
      !/경험치/.test(compact)
    ) {
      const tail = extractValueTail(row.text, /(?:획득|총)?\s*메소/)
      const meso = tail ? parseKoreanMesoValue(tail) : null
      if (meso !== null) {
        result.mesoEarned = meso
      }
    }

    if (result.monsterKills === undefined && /(?:몬스터처[치지]|처[치지]수)/.test(compact)) {
      const tail = extractValueTail(row.text, /(?:몬스터\s*처[치지]|처[치지]\s*수)/)
      if (tail) {
        const digits = normalizeKoreanUnits(tail).match(/\d[\d,]*/)
        if (digits) {
          result.monsterKills = Number(digits[0].replace(/,/g, ''))
        }
      }
    }
  }

  // Fallback for duration if label OCR was garbled
  if (result.elapsedSeconds === undefined) {
    for (const row of rows) {
      if (/\d{1,2}\s*[:•·.;]\s*\d{2}\s*[:•·.;]\s*\d{2}/.test(row.text)) {
        const sec = parseOcrTimeToSeconds(row.text)
        if (sec !== null) {
          result.elapsedSeconds = sec
          break
        }
      }
    }
  }

  return result
}
