import type { OcrLine, OcrWord } from '@shared/ocr'
import { MAX_DAMAGE_DEALT } from '../bossClearTime'
import { MAX_MESO_AMOUNT } from '../koreanNumber'

export interface OcrVisualRow {
  y: number
  centerY: number
  height: number
  words: OcrWord[]
  text: string
}

/** Matches MapleStory's in-game search bar placeholder (`검색할 내용을 입력해주세요`) and OCR variants. */
export const SEARCH_PLACEHOLDER_REGEX =
  /(?:검색[할일큳힐알얼]?['".,]?\s*내용[을를]?|내용[을를]?\s*입력|검색[할일큳힐알얼]?['".,]?\s*입력)[^\r\n]*/

const SEARCH_PLACEHOLDER_LINE_REGEX = new RegExp(SEARCH_PLACEHOLDER_REGEX.source, 'g')

/** Strips MapleStory search-bar placeholder fragments from raw OCR text. */
export function stripSearchPlaceholderText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(SEARCH_PLACEHOLDER_LINE_REGEX, '').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n')
}

/** Removes search-bar placeholder lines and trailing placeholder words from OCR results. */
export function filterSearchPlaceholderLines(lines: readonly OcrLine[]): OcrLine[] {
  const result: OcrLine[] = []
  for (const line of lines) {
    const normalizedText = line.text.normalize('NFKC')
    if (!SEARCH_PLACEHOLDER_REGEX.test(normalizedText)) {
      result.push(line)
      continue
    }

    const strippedText = stripSearchPlaceholderText(normalizedText)
    if (!strippedText) continue

    const cutIdx = line.words.findIndex((word, idx) => {
      const curr = word.text.normalize('NFKC').trim()
      if (SEARCH_PLACEHOLDER_REGEX.test(curr)) return true
      const next = line.words[idx + 1]?.text.normalize('NFKC').trim() ?? ''
      return Boolean(next && SEARCH_PLACEHOLDER_REGEX.test(`${curr} ${next}`))
    })

    const nextWords = cutIdx >= 0 ? line.words.slice(0, cutIdx) : line.words
    if (nextWords.length === 0 && line.words.length > 0) continue

    result.push({
      text: strippedText,
      words: nextWords
    })
  }
  return result
}

/** Normalizes full-width characters and common Windows OCR misreads (`역` -> `억`). */
export function normalizeKoreanUnits(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/(\d)\s*[역억]/g, '$1억')
    .replace(/(\d)\s*만/g, '$1만')
    .replace(/(\d)\s*조/g, '$1조')
    .replace(/(\d)\s*경/g, '$1경')
}

/** Merges OCR words into visually aligned horizontal rows sorted top-to-bottom, left-to-right. */
export function groupOcrLinesIntoRows(lines: readonly OcrLine[]): OcrVisualRow[] {
  const allWords: OcrWord[] = []
  for (const line of lines) {
    if (line.words.length > 0) {
      allWords.push(...line.words)
    } else if (line.text.trim()) {
      allWords.push({
        text: line.text.trim(),
        box: { x: 0, y: allWords.length * 24, width: 100, height: 20 }
      })
    }
  }

  if (allWords.length === 0) return []

  const sortedByY = [...allWords].sort((a, b) => {
    const cyA = a.box.y + a.box.height / 2
    const cyB = b.box.y + b.box.height / 2
    return cyA !== cyB ? cyA - cyB : a.box.x - b.box.x
  })

  const groups: Array<{ words: OcrWord[]; sumCenterY: number; sumHeight: number }> = []

  for (const word of sortedByY) {
    const wordHeight = Math.max(8, word.box.height)
    const centerY = word.box.y + wordHeight / 2

    let bestGroup: (typeof groups)[number] | null = null
    let bestDist = Infinity

    for (const group of groups) {
      const avgCenterY = group.sumCenterY / group.words.length
      const avgHeight = group.sumHeight / group.words.length
      const tolerance = Math.max(avgHeight, wordHeight) * 0.62
      const dist = Math.abs(centerY - avgCenterY)
      if (dist <= tolerance && dist < bestDist) {
        bestDist = dist
        bestGroup = group
      }
    }

    if (bestGroup) {
      bestGroup.words.push(word)
      bestGroup.sumCenterY += centerY
      bestGroup.sumHeight += wordHeight
    } else {
      groups.push({ words: [word], sumCenterY: centerY, sumHeight: wordHeight })
    }
  }

  return groups
    .map((group) => {
      const words = [...group.words].sort((a, b) => a.box.x - b.box.x)
      const minY = Math.min(...words.map((w) => w.box.y))
      const avgHeight = group.sumHeight / words.length
      const centerY = group.sumCenterY / words.length
      return {
        y: minY,
        centerY,
        height: avgHeight,
        words,
        text: words.map((w) => w.text).join(' ')
      }
    })
    .sort((a, b) => a.centerY - b.centerY)
}

const KOREAN_UNIT_MAP: Record<string, bigint> = {
  경: 10_000_000_000_000_000n,
  조: 1_000_000_000_000n,
  억: 100_000_000n,
  만: 10_000n
}

/** Parses compound Korean number notation (`20역 2499만 9955`) or comma-separated digits as bigint. */
export function parseKoreanBigIntValue(raw: string): bigint | null {
  const normalized = normalizeKoreanUnits(raw).trim()
  if (!normalized) return null

  const hasUnit = /[경조억만]/.test(normalized)
  if (hasUnit) {
    // Strip dates so trailing year numbers like `2026-11-27` are never appended as plain meso
    const withoutDates = normalized.replace(/20\d{2}\s*[-•·./]\s*\d{1,2}\s*[-•·./]\s*\d{1,2}/g, '')
    // Match consecutive unit segments plus optional trailing plain digits (<10,000)
    const unitBlockMatch = withoutDates.match(/(?:\d[\d,]*[ \t]*[경조억만][ \t]*)+(?:\d[\d,]*)?/)
    if (!unitBlockMatch) return null
    const block = unitBlockMatch[0]
    let total = 0n
    const tokenRegex = /(\d[\d,]*)\s*([경조억만]?)/g
    let match: RegExpExecArray | null
    while ((match = tokenRegex.exec(block)) !== null) {
      const digits = match[1].replace(/,/g, '')
      if (!digits) continue
      const num = BigInt(digits)
      const unit = match[2]
      if (unit && unit in KOREAN_UNIT_MAP) {
        total += num * KOREAN_UNIT_MAP[unit]
      } else {
        total += num
      }
    }
    return total >= 0n ? total : null
  }

  const plainMatch = normalized.match(/\d[\d,]*/)
  if (!plainMatch) return null
  const digits = plainMatch[0].replace(/,/g, '')
  if (!digits) return null
  return BigInt(digits)
}

/** Parses a Korean meso string within `0..MAX_MESO_AMOUNT`. */
export function parseKoreanMesoValue(raw: string): number | null {
  const big = parseKoreanBigIntValue(raw)
  if (big === null || big < 0n) return null
  const maxBig = BigInt(MAX_MESO_AMOUNT)
  return Number(big > maxBig ? maxBig : big)
}

/** Parses damage text bounded to `MAX_DAMAGE_DEALT` and returns its digit string. */
export function parseDamageBigIntString(raw: string): string | null {
  const big = parseKoreanBigIntValue(raw)
  if (big === null || big < 0n || big > MAX_DAMAGE_DEALT) return null
  return big.toString()
}

/** Parses `YYYY-MM-DD` dates even when OCR swaps `-` with bullets or dots (`2026•11-27`). */
export function parseOcrDate(text: string): string | null {
  const normalized = text.normalize('NFKC')
  const match = normalized.match(/(20\d{2})\s*[-•·./]\s*(\d{1,2})\s*[-•·./]\s*(\d{1,2})/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Parses `HH:MM:SS` or `MM:SS` durations even when OCR replaces `:` with `•` (`00•00:03`). */
export function parseOcrTimeToSeconds(text: string): number | null {
  const normalized = text.normalize('NFKC').replace(/[•·.;]/g, ':')
  const hmsMatch = normalized.match(/(\d{1,2})\s*:\s*(\d{2})\s*:\s*(\d{2})/)
  if (hmsMatch) {
    const h = Number(hmsMatch[1])
    const m = Number(hmsMatch[2])
    const s = Number(hmsMatch[3])
    if (m < 60 && s < 60) {
      return h * 3600 + m * 60 + s
    }
  }
  const msMatch = normalized.match(/(\d{1,2})\s*:\s*(\d{2})/)
  if (msMatch) {
    const m = Number(msMatch[1])
    const s = Number(msMatch[2])
    if (s < 60) {
      return m * 60 + s
    }
  }
  return null
}
