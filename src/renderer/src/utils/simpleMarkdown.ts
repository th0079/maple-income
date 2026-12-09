/**
 * 외부 라이브러리 없이 동작하는 경량 마크다운 파서 (HTML 조립/dangerouslySetInnerHTML 없이 React 노드 생성 전용).
 * 지원 문법: 제목(#~###), 굵게(** **), 기울임(* *), 취소선(~~ ~~), 인라인 코드(` `), 코드 블록(```),
 * 인용문(>), 구분선(---), 순서/비순서 목록, 체크리스트(- [ ] / - [x]), http/https 링크([텍스트](url)).
 */

export type MarkdownInlineToken =
  | { type: 'text'; text: string }
  | { type: 'bold'; children: MarkdownInlineToken[] }
  | { type: 'italic'; children: MarkdownInlineToken[] }
  | { type: 'strike'; children: MarkdownInlineToken[] }
  | { type: 'code'; text: string }
  | { type: 'link'; label: string; url: string }

export type MarkdownChecklistItem = {
  lineIndex: number
  checked: boolean
  text: string
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'code'; language: string; code: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'hr' }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: Array<{ number: number; text: string }> }
  | { type: 'checklist'; items: MarkdownChecklistItem[] }

const CHECKLIST_RE = /^(\s*[-*]\s+)\[([ xX])\](?:\s+(.*)|\s*)$/
const UL_RE = /^\s*[-*]\s+(.+)$/
const OL_RE = /^\s*(\d+)\.\s+(.+)$/
const HEADING_RE = /^(#{1,3})\s+(.+?)\s*$/
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/
const FENCE_RE = /^\s*```(\S*)\s*$/

const MAX_INLINE_DEPTH = 3

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function pushText(tokens: MarkdownInlineToken[], value: string): void {
  if (!value) return
  const prev = tokens[tokens.length - 1]
  if (prev?.type === 'text') {
    prev.text += value
  } else {
    tokens.push({ type: 'text', text: value })
  }
}

export function parseInlineMarkdown(text: string, depth = 0): MarkdownInlineToken[] {
  if (!text) return []
  if (depth >= MAX_INLINE_DEPTH) return [{ type: 'text', text }]

  const tokens: MarkdownInlineToken[] = []
  let i = 0

  while (i < text.length) {
    // 1. 인라인 코드 (`...`) — 내부 서식은 해석하지 않는다
    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1) {
        tokens.push({ type: 'code', text: text.slice(i + 1, end) })
        i = end + 1
        continue
      }
    }

    // 2. 링크 ([label](url)) — http/https만 허용해 안전한 링크로만 그린다
    if (text[i] === '[') {
      const closeBracket = text.indexOf(']', i + 1)
      if (closeBracket > i + 1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2)
        if (closeParen > closeBracket + 2) {
          const label = text.slice(i + 1, closeBracket)
          const rawUrl = text.slice(closeBracket + 2, closeParen).trim()
          if (isSafeHttpUrl(rawUrl)) {
            tokens.push({ type: 'link', label, url: rawUrl })
            i = closeParen + 1
            continue
          }
        }
      }
    }

    // 3. 굵게 (**...** 또는 __...__)
    if (text.startsWith('**', i) || text.startsWith('__', i)) {
      const marker = text.slice(i, i + 2)
      const end = text.indexOf(marker, i + 2)
      if (end > i + 2) {
        tokens.push({
          type: 'bold',
          children: parseInlineMarkdown(text.slice(i + 2, end), depth + 1)
        })
        i = end + 2
        continue
      }
    }

    // 4. 취소선 (~~...~~)
    if (text.startsWith('~~', i)) {
      const end = text.indexOf('~~', i + 2)
      if (end > i + 2) {
        tokens.push({
          type: 'strike',
          children: parseInlineMarkdown(text.slice(i + 2, end), depth + 1)
        })
        i = end + 2
        continue
      }
    }

    // 5. 기울임 (*...*)
    if (text[i] === '*' && !text.startsWith('**', i)) {
      const end = text.indexOf('*', i + 1)
      if (end > i + 1) {
        tokens.push({
          type: 'italic',
          children: parseInlineMarkdown(text.slice(i + 1, end), depth + 1)
        })
        i = end + 1
        continue
      }
    }

    // 다음 서식 후보 기호까지 한 번에 텍스트로 합친다
    let next = i + 1
    while (
      next < text.length &&
      text[next] !== '`' &&
      text[next] !== '[' &&
      text[next] !== '*' &&
      !text.startsWith('__', next) &&
      !text.startsWith('~~', next)
    ) {
      next += 1
    }
    pushText(tokens, text.slice(i, next))
    i = next
  }

  return tokens
}

function isSpecialLineStart(line: string): boolean {
  return (
    FENCE_RE.test(line) ||
    HEADING_RE.test(line) ||
    HR_RE.test(line) ||
    BLOCKQUOTE_RE.test(line) ||
    CHECKLIST_RE.test(line) ||
    UL_RE.test(line) ||
    OL_RE.test(line)
  )
}

export function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    if (!line.trim()) {
      i += 1
      continue
    }

    // 1. 펜스 코드 블록
    const fenceMatch = FENCE_RE.exec(line)
    if (fenceMatch) {
      const language = fenceMatch[1] ?? ''
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i])
        i += 1
      }
      if (i < lines.length) i += 1
      blocks.push({ type: 'code', language, code: codeLines.join('\n') })
      continue
    }

    // 2. 제목 (# ~ ###)
    const headingMatch = HEADING_RE.exec(line)
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2]
      })
      i += 1
      continue
    }

    // 3. 구분선
    if (HR_RE.test(line)) {
      blocks.push({ type: 'hr' })
      i += 1
      continue
    }

    // 4. 인용문
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines: string[] = []
      while (i < lines.length) {
        const match = BLOCKQUOTE_RE.exec(lines[i])
        if (!match) break
        quoteLines.push(match[1])
        i += 1
      }
      blocks.push({ type: 'blockquote', lines: quoteLines })
      continue
    }

    // 5. 체크리스트 (- [ ] / - [x]) — 비순서 목록보다 먼저 판정
    if (CHECKLIST_RE.test(line)) {
      const items: MarkdownChecklistItem[] = []
      while (i < lines.length) {
        const match = CHECKLIST_RE.exec(lines[i])
        if (!match) break
        items.push({
          lineIndex: i,
          checked: match[2].toLowerCase() === 'x',
          text: match[3] ?? ''
        })
        i += 1
      }
      blocks.push({ type: 'checklist', items })
      continue
    }

    // 6. 비순서 목록 (- / *)
    if (UL_RE.test(line)) {
      const items: string[] = []
      while (i < lines.length) {
        if (CHECKLIST_RE.test(lines[i])) break
        const match = UL_RE.exec(lines[i])
        if (!match) break
        items.push(match[1])
        i += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    // 7. 순서 목록 (1. ...)
    if (OL_RE.test(line)) {
      const items: Array<{ number: number; text: string }> = []
      while (i < lines.length) {
        const match = OL_RE.exec(lines[i])
        if (!match) break
        items.push({ number: Number(match[1]), text: match[2] })
        i += 1
      }
      blocks.push({ type: 'ol', items })
      continue
    }

    // 8. 일반 문단
    const paragraphLines: string[] = []
    while (i < lines.length && lines[i].trim() && !isSpecialLineStart(lines[i])) {
      paragraphLines.push(lines[i])
      i += 1
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraphLines })
    } else {
      // 어떤 규칙에도 걸리지 않는 경계 방어
      i += 1
    }
  }

  return blocks
}

/** 특정 줄(0-based)의 마크다운 체크박스 상태를 반전한 새 본문을 반환한다 */
export function toggleMarkdownCheckbox(source: string, lineIndex: number): string {
  const eol = source.includes('\r\n') ? '\r\n' : '\n'
  const lines = source.split(/\r\n|\r|\n/)
  if (lineIndex < 0 || lineIndex >= lines.length) return source
  const match = CHECKLIST_RE.exec(lines[lineIndex])
  if (!match) return source
  const nextMark = match[2].toLowerCase() === 'x' ? ' ' : 'x'
  const suffix = match[3] !== undefined ? ` ${match[3]}` : ''
  lines[lineIndex] = `${match[1]}[${nextMark}]${suffix}`
  return lines.join(eol)
}
